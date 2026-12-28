# Performance

Domain: Quality
Identifier: PRF

## 1. Purpose

A person who runs many agents needs a controller that answers quickly, also when sixty workspaces change state.
A limit without a value cannot fail a test, and a slow product then looks correct.
This specification gives one reference workload and the limits of time, memory and capacity under it.

## 2. Scope

This specification includes:

- the reference workload, the reference machine and the measurement records
- the time for the start of a workspace
- the response time of the controller and the time for which it can stop its other work
- the store under the reference workload
- the size of the state traffic
- the memory of the controller, the supervisor and the window
- the number of workspaces on one host, and the number of hosts
- the load without work.

This specification does not include:

- the revisions, the updates and the recovery of the state in the window. Refer to CLS-1 to CLS-15, CLS-48 and CLS-49 of Client state.
- the display of terminal output in the window. Refer to CLS-24 to CLS-27 of Client state.
- the time limits of the writes of the store. Refer to STO-28 and STO-29 of Store.
- the time limits of engine commands and of host checks. Refer to TRN-22 to TRN-25, TRN-50, TRN-51 and TRN-63 of Transport and ENG-2, ENG-3 and ENG-25 of Engine results.
- the flow control of forwarded connections. Refer to TRN-43 to TRN-49 of Transport.
- the build of images. Refer to IMG-20 to IMG-27 of Images.
- the limits of memory and processors that a person sets for a workspace. Refer to ISO-18 to ISO-20 of Containers.
- the limits of the search and of the chat. Refer to SRC-14 to SRC-17 of Search and CHT-16 to CHT-27 of Chat.
- the speed of a model service. No specification includes it.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| server | The HTTP server in the controller process. It serves the window and the CLI. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| workspace | The containers, the volumes and the network of one agent. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| engine container | The container of a workspace that runs the nested engine. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| task | A unit of work for an agent. |
| task queue | The tasks that wait for a start. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| image | The initial files for a container. |
| start | The sequence of steps that makes the containers and starts the agent. |
| store | The database in which the controller keeps its records. |
| record | One item in the store, with a kind and an identifier. |
| change | All the writes and deletes that belong to one operation. |
| write | One operation that saves or deletes one record in the store. |
| write block limit | The maximum time for which one write can stop all other work of the controller. |
| write time limit | The maximum time between the start of a write and its result. |
| full state | A complete copy of the state that the server sends to a window. |
| update | A message with the changes between two revisions. |
| state connection | The connection that carries state from the server to a window. |
| reference workload | The approved conditions for the performance tests. |
| link | The data connection between the controller and one supervisor. |
| terminal | The text interface that gives input to a program and shows its output. |
| forwarded connection | One TCP connection that goes through the link. |
| host check | One examination of a host by the controller. The controller does it again and again. |
| check interval | The time between two host checks of one host. |
| test engine | An engine for tests that gives a set answer to each engine command. |
| status page | The document in which the project tells what it tested and what it did not test. |
| automatic run | A set of checks that a build service starts without a person. |
| MiB | A mebibyte, or 1048576 bytes. |
| agent terminal | The terminal in which the supervisor runs the agent. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| CLI | The `mindhead` command on the machine of the person. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| nested container | A container that the nested engine creates. |
| nested engine | The rootless Podman service of one workspace. |
| owner | The one controller that has permission to control a workspace. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. |
| scripted harness | A harness for tests that runs the command lines in its prompt. |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. |
| usage limit | A limit of a service that makes the service refuse more requests. |
| volume | A file system that the engine manages and keeps when a container stops. |
| person | A human who uses Mindhead. |
| reference machine | The machine with the approved properties on which the controller runs for the performance tests. |
| reference host | A host with the approved properties for the performance tests. |
| measurement record | The result of one performance test, with the conditions of the test. |
| limit | A value with a unit that a measured value must not exceed. Table 2 of Performance gives the limits. |
| start time | The time from a start command to an agent terminal that accepts input. |
| response time | The time from the arrival of a request at the server to the last byte of its answer. |
| block time | A time during which the controller does one step and can do no other work. |
| read request | A request to the server that changes no record. |
| aged store | A store with the records of long use. Table 1 of Performance gives its contents. |
| workspace capacity | The number of `running` workspaces on one host for which the limits apply. |
| host capacity | The number of hosts of one controller for which the limits apply. |
| workspace maximum | The setting of a host that gives the largest permitted number of `running` workspaces. |
| idle load | The processor time that Mindhead uses when no agent works and no person gives a command. |
| engine command | One call of the engine program on a host. |
| model service | A provider that runs models for a harness. |
| product version | The version number of a release, in the form `MAJOR.MINOR.PATCH`. |
| local host | The machine of the controller, as a host. The clients show it with the name `This machine`. |
| package registry | A server that gives the packages of one programming language and the numbers of their versions. Harness packages come from the registry of the npm type. |

## 4. Concepts

### 4.1 Why the product needs a reference workload

A time limit has no meaning without conditions.
A controller with two workspaces answers quickly on each machine.
The same controller with sixty workspaces can be slow, because some operations do work for each workspace.
The reference workload gives the conditions. Each limit of this specification applies under these conditions.

The workload is large for one person and small for a machine.
It is the size at which a person starts to see delays, and thus the size at which faults of design become visible.

Table 1: The reference workload

| Property | Value |
| --- | --- |
| Workspaces | 60, of which 40 are `running` |
| Tasks | 240 |
| Windows | 2, each with a state connection and one terminal |
| Hosts | 4: the local host and 3 remote hosts through SSH, with 10 `running` workspaces each |
| Delay of the network to a remote host | 50 milliseconds for a message and its answer |
| State changes | 25 changes of one record in each second, for 60 seconds |
| Terminal output | 1 MiB in each second for 10 seconds, in one terminal |
| Aged store | The removal records of 1000 workspaces, 100000 messages and 10000 tasks that ended |

The performance tests of Client state use the same workload.
The number of workspaces of one controller has no limit of its own. The project does no tests above the reference workload.

### 4.2 How to measure

A performance test needs the same conditions each time.
The tests of the controller use a test engine and test supervisors with fixed delays.
They need no real host, and their results depend only on the controller and on the reference machine.
The tests of the start time and of capacity use a real engine on a reference host.
Table 3 gives the properties of the two machines.

The build service has machines that change, and other work can use them at the same time.
The automatic run of each change uses such a machine, thus it can find only large faults.
It measures five limits and permits two times the value. A release needs all limits on the reference machine and the reference host.

A single slow operation is not a fault of design. An operation that is slow each time is a fault.
Thus a time limit applies to 95 of each 100 operations, unless the requirement says "each".
A limit for the block time applies to each step, because one long step delays all clients.

A measurement record contains the value, the limit, the product version, the date and the properties of the machines.
Without these conditions, a person cannot compare a value with a later value.

### 4.3 One process, and the block time

The controller does most of its work in one sequence of steps in one process.
During one step, it can do no other work.
A step that waits for the disk or calculates for a long time stops all requests, all links and all terminals.
A person sees this as a terminal that does not show a key, or a window that does not change.

An example is a write to the store that waits until the disk confirms the data.
On a usual disk, this wait is tens of milliseconds, and 25 changes in a second then use most of the second.
STO-28 of Store limits the block time of a write.
The block limit of this specification applies to each other step.
It is larger than the limit for a write, because the text of a full state needs more time than one record.

### 4.4 The size of the state traffic

The state is the data about hosts, projects, workspaces and tasks that a window shows.
The full state increases with the number of workspaces and tasks.
A server that sends the full state for each change sends the product of the two sizes.
For the reference workload, one full state is hundreds of kilobytes, and 25 changes in a second give many megabytes.
The server must also make this text for each window, and that work is block time.

Client state gives the answer: the server sends an update with only the changed records.
This specification adds two size limits: one for a full state and one for the update of one change.

### 4.5 The parts of a start

A start has parts with very different times.

| Part | Usual time | Depends on |
| --- | --- | --- |
| The build of the images, only if they are absent | Minutes | The network and the package registry |
| The creation of the volumes, the network and the containers | Seconds | The engine and the disk of the host |
| The checkout of the repository | Seconds | The size of the repository |
| The audit | Less than a second | The engine |
| The start of the nested engine, if the workspace has one | Seconds | The engine and the kernel |
| The start of the harness | Seconds | The harness |

The start time limit applies when the images are on the host and the repository is small.
The time of the harness itself is not a part of Mindhead, but the person waits for it also.
Thus the start time ends when the agent terminal accepts input.
The performance tests use the scripted harness, so that a new harness version does not change the result.

### 4.6 Capacity

Three resources limit the number of workspaces on one host.

- **Memory and processors.** Each workspace has two or three containers of Mindhead and the processes of the agent.
- **Connections.** Each link is one session of `ssh`. An SSH server accepts a limited number of sessions on one connection, and the usual value is 10. TRN-18 of Transport puts the links on more than one connection.
- **Engine commands.** TRN-19 of Transport limits the commands that run at the same time on one host.

The workspace capacity is the number for which the project does the tests. More workspaces are possible, but the project does no tests for them.
The workspace maximum is a setting. It prevents a start that the host cannot carry.
A person can set it below the workspace capacity for a small host, or above it for a large one.
The number of workspaces does not show how much memory the agents use. Thus the controller also examines the free memory before a start.

### 4.7 The load without work

Agents frequently wait: for a person, for a usage limit or for the night to end.
A controller on a laptop must then use little energy.
The controller does host checks and keeps links open during this time, and the supervisor monitors its terminals.
The idle load is the processor time of all this work together.

## 5. Requirements

### The limits

Table 2: The limits

| Number | Limit | Requirement | Value | Conditions |
| --- | --- | --- | --- | --- |
| L-1 | Start time limit | PRF-5 | 5 seconds on the local host, 10 seconds on a remote host | The images are on the host. The repository has at most 1000 files and 10 MiB. The workspace has no nested engine. |
| L-2 | Parallel start limit | PRF-7 | 30 seconds | The conditions of L-1, for the last of the 10 starts |
| L-3 | Response limit | PRF-9 | 100 milliseconds | The reference workload |
| L-4 | Block limit | PRF-10 | 50 milliseconds | Each step, except a write to the store |
| L-5 | Controller start limit | PRF-12 | 3 seconds | From the start of the process, with the aged store |
| L-6 | Terminal limit | PRF-14 | 30 milliseconds on the local host, 80 milliseconds on a remote host | From the key to the display. The remote value includes the network delay of table 1. |
| L-7 | Full-state limit | PRF-17 | 1 MiB | Before compression |
| L-8 | Update limit | PRF-18 | 4096 bytes | Before compression |
| L-9 | Client limit | PRF-20 | 16 state connections | All windows together |
| L-10 | Controller memory limit | PRF-21 | 1024 MiB | The largest value during the reference workload |
| L-11 | Supervisor memory limit | PRF-23 | 256 MiB | 5 terminals and 100 MiB of output |
| L-12 | Window memory limit | PRF-24 | 1024 MiB | One browser tab after 60 minutes |
| L-13 | Container memory limit | PRF-25 | 128 MiB | The gate and the engine container together, without work |
| L-14 | Workspace capacity | PRF-26 | 20 `running` workspaces | One host |
| L-15 | Host capacity | PRF-27 | 10 hosts | One controller |
| L-16 | Idle load limit | PRF-31 | 5 percent of one processor | The mean value of 10 minutes |
| L-17 | Forward rate | PRF-33 | 30 megabytes in each second | A minimum, in each direction, on the local host |

Table 3: The machines for the performance tests

| Property | Reference machine | Reference host |
| --- | --- | --- |
| Processors | 4 | 8 |
| Memory | 8 gibibytes | 32 gibibytes |
| Disk | Solid-state disk | Solid-state disk |

The reference host has more memory, because it carries 20 workspaces with their agents.

### Measurement

- **PRF-1** The project must use the one reference workload of table 1 for all performance tests.
- **PRF-2** Each performance test must write a measurement record.
- **PRF-3** If a value does not obey its limit on a reference machine or reference host, the automatic run must fail.
- **PRF-4** The status page must give the newest measured value for each limit of table 2.
- **PRF-34** Before each release, the project must do all performance tests on the reference machine and the reference host.
- **PRF-35** For each change to the project, the automatic run must measure L-3, L-4, L-5, L-7 and L-8 on the build service.
- **PRF-36** If a value of PRF-35 is above two times its limit, the automatic run must fail.
- **PRF-37** A performance test must fail if more than 5 of each 100 operations exceed the time limit.

PRF-37 does not apply to the block limit and to the write time limit. PRF-10 and PRF-15 apply to each step and to each change.

### Start of a workspace

- **PRF-5** With the images on the host, the controller must complete a start in less than the start time limit.
- **PRF-6** If a start takes more than 2 seconds, each client must show the step in progress and its time.
- **PRF-7** The controller must complete 10 starts on one host at the same time in less than the parallel start limit.
- **PRF-8** If a start waits for other starts on its host, each client must show that the start waits.

### Response of the controller

- **PRF-9** Under the reference workload, the server must answer a read request in less than the response limit.
- **PRF-10** Under the reference workload, the controller must keep each block time below the block limit.
- **PRF-11** If one host does not answer, the controller must still obey PRF-9 and PRF-10 for all other hosts.
- **PRF-12** With the aged store, the server must answer its first request in less than the controller start limit.
- **PRF-13** The server must answer requests before the controller has a link to each workspace.
- **PRF-14** During a transfer on a forwarded connection, the controller must show a typed character in less than the terminal limit.

### Store

- **PRF-15** Under the reference workload, the store must save each change in less than the write time limit.
- **PRF-16** With the aged store, the controller must obey PRF-9 and PRF-10.

### State traffic

- **PRF-17** The server must keep the full state for the reference workload below the full-state limit.
- **PRF-18** The server must keep the update for a change of one record below the update limit.
- **PRF-19** The server must serve 8 state connections at the same time and still obey PRF-9.
- **PRF-20** If a new state connection exceeds the client limit, the server must refuse it and give the limit.

### Memory

- **PRF-21** Under the reference workload, the controller must use less memory than the controller memory limit.
- **PRF-22** During 60 minutes of the reference workload, the memory of the controller must not increase by more than 10 percent.
- **PRF-23** With 5 terminals and 100 MiB of terminal output, the supervisor must use less memory than the supervisor memory limit.
- **PRF-24** After 60 minutes of the reference workload, the window must use less memory than the window memory limit.
- **PRF-25** Without work, the gate and the engine container together must use less memory than the container memory limit.

### Capacity

- **PRF-26** With `running` workspaces up to the workspace capacity on one host, the controller must obey PRF-9 and PRF-10.
- **PRF-27** With hosts up to the host capacity, the controller must do each host check in the check interval.
- **PRF-28** The controller must have a workspace maximum for each host, with the workspace capacity as the default value.
- **PRF-29** If a start exceeds the workspace maximum of its host, the controller must refuse the start and give the maximum.
- **PRF-30** If PRF-29 refuses the start of a task of an orchestrator, the controller must keep that task in the task queue.
- **PRF-38** If the free memory of a host is below 2048 MiB before a start, the controller must warn the person.
- **PRF-39** The controller must accept each workspace maximum from 1 to 100 and refuse all other values.
- **PRF-40** The controller must not refuse a new workspace because of the total number of its workspaces.

HST-43 of Hosts applies if the free memory is not known. HST-44 of Hosts gives the warning for the free space.

### Load without work

- **PRF-31** With the reference workload and no changes, the controller must use less processor time than the idle load limit.
- **PRF-32** Without terminal output and without requests, the supervisor must use less than 1 percent of one processor.
- **PRF-33** A forwarded connection must carry data at the forward rate or faster.

## 6. Verification

The procedures for PRF-5 to PRF-8, PRF-23, PRF-25, PRF-26, PRF-32 and PRF-33 use a real engine on a reference host.
The other procedures use the reference machine, a test engine and test supervisors with the delays of table 1.
"Run the reference workload" includes all rows of table 1, unless the procedure names the aged store separately.

| Requirement | Procedure |
| --- | --- |
| PRF-1 | Read the configuration of each performance test. Make sure that each one uses the values of table 1. |
| PRF-2 | Run each performance test. Make sure that each measurement record has the value, the limit, the product version and the date. Make sure that it has the properties of the machines. |
| PRF-3 | Add a delay to the controller that puts one value above its limit. Start the automatic run. Make sure that it fails and names the limit. |
| PRF-4 | Compare the status page with the measurement records of the release. Make sure that each limit of table 2 has its newest value and date. |
| PRF-34 | Read the measurement records of the last release. Make sure that each limit has a record from a machine with the properties of table 3. |
| PRF-35, PRF-36 | Read the result of an automatic run. Make sure that it has the five values. Add a delay that makes one value three times its limit. Make sure that the run fails. |
| PRF-37 | Give a performance test 100 operations with 5 slow ones, then with 6 slow ones. Make sure that it passes, and then fails. |
| PRF-5 | Build the images. Do 100 starts of a workspace with a small repository, one after the other. Make sure that 95 start times are below the limit. Repeat on a remote reference host. |
| PRF-6 | Make one step of a start take 10 seconds. Make sure that the window and the CLI show the name of that step and its time until now. |
| PRF-7 | Send 10 start commands at the same moment for one host. Measure the time until the last agent terminal accepts input. |
| PRF-8 | Send 30 start commands at the same moment for one host. Make sure that each start that did not begin shows the words for a wait. |
| PRF-9 | Run the reference workload. Send 1000 read requests for the state and for one workspace during it. Make sure that 95 of each 100 response times are below the limit. |
| PRF-10 | Run the reference workload. Measure each time for which the controller starts no new step. Make sure that each one is below the block limit. |
| PRF-11 | Make one of the four hosts give no answer to each command. Do the procedures for PRF-9 and PRF-10 with requests about the other hosts. |
| PRF-12 | Make the aged store. Start the controller process. Measure the time until the first answer to a state request. Repeat this 100 times. |
| PRF-13 | Set each test supervisor to answer `hello` after 20 seconds. Start the controller. Make sure that a state request gets its answer before the first `hello` answer. |
| PRF-14 | Transfer data at the forward rate on a forwarded connection. Type 100 characters in a terminal of the same workspace. Measure the time from each key to its display. Repeat on a remote host with the delay of table 1. |
| PRF-15 | Run the reference workload. Make sure that the 1500 changes are in the store and that no write failed. Make sure that each write took less than the write time limit. |
| PRF-16 | Make the aged store. Do the procedures for PRF-9 and PRF-10. |
| PRF-17 | Load the reference workload. Open a state connection. Measure the bytes of the full state before compression. |
| PRF-18 | Change the state of one workspace, then the status of one task. Measure the bytes of each update at each window before compression. |
| PRF-19 | Open 8 state connections. Do the procedure for PRF-9. |
| PRF-20 | Open state connections up to the client limit, then one more. Make sure that the last one gets a refusal with the limit and that the others stay open. |
| PRF-21 | Run the reference workload. Read the memory of the controller process at its largest value. |
| PRF-22 | Run the state changes of the reference workload again and again for 60 minutes. Compare the memory after minute 5 with the memory after minute 60. |
| PRF-23 | Open 5 terminals in one workspace. Write 100 MiB of output to them. Read the memory of the supervisor process. |
| PRF-24 | Keep a window open for 60 minutes of the reference workload, with the terminal output of table 1 each minute. Read the memory of the browser tab. |
| PRF-25 | Start a workspace with a nested engine and a gate and no nested container. Wait 5 minutes. Read the memory of the two containers from the engine. |
| PRF-26 | Start workspaces up to the workspace capacity on one reference host, each with a scripted harness that writes output. Do the procedures for PRF-9 and PRF-10. |
| PRF-27 | Add hosts up to the host capacity. Make all hosts but one give no answer. Make sure that the host check of the last host occurs in each check interval. |
| PRF-28 | Add a host. Read its workspace maximum. Make sure that it is the workspace capacity. Change it and read it again. |
| PRF-29 | Set the workspace maximum to 2. Start 3 workspaces. Make sure that the controller refuses the third start and that the message gives the number 2. |
| PRF-30 | Set the workspace maximum to 2. Let a scripted orchestrator plan 3 tasks. Make sure that the third task stays in the task queue and starts when one workspace stops. |
| PRF-38 | Set the test engine to give 2000 MiB of free memory, then 2100 MiB. Start a workspace each time. Make sure that only the first start gives a warning and that the two starts continue. |
| PRF-39 | Set the workspace maximum to 0, 1, 100 and 101. Make sure that the controller accepts only 1 and 100. |
| PRF-40 | Make 201 workspaces on test engines, all `stopped`. Make sure that the controller accepts each one. |
| PRF-31 | Load the reference workload and send no changes for 10 minutes. Measure the processor time of the controller process. |
| PRF-32 | Start a workspace with a scripted harness that waits. Measure the processor time of the supervisor for 10 minutes. |
| PRF-33 | Send 1 GiB through a forwarded connection to a workspace on the local host, in each direction. Measure the rate. |
