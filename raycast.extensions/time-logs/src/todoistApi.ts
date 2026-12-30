// todoistApi.ts
// The only module that talks to Todoist. It only reads, and it has no import from Raycast: the caller passes the token.

const TODOIST_API_BASE_URL = "https://api.todoist.com/api/v1";
const PROJECTS_PATH = "/projects";
const SECTIONS_PATH = "/sections";
const TASKS_PATH = "/tasks";

// The most items that Todoist returns in one page
const PAGE_SIZE = 200;

// One limit for all requests of one call from a command
const TIME_LIMIT_MILLISECONDS = 5000;

export const IN_PROGRESS_SECTION_NAME = "In Progress";
const PROJECT_PATH_SEPARATOR = " / ";
const SUB_TASK_MARKER = "↳ ";

// A Markdown link, for example "[Title](https://example.com)". The first group is the link text.
// The link text can contain one level of [ ], and the address one level of ( ), as in arXiv titles and Wikipedia addresses.
const MARKDOWN_LINK_PATTERN = /\[((?:[^[\]]|\[[^[\]]*\])+)\]\([a-z][\w+.-]*:(?:[^()\s]|\([^()\s]*\))*\)/gi;

// The unit of a Todoist duration that gives a planned time. The other unit is "day".
const DURATION_UNIT_MINUTE = "minute";

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

// Hex codes of the Todoist colors, by the color name that the API returns
const COLOR_HEX_BY_NAME = new Map([
  ["berry_red", "#B8255F"],
  ["red", "#DC4C3E"],
  ["orange", "#C77100"],
  ["yellow", "#B29104"],
  ["olive_green", "#949C31"],
  ["lime_green", "#65A33A"],
  ["green", "#369307"],
  ["mint_green", "#42A393"],
  ["teal", "#148FAD"],
  ["sky_blue", "#319DC0"],
  ["light_blue", "#6988A4"],
  ["blue", "#4180FF"],
  ["grape", "#692EC2"],
  ["violet", "#CA3FEE"],
  ["lavender", "#A4698C"],
  ["magenta", "#E05095"],
  ["salmon", "#C9766F"],
  ["charcoal", "#808080"],
  ["grey", "#999999"],
  ["taupe", "#8F7A69"],
]);

// For a color name that is not in the table
const FALLBACK_COLOR_HEX = "#808080";

export type TodoistFailureReason =
  | "noToken" // The preference is empty
  | "unauthorized" // HTTP 401 or 403
  | "projectNotFound" // HTTP 404 for the project
  | "unreachable"; // Network error, time limit, or any other failed response

export interface TodoistProject {
  id: string;
  path: string; // Names from the top-level project down, for example "IHI / Route"
  colorHex: string;
}

export interface TodoistTask {
  id: string;
  text: string; // As Todoist returns it, Markdown included
  listTitle: string; // The task name, after one "↳ " for each level that the task is below its top-level task
  parentNames: string[]; // The task names from the top-level task down to the parent. Empty for a top-level task
  plannedMinutes?: number; // The Todoist duration, present only when it is set in minutes
}

interface TodoistUnavailable {
  status: "unavailable";
  reason: TodoistFailureReason;
}

export type TodoistProjectsResult = { status: "projects"; projects: TodoistProject[] } | TodoistUnavailable;

export type InProgressTasksResult =
  | { status: "tasks"; tasks: TodoistTask[] } // One or more tasks
  | { status: "noSection" }
  | { status: "emptySection" }
  | TodoistUnavailable;

// The fields that this module reads from the items in a Todoist response
interface SectionFields {
  id: string;
  name: string;
}

interface TreeItemFields {
  id: string;
  parent_id?: string | null; // Absent or null on a top-level item
  child_order: number;
}

interface ProjectFields extends TreeItemFields {
  name: string;
  color: string;
}

interface TaskFields extends TreeItemFields {
  content: string;
  duration?: unknown; // Checked when it is read, so that an unexpected value never hides the task
}

interface Page<Item> {
  results: Item[];
  next_cursor: string | null; // Null on the last page
}

// One list request, repeated for each page
interface ListRequest<Item> {
  endpointPath: string;
  filter: Record<string, string>;
  isExpectedItem: (value: unknown) => value is Item;
  apiToken: string;
  timeLimitSignal: AbortSignal;
}

// Reads all projects, each one followed by its sub-projects. Never throws.
export async function fetchTodoistProjects(apiToken: string | undefined): Promise<TodoistProjectsResult> {
  if (!apiToken) {
    return { status: "unavailable", reason: "noToken" };
  }

  const projectsResult = await fetchAllPages({
    endpointPath: PROJECTS_PATH,
    filter: {},
    isExpectedItem: isProjectFields,
    apiToken,
    timeLimitSignal: AbortSignal.timeout(TIME_LIMIT_MILLISECONDS),
  });
  if (projectsResult.status === "unavailable") {
    return projectsResult;
  }

  return { status: "projects", projects: toTodoistProjects(projectsResult.items) };
}

// Reads the tasks in the In Progress section of one project, each one followed by its sub-tasks. Never throws.
export async function fetchInProgressTasks(
  apiToken: string | undefined,
  todoistProjectId: string,
): Promise<InProgressTasksResult> {
  if (!apiToken) {
    return { status: "unavailable", reason: "noToken" };
  }

  const timeLimitSignal = AbortSignal.timeout(TIME_LIMIT_MILLISECONDS);

  const sectionsResult = await fetchAllPages({
    endpointPath: SECTIONS_PATH,
    filter: { project_id: todoistProjectId },
    isExpectedItem: isSectionFields,
    apiToken,
    timeLimitSignal,
  });
  if (sectionsResult.status === "unavailable") {
    return sectionsResult;
  }

  const inProgressSection = sectionsResult.items.find((section) => isInProgressName(section.name));
  if (!inProgressSection) {
    return { status: "noSection" };
  }

  const tasksResult = await fetchAllPages({
    endpointPath: TASKS_PATH,
    filter: { section_id: inProgressSection.id },
    isExpectedItem: isTaskFields,
    apiToken,
    timeLimitSignal,
  });
  if (tasksResult.status === "unavailable") {
    return tasksResult;
  }
  if (tasksResult.items.length === 0) {
    return { status: "emptySection" };
  }

  return { status: "tasks", tasks: toTodoistTasks(tasksResult.items) };
}

async function fetchAllPages<Item>(
  request: ListRequest<Item>,
): Promise<{ status: "items"; items: Item[] } | TodoistUnavailable> {
  const items: Item[] = [];
  let cursor: string | null = null;

  do {
    const pageResult: { status: "page"; page: Page<Item> } | TodoistUnavailable = await fetchPage(request, cursor);
    if (pageResult.status === "unavailable") {
      return pageResult;
    }

    items.push(...pageResult.page.results);
    cursor = pageResult.page.next_cursor;
  } while (cursor !== null);

  return { status: "items", items };
}

async function fetchPage<Item>(
  request: ListRequest<Item>,
  cursor: string | null,
): Promise<{ status: "page"; page: Page<Item> } | TodoistUnavailable> {
  const query = new URLSearchParams({ ...request.filter, limit: String(PAGE_SIZE) });
  if (cursor !== null) {
    query.set("cursor", cursor);
  }

  let httpStatus: number | undefined;
  try {
    const response = await fetch(`${TODOIST_API_BASE_URL}${request.endpointPath}?${query}`, {
      headers: { Authorization: `Bearer ${request.apiToken}` },
      signal: request.timeLimitSignal,
    });
    httpStatus = response.status;

    if (response.ok) {
      const body: unknown = await response.json();
      if (isPage(body, request.isExpectedItem)) {
        return { status: "page", page: body };
      }
    }
  } catch {
    // Network error, time limit, or a body that is not JSON.
    // The error is not logged, because its message can contain the token or a part of the body.
  }

  const reason = getFailureReason(request.endpointPath, httpStatus);
  console.error(`Todoist request failed: ${request.endpointPath}, HTTP status ${httpStatus ?? "none"}, ${reason}`);
  return { status: "unavailable", reason };
}

function getFailureReason(endpointPath: string, httpStatus: number | undefined): TodoistFailureReason {
  if (httpStatus === HTTP_UNAUTHORIZED || httpStatus === HTTP_FORBIDDEN) {
    return "unauthorized";
  }

  // The project list names no project, so there a 404 does not mean that a project is missing
  if (httpStatus === HTTP_NOT_FOUND && endpointPath !== PROJECTS_PATH) {
    return "projectNotFound";
  }

  return "unreachable";
}

function isInProgressName(sectionName: string): boolean {
  return sectionName.trim().toLowerCase() === IN_PROGRESS_SECTION_NAME.toLowerCase();
}

function toTodoistProjects(projects: ProjectFields[]): TodoistProject[] {
  const projectsById = new Map(projects.map((project) => [project.id, project]));

  return orderAsTree(projects).map((project) => ({
    id: project.id,
    path: getPathFromTopLevel(project, projectsById)
      .map((pathProject) => pathProject.name)
      .join(PROJECT_PATH_SEPARATOR),
    colorHex: COLOR_HEX_BY_NAME.get(project.color) ?? FALLBACK_COLOR_HEX,
  }));
}

function toTodoistTasks(tasks: TaskFields[]): TodoistTask[] {
  const tasksById = new Map(tasks.map((task) => [task.id, task]));

  return orderAsTree(tasks).map((task) => {
    const parentNames = getPathFromTopLevel(task, tasksById)
      .slice(0, -1)
      .map((parentTask) => getTaskName(parentTask));

    return {
      id: task.id,
      text: task.content,
      listTitle: SUB_TASK_MARKER.repeat(parentNames.length) + getTaskName(task),
      parentNames,
      plannedMinutes: getPlannedMinutes(task.duration),
    };
  });
}

// The task name is the task text with only the link text of each Markdown link, because a list row has no room for addresses
function getTaskName(task: TaskFields): string {
  return task.content.replace(MARKDOWN_LINK_PATTERN, "$1");
}

// The planned time of a task is its Todoist duration in minutes. A task with no duration, or with one in days, has none.
function getPlannedMinutes(duration: unknown): number | undefined {
  if (!isObject(duration) || duration.unit !== DURATION_UNIT_MINUTE) {
    return undefined;
  }

  const { amount } = duration;
  return typeof amount === "number" && Number.isInteger(amount) && amount > 0 ? amount : undefined;
}

// Orders items as Todoist shows them: top-level items by child_order, each one followed by its children by child_order.
// An item whose parent is not in the list counts as a top-level item.
function orderAsTree<Item extends TreeItemFields>(items: Item[]): Item[] {
  const itemIds = new Set(items.map((item) => item.id));
  const siblingOrderedItems = [...items].sort((a, b) => a.child_order - b.child_order);
  const treeOrderedItems: Item[] = [];
  const visitedIds = new Set<string>();

  const visitWithChildren = (item: Item) => {
    if (visitedIds.has(item.id)) {
      return;
    }

    visitedIds.add(item.id);
    treeOrderedItems.push(item);
    siblingOrderedItems.filter((candidate) => candidate.parent_id === item.id).forEach(visitWithChildren);
  };

  siblingOrderedItems.filter((item) => !item.parent_id || !itemIds.has(item.parent_id)).forEach(visitWithChildren);
  // Items whose parents form a cycle are under no top-level item. They go last, so that no item is lost.
  siblingOrderedItems.forEach(visitWithChildren);

  return treeOrderedItems;
}

// Returns the ancestors of an item from the top level down, and then the item itself.
// Stops at a parent that is not in the list, and at a parent that it has already visited.
function getPathFromTopLevel<Item extends TreeItemFields>(item: Item, itemsById: Map<string, Item>): Item[] {
  const path: Item[] = [];
  const visitedIds = new Set<string>();

  let current: Item | undefined = item;
  while (current && !visitedIds.has(current.id)) {
    visitedIds.add(current.id);
    path.unshift(current);
    current = current.parent_id ? itemsById.get(current.parent_id) : undefined;
  }

  return path;
}

function isPage<Item>(value: unknown, isExpectedItem: (item: unknown) => item is Item): value is Page<Item> {
  return (
    isObject(value) &&
    Array.isArray(value.results) &&
    value.results.every(isExpectedItem) &&
    (value.next_cursor === null || typeof value.next_cursor === "string")
  );
}

function isProjectFields(value: unknown): value is ProjectFields {
  return (
    isTreeItemFields(value) && isObject(value) && typeof value.name === "string" && typeof value.color === "string"
  );
}

function isTaskFields(value: unknown): value is TaskFields {
  return isTreeItemFields(value) && isObject(value) && typeof value.content === "string";
}

function isSectionFields(value: unknown): value is SectionFields {
  return isObject(value) && typeof value.id === "string" && typeof value.name === "string";
}

function isTreeItemFields(value: unknown): value is TreeItemFields {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    typeof value.child_order === "number" &&
    (value.parent_id === undefined || value.parent_id === null || typeof value.parent_id === "string")
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
