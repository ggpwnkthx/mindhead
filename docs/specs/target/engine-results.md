# Results of engine commands

Group: Target
Identifier: ENG

## 1. Purpose

The controller knows the containers of a host only through the answers of the engine.
An answer that does not come is not an answer that says "no".
This specification tells you what each engine command must return and how the controller must use the result.

## 2. Scope

This specification includes:

- the three results of an engine command
- the lists of containers that the controller reads from an engine
- the use that the controller can make of each result
- the host checks
- the text that a person sees when a value is not known

This specification does not include:

- the route of a command to the engine and the frame protocol. Refer to `as-built/transport.md`.
- the states of a workspace and their transitions. Refer to `target/lifecycle.md`.
- the store and the owner of a workspace. Refer to `target/store.md`.
- the snapshot before a removal. Refer to `target/snapshot.md`.
- the arguments of the commands that make a container. Refer to `as-built/isolation.md` and `as-built/nested-engine.md`.

The names of the workspace states, for example `stopping` and `unreachable`, are in table 1 of `target/lifecycle.md`.

This specification replaces these as-built requirements:

- ENG-1 replaces TRN-21: a command that reaches its time limit gives the result not known, not exit code 124.
- ENG-1 replaces TRN-26: a command gives one of three results, not an error or a permitted failure.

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
| volume | A file system that the engine manages and keeps when a container stops. |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| engine command | One call of the engine program on a host. |
| read | An engine command that changes nothing on the host, for example `inspect`, `ps`, `logs` or `stats`. |
| object | A container, a volume, a network or an image on a host. |
| result | What the controller knows after one engine command. It is a success, a failure or not known. |
| success | The result when the engine did the command and the controller read the full answer. |
| failure | The result when the answer of the engine shows that the engine did not do the command. |
| not known | The result when the controller cannot tell if the engine did the command. |
| absent | The answer of the engine that there is no such object. This answer is a success of a read. |
| cause | The reason for a not-known result. Table 1 of `target/engine-results.md` gives the causes. |
| host check | One examination of a host by the controller. The controller does it again and again. |
| check interval | The time between two host checks of one host. |
| test engine | An engine for tests that gives a set answer to each engine command. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| reconciliation | The comparison of the stored states with the list of containers of a host. |
| stored state | The state of a workspace in the store. Table 1 of `target/lifecycle.md` gives the values. |
| shown state | The state that a client shows. It is the stored state or `unreachable`. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |

Table 1: The causes of a not-known result

| Cause | Condition |
| --- | --- |
| Time limit | The engine command did not end before its time limit. |
| No connection to the host | The controller did not get a connection to the host. |
| No connection to the engine service | The engine program did not get a connection to the engine service. |
| Answer not readable | The exit code was 0, but the controller cannot read the full output. |

## 4. Requirements

### The three results

- **ENG-1** The controller must give each engine command exactly one of these results: success, failure or not known.
- **ENG-2** The controller must give each engine command a time limit.
- **ENG-3** If an engine command does not end before its time limit, the controller must give the result not known.
- **ENG-4** If the controller gets no connection to the host, the controller must give the result not known.
- **ENG-5** If the engine program gets no connection to the engine service, the controller must give the result not known.
- **ENG-6** If the exit code is 0 and the output is not readable, the controller must give the result not known.
- **ENG-7** The controller must keep the text of the engine with each failure.
- **ENG-8** The controller must keep the cause with each not-known result.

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
- **ENG-20** Without force, the controller must delete the record of a workspace only if each object of that workspace is absent.

### The state of a workspace

- **ENG-21** If the container list of a host is not known, the controller must keep each stored state of that host.
- **ENG-22** If the state of the main container is not known, the controller must show the state `unreachable` for that workspace.
- **ENG-23** The controller must not show the state `stopped` for a workspace because a read gave failure or not known.

### Hosts

- **ENG-24** If the engine gives no answer to a host check, the controller must show the host as `offline`.
- **ENG-25** The controller must do a host check of each host at intervals of not more than the check interval.
- **ENG-26** At each host check of an `online` host, the controller must read the list of containers of that host.
- **ENG-27** If a read gave not known, the controller must send that read again at the next host check.
- **ENG-28** If the container list of an `online` host is not known, each client must show that condition for the host.

### What a person sees

- **ENG-29** If a value is not known, each client must show that the value is not known.
- **ENG-30** The controller must not put zero, an empty list or an empty text in the place of a not-known value.
- **ENG-31** Each client must show the cause together with a value that is not known.

## 5. Verification

Each procedure uses a test engine. No procedure needs a real host.

| Requirement | Procedure |
| --- | --- |
| ENG-1 | For each engine command, set the test engine to each condition of table 1. Make sure that the controller gives exactly one result. |
| ENG-2 | Do a start and a removal of a workspace. Make sure that each recorded engine command has a time limit. The test at `tests/unit/interrupted.test.ts:342` does this now. |
| ENG-3 | Set the test engine to give no answer to `inspect`. Make sure that the result is not known with the cause "Time limit". |
| ENG-4 | Set the test engine to give no connection to the host. Make sure that the result is not known with the cause "No connection to the host". |
| ENG-5 | Set the test engine to answer that the engine service does not answer. Make sure that the result is not known. |
| ENG-6 | Set the test engine to give exit code 0 and incomplete output. Make sure that the result is not known. |
| ENG-7 | Set the test engine to answer `create` with an error text. Make sure that the failure has that text. |
| ENG-8 | Do the procedures for ENG-3 to ENG-6 again. Make sure that each result has the cause from table 1. |
| ENG-9 | Set the test engine to answer "no such container" to `inspect`. Make sure that the answer is absent and the result is success. |
| ENG-10 | Set the test engine to give no answer to `volume inspect`. Make sure that the controller does not take the result for the answer absent. The test at `tests/unit/interrupted.test.ts:359` does this now for one command. |
| ENG-11 | Set the test engine to give no answer to `network inspect` and to `image inspect`. Do a start. Make sure that the controller sends no `network create` and no `build`. |
| ENG-12 | Set the test engine to give three containers for `ps` and the data of two for `inspect`. Make sure that the controller gives no list. |
| ENG-13 | Set the test engine to answer `ps` and to give no answer to `inspect`. Make sure that the list result is not known. |
| ENG-14 | Set the test engine to give three containers for `ps` and to answer absent for one of them. Make sure that the list has two containers. |
| ENG-15 | Set the test engine to give no container for `ps`. Make sure that the list is empty and the result is success. Then do the procedure for ENG-13 and make sure that the list is not empty and not given. |
| ENG-16 | Set the test engine to answer `stop` with an error, and to show the container as one that runs. Stop the workspace. Make sure that the stored state stays `stopping`. |
| ENG-17 | Set the test engine to give no answer to `stop`. Make sure that the controller sends an `inspect` for the same container. |
| ENG-18 | Do the procedure for ENG-16. Make sure that the caller of the stop gets an error with the text of the engine. |
| ENG-19 | Set the test engine to give no answer to the first `create`. Make sure that the controller sends `inspect` before a second `create`. |
| ENG-20 | Set the test engine to answer `volume rm` with an error. Do a removal without force. Make sure that the record of the workspace stays. |
| ENG-21 | Give the store two workspaces in the state `running`. Set the test engine to give not known for the list. Do a host check. Make sure that the two stored states did not change. |
| ENG-22 | Do the procedure for ENG-21. Make sure that the shown state of the two workspaces is `unreachable`. |
| ENG-23 | Do the procedure for ENG-21. Make sure that no workspace has the shown state `stopped`. |
| ENG-24 | Set the test engine to give no answer to each engine command. Do a host check. Make sure that the host state is `offline`. |
| ENG-25 | Use a test clock. Make sure that two host checks of one host are not more than the check interval apart. |
| ENG-26 | Do a host check of an `online` host. Make sure that the controller sends the commands that read the list of containers. |
| ENG-27 | Set the test engine to give not known for one read and success for the next read. Do two host checks. Make sure that the value is known after the second host check. |
| ENG-28 | Set the test engine to answer `version` and to give no answer to `ps`. Do a host check. Make sure that the window and `mindhead status` show that the containers of the host are not known. |
| ENG-29 | Set the test engine to give no answer to `stats` and to `logs`. Make sure that the window shows "not known" for the usage and for the blocked connections. |
| ENG-30 | Do the procedure for ENG-29. Make sure that the window shows no usage of zero and no empty list of blocked connections. |
| ENG-31 | Do the procedure for ENG-29. Make sure that the window shows the cause from table 1. |

## 6. Present behavior

The present code has two results only: a command returns, or a command throws an error.
Many commands use the option `allowFailure`. This option makes a failure look the same as an empty answer.
The paragraphs below give each location and tell you why the behavior is not sufficient.

**A list that failed is an empty list.**
The list of containers uses two commands (`src/engine/engine.ts:87-98`).
The second command, `inspect`, has `allowFailure`, and empty output becomes `[]` (`src/engine/engine.ts:91-92`).
Reconciliation reads that list and finds no main container for each workspace (`src/core/workspaces.ts:716-717`).
Then reconciliation shows each workspace as `stopped` (`src/core/workspaces.ts:751-752`).
The containers and their agents continue to run, but the person sees a stopped workspace.

**A stop that failed is a stop.**
The `stop` command has `allowFailure` and returns nothing (`src/engine/engine.ts:68-70`).
The stop of a workspace sets the state `stopped` after that call in all conditions (`src/core/workspaces.ts:1380-1397`).
A container that did not stop continues to run behind a workspace that shows `stopped`.

**Other reads take a failure for "absent" or for "nothing".**

- `networkSubnet` returns "no network" for each exit code that is not 0 (`src/engine/engine.ts:169-171`). The start then makes the network again (`src/core/workspaces.ts:429`).
- `hasImage` returns "no image" for each exit code that is not 0 (`src/engine/engine.ts:183-185`).
- `ensureVolume` takes each failed `volume inspect` for "no volume" (`src/engine/engine.ts:123`).
- `usage` and `logs` return empty data when the command fails (`src/engine/engine.ts:100-112`). The window then shows no usage and no blocked connections (`src/core/workspaces.ts:905-946`).

**Some commands are correct now, and that behavior must stay.**

- `inspect` of one container returns "absent" only if the engine says so, and throws an error for other failures (`src/engine/engine.ts:77-84`).
- `remove`, `removeVolume` and `removeNetwork` accept "absent" and throw an error for other failures (`src/engine/engine.ts:72-75`, `130-133`, `176-179`).
- The question "does this workspace have code" does not take a time limit for "no code" (`src/core/workspaces.ts:1528-1532`, `tests/unit/interrupted.test.ts:359`).
- Each engine command of a start and a removal has a time limit (`tests/unit/interrupted.test.ts:342`).

**The controller does not read a host again that answers `version`.**
The first connection to a host does reconciliation one time (`src/core/hosts.ts:117`).
The host check occurs each 45 seconds. It sends `version` only, and it ends if the exit code is 0 (`src/core/hosts.ts:10`, `131-139`).
Thus the controller does not read the containers of an `online` host again.
A container that ends or that a different program removes stays in the old state in the window.

**A forced removal deletes the record in all conditions.**
With `force`, the removal ignores each error of the engine and deletes the record (`src/core/workspaces.ts:1491-1509`).
Objects can stay on the host, and the next reconciliation can find the workspace again through its labels.

## 7. Open items

1. **The result of an exit code that is not 0, with a text that the controller does not know.**
   Option A: failure. Option B: not known.
   With option A, an unknown text of the engine service can look like a clear "no".
   With option B, each new error text of `create` gives a not-known result, and the controller must read the object.
   Recommendation: option B. ENG-16 to ENG-19 make the two options safe, but option B needs no list of texts that is complete.
2. **The value of the check interval.**
   The present value is 45 seconds (`src/core/hosts.ts:10`). ENG-26 adds one list of containers to each host check.
   Option A: 45 seconds for the host check and the list. Option B: a longer interval for the list than for `version`.
   Recommendation: option A. One `ps` and one `inspect` for each host in 45 seconds is a small load.
3. **A forced removal when a remove command gives failure or not known.**
   Option A: the controller deletes the record and keeps a list of the objects that stay, and removes them at a later host check.
   Option B: the controller keeps the record in the state `error` until each object is absent.
   Option C: the controller deletes the record and does nothing more. This is the present behavior.
   Recommendation: option A. The person wants the workspace to go, and the objects must not come back through adoption.
4. **How the window shows a host that answers `version` but does not give the list of containers.**
   Option A: the host state stays `online` with a text of warning. Option B: a new host state.
   Recommendation: option A. ENG-24 and ENG-28 permit the two options. Refer to `target/client-state.md`.
5. **The names of the three results in the clients.**
   The text "not known" in ENG-29 is not a decision about the words that the window shows.
