// startTimer.tsx
import { Action, ActionPanel, Form, Icon, LaunchType, Toast, launchCommand, popToRoot, showToast } from "@raycast/api";
import { showFailureToast, usePromise } from "@raycast/utils";
import { useState, useEffect } from "react";
import { TimeEntry, Project } from "./models";
import { refreshMenuBar } from "./menuBar";
import { saveTimeEntry, stopActiveTimer, getProjects, getTodoistApiToken } from "./storage";
import {
  fetchInProgressTasks,
  IN_PROGRESS_SECTION_NAME,
  InProgressTasksResult,
  TodoistFailureReason,
  TodoistTask,
} from "./todoistApi";
import { generateId } from "./utils";

// Value used by the dropdown item that leaves the time log unassigned
const NO_PROJECT_ID = "";

// The line shown with the Task field of a linked project
const LOADING_TASKS_LINE = "Loading tasks from Todoist…";
const NO_SECTION_LINE = `This Todoist project has no "${IN_PROGRESS_SECTION_NAME}" section. Type the task.`;
const EMPTY_SECTION_LINE = `The "${IN_PROGRESS_SECTION_NAME}" section has no tasks. Type the task.`;
const UNAVAILABLE_LINES: Record<TodoistFailureReason, string> = {
  noToken: "No Todoist API token is set in the extension preferences. Type the task.",
  unauthorized: "Todoist rejected the API token. Check it in the extension preferences. Type the task.",
  projectNotFound: "This project is not in Todoist any more. Type the task.",
  unreachable: "Todoist cannot be reached. Type the task.",
};

// Only one of the two task fields is shown, so only one of the two values is present
interface StartTimerFormValues {
  projectId: string;
  description?: string;
  todoistTaskId?: string;
}

// A finished read of the In Progress tasks, with the Todoist project that it was made for
interface InProgressTasksRead {
  todoistProjectId: string;
  result: InProgressTasksResult;
}

type TaskField =
  | { kind: "text"; line?: string }
  | { kind: "list"; tasks: TodoistTask[] }
  | { kind: "loading"; line: string };

async function readInProgressTasks(todoistProjectId: string): Promise<InProgressTasksRead> {
  return { todoistProjectId, result: await fetchInProgressTasks(getTodoistApiToken(), todoistProjectId) };
}

// Decides how the form asks for the task of the project
function getTaskField(project: Project | undefined, finishedRead: InProgressTasksRead | undefined): TaskField {
  if (!project?.todoistProjectId) {
    return { kind: "text" };
  }

  // A read that was made for a different project says nothing about this one
  if (finishedRead?.todoistProjectId !== project.todoistProjectId) {
    return { kind: "loading", line: LOADING_TASKS_LINE };
  }

  const { result } = finishedRead;
  switch (result.status) {
    case "tasks":
      return { kind: "list", tasks: result.tasks };
    case "noSection":
      return { kind: "text", line: NO_SECTION_LINE };
    case "emptySection":
      return { kind: "text", line: EMPTY_SECTION_LINE };
    case "unavailable":
      return { kind: "text", line: UNAVAILABLE_LINES[result.reason] };
  }
}

export default function StartTimer() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState(NO_PROJECT_ID);
  const [descriptionError, setDescriptionError] = useState<string | undefined>();

  const selectedProject = projects.find((project) => project.id === selectedProjectId);
  const todoistProjectId = selectedProject?.todoistProjectId;

  // The hook keeps the data of the last read while the next read is in progress
  const { data: lastRead, isLoading: isReadingTasks } = usePromise(readInProgressTasks, [todoistProjectId ?? ""], {
    execute: todoistProjectId !== undefined,
  });
  const finishedRead = isReadingTasks ? undefined : lastRead;
  const taskField = getTaskField(selectedProject, finishedRead);

  useEffect(() => {
    loadProjects();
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

  async function handleSubmit(values: StartTimerFormValues) {
    // Raycast may not report the remembered project through onChange, and then no read of its tasks would ever start
    if (values.projectId !== selectedProjectId) {
      setSelectedProjectId(values.projectId);
    }

    // Only keep the project reference when it still points at an existing project
    const submittedProject = projects.find((project) => project.id === values.projectId);
    // Decide from the submitted project: it can be newer than the selected project of the last render
    const submittedTaskField = getTaskField(submittedProject, finishedRead);

    if (submittedTaskField.kind === "loading") {
      showToast({ style: Toast.Style.Failure, title: "Wait for the Todoist tasks to load" });
      return;
    }

    if (submittedTaskField.kind === "list") {
      const submittedTask = submittedTaskField.tasks.find((task) => task.id === values.todoistTaskId);
      if (!submittedTask) {
        showToast({ style: Toast.Style.Failure, title: "Select a task from the list" });
        return;
      }

      await startTimer(submittedTask.text, submittedProject, submittedTask);
      return;
    }

    const description = (values.description ?? "").trim();
    if (description === "") {
      setDescriptionError("Task is required");
      return;
    }

    await startTimer(description, submittedProject);
  }

  async function startTimer(description: string, project?: Project, todoistTask?: TodoistTask) {
    try {
      // Stop any active timer first
      await stopActiveTimer();

      const newEntry: TimeEntry = {
        id: generateId(),
        description,
        startTime: new Date(),
        endTime: null,
        isActive: true,
        createdAt: new Date().toISOString(),
        projectId: project?.id,
        todoistTaskId: todoistTask?.id,
        plannedMinutes: todoistTask?.plannedMinutes,
      };

      await saveTimeEntry(newEntry);

      // Refresh the menu bar timer so it picks up the new entry.
      // popToRoot below tears down this command, so the launch has to be awaited first.
      await refreshMenuBar();

      await showToast({
        style: Toast.Style.Success,
        title: `${project ? project.name + " — " : ""}${description} timer started`,
      });

      popToRoot();
    } catch (error) {
      console.error("Error starting timer:", error);
      showFailureToast(error, { title: "Failed to start timer" });
    }
  }

  return (
    <Form
      isLoading={isLoading || taskField.kind === "loading"}
      actions={
        <ActionPanel>
          <Action.SubmitForm<StartTimerFormValues> title="Start Timer" icon={Icon.Play} onSubmit={handleSubmit} />
          <Action
            title="Manage Projects"
            icon={Icon.Folder}
            shortcut={{ modifiers: ["cmd"], key: "p" }}
            onAction={() => launchCommand({ name: "viewProjects", type: LaunchType.UserInitiated })}
          />
        </ActionPanel>
      }
    >
      <Form.Dropdown id="projectId" title="Project" storeValue={true} autoFocus={true} onChange={setSelectedProjectId}>
        <Form.Dropdown.Item value={NO_PROJECT_ID} title="No Project" icon={Icon.Circle} />
        {projects.map((project) => (
          <Form.Dropdown.Item
            key={project.id}
            value={project.id}
            title={project.name}
            icon={{ source: Icon.Dot, tintColor: project.color }}
          />
        ))}
      </Form.Dropdown>

      {taskField.kind === "text" && (
        <Form.TextField
          id="description"
          title="Task"
          placeholder="What are you working on?"
          error={descriptionError}
          onChange={() => setDescriptionError(undefined)}
        />
      )}

      {taskField.kind === "list" && (
        <Form.Dropdown key={todoistProjectId} id="todoistTaskId" title="Task">
          {taskField.tasks.map((task) => (
            <Form.Dropdown.Item key={task.id} value={task.id} title={task.listTitle} keywords={task.parentNames} />
          ))}
        </Form.Dropdown>
      )}

      {taskField.kind !== "list" && taskField.line && <Form.Description text={taskField.line} />}

      {!isLoading && projects.length === 0 && (
        <Form.Description
          title="No Projects"
          text="Create your first project with the View Projects command (⌘P), then start a timer for it."
        />
      )}
    </Form>
  );
}
