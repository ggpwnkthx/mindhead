# Client state

Domain: Window
Identifier: CLS

## 1. Purpose

The window shows the state of the server and gives the person access to the workspaces.
The person needs to know when the state can be out of date.
The person needs a response to input when the server sends changes or terminal output.

## 2. Scope

This specification includes these subjects:

- the state connection, with a full state first and updates after
- how the window shows the states of workspaces and hosts
- the Agents page
- terminal input and output
- open files
- error messages
- the signs for states: a word, a shape and a color
- the language of the window
- demo mode.

It does not include these subjects:

- The chat view. Chat includes it.
- The preview. Preview includes it.
- The states of a workspace and their transitions. Lifecycle includes them.
- The results of engine commands, the values that are not known and the host checks. Engine results includes them.
- The components, the server token and the sign-in code. Components includes them.

## 3. Terms

| Term | Definition |
| --- | --- |
| window | The Mindhead user interface in a browser tab. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| workspace | The containers, the volumes and the network of one agent. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| task | A unit of work for an agent. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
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
| terminal | The text interface that gives input to a program and shows its output. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| WebSocket | A connection that carries messages in both directions after the initial HTTP request. |
| sign-in code | A temporary value that a client exchanges for the server token. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. |
| MiB | A mebibyte, or 1048576 bytes. |
| engine | Podman or Docker on a host. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| engine command | One call of the engine program on a host. |
| host check | One examination of a host by the controller. The controller does it again and again. |
| agent state | The condition of an agent at one time, for example `working` or `idle`. Table 1 of Agent status gives the values. |
| sample data | The projects, workspaces, conversations and files that demo mode shows. All of them are fictional. |
| error message | The text that tells a person about an operation that failed. |
| sign | A word, a shape and a color that together show one state. |
| network fault | The condition of a `running` workspace that has no route to its network. |
| local storage | The browser storage that keeps values for a site after the window closes. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |
| takeover | The operation that makes a controller the owner of a workspace that it did not own. |

## 4. Concepts

### The window and the server

The controller runs a server on the machine of the person.
The window is a web application that the server gives to a browser.
The window shows what the server knows about hosts, projects, workspaces, tasks and other items.
This collection of data is the state.

The window sends an action as one request, for example "stop this workspace".
The server token goes with each request.
If the server token is wrong, the server refuses the request and the window shows a sign-in screen.

A state connection and a terminal connection are WebSocket connections.
Such a connection stays open, and each side can send messages at any time.

### Full state, update and revision

The state changes frequently, for example when an agent finishes a step.
A new window has no data, so the server first sends it the full state.
After that, the server sends only updates.
An update has the additions, changes and removals between two revisions.

A revision tells which version of the state the window has.
Each update names its start revision and its end revision.
The window applies an update only if it starts at the window revision.
An older update changes nothing.
An update that skips or overlaps the window revision shows that the window missed data.

Other specifications use "snapshot" for a copy of work in a repository.
This specification uses "full state" for the first complete picture of the state.

### Continuity and recovery

The window has continuity when it applied each change in order up to the newest revision.
It loses continuity when the state connection fails, when an update does not arrive or when the connection is silent.
A silent connection is one that stays open but carries no data, for example after a network change.

Recovery gets the window back to a complete and current state.
The server identifies a recovery point for this.
The server sends the updates that the window does not have, or a new full state.
For this, the server keeps a limited history of updates. A short interruption then costs little traffic.

A silent connection shows no error. The server thus sends its present revision at a fixed interval, also when nothing changes.
If no message arrives for 15 seconds, the window knows that the connection is silent.
The same message shows a last update that did not arrive.
The window is current again only when it reaches the recovery point.
An open connection alone does not show that the data is current.

### Stale mark

During a loss of continuity, the window still shows the last state that it has.
This state is useful, but it can be wrong.
The stale mark tells the person this.

The stale mark is about the data in the window.
The state `unreachable` is different: it is about one workspace that the controller cannot reach.

### States of workspaces and hosts

Lifecycle gives each workspace a stored state.
The shown state is the stored state, or `unreachable` when the controller cannot tell if the workspace operates.

| State | Definition |
| --- | --- |
| `creating` | A start is in progress. |
| `running` | The main container runs, the supervisor answers, and the start is complete. |
| `stopping` | A stop is in progress. |
| `stopped` | An engine answer showed that no container of the workspace runs. |
| `error` | A start or a removal failed. After a failed removal, a container can still run. |
| `removing` | A removal is in progress. |
| `unreachable` | The controller cannot tell if the workspace operates. The stored state does not change. |

In a `running` workspace, the agent also has a state.
Agent status gives the agent states.

A host has the state `online`, `connecting` or `offline`.
An `online` host can answer the controller but give no list of its containers.
Engine results calls this a container list that is not known.

### Signs for states

A sign tells a state with three things: a word, a shape and a color.
Some persons do not see the difference between two colors, and a screen reader reads only the word.
Thus the color never has information that the word and the shape do not have.

There are five colors. Each one has a constant meaning, also in other parts of the window:

- blue for work in progress
- green for a good condition
- amber for a condition that needs a person or that is not known
- red for a failure
- gray for an object that does not operate.

Table 1: The signs of workspaces and hosts

| State or condition | Word | Shape | Color |
| --- | --- | --- | --- |
| Workspace `creating` | "Setting up" | Ring with a gap | Blue |
| Workspace `running`, without an agent state | "Ready" | Full circle | Green |
| Workspace `stopping` | "Stopping" | Empty square | Gray |
| Workspace `stopped` | "Stopped" | Full square | Gray |
| Workspace `error` | "Failed" | Cross | Red |
| Workspace `removing` | "Removing" | Circle with a minus | Gray |
| Workspace `unreachable` | "Cannot be reached" | Circle with a question mark | Amber |
| Network fault of a `running` workspace | "No network" | Line with a break | Red |
| Adopted workspace | "Adopted" | Two rings that connect | Gray |
| Archived workspace | "Archived" | Box | Gray |
| Host `online` | "Online" | Full circle | Green |
| Host `connecting` | "Connecting" | Ring with a gap | Blue |
| Host `offline` | "Offline" | Circle with a diagonal line | Red |
| Container list that is not known | "Containers not known" | Circle with a question mark | Amber |
| A different value that is not known | "Not known" | Circle with a question mark | Amber |

Table 2: The signs of an agent in a `running` workspace

| Agent state or condition | Word | Shape | Color |
| --- | --- | --- | --- |
| `starting` | "Agent starts" | Ring with a gap | Blue |
| `working` | "Working" | Three points | Blue |
| `idle` | "Ready" | Full circle | Green |
| `idle`, with a result that the person did not see | "Done" | Check mark | Green |
| `waiting`, for a person | "Needs you" | Diamond with an exclamation mark | Amber |
| `waiting`, for a different agent | "Waits for an agent" | Two vertical lines | Gray |
| `signed-out` | "Signed out" | Key | Amber |
| `limited` | "Limit reached" | Clock | Amber |
| `failed` | "Turn failed" | Triangle with an exclamation mark | Red |
| `exited` | "Agent ended" | Circle with a vertical line | Gray |
| `unknown` | "Agent state not known" | Circle with a question mark | Amber |

A `running` workspace shows the sign of its agent. The network fault is a second sign adjacent to it, because the agent can still operate.
The stale mark is not a sign of an object. It has the words "No contact with Mindhead. This data is old."

An adopted workspace has an owner that is a different controller. This controller has no link to it, and this is not a fault.
The window thus shows no `unreachable` for it. It shows "Adopted" and what the engine tells: "Containers run", "Containers stopped" or "Containers not known".
A person who wants more uses the takeover.

### The Agents page

The Agents page is a table with one row for each agent.
The person can filter the rows and select the value that sets their order. This value is the sort key.
When many agents work, updates arrive continuously, and most of them change only one row.
If the window sorts and renders the full table after each update, it answers the input of the person late.
Thus the window can keep the order and the rows that an update does not change.

### Terminal connection and input

A terminal in a workspace is a text screen of a program, for example a shell or a harness.
The terminal view shows a copy of that screen.
The person types in the view, and the terminal connection carries the bytes to the program.

When a terminal connection opens, the server first sends the terminal screen.
It then sends the output when it occurs.
The view cannot know the current screen before it has the terminal screen.

It is not safe to keep input and send it later.
The terminal can change during an interruption.
A kept key press can answer a different question, or run a command that the person no longer wants.
An interruption can also leave only part of a command in the terminal, and only the person can examine it.

A dropped or pasted file is also input.
The window saves the file in `/home/agent/drops` in the workspace and types the path into the terminal.
Git does not track this directory.

### Output that is faster than the display

A program can write output faster than a browser can draw it.
The display budget limits the time to show output in one display frame, so that the window still accepts input.
Output that waits for the display has a limit.
A display frame at 60 frames per second has approximately 16 ms. The display budget of 4 ms leaves the other time for the input and for the page.
When the window omits output, the screen copy is wrong until it gets a new terminal screen.

### Open files, file draft and conflict

The person can open a file of a workspace and edit it.
The agent can change the same file at the same time.
The server can tell the window about such a change with a message, the file change notice.
The window can also examine an open file again and again.
Notices are fast, but their source does not include each file, for example a file that git ignores.
The window thus uses notices for each open file, together with periodic checks.
The checks of a hidden tab are less frequent, because each one costs a read in the workspace.

The window keeps two versions.
The base version is the file content when the person started the file draft.
The file draft is the text that the person has and did not save.

A conflict occurs when the file changes away from the base version and the new content differs from the file draft.
Only the person can then select the file draft or the file version.
The server refuses a write if the file differs from the save version.
Thus a change of the agent is not lost without a decision of the person.

### Demo mode

Demo mode shows the product with sample data.
The server runs without a controller and without real workspaces.
The window uses the same paths to read and to change data as in normal mode.

### Data in the browser

The local storage of the browser keeps only the view preferences and the text that a person did not send.
All other data comes from the server. DAT-41 of Data model gives the rule.

### Language

The window has one language in the first complete case: English.
A second language needs a translation of each error and each instruction, and a test of each.
Text from outside stays in its language.

### The limits

The limits of this specification apply under the reference workload in table 1 of Performance.
It has 60 workspaces, 240 tasks, 2 windows and 25 changes of one record in each second.
The byte limit is for the state updates before compression. It does not include a full state or the data of a recovery.

## 5. Requirements

### State transfer

- **CLS-1** If the window has no revision, the server must send a full state.
- **CLS-2** After a full state, the server must send updates for later state changes during normal operation.
- **CLS-3** The server must identify the start revision and the end revision of each update.
- **CLS-4** If an update ends at or before the window revision, the window must ignore it.
- **CLS-5** If an update skips or overlaps the window revision, the window must start recovery without that update.
- **CLS-6** The window must display the complete state of each accepted revision.
- **CLS-7** If the server cannot supply the updates necessary for recovery, the server must send a full state.

### State connection

- **CLS-48** At least each 5 seconds, the server must send its present revision on each state connection.
- **CLS-49** The server must keep the updates of the last 5 minutes for a recovery, up to 8 MiB.
- **CLS-8** The window must have a maximum of one state connection that is open or in progress.
- **CLS-9** The window must ignore events and asynchronous results from an obsolete connection.
- **CLS-10** After a connection failure, the window must retry after 1, 2, 4 and 8 seconds, and then at intervals of 10 seconds.
- **CLS-11** If the server refuses access, the window must show the sign-in screen and stop retries until the credentials change.
- **CLS-12** Until the first full state arrives, the window must show the status of the state connection.
- **CLS-13** If the window loses continuity, the window must keep its last complete state on screen with a stale mark.
- **CLS-14** After loss of continuity, the window must keep the stale mark until it reaches the recovery point.
- **CLS-15** The window must detect a silent state connection or a missed update in at most 15 seconds.

### States of workspaces and hosts

- **CLS-41** The window must show the shown state of each workspace on each screen that lists that workspace.
- **CLS-42** The window must use different words for each of these workspace states:

  - `creating`
  - `running`
  - `stopping`
  - `stopped`
  - `error`
  - `removing`
  - `unreachable`.
- **CLS-43** If the window shows an agent state for a `running` workspace, it must not use words of another workspace state.
- **CLS-44** For an `unreachable` workspace, the window must not show an agent state as current.
- **CLS-45** The window must use different words for the stale mark and for the state `unreachable`.
- **CLS-46** The window must use different words for the host states `online`, `connecting` and `offline`.
- **CLS-47** The window must show the condition of ENG-28 of Engine results with words that differ from the host states.
- **CLS-50** The window must show each state of tables 1 and 2 with its word, its shape and its color.
- **CLS-51** If a `running` workspace has no network route, the window must show the network fault adjacent to the agent state.
- **CLS-52** For an adopted workspace, the window must show "Adopted" and its container state, and not `unreachable`.
- **CLS-53** The window must show no agent state for an adopted workspace.

### Agents page

- **CLS-16** If an update changes neither list membership nor sort keys, the Agents page must not sort again.
- **CLS-17** If an update does not change a row, the Agents page must not render the row content again.
- **CLS-18** After an update, the Agents page must match the row content and order for an equivalent full state.

### Terminal

- **CLS-19** Until the terminal view shows the terminal screen of its live connection, it must show that input is unavailable.
- **CLS-20** If terminal input is unavailable, the terminal view must set its input controls to off.
- **CLS-21** If the terminal connection fails, the terminal view must release its input focus.
- **CLS-22** If the terminal view cannot accept input, it must not keep that input to send it later.
- **CLS-23** After a connection failure, the terminal view must tell the person that the terminal can contain incomplete input.
- **CLS-24** The window must display terminal output in order and use at most 4 ms of each display frame for it.
- **CLS-25** For each terminal view, the window must keep at most 256 KiB of terminal output that waits for display.
- **CLS-26** If the window omits terminal output because of the limit, the window must show a gap mark.
- **CLS-27** After a gap in terminal output, the window must get a new terminal screen before it displays more output.

### Open files

- **CLS-28** If the person opens a file, the window must read that file.
- **CLS-29** If an open file changes outside the window, the window must read it in 2 seconds, or 10 for a hidden tab.
- **CLS-54** For each open file, the server must send file change notices to the window.
- **CLS-55** If an open file has no source of notices, the window must examine it at the intervals of CLS-29.
- **CLS-30** After recovery of the state connection, the window must read each open file again.
- **CLS-31** After a file change notice or connection loss, the window must show the stale mark until it reads the file.
- **CLS-32** If a new read succeeds and there is no file draft, the window must display the new file content.
- **CLS-33** If a read finds a conflict, the window must show a conflict message in the file tab.
- **CLS-34** On a conflict, the window must keep the file draft until the person selects the file draft or file version.
- **CLS-35** If the file differs from the save version, the server must refuse the write.

### Errors, language, demo mode and limits

- **CLS-56** The window must show its own texts in English.
- **CLS-36** If an action fails, the window must show the error on the screen that accepts the action.
- **CLS-37** In demo mode, the window must meet these requirements through the client path of normal mode.
- **CLS-38** Under the reference workload, the server must keep the state update traffic per window below 100 KiB in each second.
- **CLS-39** Under the reference workload, the window must show a state change in 250 ms and respond to input in 100 ms.
- **CLS-40** The project must include unit tests for the life cycles of the state connection and the terminal connection.

## 6. Verification

### State transfer

| Requirement | Procedure |
| --- | --- |
| CLS-1 | Open a window with no revision. Look for a full state. |
| CLS-2 | Add, change and remove a record. Make sure that each update has only the differences. |
| CLS-3 | Read two successive updates. Make sure that the second starts at the end revision of the first. |
| CLS-4 | Send an accepted update again. Make sure that the window keeps its state. |
| CLS-5 | Skip an update. Make sure that the window starts recovery and does not apply the next one. Repeat with an overlap. |
| CLS-6 | Send an update with two changes to related records. Make sure that the display never mixes two revisions. |
| CLS-7 | Disconnect the window. Remove the updates that it needs. Connect it again and look for a full state. |

### State connection

| Requirement | Procedure |
| --- | --- |
| CLS-8 | Start two state connections at the same time. Count the connections that are open or in progress. |
| CLS-9 | Delay a result from a failed connection until a new one opens. Deliver it. Make sure that the state does not change and no extra retry starts. Repeat with a terminal connection. |
| CLS-10 | Make connections of each type fail in sequence. Make sure that the intervals are 1, 2, 4, 8, 10 and 10 seconds. Start the server again and look for recovery. |
| CLS-11 | Refuse the credentials. Look for the sign-in screen and make sure that retries stop. Give valid credentials and look for a new connection. |
| CLS-12 | Delay the first full state. Look for the connection status before it arrives. |
| CLS-13 | Disconnect a window that has state. Open each screen with server state and look for the stale mark. Repeat with an update gap. |
| CLS-14 | Open a new connection and delay the recovery data. Make sure that the stale mark stays until the window reaches the recovery point. |
| CLS-15 | Stop all server messages, but keep the connection open. Make sure that the stale mark comes in at most 15 seconds. Repeat with a lost final update. Make sure that a healthy idle connection stays current. |
| CLS-48 | Change no state for 60 seconds. Read the messages of two windows. Make sure that the largest interval is 5 seconds and that each message has the present revision. |
| CLS-49 | Disconnect a window for 4 minutes with some changes. Connect it. Make sure that it gets updates and no full state. Repeat with 6 minutes and with more than 8 MiB of changes. Make sure that it gets a full state. |

### States of workspaces and hosts

| Requirement | Procedure |
| --- | --- |
| CLS-41, CLS-42 | Put a test workspace into each shown state. Look at each screen that lists it. Make sure that each state has its own words. |
| CLS-43 | Put the agent of a `running` workspace into each agent state. Compare the words with the words of the other workspace states. |
| CLS-44 | Make a workspace with a busy agent `unreachable`. Make sure that the window does not show the agent as busy now. |
| CLS-45 | Disconnect the window and also make a workspace `unreachable`. Compare the two texts. |
| CLS-46 | Show a host in each of the three states. Compare the words. |
| CLS-47 | Make an `online` host give no list of containers. Make sure that the window shows this condition with its own words. |
| CLS-50 | Cause each row of tables 1 and 2. Compare the word, the shape and the color in the dark and the light theme. Repeat with a grayscale display and with forced colors. Make sure that no two states of one table look the same without color, unless their words differ. |
| CLS-51 | Remove the gate of a workspace with a busy agent and prevent a new one. Make sure that the window shows "Working" and "No network". Repair the gate. Make sure that only "Working" stays. |
| CLS-52, CLS-53 | Adopt a workspace that runs. Make sure that the window shows "Adopted" and "Containers run", and no agent state. Stop its containers. Make sure that the window shows "Containers stopped". |

### Agents page

| Requirement | Procedure |
| --- | --- |
| CLS-16 | Select a sort order. Change a value that the order does not use. Count the sorts. |
| CLS-17 | Change one row without a clock tick or an action of the person. Count the renders of the other rows. |
| CLS-18 | Set a search filter and sort order. Compare the rows after an update and after an equivalent full state. |

### Terminal

| Requirement | Procedure |
| --- | --- |
| CLS-19 | Delay the terminal screen after the connection opens. Look at the input status before and after it arrives. Repeat after a connection loss. |
| CLS-20 | Try the keyboard, the clipboard, the touch keys and a file drop before the terminal screen. Make sure that none sends input. |
| CLS-21 | Give the terminal input focus. Disconnect it and look at the focus. |
| CLS-22 | Type during an interruption. Open the connection again. Make sure that the window does not send that input. |
| CLS-23 | Send part of a command and break the connection. Look for the message about incomplete input. |
| CLS-24 | Send a burst of known output below the limit. Make sure that the work in each display frame is at most 4 ms. Compare the output with its order. |
| CLS-25 | Send output faster than the window can display it. Make sure that the largest amount that waits is 256 KiB. |
| CLS-26 | Make the window omit output. Look for the gap mark. |
| CLS-27 | Delay the new terminal screen after an omission. Make sure that the screen comes before the next output. |

### Open files

| Requirement | Procedure |
| --- | --- |
| CLS-28 | Open two paths in one workspace, and the same path in another workspace. Look at each read request. |
| CLS-29 | Change the file from an agent. Repeat with a file that git ignores. Make sure that the new read comes in 2 seconds for a visible tab and in 10 for a hidden tab. |
| CLS-54, CLS-55 | Open a tracked and an ignored file. Change the two from an agent. Make sure that a notice arrives for the first, and that a periodic check finds the second. |
| CLS-30 | Change an open file when the connection is down. Look for a read request after recovery. |
| CLS-31 | Delay the read after an external change, and after a connection loss. Look for the stale mark during the delay and after a read error. |
| CLS-32 | Change an open text file with no file draft. Compare its display with the file. Repeat with an image. |
| CLS-33 | Edit a file draft and change the file from an agent. Look for a conflict message before a save request. Repeat with a deletion. |
| CLS-34 | Cause a conflict. Make sure that the file draft stays until a selection, and that each selection uses the correct version. |
| CLS-35 | Change a file again after approval and before the write. Make sure that the server refuses the write and keeps the external change. |

### Errors, demo mode and limits

| Requirement | Procedure |
| --- | --- |
| CLS-56 | Set the browser to a different language. Open each page and cause an error on each. Make sure that all texts of the window are in English. |
| CLS-36 | Cause a sign-in error and look for it on the sign-in screen. Make an action fail on each other screen with actions. |
| CLS-37 | In demo mode, recover after an update gap. Type in two terminals and check the echo. Save a file and read it again. |
| CLS-38 | Run the reference workload. Count the state update bytes of each window. Make sure that no second has more than 100 KiB. |
| CLS-39 | Run the reference workload. Measure the time from a server change to its display, and from input to its effect during a terminal burst. Make sure that the values are below 250 ms and 100 ms. |
| CLS-40 | Run the unit tests. Look for the cases below. |

Use these state connection cases for CLS-40:

- the first connection
- a retry after loss
- a gap in revisions
- a new connection before recovery completes
- an event or a probe result from an obsolete connection
- an access refusal
- a silent connection that stays open.

Use these terminal connection cases for CLS-40:

- an interruption before the first terminal screen
- the end of the connection after the terminal screen
- a new terminal connection before the terminal screen
- input during the interruption
- a late event from an obsolete connection.
