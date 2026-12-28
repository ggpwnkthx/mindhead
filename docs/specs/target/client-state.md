# State in the window and the connection

Group: Target
Identifier: CLS

## 1. Purpose

The window shows the state of the server and gives the person access to the workspaces.
The person needs to know when the state can be out of date.
The person needs a response to input when the server sends changes or terminal output.

## 2. Scope

This specification includes these subjects.

- The state connection.
- The Agents page.
- Terminal input and output.
- Open files.
- Error messages.
- Demo mode.

For the chat view, refer to `as-built/chat.md`.
For the preview, refer to `as-built/preview.md`.
For the text for a value that is not known, and for the states of a host, refer to `target/engine-results.md`.

The names of the workspace states, for example `stopping` and `unreachable`, are in tables 1 and 3 of `target/lifecycle.md`.
LFC-7 to LFC-9 tell which state the window shows.
The state `unreachable` is about one workspace. The stale mark is about the data in the window.

This specification replaces this as-built requirement:

- CLS-2 replaces CMP-15: the server does not send the full state after each state change.

## 3. Terms

| Term | Definition |
| --- | --- |
| window | The Mindhead user interface in a browser tab. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| workspace | The containers, the volumes and the network of one agent. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| task | A unit of work for an agent. |
| not known | The result when the controller cannot tell if the engine did the command. |
| shown state | The state that a client shows. It is the stored state or `unreachable`. |
| Agents page | The page with a table of agents. |
| state connection | The connection that carries state from the server to a window. |
| full state | A complete copy of the state that the server sends to a window. |
| revision | A value that identifies a version of the state. |
| update | A message with the changes between two revisions. |
| continuity | The condition in which the window follows the state in revision order without a gap. |
| recovery point | A revision that the server identifies for the window to reach after a loss of continuity. |
| sort key | The value that sets the position of a row in the sort order. |
| render | An operation that makes the display content. |
| stale mark | A visible message that tells the person that the data can be out of date. |
| terminal view | The part of the window that shows a terminal and accepts input for it. |
| terminal connection | The connection that carries data between the terminal view and the server. |
| terminal screen | The copy of the terminal display that the server sends to the terminal view. |
| display budget | The maximum time that the window can use to display terminal output in one display frame. |
| gap mark | A visible message that identifies an omission in the terminal output. |
| file draft | The unsaved text for a file in the window. |
| base version | The version of a file from which the person made a file draft. |
| conflict | A change to the base version of a file that does not match the file draft. A deletion is also a change. |
| save version | The base version, or the file version that the person approves for a write. |
| demo mode | The mode that uses sample data for the product. |
| reference workload | The approved conditions for the performance tests. |
| unit test | A test of a component with controlled replacements for its external dependencies. |

## 4. Requirements

### State transfer

- **CLS-1** If the window has no revision, the server must send a full state.
- **CLS-2** After a full state, the server must send updates for later state changes during normal operation.
- **CLS-3** The server must identify the start revision and the end revision of each update.
- **CLS-4** If an update ends at or before the window revision, the window must ignore it.
- **CLS-5** If an update skips or overlaps the window revision, the window must start recovery without that update.
- **CLS-6** The window must display the complete state of each accepted revision.
- **CLS-7** If the server cannot supply the updates necessary for recovery, the server must send a full state.

### State connection

- **CLS-8** The window must have a maximum of one state connection that is open or in progress.
- **CLS-9** The window must ignore events and asynchronous results from an obsolete connection.
- **CLS-10** After a connection failure, the window must retry at the approved intervals until recovery or access refusal.
- **CLS-11** If the server refuses access, the window must show the sign-in screen and stop retries until the credentials change.
- **CLS-12** Until the first full state arrives, the window must show the status of the state connection.
- **CLS-13** If the window loses continuity, the window must keep its last complete state on screen with a stale mark.
- **CLS-14** After loss of continuity, the window must keep the stale mark until it reaches the recovery point.
- **CLS-15** The window must detect a silent state connection or a missed update before the approved timeout.

### Agents page

- **CLS-16** If the update changes neither list membership nor sort keys, the Agents page must skip a new sort.
- **CLS-17** If an update does not change a row, the Agents page must skip a new render of its content.
- **CLS-18** After an update, the Agents page must match the row content and order for an equivalent full state.

### Terminal

- **CLS-19** Until the terminal view displays the terminal screen for its live connection, it must show that input is unavailable.
- **CLS-20** If terminal input is unavailable, the terminal view must set its input controls to off.
- **CLS-21** If the terminal connection fails, the terminal view must release its input focus.
- **CLS-22** If the terminal view cannot accept input, the terminal view must not queue input for later transmission.
- **CLS-23** After a connection failure, the terminal view must tell the person that the terminal can contain incomplete input.
- **CLS-24** The window must display terminal output in order with the approved display budget.
- **CLS-25** The window must keep the amount of terminal output that waits for display below the approved limit.
- **CLS-26** If the window omits terminal output because of the limit, the window must show a gap mark.
- **CLS-27** After a gap in terminal output, the window must get a new terminal screen before it displays more output.

### Open files

- **CLS-28** If the person opens a file, the window must read that file.
- **CLS-29** If an open file changes outside the window, the window must read that file again before the approved time limit.
- **CLS-30** After recovery of the state connection, the window must read each open file again.
- **CLS-31** After a file change notice or connection loss, the window must show the stale mark until it reads the file.
- **CLS-32** If a new read succeeds and there is no file draft, the window must display the new file content.
- **CLS-33** If a read finds a conflict, the window must show a conflict message in the file tab.
- **CLS-34** On a conflict, the window must keep the file draft until the person selects the file draft or file version.
- **CLS-35** If the file differs from the save version, the server must refuse the write.

### Errors, demo mode, and limits

- **CLS-36** If an action fails, the window must show the error on the screen that accepts the action.
- **CLS-37** In demo mode, the window must meet these requirements through the client path of normal mode.
- **CLS-38** Under the reference workload, the server must keep the state update traffic per window below the approved byte limit.
- **CLS-39** Under the reference workload, the window must meet the approved time limits for state display and response to input.
- **CLS-40** The project must include unit tests for the state and terminal connection lifecycles.

## 5. Verification

### State transfer

| Requirement | Procedure |
| --- | --- |
| CLS-1 | Open a window with no revision. Look for a full state. |
| CLS-2 | Use the record cases below. Make sure that each update contains only the differences. |
| CLS-3 | Read the revisions of two successive updates. Compare the end revision of the first with the start revision of the second. |
| CLS-4 | Send an accepted update again. Make sure that the window keeps its state. |
| CLS-5 | Skip an update. Make sure that the window starts recovery and does not apply the next update. Repeat with an overlap. |
| CLS-6 | Send an update with two changes to related records. Look for a mixture of revisions on the display. |
| CLS-7 | Disconnect the window. Remove the updates that it needs. Connect the window again and look for a full state. |

Use these record cases for CLS-2.

- An addition.
- A change.
- A removal.

### State connection

| Requirement | Procedure |
| --- | --- |
| CLS-8 | Start two state connections at the same time. Count the connections that are open or in progress. |
| CLS-9 | Delay a result from a failed connection until a new connection opens. Deliver the old message and result. Look for a change of state or one retry too many. Repeat with a terminal connection. |
| CLS-10 | Make many connections of each type fail in sequence. Measure the retry intervals. Start the server again and look for recovery. |
| CLS-11 | Refuse the credentials. Look for the sign-in screen and make sure that retries stop. Give valid credentials and look for a new connection. |
| CLS-12 | Delay the first full state. Examine the status message before the full state arrives. |
| CLS-13 | Disconnect a window that has state. Open each screen with server state and look for the stale mark. Repeat with an update gap. |
| CLS-14 | Open a new connection and delay the recovery data. Look for the stale mark until the window applies the state through the recovery point. |
| CLS-15 | Stop all server messages without a close event. Measure the time to detect the failure. Repeat with a lost final update and an idle connection. Make sure that a healthy idle connection stays current. |

### Agents page

| Requirement | Procedure |
| --- | --- |
| CLS-16 | Select a sort order. Change a value outside that sort order. Count new sorts. |
| CLS-17 | Change one row without a clock tick or an action of the person. Count new renders of the content of the other rows. |
| CLS-18 | Set a search filter and sort order. Compare the rows and their order after an update and after an equivalent full state. |

### Terminal

| Requirement | Procedure |
| --- | --- |
| CLS-19 | Delay the terminal screen after the connection opens. Examine the input status before and after the terminal screen appears. Repeat after a connection loss. |
| CLS-20 | Use the input cases below. Make sure that each sends no input before the terminal screen appears. |
| CLS-21 | Give the terminal input focus. Disconnect its connection and examine the focus. |
| CLS-22 | Try input during an interruption. Open the connection again. Make sure that the window does not send that input. |
| CLS-23 | Send part of a command and break the connection. Examine the terminal view for the message about incomplete input. |
| CLS-24 | Send a burst of known output below the limit for output that waits for display. Measure the work per display frame and compare the output with the original order. |
| CLS-25 | Send output above the rate that the window can display. Measure the maximum amount that waits for display. |
| CLS-26 | Cause the window to omit output. Look for the gap mark. |
| CLS-27 | Delay the new terminal screen after an omission. Examine the order of the new terminal screen and the next output. |

Use these input cases for CLS-20.

- The keyboard.
- The clipboard.
- The touch keys.
- A file drop.

### Open files

| Requirement | Procedure |
| --- | --- |
| CLS-28 | Open two paths in the same workspace. Open the same path in a different workspace. Look at each read request. |
| CLS-29 | Change the file from an agent. Repeat with a file that Git ignores. Measure the time to the new read in each case. |
| CLS-30 | Change an open file when the connection is down. Look at the read request after recovery. |
| CLS-31 | Delay the read after an external change. Repeat after a connection loss. Look for the stale mark during each delay and after a read error. |
| CLS-32 | Change an open text file with no file draft. Compare its new display with the file. Repeat with an image. |
| CLS-33 | Edit a file draft and change the file from an agent. Look for a conflict message before a save request. Repeat with a deletion. |
| CLS-34 | Cause a conflict. Examine the file draft before the person selects a version. Make sure that each choice uses the correct version. |
| CLS-35 | Change a file again after approval and before the write. Make sure that the server refuses the write. Compare the file with the last external change. |

### Errors, demo mode, and limits

| Requirement | Procedure |
| --- | --- |
| CLS-36 | Cause a manual sign-in error. Look for the error on the sign-in screen. Cause an action to fail on each other screen with actions. Examine the error on that screen. |
| CLS-37 | Examine the client path in each mode. Look for equivalent results in the demo cases below. |
| CLS-38 | Run the reference workload. Count the state update bytes per window during the approved interval. Compare the result with the limit. |
| CLS-39 | Run the reference workload. Measure the time from a server change to its display. Measure the time from input to its visible effect during a terminal burst. |
| CLS-40 | Run the unit tests. Look for the cases below. |

Use these demo cases for CLS-37.

- Recover the state after an update gap.
- Send shell input with two distinct terminals open. Make sure that the echo goes only to the correct terminal.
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

The server sends a full state to each window on connection and on each state event.
The controller groups state events with a timer of `40 ms`.
Each state event can send the full state for one small change.
Sources `src/server/server.ts:172–178` and `src/core/controller.ts:206–214`.

The review reports a full state size of `722 KB` for `60 workspaces` and `240 tasks`.
The code shows the full transfer. The review does not give the measurement data.
The controller assembles full collections, and the server serializes the result for each window.
Sources `src/core/controller.ts:124–164` and `src/server/server.ts:172–178`.

The window replaces its state object on each full state.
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

The window removes the connection-loss message when the connection opens, before a full state can replace the old state.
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
The save action reads the file again to look for a conflict.
An agent can change the file without a refresh or a stale mark in the open tab.

Source locations

- `src/web/files.tsx:93–103`
- `src/web/files.tsx:184–204`
- `src/web/files.tsx:234–259`
- `src/web/files.tsx:278–294`

The sign-in form sends a manual sign-in error to the queue for error messages.
Only the main screen shows that queue.
A person can get no error message on the sign-in screen.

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

The demo server test opens and closes state and terminal connections and examines the first message from each.
No unit test shows the window during a connection failure and recovery.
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
Use a limit of `100 KiB per second` of state update payload per window.
Use a baseline test if you need a different limit.
Count the payload bytes before compression and exclude the first full state and recovery data from this measurement.
Use a limit of `250 ms` from a state change to its display.
Use a limit of `100 ms` from input to local feedback during the terminal burst.
If these limits fail on the reference host, measure each delay before you select a larger limit.

Select a terminal display budget and a limit for output that waits for display.
Use `4 ms per display frame` and less than `256 KiB per terminal view`, or select limits from measurements on the reference host.
Start with these values to make time for input.
For CLS-24, measure the browser work for terminal output in each display frame.

### Recovery

Select a fixed retry interval or a delay that increases to a limit.
Use these retry intervals in sequence.

- `1 second`.
- `2 seconds`.
- `4 seconds`.
- `8 seconds`.
- `10 seconds` for each next retry.

Select the time limit to detect a silent state connection or a missed update.
Use `15 seconds` for the initial limit, or select a longer limit if the reference network needs it.

Select one of two recovery methods.

- Send a full state after each loss of continuity.
- Use a limited history of updates with a full state if necessary.

Use the limited history to reduce traffic after a short interruption.

### Open file refresh

Select notices for each file or periodic checks of open files.
Use notices for each file with a periodic check if the source of notices does not include that file.
Select the maximum time from an external change or a deletion to a new read.
Use `2 seconds` for a visible tab and `10 seconds` for a hidden tab, or use one limit for all open tabs.
Use the two limits to reduce file reads for hidden tabs.
