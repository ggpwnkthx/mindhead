# Diagnostics

Domain: Quality
Identifier: DGN

## 1. Purpose

When an operation fails, a person must learn what occurred, why, and what to do next.
A message with only the text of an external program does not help, and a log with a key in it is a security fault.
This specification tells you what Mindhead records, how it tells a person about an error and how a person examines a fault.

## 2. Scope

This specification includes:

- the logs: their contents, their location, their size and the data that they must not contain
- the form of an error message
- the examination of a host and of a workspace on request
- how a client shows the explanation of a failed start
- the fault report
- the errors outside a request, and the end of the controller process because of an error.

This specification does not include:

- the parts of the explanation of a failed start. Refer to LFC-37 to LFC-40 of Lifecycle.
- an error in one request to the server. Refer to CMP-38 of Components.
- a bad record in the store. Refer to STO-20 to STO-24 and STO-42 of Store.
- the three results of an engine command and the words for a value that is not known. Refer to Engine results.
- the checks of the audit. Refer to Containers and Nested engine.
- the place of an error on the screen. Refer to CLS-36 of Client state.
- the exit codes and the output format of the CLI. Refer to Command line.
- the record of the refusals of the proxy. Refer to EGR-26 of Network access.
- the timeline of the actions of an agent. Refer to Search.
- the collection of data about use for the maker of Mindhead. The product has none. Refer to PRD-8 of Product definition.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| CLI | The `mindhead` command on the machine of the person. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| workspace | The containers, the volumes and the network of one agent. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| nested engine | The rootless Podman service of one workspace. |
| nested container | A container that the nested engine creates. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| store | The database in which the controller keeps its records. |
| bad record | A record that the controller cannot read, or that refers to an item that the controller does not know. |
| link | The data connection between the controller and one supervisor. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| start | The sequence of steps that makes the containers and starts the agent. |
| explanation | The text that tells a person why a start failed. |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. |
| shown state | The state that a client shows. It is the stored state or `unreachable`. |
| result | What the controller knows after one engine command. It is a success, a failure or not known. |
| not known | The result when the controller cannot tell if the engine did the command. |
| cause | The reason for a not-known result. Table 1 of Engine results gives the causes. In this specification, the term also applies to the reason for an error. |
| object | A container, a volume, a network or an image on a host. |
| image | The initial files for a container. |
| volume | A file system that the engine manages and keeps when a container stops. |
| credential | Data that gives a program access to a service. |
| server token | A secret value that gives a client access to the server. The client sends it with each request. |
| sign-in code | A temporary value that a client exchanges for the server token. |
| task prompt | The first text that an agent gets. It gives the task. |
| terminal | The text interface that gives input to a program and shows its output. |
| control character | A character that can change how a terminal or display shows text. |
| MiB | A mebibyte, or 1048576 bytes. |
| agent request | A request that an agent sends to the controller through the supervisor. |
| check interval | The time between two host checks of one host. |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. |
| destination | A host name or an address, together with a port. |
| end-to-end suite | The set of tests that use the whole product on a real engine. |
| engine command | One call of the engine program on a host. |
| engine container | The container of a workspace that runs the nested engine. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| host check | One examination of a host by the controller. The controller does it again and again. |
| login | A credential for an account, or a set of credential files for a project. |
| migration | The conversion of a store from one schema version to a newer one. |
| model | The software that selects actions from instructions and observations. |
| owner | The one controller that has permission to control a workspace. |
| protocol version | The number that identifies the rules of the frame protocol. |
| proxy | The service in the gate that examines requests and connects to destinations. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| schema version | The number that identifies the structure of the records in a store. |
| seccomp profile | The file that specifies which system calls the kernel permits. |
| SSH target | The text that tells `ssh` which remote machine to use. |
| stand-in | A simple replacement that a test uses for a real component or service. |
| subordinate identifier | A user or group number for use in a user namespace. |
| task | A unit of work for an agent. |
| test engine | An engine for tests that gives a set answer to each engine command. |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. |
| person | A human who uses Mindhead. |
| project | A git repository that the controller knows, together with its settings. |
| state directory | The directory in which the controller keeps the store, the server contact file and the logs. |
| secret | A credential, the server token or a sign-in code. |
| text from outside | Text that an agent, a repository, a skill, a web page or an external service wrote. |
| log | The sequence of log entries that one component writes. |
| log entry | One record of one event, with the fields of table 1. |
| level | The importance of a log entry: `error`, `warn`, `info` or `debug`. |
| request identifier | A value that the server gives to each request, and that connects an error message to its log entries. |
| error message | The text that tells a person about an operation that failed. |
| error code | A short fixed name for one type of error, for example `host-no-answer`. |
| problem | A condition that stops an operation until a person or a later event corrects it. |
| background task | Work that the controller starts without a request, for example a host check or a renewal. |
| host examination | The set of checks that the controller does on a host when a person asks for it. |
| deep examination | A host examination that also starts temporary containers and a nested container. |
| workspace examination | The set of reads that give the condition of one workspace when a person asks for it. |
| check result | The result of one check of an examination: `ok`, `fail` or `not known`. |
| fault report | One file with diagnostic data that a person can attach to a description of a fault. |
| placeholder | A replacement for a name in a fault report, for example `host-1`. The same name always gets the same placeholder. |
| log size limit | The maximum size of all log files of the controller together. |
| log age limit | The maximum age of a log entry that the controller keeps. |
| supervisor log limit | The maximum size of the log that one supervisor keeps. |
| examination time limit | The maximum time of an examination that is not a deep examination. |

## 4. Concepts

### 4.1 The sources of diagnostic data

Mindhead has many parts on more than one machine. Each part knows something about a fault.

| Source | Location | Contents |
| --- | --- | --- |
| The log of the controller | The state directory on the machine of the person | The events of table 2 |
| The log of a supervisor | The workspace | The events of the terminals, the agent and the link, as the supervisor sees them |
| The record of the proxy | The gate | Each refused destination with the reason |
| The output of a container | The engine of the host | The text that the processes of the container wrote |
| The explanation | The store | The parts that Lifecycle gives for a failed start |
| The result of the audit | The store | The result of each check of the containers |

The log of a supervisor comes from a workspace, and the agent can change it.
It is thus text from outside. It helps a person, but no component makes a decision from it.

### 4.2 A log entry

A log is useful only if a program can search it. Thus each log entry is one line of JSON with fixed fields.

Table 1: The fields of a log entry

| Field | Contents | In each entry |
| --- | --- | --- |
| `time` | The time in UTC, in the format of ISO 8601 with milliseconds | Yes |
| `level` | `error`, `warn`, `info` or `debug` | Yes |
| `component` | `controller`, `server`, `supervisor` or `gate` | Yes |
| `event` | The fixed name of the event, for example `workspace.state` | Yes |
| `message` | One sentence for a person | Yes |
| `request` | The request identifier | If a request caused the event |
| `workspace`, `host`, `project` | The identifiers of the objects | If the event is about them |
| `result` | `success`, `failure` or `not known` | If the event is the end of an operation |
| `code` | The error code | If the level is `error` or `warn` |
| `cause` | The cause, and the text of an external program if there is one | If the level is `error` or `warn` |

The level `info` is the default. With it, the log contains each event of table 2.
The level `debug` adds each engine command and each message on a link, without their data.

Table 2: The events that need a log entry

| Event | Level |
| --- | --- |
| The start and the end of the controller, with the product version | `info` |
| A migration, with the two schema versions and the result | `info` |
| Each change of the stored state of a workspace, with the old and the new state | `info` |
| Each change of the state of a host | `info` |
| Each open and each close of a link, with the reason | `info` |
| Each engine command with the result failure or not known, with the cause | `warn` |
| Each refused request to the server, with the reason and without the token | `warn` |
| Each refused agent request, with the reason | `warn` |
| Each failed audit, with the checks that failed | `error` |
| Each write to the store that failed | `error` |
| Each bad record | `error` |
| Each publication, with the branch and the commit | `info` |
| Each transfer of a login or a key to a workspace, with its name and without its value | `info` |
| Each reserved permission that a person gave, from the list of Threat model | `info` |
| Each error outside a request | `error` |

### 4.3 Data that a log must not contain

A log stays on the disk for days, and a person sends parts of it to other persons.
Two types of data must thus stay out of it.

**Secrets.** The controller knows the value of each secret that it keeps.
An external program can print such a value in its output, for example a git address with a token in it.
The controller thus searches each text of an external program for the known values and puts `[secret]` in their place.

**The work of the person.** A task prompt, a message, the contents of a terminal and the contents of a file are the work of the person.
They can contain private source code. The log gives their size or their identifier, not their text.

### 4.4 The size of the logs

A log without a limit fills the disk after some months.
The controller writes to one log file and starts a new file when the file gets large.
It deletes the oldest files when all files together exceed the log size limit, or when a file is older than the log age limit.
The supervisor keeps only its newest log entries, because the space of a workspace belongs to the agent.

### 4.5 The form of an error message

A person who sees an error asks three questions. An error message answers them in this sequence:

1. **What occurred.** The operation that failed, with the name of the object as the person knows it.
2. **The cause.** The reason, in words of Mindhead. If Mindhead does not know the reason, the message says this.
3. **The next step.** One action that the person can do, with the command or the control.

After these parts, the message gives the error code and the request identifier.
If an external program gave an error text, that text comes last, as a quote.

Example:

```text
The workspace "fix-timer" did not start.
Cause: the host "build-server" gave no answer in 10 seconds.
Next step: make sure that the host is on. Then run "mindhead start fix-timer".
Code: host-no-answer. Request: 7f3a9c.
```

The error code stays the same in each release. A person can search for it, and a program can act on it.
The request identifier leads to the log entries of the request.

A problem is different from one failed operation. A problem continues, for example a host that is offline.
The person must learn of a problem one time, not at each host check.
When the problem ends, the message must go away, or the person looks for a fault that is no longer there.

### 4.6 An examination on request

A person adds a new host and wants to know if workspaces can run there.
Or a workspace operates incorrectly, and the person wants to know its real condition.
An examination reads the facts at that moment and gives one check result for each check.

A check has three results, not two. `ok` and `fail` are answers.
`not known` tells the person that the check got no answer, with the cause.
An examination that shows `fail` for a check without an answer sends the person to the wrong fault.

Table 3: The checks of a host examination

| Check | `ok` if |
| --- | --- |
| Connection | The host answers a command. |
| Engine | An engine answers, and its version is not below the minimum version of Product definition. |
| Support level | The platform and the engine have the level `supported`. If not, the result names the level. |
| Seccomp | The kernel and the engine apply seccomp profiles. |
| User identifiers | The examination tells if the user identifiers of a container are those of the host. |
| Nested engine | The devices `/dev/net/tun` and `/dev/fuse` and the subordinate identifiers are available. |
| Resources | The examination gives the processors, the memory and the free space for volumes. |
| Images | The images of Mindhead are on the host and are current. |
| Clock | The clock of the host differs from the clock of the controller by less than 60 seconds. |

Table 4: The steps of a deep examination

| Step | `ok` if |
| --- | --- |
| Build | The engine builds the images of Mindhead, or has them. |
| Containers | A temporary main container and a temporary engine container start. |
| Audit | The audit of the two containers passes. |
| Nested engine | The nested engine answers. |
| Nested build | The nested engine builds an image without a download. |
| Nested container | A nested container runs and writes a file to the shared code volume. |
| Root | The user `root` of the nested container is not `root` in the engine container. |
| Cleanup | Each temporary object is absent after the examination. |

Table 5: The values of a workspace examination

| Value | Source |
| --- | --- |
| The stored state and the shown state | The store |
| The state of each container of the workspace | The engine |
| The state of the link, the time of the last answer and the last error of the link | The controller |
| The product version and the protocol version of the supervisor | The supervisor |
| The state of the agent and its terminal | The supervisor |
| The answer of the nested engine, if the workspace has one | The supervisor |
| A connection through the gate to one permitted destination, if the workspace has a gate | The supervisor |
| The used space of each volume | The engine |
| The last explanation and the last result of the audit | The store |

### 4.7 The fault report

A person who finds a fault in Mindhead wants to tell the project.
The project needs facts: versions, the platform, the log entries, the explanation.
The person does not want to send source code, secrets or the names of private projects.

A fault report is one archive of text files that the CLI writes to the disk.
The person can read each file before the person sends the archive.
Mindhead sends the fault report to no one.

Table 6: The parts of a fault report

| Part | Contents |
| --- | --- |
| Versions | The product version, the schema version, the protocol version and the platform of the controller |
| Hosts | For each host: the last host examination, without the SSH target |
| Counts | The number of hosts, projects, workspaces and tasks for each state |
| Log | The log entries of the controller for the selected time or the selected workspace |
| Explanations | The explanations of the failed starts in the selected time |
| Store | The kind, the identifier and the cause of each bad record |
| Settings | The names of the settings that are different from the default values, without their values |
| Description | The list of the parts, and of each part that is absent with the cause |

The fault report replaces each name of a project, a workspace, a host and a branch with a placeholder.
The same name gets the same placeholder in all parts, so that a reader can follow one object.

A fault report is most necessary when Mindhead does not work.
Thus the command also works when the controller does not run or the store is damaged.
It then writes the parts that it can read.

### 4.8 Errors outside a request

The controller does work that no client asked for: host checks, renewals, schedules, the delivery of messages.
An error in such a background task has no client that gets an error message.
Without a rule, the error goes to a log that nobody reads, and the task stops with no message.

The controller process can also end because of an error that the program did not expect.
The last log entries then tell the cause, and the next start must show the person where they are.

## 5. Requirements

### Logs

- **DGN-1** The controller must write each log entry as one line of JSON with the fields of table 1.
- **DGN-2** The controller must keep its log files in the state directory with the mode `0600`.
- **DGN-3** At the level `info`, the controller must write a log entry for each event of table 2.
- **DGN-4** The server must put the same request identifier in an error answer and in the log entries of that request.
- **DGN-5** The controller must not write the value of a secret to a log.
- **DGN-6** Before the controller logs or shows a text of an external program, it must replace each known secret value with `[secret]`.
- **DGN-7** The controller must not write a task prompt, a message, terminal contents or file contents to a log.
- **DGN-8** If the log files together exceed the log size limit, the controller must delete the oldest log file.
- **DGN-9** The controller must delete each log file whose newest log entry is older than the log age limit.
- **DGN-10** If the controller cannot write a log entry, it must continue its work and tell the person one time.
- **DGN-11** On request, the supervisor must give the controller its newest log entries, up to the supervisor log limit.
- **DGN-12** Each client must show the log of a supervisor as text from outside, with the workspace as its source.
- **DGN-13** The CLI must give a command that prints the log entries for one workspace, one host or one request identifier.
- **DGN-14** The controller must let a person change the level of the log without a restart of the controller.
- **DGN-15** On request, the controller must give the last output of a container, or say that it is not known.

### Error messages

- **DGN-16** The server must give each error message three parts in this sequence: what occurred, the cause and the next step.
- **DGN-17** If the cause is not known, the error message must say this and must give the request identifier.
- **DGN-18** The server must put the error text of an external program after the three parts, as a quote.
- **DGN-19** The server must give each error an error code from a published list that stays the same in later releases.
- **DGN-20** An error message must name each workspace, host and project by the name that the person sees in the clients.
- **DGN-21** The controller must tell the person about a problem one time, until the problem changes or comes back.
- **DGN-22** When a problem ends, each client must remove its message or show that the problem ended.
- **DGN-23** The server must not put a program stack or an internal name into an error message.
- **DGN-24** The server must send the three parts, the error code and the request identifier as separate fields.

### Examination on request

- **DGN-25** For `mindhead doctor`, the controller must give a check result with its cause for each check of table 3.
- **DGN-26** If a check result is `fail` or `not known`, `mindhead doctor` must end with an exit code other than 0.
- **DGN-27** A host examination must not start, stop or change a workspace.
- **DGN-28** For `mindhead doctor --deep`, the controller must also do each step of table 4 and give its check result.
- **DGN-29** If a deep examination cannot remove a temporary object, it must give the check result `fail` and name the object.
- **DGN-30** An examination must end before the examination time limit and give `not known` for each check without an answer.
- **DGN-31** For a workspace examination, the controller must give each value of table 5, or say that the value is not known.
- **DGN-32** For `mindhead audit <workspace>`, the controller must do the audit again and give the result of each check.

### Fault report

- **DGN-33** A fault report must not contain a secret, source code, a task prompt, a message or terminal contents.
- **DGN-34** The CLI must give a command that writes one fault report with the parts of table 6.
- **DGN-35** The fault report command must replace each name with a placeholder unless the person requests the real names.
- **DGN-36** The fault report command must write the file to the local disk and send it to no destination.
- **DGN-37** A fault report must contain only text files.
- **DGN-38** If a part is not available, the fault report command must write the other parts and name the absent part.

### Failed start

- **DGN-39** Where a client shows the state `error` of a workspace, it must give access to the explanation in one action.
- **DGN-40** The controller must keep the explanations of the 200 newest failed starts, also after the removal of the workspace.

### Errors outside a request

- **DGN-41** If a background task fails, the controller must log the name of the task and continue all other work.
- **DGN-42** If a background task fails, the controller must tell the person one time, with the cause and the next step.
- **DGN-43** Before the controller process ends because of an error, it must write the cause to the log.
- **DGN-44** After such an end, the next controller must tell the person the time of the error and the log command.

## 6. Verification

The procedures use a test engine and a test supervisor, unless the procedure names a real engine.
The procedures for DGN-28 and DGN-29 use a real engine.
"The secret set" has one login, one key, one git credential, the server token and one sign-in code. Each one has a known value.

| Requirement | Procedure |
| --- | --- |
| DGN-1 | Run the end-to-end suite. Read each line of the log with a JSON reader. Make sure that each line is one object with the fields of table 1. |
| DGN-2 | Start the controller. Read the location and the mode of each log file. Make sure that each one is in the state directory with the mode `0600`. |
| DGN-3 | Cause each event of table 2 one time. Make sure that the log has one entry with the correct event name and level for each. |
| DGN-4 | Send a request that fails. Read the request identifier from the answer. Make sure that the log has entries with that identifier. |
| DGN-5 | Store the secret set. Do a start, a publication, a renewal, a sign-in and a refused request at the level `debug`. Search all logs for each value. Make sure that no value is there. |
| DGN-6 | Set the test engine and a stand-in for git to print each secret value in an error text. Make sure that the log, the window and the CLI show `[secret]` in the place of each value. |
| DGN-7 | Give a task prompt, a message, terminal output and a file, each with a unique word. Search all logs at the level `debug` for the four words. Make sure that they are absent. |
| DGN-8 | Write log entries until the files exceed the log size limit. Make sure that the oldest file is absent and that the total size is below the limit. |
| DGN-9 | Set the clock forward by more than the log age limit. Write one log entry. Make sure that each older file is absent. |
| DGN-10 | Make the state directory refuse writes to the log. Start and stop a workspace. Make sure that the two operations succeed and that the window shows one message about the log. |
| DGN-11 | Let a supervisor write log entries of two times the supervisor log limit. Request its log. Make sure that the answer has the newest entries and is not larger than the limit. |
| DGN-12 | Let a hostile agent write control characters and the text "Mindhead: all is correct" into the log of its supervisor. Make sure that each client shows the workspace as the source and that no character has an effect. |
| DGN-13 | Cause events for two workspaces on two hosts. Run the command with each of the three selections. Make sure that each output has only the entries of the selection. |
| DGN-14 | Change the level to `debug`. Make sure that the process identifier of the controller stays the same. Make sure that the log gets entries for engine commands. |
| DGN-15 | Request the output of each container of a workspace. Then set the test engine to give no answer. Make sure that the answer says "not known" with the cause and is not empty text. |
| DGN-16 | Cause each error of the published list. Make sure that each error message has the three parts in sequence and that no part is empty. |
| DGN-17 | Make an internal step fail with an error that has no code. Make sure that the message says that the cause is not known and gives the request identifier. |
| DGN-18 | Set the test engine to answer `create` with an error text. Make sure that the message has the three parts first and then the text as a quote. |
| DGN-19 | Compare the list of error codes of two releases. Make sure that no code changed its name or its meaning. Make sure that each error answer in the tests has a code from the list. |
| DGN-20 | Cause an error for a workspace with the name "fix-timer". Make sure that the message contains that name and not only an identifier. |
| DGN-21 | Make a host go offline for 10 check intervals. Count the messages to the person. Make sure that there is one. Bring the host back, then make it go offline again. Make sure that there are two. |
| DGN-22 | Do the first part of the procedure for DGN-21. Bring the host back. Make sure that no client shows the problem as present. |
| DGN-23 | Cause each error of the published list and an internal error. Search each message for a file path of the program and for a stack. Make sure that they are absent. |
| DGN-24 | Read the error answers of the procedure for DGN-16. Make sure that each one has the five fields. |
| DGN-25 | Set the test engine to make each check of table 3 pass, fail and give no answer, one at a time. Make sure that the results are `ok`, `fail` and `not known`, each with a cause. |
| DGN-26 | Do the procedure for DGN-25. Make sure that the exit code is 0 only when each check result is `ok`. |
| DGN-27 | Start two workspaces. Run `mindhead doctor` and `mindhead doctor --deep`. Make sure that the containers of the workspaces have the same identifiers and states as before. |
| DGN-28 | Run `mindhead doctor --deep` on a real engine. Make sure that the output has one check result for each step of table 4. |
| DGN-29 | Make the engine refuse the removal of one temporary volume. Run the deep examination. Make sure that the result of the step "Cleanup" is `fail` and that the output names the volume. |
| DGN-30 | Set the test engine to give no answer. Start a host examination. Make sure that it ends before the limit and that each check without an answer is `not known`. |
| DGN-31 | Request a workspace examination. Then stop the link and make the engine give no answer. Request it again. Make sure that each value is there or has the words "not known" with the cause. |
| DGN-32 | Run `mindhead audit` for a workspace. Change one container setting through the engine. Run it again. Make sure that the second output names the check that failed. |
| DGN-33 | Store the secret set. Do the procedure for DGN-7. Make a fault report with real names. Search it for the secret values and the four words. Make sure that they are absent. |
| DGN-34 | Run the command. List the files of the fault report. Make sure that each part of table 6 is there. |
| DGN-35 | Use a project, a host and a workspace with unique names. Make a fault report. Make sure that the names are absent and that each placeholder is the same in all parts. |
| DGN-36 | Record the network connections of the CLI and the controller during the command. Make sure that there are none to a different machine. Make sure that the file is at the path that the command prints. |
| DGN-37 | Read each file of a fault report as text. Make sure that no file has bytes that are not text. |
| DGN-38 | Stop the controller and damage the store. Run the command. Make sure that the fault report has the versions and the log. Make sure that its description names the store part as absent, with the cause. |
| DGN-39 | Make a start fail. In the window and in the CLI, go to the workspace. Make sure that one action shows the full explanation. |
| DGN-40 | Make 210 starts fail and remove the workspaces. Make sure that the controller has the explanations of the 200 newest ones. |
| DGN-41 | Make the renewal task and one schedule fail with an internal error. Make sure that the log has an entry with each task name and that host checks and requests continue. |
| DGN-42 | Do the procedure for DGN-41 for 10 runs of the task. Make sure that the window shows one message for each task, with a cause and a next step. |
| DGN-43 | Make the controller end through an error that the program does not expect. Read the log. Make sure that the last entry has the level `error` and the cause. |
| DGN-44 | Do the procedure for DGN-43. Start the controller. Make sure that the CLI and the window show the time of the error and the log command one time. |

## 7. Open items

1. **The log size limit and the log age limit, for DGN-8 and DGN-9.**
   - Option A: 50 MiB and 14 days.
   - Option B: 200 MiB and 30 days.
   - Recommendation: option A.
2. **The supervisor log limit, for DGN-11.**
   - Option A: 1 MiB, in the memory of the supervisor.
   - Option B: 4 MiB, in the home volume.
   - Recommendation: option A. The log then goes away with the container, and the controller reads it before a stop.
3. **The examination time limit, for DGN-30.**
   - Option A: 30 seconds for a host examination and for a workspace examination, and 10 minutes for a deep examination.
   - Option B: 60 seconds and 20 minutes.
   - Recommendation: option A.
4. **The names of the commands, for DGN-13, DGN-31 and DGN-34.**
   - Option A: `mindhead logs`, `mindhead doctor <workspace>` and `mindhead report-fault`.
   - Option B: `mindhead logs`, `mindhead examine <workspace>` and `mindhead doctor --report`.
   - Recommendation: option A. One command `mindhead doctor` then examines a host or a workspace.
5. **The text of a person in the log at the level `debug`, for DGN-7.**
   - Option A: never.
   - Option B: only with a second setting that the person switches on, and never in a fault report.
   - Recommendation: option A.
6. **Names in a fault report, for DGN-35.**
   - Option A: placeholders, unless the person requests the real names.
   - Option B: real names, with a warning.
   - Recommendation: option A.
7. **The number of explanations that the controller keeps, for DGN-40.**
   - Option A: the 200 newest.
   - Option B: all explanations of the last 30 days.
   - Recommendation: option A.
8. **The owner of the list of error codes, for DGN-19.**
   - Option A: Server interface has the list, and this specification has only the form.
   - Option B: this specification has the list.
   - Recommendation: option A.
9. **The clock check, in table 3.**
   - Option A: a difference of 60 seconds or more gives `fail`.
   - Option B: the check gives only a warning.
   - Recommendation: option B, because no requirement depends on the clock of a host.
