# Time Logs Changelog

## [Readable Task List] - {PR_MERGE_DATE}

- Start Timer shows a sub-task of a Todoist task as `↳ Sub-task` below its parent task, so a long parent name no longer hides it
- The task list shows the link text of a Markdown link instead of the raw link

## [Planned Time Signal] - {PR_MERGE_DATE}

- A timer that you start on a Todoist task with a duration takes that duration as its planned time
- The menu bar shows the elapsed time and the planned time, for example `00:40 / 01:00`
- When the planned time is used up, the menu bar icon becomes a red warning sign and one sound plays, also while a macOS Focus is on
- Resume keeps the planned time of the time log that it resumes

## [Todoist Projects and Tasks] - {PR_MERGE_DATE}

- A new optional preference, Todoist API Token, lets the extension read your Todoist projects and tasks
- View Projects has a new action, Add Project from Todoist (`⇧⌘N`), that creates a project with the path and the colour of a Todoist project
- For such a project, Start Timer lists the tasks in the "In Progress" section of the Todoist project
- Start Timer shows the text field instead when the section is missing or has no tasks, or when Todoist cannot be used
- Daily Summary, Weekly Task Summary and the daily summary of Export Time Logs sum the time logs of one Todoist task in one row, also after the task is renamed in Todoist

## [Weekly Summaries] - {PR_MERGE_DATE}

- View Time Logs has a Weekly Summary view that shows the total hours for each project in a week, most time first
- A Weekly Task Summary view adds the tasks under each project, each summed for the week, with the same Resume, Edit and Delete actions as the Daily Summary
- `⌘D` now cycles through Detailed View, Daily Summary, Weekly Summary and Weekly Task Summary
- The current week shows the same progress ring as the current month

## [Menu Bar Refresh Fixes] - {PR_MERGE_DATE}

- Fixed the menu bar item keeping a stale time: showing a HUD or a failure toast during a background refresh threw "Toast API is not available when command is launched in background", which took down the render that was meant to update it
- The menu bar refreshes every 10 seconds instead of every 30, so the elapsed time keeps up
- A menu bar refresh that cannot be launched is now logged instead of silently ignored

## [Always-Visible Menu Bar Timer] - {PR_MERGE_DATE}

- The menu bar item now stays in place at all times, so it no longer vanishes after a timer is stopped and fails to come back the next day
- A filled dot in the project colour means a timer is running, a hollow grey one means none is
- The menu now offers Start Timer and View Time Logs, so a timer can be started without leaving the menu bar

## [Reliable Menu Bar Timer] - {PR_MERGE_DATE}

- Fixed the menu bar item sometimes not appearing after a timer was started
- The menu bar item now shows the right timer from its first frame instead of starting empty or stale
- Starting, stopping or deleting a timer from View Time Logs now updates the menu bar straight away
- The menu bar refreshes every 30 seconds instead of every minute

## [Compact Menu Bar and Timer Cap] - {PR_MERGE_DATE}

- The menu bar shows only the elapsed time; the project and task moved to the tooltip and the menu
- Timers left running for 6 hours are stopped automatically and recorded as exactly 6 hours
- Fixed a stale project name showing for a time log tracked without a project

## [Pick Projects from a List] - {PR_MERGE_DATE}

- Start Timer now shows a form with a dropdown of your existing projects instead of a free-text project argument
- Starting a timer no longer creates projects, so misspelling a name can no longer create a duplicate
- Projects are still created and edited in the View Projects command, reachable from Start Timer with `⌘P`

## [1.0.0] - 2025-04-04

### Features
- Complete time tracking solution with start and stop timer commands
- Project management with color coding and organization
- Detailed time logs view with filtering and search capabilities
- Summary and detailed view modes for time entries
- Export time logs to markdown with customizable formatting
- Menu bar timer that shows active time log for quick visibility
- Configurable time rounding (5, 10, 15, 30, or 60 minute intervals)
- Track time with or without project assignment
- Edit existing time entries with task descriptions and project assignments
- Monthly and project-based reporting views
- One-click timer controls for efficient workflow