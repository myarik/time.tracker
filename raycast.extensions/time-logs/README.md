# Time Logs

Track, manage, and export time logs on tasks and projects with this simple and powerful Raycast extension.

<img src="./assets/extension-icon.png" width="70" />

## Features

- **Start and stop timers** for different tasks, picking the project from a list
- **View and manage** all your time entries in one place
- **Organize time entries** by project
- **Todoist projects and tasks** as the project and the task of a time log
- **Weekly summaries** of the hours spent on each project, and on each task within a project
- **Export time logs** as markdown for easy reporting
- **Menu bar timer** always in the menu bar, showing at a glance whether a timer is running
- **Planned time signal** for a Todoist task that has a duration: a red warning sign and one sound when the time is used up
- **Automatic stop** of any timer left running for 6 hours
- **Time rounding** to your preferred interval (5, 10, 15, 30, or 60 minutes)
- **Automatic cleanup** of entries shorter than 1 minute
- **Seamless integration** with Raycast's UI and UX guidelines

## Commands

### Start Timer
Pick a project from the list of projects you already have, type the task, and the timer starts.
Projects are never created here, so a typo can no longer produce a duplicate project.
Leave the project on **No Project** to track a task without one.

Press `⌘P` to jump to **View Projects** when you need to create a project first.

A project that you add from Todoist in **View Projects** is a linked project. For a linked project, the
**Task** field is a list of the tasks in the "In Progress" section of the Todoist project, sub-tasks
included. A sub-task is below its parent task and has `↳` before its name. A link in a task shows only its
link text. Pick a task from the list and start the timer.

When the Todoist task has a duration in minutes or hours, that duration is the planned time of the timer.
**Menu Bar Timer** tells you when the planned time is used up.

The form shows the text field and the reason instead of the list when:

- The Todoist project has no "In Progress" section
- The "In Progress" section has no tasks
- Todoist cannot be used: no API token is set, Todoist rejects the token, the project is not in Todoist
  any more, or Todoist cannot be reached

You can type the task and start the timer in each of these cases. The form waits for Todoist for 5 seconds
at most.

### Stop Timer
Stop the currently running timer.

```
Stop Timer
```

### View Time Logs
View and manage all your time logs. Filter by date, project, or search by task description.

Press `⌘D` to cycle through four views:

- **Detailed View** lists every time log
- **Daily Summary** merges the same task within a day
- **Weekly Summary** shows the total hours for each project that week, most time first
- **Weekly Task Summary** adds the tasks under each project, each summed for the week

**Daily Summary** and **Weekly Task Summary** sum the time logs of one Todoist task in one row, also after
you rename the task in Todoist. The row shows the task text of the newest time log of that task.
**Detailed View** shows the text that each time log stored.

```
View Time Logs
```

### View Projects
View and manage all your projects, along with their associated time logs.

Press `⇧⌘N` to run **Add Project from Todoist** and pick a Todoist project. This needs the
**Todoist API Token** preference. The new project gets the Todoist colour and the Todoist path as its name,
for example `Work / Website` for the sub-project Website of the project Work.

A project from Todoist has a **Todoist** tag. It has no **Edit Project** action, because Todoist owns its
name and colour. When you open View Projects, the extension updates both from Todoist.

```
View Projects
```

### Export Time Logs
Export your time logs as markdown for reporting or analysis.

With **Export Daily Summary** on, the export sums the time logs of one Todoist task in one line for each day,
also after you rename the task in Todoist. The line shows the task text of the newest time log of that task.
With it off, each line shows the text that the time log stored.

```
Export Time Logs
```

### Menu Bar Timer
Stays in the menu bar at all times, so one glance tells you whether you are tracking. A filled dot in
the project colour means a timer is running, a hollow grey one means none is.

While a timer runs it shows the elapsed time, for example `01:23`. Hover to see the project and task
in the tooltip, or open the menu to read them and stop the timer. The menu also starts a timer and
opens View Time Logs, so you never have to leave the menu bar to begin tracking.

A timer with a planned time shows both times, for example `00:40 / 01:00`. When the elapsed time reaches
the planned time, the dot becomes a red warning sign and the extension plays one sound. The sound is not a
notification, so a macOS Focus does not silence it. The timer keeps running until you stop it.

- The planned time comes from the duration of the Todoist task when the timer starts. A task with no
  duration, or with a duration in days, gives no planned time
- **Resume** in View Time Logs keeps the planned time of the time log that it resumes
- The check runs with the menu bar refresh, so the signal can be 10 seconds late, or later after sleep
- A muted Mac plays no sound. The red warning sign still shows

A timer left running for 6 hours is stopped automatically and recorded as exactly 6 hours, so a
forgotten timer cannot inflate a time log. Stopping such a timer by hand records the same 6 hours.

```
Menu Bar Timer
```

## Preferences

- **Time Rounding Interval**: Choose how to round your time entries (5, 10, 15, 30, or 60 minutes)
- **Todoist API Token**: Your personal API token from Todoist (Settings, Integrations, Developer). It is
  optional, and needed only for Todoist projects and tasks

## Installation

1. Install Raycast if you haven't already: [Get Raycast](https://www.raycast.com/)
2. Open Raycast and search for "Store"
3. Search for "Time Logs" in the Raycast Store
4. Click "Install"

## Development

```bash
# Clone the repository
git clone https://github.com/damianredecki/time-logs.git

# Navigate to the project directory
cd time-logs

# Install dependencies
npm install

# Run in development mode
npm run dev
```

## Screenshots

*To view screenshots of the extension in action, please check the extension page in the Raycast Store.*

## Feedback & Contributions

If you have any feedback or want to contribute to this extension, please:
- Open an issue or pull request on the GitHub repository

## License

MIT