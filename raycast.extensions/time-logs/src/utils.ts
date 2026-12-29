// utils.ts

import { LaunchType, environment } from "@raycast/api";
import { showFailureToast } from "@raycast/utils";
import { TimeEntry, Project } from "./models";
import { getTaskGroupKey, getTaskGroupText } from "./taskGroups";
import { endOfWeek, format, parse, startOfWeek } from "date-fns";
import { randomUUID } from "crypto";

// Reports a failure to the user, or to the console when there is nobody to show it to.
// The Toast API throws "Toast API is not available when command is launched in background",
// and that throw would take down the render of whichever command is showing, so the menu bar
// item would silently keep the title it already had.
export async function reportError(error: unknown, title: string): Promise<void> {
  if (environment.launchType === LaunchType.Background) {
    console.error(title, error);
    return;
  }

  await showFailureToast(error, { title });
}

// Generate a unique ID
export function generateId(): string {
  return randomUUID();
}

// Wait for the given number of milliseconds
export function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

// Format a date to a readable string
export function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

// Format time (hours:minutes)
export function formatTime(date: Date): string {
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Calculate duration between two dates in minutes
export function calculateDuration(startTime: Date, endTime: Date): number {
  return Math.floor((endTime.getTime() - startTime.getTime()) / (1000 * 60));
}

// Round duration to the nearest interval (in minutes)
// Always rounds up to at least one interval for any active timer that has been stopped
export function roundDuration(minutes: number, roundingInterval: number): number {
  // Convert to a number to ensure we're working with a number
  const interval = Number(roundingInterval);

  // Handle edge cases
  if (minutes <= 0) return 0;
  if (isNaN(interval) || interval <= 0) return minutes;

  // If duration is less than one interval, round up to one interval
  if (minutes < interval) {
    return interval;
  }

  // For longer durations, round up to the next interval
  // Use ceiling instead of round to always round up
  return Math.ceil(minutes / interval) * interval;
}

// Format duration in hours and minutes
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;

  // Format as HH:MM
  return `${hours.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")}`;
}

// Get month name from date
export function getMonthName(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

// Group entries by month
export function groupEntriesByMonth(entries: TimeEntry[]): Record<string, TimeEntry[]> {
  const grouped: Record<string, TimeEntry[]> = {};

  entries.forEach((entry) => {
    const startDate = entry.startTime;
    const monthYear = getMonthName(startDate);

    if (!grouped[monthYear]) {
      grouped[monthYear] = [];
    }

    grouped[monthYear].push(entry);
  });

  return grouped;
}

// Group entries by project
export function groupEntriesByProject(
  entries: TimeEntry[],
  projectsMap: Record<string, Project>,
): Record<string, TimeEntry[]> {
  const grouped: Record<string, TimeEntry[]> = {};
  const noProjectKey = "Unassigned";

  // Initialize with "Unassigned" group first so it appears at the top
  grouped[noProjectKey] = [];

  entries.forEach((entry) => {
    if (!entry.projectId) {
      grouped[noProjectKey].push(entry);
      return;
    }

    const project = projectsMap[entry.projectId];
    const projectName = project ? project.name : "Unknown Project";

    if (!grouped[projectName]) {
      grouped[projectName] = [];
    }

    grouped[projectName].push(entry);
  });

  // Remove "Unassigned" group if it's empty
  if (grouped[noProjectKey].length === 0) {
    delete grouped[noProjectKey];
  }

  return grouped;
}

// Format seconds to HH:MM:SS for timer display
export function formatTimerDisplay(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return [hours, minutes, secs].map((v) => v.toString().padStart(2, "0")).join(":");
}

// Calculate total hours per month from time entries
export function calculateMonthlyHoursSummary(entries: TimeEntry[]): { label: string; minutes: number }[] {
  const monthSummary: Record<string, number> = {};

  // Process each entry and accumulate minutes by month
  entries.forEach((entry) => {
    if (entry.startTime && entry.endTime && !entry.isActive) {
      const startDate = entry.startTime;
      const endDate = entry.endTime;
      const monthYear = getMonthName(startDate);
      const durationMinutes = calculateDuration(startDate, endDate);

      if (!monthSummary[monthYear]) {
        monthSummary[monthYear] = 0;
      }

      monthSummary[monthYear] += durationMinutes;
    }
  });

  // Convert to array and sort by most recent month first
  return Object.entries(monthSummary)
    .map(([label, minutes]) => ({ label, minutes }))
    .sort((a, b) => {
      // Parse "Month Year" format using date-fns
      const dateA = parse(a.label, "MMMM yyyy", new Date());
      const dateB = parse(b.label, "MMMM yyyy", new Date());
      return dateB.getTime() - dateA.getTime();
    });
}

// Weeks run Monday to Sunday, matching the day labels in View Time Logs
const WEEK_STARTS_ON = 1;

// Midnight on the Monday of the week that contains the date
export function getStartOfWeek(date: Date): Date {
  return startOfWeek(date, { weekStartsOn: WEEK_STARTS_ON });
}

// Format a week as a date range, for example "Sep 8 – 14, 2026" or "Sep 29 – Oct 5, 2026"
export function formatWeekRange(weekStart: Date): string {
  const weekEnd = endOfWeek(weekStart, { weekStartsOn: WEEK_STARTS_ON });

  if (weekStart.getFullYear() !== weekEnd.getFullYear()) {
    return `${format(weekStart, "MMM d, yyyy")} – ${format(weekEnd, "MMM d, yyyy")}`;
  }

  if (weekStart.getMonth() !== weekEnd.getMonth()) {
    return `${format(weekStart, "MMM d")} – ${format(weekEnd, "MMM d, yyyy")}`;
  }

  return `${format(weekStart, "MMM d")} – ${format(weekEnd, "d, yyyy")}`;
}

// Label for time logs saved without a task description
export const UNTITLED_TASK = "Untitled Time Log";

// Minutes spent on one task of one project during one week, with the time logs behind them
export interface WeeklyTaskSummary {
  groupKey: string;
  description: string; // UNTITLED_TASK for time logs without one
  minutes: number;
  logs: TimeEntry[];
}

// Minutes spent on one project during one week, in total and per task
export interface WeeklyProjectSummary {
  projectId: string | null; // Null for time logs tracked without a project
  minutes: number;
  tasks: WeeklyTaskSummary[]; // Most time first
}

// Minutes spent during one week, in total and per project
export interface WeeklySummary {
  weekStart: Date;
  totalMinutes: number;
  projects: WeeklyProjectSummary[]; // Most time first
}

// Calculate total minutes per project and per task for each week, most recent week first
export function calculateWeeklySummary(
  entries: TimeEntry[],
  newestTaskTextByTodoistTaskId: Map<string, string>,
): WeeklySummary[] {
  const weeksByStart = new Map<number, WeeklySummary>();

  entries.forEach((entry) => {
    if (!entry.endTime || entry.isActive) {
      return;
    }

    const weekStart = getStartOfWeek(entry.startTime);
    const durationMinutes = calculateDuration(entry.startTime, entry.endTime);
    const projectId = entry.projectId ?? null;
    const groupKey = getTaskGroupKey(entry, UNTITLED_TASK);

    let week = weeksByStart.get(weekStart.getTime());
    if (!week) {
      week = { weekStart, totalMinutes: 0, projects: [] };
      weeksByStart.set(weekStart.getTime(), week);
    }

    let project = week.projects.find((candidate) => candidate.projectId === projectId);
    if (!project) {
      project = { projectId, minutes: 0, tasks: [] };
      week.projects.push(project);
    }

    let task = project.tasks.find((candidate) => candidate.groupKey === groupKey);
    if (!task) {
      const description = getTaskGroupText(entry, newestTaskTextByTodoistTaskId) ?? UNTITLED_TASK;
      task = { groupKey, description, minutes: 0, logs: [] };
      project.tasks.push(task);
    }

    week.totalMinutes += durationMinutes;
    project.minutes += durationMinutes;
    task.minutes += durationMinutes;
    task.logs.push(entry);
  });

  const weeks = Array.from(weeksByStart.values());
  weeks.forEach((week) => {
    week.projects.sort((a, b) => b.minutes - a.minutes);
    week.projects.forEach((project) => project.tasks.sort((a, b) => b.minutes - a.minutes));
  });
  return weeks.sort((a, b) => b.weekStart.getTime() - a.weekStart.getTime());
}
