import {
  Action,
  ActionPanel,
  Alert,
  Color,
  Form,
  Icon,
  List,
  showToast,
  Toast,
  useNavigation,
  confirmAlert,
  openExtensionPreferences,
} from "@raycast/api";
import { showFailureToast } from "@raycast/utils";
import { useState, useEffect } from "react";
import { Project } from "./models";
import { getProjects, saveProject, deleteProject, getTodoistApiToken } from "./storage";
import { fetchTodoistProjects, TodoistFailureReason, TodoistProject, TodoistProjectsResult } from "./todoistApi";
import { generateId } from "./utils";

// A linked project holds the id of one Todoist project, and Todoist owns its name and color
function isLinkedProject(project: Project): boolean {
  return project.todoistProjectId !== undefined;
}

// Returns the linked projects whose name or color differs in Todoist, with the values from Todoist
function getChangedLinkedProjects(projects: Project[], todoistProjects: TodoistProject[]): Project[] {
  const changedProjects: Project[] = [];

  projects.filter(isLinkedProject).forEach((project) => {
    const todoistProject = todoistProjects.find((candidate) => candidate.id === project.todoistProjectId);
    if (!todoistProject) {
      return;
    }

    if (project.name !== todoistProject.path || project.color !== todoistProject.colorHex) {
      changedProjects.push({ ...project, name: todoistProject.path, color: todoistProject.colorHex });
    }
  });

  return changedProjects;
}

export default function ViewProjects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { push } = useNavigation();

  useEffect(() => {
    loadProjects().then(refreshLinkedProjects);
  }, []);

  async function loadProjects() {
    setIsLoading(true);
    try {
      const loadedProjects = await getProjects();
      setProjects(loadedProjects);
    } catch (error) {
      showFailureToast(error, { title: "Failed to load projects" });
    } finally {
      setIsLoading(false);
    }
  }

  // Copies the current names and colors of the linked projects from Todoist
  async function refreshLinkedProjects() {
    try {
      const apiToken = getTodoistApiToken();
      if (!apiToken || !(await getProjects()).some(isLinkedProject)) {
        return;
      }

      const result = await fetchTodoistProjects(apiToken);
      if (result.status === "unavailable") {
        console.error("Could not refresh the linked projects:", result.reason);
        return;
      }

      // Read the stored projects again: a project deleted during the request must not be saved back
      const changedProjects = getChangedLinkedProjects(await getProjects(), result.projects);
      if (changedProjects.length === 0) {
        return;
      }

      for (const changedProject of changedProjects) {
        await saveProject(changedProject);
      }
      await loadProjects();
    } catch (error) {
      showFailureToast(error, { title: "Failed to refresh projects" });
    }
  }

  return (
    <List
      isLoading={isLoading}
      searchBarPlaceholder="Search projects..."
      actions={
        <ActionPanel>
          <Action
            title="Add New Project"
            icon={Icon.Plus}
            shortcut={{ modifiers: ["cmd"], key: "n" }}
            onAction={() => push(<ProjectForm onSave={loadProjects} />)}
          />
          <Action
            title="Add Project from Todoist"
            icon={Icon.Download}
            shortcut={{ modifiers: ["cmd", "shift"], key: "n" }}
            onAction={() => push(<AddTodoistProject onSave={loadProjects} />)}
          />
        </ActionPanel>
      }
    >
      <List.EmptyView
        icon={{ source: Icon.Folder }}
        title="No Projects"
        description="Add your first project to get started!"
      />
      {projects.map((project) => (
        <List.Item
          key={project.id}
          icon={{ source: Icon.Dot, tintColor: project.color }}
          title={project.name}
          accessories={isLinkedProject(project) ? [{ tag: "Todoist" }] : []}
          actions={
            <ActionPanel>
              {!isLinkedProject(project) && (
                <Action
                  title="Edit Project"
                  icon={Icon.Pencil}
                  onAction={() => push(<ProjectForm project={project} onSave={loadProjects} />)}
                />
              )}
              <Action
                title="Add New Project"
                icon={Icon.Plus}
                shortcut={{ modifiers: ["cmd"], key: "n" }}
                onAction={() => push(<ProjectForm onSave={loadProjects} />)}
              />
              <Action
                title="Add Project from Todoist"
                icon={Icon.Download}
                shortcut={{ modifiers: ["cmd", "shift"], key: "n" }}
                onAction={() => push(<AddTodoistProject onSave={loadProjects} />)}
              />
              <ActionPanel.Section />
              <Action
                title="Delete Project"
                icon={Icon.Trash}
                style={Action.Style.Destructive}
                shortcut={{ modifiers: ["ctrl"], key: "x" }}
                onAction={async () => {
                  if (
                    await confirmAlert({
                      title: "Delete Project",
                      message: "Are you sure you want to delete this project? This action cannot be undone.",
                      primaryAction: {
                        title: "Delete",
                        style: Alert.ActionStyle.Destructive,
                      },
                    })
                  ) {
                    await deleteProject(project.id);
                    await loadProjects();
                    showToast({
                      style: Toast.Style.Success,
                      title: "Project deleted",
                    });
                  }
                }}
              />
            </ActionPanel>
          }
        />
      ))}
    </List>
  );
}

function AddTodoistProject({ onSave }: { onSave: () => Promise<void> }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [result, setResult] = useState<TodoistProjectsResult | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const { pop } = useNavigation();

  useEffect(() => {
    loadTodoistProjects();
  }, []);

  async function loadTodoistProjects() {
    setIsLoading(true);
    try {
      setProjects(await getProjects());
      setResult(await fetchTodoistProjects(getTodoistApiToken()));
    } catch (error) {
      showFailureToast(error, { title: "Failed to load Todoist projects" });
    } finally {
      setIsLoading(false);
    }
  }

  async function addProject(todoistProject: TodoistProject) {
    try {
      // A second press of the action must not link the same Todoist project twice
      const storedProjects = await getProjects();
      if (storedProjects.some((project) => project.todoistProjectId === todoistProject.id)) {
        return;
      }

      await saveProject({
        id: generateId(),
        name: todoistProject.path,
        color: todoistProject.colorHex,
        createdAt: new Date().toISOString(),
        todoistProjectId: todoistProject.id,
      });

      showToast({
        style: Toast.Style.Success,
        title: "Project added",
      });

      pop();
      await onSave();
    } catch (error) {
      showFailureToast(error, { title: "Failed to save project" });
    }
  }

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Search Todoist projects...">
      {result?.status === "unavailable" && (
        <TodoistUnavailableView reason={result.reason} onTryAgain={loadTodoistProjects} />
      )}
      {result?.status === "projects" &&
        result.projects.map((todoistProject) => {
          const isAdded = projects.some((project) => project.todoistProjectId === todoistProject.id);

          return (
            <List.Item
              key={todoistProject.id}
              icon={{ source: Icon.Dot, tintColor: todoistProject.colorHex }}
              title={todoistProject.path}
              accessories={isAdded ? [{ tag: "Added" }] : []}
              actions={
                isAdded ? undefined : (
                  <ActionPanel>
                    <Action title="Add Project" icon={Icon.Plus} onAction={() => addProject(todoistProject)} />
                  </ActionPanel>
                )
              }
            />
          );
        })}
    </List>
  );
}

function TodoistUnavailableView({ reason, onTryAgain }: { reason: TodoistFailureReason; onTryAgain: () => void }) {
  if (reason === "noToken" || reason === "unauthorized") {
    return (
      <List.EmptyView
        icon={Icon.Key}
        title={reason === "noToken" ? "Set your Todoist API token" : "Todoist rejected the API token"}
        actions={
          <ActionPanel>
            <Action title="Open Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
          </ActionPanel>
        }
      />
    );
  }

  return (
    <List.EmptyView
      icon={Icon.Warning}
      title="Todoist cannot be reached"
      actions={
        <ActionPanel>
          <Action title="Try Again" icon={Icon.ArrowClockwise} onAction={onTryAgain} />
        </ActionPanel>
      }
    />
  );
}

function ProjectForm({ project, onSave }: { project?: Project; onSave: () => Promise<void> }) {
  const [nameError, setNameError] = useState<string | undefined>();
  const [projectName, setProjectName] = useState<string>(project?.name || "");
  const [selectedColor, setSelectedColor] = useState<string>(project?.color || Color.Blue);
  const { pop } = useNavigation();

  const predefinedColors = [
    { label: "Red", value: Color.Red },
    { label: "Orange", value: Color.Orange },
    { label: "Yellow", value: Color.Yellow },
    { label: "Green", value: Color.Green },
    { label: "Blue", value: Color.Blue },
    { label: "Purple", value: Color.Purple },
    { label: "Magenta", value: Color.Magenta },
  ];

  async function handleSubmit() {
    // Validation
    if (!projectName || projectName.trim() === "") {
      setNameError("Project name is required");
      return;
    }

    try {
      // Create a new project
      const newProject: Project = {
        id: project?.id || generateId(),
        name: projectName.trim(),
        color: selectedColor,
        createdAt: project?.createdAt || new Date().toISOString(),
      };

      // Save the project
      await saveProject(newProject);

      // Notify success
      showToast({
        style: Toast.Style.Success,
        title: project ? "Project Updated" : "Project Created",
      });

      // Call onSave callback to update parent component
      await onSave();

      // Return to previous screen
      pop();
    } catch (error) {
      showFailureToast(error, { title: "Failed to save project" });
    }
  }

  return (
    <Form
      actions={
        <ActionPanel>
          <Action title="Save Project" icon={Icon.Check} onAction={handleSubmit} />
        </ActionPanel>
      }
    >
      <Form.TextField
        id="name"
        title="Name"
        placeholder="Enter project name"
        value={projectName}
        onChange={(value) => {
          setProjectName(value);
          if (value && value.trim() !== "") {
            setNameError(undefined);
          }
        }}
        error={nameError}
        autoFocus={true}
      />

      <Form.Dropdown id="color" title="Color" value={selectedColor} onChange={setSelectedColor} storeValue={true}>
        {predefinedColors.map((color) => (
          <Form.Dropdown.Item
            key={color.value}
            value={color.value}
            title={color.label}
            icon={{ source: Icon.Dot, tintColor: color.value }}
          />
        ))}
      </Form.Dropdown>
    </Form>
  );
}
