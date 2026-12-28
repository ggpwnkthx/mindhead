# The states of a workspace

Group: Target
Identifier: LFC

## 1. Purpose

A workspace has containers that start, stop, fail and go away, on a host that can go away too.
The controller must know the condition of each workspace at each moment, and a person must see it.
This specification gives one state machine for a workspace: the states, the transitions and the stored data.

## 2. Scope

This specification includes:

- the states of a workspace and the transitions between them
- the data that the controller stores about the state, and the moment when it stores them
- the start, the restart, the stop and the removal of a workspace
- a start that the end of the controller interrupts
- a host that goes away and comes back
- the adoption of a workspace that the controller finds through labels
- the explanation of a failed start

This specification does not include:

- the results of engine commands. Refer to `target/engine-results.md`.
- the store and the owner of a workspace. Refer to `target/store.md`.
- the snapshot of the work before a removal. Refer to `target/snapshot.md`.
- the containers, their limits and the audit. Refer to `as-built/isolation.md` and `as-built/nested-engine.md`.
- the delivery of text to an agent. Refer to `as-built/delivery.md`.
- the state of the agent in its harness, for example `working` or `idle`. No specification includes it.
- how the window gets and keeps the state. Refer to `target/client-state.md`.
- the decision to put a workspace into a newer image. Refer to `docs/UPDATES.md`.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| window | The Mindhead user interface in a browser tab. |
| client | A window or a `mindhead` command that sends requests to the controller and shows the answers. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| engine | Podman or Docker on a host. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| link | The data connection between the controller and one supervisor. |
| store | The database in which the controller keeps its records. |
| volume | A file system that the engine manages and keeps when a container stops. |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| conversation | The history that a harness keeps and can continue after a new start. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| engine command | One call of the engine program on a host. |
| not known | The result when the controller cannot tell if the engine did the command. |
| absent | The answer of the engine that there is no such object. This answer is a success of a read. |
| host check | One examination of a host by the controller. The controller does it again and again. |
| test engine | An engine for tests that gives a set answer to each engine command. |
| supervisor instance | One run of the supervisor. A main container that starts again has a new supervisor instance. |
| start | The sequence of steps that makes the containers and starts the agent. |
| restart | A start of a workspace that is in the state `running`. It replaces the containers. |
| stop | The sequence that stops the containers. The volumes stay. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| reconciliation | The comparison of the stored states with the list of containers of a host. |
| stored state | The state of a workspace in the store. Table 1 of `target/lifecycle.md` gives the values. |
| shown state | The state that a client shows. It is the stored state or `unreachable`. |
| agent-start mark | A stored value that tells if the controller sent the command that starts the agent. |
| archived mark | A stored value that puts a workspace out of use. An archived workspace cannot start. |
| lost answer | The condition when the agent-start mark is `asked` and the supervisor shows no agent terminal. |
| explanation | The text that tells a person why a start failed. |
| owner | The one controller that has permission to control a workspace. |
| takeover | The operation that makes a controller the owner of a workspace that it did not own. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |

## 4. Requirements

### States and transitions

Table 1: The states of a workspace

| State | Stored | Definition |
| --- | --- | --- |
| `creating` | Yes | A start is in progress. |
| `running` | Yes | The main container runs, the supervisor answers, and the start is complete. |
| `stopping` | Yes | A stop is in progress. |
| `stopped` | Yes | An engine answer showed that no container of the workspace runs. |
| `error` | Yes | A start or a removal failed. After a failed removal, a container can still run. |
| `removing` | Yes | A removal is in progress. |
| `unreachable` | No | The controller cannot tell if the workspace operates. The stored state does not change. |

Table 2: The values of the agent-start mark

| Value | Definition |
| --- | --- |
| `none` | The controller did not send the command that starts the agent. |
| `asked` | The controller is about to send the command, or sent it, and the store has no answer. |
| `started` | The supervisor answered that the agent started. |

Table 3: The permitted transitions of the stored state

| Number | From | To | Cause |
| --- | --- | --- | --- |
| T1 | No record | `creating` | A person or an agent makes a workspace. |
| T2 | No record | `running` | Adoption, and the main container runs. The owner does not change. |
| T3 | No record | `stopped` | Adoption, and the main container does not run. The owner does not change. |
| T4 | `creating` | `running` | The last step of the start is complete. |
| T5 | `creating` | `stopping` | A step of the start failed, or a stop command came. |
| T6 | `running` | `creating` | A restart command came, or the supervisor showed a new supervisor instance. |
| T7 | `running` | `stopping` | A stop command came, or a person archived the workspace. |
| T8 | `running` | `stopped` | An engine answer showed that the main container does not run or is absent. |
| T9 | `stopping` | `stopped` | An engine answer showed that no container runs, after a stop command. |
| T10 | `stopping` | `error` | An engine answer showed that no container runs, after a failed start. |
| T11 | `stopped` | `creating` | A start command came. |
| T12 | `error` | `creating` | A start command came. |
| T13 | `error` | `stopping` | Reconciliation found a container of the workspace that runs. |
| T14 | All states but `removing` | `removing` | A removal command came, and SNP-18 to SNP-24 permit the removal. |
| T15 | `removing` | `error` | An engine command of the removal gave a failure, or the controller cannot get the snapshot that SNP-23 needs. |
| T16 | `removing` | No record | Each object of the workspace is absent. |

T2 and T3 make only a record. They do not give control of the workspace.
STO-33 applies to all other transitions and to reconciliation: only the owner starts, changes, stops or removes a workspace.
If a removal command comes and T14 does not occur, the stored state does not change.

- **LFC-1** The controller must keep exactly one stored state for each workspace, with a value from table 1.
- **LFC-2** The controller must change the stored state only through a transition of table 3.
- **LFC-3** The controller must store the new state before it sends the first engine command of a transition.
- **LFC-4** The controller must store `running`, `stopped` and `error` only after the answer that table 3 gives for the cause.
- **LFC-5** The controller must not do two sequences that change the containers of one workspace at the same time.
- **LFC-6** If a start command comes for an archived workspace or a workspace in `removing`, the controller must give an error.

### The shown state

- **LFC-7** If the state of the main container is not known, each client must show the state `unreachable`.
- **LFC-8** If the main container runs and the link is down, each client must show the state `unreachable`.
- **LFC-9** With the state `unreachable`, each client must show the stored state, the cause and the time of the last answer.

### Start

- **LFC-10** Before a start removes a container, the controller must read from the engine if the main container runs.
- **LFC-11** If that read gives not known, the controller must end the start and must not change an object.
- **LFC-12** For a start command, the controller must not remove or replace a container whose agent process runs.
- **LFC-13** The controller must remove a container whose agent process runs only for a stop, a restart or a removal.
- **LFC-14** Before the controller sends the command that starts the agent, it must store the mark `asked` and the supervisor instance.
- **LFC-15** When the supervisor answers that the agent started, the controller must store the agent-start mark `started`.
- **LFC-16** If the agent-start mark is `started`, the controller must tell the harness to continue the conversation.

### An interrupted start

- **LFC-17** If a new controller finds the stored state `creating`, the controller must continue that start without a command.
- **LFC-18** If the controller process ends during a start, the controller must not record a failed start.
- **LFC-19** With the mark `asked` and an agent terminal, the controller must store `started` and must not start a second agent.
- **LFC-20** With a lost answer on the stored supervisor instance, the controller must start the agent with the task prompt.
- **LFC-21** With a lost answer on a new supervisor instance, the controller must first tell the harness to continue the conversation.
- **LFC-22** If the harness then ends because it has no conversation, the controller must start the agent with the task prompt.
- **LFC-23** If the record shows that the task prompt went into the terminal, the controller must not give it again.
- **LFC-24** If a step of a start is complete in the volumes, the controller must not do that step again.

### Stop and restart

- **LFC-25** When a stop command comes during a start, the controller must end that start and record no failed start.
- **LFC-26** If the engine does not show that each container stopped, the controller must keep the stored state `stopping`.
- **LFC-27** When the host answers again, the controller must continue a stop or a removal that is in `stopping` or `removing`.

### Removal

- **LFC-28** If T14 occurs during a start, the controller must end that start and show `removing` in less than 1 second.

### Hosts and reconciliation

- **LFC-29** When the link of a workspace ends, the controller must read the state of the main container from the engine.
- **LFC-30** For a `running` workspace with the same supervisor instance, the controller must not start, stop or remove a container.
- **LFC-31** If the main container does not run, the controller must change `running` to `stopped` and store how the container ended.
- **LFC-32** If reconciliation finds a container that runs for a workspace in `error`, the controller must stop that container.
- **LFC-33** If reconciliation finds a container that runs for an archived workspace, the controller must stop that workspace.

### Adoption

- **LFC-34** The controller must adopt a workspace only if the identifier in the label data agrees with the workspace label.
- **LFC-35** For an adoption, the controller must not do a start, a stop or a removal of that workspace.
- **LFC-36** The controller must not take from label data a project value that permits more than the default value.

### The explanation of a failed start

Table 4: The parts of an explanation, in their sequence

| Part | Contents | Condition |
| --- | --- | --- |
| 1 | What failed, in one line. | In each explanation. |
| 2 | The step of the start, and the time that the controller waited. | In each explanation. |
| 3 | The error text. | Only if part 1 does not contain it. |
| 4 | The state of the container that the engine gives, or the statement that the state is not known. | In each explanation. |
| 5 | More facts about the failure, for example the last error of the link. | Only if the controller has them. |
| 6 | The host at that moment: the number of starts in progress, the load, the free memory, the free space for volumes. | Each value only if it is known. |
| 7 | The last output of the container, or the statement that it is empty or not readable. The limits are 40 lines, 300 characters for each line and 6000 characters in total. | Not if the container is absent. |

- **LFC-37** If a step of a start fails, the controller must make an explanation with the parts of table 4.
- **LFC-38** The controller must complete the explanation in less than 8 seconds after the step failed.
- **LFC-39** If the controller cannot make the explanation, the controller must give the error text of the failed step.
- **LFC-40** The controller must store the explanation together with the state `error`.

## 5. Verification

Each procedure uses a test engine and a test supervisor. The column "Present test" gives a test that shows the same behavior in the present code.

| Requirement | Procedure | Present test |
| --- | --- | --- |
| LFC-1 | Do each sequence of this section. After each step, read the store. Make sure that the workspace has one state from table 1. | No test |
| LFC-2 | Record each change of the stored state in all procedures. Make sure that each change is a row of table 3. | No test |
| LFC-3 | End the controller at the first engine command of a start, a stop and a removal. Make sure that the store has `creating`, `stopping` and `removing`. | `tests/unit/interrupted.test.ts:157` for the start |
| LFC-4 | Set the test engine to give not known for `stop`. Stop the workspace. Make sure that the stored state is not `stopped`. | No test |
| LFC-5 | Send a start and a removal at the same moment. Make sure that the engine commands of the two sequences do not mix. | `tests/unit/cancel-start.test.ts:138` |
| LFC-6 | Send a start to an archived workspace and to a workspace in `removing`. Make sure that the two commands give an error and no engine command. | `tests/unit/interrupted.test.ts:173`, `tests/unit/cancel-start.test.ts:138` |
| LFC-7 | Set the test engine to give not known for the list of containers. Make sure that the window and `mindhead ls` show `unreachable`. | No test |
| LFC-8 | Close the link of the test supervisor. Set the test engine to show the main container as one that runs. Make sure that the shown state is `unreachable`. | No test |
| LFC-9 | Do the procedure for LFC-7. Make sure that the client shows the stored state, the cause and the time. | No test |
| LFC-10 | Send a start to a workspace in `stopped`. Make sure that an `inspect` of the main container comes before the first `rm`. | No test |
| LFC-11 | Set the test engine to give no answer to that `inspect`. Make sure that the start ends with an error and that the controller sends no `rm` and no `create`. | No test |
| LFC-12 | Give the store the state `stopped` for a workspace whose test supervisor has an agent that runs. Send a start. Make sure that the controller sends no `rm`, and that the state becomes `running`. | No test |
| LFC-13 | Do adoption, reconciliation and a start for a workspace with an agent that runs. Make sure that the controller sends no `rm` and no `stop` for its containers. | No test |
| LFC-14 | End the controller at the command that starts the agent. Make sure that the store has the mark `asked` and the supervisor instance. | `tests/unit/interrupted.test.ts:215`, `224` |
| LFC-15 | Do a full start. Make sure that the store has the mark `started` and the state `running`. | `tests/e2e/lifecycle.test.ts` |
| LFC-16 | Stop and start a workspace with the mark `started`. Make sure that the command that starts the agent tells the harness to continue. | `tests/unit/interrupted.test.ts:303` |
| LFC-17 | Give the store a workspace in `creating`. Start a controller. Make sure that the start continues and the agent gets the task prompt. | `tests/unit/interrupted.test.ts:134`, `150` |
| LFC-18 | End the controller during a start. Make sure that the number of failed starts is 0 and the stored state is `creating`. | `tests/unit/interrupted.test.ts:157` |
| LFC-19 | Give the store the mark `asked` and the test supervisor an agent terminal. Start a controller. Make sure that the mark is `started` and that no second terminal opens. | `tests/unit/interrupted.test.ts:215` |
| LFC-20 | Give the store the mark `asked` and the test supervisor the stored instance and no agent terminal. Make sure that the agent starts with the task prompt. | `tests/unit/interrupted.test.ts:224` |
| LFC-21 | Give the store the mark `asked` and the test supervisor a new instance and no agent terminal. Make sure that the first command that starts the agent tells the harness to continue. | `tests/unit/interrupted.test.ts:224` |
| LFC-22 | Do the procedure for LFC-21 with a harness that ends with an exit code that is not 0. Make sure that the next command that starts the agent contains the task prompt. | `tests/unit/interrupted.test.ts:315` |
| LFC-23 | Do the procedure for LFC-22 with a record that says that the task prompt went into the terminal. Make sure that the agent gets the text about the lost conversation and not the task prompt. | `tests/unit/interrupted.test.ts:315` |
| LFC-24 | Continue a start with a checkout that is complete, and one with a checkout that is not complete. Make sure that only the second start does the checkout again. | `tests/unit/interrupted.test.ts:251` |
| LFC-25 | Send a stop during each step of a start. Make sure that the start ends, the state becomes `stopped` and the number of failed starts is 0. | `tests/unit/cancel-start.test.ts:294` |
| LFC-26 | Set the test engine to answer `stop` with an error and to show the container as one that runs. Make sure that the stored state stays `stopping`. | No test |
| LFC-27 | Do the procedure for LFC-26. Then set the test engine to accept `stop` and do a host check. Make sure that the state becomes `stopped`. | No test |
| LFC-28 | Send a removal with a loss confirmation during each step of a start. Make sure that the shown state is `removing` in less than 1 second. | `tests/unit/cancel-start.test.ts:109`, `307` |
| LFC-29 | Close the link of the test supervisor. Make sure that the controller sends an `inspect` of the main container. | No test |
| LFC-30 | Do reconciliation two times for a workspace in `running`. Make sure that the controller sends only reads. | No test |
| LFC-31 | Set the test engine to show that the main container ended with code 137 on a host that answers. Do a host check. Make sure that the state is `stopped` and that the store has the exit code. | No test |
| LFC-32 | Give the store the state `error` and the test engine a main container that runs. Do reconciliation. Make sure that the controller sends `stop`. | No test |
| LFC-33 | Archive a workspace when its host does not answer. Let the host answer. Make sure that the controller stops the workspace. | `tests/unit/organize.test.ts` |
| LFC-34 | Give the test engine a container whose label data has a different identifier. Do reconciliation. Make sure that the store has no new record. | No test |
| LFC-35 | Give the test engine a main container with labels, an agent that runs and no record in the store. Do reconciliation. Make sure that the controller sends only reads, and that the state is `running`. | No test |
| LFC-36 | Give the label data a project with the value `publish` at "allow" and a list of ports. Do adoption. Make sure that the stored project has `publish` at "ask" and no ports. | No test |
| LFC-37 | Set the test engine to make the main container exit at the start, with 100 lines of output. Make sure that the explanation has the parts of table 4 in sequence and obeys the limits of part 7. | `tests/unit/failed-start.test.ts:81`, `140`, `152`, `231` |
| LFC-38 | Set the test engine to give no answer to the reads of the explanation. Make sure that the explanation comes in less than 8 seconds and says that the state is not known. | `tests/unit/failed-start.test.ts:123` |
| LFC-39 | Set the reads of the explanation to give an error. Make sure that the person gets the error text of the failed step. | `tests/unit/failed-start.test.ts:123` |
| LFC-40 | Make a start fail. Start a new controller. Make sure that the state is `error` and that the explanation is the same. | No test |

## 6. Present behavior

**The state is in many places.**
One file of 1588 lines has all sequences (`src/core/workspaces.ts`). It has no single state machine.
The store has no state field. It has these fields, and each sequence reads a different set of them:

- `launchedAt`: the first start gave the task prompt to the agent (`src/shared/types.ts:650`)
- `agentStart`: the last time that the controller was about to start the agent (`src/shared/types.ts:663`)
- `bringingUp`: the first start is in progress, or the controller gave it up (`src/shared/types.ts:654`)
- `bootedAt`: the supervisor instance of the last agent start (`src/shared/types.ts:652`)
- `restarting`: a restart is between its stop and its start (`src/shared/types.ts:627`)
- `archivedAt` and `archivedRunning` (`src/shared/types.ts:646-648`)

The memory of the controller has the visible state and more fields (`src/core/workspaces.ts:74-96`):
`state`, `rising`, `going`, `saving`, `found`, `unsure`, `starts` and `job`.
The functions `comingUp`, `lingers`, `starting`, `begun` and `hadAgent` each calculate a condition from some of these fields
(`src/core/workspaces.ts:325-345`, `1087-1092`, `1555-1557`).
No one location gives the permitted combinations.

**The store does not have the states `error` and `stopped`.**
A new controller shows each workspace as `unreachable` (`src/core/workspaces.ts:148`).
Reconciliation then shows each workspace without a main container that runs as `stopped` (`src/core/workspaces.ts:751-752`).
Thus the explanation of a failed start goes away when the controller starts again.

**An interrupted start: this behavior is correct and must stay.**
The controller stores `agentStart` and `bootedAt` before it opens the agent terminal (`src/core/workspaces.ts:1028`, `1041`).
It stores `launchedAt` after the agent start (`src/core/workspaces.ts:484`).
A start reads these fields to tell a first start from a start that ended at the command that starts the agent (`src/core/workspaces.ts:394-403`).

When the link comes up, the controller compares the supervisor instance with `bootedAt` (`src/core/workspaces.ts:620-626`).
An agent terminal shows that the agent started. The same supervisor instance without an agent terminal shows that it did not.
A new supervisor instance leaves the question open, and the controller tries the conversation first (`src/core/workspaces.ts:482-483`, `1113-1127`).
The tests in `tests/unit/interrupted.test.ts` show this behavior. LFC-14 to LFC-24 keep it.

**A start removes the containers but does not examine them.**
Each start removes the three containers with `rm -f` (`src/core/workspaces.ts:433-437`).
The start does not read if an agent runs in them.
If a workspace shows `stopped` because a list failed, the button "Start" removes the containers of an agent that operates.
Refer to `target/engine-results.md`, section 6, for the cause of the incorrect `stopped`.

**Adoption can replace the containers of an agent that operates.**
Adoption takes the record from the label `mindhead.config` (`src/core/workspaces.ts:766-788`).
The start wrote that label with the `bootedAt` of an earlier supervisor instance (`src/core/workspaces.ts:536-546`).
When the link comes up, the stored `bootedAt` is different from the instance that answers (`src/core/workspaces.ts:626`).
The controller takes that for a restart of the container and does a start (`src/core/workspaces.ts:639`).
That start removes the containers. Refer to the paragraph above.

**A container that ends on a host that answers stays `unreachable`.**
When the link goes down, the state becomes `unreachable` and the controller does a host check (`src/core/workspaces.ts:641-644`).
The host check ends when `version` answers (`src/core/hosts.ts:131-139`). No reconciliation follows.
The controller opens the link again with a maximum pause of 30 seconds and no limit (`src/core/link.ts:316-317`).
If the container does not come back, the workspace stays `unreachable` and no text tells the person why.

**A stop does not examine the answer.**
The stop sets `stopped` after engine commands whose failures it ignores (`src/core/workspaces.ts:1380-1397`).
A failed start does the same before it sets `error` (`src/core/workspaces.ts:494`).

**If the controller ends during a restart, the restart continues only in one condition.**
The field `restarting` makes reconciliation start the workspace again (`src/core/workspaces.ts:722`, `753`, `1433-1436`).
Reconciliation runs only when a host comes up, and it removes the field if the state is `unreachable`.

**If the controller ends during a removal, a partial workspace stays.**
No stored field says that a removal is in progress (`src/core/workspaces.ts:1447-1526`).
The next controller shows the workspace as `stopped`, with some objects removed.

**The explanation of a failed start: this behavior is correct and must stay.**
The function `explain` makes the text of table 4 (`src/core/starts.ts:84-118`).
It has a time limit of 8 seconds, and a failure in it does not hide the first error (`src/core/workspaces.ts:135`, `348-366`).
The limits of the output are at `src/core/starts.ts:10-12`. The number of failed starts for a host is at `src/core/starts.ts:148-150`.
The explanation is only in the memory of the controller (`src/core/workspaces.ts:500`). LFC-40 changes that.

## 7. Open items

1. **A main container that ends by itself on a host that answers.**
   LFC-31 sets `stopped` and stores how the container ended.
   Option A: the workspace stays `stopped` until a person starts it.
   Option B: the controller starts it again by itself, a maximum of N times.
   Recommendation: option A. The engine starts a container again by itself, and T6 then continues the agent. A container that stays down has a cause that a person must see.
2. **A container that runs for a workspace in the stored state `stopped`.**
   The controller did not start it. A different controller or a person at the engine did.
   Option A: the controller connects and the state becomes `running`. This needs a transition from `stopped` to `running` in table 3.
   Option B: the controller stops the container.
   Recommendation: option A, because an agent can be at work in it. Refer to `target/store.md` for the owner.
3. **An adopted workspace whose supervisor shows no agent terminal.**
   Option A: the controller starts no agent. A person or the orchestrator gives the command.
   Option B: the controller starts the agent. LFC-21 gives the procedure.
   Option B is possible only if the controller is the owner.
   Recommendation: option A. The controller does not know the workspace, and a different controller can be in the middle of its start.
4. **A removal that the end of the controller interrupts.**
   LFC-27 continues it when the host answers.
   Option A: the next controller continues the removal without a command.
   Option B: the next controller shows `error` and waits for a person.
   Recommendation: option A. T14 occurs only after the snapshot or a loss confirmation.
5. **A step of a start that gives not known.**
   Table 3 takes it for a failed step: T5, then T10 when the host answers again.
   Option B: the controller waits for the host and continues the start.
   Recommendation: no change to the table. A person gets an explanation and can start again.
6. **The archived mark.**
   In this specification, it is a mark and not a state. A person can archive a workspace on a host that does not answer.
   Option B: a seventh stored state `archived`.
   Recommendation: the mark. `target/client-state.md` must agree with this decision.
7. **The name `stopping`.**
   The present code has six state names and shows "Stopping" in a detail of the state.
   The new stored state needs a name in the window. Refer to `target/client-state.md`.
8. **The time limits of LFC-28 and LFC-38.**
   The 8 seconds are the present value (`src/core/workspaces.ts:135`). The 1 second is new.
   The present code shows `removing` in the same call, without a time limit that a test measures.
