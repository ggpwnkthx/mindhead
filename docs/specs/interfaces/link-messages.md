# Link messages

Domain: Interfaces
Identifier: LNK

## 1. Purpose

A controller and a supervisor can change versions independently.
Both ends need a common meaning for each message and a safe response to a lost answer.

## 2. Scope

This catalogue covers JSON messages on the link.
TRN-58 and TRN-59 of Transport give the frame and message fields. Transport also covers binary streams.
Agent command covers local commands. Local harness notices do not cross the link as requests.
Store covers ownership under STO-35 and STO-36.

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
| session number | The number that the controller gives to each link. |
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
| undo point | The checkpoint that the supervisor makes immediately before a restore. |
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
| owner | The one controller that has permission to control a workspace. |
| agent command | The `mindhead` command in a workspace. |
| report | The message in which an agent gives its result. |
| task head | The last commit on the branch of a task. |
| project | A repository source and the settings for the workspaces that use it. |
| model | The software that selects actions from instructions and observations. |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| volume | A file system that the engine manages and keeps when a container stops. |
| delivery record | The list of delivery identifiers, their times and their submission states in the workspace. |
| terminal screen | The copy of the terminal display that the server sends to the terminal view. |
| control character | A character that can change how a terminal or display shows text. |

## 4. Concepts

### How to read the catalogue

For a request, the sender initiates the operation. The other end returns a response with the same request number.
An event travels only in the indicated direction. An event has no response timer.
The seconds column gives the maximum wait for an answer. The limit for a test start concerns the receipt alone.

TRN-36 of Transport restricts requests from the supervisor.
TRN-30 to TRN-33 of Transport give the protocol check and health timers.
TRN-40 to TRN-42 of Transport distinguish an unanswered request from an explicit error.

The `hello` response includes the protocol version and supervisor instance.
Its initial data includes workspace status and these items:

- kernel and nested engine information where available
- test history and service limits
- repository readiness and task prompt receipt
- support for devices and byte confirmations.

CMP-10 of Components gives checks on workspace status.
CLS-35 of Client state gives the file version check at the server. The last check at the supervisor covers a later edit.
File methods use paths in `/workspace` or `/home/agent`.
A symbolic link can lead outside both directories even for a relative path.

The feature list describes optional operations for this session. Absence gives no evidence of support.
Older peers can lack details for `engine.wait`. A Boolean answer gives no cause.
TRN-49 of Transport covers a peer without byte confirmations.

### Repeat classes

| Class | Effect of a repeat |
| --- | --- |
| Read | Safe. New data can give another answer. |
| Change | Safe only with the original operation identifier and a check of its recorded effect. |
| Session | Safe only for the same session and resource generation with a check of current state. |
| Delivery | Submission uses DLV-1 to DLV-11 and DLV-44 of Delivery. Raw input without a delivery identifier has no automatic retry. |
| State | An event has a revision. A duplicate has no effect. A gap calls for fresh data. |

The initial workspace status is the baseline. A replacement terminal screen gives another baseline for one terminal.
A resource generation distinguishes successive terminals or channels with the same name.
A request number identifies one exchange. An operation identifier survives a new session.

For `agent.wait` and `agent.answered`, the controller checks for a reply for up to 20 seconds per call.
A receipt without an outcome permits another check. A check does not consume the answer.

A reply to `agent.wait` can contain a report. The request alone gives no evidence of receipt.
Open item 4 gives the options for receipt confirmation.

The entry `Agent` refers to open item 1. The initial wait for a controller under CMP-22 of Components precedes this timer.
For `login.put`, the shorter limit applies to workspace distribution. The longer limit applies to temporary environments.

### Hello and health

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `hello` | Controller | 30 | Read | Identify the supervisor instance and protocol. Return features and initial workspace status. |
| `ping` | Controller | 20 | Read | Check the link with `pong`. |
| `rename` | Controller | 60 | Change | Set the workspace name for later discovery. |
| `engine.wait` | Controller | 60 | Read | Give nested engine readiness with optional details. |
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
| `repo.discard` | Controller | 60 | Change | Discard changes at a path after protection of the prior contents. |
| `repo.restore` | Controller | 60 | Change | Restore or undo a selected part of a file difference. |
| `repo.log` | Controller | 60 | Read | List commits with identifiers and descriptions. |
| `repo.snapshot` | Controller | 300 | Change | Make a snapshot and return its reference and completeness. |
| `repo.base` | Controller | 60 | Change | Set the comparison base to a commit. |
| `checkpoint.list` | Controller | 60 | Read | List checkpoint numbers and descriptions. |
| `checkpoint.take` | Controller | 300 | Change | Save a checkpoint with a reason and optional label. Return its number. |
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

### Tests

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `tests.command` | Controller | 3 | Read | Give the available project test command. |
| `tests.run` | Controller | 60 | Change | Start the selected test command and return a run identifier. |
| `tests.cancel` | Controller | 60 | Change | Cancel by run identifier and give current run status. |
| `tests` | Supervisor | Event | State | Update a run by identifier with progress or results. |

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
| `skill.put` | Controller | 30 | Change | Install a skill revision with its files and execution permissions. Return exceptions. |

### Agent requests

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `agent.status` | Supervisor | Agent | Read | Give limits and resources or task discrepancies. |
| `agent.devices` | Supervisor | Agent | Read | List assigned devices and holders. |
| `agent.spawn` | Supervisor | Agent | Change | Submit a task prompt and options. Return the name and disposition. |
| `agent.ls` | Supervisor | Agent | Read | List tasks or child workspaces with selected details. |
| `agent.show` | Supervisor | Agent | Read | Get task details or history by name. |
| `agent.diff` | Supervisor | Agent | Read | Get changes by name. |
| `agent.read` | Supervisor | Agent | Read | Get terminal lines by name and count. |
| `agent.send` | Supervisor | Agent | Change | Send text by name and give delivery status. |
| `agent.take` | Supervisor | Agent | Change | Copy commits by name and give the reference and count. |
| `agent.accept` | Supervisor | Agent | Change | Request acceptance by name and merge option. Give merge instructions or the decision. |
| `agent.retry` | Supervisor | Agent | Change | Request a new attempt by name with optional changes. |
| `agent.rm` | Supervisor | Agent | Change | Drop a task or remove a child by name with an optional reason. |
| `agent.wait` | Supervisor | Agent | Read | Read the child outcome by name without consumption of the report. |
| `agent.ask` | Supervisor | Agent | Change | Post a question and give its identifier. |
| `agent.answered` | Supervisor | Agent | Read | Check a question or publication request by identifier for a reply. |
| `agent.later` | Supervisor | Agent | Change | Arrange late delivery by identifier or return the available reply. |
| `agent.inbox` | Supervisor | Agent | Read | List open questions for the caller. |
| `agent.answer` | Supervisor | Agent | Change | Give text for one open question and acknowledge it. |
| `agent.report` | Supervisor | Agent | Change | Record result text and acknowledge it. |
| `agent.publish` | Supervisor | Agent | Change | Request branch publication with optional title and body. Give the disposition. |
| `agent.sync` | Supervisor | Agent | Change | Refresh origin references and give freshness and commit count. |
| `agent.skills` | Supervisor | Agent | Read | List available skills and permissions. |
| `agent.skill.find` | Supervisor | Agent | Read | Find skill descriptions by query. |
| `agent.skill.show` | Supervisor | Agent | Read | Give the selected skill text and file list. |
| `agent.assess` | Supervisor | Agent | Change | Request assessment by skill and model. Give its status. |

## 5. Requirements

### Exchange

- **LNK-1** Each sender must use the catalogue name and direction for each operation.
- **LNK-2** Each receiver must implement the input and effect of each supported catalogue row.
- **LNK-3** Each receiver must return the indicated data or an acknowledgement for a successful request.
- **LNK-4** Except for the health timers of Transport, each sender must apply the catalogue time limits.
- **LNK-5** Each receiver must process events without a response.
- **LNK-6** The receiver must refuse an unknown method or invalid parameter before any effect.
- **LNK-7** The sender must accept a response only for its open request in the same session.
- **LNK-8** For an invalid response, the sender must mark the result unknown without replacement data.
- **LNK-9** For each unresolved problem, the controller must give the person or orchestrator one cause and next step.

### Compatibility

- **LNK-10** The controller must complete `hello` before it dispatches application operations.
- **LNK-11** Each sender must restrict optional operations to features that the receiver confirms.
- **LNK-12** Each receiver must ignore unknown optional fields without a change of meaning.
- **LNK-13** If a mandatory feature is absent, the sender must refuse the operation without a weaker substitute.
- **LNK-14** For a Boolean `engine.wait` query, the controller must refuse all answers except `true` and `false`.

### Repeats

- **LNK-15** For a read, the sender must use a new request number on each retry.
- **LNK-16** For a change, the receiver must record the operation identifier and intent before action and the result afterwards.
- **LNK-17** For a repeated change, the receiver must return the recorded result or establish the effect before further action.
- **LNK-18** If the effect stays unknown, the receiver must stop the retry and return uncertainty.
- **LNK-19** For changes, the receiver must refuse a repeated operation identifier with different action data.
- **LNK-20** For session operations, the receiver must refuse obsolete generations and prevent duplicate subscriptions or connections.
- **LNK-21** The sender must not replay raw terminal input after a lost answer.
- **LNK-22** The supervisor must distinguish partial input from submission in each delivery response.

### Events and protection

- **LNK-23** The supervisor must identify state events by instance and revision and send only changes between baselines.
- **LNK-24** The controller must ignore duplicate or obsolete events and request fresh data after a revision gap.
- **LNK-25** After `terminal.lagged`, the controller must obtain a new screen before it resumes output for that terminal.
- **LNK-26** The controller must keep external text in source-specific data fields without command authority.
- **LNK-27** For `term.read`, the supervisor must use 60 lines by default and mark truncation above 2000 lines.
- **LNK-28** The supervisor must refuse a file write if the save version differs at the time of replacement.
- **LNK-29** Before `repo.discard` or `repo.restore`, the supervisor must verify a recovery copy or specific permission from the person.
- **LNK-30** If credential scope is unknown, the supervisor must refuse login access without disclosure.
- **LNK-31** The controller must exclude credential contents from link diagnostics.

### Limits and access

- **LNK-32** For `agent.wait` and `agent.answered`, the controller must return a delay indication after 20 seconds without an outcome.
- **LNK-33** The supervisor must refuse `fs.read` above 20 MiB and return the size with the error.
- **LNK-34** The supervisor must limit `fs.list` to 5000 entries and indicate each incomplete list.
- **LNK-35** After path resolution, the supervisor must confine file methods to `/workspace` and `/home/agent`.
- **LNK-36** The controller must keep a report available until the caller confirms receipt after `agent.wait`.

## 6. Verification

Use a controlled clock and a peer that records messages at each end.
Run the catalogue procedures for every row of the specified class.
Use a separate workspace for each destructive operation.

| Requirement | Procedure |
| --- | --- |
| LNK-1 | Capture all catalogue operations. Expect the indicated names and initiators. |
| LNK-2 | Supply distinct values for each field in each row. Expect the stated effect on the selected object alone. |
| LNK-3 | Complete each operation. Expect the stated data or an acknowledgement with the original request number. |
| LNK-4 | Delay each response to its limit. Expect an unanswered request at that time. |
| LNK-5 | Send each event separately. Expect its effect without an answer frame. |
| LNK-6 | Send a false method and a wrong type. Expect two errors. Send `ping`. Expect `pong`. |
| LNK-7 | Reuse a request number after reconnection. Inject the old answer. Expect the new request to stay open. |
| LNK-8 | Omit the file list from a success answer. Expect uncertainty without an empty list. |
| LNK-9 | Repeat a failed request for one fault. Expect one actionable notice. |
| LNK-10 | Hold the handshake. Expect no application request until success. |
| LNK-11 | Remove device support from an older peer. Expect no device request and an unavailable indication. |
| LNK-12 | Add an optional field to every response. Expect the same result. |
| LNK-13 | Remove the version check for file writes from peer capabilities. Expect refusal without an unconditional write. |
| LNK-14 | Return `false` and then an object to a Boolean query. Expect failure and then uncertainty. |
| LNK-15 | Lose each read answer. Repeat the read. Expect a new number and current data. |
| LNK-16 | Interrupt each change before action. Expect a saved intention. Complete it. Expect a result. |
| LNK-17 | Lose each change response. Restart the receiver. Repeat the request. Expect one effect. |
| LNK-18 | Remove evidence after a process start. Repeat it. Expect no new process and no success. |
| LNK-19 | Reuse an identifier with a different file path. Expect refusal without a write. |
| LNK-20 | Repeat each session operation. Expect one effect. Replace the channel. Repeat the old operation. Expect refusal. |
| LNK-21 | Lose the answer for text without a delivery identifier. Expect no automatic second input. |
| LNK-22 | Interrupt input before `Enter`. Expect partial input status. Complete a different submission. Expect confirmation. |
| LNK-23 | Change one port. Expect one change with instance and revision and no unrelated list. |
| LNK-24 | Repeat a turn. Skip a revision. Inject an older instance. Expect one turn and baseline recovery. |
| LNK-25 | Drop output for one terminal. Expect its replacement screen before more bytes and uninterrupted output elsewhere. |
| LNK-26 | Send command text in a turn event. Expect literal agent text without an action. |
| LNK-27 | Request text from 2100 lines. Expect 60 by default and 2000 with a notice for 2001. |
| LNK-28 | Edit after a file read. Send the old version. Expect refusal and the later contents. |
| LNK-29 | Request a discard without either protection. Expect unchanged work. Save it. Expect the requested discard. |
| LNK-30 | Remove scope data. Request each login operation. Expect no file changes or credential data. |
| LNK-31 | Cause a login error with a distinct key. Expect no key in diagnostics. |
| LNK-32 | Withhold the answer for each call. Expect a delay indication at 20 seconds without a timeout error. |
| LNK-33 | Read 20 MiB. Expect success. Add a byte. Expect an error with the size. |
| LNK-34 | List 5001 files. Expect 5000 entries and an omission notice. Remove one. Expect a complete list. |
| LNK-35 | Read a file in each directory. Expect success. Try each method through a link to `/etc`. Expect refusal. |
| LNK-36 | Drop the reply after a child report. Repeat the read. Expect the same report. |

## 7. Open items

1. **Agent request limit.** Options are one deadline or separate deadlines. Recommend 60 seconds for ordinary calls and 600 seconds for commit transfers and publication.
   Long work can return a receipt before completion.
2. **Feature exchange.** Options are a common list in `hello` or separate flags. Recommend a list from both ends with explicit mandatory features.
3. **Recovery after a gap.** Options are a new `hello` or a separate state request. Recommend a new `hello` on a fresh link.
4. **Report receipt.** Options are a separate confirmation or a receipt field on the next call. Recommend the separate confirmation for a final report.
