# Link messages

Domain: Interfaces
Identifier: LNK

## 1. Purpose

The controller and the supervisor are two programs on different machines, and one can be older than the other.
They need one meaning for each message, and one rule for the case that an answer does not arrive.
This specification gives the catalog of these messages.

## 2. Scope

This specification includes each JSON message on the link, its time limit, and the effect of a repeat.

This specification does not include these subjects:

- the frames, the fields of a message and the binary data. Refer to TRN-37 to TRN-49, TRN-58 and TRN-59 of Transport.
- the start and the end of the link. Refer to TRN-27 to TRN-35 of Transport.
- the commands of an agent and their output. Refer to AGC-1 to AGC-53 of Agent command.
- the signals of a harness to the supervisor. They stay in the workspace. Refer to AST-16 to AST-27 of Agent status.
- the controller that can use a link. Refer to STO-35 and STO-36 of Store.

## 3. Terms

| Term | Definition |
| --- | --- |
| link | The data connection between the controller and one supervisor. |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| supervisor instance | One run of the supervisor. A main container that starts again has a new supervisor instance. |
| workspace | The containers, the volumes and the network of one agent. |
| workspace status | The data from the supervisor about the agent, terminals, ports and repository. |
| protocol version | The number that identifies the rules of the frame protocol. |
| frame | One unit of data on the link. |
| channel | The number in a frame that identifies a terminal or a forwarded connection. |
| request | A JSON message on the link that needs a response. |
| response | A JSON message on the link that gives the answer to one request. |
| event | A JSON message on the link that needs no response. |
| JSON | JavaScript Object Notation, a text format for data. |
| method | The name of an operation in a request. |
| time limit | The maximum time between the start and the end of a command or a request. |
| operation identifier | A value that identifies one intended action across retries and connections. |
| revision | A value that identifies a version of the state. |
| terminal | The text interface that gives input to a program and shows its output. |
| delivery identifier | The value that identifies one delivery to the supervisor. |
| task prompt | The first text that an agent gets. It gives the task. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| agent request | A request that an agent sends to the controller through the supervisor. |
| task | A unit of work for an agent. |
| attempt | One start of an agent for a task, also if the start fails. |
| turn | The work of an agent in response to one input. |
| acceptance | The decision to mark a task as `done`. |
| repository | The git repository of the workspace, in `/workspace`. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |
| checkpoint | A copy of the working tree and the index at one time, which stays in the workspace. |
| undo point | The checkpoint that the supervisor makes immediately before a restore or the undo of a change. |
| save version | The base version, or the file version that the person approves for a write. |
| event page | One answer to `activity.list`, with activity events, a cursor and a flag `more`. |
| cursor | The value that tells the server which changes the window has. |
| nested engine | The rootless Podman service of one workspace. |
| login | A credential for an account, or a set of credential files for a project. |
| credential revision | A value that identifies a version of a login copy. |
| skill | A separate set of instructions and files for a specific operation. |
| assessment | An examination of a public skill by a harness with a model, in temporary containers. |
| origin | The repository from which the controller gets a project, or the remote of that repository for a local project. |
| MiB | A mebibyte, or 1048576 bytes. |
| record | One item in the store, with a kind and an identifier. |
| agent command | The `mindhead` command in a workspace. |
| report | The message in which an agent gives its result. |
| project | A repository source and the settings for the workspaces that use it. |
| model | The software that selects actions from instructions and observations. |
| volume | A file system that the engine manages and keeps when a container stops. |
| terminal screen | The copy of the terminal display that the server sends to the terminal view. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| remote object | An object that the controller cannot read or change directly, for example a host, a container, a workspace, a git host or a provider. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |
| publication request | The request of an agent to publish one commit to one branch. |
| workspace port | A port on which a program in a workspace listens. |
| device port | The port on the loopback address of a workspace that leads to a serial device. |
| agent state | The condition of an agent at one time, for example `working` or `idle`. Table 1 of Agent status gives the values. |
| executable mark | The data that tells that a program can start a file directly. |
| test command | The command of a project that starts its tests. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| forwarded connection | One TCP connection that goes through the link. |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. |
| test run | One execution of a test command in a workspace, with its result. |
| device permission | The decision of a person that a workspace or a project can use a serial device. |
| terminal activity | The output that a harness sends to its terminal when nobody types and nobody changes the size of the terminal. |
| own words | The text that an agent wrote in a conversation, without its tool calls and their results. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| failed snapshot | An operation that did not give a snapshot. |
| incomplete snapshot | A snapshot with one omitted item or more. |
| Git LFS data | The contents of the files that Git LFS keeps outside the normal objects. |
| submodule | A nested repository that a commit names with an address and a commit identifier. |
| test exception | The recorded decision of a person that one candidate can be accepted without a passed test result. |

## 4. Concepts

### The two ends of the link

The controller operates on the machine of the person. The supervisor operates in the main container of a workspace.
The link between them is one stream of bytes through the engine, as Transport tells. It can break at each moment.
The workspace continues when the link is down. Thus the two ends can have different knowledge after a loss.

A message has one of three types:

- A request asks the other end for an operation. It has a request number and a method.
- A response has the same request number and contains the result or an error.
- An event tells the other end about a change. No response comes back.

The controller sends most requests. The supervisor sends only the requests that TRN-36 of Transport permits.
Text from an agent is always data in such a message. It never selects the method.

### The start of a session

The first request on a new link is `hello`. No other request comes before its response.
The response tells the controller with which supervisor it speaks and what that supervisor can do:

- the protocol version and the supervisor instance
- one list with the functions that this supervisor supports, and the functions that it needs from the controller
- the workspace status with the agent state and the terminals
- the kernel, the state of the nested engine and the limits of the container
- the test runs that the supervisor has
- the condition of the repository, and if the agent already got the task prompt.

This first workspace status is the baseline. All later events change it.
TRN-30 to TRN-33 of Transport give the check of the protocol version and the checks of the link.
The request `hello` has the same list from the controller. Later messages thus have no flags for functions.

A new release of the controller finds workspaces that started with the release before it.
The controller thus also speaks the protocol version of that release, and their agents can continue.
A supervisor can be older than that. The controller then refuses the link and changes nothing in the workspace.
The person gets a message that tells to start the workspace again, which gives it the present supervisor.
CMP-10 of Components gives the checks on the data, because a program in the workspace can change what the supervisor sees.

Two versions with the same protocol version can have different optional functions.
An example is the confirmation of bytes on a forwarded connection. TRN-49 of Transport gives the behavior without it.
The controller must not guess. A function that is absent from the list is not available.
A second example is `engine.wait`. An older supervisor answers only `true` or `false`, and thus gives no cause.

### An answer that does not arrive

Each request has a time limit. The column "Seconds" of the catalog gives it.
When the time ends or the link breaks, the request is unanswered, as TRN-40 and TRN-41 of Transport tell.
There are then three possibilities, and the sender cannot see which one applies:

- The request did not arrive.
- The other end did the operation, and the response did not arrive.
- The other end continues with the operation.

The result is thus not known. An error response is different: it tells that the operation did not occur.
An incorrect answer, for example one without a mandatory field, also gives a result that is not known.
If the sender takes such an answer as an empty list, a client shows "no files" for a repository with files.

### The five repeat classes

A sender can send some requests again without danger, but not all of them.
Table 1 divides the messages into classes. The column "Repeat" of the catalog gives the class.

Table 1: The repeat classes

| Class | Effect of a second request |
| --- | --- |
| Read | It is safe. The second answer can have newer data. |
| Change | It is safe only with the same operation identifier. The receiver knows the operation from its record. |
| Session | It is safe only in the same session, for the same resource generation. |
| Delivery | DLV-1 to DLV-11 and DLV-44 of Delivery give the rules. Terminal input without a delivery identifier has no repeat. |
| State | An event has a revision. The receiver ignores an event that it already has. A gap tells the receiver to get new data. |

A request number identifies one exchange on one link. After a new link, the same number can come again.
An operation identifier identifies an action. It stays the same in each session.
A name such as `shell-1` can identify two terminals, one after the other. The resource generation tells which one.

For a change, the receiver writes the operation identifier to its record before the operation, and the result after it.
At a repeat, it returns the recorded result. If there is no result, it examines the effect.
For example, it looks for the commit that `repo.commit` made.
If it cannot learn the effect, it does nothing and answers "not known".

### Events with a revision

The supervisor sees many changes in one second, for example terminal activity.
It sends only what changed, with the supervisor instance and a revision that increases by one.
If the controller has revision 7 and gets 9, revision 8 is absent. The controller then ends the link and opens a new one. The response to `hello` gives a new baseline.
One method thus gives the full status after a loss, after a restart and after a gap.
If the supervisor instance is different, the supervisor started again, and all earlier revisions have no meaning.

Terminal output has a limit in the memory of the supervisor. If the controller reads too slowly, the supervisor omits output.
The event `terminal.lagged` tells this. The controller then gets a new terminal screen, which is a new baseline for this terminal.

### Files and paths

The file methods operate in `/workspace` and `/home/agent`.
A path can look correct and still lead to a different place, because a program can make a symbolic link.
Thus the supervisor examines the actual location of the file and not only the text of the path.

A person and an agent can write the same file at the same time.
The request contains the save version, which is the version that the person saw.
The server compares it first, under CLS-35 of Client state.
The supervisor compares it again immediately before the write, because the file can change between the two checks.

### Requests of an agent

An agent uses the command `mindhead` in the workspace. The supervisor sends it to the controller as an agent request.
If no controller has a link, the supervisor waits under CMP-22 of Components. The time limit of the request starts after this wait.
Most agent requests have a limit of 60 seconds. A transfer of commits and a publication can use 600 seconds.
An operation that continues for longer, for example a retry, answers with a receipt.

An answer of a person can take hours. No request stays open for this time.
The agent command asks again and again with `agent.wait` or `agent.answered`.
Each request ends after at most 20 seconds, with the answer or with the information that there is none.
A read does not use up the answer. If a response is lost, the next request gets the same answer.
The agent command confirms a report with `agent.got` after it printed the report. The controller keeps the report until then.
A separate message is necessary, because the last report has no next request.

### A snapshot with much data

A repository can have 10 GB of Git LFS data and submodules under GIT-61 of Git flow. A snapshot of this data can take many minutes.
A fixed time limit then ends a snapshot that operates correctly.
Thus `repo.snapshot` answers with a receipt, and the event `snapshot` gives the progress and the result.
The controller waits for as long as the number of bytes increases.

### How to read the catalog

Each row gives the name of a message, the end that sends it, the time limit in seconds, the repeat class and the data.
The word `Event` in the column "Seconds" tells that no response comes back.
For an operation that continues for longer, the time limit applies only to the receipt. Examples are `tests.run` and `repo.snapshot`.
For `login.put`, the limit is 30 seconds for a workspace and 60 seconds for a room.

### Hello and health

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `hello` | Controller | 30 | Read | Give the protocol versions and the functions of the controller. Return the supervisor instance, its functions and initial workspace status. |
| `ping` | Controller | 20 | Read | Check the link with `pong`. |
| `rename` | Controller | 60 | Change | Set the workspace name for later discovery. |
| `engine.wait` | Controller | 60 | Read | Give nested engine readiness with optional details. |
| `supervisor.report` | Controller | 10 | Read | Read the capabilities, `NoNewPrivs` and `Seccomp` of the supervisor process from the kernel for one audit. |
| `supervisor.log` | Controller | 5 | Read | Give the newest log entries of the supervisor, at most 1 MiB. |
| `others` | Controller | 10 | Read | List processes and drafts at risk on restart. |

### Terminals

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `term.open` | Controller | 60 | Change | Start a program with arguments and environment under a terminal identifier. Return terminal details. |
| `term.attach` | Controller | 60 | Session | Subscribe to a terminal by identifier and get its screen. |
| `term.detach` | Controller | 60 | Session | End that subscription. |
| `term.resize` | Controller | 60 | Session | Set columns and rows for one terminal. |
| `term.close` | Controller | 60 | Change | End the selected terminal process. |
| `term.read` | Controller | 60 | Read | Get recent text by terminal and line count up to 2000 lines. |
| `term.state` | Controller | 60 | Read | Get process status and exit code by terminal. |
| `terminal.screen` | Supervisor | Event | State | Replace the screen for a terminal and channel with these contents and dimensions. |
| `terminal.lagged` | Supervisor | Event | State | Identify a terminal that needs a new screen after output loss. |
| `terminals` | Supervisor | Event | State | Update terminal membership and process states. |

### Delivery

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `term.type` | Controller | 60 | Delivery | Enter text in a specified terminal with submission and prompt options. Return submission status. |
| `agent.tell` | Controller | 600 | Delivery | Give agent text to a selected terminal. Return receipt or partial input status. |
| `told` | Supervisor | Event | State | Identify the terminal that got the task prompt. |

### Repository and checkpoints

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `repo.init` | Controller | 1200 | Change | Prepare the repository from the selected base and branch. |
| `repo.status` | Controller | 60 | Read | Give branch and file status. |
| `repo.diff` | Controller | 60 | Read | Give changes for a path or the repository. |
| `repo.commit` | Controller | 600 | Change | Commit changes with a message and return the new head. |
| `repo.discard` | Controller | 60 | Change | Discard changes at a path. Return the undo point. |
| `repo.restore` | Controller | 60 | Change | Undo a selected part of a file difference, or restore it. Return the undo point. |
| `repo.log` | Controller | 60 | Read | List commits with identifiers and descriptions. |
| `repo.snapshot` | Controller | 60 | Change | Start a snapshot and return a receipt. A repeat gives the progress or the result. |
| `snapshot` | Supervisor | Event | State | Give the bytes that a snapshot examined and saved. At its end, give the reference, the completeness and the omitted items. |
| `repo.base` | Controller | 60 | Change | Set the comparison base to a commit. |
| `checkpoint.list` | Controller | 60 | Read | List checkpoint numbers and descriptions. |
| `checkpoint.take` | Controller | 300 | Change | Save a checkpoint with a reason and optional label. Return its number and the omitted items. |
| `checkpoint.diff` | Controller | 300 | Read | Compare a numbered checkpoint with another or the current files. |
| `checkpoint.plan` | Controller | 60 | Read | Identify effects and omissions for a proposed restore by number. |
| `checkpoint.restore` | Controller | 300 | Change | Restore a checkpoint by number with optional branch movement. Return the undo point and exceptions. |
| `changes` | Supervisor | Event | State | Update the summary of repository changes. |

### Files and activity

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `fs.list` | Controller | 60 | Read | List entries at a directory path. |
| `fs.read` | Controller | 60 | Read | Return file contents and version at a path. |
| `fs.write` | Controller | 60 | Change | Replace a file from base64 data against a save version. Return its path and version. |
| `activity.list` | Controller | 3 | Read | Read an event page from a cursor. |
| `activity.checkpoints` | Controller | 2.5 | Read | Get at most 100 recent checkpoints for activity. |
| `search` | Controller | 2 | Read | Find conversation text with a query and a result limit. |
| `search.words` | Controller | 10 | Read | Get own words that are newer than a cursor, at most 1 MiB. Return the next cursor. |

### Tests

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `tests.command` | Controller | 3 | Read | Give the available project test command. |
| `tests.run` | Controller | 60 | Change | Start the selected test command and return the identifier of the test run. |
| `tests.cancel` | Controller | 60 | Change | Cancel a test run by its identifier and give its state. |
| `tests` | Supervisor | Event | State | Update a test run by its identifier with progress or results. |

### Ports and devices

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `tcp.open` | Controller | 15 | Session | Open a channel to a workspace port with optional byte confirmations. |
| `devices.put` | Controller | 20 | Change | Set the device ports that the supervisor serves. |
| `device.open` | Supervisor | 15 | Session | Open a reverse channel to a shared device by port. |
| `ports` | Supervisor | Event | State | Update the set of ports with listeners. |

### Status

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `agent` | Supervisor | Event | State | Give changes to agent state and prompt status. |
| `vitals` | Supervisor | Event | State | Update agent activity measurements. |
| `limits` | Supervisor | Event | State | Update service usage and limit evidence. |
| `turn` | Supervisor | Event | State | Identify a completed turn and its final text. |

### Logins and skills

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `login.put` | Controller | 30 or 60 | Change | Install authorized login files and settings by controller and credential revision. |
| `login.look` | Controller | 60 | Read | Read selected credential files by path. |
| `login.changed` | Controller | 60 | Read | Identify credential copies with changes after start. |
| `skill.plan` | Controller | 30 | Change | Remove obsolete unchanged copies. Identify necessary revisions and exceptions. |
| `skill.put` | Controller | 30 | Change | Install a skill revision with its files and executable marks. Return exceptions. |

### Agent requests

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `agent.status` | Supervisor | 60 | Read | Give limits and resources or task problems. |
| `agent.devices` | Supervisor | 60 | Read | List assigned devices and holders. |
| `agent.spawn` | Supervisor | 60 | Change | Submit a task prompt and options. Return the name and if the task starts or waits. |
| `agent.ls` | Supervisor | 60 | Read | List tasks or child workspaces with selected details. |
| `agent.show` | Supervisor | 60 | Read | Get task details or history by name. |
| `agent.change` | Supervisor | 60 | Change | Replace the prompt or the dependencies of a task that did not start. |
| `agent.diff` | Supervisor | 60 | Read | Get changes by name. |
| `agent.read` | Supervisor | 60 | Read | Get terminal lines by name and count. |
| `agent.send` | Supervisor | 60 | Change | Send text by name and give delivery status. |
| `agent.take` | Supervisor | 600 | Change | Copy commits by name and give the reference and count. |
| `agent.accept` | Supervisor | 600 | Change | Request acceptance by name and merge option. Give merge instructions, the information that a test run started, or the decision with the test result. |
| `agent.retry` | Supervisor | 60 | Change | Request a new attempt by name with optional changes. |
| `agent.rm` | Supervisor | 60 | Change | Drop a task or remove a child by name with an optional reason. |
| `agent.wait` | Supervisor | 60 | Read | Read the child outcome by name without use of the report. |
| `agent.got` | Supervisor | 60 | Change | Confirm by its number that the caller has a report. |
| `agent.ask` | Supervisor | 60 | Change | Post a question and give its identifier. |
| `agent.answered` | Supervisor | 60 | Read | Check a question or publication request by identifier for a reply. |
| `agent.later` | Supervisor | 60 | Change | Arrange late delivery by identifier or return the available reply. |
| `agent.inbox` | Supervisor | 60 | Read | List open questions for the caller. |
| `agent.answer` | Supervisor | 60 | Change | Give text for one open question and acknowledge it. |
| `agent.report` | Supervisor | 60 | Change | Record result text and acknowledge it. |
| `agent.publish` | Supervisor | 600 | Change | Request branch publication with optional title and body. Give the decision, or that the request is open. |
| `agent.sync` | Supervisor | 600 | Change | Refresh origin references and give freshness and commit count. |
| `agent.skills` | Supervisor | 60 | Read | List available skills and permissions. |
| `agent.skill.find` | Supervisor | 60 | Read | Find skill descriptions by query. |
| `agent.skill.show` | Supervisor | 60 | Read | Give the selected skill text and file list. |
| `agent.assess` | Supervisor | 60 | Change | Request assessment by skill and model. Give its status. |

## 5. Requirements

### Exchange

- **LNK-1** Each sender must use the catalog name and direction for each operation.
- **LNK-2** Each receiver must do the operation of each catalog row that it supports.
- **LNK-3** For a successful request, each receiver must return the data of the catalog or a receipt.
- **LNK-4** Except for the health timers of Transport, each sender must apply the catalog time limits.
- **LNK-5** Each receiver must process events without a response.
- **LNK-6** The receiver must refuse an unknown method or an incorrect parameter before it starts an operation.
- **LNK-7** The sender must accept an answer only for an open request of the same session.
- **LNK-8** If an answer is not correct, the sender must record the result as not known.

### Compatibility

- **LNK-10** The controller must complete `hello` before it sends other requests.
- **LNK-11** Each sender must use an optional operation only if the receiver confirmed that it supports it.
- **LNK-12** Each receiver must ignore an unknown optional field.
- **LNK-13** If a mandatory function is absent, the sender must refuse the operation and not use a weaker one.
- **LNK-37** In `hello`, each end must give the list of the functions that it supports and of those that it needs.
- **LNK-38** The controller must speak its newest protocol version and the protocol version of the release before it.
- **LNK-39** If a supervisor is older, the controller must end the link and tell the person to start the workspace again.
- **LNK-40** With an older protocol version, the controller must send only the messages and fields of that version.
- **LNK-14** For `engine.wait` without details, the controller must accept only the answers `true` and `false`.

### Repeats

- **LNK-15** For a read, the sender must use a new request number on each retry.
- **LNK-16** The receiver must record each change with its operation identifier before it starts, and the result after it ends.
- **LNK-17** For a repeated change, the receiver must return the recorded result or first examine the effect.
- **LNK-18** If the effect is still not known, the receiver must not do the change and must answer "not known".
- **LNK-19** The receiver must refuse an operation identifier that comes again with different data.
- **LNK-20** The receiver must refuse a session operation for an old resource generation or for a second identical connection.
- **LNK-21** The sender must not send terminal input again if the answer does not arrive.
- **LNK-22** In each delivery answer, the supervisor must tell if it wrote all, a part or none of the input.

### Events and protection

- **LNK-23** The supervisor must send only changes as state events, each with an instance and a revision.
- **LNK-24** The controller must ignore an old or repeated state event, and open a new link after a revision gap.
- **LNK-25** After `terminal.lagged`, the controller must get a new screen before it shows more output of that terminal.
- **LNK-26** The controller must keep text from outside only in data fields that name its source.
- **LNK-27** For `term.read`, the supervisor must give 60 lines by default and mark a cut above 2000 lines.
- **LNK-28** The supervisor must refuse a file write if the file is different from the save version at that moment.
- **LNK-29** Before `repo.discard` or `repo.restore`, the supervisor must make an undo point or have a loss confirmation.
- **LNK-30** If the scope of a credential is not known, the supervisor must refuse access to the login.

### Limits and access

- **LNK-32** If `agent.wait` or `agent.answered` has no result after 20 seconds, the controller must tell this in its answer.
- **LNK-33** The supervisor must refuse `fs.read` for a file above 20 MiB and give the size.
- **LNK-34** The supervisor must give at most 5000 items for `fs.list` and mark a list that is not complete.
- **LNK-35** The supervisor must refuse a file path that leads out of `/workspace` and `/home/agent`, also through a link.
- **LNK-36** After `agent.wait`, the controller must keep the report until it gets `agent.got` for this report.
- **LNK-41** During a snapshot, the supervisor must send the event `snapshot` with its progress at least every 30 seconds.
- **LNK-42** If a snapshot shows no progress for 3 minutes, the controller must treat it as a failed snapshot.
- **LNK-43** The controller must use only a report that arrives after its `supervisor.report` request for the same audit.

SNP-18 to SNP-22 and SNP-55 to SNP-57 of Snapshot apply after LNK-42. ISO-41 and ISO-42 of Containers give the rules for a supervisor report.
DGN-11, DGN-47 and DGN-48 of Diagnostics give the rules for the supervisor log.
DGN-21 of Diagnostics gives the rule for a problem, and DGN-5 of Diagnostics keeps credentials out of the logs.
The numbers LNK-9 and LNK-31 are out of use.

## 6. Verification

Use a test controller and a test supervisor that record each message and can drop, delay or change it.
Use a clock that the test can set.
Use a new workspace for each procedure that deletes or changes files.
If a procedure names a class, do it for each row of the catalog with that class.

| Requirement | Procedure |
| --- | --- |
| LNK-1 | Do each operation of the product one time and record the messages. Make sure that each message has a name of the catalog and comes from the end that the catalog names. |
| LNK-2 | Send each request of the catalog with a different value in each field. Make sure that the receiver does the operation of the row, and only on the object that the request names. |
| LNK-3 | Do each request with success. Make sure that the response has the same request number, and the data of the row or a receipt. |
| LNK-4 | Hold back the response of each request. Set the clock to one second before the time limit. Make sure that the request is open. Set the clock to the time limit. Make sure that the request is unanswered. |
| LNK-5 | Send each event one time. Make sure that the controller shows its effect and that no response goes back. |
| LNK-6 | Send a request with an unknown method. Send `fs.read` with a number as the path. Make sure that the two get an error and that no file was open. Make sure that the next `ping` gets `pong`. |
| LNK-7 | Send request 5 and break the link. Open a new link and send a new request 5. Give the old response first. Make sure that the sender ignores it and that the new request stays open. |
| LNK-8 | Answer `fs.list` with a success but without the list. Make sure that the controller records the result as not known. Make sure that the window does not show an empty directory. |
| LNK-10 | Hold back the response to `hello`. Start a diff in the window. Make sure that the supervisor gets no other request. Give the response. Make sure that the request for the diff arrives. |
| LNK-11 | Use a supervisor that does not name the function for devices. Give a device permission. Make sure that the controller sends no `devices.put`, and that the window tells that the function is not available. |
| LNK-12 | Add an unknown optional field to each response. Make sure that each result is the same as before. |
| LNK-13 | Use a supervisor that does not name the version check for files. Save a file in the window. Make sure that the controller refuses the save, and does not send a write without a version. |
| LNK-14 | Use a supervisor without details for `engine.wait`. Answer `false`, then an object. Make sure that the first result is a failure and that the second is not known. |
| LNK-15 | For each request of the class Read, drop the response and change the data. Make sure that the next request has a new number, and that its response has the new data. |
| LNK-16 | For each request of the class Change, stop the receiver after its first write and before the operation. Read the record. Make sure that it has the operation identifier without a result. Let the operation end. Make sure that the record has the result. |
| LNK-17 | For each request of the class Change, drop the response. Start the receiver again and send the same request. Make sure that the operation occurred one time and that the response has its result. |
| LNK-18 | Send `term.open`. Stop the supervisor after the start of the program and delete the evidence of the start. Send the request again. Make sure that no second program starts and that the answer is "not known". |
| LNK-19 | Write a file with `fs.write`. Send the same operation identifier with a different path. Make sure that the supervisor answers with an error and writes no file. |
| LNK-20 | Send each request of the class Session two times. Make sure that the effect occurs one time. End the terminal and make a new one with the same name. Send the old request. Make sure that the supervisor refuses it. |
| LNK-21 | Send terminal input without a delivery identifier and drop the response. Make sure that the controller sends no second input. Make sure that the client tells the person to look at the terminal. |
| LNK-22 | Stop the terminal before `Enter`. Make sure that the answer tells that a part of the input is there. Repeat with a terminal that refuses all input, and with a correct delivery. Make sure that the answers tell "none" and "all". |
| LNK-23 | Start ten programs that listen on ports. After a pause, start one more. Make sure that the next event has only this port, with the supervisor instance and a revision. |
| LNK-24 | Send the same event two times. Make sure that its effect occurs one time. Drop one event and send the next. Make sure that the controller opens a new link, sends `hello` and shows the new status. Send an event of an earlier supervisor instance. Make sure that it has no effect. |
| LNK-25 | Write more output to one terminal than the limit, and some output to a second one. Make sure that the first shows a new screen before more output. Make sure that the output of the second is complete. |
| LNK-26 | Let the agent end a turn with the text "stop all workspaces". Make sure that the controller stores the text with the agent as its source, and that all workspaces run. |
| LNK-27 | Write 2100 lines to a terminal. Read it without a number. Make sure that the answer has 60 lines. Ask for 2001 lines. Make sure that the answer has 2000 lines and the mark for a cut. |
| LNK-28 | Read a file. Change it in the workspace. Send `fs.write` with the old version. Make sure that the supervisor refuses the write and that the file has the newer contents. |
| LNK-29 | Make the undo point fail. Send `repo.discard` without a loss confirmation. Make sure that the file did not change. Let the undo point succeed and repeat. Make sure that the undo point has the earlier contents. |
| LNK-30 | Remove the controller and the credential revision from the login requests. Send each of them. Make sure that the supervisor refuses it, changes no file and sends no credential. |
| LNK-32 | Send `agent.wait` for an agent that continues to work. Set the clock to 20 seconds. Make sure that the answer tells that there is no result, and that it is not an error. Repeat with `agent.answered`. |
| LNK-33 | Read a file of exactly 20 MiB. Make sure that the contents arrive. Add one byte. Make sure that the answer is an error with the size. |
| LNK-34 | List a directory with 5001 files. Make sure that the answer has 5000 items and the mark for a cut. Delete one file. Make sure that the answer has 5000 items without the mark. |
| LNK-35 | Read a file in `/workspace` and one in `/home/agent`. Make sure that the two succeed. Make a symbolic link to `/etc` in the two directories. Send each file method through the links and with `../`. Make sure that the supervisor refuses all of them. |
| LNK-36 | End a child agent with a report. Send `agent.wait` and drop the response. Send it again. Make sure that the response has the same report. Send `agent.got` two times. Make sure that the controller then marks it as received one time. |
| LNK-37 | Read the request and the response of `hello`. Make sure that each one has a list of the supported and the necessary functions. Remove one function from the list of the controller. Make sure that the supervisor does not use it. |
| LNK-38, LNK-40 | Use a supervisor of the release before. Do each operation of the product and record the messages. Make sure that each message has the form of that protocol version. |
| LNK-39 | Use a supervisor that is two releases older. Make sure that the link ends after `hello` and that the workspace continues. Make sure that the window tells one time to start the workspace again. |
| LNK-41, LNK-42 | Use a workspace with 10 GB of Git LFS data. Slow the disk so that the snapshot takes 20 minutes. Make sure that an event comes at least every 30 seconds, and that the snapshot is complete. Repeat, and hold the number of bytes for 3 minutes. Make sure that the controller shows a failed snapshot and deletes no volume. |
| LNK-43 | Give a supervisor report before the request of an audit. Give no answer to the request. Make sure that the audit fails. Repeat with an answer. Make sure that the audit uses only this answer. |
