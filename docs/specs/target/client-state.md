# State in the window and the connection

Group: Target
Identifier: CLS

## 1. Purpose

The window shows the state of the server and gives the user access to the workspaces.
The user needs to know when the state can be out of date.
The user needs a response to input when the server sends changes or terminal output.

## 2. Scope

This specification covers these subjects.

- The state connection.
- The Agents page.
- Terminal input and output.
- Open files.
- Error messages.
- Demo mode.

For the chat view, refer to `docs/specs/as-built/chat.md`.
For the preview, refer to `docs/specs/as-built/preview.md`.

## 3. Terms

| Name | Definition |
| --- | --- |
| Window | A browser tab or window that shows Mindhead. |
| Workspace | The container and resources for an agent. |
| Task | A record of work for an agent. |
| Agents page | The page with a table of agents. |
| State connection | The connection that carries state from the server to a window. |
| Snapshot | A complete copy of the state for a window at one revision. |
| Revision | A value that identifies a version of the state. |
| Update | A message with the changes between two revisions. |
| Continuity | The ability of the window to follow the state in revision order without a gap. |
| Recovery point | A revision that the server identifies for the window to reach after a loss of continuity. |
| Sort key | The value that sets the position of a row in the sort order. |
| Render | An operation that generates the display content. |
| Stale mark | A visible message that tells the user that the data can be out of date. |
| Terminal view | The part of the window that shows a terminal and accepts input for it. |
| Terminal connection | The connection that carries data between the terminal view and the server. |
| Terminal screen | The copy of the terminal display that the server sends to the terminal view. |
| Display budget | The maximum time that the window can use to display terminal output per display frame. |
| Gap mark | A visible message that identifies an omission in the terminal output. |
| Draft | The unsaved text for a file in the window. |
| Base version | The version of a file from which the user made a draft. |
| Conflict | A change to the base version of a file that does not match the draft. A deletion counts as a change. |
| Save version | The base version or the file version that the user approves as the basis for a write. |
| Demo mode | The mode that uses sample data for the product. |
| Reference workload | The approved conditions for the performance tests. |
| Unit test | A test of a component with controlled substitutes for its external dependencies. |

## 4. Requirements

### State transfer

- **CLS-1** If the window has no revision, the server must send a snapshot.
- **CLS-2** After a snapshot, the server must send updates for subsequent state changes during normal operation.
- **CLS-3** The server must identify the start revision and the end revision of each update.
- **CLS-4** If an update ends at or before the window revision, the window must ignore it.
- **CLS-5** If an update skips or overlaps the window revision, the window must start recovery without that update.
- **CLS-6** The window must display each accepted revision as a complete state.
- **CLS-7** If the server cannot supply the updates necessary for recovery, the server must send a snapshot.

### State connection

- **CLS-8** The window must have a maximum of one active or in-progress state connection at a time.
- **CLS-9** The window must ignore events and asynchronous results from an obsolete connection.
- **CLS-10** After a connection failure, the window must retry at the approved intervals until recovery or access refusal.
- **CLS-11** If the server refuses access, the window must show the sign-in screen and suspend retries until credentials change.
- **CLS-12** Until the first snapshot arrives, the window must show the status of the state connection.
- **CLS-13** If the window loses continuity, the window must keep its last complete state on screen with a stale mark.
- **CLS-14** After loss of continuity, the window must keep the stale mark until it reaches the recovery point.
- **CLS-15** The window must detect a silent state connection or a missed update before the approved timeout.

### Agents page

- **CLS-16** If the update changes neither list membership nor sort keys, the Agents page must skip a new sort.
- **CLS-17** If an update does not change a row, the Agents page must skip a new render of its content.
- **CLS-18** After an update, the Agents page must match the row content and order for an equivalent snapshot.

### Terminal

- **CLS-19** Until the terminal view displays the terminal screen for its live connection, the terminal view must mark input unavailable.
- **CLS-20** If terminal input is unavailable, the terminal view must disable its input controls.
- **CLS-21** If the terminal connection fails, the terminal view must release its input focus.
- **CLS-22** If the terminal view cannot accept input, the terminal view must not queue input for later transmission.
- **CLS-23** After a connection failure, the terminal view must tell the user that the terminal can contain incomplete input.
- **CLS-24** The window must display terminal output in order with the approved display budget.
- **CLS-25** The window must keep the amount of terminal output that waits for display below the approved limit.
- **CLS-26** If the window omits terminal output because of the limit, the window must show a gap mark.
- **CLS-27** After a gap in terminal output, the window must get a new terminal screen before it displays more output.

### Open files

- **CLS-28** If the user opens a file, the window must read that file.
- **CLS-29** If an open file changes outside the window, the window must read that file again before the approved time limit.
- **CLS-30** After recovery of the state connection, the window must read each open file again.
- **CLS-31** After a file change notice or connection loss, the window must show the stale mark until it verifies the file.
- **CLS-32** If a new read succeeds and there is no draft, the window must display the new file content.
- **CLS-33** If a read finds a conflict, the window must show a conflict message in the file tab.
- **CLS-34** If there is a conflict, the window must keep the draft until the user selects the draft or file version.
- **CLS-35** If the file differs from the save version, the server must refuse the write.

### Errors, demo mode, and limits

- **CLS-36** If an action fails, the window must show the error on the screen that accepts the action.
- **CLS-37** In demo mode, the window must meet these requirements through the same client path as in normal mode.
- **CLS-38** Under the reference workload, the server must keep the state update traffic per window below the approved byte limit.
- **CLS-39** Under the reference workload, the window must meet the approved time limits for state display and response to input.
- **CLS-40** The project must include unit tests for the state and terminal connection lifecycles.

## 5. Verification

### State transfer

| ID | Test procedure |
| --- | --- |
| CLS-1 | Open a window with no revision. Check for a snapshot. |
| CLS-2 | Use the record cases below. Check that each update contains only the differences. |
| CLS-3 | Read the revisions of two successive updates. Compare the end revision of the first with the start revision of the second. |
| CLS-4 | Send an accepted update again. Check that the window keeps its state. |
| CLS-5 | Skip an update. Check that the window starts recovery and does not apply the next update. Repeat with an overlap. |
| CLS-6 | Send an update with two changes to related records. Observe the display for a mixture of revisions. |
| CLS-7 | Disconnect the window. Remove the updates that it needs. Connect the window again and check for a snapshot. |

Use these record cases for CLS-2.

- An addition.
- A change.
- A removal.

### State connection

| ID | Test procedure |
| --- | --- |
| CLS-8 | Trigger two connection attempts at the same time. Count the connections that are open or in progress. |
| CLS-9 | Delay a result from a failed connection until a new connection opens. Deliver the old message and result. Check for a change of state or an extra retry. Repeat with a terminal connection. |
| CLS-10 | Make successive attempts fail for each connection type. Measure the retry intervals. Restore the server and check for recovery. |
| CLS-11 | Refuse the credentials. Check for the sign-in screen and check that retries stop. Supply valid credentials and check for a new connection. |
| CLS-12 | Delay the first snapshot. Check the status message before the snapshot arrives. |
| CLS-13 | Disconnect a window that has state. Open each screen with server state and check for the stale mark. Repeat with an update gap. |
| CLS-14 | Open a new connection and delay the recovery data. Check for the stale mark until the window applies the state through the recovery point. |
| CLS-15 | Stop all server messages without a close event. Measure the time to detect the failure. Repeat with a lost final update and an idle connection. Check that a healthy idle connection stays current. |

### Agents page

| ID | Test procedure |
| --- | --- |
| CLS-16 | Select a sort order. Change a value outside that sort order. Count new sorts. |
| CLS-17 | Change one row without a clock tick or user action. Count new renders of the content of the other rows. |
| CLS-18 | Set a search filter and sort order. Compare the rows and their order after an update and after an equivalent snapshot. |

### Terminal

| ID | Test procedure |
| --- | --- |
| CLS-19 | Delay the terminal screen after the connection opens. Check the input status before and after the terminal screen appears. Repeat after a connection loss. |
| CLS-20 | Use the input cases below. Check that each sends no input before the terminal screen appears. |
| CLS-21 | Give the terminal input focus. Disconnect its connection and check the focus. |
| CLS-22 | Try input during an interruption. Restore the connection and check for transmission of that input. |
| CLS-23 | Send part of a command and break the connection. Check the terminal view for the message about incomplete input. |
| CLS-24 | Send a burst of known output below the limit for output that waits for display. Measure the work per display frame and compare the output with the original order. |
| CLS-25 | Send output above the rate that the window can display. Measure the maximum amount that waits for display. |
| CLS-26 | Cause the window to omit output. Check for the gap mark. |
| CLS-27 | Delay the new terminal screen after an omission. Check the order of the new terminal screen and the subsequent output. |

Use these input cases for CLS-20.

- The keyboard.
- The clipboard.
- The touch keys.
- A file drop.

### Open files

| ID | Test procedure |
| --- | --- |
| CLS-28 | Open two paths in the same workspace. Open the same path in a different workspace. Observe each read request. |
| CLS-29 | Change the file from an agent. Repeat with a file that Git ignores. Measure the time to the new read in each case. |
| CLS-30 | Change an open file when the connection is down. Observe the read request after recovery. |
| CLS-31 | Delay the read after an external change. Repeat after a connection loss. Check for the stale mark during each delay and after a read error. |
| CLS-32 | Change an open text file with no draft. Compare its new display with the file. Repeat with an image. |
| CLS-33 | Edit a draft and change the file from an agent. Check for a conflict message before a save request. Repeat with a deletion. |
| CLS-34 | Cause a conflict. Check the draft before the user selects a version. Check that each choice uses the correct version. |
| CLS-35 | Change a file again after approval and before the write. Check that the server refuses the write. Compare the file with the last external change. |

### Errors, demo mode, and limits

| ID | Test procedure |
| --- | --- |
| CLS-36 | Cause a manual sign-in error. Check for the error on the sign-in screen. Cause an action to fail on each other screen with actions. Check the error on that screen. |
| CLS-37 | Inspect the client path in each mode. Check for equivalent results in the demo cases below. |
| CLS-38 | Run the reference workload. Count the state update bytes per window during the approved interval. Compare the result with the limit. |
| CLS-39 | Run the reference workload. Measure the time from a server change to its display. Measure the time from user input to its visible effect during a terminal burst. |
| CLS-40 | Run the unit tests. Check for the cases below. |

Use these demo cases for CLS-37.

- Recover the state after an update gap.
- Send shell input with two distinct terminals open. Check that the echo goes only to the correct terminal.
- Save a file. Read it again and compare its contents with the text from the save action.

Use these state connection cases for CLS-40.

- The first connection.
- A retry after loss.
- A gap in revisions.
- A new connection before recovery completes.
- An event or a probe result from an obsolete connection.
- An access refusal.
- A silent connection with no close event.

Use these terminal connection cases for CLS-40.

- An interruption before the first terminal screen.
- A close event after the terminal screen.
- A new terminal connection before the terminal screen.
- Input during the interruption.
- A late event from an obsolete connection.

## 6. Present behavior

The server sends a snapshot to each window on connection and on each state event.
The controller groups state events with a timer of `40 ms`.
Each state event can send the full state for one small change.
Sources `src/server/server.ts:172–178` and `src/core/controller.ts:206–214`.

The review reports a snapshot size of `722 KB` for `60 workspaces` and `240 tasks`.
The code shows the full transfer. The review does not give the measurement data.
The controller assembles full collections, and the server serializes the result for each window.
Sources `src/core/controller.ts:124–164` and `src/server/server.ts:172–178`.

The window replaces its state object on each snapshot.
The Agents page builds its lists again and renders the contents of every row.
If a sort is active, the Agents page sorts the selected list again.
The status and summary functions can scan the Inbox and tasks for a row.
An unrelated update can cause this work again.

Source locations

- `src/web/store.ts:105–106`
- `src/web/store.ts:167–171`
- `src/web/pages/agents.tsx:36–44`
- `src/web/pages/agents.tsx:94–105`
- `src/web/attention.ts:35–69`
- `src/web/attention.ts:103–106`
- `src/web/attention.ts:117–126`
- `src/web/ui/table.tsx:29–31`
- `src/web/ui/table.tsx:44–51`
- `src/web/ui/table.tsx:100–109`

The window removes the connection-loss message when the connection opens, before a snapshot can replace the old state.
An old connection can finish its access probe after a new connection opens.
That result can schedule a retry that closes the new connection.

Source locations

- `src/web/main.tsx:36–40`
- `src/web/main.tsx:130`
- `src/web/store.ts:159–180`

The terminal view can take focus and accept keys when the connection cannot send them.
An interruption can leave only part of a command on the terminal.
The window passes each output chunk directly to `xterm` without a display budget.

Source locations

- `src/web/terminal.tsx:73–94`
- `src/web/terminal.tsx:126–127`
- `src/web/terminal.tsx:140–149`

The file tree reads its open folders again when the workspace change mark changes.
The file tab reads the file when the workspace or path changes.
The save action reads the file again for a conflict check.
An agent can change the file without a refresh or a stale mark in the open tab.

Source locations

- `src/web/files.tsx:93–103`
- `src/web/files.tsx:184–204`
- `src/web/files.tsx:234–259`
- `src/web/files.tsx:278–294`

The sign-in form sends a manual sign-in error to the queue for error messages.
Only the main screen shows that queue.
A user can get no error message on the sign-in screen.

Source locations

- `src/web/main.tsx:36–50`
- `src/web/main.tsx:130–131`
- `src/web/store.ts:250–258`

The demo uses the product window with a separate source of data and actions.
The demo terminal sends the shell echo to every client that has a timer entry.
The demo reports success for a file write without a change to the file data.
These results can hide errors or show false results in the demo.

Source locations

- `src/server/server.ts:63–69`
- `src/server/server.ts:138–140`
- `src/demo/index.ts:28–44`
- `src/demo/backend.ts:44–69`
- `src/demo/api.ts:403–409`

The demo server test opens and closes state and terminal connections and checks the first message from each.
No unit test covers the window through a connection failure and recovery.
Sources `tests/unit/demo.test.ts:363–374` and `src/web/store.ts:159–180`.

## 7. Open items

### Capacity and limits

Select the reference workload and its environment.

| Workspaces | Tasks | Windows |
| --- | --- | --- |
| `60` | `240` | `2` |
| `120` | `480` | `4` |

Use the first option for the initial limit because the review gives a baseline at that scale.

Use a fixed data set with `25 single-record changes per second` for `60 seconds` and a terminal burst of `1 MiB/s` for `10 seconds`.
Use changes that set one workspace or task status, with no other state changes.
Use one reference browser and host. Record the conditions for the test.

Select the byte limit and the time limits for CLS-38 and CLS-39.
Use `100 KiB per second` of state update payload per window as the limit.
Use a baseline test if you need a different limit.
Count the payload bytes before compression and exclude the first snapshot and recovery data from this measurement.
Use a limit of `250 ms` from a state change to its display.
Use a limit of `100 ms` from input to local feedback during the terminal burst.
If these limits fail on the reference host, measure each delay before you select a larger limit.

Select a terminal display budget and a limit for output that waits for display.
Use `4 ms per display frame` and less than `256 KiB per terminal view`, or select limits from measurements on the reference host.
Start with these values to make time for user input.
For CLS-24, measure the browser work for terminal output in each display frame.

### Recovery

Select a fixed retry interval or a delay that increases to a limit.
Use these retry intervals in sequence.

- `1 second`.
- `2 seconds`.
- `4 seconds`.
- `8 seconds`.
- `10 seconds` for each subsequent retry.

Select the time limit to detect a silent state connection or a missed update.
Use `15 seconds` as an initial limit, or select a longer limit if the reference network needs it.

Select one of two recovery methods.

- Send a snapshot after each loss of continuity.
- Use a limited history of updates with a snapshot if necessary.

Use the limited history to reduce traffic after a short interruption.

### Open file refresh

Select notices for each file or periodic checks of open files.
Use notices for each file with a periodic check if the source of notices cannot cover that file.
Select the maximum time from an external change or a deletion to a new read.
Use `2 seconds` for a visible tab and `10 seconds` for a hidden tab, or use one limit for all open tabs.
Use the two limits to reduce file reads for hidden tabs.
