// taskGroups.ts
// The rule that puts time logs in one row of a summary: by Todoist task id, or by task text when there is no id
import { TimeEntry } from "./models";

// The prefixes keep a typed text from colliding with an id
const TODOIST_KEY_PREFIX = "todoist:";
const TEXT_KEY_PREFIX = "text:";

// Time logs with the same key belong in one row. The label stands in for a missing task text.
export function getTaskGroupKey(entry: TimeEntry, untitledLabel: string): string {
  if (entry.todoistTaskId) {
    return `${TODOIST_KEY_PREFIX}${entry.todoistTaskId}`;
  }

  return `${TEXT_KEY_PREFIX}${entry.description || untitledLabel}`;
}

// For each Todoist task id, the task text of the time log with the latest start time
export function getNewestTaskTextByTodoistTaskId(entries: TimeEntry[]): Map<string, string> {
  const newestTaskTextByTodoistTaskId = new Map<string, string>();
  const oldestFirstEntries = [...entries].sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

  oldestFirstEntries.forEach((entry) => {
    if (entry.todoistTaskId && entry.description) {
      newestTaskTextByTodoistTaskId.set(entry.todoistTaskId, entry.description);
    }
  });

  return newestTaskTextByTodoistTaskId;
}

// The task text that a row shows, or null when there is none
export function getTaskGroupText(entry: TimeEntry, newestTaskTextByTodoistTaskId: Map<string, string>): string | null {
  const newestTaskText = entry.todoistTaskId ? newestTaskTextByTodoistTaskId.get(entry.todoistTaskId) : undefined;
  return newestTaskText || entry.description || null;
}
