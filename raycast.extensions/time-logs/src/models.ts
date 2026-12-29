// models.ts
export interface TimeEntry {
  id: string;
  description: string | null;
  startTime: Date;
  endTime: Date | null;
  isActive: boolean;
  createdAt: string;
  projectId?: string; // Optional project ID reference
  todoistTaskId?: string; // Present only when started from a Todoist task
  plannedMinutes?: number; // Present only when that Todoist task had a duration in minutes
}

export interface Project {
  id: string;
  name: string;
  color: string;
  createdAt: string;
  todoistProjectId?: string; // Present only on a project linked to a Todoist project
}
