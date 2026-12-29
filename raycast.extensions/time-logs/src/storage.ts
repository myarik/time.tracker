// storage.ts
import { LocalStorage, getPreferenceValues } from "@raycast/api";
import { TimeEntry, Project } from "./models";
import { calculateDuration, reportError, roundDuration } from "./utils";

// Keys for localStorage
const TIME_ENTRIES_KEY = "timeEntries";
const PROJECTS_KEY = "projects";

// Hard stop for forgotten timers: a single time log never records more than this
export const MAX_TIMER_DURATION_HOURS = 6;
const MAX_TIMER_DURATION_MINUTES = MAX_TIMER_DURATION_HOURS * 60;

// Get preferences
interface Preferences {
  roundingInterval: string;
  todoistApiToken?: string;
}

// Returns the Todoist API token, or undefined when the preference is empty
export function getTodoistApiToken(): string | undefined {
  const preferences = getPreferenceValues<Preferences>();
  return preferences.todoistApiToken?.trim() || undefined;
}

// Interface for time entries stored in LocalStorage (with dates as strings)
interface StoredTimeEntry {
  id: string;
  description: string;
  startTime: string; // ISO string
  endTime: string | null; // ISO string or null
  projectId?: string;
  todoistTaskId?: string;
  plannedMinutes?: number;
  isActive: boolean;
}

// Time Entry Methods
export async function getTimeEntries(): Promise<TimeEntry[]> {
  const entriesJson = await LocalStorage.getItem<string>(TIME_ENTRIES_KEY);
  const rawEntries = entriesJson ? JSON.parse(entriesJson) : [];

  // Convert string dates to Date objects
  return rawEntries.map((entry: StoredTimeEntry) => ({
    ...entry,
    startTime: new Date(entry.startTime),
    endTime: entry.endTime ? new Date(entry.endTime) : null,
  }));
}

export async function saveTimeEntry(entry: TimeEntry): Promise<void> {
  // Get existing entries
  const entries = await getTimeEntries();
  const existingIndex = entries.findIndex((e) => e.id === entry.id);

  // Add or update the entry
  if (existingIndex >= 0) {
    entries[existingIndex] = entry;
  } else {
    entries.push(entry);
  }

  // Convert Date objects to strings for storage
  const entriesForStorage = entries.map((e) => ({
    ...e,
    startTime: e.startTime.toISOString(),
    endTime: e.endTime ? e.endTime.toISOString() : null,
  }));

  await LocalStorage.setItem(TIME_ENTRIES_KEY, JSON.stringify(entriesForStorage));
}

export async function deleteTimeEntry(entryId: string): Promise<void> {
  const entries = await getTimeEntries();
  const updatedEntries = entries.filter((e) => e.id !== entryId);

  // Convert Date objects to strings for storage
  const entriesForStorage = updatedEntries.map((e) => ({
    ...e,
    startTime: e.startTime.toISOString(),
    endTime: e.endTime ? e.endTime.toISOString() : null,
  }));

  await LocalStorage.setItem(TIME_ENTRIES_KEY, JSON.stringify(entriesForStorage));
}

// Gets the active timer if one exists
export async function getActiveTimer(): Promise<TimeEntry | null> {
  const entries = await getTimeEntries();
  return entries.find((entry) => entry.isActive) || null;
}

// Stops any active timer and returns it
// Automatically removes entries shorter than 1 minute
export async function stopActiveTimer(): Promise<TimeEntry | null> {
  const activeTimer = await getActiveTimer();

  if (activeTimer) {
    // Calculate the actual duration in minutes
    const startTime = activeTimer.startTime; // Now already a Date object
    const endTime = new Date();
    const actualDuration = calculateDuration(startTime, endTime);

    // If duration is less than 1 minute, remove the entry completely
    if (actualDuration < 1) {
      await deleteTimeEntry(activeTimer.id);
      return null;
    }

    // When parsing preferences
    let roundingInterval = 15; // Default to 15
    try {
      // Get the rounding interval from preferences
      const preferences = getPreferenceValues<Preferences>();
      roundingInterval = parseInt(preferences.roundingInterval, 10) || 15; // Default to 15 if not set
    } catch (error) {
      // Reached from the menu bar's automatic stop too, which runs as a background launch
      await reportError(error, "Error parsing preferences");
      // Default value is already set
    }

    // Round the duration according to the user's preference
    // We always want at least one interval for any timer that has been started and stopped
    // A timer that was left running is capped, so it can never record more than the maximum
    const roundedDuration = Math.min(roundDuration(actualDuration, roundingInterval), MAX_TIMER_DURATION_MINUTES);

    // Calculate a new end time based on the rounded duration
    // The end time should be at least the start time + one interval
    const roundedEndTime = new Date(startTime.getTime() + roundedDuration * 60 * 1000);

    // Update the timer with the rounded end time
    activeTimer.isActive = false;
    activeTimer.endTime = roundedEndTime;

    await saveTimeEntry(activeTimer);
    return activeTimer;
  }

  return null;
}

// Stops a timer that has been left running past the maximum duration
// Returns the stopped entry, or null when no timer needed stopping
export async function stopTimerIfOverMaxDuration(): Promise<TimeEntry | null> {
  const activeTimer = await getActiveTimer();

  if (!activeTimer) {
    return null;
  }

  const elapsedMinutes = calculateDuration(activeTimer.startTime, new Date());
  if (elapsedMinutes < MAX_TIMER_DURATION_MINUTES) {
    return null;
  }

  return stopActiveTimer();
}

// Project Methods
export async function getProjects(): Promise<Project[]> {
  const projectsJson = await LocalStorage.getItem<string>(PROJECTS_KEY);
  return projectsJson ? JSON.parse(projectsJson) : [];
}

export async function saveProject(project: Project): Promise<void> {
  const projects = await getProjects();
  const existingIndex = projects.findIndex((p) => p.id === project.id);

  if (existingIndex >= 0) {
    projects[existingIndex] = project;
  } else {
    projects.push(project);
  }

  await LocalStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
}

export async function deleteProject(projectId: string): Promise<void> {
  const projects = await getProjects();
  const updatedProjects = projects.filter((p) => p.id !== projectId);
  await LocalStorage.setItem(PROJECTS_KEY, JSON.stringify(updatedProjects));

  // Also remove project references from time entries
  const entries = await getTimeEntries();
  const updatedEntries = entries.map((entry) => {
    if (entry.projectId === projectId) {
      return { ...entry, projectId: undefined };
    }
    return entry;
  });

  // Convert Date objects to strings for storage
  const entriesForStorage = updatedEntries.map((e) => ({
    ...e,
    startTime: e.startTime.toISOString(),
    endTime: e.endTime ? e.endTime.toISOString() : null,
  }));

  await LocalStorage.setItem(TIME_ENTRIES_KEY, JSON.stringify(entriesForStorage));
}

export async function getProjectById(projectId: string): Promise<Project | undefined> {
  const projects = await getProjects();
  return projects.find((project) => project.id === projectId);
}
