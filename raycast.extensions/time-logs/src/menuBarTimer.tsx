import { Color, Icon, Image, LaunchType, MenuBarExtra, environment, launchCommand, showHUD } from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { useEffect, useRef, useState } from "react";
import {
  MENU_BAR_UPDATE_DELAY_MS,
  RunningTimer,
  getCachedRunningTimer,
  getRunningTimer,
  isPlannedTimeUsedUp,
  playPlannedTimeSoundIfDue,
} from "./menuBar";
import { MAX_TIMER_DURATION_HOURS, stopActiveTimer, stopTimerIfOverMaxDuration } from "./storage";
import { calculateDuration, formatDuration, reportError, sleep } from "./utils";

// A background launch has no UI attached, so the HUD and the Toast both throw there. The throw
// would take down the render, which is the one thing that updates the menu bar item.
async function announce(message: string): Promise<void> {
  if (environment.launchType === LaunchType.Background) {
    return;
  }

  await sleep(MENU_BAR_UPDATE_DELAY_MS);
  await showHUD(message);
}

// A hollow grey dot means no timer is running, and a filled dot in the project colour means one is.
// A red warning sign means the running timer has used up its planned time.
function getTimerIcon(runningTimer: RunningTimer | null, now: Date): Image.ImageLike {
  if (!runningTimer) {
    return { source: Icon.Circle, tintColor: Color.SecondaryText };
  }

  if (isPlannedTimeUsedUp(runningTimer, now)) {
    return { source: Icon.Warning, tintColor: Color.Red };
  }

  return { source: Icon.CircleFilled, tintColor: runningTimer.projectColor ?? Color.Green };
}

export default function Command() {
  const [cachedTimer] = useState(getCachedRunningTimer);
  const {
    data: loadedTimer,
    isLoading,
    revalidate,
  } = usePromise(getRunningTimer, [], {
    // This background refresh is the only code that runs while the user works, so it also plays the
    // planned time sound. Raycast can end the command when loading ends, and onData runs before that.
    onData: (freshTimer) => {
      if (freshTimer) {
        playPlannedTimeSoundIfDue(freshTimer, new Date());
      }
    },
  });

  // Render from the cached mirror until the fresh read lands, so the item is right from the first frame
  const runningTimer = loadedTimer === undefined ? cachedTimer : loadedTimer;

  // A timer left running past the maximum duration is stopped in the background.
  // showHUD ends the command, so this runs after the menu bar has been rendered.
  const isAutoStopping = useRef(false);
  useEffect(() => {
    if (isAutoStopping.current) {
      return;
    }

    isAutoStopping.current = true;
    stopTimerIfOverMaxDuration()
      .then(async (autoStoppedTimer) => {
        if (!autoStoppedTimer) {
          return;
        }

        await revalidate();
        await announce(`Timer stopped automatically after ${MAX_TIMER_DURATION_HOURS} hours`);
      })
      .catch((error) => reportError(error, "Error updating timer"))
      .finally(() => {
        isAutoStopping.current = false;
      });
  }, [revalidate]);

  // Function to handle stopping the timer directly from menubar
  const handleStopTimer = async () => {
    if (!runningTimer) {
      return;
    }

    try {
      // Get the timer info before stopping it
      const projectPrefix = runningTimer.projectName ? `${runningTimer.projectName} — ` : "";
      const timerInfo = `${projectPrefix}${runningTimer.description || "Untitled"} timer stopped`;

      const stoppedTimer = await stopActiveTimer();

      // Show the idle menu bar item first, the HUD ends the command
      await revalidate();

      // A timer shorter than 1 minute is discarded rather than stopped
      await announce(stoppedTimer ? timerInfo : "Discarded! Entries shorter than 1 min are removed");
    } catch (error) {
      await reportError(error, "Error stopping timer");
    }
  };

  const openCommand = async (name: string) => {
    await launchCommand({ name, type: LaunchType.UserInitiated }).catch((error) =>
      reportError(error, "Error opening command"),
    );
  };

  const now = new Date();

  // The menu bar shows times only, the project and task live in the tooltip and the menu
  const elapsedTime = runningTimer ? formatDuration(calculateDuration(new Date(runningTimer.startedAt), now)) : "";
  // A timer with a planned time shows both times, for example "00:40 / 01:00"
  const timerTime =
    runningTimer?.plannedMinutes === undefined
      ? elapsedTime
      : `${elapsedTime} / ${formatDuration(runningTimer.plannedMinutes)}`;
  const timerName = runningTimer
    ? `${runningTimer.projectName ?? "Unassigned"} — ${runningTimer.description || "No Description"}`
    : "";

  const icon = getTimerIcon(runningTimer, now);

  // The item stays in the menu bar whether or not a timer is running, so the icon alone answers
  // "am I tracking right now?". Returning null would remove the item, and Raycast only brings a
  // removed item back on the next background refresh, which macOS is free to delay.
  return (
    <MenuBarExtra
      icon={icon}
      title={timerTime}
      tooltip={runningTimer ? timerName : "No Timer Running"}
      isLoading={isLoading}
    >
      <MenuBarExtra.Section title="Timer">
        {runningTimer ? (
          <>
            <MenuBarExtra.Item icon={icon} title={timerName} subtitle={timerTime} />
            <MenuBarExtra.Item icon={Icon.Stop} title="Stop Timer" onAction={handleStopTimer} />
          </>
        ) : (
          <MenuBarExtra.Item icon={Icon.Clock} title="No Timer Running" />
        )}
      </MenuBarExtra.Section>

      <MenuBarExtra.Section title="Actions">
        <MenuBarExtra.Item
          icon={Icon.Play}
          title={runningTimer ? "Start Another Timer" : "Start Timer"}
          onAction={() => openCommand("startTimer")}
        />
        <MenuBarExtra.Item icon={Icon.List} title="View Time Logs" onAction={() => openCommand("viewLogs")} />
      </MenuBarExtra.Section>
    </MenuBarExtra>
  );
}
