# Link messages

Domain: Interfaces
Identifier: LNK

## 1. Purpose

A controller and a supervisor can change versions independently.
Both ends need a common meaning for each message and a safe response to a lost answer.

## 2. Scope

This catalog covers JSON messages on the link.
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
| agent command | The `mindhead` command in a workspace. |
| report | The message in which an agent gives its result. |
| project | A repository source and the settings for the workspaces that use it. |
| model | The software that selects actions from instructions and observations. |
| volume | A file system that the engine manages and keeps when a container stops. |
| terminal screen | The copy of the terminal display that the server sends to the terminal view. |
| unanswered request | A request that gets no response before its time limit or before the link closes. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of an engine or an external system is. |
| lost answer | The condition when the agent-start mark is `asked` and the supervisor shows no agent terminal. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |
| publication request | The request of an agent to publish one commit to one branch. |
| workspace port | A port on which a program in a workspace listens. |
| device port | The port on the loopback address of a workspace that leads to a serial device. |
| agent state | The condition of an agent at one time, for example `working` or `idle`. Table 1 of Agent status gives the values. |
| run identifier | The value that identifies one agent run. |
| executable mark | The data that tells that a program can start a file directly. |
| test command | The command of a project that starts its tests. |

## 4. Concepts

### How to read the catalog

For a request, the sender starts the operation. The other end returns a response with the same request number.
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
| `skill.put` | Controller | 30 | Change | Install a skill revision with its files and executable marks. Return exceptions. |

### Agent requests

| Name | Sender | Seconds | Repeat | Data and purpose |
| --- | --- | --- | --- | --- |
| `agent.status` | Supervisor | Agent | Read | Give limits and resources or task problems. |
| `agent.devices` | Supervisor | Agent | Read | List assigned devices and holders. |
| `agent.spawn` | Supervisor | Agent | Change | Submit a task prompt and options. Return the name and result type. |
| `agent.ls` | Supervisor | Agent | Read | List tasks or child workspaces with selected details. |
| `agent.show` | Supervisor | Agent | Read | Get task details or history by name. |
| `agent.diff` | Supervisor | Agent | Read | Get changes by name. |
| `agent.read` | Supervisor | Agent | Read | Get terminal lines by name and count. |
| `agent.send` | Supervisor | Agent | Change | Send text by name and give delivery status. |
| `agent.take` | Supervisor | Agent | Change | Copy commits by name and give the reference and count. |
| `agent.accept` | Supervisor | Agent | Change | Request acceptance by name and merge option. Give merge instructions or the decision. |
| `agent.retry` | Supervisor | Agent | Change | Request a new attempt by name with optional changes. |
| `agent.rm` | Supervisor | Agent | Change | Drop a task or remove a child by name with an optional reason. |
| `agent.wait` | Supervisor | Agent | Read | Read the child outcome by name without use of the report. |
| `agent.ask` | Supervisor | Agent | Change | Post a question and give its identifier. |
| `agent.answered` | Supervisor | Agent | Read | Check a question or publication request by identifier for a reply. |
| `agent.later` | Supervisor | Agent | Change | Arrange late delivery by identifier or return the available reply. |
| `agent.inbox` | Supervisor | Agent | Read | List open questions for the caller. |
| `agent.answer` | Supervisor | Agent | Change | Give text for one open question and acknowledge it. |
| `agent.report` | Supervisor | Agent | Change | Record result text and acknowledge it. |
| `agent.publish` | Supervisor | Agent | Change | Request branch publication with optional title and body. Give the result type. |
| `agent.sync` | Supervisor | Agent | Change | Refresh origin references and give freshness and commit count. |
| `agent.skills` | Supervisor | Agent | Read | List available skills and permissions. |
| `agent.skill.find` | Supervisor | Agent | Read | Find skill descriptions by query. |
| `agent.skill.show` | Supervisor | Agent | Read | Give the selected skill text and file list. |
| `agent.assess` | Supervisor | Agent | Change | Request assessment by skill and model. Give its status. |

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
- **LNK-14** For `engine.wait` without details, the controller must accept only the answers `true` and `false`.

### Repeats

- **LNK-15** For a read, the sender must use a new request number on each retry.
- **LNK-16** The receiver must record each change with its operation identifier before it starts, and the result after it ends.
- **LNK-17** For a repeated change, the receiver must return the recorded result or first examine the effect.
- **LNK-18** If the effect is still not known, the receiver must not do the change and must answer "not known".
- **LNK-19** The receiver must refuse an operation identifier that comes again with different data.
- **LNK-20** The receiver must refuse a session operation for an old resource generation or for a second identical connection.
- **LNK-21** The sender must not send terminal input again after a lost answer.
- **LNK-22** In each delivery answer, the supervisor must tell if it wrote all, a part or none of the input.

### Events and protection

- **LNK-23** The supervisor must send only changes as state events, each with an instance and a revision.
- **LNK-24** The controller must ignore an old or repeated state event, and get new data after a gap in the revisions.
- **LNK-25** After `terminal.lagged`, the controller must get a new screen before it shows more output of that terminal.
- **LNK-26** The controller must keep text from outside only in data fields that name its source.
- **LNK-27** For `term.read`, the supervisor must give 60 lines by default and mark a cut above 2000 lines.
- **LNK-28** The supervisor must refuse a file write if the file is different from the save version at that moment.
- **LNK-29** Before `repo.discard` or `repo.restore`, the supervisor must make a checkpoint of the files or have a loss confirmation.
- **LNK-30** If the scope of a credential is not known, the supervisor must refuse access to the login.

### Limits and access

- **LNK-32** If `agent.wait` or `agent.answered` has no result after 20 seconds, the controller must tell this in its answer.
- **LNK-33** The supervisor must refuse `fs.read` for a file above 20 MiB and give the size.
- **LNK-34** The supervisor must give at most 5000 items for `fs.list` and mark a list that is not complete.
- **LNK-35** The supervisor must refuse a file path that leads out of `/workspace` and `/home/agent`, also through a link.
- **LNK-36** After `agent.wait`, the controller must keep the report until the caller confirms that it has the report.

DGN-21 of Diagnostics gives the rule for a problem, and DGN-5 of Diagnostics keeps credentials out of the logs.
The numbers LNK-9 and LNK-31 are out of use.

## 6. Verification

Use a controlled clock and a peer that records messages at each end.
Run the catalog procedures for every row of the specified class.
Use a separate workspace for each destructive operation.

| Requirement | Procedure |
| --- | --- |
| LNK-1 | Capture all catalog operations. Expect the indicated names and initiators. |
| LNK-2 | Supply distinct values for each field in each row. Expect the stated effect on the selected object alone. |
| LNK-3 | Complete each operation. Expect the stated data or an acknowledgement with the original request number. |
| LNK-4 | Delay each response to its limit. Expect an unanswered request at that time. |
| LNK-5 | Send each event separately. Expect its effect without an answer frame. |
| LNK-6 | Send a false method and a wrong type. Expect two errors. Send `ping`. Expect `pong`. |
| LNK-7 | Reuse a request number after reconnection. Inject the old answer. Expect the new request to stay open. |
| LNK-8 | Omit the file list from a success answer. Expect a result that is not known without an empty list. |
| LNK-10 | Hold the handshake. Expect no application request until success. |
| LNK-11 | Remove device support from an older peer. Expect no device request and an unavailable indication. |
| LNK-12 | Add an optional field to every response. Expect the same result. |
| LNK-13 | Remove the version check for file writes from peer capabilities. Expect refusal without an unconditional write. |
| LNK-14 | Return `false` and then an object to a Boolean query. Expect failure and then a result that is not known. |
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
| LNK-29 | Make the checkpoint fail. Request a discard without a loss confirmation. Expect unchanged work. Repeat with a checkpoint. Expect the discard. |
| LNK-30 | Remove scope data. Request each login operation. Expect no file changes or credential data. |
| LNK-32 | Withhold the answer for each call. Expect a delay indication at 20 seconds without a timeout error. |
| LNK-33 | Read 20 MiB. Expect success. Add a byte. Expect an error with the size. |
| LNK-34 | List 5001 files. Expect 5000 entries and an omission notice. Remove one. Expect a complete list. |
| LNK-35 | Read a file in each directory. Expect success. Try each method through a link to `/etc`. Expect refusal. |
| LNK-36 | Drop the reply after a child report. Repeat the read. Expect the same report. |

## 7. Open items

1. **The time limit of an agent request.**
   A long operation can send a receipt before its end.
   - Option A: one limit for all requests.
   - Option B: 60 seconds, but 600 seconds for a transfer of commits and for a publication.
   - Recommendation: option B.
2. **The exchange of the supported functions.**
   - Option A: `hello` contains one list from each end, with the mandatory functions.
   - Option B: each message has its own flags.
   - Recommendation: option A.
3. **The recovery after a gap.**
   - Option A: a new `hello` on a new link.
   - Option B: a separate request for the state.
   - Recommendation: option A.
4. **The receipt for a report.**
   - Option A: a separate confirmation.
   - Option B: a field in the next call.
   - Recommendation: option A. The last report of an agent has no next call.
