# Engine results

Domain: Hosts
Identifier: ENG

## 1. Purpose

The controller knows the containers of a host only through the answers of the engine.
An answer that does not come is not an answer that says "no".
This specification tells you what each engine command must return and how the controller must use the result.

## 2. Scope

This specification includes:

- the three results of each operation on a remote object
- the lists of containers that the controller reads from an engine
- the use that the controller can make of each result
- the host checks
- the text that a person sees when a value is not known.

These subjects are in other specifications:

- the route of a command to the engine, the stop of a command and the link: Transport
- the states of a workspace and their transitions: Lifecycle
- the store and the owner of a workspace: Store
- the snapshot before a removal: Snapshot
- the arguments of the commands that make a container: Containers and Nested engine
- the state in the window and its connections: Client state.

ENG-1 and ENG-35 apply to each operation on a remote object. All other specifications use these three results and these words.
The other requirements apply to each engine command that ends with an answer.
They do not apply to the `exec -i` command that carries a link, because that command has no end of its own.
TRN-27 to TRN-35 of Transport apply to that command.
For the git commands that move commits through `exec -i`, refer to GIT-28 and GIT-29 of Git flow.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| window | The Mindhead user interface in a browser tab. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| engine service | The process on the host that does the work for the engine program. Docker has one. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| store | The database in which the controller keeps its records. |
| Mindhead container | A container that has the label `mindhead.managed`. |
| label | A name and a value that the engine keeps on a container. |
| volume | A file system that the engine manages and keeps when a container stops. |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| engine command | One call of the engine program on a host. |
| read | An engine command that changes nothing on the host, for example `inspect`, `ps`, `logs` or `stats`. |
| object | A container, a volume, a network or an image on a host. |
| time limit | The maximum time between the start and the end of a command or a request. |
| idle limit | The maximum time during which a command can give no output. |
| wait limit | The maximum time that a collected command can wait before it starts. |
| result | What the controller knows after one operation on a remote object. It is a success, a failure or not known. |
| success | The result when the answer shows that the operation occurred, and the controller read the full answer. |
| failure | The result when the answer shows that the operation did not occur. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| remote object | An object that the controller cannot read or change directly, for example a host, a container, a workspace, a git host or a provider. |
| absent | The answer of the engine that there is no such object. This answer is a success of a read. |
| cause | The reason for a failure or for a not-known result. Table 1 of Engine results gives the causes for engine commands. |
| host check | One examination of a host by the controller. The controller does it again and again. |
| check interval | The time between two host checks of one host. |
| test engine | An engine for tests that gives a set answer to each engine command. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| host-loss confirmation | The loss confirmation with which a person tells that a host does not come back. |
| reconciliation | The comparison of the stored states with the list of containers of a host. |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. |
| shown state | The state that a client shows. It is the stored state or `unreachable`. |
| link | The data connection between the controller and one supervisor. |
| record | One item in the store, with a kind and an identifier. |
| owner | The one controller that has permission to control a workspace. |
| image | The initial files for a container. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |
| package registry | A server that gives the packages of one programming language and the numbers of their versions. Harness packages come from the registry of the npm type. |
| git host | A service that keeps git repositories and pull requests, for example GitHub or GitLab. |

## 4. Concepts

### How the controller knows a host

A container engine makes, starts, stops and removes containers on one machine.
The controller sends it commands through its command-line program, `podman` or `docker`.
Transport tells how a command gets to the engine on this machine or on a remote host.

On the host itself, no Mindhead program tells the controller that a container changed.
Thus it knows a container only from the last answer of the engine.
Between two answers, a container can end, and a person can remove it with the engine.

Mindhead puts the label `mindhead.managed` on each of its objects.
The controller uses the label to find the Mindhead containers between the other containers of the host.

### What a command gives back

A command that ends gives three things: an exit code, an output and an error output.
The exit code 0 usually means that the engine did the command.
A different exit code does not tell why the engine did not do it.
These two answers of `inspect` can have the same exit code:

- `Error: No such container: abc`: the engine looked, and the container is absent.
- `Cannot connect to the Docker daemon`: nobody looked.

The first answer tells something about the container. The second answer tells nothing about it.
Thus the exit code alone is not sufficient, and the text is also necessary.
An engine can change its texts, and no list of them is complete.
If the controller does not know a text, it cannot take the text for a clear "no".

### Four places where an answer can stop

A command goes through a chain, and each part can fail:

1. The controller starts a local process. For a remote host, this process is `ssh`.
2. `ssh` connects to the host. If it cannot connect or if the connection breaks, `ssh` ends with the exit code 255.
3. The engine program starts on the host. If there is no such program, the shell gives the exit code 127.
4. The engine program does the work, or sends it to the engine service.

Docker has an engine service. The `docker` program is only a client of that service.
Podman usually has no service, and the `podman` program does the work itself.
If the Docker service does not answer, the `docker` program still answers with an error text of its own.
Some commands, for example `docker info`, can also give data about the program itself.
This data does not show that the service operates.

### The three results

An operation on a remote object has exactly one of three results:

- Success: the answer shows that the operation occurred.
- Failure: the answer shows that the operation did not occur.
- Not known: there is no answer, or the answer is not readable. The operation can still occur later.

A failure and a not-known result are different for the next step.
After a failure, the controller can do the operation again.
After a not-known result, it must first examine the effect, because a second operation can do harm.

These results apply to a command of the engine, a request on the link, a git operation and a call to a provider.
The mark `maybe` of Delivery is the not-known result for the delivery of one message.
The tables below give the details for an engine command.

Table 1: The causes of a not-known result

| Cause | Condition |
| --- | --- |
| Time limit | The engine command reached its time limit, its idle limit or its wait limit. |
| Cancelled command | The caller cancelled the engine command before its end. |
| No connection to the host | The controller did not get a connection to the host, or the connection broke before the command ended. |
| No engine program | The host did not start the engine program. |
| No connection to the engine service | The engine program did not get a connection to the engine service. |
| Answer not readable | The exit code was 0, but the controller cannot read the full output. |
| Error text not known | The exit code was not 0, and the controller does not know the error text. |

Table 2: Examples of the three results

| Command | What occurs | Result |
| --- | --- | --- |
| `inspect` | The engine gives the data of the container. | Success |
| `inspect` | The engine answers that there is no such container. | Success, with the answer absent |
| `rm` | The engine answers that there is no such container. | Success, with the answer absent |
| `create` | The engine answers that the name is in use. | Failure |
| `volume rm` | The engine answers that a container uses the volume. | Failure |
| `stop` | No answer comes before the time limit. | Not known: time limit |
| `create` | The connection breaks before the answer. | Not known: no connection to the host |
| `ps` | The Docker service does not answer. | Not known: no connection to the engine service |
| `inspect` | The exit code is 0, but the JSON output has no end. | Not known: answer not readable |
| `create` | The exit code is 125, and the controller does not know the error text. | Not known: error text not known |

### Why not known is not absent

Assume that the controller sends `stop` and the connection breaks.
Three things are possible: the command did not arrive, the container stopped, or the container stops a moment later.
The controller cannot tell which of them is true.
A time limit gives the same problem, because the controller stops only the process on its own machine.
The engine can continue the command on the host.

If the controller takes "no answer" for "no container", it makes incorrect decisions:

- It shows the state `stopped` for a workspace although its agent works.
- A start then removes the containers of that agent, and the agent loses its work in progress.
- A removal deletes the record, and the containers stay on the host without an owner.

A not-known result thus changes nothing that the controller knew before.
It only shows that this knowledge is possibly out of date.

After a command that changes an object, the controller can find the truth with a read.
A read changes nothing, thus the controller can send it again without risk.
A second `create` or `stop` is safe only after the read shows that it is necessary.

### The list of containers

The controller needs two commands for a list.
The command `ps` gives the identifiers of all Mindhead containers.
The command `inspect` then gives the data of each of them: the name, the labels and the condition.

A container can go away between the two commands.
The engine then gives the data of the other containers and an error text for that one.
This is a complete list without one container, and it is correct.
If `inspect` gives nothing because the connection broke, the list is not empty. It is not known.

An empty list is a strong statement: the host has no workspace.
Reconciliation uses the list to change the stored state of each workspace of the host.
Thus one incorrect empty list has an effect on all workspaces of that host.

### Host checks

A host has one of these states:

| State | Definition |
| --- | --- |
| `connecting` | The controller examines the host for the first time or after a failure. |
| `online` | The engine answered the last host check. |
| `offline` | The engine did not answer the last host check. |

A host check sends the command `version` and reads the list of containers.
`version` is a small command that shows if the engine answers.
It does not show if the containers changed, thus the list is also necessary.
An engine can also answer `version` and give no list, for example when its disk does not respond.
The host then stays `online`, and the clients show a warning that its containers are not known.

The check interval is 45 seconds for the two reads. One list for each host in this time is a small load.

### Objects that stay

A command of a removal can give a failure or a result that is not known. An object then stays on the host, or possibly stays there.
If the controller deletes the record at that time, the workspace comes back later through adoption.
Thus the record stays until each object is absent, also after a removal with `--force`.
Force is a loss confirmation. It permits the loss of work, but it does not change what the controller knows about an object.
A person can repair the cause and request the removal again.
A host that never answers is different. Only a host-loss confirmation can then end the records.

### Values that a person sees

The clients show values from an engine, for example the processor load, the memory and the blocked connections.
Zero, an empty list and an empty text have a meaning for a person: "there is nothing".
If the controller has no answer, that statement is false, and the person does not look for the problem.
A clear statement that the value is not known, with the cause, tells the person what to repair.
All clients use the same words, for example: "not known: no connection to the host".

## 5. Requirements

### The three results

- **ENG-1** The controller must give each operation on a remote object exactly one of these results: success, failure or not known.
- **ENG-2** The controller must use a time limit of 60 seconds for an engine command that reads, and 120 seconds for a change.
- **ENG-3** If an engine command does not end before its time limit, the controller must give the result not known.
- **ENG-4** If the controller gets no connection to the host, the controller must give the result not known.
- **ENG-5** If the engine program gets no connection to the engine service, the controller must give the result not known.
- **ENG-6** If the exit code is 0 and the output is not readable, the controller must give the result not known.
- **ENG-32** If the controller stops an engine command or ends its wait, the controller must give the result not known.
- **ENG-33** If the connection to the host breaks before the command ends, the controller must give the result not known.
- **ENG-34** If the host does not start the engine program, the controller must give the result not known.
- **ENG-35** If a remote object gives no answer or no readable answer, the controller must give the result not known.
- **ENG-36** If the exit code is not 0 and the error text is unknown, the controller must give the result not known.
- **ENG-7** The controller must keep the text of the engine with each failure and with each unknown error text.
- **ENG-8** The controller must keep the cause with each not-known result.

These operations have a limit of their own in the place of ENG-2:

- a build and the download of an image: IMG-25 and IMG-26 of Images
- the reads of a host examination: HST-19 and HST-20 of Hosts
- a git transfer: TRN-22 of Transport and GIT-28 of Git flow
- a setup command: 15 minutes, as Lifecycle tells.

The command that carries a link has no time limit. TRN-31 and TRN-33 of Transport end it.
TRN-22 to TRN-25 and TRN-50 to TRN-53 of Transport tell when the controller stops a command or ends its wait.

### Absent objects

- **ENG-9** If the engine answers that there is no such object, the controller must give the answer absent for that object.
- **ENG-10** The controller must not take a failure or a not-known result for the answer absent.
- **ENG-11** The controller must not make an object again because a read of that object gave failure or not known.

### Lists of containers

- **ENG-12** The controller must give a list of containers only if the engine gave the data of each container.
- **ENG-13** If one command of a list gives failure or not known, the controller must give not known for the list.
- **ENG-14** If a container becomes absent between two commands of a list, the controller must give the list without that container.
- **ENG-15** The controller must give an empty list only if the engine answered that the host has no Mindhead container.

### Commands that change an object

- **ENG-16** The controller must record that a container does not run only if an engine answer shows that condition.
- **ENG-17** If a `stop` command gives failure or not known, the controller must read the state of that container.
- **ENG-18** If no engine answer shows that the container stopped, the controller must give an error to the caller.
- **ENG-19** If a command that makes an object gives not known, the controller must read that object before a second command.
- **ENG-20** The controller must delete a workspace record only if each object is absent or a person confirmed the host loss.

ENG-20 also applies to a removal with `--force`. LFC-27 of Lifecycle continues a removal that did not end.
HST-61 to HST-66 of Hosts give the rules for the host-loss confirmation.

### The state of a workspace

- **ENG-21** If the container list of a host is not known, the controller must keep each stored state of that host.
- **ENG-23** The controller must not show the state `stopped` for a workspace because a read gave failure or not known.

The number ENG-22 is out of use. LFC-7 of Lifecycle gives the shown state if the state of the main container is not known.

### Hosts

- **ENG-24** If the engine gives no answer to a host check, the controller must show the state `offline` for the host.
- **ENG-25** The controller must do a host check of each host at intervals of not more than 45 seconds.
- **ENG-26** At each host check of an `online` host, the controller must read the list of containers of that host.
- **ENG-27** If a read gave not known, the controller must send that read again at the next host check.
- **ENG-28** If the container list of an `online` host is not known, each client must show that condition for the host.
- **ENG-37** If an engine answers `version` but gives no container list, the controller must keep the host state `online`.

### What a person sees

- **ENG-29** If a value is not known, each client must show the words "not known" in the place of the value.
- **ENG-30** The controller must not put zero, an empty list or an empty text in the place of a not-known value.
- **ENG-31** Each client must show the cause immediately after the words "not known".

## 6. Verification

The procedures use a test engine. No procedure needs a real host.
The test engine can also give the answers of a connection that fails or breaks.

| Requirement | Procedure |
| --- | --- |
| ENG-1 | For each engine command, set the test engine to each condition of table 1. Make sure that the controller gives exactly one result. Repeat with a call to a supervisor, a git operation with the origin and a question to a provider: one success, one refusal and one without an answer. |
| ENG-2 | Do a host check, a start and a removal of a workspace. Record each engine command with its time limit. Make sure that `version`, a list and `inspect` have 60 seconds. Make sure that the creation, the start, the stop and the removal of an object have 120 seconds. |
| ENG-3 | Set the test engine to give no answer to `inspect`, and then to the removal of a container. Set the clock to one second before each time limit. Make sure that the command continues. Set the clock to the time limit. Make sure that the result is not known with the cause "Time limit". |
| ENG-4 | Set the test engine to give no connection to the host. Make sure that the result is not known with the cause "No connection to the host". |
| ENG-5 | Set the test engine to answer that the engine service does not answer. Make sure that the result is not known. |
| ENG-6 | Set the test engine to give exit code 0 and incomplete output. Make sure that the result is not known. |
| ENG-7 | Set the test engine to answer `create` with a known error text, and then with an unknown one. Make sure that the failure and the not-known result have these texts. |
| ENG-8 | Do the procedures for ENG-3 to ENG-6, ENG-32 to ENG-34 and ENG-36 again. Make sure that each result has the cause from table 1. |
| ENG-9 | Set the test engine to answer "no such container" to `inspect`. Make sure that the answer is absent and the result is success. |
| ENG-10 | Set the test engine to give no answer to `volume inspect`. Make sure that the controller does not take the result for the answer absent. |
| ENG-11 | Set the test engine to give no answer to `network inspect` and to `image inspect`. Do a start. Make sure that the controller sends no `network create` and no `build`. |
| ENG-12 | Set the test engine to give three containers for `ps` and the data of two for `inspect`. Make sure that the controller gives no list. |
| ENG-13 | Set the test engine to answer `ps` and to give no answer to `inspect`. Make sure that the list result is not known. |
| ENG-14 | Set the test engine to give three containers for `ps` and to answer absent for one of them. Make sure that the list has two containers. |
| ENG-15 | Set the test engine to give no container for `ps`. Make sure that the list is empty and the result is success. Then do the procedure for ENG-13. Make sure that the controller gives no list, not an empty list. |
| ENG-16 | Set the test engine to answer `stop` with an error, and to show that the container runs. Stop the workspace. Make sure that the stored state stays `stopping`. |
| ENG-17 | Set the test engine to give no answer to `stop`. Make sure that the controller sends an `inspect` for the same container. |
| ENG-18 | Do the procedure for ENG-16. Make sure that the caller of the stop gets an error with the text of the engine. |
| ENG-19 | Set the test engine to give no answer to the first `create`. Make sure that the controller sends `inspect` before a second `create`. |
| ENG-20 | Set the test engine to answer `volume rm` with an error. Do a removal, and then a removal with `--force`. Make sure that the record of the workspace stays each time. Let the host give no answer. Give the host-loss confirmation. Make sure that the record is absent. |
| ENG-21 | Give the store two workspaces in the state `running`. Set the test engine to give not known for the list. Do a host check. Make sure that the two stored states did not change. |
| ENG-23 | Do the procedure for ENG-21. Make sure that no workspace has the shown state `stopped`. |
| ENG-24 | Set the test engine to give no answer to each engine command. Do a host check. Make sure that the host state is `offline`. |
| ENG-25 | Use a test clock. Make sure that two host checks of one host are not more than 45 seconds apart. |
| ENG-26 | Do a host check of an `online` host. Make sure that the controller sends the commands that read the list of containers. |
| ENG-27 | Set the test engine to give not known for one read and success for the next read. Do two host checks. Make sure that the value is known after the second host check. |
| ENG-28, ENG-37 | Set the test engine to answer `version` and to give no answer to `ps`. Do a host check. Make sure that the host state is `online`. Make sure that the window and `mindhead status` show that the containers of the host are not known. |
| ENG-29 | Set the test engine to give no answer to `stats` and to `logs`. Make sure that the window and the CLI show the words "not known" for the usage and the blocked connections. |
| ENG-30 | Do the procedure for ENG-29. Make sure that the window shows no usage of zero and no empty list of blocked connections. |
| ENG-31 | Do the procedure for ENG-29. Make sure that the cause from table 1 comes immediately after the words "not known" in each client. |
| ENG-32 | Set the test engine to give no answer. Cancel one engine command, and let one reach its idle limit and one its wait limit. Make sure that each result is not known, with the correct cause. |
| ENG-33 | Set the test engine to break the connection after a part of the output. Make sure that the result is not known with the cause "No connection to the host". |
| ENG-34 | Remove the engine program from the host after the first host check. Send an engine command. Make sure that the result is not known with the cause "No engine program". |
| ENG-35 | Make a supervisor, a git host, a provider and a package registry give no answer, one at a time. Repeat with an answer that has no end. Make sure that each result is not known. |
| ENG-36 | Set the test engine to answer `create` with the exit code 125 and the text `xyz`. Make sure that the result is not known, and that the controller sends `inspect` before a second `create`. |
