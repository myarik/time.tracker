// menuBar.ts
// Keeps the menu bar item in step with the active timer.
//
// The menu bar command is relaunched every 10 seconds and after every start or stop.
// Reading LocalStorage is asynchronous, so the first render of each launch would have
// nothing to show. To avoid that, the last known running timer is mirrored in the
// synchronous Cache, and each launch renders from the mirror until the fresh read lands.
import { Cache, LaunchType, launchCommand } from "@raycast/api";
import { spawn } from "child_process";
import { getActiveTimer, getProjectById } from "./storage";
import { calculateDuration } from "./utils";

// The running time log as the menu bar renders it. Plain JSON-safe data, because it is cached.
export interface RunningTimer {
  timeEntryId: string;
  description: string | null;
  projectName?: string; // Undefined while the time log is not assigned to a project
  projectColor?: string; // Undefined while the time log is not assigned to a project
  startedAt: number; // Epoch milliseconds
  plannedMinutes?: number; // Undefined while the time log has no planned time
}

const RUNNING_TIMER_CACHE_KEY = "runningTimer";
// Holds the id of the time log that the planned time sound was last played for
const PLANNED_TIME_SOUND_CACHE_KEY = "plannedTimeSoundTimeEntryId";
const cache = new Cache();

// The macOS command line player, and the system sound that says "the planned time is used up"
const SOUND_PLAYER_PATH = "/usr/bin/afplay";
const PLANNED_TIME_SOUND_PATH = "/System/Library/Sounds/Glass.aiff";

// Raycast does not apply the last render straight away, so an action that ends the
// menu bar command has to give it a moment first
export const MENU_BAR_UPDATE_DELAY_MS = 250;

// The running timer as of the last read, available synchronously for the first render
export function getCachedRunningTimer(): RunningTimer | null {
  const cached = cache.get(RUNNING_TIMER_CACHE_KEY);
  return cached ? JSON.parse(cached) : null;
}

// Reads the running timer from storage and refreshes the mirror the menu bar renders from first
export async function getRunningTimer(): Promise<RunningTimer | null> {
  const timer = await getActiveTimer();

  // The timer and its project are loaded together, so the two can never render out of step
  const project = timer?.projectId ? await getProjectById(timer.projectId) : undefined;

  const runningTimer: RunningTimer | null = timer
    ? {
        timeEntryId: timer.id,
        description: timer.description,
        projectName: project?.name,
        projectColor: project?.color,
        startedAt: timer.startTime.getTime(),
        plannedMinutes: timer.plannedMinutes,
      }
    : null;

  cache.set(RUNNING_TIMER_CACHE_KEY, JSON.stringify(runningTimer));
  return runningTimer;
}

// True when the timer has a planned time and has run for that long
export function isPlannedTimeUsedUp(runningTimer: RunningTimer, now: Date): boolean {
  if (runningTimer.plannedMinutes === undefined) {
    return false;
  }

  return calculateDuration(new Date(runningTimer.startedAt), now) >= runningTimer.plannedMinutes;
}

// Plays one sound for a timer that has used up its planned time. A sound is not a notification,
// so a macOS Focus does not silence it.
export function playPlannedTimeSoundIfDue(runningTimer: RunningTimer, now: Date): void {
  const isSoundPlayedForTimer = cache.get(PLANNED_TIME_SOUND_CACHE_KEY) === runningTimer.timeEntryId;
  if (isSoundPlayedForTimer || !isPlannedTimeUsedUp(runningTimer, now)) {
    return;
  }

  // Remembered before the sound starts: the menu bar command is relaunched every 10 seconds,
  // and each launch would play the sound again
  cache.set(PLANNED_TIME_SOUND_CACHE_KEY, runningTimer.timeEntryId);

  // The player runs detached, so the sound plays to the end after the menu bar command has ended
  const soundPlayer = spawn(SOUND_PLAYER_PATH, [PLANNED_TIME_SOUND_PATH], { detached: true, stdio: "ignore" });
  soundPlayer.on("error", (error) => console.error("Could not play the planned time sound", error));
  soundPlayer.unref();
}

// Relaunch the menu bar command so it shows the current timer.
// Background is the launch type Raycast documents for refreshing a menu bar command;
// UserInitiated instead behaves as if the user had opened the menu.
//
// This is the only thing that updates the menu bar item between background refreshes, so when it
// fails the item keeps whatever its last render produced. The failure is logged rather than
// swallowed, because the two reasons it fails are both worth seeing: the menu bar command is
// disabled, or its background refresh has never been activated.
export async function refreshMenuBar(): Promise<void> {
  // Refresh the mirror first, so the relaunched command is right from its first render
  await getRunningTimer();

  try {
    await launchCommand({ name: "menuBarTimer", type: LaunchType.Background });
  } catch (error) {
    console.error("Could not refresh the menu bar timer. Is its background refresh activated?", error);
  }
}
