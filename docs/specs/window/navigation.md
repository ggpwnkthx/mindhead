# Navigation

Domain: Window
Identifier: NAV

## 1. Purpose

A person can have many agents at work on more than one machine.
The window must bring the person to the item that needs them, and to each other item in a few steps.
This specification gives the pages of the window, their addresses, and the Inbox with everything that waits for the person.

## 2. Scope

This specification includes:

- the pages of the window, and the parts that stay on each page
- the sign-in screen
- the Inbox, the sequence of its entries, and the notifications
- the Agents page, the board view and the task graph
- the page of an agent and its views
- the page addresses, and the return to a place
- the settings pages: where a setting is and where its value comes from
- narrow screens.

This specification does not include:

- the state connection, the stale mark, the words for states, the terminal view and open files. Refer to CLS-1 to CLS-56 of Client state.
- the contents of the Chat view. Refer to CHT-1 to CHT-52 of Chat.
- the contents of the Preview view. Refer to PRV-1 to PRV-52 of Preview.
- the contents of the Files, Changes and Tests views, and the comparison of agents. Refer to REV-1 to REV-59 of Review.
- the search and the contents of the Timeline view. Refer to SRC-1 to SRC-52 of Search.
- the use of the window with a keyboard or a screen reader. Refer to ACC-1 to ACC-57 of Accessibility.
- the server token and the sign-in code. Refer to CMP-12 to CMP-14 and CMP-43 of Components.
- the rules for a publication, a login, a skill, a host and the use of a service. Refer to GIT-31 to GIT-46, GIT-54, GIT-55 and GIT-59 of Git flow, SKL-20 to SKL-26 and SKL-54 to SKL-56 of Skills, HST-1 to HST-66 of Hosts and USG-1 to USG-49 of Usage. LGN-1 to LGN-46 of Logins give the rules for a login.
- the status of a task and the problems of a task. Refer to SUP-6 and SUP-20 to SUP-24 of Supervision.
- the values that a project gives to a new agent. Refer to PRJ-13 to PRJ-18 of Projects.
- the sequence of messages to an agent. Refer to DLV-23 to DLV-35, DLV-45 and DLV-49 of Delivery.

## 3. Terms

| Term | Definition |
| --- | --- |
| window | The Mindhead user interface in a browser tab. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
| sign-in code | A temporary value that a client exchanges for the server token. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| workspace | The containers, the volumes and the network of one agent. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| harness prompt | A question of the harness in the terminal that can use the next input as an answer. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| goal | The result that the person wants for a project. |
| task | A unit of work for an agent. |
| task queue | The tasks that wait for a start. |
| dependency | A task that must be `done` before a different task can start. |
| acceptance | The decision to mark a task as `done`. |
| start limit | The maximum number of attempts in a project until the person renews the limit. |
| turn | The work of an agent in response to one input. |
| report | The message in which an agent gives its result. |
| skill | A separate set of instructions and files for a specific operation. |
| login | A credential for an account, or a set of credential files for a project. |
| terminal | The text interface that gives input to a program and shows its output. |
| conversation | The history that a harness keeps and can continue after a new start. |
| `maybe` | The mark for a delivery that needs a person to check the terminal before a retry. |
| Send now | The command that sends a message before the other messages in the message queue. |
| stale mark | A visible message that tells the person that the data can be out of date. |
| state connection | The connection that carries state from the server to a window. |
| store | The database in which the controller keeps its records. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| volume | A file system that the engine manages and keeps when a container stops. |
| model | The software that selects actions from instructions and observations. |
| repository | The git repository of the workspace, in `/workspace`. |
| usage limit | A limit of a service that makes the service refuse more requests. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| terminal view | The part of the window that shows a terminal and accepts input for it. |
| Inbox | The part of the window with the needs list and the finished list. |
| needs list | The list of items that need action from the person. |
| Agents page | The page with a table of agents. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. |
| saved work | A snapshot that is in the mirror. |
| archived mark | A stored value that puts a workspace out of use. An archived workspace cannot start. |
| local storage | The browser storage that keeps values for a site after the window closes. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| preview | The part of the window that shows a port of a workspace. |
| page | The full contents of the window at one page address. |
| view | A part of the page of an agent or a project that a person selects, for example the chat. |
| page address | The text after `#` in the browser address. It names the page, the view and the selected item. |
| entry | One item of the Inbox, with its cause and its actions. |
| finished list | The second list of the Inbox. It has the results that no person examined and that need no action. |
| seen mark | The time at which a person last examined an agent in the window. |
| board view | The page that shows the tasks and agents of a project as cards in columns. |
| task graph | The picture of the tasks of a project with their dependencies. |
| notification | A message of the browser that the operating system shows outside the browser tab. |
| setup command | The command of a project that prepares a new workspace before the agent starts. |
| agent request | A request that an agent sends to the controller through the supervisor. |
| public skill | A skill in a public repository. |
| agent state | The condition of an agent at one time, for example `working` or `idle`. Table 1 of Agent status gives the values. |
| test run | One execution of a test command in a workspace, with its result. |
| screen reader | A program that speaks the contents of the screen or sends them to a braille display. |
| CSS pixel | The unit of length of the browser. Its size on the screen changes with the zoom. |
| first complete case | The one set of items for which the product is complete, with tests, before a second set comes. |
| confirmation request | An operation that waits in the Inbox until a person confirms or refuses its effect. |
| network fault | The condition of a `running` workspace that has no route to its network. |
| schedule | A record that tells Mindhead to send a text or to start work at specified times. |

## 4. Concepts

### 4.1 The parts of the window

The window has a navigation and one page.
The navigation stays the same on each page. It has a link to each section of table 1, the search and the command for a new agent.
It also has a short list of agents: the open agent, the agents that need the person, the agents that the person pinned, and the agents at work.

Table 1. The sections of the window

| Section | Contents |
| --- | --- |
| Overview | Each project with its goal, its progress, its agents and the causes that hold tasks. |
| Inbox | The part of the window with the needs list and the finished list. |
| Usage | How much of each plan or key the agents used. |
| Agents | The Agents page: all agents in a table. |
| Projects | All projects. The page of one project has the board view, the task graph, issues, the comparison and its settings. |
| Settings | The values for the window, logins, harnesses, models, hosts, skills, templates and schedules. |

The page of a project and the page of an agent have views.
Only one view is in front, but a wide window can keep the conversation adjacent to a different view.

### 4.2 The sign-in screen

The server accepts only a client that has the server token.
A person gets access with a sign-in link, which the command `mindhead` opens or prints.
The link contains a sign-in code after `#code=`. The code operates one time and only for a short time.
The window sends the code to the server and gets the server token.

Three different problems look the same if the window does not separate them:

- The server refuses the code, because a person used it before or because it is too old.
- The server does not answer.
- The browser has no server token, or its server token is not valid now.

The sign-in screen is a screen of its own. The other parts of the window are not there.
Thus a message that only the navigation or a page can show does not reach the person.

### 4.3 The Inbox

The Inbox has two lists.
The needs list contains the problems and questions that wait for the person.
The finished list contains results. Nothing waits for them, thus the window does not count them.

Table 2. The entries of the needs list

| Group | Entry | Action that ends the entry |
| --- | --- | --- |
| 1 | A question of an agent to the person | An answer |
| 1 | A request to publish a branch | An approval or a refusal |
| 1 | A request to use a public skill | An approval or a refusal |
| 1 | An external address of a repository that waits for an approval | An approval or a refusal |
| 1 | A harness prompt | Input in the terminal |
| 1 | An agent without a valid login | A sign-in or a key |
| 1 | A project at its start limit | A renewal of the limit |
| 2 | A confirmation request | A confirmation or a refusal |
| 2 | A removal that waits for a loss confirmation | A loss confirmation, or the end of the removal request |
| 3 | A failed start of a workspace | A new start, or a removal |
| 3 | A network fault of a workspace | A new start, or a repair of the host |
| 3 | A failed run of a schedule | A new run, or a change of the schedule |
| 3 | A schedule that the controller switched off after failures | A change of the schedule, or its deletion |
| 3 | A failed setup command | An examination of its output |
| 3 | A failed turn of an orchestrator | A message or a new start |
| 3 | A message with the mark `maybe` | Send now, or the removal of the message |
| 3 | A task or an agent with an `unreachable` workspace | None. The entry ends when the contact comes back. |
| 4 | A usage limit that stopped an agent without an orchestrator | None. The entry shows the end of the limit. |
| 4 | A login that needs a new sign-in | A sign-in |
| 4 | A host that does not answer and has agents | A repair of the host |

The groups show how the entries are different for the person. The needs list shows group 1 first, and in each group the oldest entry first.
In group 1, a short answer lets an agent continue immediately.
In group 2, the person must first read what the removal deletes.
In group 3, the person must find a cause. Group 4 is about services and machines, not about one agent.

One host with a failure can make many workspaces `unreachable` at the same time.
One entry for the host, with the names of its tasks, tells the person more than many entries with the same cause.

A person cannot repair some entries now, for example an `unreachable` workspace after a short loss of the network.
The needs list shows such an entry immediately. It counts and sends a notification only if the condition continues for 5 minutes.
The person thus does not learn to ignore the number.

A workspace that is `unreachable` can have an open question.
The controller still has the question, because it keeps each question in its store.
The question stays open, although the answer cannot go to the agent at this time.

An entry has its own address, for example `#/inbox/` with an identifier.
A person can thus go from a notification, a card or a link to the same entry.
Two clients can show the same entry. When a person answers in one of them, the other one must not lose text.

### 4.4 The seen mark

An agent that completes a turn has a new result.
The result is new for the person until the person opens the agent or clears the entry.
The seen mark keeps this time for each agent. It is in the store of the controller, thus all windows show the same finished list.
If the agent completes one more turn after the seen mark, the result is new again.

### 4.5 Notifications

A person does other work when the agents work.
A notification tells the person that the needs list has a new entry.
The browser shows notifications only if the person gives it permission.
The operating system can show a notification on a locked screen, where other persons can read it.
The usual text thus has only the name of the agent and the type of the entry. The person can permit the first words of the question.
Many agents complete many turns. A notification for completed turns is thus a separate setting, and it is off at the start.
Only an open window sends notifications. A service for messages without a window gets data outside the machine, and is not in the first complete case.

Two windows in one browser get the same state. Without a common mark, each one sends the same notification.
During a loss of the state connection, the window gets no new entries. It finds them when the state is current again.

### 4.6 The Agents page and the board view

The Agents page and the board view show the same agents in two forms.
The table is for a comparison and for a sort. The board view shows the progress of the work.
A task without a workspace has a card on the board view, but no row on the Agents page.

Table 3. The columns of the board view

| Column | Contents |
| --- | --- |
| Planned | A task in the task queue. The card gives the cause for the wait. |
| Working | An agent that does work, or a workspace that a start prepares. |
| Needs you | A card with an entry on the needs list. |
| To check | A task or an agent with a result that waits for an examination. |
| Idle | An agent without a task and without a new result. |
| Done | A task that is `done` or dropped, or a workspace with the archived mark. |

A card can fit two columns, for example a task with a report and a question.
The sequence of the rules decides: "Needs you" is before all other columns, but after the archived mark.

The person can move a card to start, stop or archive an agent.
Acceptance is different. The window sends the decision to the orchestrator, and the orchestrator merges the work.
Between the two events, the task is not `done`.

### 4.7 The task graph

The task graph has one item for each task and one line for each dependency.
It shows which unfinished tasks make the longest chain, because this chain decides how long the goal takes.
A task can also come from the report of an earlier task. This relation holds nothing, thus its line is different.
A list with the same tasks and relations is better on a small screen and for a screen reader.

### 4.8 The page of an agent

Table 4. The views of an agent

| View | Contents | Available without a workspace that runs |
| --- | --- | --- |
| Conversation | The chat, the terminal and the timeline. The person selects one of the three. | Chat and timeline |
| Tasks | The tasks of an orchestrator. | Yes |
| Changes | The diff, the commits and the checkpoints. | No |
| Tests | The test runs. | Yes |
| Preview | The ports and the pages that the agent built. | No |
| Files | The file tree and one file. | No |
| Shell | The terminals of the person in the workspace. | No |
| Environment | The network, the isolation, the skills and the devices. | No |

The files and the checkpoints are in volumes, and only the supervisor reads them.
The supervisor also gives the data of the ports, the terminals and the environment.
Thus these views need a workspace that runs. The controller keeps the data of the other views.

### 4.9 Page addresses

The browser keeps a history of addresses and has a "Back" control.
If each page, view and selected item has a page address, "Back" operates, and a person can keep or send a link.

An address can be old. The item can be absent, or the window does not have the item because its state is stale.
A removal leaves a removal record, which tells who removed the workspace and where the saved work is.
Without this record, the window knows only that it does not have the item.

### 4.10 Settings

A value can come from three levels: Mindhead, the project and one agent.
The level that is nearest to the agent applies. A person who sees a value wants to know which level gave it.
If two pages can change the same value independently, the person cannot know which one applies.

### 4.11 Text that is not sent

A person types messages, answers, notes and commit messages in the window.
This text is work of the person. A reload of the page or a closed tab can delete it.
The browser does not always ask before it closes a page, for example after a crash or on a phone.
The window thus saves the text in the local storage during the entry and shows it again after a reload.
The text stays on the machine of the person. The window deletes it when the person sends it or deletes it.

### 4.12 Widths

Table 5. The widths of the window

| Width in CSS pixels | Layout |
| --- | --- |
| 760 or less | One part at a time. The navigation is a bar at the bottom. |
| 761 to 1099 | The navigation shows signs without text. |
| 1100 or more | The conversation can stay adjacent to a different view. |

A phone has no keys for Escape, Tab and Ctrl, and a terminal program frequently needs them.

## 5. Requirements

### The sign-in screen

CLS-11 of Client state tells when the window shows the sign-in screen.
CLS-36 of Client state applies to an error on this screen.

- **NAV-1** The sign-in screen must tell the person that the command `mindhead` gives a new sign-in link.
- **NAV-2** If the server refuses a sign-in code, the sign-in screen must show the refusal and its cause.
- **NAV-3** If the server does not answer the sign-in, the sign-in screen must show this with different words from a refusal.
- **NAV-4** After a failed sign-in, the sign-in screen must keep the text that the person typed.
- **NAV-5** Before the window sends a sign-in code, it must remove the code from the browser address and history.
- **NAV-6** After a new sign-in, the window must open the page address that it showed before the refusal.

### The navigation

- **NAV-7** At each width of table 5, the window must give access to each page and each view.
- **NAV-8** The window must show the same number of needs list entries in the navigation, the tab title and Overview.
- **NAV-9** For each task in the task queue, the window must show the cause that prevents its start.

### The needs list

- **NAV-10** The needs list must have an entry for each item in table 2.
- **NAV-11** If a workspace with an open entry becomes `unreachable`, the needs list must keep that entry.
- **NAV-12** For an entry of an `unreachable` workspace, the window must show which of its actions wait for contact.
- **NAV-13** If one host makes several workspaces `unreachable`, the needs list must show one entry with all their tasks and agents.
- **NAV-14** In each window, the needs list must show the groups of table 2 in sequence, each with its oldest entry first.
- **NAV-50** The window must count an entry for a loss of contact only if the loss continues for more than 5 minutes.
- **NAV-51** The needs list must show an entry that NAV-50 does not count, with the time of the loss.
- **NAV-15** For each entry, the Inbox must show the cause, the project, the agent and the action from table 2.
- **NAV-16** With a request to publish, the Inbox must show the branch, the destination and the changed files.
- **NAV-17** The Inbox must show the words of an agent as text, with the name of the agent as the source.
- **NAV-18** The window must remove an entry only when the state from the server shows that the entry ended.
- **NAV-19** If the result of an answer is not known, the Inbox must keep the text and show this result.
- **NAV-20** When the open entry ends, the Inbox must show the next entry in the sequence.
- **NAV-21** If a different client ends the open entry, the Inbox must tell the person and keep the typed text.
- **NAV-22** Before a person archives a workspace with open entries, the window must name these entries.

### The finished list

- **NAV-23** The finished list must have an entry for each agent that completed a turn after its seen mark.
- **NAV-24** When a person clears an entry of the finished list, the window must set the seen mark of that agent.
- **NAV-52** The window must read and set seen marks through the server and keep none in the browser.

### Notifications

- **NAV-25** If the tab is hidden and notifications are on, the window must send one for each new needs list entry.
- **NAV-26** For one entry, the windows of one browser must send only one notification.
- **NAV-27** After recovery of the state connection, the window must send notifications for the entries that came during the loss.
- **NAV-53** By default, a notification must contain only the name of the agent and the type of the entry.
- **NAV-54** With a setting of the person, a notification must also contain the first 100 characters of the question.
- **NAV-55** The window must send a notification for a completed turn only if the person switched this setting on.
- **NAV-56** The window must not send the text of a notification to a service outside the machine.
- **NAV-28** When the person selects a notification, the window must open its entry.
- **NAV-29** If the browser refuses notifications, the settings page must show this and tell the person how to permit them.

### The Agents page, the board view and the task graph

- **NAV-30** The Agents page must let the person filter by state, project, harness and host.
- **NAV-31** The board view must show each task and each agent of the project in exactly one column of table 3.
- **NAV-32** The board view must not show the card of an `unreachable` workspace in the column "Idle".
- **NAV-33** If a person moves a card to a column that refuses it, the board view must show the cause.
- **NAV-34** After a person accepts a task, the board view must show that the acceptance waits until the task is `done`.
- **NAV-35** The window must show the tasks of a project and their dependencies in the task graph and in a list.

### The page of an agent

- **NAV-36** The page of each agent must have the views of table 4, but the Tasks view only for an orchestrator.
- **NAV-37** If a view needs a workspace that runs, the window must show the cause and the next step.
- **NAV-38** On each view of an agent, the window must show the open entries of that agent.

### Page addresses

- **NAV-39** The window must give each page, view and entry its own page address.
- **NAV-40** When the person uses "Back", the window must show the previous page with the same view and selected item.
- **NAV-41** If the window does not know a page address, it must tell the person and show links to the sections.
- **NAV-42** If the item of a page address is absent from the state, the window must not call it removed.
- **NAV-43** If a removal record contains the workspace of a page address, the window must show the data of that record.

### Settings, absent data and text

- **NAV-44** The window must have exactly one place where a person can change each setting at each level.
- **NAV-45** For each value that a new agent gets, the window must show the level that gives the value.
- **NAV-46** If a read for a page fails, the window must show the failure and not an empty list or zero.
- **NAV-47** The window must save unsent text of the person in the local storage and show it after a reload.
- **NAV-57** The window must save the text at most 1 second after a change.
- **NAV-58** After the person sends or deletes the text, the window must delete the saved copy.
- **NAV-59** If the window cannot save the text, it must ask the person before the page closes.
- **NAV-60** The window must not save a password, a token or a key in the local storage.
- **NAV-61** If the server refuses the server token, the window must show the saved text only after a new sign-in.
- **NAV-48** If one view fails, the window must show the failure in that view and keep the other parts in operation.

### Touch screens

- **NAV-49** On a touch screen, the terminal view must have controls for Escape, Tab, Ctrl+C, the arrow keys and Enter.

## 6. Verification

Use a test server that sends a known state and refuses or delays requests when the test tells it to.

| Requirement | Procedure |
| --- | --- |
| NAV-1 | Open a window without a server token. Look for the command on the sign-in screen. |
| NAV-2 | Use a sign-in code two times. Repeat with an old code. Look for the refusal and its cause on the sign-in screen. |
| NAV-3 | Stop the server and submit a sign-in code. Compare the words with the words of the procedure for NAV-2. |
| NAV-4 | Make a sign-in fail. Make sure that the field still has the text. |
| NAV-5 | Open a sign-in link and delay the answer of the server. Examine the address and the browser history. Make sure that the code is absent. |
| NAV-6 | Open an agent. Make the server refuse the token. Sign in again. Make sure that the window shows the same agent and view. |
| NAV-7 | At 320, 760, 761, 1099 and 1100 pixels, open each page of table 1 and each view of table 4 from the navigation. |
| NAV-8 | Add and end entries of each type. After each change, compare the three numbers. |
| NAV-9 | Hold tasks because of a dependency, a full host, an `offline` host and a usage limit. Look for each cause. |
| NAV-10 | Cause each item of table 2, one after the other. Look for one new entry each time. |
| NAV-11, NAV-12 | Let an agent ask a question. Disconnect its host. Make sure that the question stays and that the window tells which action waits. |
| NAV-13 | Disconnect a host with five tasks. Count the new entries. Make sure that one entry names the five tasks. |
| NAV-14 | Cause two items of each group of table 2 in mixed sequence. Compare the needs list in two windows with the sequence of table 2 and the times. |
| NAV-15 | Open an entry of each type. Compare its contents with table 2. |
| NAV-16 | Let an agent request a publication. Compare the branch, the destination and the files with the repository. |
| NAV-17 | Let an agent ask a question with HTML, a link and a false message of Mindhead. Make sure that the Inbox shows characters only and names the agent. |
| NAV-18 | Answer a question and delay the state update. Make sure that the entry stays until the update arrives. |
| NAV-19 | Discard the answer of the server to a reply. Make sure that the text stays and that the entry shows a result that is not known. |
| NAV-20 | Open the second of four entries and answer it. Make sure that the Inbox shows the third entry. |
| NAV-21 | Open one question in two windows. Type in the first window and answer in the second one. Examine the first window. |
| NAV-22 | Request the archive of a workspace with a question. Make sure that the window names the question before the archive starts. |
| NAV-23, NAV-24 | Let an agent complete a turn. Clear the entry. Let the agent complete one more turn. Look for a new entry. |
| NAV-25 | Hide the tab and add an entry with notifications off, then on. Count the notifications. |
| NAV-26 | Open two windows in one browser and hide them. Add one entry. Count the notifications. |
| NAV-27 | Disconnect a hidden window, add an entry and connect again. Look for the notification. |
| NAV-28 | Select a notification. Compare the page address with the address of the entry. |
| NAV-29 | Refuse the permission in the browser. Open the settings page and look for the cause and the instructions. |
| NAV-30 | Use each filter with agents of two projects, two harnesses and two hosts. Compare the rows with the state. |
| NAV-31 | Make a card for each combination of task status, agent state and archived mark. Count the columns that contain it. |
| NAV-32 | Disconnect the host of an agent without a task. Make sure that its card is not in the column "Idle". |
| NAV-33 | Move a card of a task that is not complete to the column "Done". Look for the cause, and make sure that the task stays the same. |
| NAV-34 | Accept a task and delay the orchestrator. Look for the acceptance on the card. Let the orchestrator merge, and compare again. |
| NAV-35 | Make tasks with known dependencies. Compare the lines of the task graph and the contents of the list with them. |
| NAV-36 | Open an orchestrator and a different agent. Compare the views with table 4. |
| NAV-37 | Stop a workspace. Open each view with "No" in table 4. Look for the cause and for a control that starts the workspace. Repeat with an `unreachable` workspace. |
| NAV-38 | Let an agent ask a question. Open each of its views and look for the question. |
| NAV-39, NAV-40 | Open each page, view and entry, and copy the address into a new tab. Then use "Back" through all of them. |
| NAV-41 | Open an address with an unknown section. Look for the message and the links. |
| NAV-42 | Open the address of an identifier that no workspace had. Read the message. |
| NAV-43 | Remove a workspace and open its old address. Compare the message with the removal record. |
| NAV-44 | List each setting and the pages that can change it. Count the places for each level. |
| NAV-45 | Set a different value at each level. Open the command for a new agent and read the level of each value. |
| NAV-46 | Make each read of each page fail. Look for the failure, and for no empty list or zero. |
| NAV-47 | Type a message, an answer, a note and a commit message. Stop the browser and open the page again. Make sure that each text is there. |
| NAV-48 | Send a record that makes one view fail. Make sure that the navigation and the other views continue to operate. |
| NAV-49 | On a touch screen, use each control in a program that shows its input. Compare the bytes. |
| NAV-50, NAV-51 | Disconnect a host with a task. Make sure that the entry is visible immediately, that the three numbers stay the same and that no notification comes. Set the clock to 5 minutes later. Make sure that the numbers increase by one. |
| NAV-52 | Clear an entry in one browser. Open a second browser. Make sure that the entry is absent there. Look for a seen mark in the local storage of the two. |
| NAV-53, NAV-54 | Let an agent ask a question of 200 characters. Read the notification. Switch the setting on and repeat. Make sure that only the second one has the first 100 characters. |
| NAV-55 | Hide the tab and let an agent complete a turn with the setting off, then on. Count the notifications. |
| NAV-56 | Record all network traffic of the window and the controller during a notification. Make sure that no text of it leaves the machine. |
| NAV-57, NAV-58 | Type a message and read the local storage after 1 second. Send the message. Make sure that the copy is absent. Repeat with a deletion of the text. |
| NAV-59 | Fill the local storage and type a message. Close the page. Make sure that the browser asks. |
| NAV-60 | Type a password, a token and a key in each field for them. Read the local storage. Make sure that the values are absent. |
| NAV-61 | Type a message and replace the server token. Make sure that the sign-in screen does not show the text. Sign in. Make sure that the text is there. |
