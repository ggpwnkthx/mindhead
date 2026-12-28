# Lifecycle

Domain: Workspaces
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
- a host that goes away and comes back, and a host that is lost
- the adoption of a workspace that the controller finds through labels
- the explanation of a failed start.

This specification does not include:

- the results of engine commands and the host check. Refer to Engine results.
- the store, the owner of a workspace and the takeover. Refer to Store.
- the snapshot of the work before a removal. Refer to Snapshot.
- the containers, their limits and the audit. Refer to Containers and to Nested engine.
- the rules of the gate for network access. Refer to Network access.
- the delivery of text to an agent. Refer to Delivery.
- the frames on the link. Refer to Transport.
- the tasks of an orchestrator and the start limit. Refer to Supervision.
- how the window gets and keeps the state. Refer to Client state.
- the state of the agent in its harness, for example `working` or `idle`. Refer to Agent status.
- the words that the window shows for a state. Refer to Client state.
- the signs, for example a color, that the window shows for a state. ACC-23 of Accessibility gives the rule, but no specification gives the signs.
- the decision to put a workspace into a newer image. Refer to Images and to HRN-32 to HRN-34 of Harnesses.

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
| nested engine | The rootless Podman service of one workspace. |
| image | The initial files for a container. |
| label | A name and a value that the engine keeps on a container. |
| label data | The description of a workspace and of its project in the label `mindhead.config` of the main container. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| gate | The container of a workspace that runs the proxy and controls network access. |
| proxy | The service in the gate that examines requests and connects to destinations. |
| engine container | The container of a workspace that runs the nested engine. |
| link | The data connection between the controller and one supervisor. |
| store | The database in which the controller keeps its records. |
| mirror | The git repository of a project that the controller keeps on its machine. |
| volume | A file system that the engine manages and keeps when a container stops. |
| code volume | The volume of a workspace that contains its repository. The main container has it at `/workspace`. |
| home volume | The volume of a workspace that contains the home directory of the agent. The main container has it at `/home/agent`. |
| repository volume | The volume on a host that contains the commits of one project. All workspaces of the project on that host read it. |
| object | A container, a volume, a network or an image on a host. |
| adoption | The operation that makes a record in the store for a workspace that the controller finds on a host. |
| adopted workspace | A workspace whose record comes from an adoption, before a takeover. |
| controlled workspace | A workspace whose owner is this controller. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| agent terminal | The terminal in which the supervisor runs the agent. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| conversation | The history that a harness keeps and can continue after a new start. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| engine command | One call of the engine program on a host. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |
| absent | The answer of the engine that there is no such object. This answer is a success of a read. |
| host check | One examination of a host by the controller. The controller does it again and again. |
| test engine | An engine for tests that gives a set answer to each engine command. |
| test supervisor | A program for tests that gives set answers in the place of the supervisor. |
| supervisor instance | One run of the supervisor. A main container that starts again has a new supervisor instance. |
| start | The sequence of steps that makes the containers and starts the agent. |
| restart | A start of a workspace that is in the state `running`. It replaces the containers. |
| stop | The sequence that stops the containers. The volumes stay. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| reconciliation | The comparison of the stored states with the list of containers of a host. |
| stored state | The state of a workspace in the store. Table 1 of Lifecycle gives the values. |
| shown state | The state that a client shows. It is the stored state or `unreachable`. |
| agent-start mark | A stored value that tells if the controller sent the command that starts the agent. |
| archived mark | A stored value that puts a workspace out of use. An archived workspace cannot start. |
| lost answer | The condition when the agent-start mark is `asked` and the supervisor shows no agent terminal. |
| explanation | The text that tells a person why a start failed. |
| attempt | One start of an agent for a task, also if the start fails. |
| owner | The one controller that has permission to control a workspace. |
| takeover | The operation that makes a controller the owner of a workspace that it did not own. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| terminal | The text interface that gives input to a program and shows its output. |
| record | One item in the store, with a kind and an identifier. |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. |
| saved work | A snapshot that is in the mirror. |
| snapshot run | A run of the main container only for a snapshot. The controller starts no agent in it. |
| network fault | The condition of a `running` workspace that has no route through its gate. |
| repository | The git repository of the workspace, in `/workspace`. |
| start limit | The maximum number of attempts in a project until the person renews the limit. |
| agent run | One process of a harness that works as the agent, from its start to its end. |
| setup command | The command of a project that prepares a new workspace before the agent starts. |

## 4. Concepts

### 4.1 The parts of a workspace

One agent works in one workspace. The parts of the workspace are on one host, but its record is in the store of the controller.

| Part | Quantity | Contents and function |
| --- | --- | --- |
| Main container | 1 | It runs the supervisor, the agent and the other terminals. |
| Gate | 0 or 1 | It is the only way from the workspace to the internet. A workspace with open network access has no gate. |
| Engine container | 0 or 1 | It runs the nested engine, if the workspace has one. It uses the network of the main container. |
| Code volume | 1 | It contains the repository with the work of the agent. |
| Home volume | 1 | It contains the home directory of the agent. The harness keeps its conversation there. |
| Volume of the nested engine | 0 or 1 | It contains the images and the containers of the nested engine. |
| Network | 1 | It connects the main container and the gate. |
| Record | 1 | It is in the store. It contains the name, the project, the host, the branch, the task prompt and the stored state. |

The repository volume is not a part of one workspace, and a removal does not delete it.

A container keeps no work. All data that stay after a stop are in the volumes.
Thus the controller can delete the containers and make new ones, and the agent continues with the same files.
This is safe only if no agent runs in the containers, because the deletion ends all their processes.

### 4.2 The supervisor and the link

The supervisor is the first Mindhead program in the main container. It starts together with the container.
It does not start an agent by itself. It waits for the command of the controller.

The controller has no network connection to the workspace.
It uses an engine command that starts a small program in the main container.
The input and the output of this program are the link.
The program sends the data to the supervisor through a local socket.

When the link starts, the supervisor sends its first answer. This answer contains:

- the time when the supervisor started, which identifies the supervisor instance
- the list of the terminals, with the agent terminal if there is one
- the condition of the repository: complete or not complete
- the state of the agent.

If the link ends, the agent continues its work, because the agent is a process of the supervisor and not of the link.
Thus the loss of the link does not tell the controller that the workspace stopped. The controller opens the link again.

### 4.3 The supervisor instance

The engine starts the main container again by itself when its main program ends or when the host starts.
The volumes are the same after that, but all the processes are new. The supervisor runs, and there is no agent.

The controller can see this only if it knows which supervisor instance started the agent.
It keeps the supervisor instance in the store and compares it with the first answer on each new link.
The same supervisor instance shows that all terminals of that time are still in its list.
A new supervisor instance shows that the agent process ended.
The controller then does a start, and the harness continues the conversation. Refer to T6 in table 3.

### 4.4 The states

The stored state tells what the controller did or does with the workspace.
The controller changes it before it acts and after it gets an answer.
Thus a new controller process can read from the store what the last one did when it ended.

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

The state `unreachable` is about the knowledge of the controller and not about the workspace.
If a remote host loses its network connection, its agents continue to work.
The text "stopped" is then false, and thus the clients have a different state for this condition.

### 4.5 A start, step by step

A person or an agent can start a workspace for the first time, after a stop or after a failure.
The sequence is the same each time. Data that are already in the volumes make some steps short or unnecessary.

1. **Get the images.** The controller makes sure that the host has the images for the containers.
2. **Send the repository.** The controller copies the commits that the host does not have from the mirror to the repository volume.
3. **Create the containers.** The controller makes the network, if there is none.
   It removes the old containers and makes the gate, the volumes that are absent, and the main container.
   Then it starts the main container and waits for the first answer of the supervisor.
4. **Check the isolation.** The controller does the audit of the containers.
5. **Check out the code.** The supervisor makes the repository in `/workspace`, on the branch of the workspace.
   It uses the commits in the repository volume.
   A mark in the code volume shows that this step started but is not complete.
   The supervisor deletes a checkout with this mark and does it again. A complete checkout stays the same.
6. **Start the nested engine.** This step is only for a workspace with a nested engine.
   The controller makes and starts the engine container, waits for the nested engine and does the audit again.
7. **Run the setup command.** This step is only for the first start, and only if the project has a setup command.
   The command prepares the project, for example with the installation of libraries.
   The next step starts when the command ends, or after 15 minutes.
8. **Start the agent.** The supervisor opens the agent terminal and starts the harness in it.
   At the first start, the harness gets the task prompt. At a later start, the harness continues the conversation.

A restart is a stop of the containers and the same sequence.
A stop asks each container to end and keeps the volumes, the network and the record.
A removal deletes all the parts in the table of section 4.1.

### 4.6 The task prompt and the conversation

The correct number of times to give the task prompt is one.
An agent without a task prompt does nothing. An agent that gets the task prompt again can do the work again.

A harness keeps its conversation in the home volume and has an option to continue it.
Thus a later start does not give the task prompt again.
If the harness gets this option but has no conversation, it ends in the first seconds with an exit code that is not 0.
This end is the sign that the agent did not get its task.

There are two methods to give the task prompt:

- For most harnesses, the task prompt is a part of the command that starts the harness.
- For the other harnesses, the supervisor types the task prompt into the agent terminal when the harness is ready for input.
  The supervisor tells the controller when it did this, and the controller puts it in the record.

A task prompt that went into the terminal got to the agent, also if the conversation is absent later.
The agent then gets a different text. This text tells the agent that its conversation is lost.
It also tells the agent to read the history of its branch. If the rest of the work is not clear, the agent can ask a question.

### 4.7 The agent-start mark and an interrupted start

The controller process can end at each moment of a start, for example because the person closes the machine.
The next controller process finds the state `creating` and continues the start.
It can do most steps again without damage. The start of the agent is the exception.

The controller sends the command that starts the agent, and the supervisor answers it.
If the controller ends between the command and the answer, the store cannot tell if the agent started.
A second start of the agent can put two agents into the same files.
If no controller starts the agent, the task gets no work.

The agent-start mark makes this moment visible.
The mark belongs to the workspace and not to one start. A later start does not set it back to `none`.
Thus the value `none` shows that no agent worked in the workspace.

Table 2: The values of the agent-start mark

| Value | Definition |
| --- | --- |
| `none` | The controller never sent the command that starts the agent in this workspace. |
| `asked` | The controller is about to send the command, or sent it, and the store has no answer. |
| `started` | The supervisor answered that the agent started. |

When a new controller finds the mark `asked`, the first answer of the supervisor gives one of three conditions:

- There is an agent terminal. The agent started, and only the answer is absent from the store.
- There is no agent terminal, and the supervisor instance is the stored one.
  The supervisor keeps each terminal in its list. Thus the command did not get to the supervisor, and the agent did not start.
- There is no agent terminal, and the supervisor instance is new.
  The container started again after the command, and the old list is lost. It is not known if the agent started.
  The harness knows the answer: either it has a conversation, or it ends immediately.

A start that continues after an interruption is the same attempt.
The end of the controller is not a failure of the task. Thus the count for the start limit does not change.

The host can give no answer when the new controller finds the state `creating`.
The start then waits until the host answers. The clients show `unreachable` during this time.

### 4.8 Reconciliation

The store and the host can disagree. A host can start again, a person can use the engine directly, or a controller can end during a stop.
Reconciliation finds these differences when a host answers again and at the host checks.
The controller reads the list of containers and compares it with the stored states of that host.
It continues a sequence that did not end, corrects a stored state, or stops a container that has no permission to run.
If the list is not known, there is nothing to compare, and the stored states stay.

A main container can run although its workspace has the stored state `stopped`.
There are four cases:

- An agent is at work in it, for example because a person started the container with the engine.
  The controller connects, and the state becomes `running`.
- The container ended by itself, and the engine started it again. The controller continues the agent.
- A person or an agent stopped the workspace, and the container runs without an agent. The controller stops it.
- The controller itself started it for a snapshot run. SNP-50 and SNP-51 of Snapshot apply.

A main container that ended and stays down has a cause that a person must see.
Thus the controller does not start it again by itself. The engine already tries this.

A container that ended on a host that answers is a different case from a host that does not answer.
In the first case, the engine tells how the container ended. The cause is then an exit code or a lack of memory.
In the second case, the controller knows nothing, and the shown state is `unreachable`.

### 4.9 Adoption from labels

The controller writes labels on each container that it makes. The engine shows them to each program that can use the engine.

| Label | Value |
| --- | --- |
| `mindhead.managed` | `1`, on each container of Mindhead |
| `mindhead.workspace` | The identifier of the workspace |
| `mindhead.role` | `workspace` for the main container, `engine` for the engine container, `egress` for the gate |
| `mindhead.config` | The label data as JSON text, on the main container only |

If a person loses the store, or if a different controller made a workspace, the host has a workspace without a record.
The controller then makes the record from the label data. This operation is the adoption.
Without it, an agent works and no person sees it.

An adoption is an observation. The agent in the workspace can be at work, and a different controller can be the owner.
Thus the adoption makes only a record. Control comes only with a takeover. Refer to STO-37 to STO-40 of Store.

The controller has no link to an adopted workspace. This is correct and not a failure.
Thus the clients do not show `unreachable` for this reason. They show the state of the main container and the word "adopted".

The label data do not tell if an agent worked in the workspace.
Thus the record of an adopted workspace gets the agent-start mark `asked` and never `none`.
A later removal then needs a snapshot or a loss confirmation.

Label data are not fully reliable, for two reasons:

- Each program that can use the engine can write labels.
  A project in the label data can contain permissions that the person did not give.
  An example is the permission to publish a branch without a question. A list of ports to open on the machine of the person is a second example.
- The controller writes the labels when it makes the container, before the supervisor starts.
  Thus the label data can contain the supervisor instance of an earlier container.
  A comparison with this value shows a new supervisor instance, although the container did not start again.

### 4.10 Archive

A person can archive a workspace that is not in use, but whose data the person wants to keep.
The controller stops the containers and sets the archived mark. The volumes, the network and the record stay.
An archived workspace cannot start until the person removes the mark.
A person can also archive a workspace on a host that does not answer.
The controller then sets only the mark, and the containers can continue to run until the host answers again.

The archived mark is not a state. The workspace keeps its stored state, and table 3 has no transition for the mark.
When the person removes the mark, the workspace stays `stopped`. The person can then start it.
A person can remove an archived workspace. The snapshot run of this removal is not a start.

### 4.11 The explanation of a failed start

A start can fail for many reasons: an image is not available, the host has no memory, or the audit finds an incorrect value.
The error text of the failed step is frequently only "no answer".
The cause is in the state of the container, in its last output or in the load of the host.
These facts disappear when the controller stops or replaces the containers.
Thus the controller collects them immediately after the failure and keeps them with the state `error`.

The host can be the cause of the failure and can also give no answer to these reads. The explanation has a time limit for this reason.

### 4.12 A removal during a start

A removal command can come during a start. The controller then ends the start first. The next step depends on the agent-start mark:

- **The mark is `none`.** No agent worked in the workspace, and there is no work that a removal can delete.
  No snapshot is necessary, and the removal continues immediately.
- **The mark is `asked` or `started`.** The volumes can contain work, for example from before a restart.
  The controller stops the containers, and the workspace gets the state `stopped`.
  The removal then continues as for each `stopped` workspace, with a snapshot run. Refer to section 4.6 of Snapshot.

If the snapshot fails and the person gives no loss confirmation, the workspace stays `stopped`. The person can start it again.
A removal with force follows the same rules, because force is a loss confirmation.

A removal command can also come in the state `stopping`. The controller then completes the stop first.
If the engine gives no answer, the snapshot fails, and only a loss confirmation lets the removal continue.

### 4.13 A host that is lost

A removal ends only when the engine answers that each object is absent.
A host that never answers again cannot give this answer. The records of its workspaces then stay without an end.

A person can know more than the controller, for example that somebody destroyed the machine.
The person then gives a loss confirmation for the host. The controller deletes the records of its workspaces and keeps a removal record for each.
Hosts gives the conditions and the removal of the host itself. SNP-58 to SNP-60 of Snapshot give the rules for the saved work.

This operation changes only the store, because no command gets to the host.
If the person is wrong, the containers and the volumes are still on the host.
When a person adds that host again, the controller finds the workspaces through their labels and adopts them. No work is lost then.

### 4.14 A network fault

The gate of a workspace can fail, or its replacement can fail. The main container and the agent then continue without a route.
The workspace is not stopped, and its state is known. Thus the stored state stays `running`.
The clients show the network fault separately, because the person must repair the network and not the workspace.
EGR-43 and EGR-44 of Network access give the rules for the replacement of a gate.

## 5. Requirements

### States and transitions

Table 3: The permitted transitions of the stored state

| Number | From | To | Cause |
| --- | --- | --- | --- |
| T1 | No record | `creating` | A person or an agent makes a workspace. |
| T2 | No record | `running` | Adoption, and the main container runs. The owner does not change. |
| T3 | No record | `stopped` | Adoption, and the main container does not run. The owner does not change. |
| T4 | `creating` | `running` | The last step of the start is complete. |
| T5 | `creating` | `stopping` | A step of the start gave failure or not known. Or a stop command came. Or a removal command came and the agent-start mark is not `none`. |
| T6 | `running` | `creating` | A restart command came, or the supervisor showed a supervisor instance that differs from the stored one. |
| T7 | `running` | `stopping` | A stop command came, or a person archived the workspace. |
| T8 | `running` | `stopped` | An engine answer showed that the main container does not run or is absent. |
| T9 | `stopping` | `stopped` | An engine answer showed that no container runs, after a stop command or a removal command. |
| T10 | `stopping` | `error` | An engine answer showed that no container runs, after a failed start. |
| T11 | `stopped` | `creating` | A start command came. |
| T12 | `error` | `creating` | A start command came. |
| T13 | `error` | `stopping` | Reconciliation found a container of the workspace that runs. |
| T14 | All states but `removing` | `removing` | A removal command came, no start is in progress, and SNP-18 to SNP-24, SNP-48 and SNP-49 of Snapshot permit the removal. |
| T15 | `removing` | `error` | An engine command of the removal gave a failure, or the controller cannot get the snapshot or the loss confirmation that SNP-22 and SNP-23 of Snapshot need. |
| T16 | `removing` | No record | Each object of the workspace is absent. |
| T17 | `stopped` | `running` | Reconciliation found that the main container runs, and LFC-47, LFC-48 or LFC-53 applies. |
| T18 | All states | No record | A person gave a loss confirmation for the host of the workspace, and the host is `offline`. |

T2 and T3 make only a record. They do not give control of the workspace.
T18 deletes only the record in the store, thus it also applies to an adopted workspace. T8 and T17 only correct the record of an adopted workspace.
STO-33 of Store applies to all other transitions and to reconciliation: only the owner starts, changes, stops or removes a workspace.
If a removal command comes and T14 does not occur, only T5 and T9 of LFC-43 or T9 of a stop in progress change the stored state.
Force has no transition of its own. SNP-49 of Snapshot makes it a loss confirmation.

A snapshot run is not a start. The stored state stays `stopped` or `error` during it.
T5, T13 and T17 do not apply to the main container of a snapshot run.

- **LFC-1** The controller must keep exactly one stored state for each workspace, with a value from table 1.
- **LFC-2** The controller must change the stored state only through a transition of table 3.
- **LFC-3** The controller must store the new state before it sends the first engine command of a transition.
- **LFC-4** The controller must store `running`, `stopped` and `error` only after the answer that table 3 gives for the cause.
- **LFC-5** The controller must not do two sequences that change the containers of one workspace at the same time.
- **LFC-6** If a start command comes for an archived workspace or a workspace in `removing`, the controller must give an error.
- **LFC-54** If a `running` workspace gets a network fault, the controller must keep the stored state `running` and store the fault.
- **LFC-56** When a person removes the archived mark, the controller must not start the workspace.
- **LFC-57** If the host does not answer, the controller must set the archived mark without a change of the stored state.

### The shown state

- **LFC-7** If the state of the main container is not known, each client must show the state `unreachable`.
- **LFC-8** If the main container of a controlled workspace runs and its link is down, each client must show the state `unreachable`.
- **LFC-9** With the state `unreachable`, each client must show the stored state, the cause and the time of the last answer.
- **LFC-52** For an adopted workspace, each client must show the state of its main container and the word "adopted".
- **LFC-55** Each client must show a network fault separately from the shown state, with its cause.

LFC-7 also applies to an adopted workspace, for example when its host does not answer.

### Start

- **LFC-10** Before a start removes a container, the controller must read from the engine if the main container runs.
- **LFC-11** If that read gives not known, the controller must end the start and must not change an object.
- **LFC-12** For a start command, the controller must not remove or replace a container whose agent process runs.
- **LFC-13** The controller must remove a container whose agent process runs only for a stop, a restart or a removal.
- **LFC-14** Before each command that starts the agent, the controller must store the supervisor instance, and `asked` unless the mark is `started`.
- **LFC-15** When the supervisor answers that the agent started, the controller must store the agent-start mark `started`.
- **LFC-16** If the agent-start mark is `started`, the controller must tell the harness to continue the conversation.
- **LFC-42** The controller must not change the agent-start mark back to `none`.
- **LFC-44** If a step of a start gives not known, the controller must end the start as a failed start.

The controller does the read of LFC-10 before T6, T11 or T12. Thus the stored state does not change if LFC-11 ends the start.
LFC-45 applies in the place of LFC-11 and LFC-44 if the start is an interrupted start on a host that does not answer.

### An interrupted start

- **LFC-17** If a new controller finds the stored state `creating`, the controller must continue that start without a command.
- **LFC-18** If the controller process ends during a start, the next controller process must not record a failed start.
- **LFC-19** If a start that continues finds an agent terminal, the controller must store `started` and must not start a second agent.
- **LFC-20** With a lost answer on the stored supervisor instance, the controller must start the agent with the task prompt.
- **LFC-21** With a lost answer on a new supervisor instance, the controller must first tell the harness to continue the conversation.
- **LFC-22** If the harness then ends because it has no conversation, the controller must start the agent with the task prompt.
- **LFC-23** If the record shows that the task prompt went into the terminal, the controller must not give it again.
- **LFC-24** If a step of a start is complete in the volumes, the controller must not do that step again.
- **LFC-45** If the host does not answer, the controller must continue an interrupted start when the host answers again.
- **LFC-46** When the controller continues an interrupted start, it must keep the same attempt and not count a new one.

### Stop and restart

- **LFC-25** If a stop or removal command comes during a start, the controller must end it and record no failed start.
- **LFC-26** If the engine does not show that each container stopped, the controller must keep the stored state `stopping`.
- **LFC-27** When a new controller starts or a host answers again, the controller must continue each incomplete stop and removal.

LFC-27 needs no command from a person, because T14 occurs only after the snapshot or a loss confirmation.

### Removal

- **LFC-28** For a removal with the mark `none`, the controller must end the start and show `removing` in less than 1 second.
- **LFC-43** For a removal with a different mark, the controller must complete T5 and T9 before the snapshot run.
- **LFC-58** After a loss confirmation for a host, the controller must do T18 for each workspace of that host.
- **LFC-59** When a person adds a lost host again, the controller must adopt its workspaces and must not remove them.

LFC-28 and LFC-43 apply to a removal command during a start.

### Hosts and reconciliation

- **LFC-29** When the link of a workspace ends, the controller must read the state of the main container from the engine.
- **LFC-30** For a `running` workspace with the same supervisor instance, the controller must not start, stop or remove a container during reconciliation.
- **LFC-31** If the main container does not run, the controller must change `running` to `stopped` and store how the container ended.
- **LFC-32** If reconciliation finds a container that runs for a workspace in `error`, the controller must stop that container.
- **LFC-33** If reconciliation finds a container that runs for an archived workspace, the controller must stop that workspace.
- **LFC-47** If the main container of a `stopped` workspace runs with an agent terminal, the controller must store `running`.
- **LFC-48** If the main container runs again after T8 without an agent terminal, the controller must do T17 and then T6.
- **LFC-49** If the main container runs after a stop command without an agent terminal, the controller must stop the containers.

LFC-33 has priority over LFC-47 to LFC-49.
After T8, only a command or LFC-48 starts the workspace again.

### Adoption

- **LFC-36** The controller must not take from label data a project value that permits more than the default value.
- **LFC-41** The controller must not take the supervisor instance of an adopted workspace from its label data.
- **LFC-50** After a takeover without an agent terminal, the controller must start an agent only for a command.
- **LFC-51** When the controller adopts a workspace, it must store the agent-start mark `asked`.
- **LFC-53** The controller must change the stored state of an adopted workspace only through T8, T17 and T18.

A start of LFC-50 obeys LFC-21, because there is no stored supervisor instance.

CMP-32 of Components gives the checks of the label data before an adoption.
STO-41 and STO-43 of Store tell that an adoption gives no control of the workspace.
The numbers LFC-34 and LFC-35 are out of use.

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

## 6. Verification

Each procedure uses a test engine and a test supervisor, but the procedure for LFC-15 uses a real engine.
"End the controller" means that the controller process ends immediately, without a stop sequence.

| Requirement | Procedure |
| --- | --- |
| LFC-1 | Do each sequence of this section. After each step, read the store. Make sure that the workspace has one state from table 1. |
| LFC-2 | Record each change of the stored state in all procedures. Make sure that each change is a row of table 3. |
| LFC-3 | End the controller at the first engine command of a start, a stop and a removal. Make sure that the store has `creating`, `stopping` and `removing`. |
| LFC-4 | Set the test engine to give not known for `stop` and for all reads. Stop the workspace. Make sure that the stored state is not `stopped`. |
| LFC-5 | Send a start and a removal at the same moment. Make sure that the engine commands of the two sequences do not mix. |
| LFC-6 | Send a start to an archived workspace and to a workspace in `removing`. Make sure that the two commands give an error and no engine command. |
| LFC-7 | Set the test engine to give not known for the list of containers and for all reads. Make sure that the window and `mindhead ls` show `unreachable`. |
| LFC-8 | Close the link of a controlled workspace. Set the test engine to show the main container as one that runs. Make sure that the shown state is `unreachable`. |
| LFC-9 | Do the procedure for LFC-7. Make sure that the client shows the stored state, the cause and the time. |
| LFC-10 | Send a start to a workspace in `stopped`. Make sure that a read of the main container comes before the first command that removes a container. |
| LFC-11 | Set the test engine to give no answer to that read. Make sure that the start ends with an error, that the controller removes and makes no object, and that the stored state is still `stopped`. |
| LFC-12 | Give the store the state `stopped` for a workspace whose test supervisor has an agent that runs. Send a start. Make sure that the controller removes no container, that the agent process stays and that the state becomes `running`. |
| LFC-13 | Do an adoption, a reconciliation and a start for a workspace with an agent that runs. Make sure that the controller sends no command that stops or removes its containers. |
| LFC-14 | End the controller at the command that starts the agent. Make sure that the store has the mark `asked` and the supervisor instance. Repeat with the mark `started`. Make sure that the mark stays `started`. |
| LFC-15 | Do a full start on a real engine. Make sure that the store has the mark `started` and the state `running`. |
| LFC-16 | Stop and start a workspace with the mark `started`. Make sure that the command that starts the agent tells the harness to continue. |
| LFC-17 | Give the store a workspace in `creating`. Start a controller. Make sure that the start continues and the agent gets the task prompt. |
| LFC-18 | End the controller during a start. Start a new controller. Make sure that the number of failed starts is 0 and that the state does not become `error`. |
| LFC-19 | Give the store the mark `asked` and the test supervisor an agent terminal. Start a controller. Make sure that the mark is `started` and that no second agent terminal opens. Repeat with the mark `started`. |
| LFC-20 | Give the store the mark `asked`. Give the test supervisor the stored instance and no agent terminal. Start a controller. Make sure that the agent starts with the task prompt. |
| LFC-21 | Give the store the mark `asked`. Give the test supervisor a new instance and no agent terminal. Start a controller. Make sure that the first command that starts the agent tells the harness to continue. |
| LFC-22 | Do the procedure for LFC-21 with a harness that ends with an exit code that is not 0. Make sure that the next command that starts the agent contains the task prompt. |
| LFC-23 | Do the procedure for LFC-22 with a record that says that the task prompt went into the terminal. Make sure that the agent gets the text about the lost conversation and not the task prompt. |
| LFC-24 | Continue a start with a checkout that is complete, and one with a checkout that is not complete. Make sure that only the second start does the checkout again. |
| LFC-25 | Send a stop during each step of a start. Make sure that the start ends, the state becomes `stopped` and the number of failed starts is 0. Repeat with a removal. Make sure that the number of failed starts is 0. |
| LFC-26 | Set the test engine to answer `stop` with an error and to show the container as one that runs. Stop the workspace. Make sure that the stored state stays `stopping`. |
| LFC-27 | Do the procedure for LFC-26. Then set the test engine to accept `stop` and do a host check. Make sure that the state becomes `stopped`. Do the same with a removal, and make sure that the record is absent. Repeat the two, but end the controller during `stopping` and `removing` and start a new one. Make sure that the results are the same without a command. |
| LFC-28 | Send a removal during each step of a first start before the command that starts the agent. Make sure that the shown state is `removing` in less than 1 second. Make sure that the controller makes no snapshot and that the workspace goes away. |
| LFC-29 | Close the link of the test supervisor. Make sure that the controller sends a read of the main container. |
| LFC-30 | Do reconciliation two times for a workspace in `running`. Make sure that the controller sends only reads. |
| LFC-31 | Set the test engine to show that the main container ended with code 137 on a host that answers. Do a host check. Make sure that the state is `stopped` and that the store has the exit code. |
| LFC-32 | Give the store the state `error` and the test engine a main container that runs. Do reconciliation. Make sure that the controller stops the container. |
| LFC-33 | Archive a workspace when its host does not answer. Let the host answer. Make sure that the controller stops the workspace. |
| LFC-36 | Give the label data a project that can publish without a question and that has a list of ports. Do an adoption. Make sure that the stored project must ask before it publishes, and has no ports. |
| LFC-37 | Set the test engine to make the main container exit at the start, with 100 lines of output. Make sure that the explanation has the parts of table 4 in sequence and obeys the limits of part 7. |
| LFC-38 | Make a step of a start fail. Set the test engine to give no answer to the reads of the explanation. Make sure that the explanation comes in less than 8 seconds and says that the state is not known. |
| LFC-39 | Make a step of a start fail, and make the sequence that writes the explanation fail also. Make sure that the person gets the error text of the failed step. |
| LFC-40 | Make a start fail. Start a new controller. Make sure that the state is `error` and that the explanation is the same. |
| LFC-41 | Give the label data a supervisor instance that is different from the one of the test supervisor. Do an adoption and a takeover. Make sure that the controller does no start and that the agent process stays. |
| LFC-42 | Do a first start, a stop, a start that fails and a restart. After each one, read the mark. Make sure that it is never `none` after the first command that starts the agent. |
| LFC-43 | Write a file in a workspace. Restart it, and send a removal during the restart. Make sure that the states are `stopping`, `stopped` and `removing` in this sequence, and that the saved work contains the file. Repeat with a snapshot that fails and no loss confirmation. Make sure that the state stays `stopped`. |
| LFC-44 | Set the test engine to give no answer to `create`. Send a start. Make sure that the start ends and that the state is `stopping`. Let the engine answer. Make sure that the state becomes `error` with an explanation. |
| LFC-45 | Give the store the state `creating`. Start a controller, and let the host give no answer for 5 minutes. Make sure that the shown state is `unreachable`. Let the host answer. Make sure that the start continues and that the number of failed starts is 0. |
| LFC-46 | End the controller during the start of a task. Start a new controller. Make sure that the task has one attempt and that the count for the start limit did not change. |
| LFC-47 | Give the store the state `stopped` and the test supervisor an agent terminal. Do reconciliation. Make sure that the state is `running` and that the controller stops no container. |
| LFC-48 | Set the test engine to show that the main container ended, and later that it runs with a new supervisor instance. Do two host checks. Make sure that the harness continues its conversation. |
| LFC-49 | Stop a workspace with a command. Start its main container with the engine. Do a host check. Make sure that the controller stops the container and that no agent starts. |
| LFC-50 | Adopt a workspace without an agent terminal. Do a takeover. Make sure that no agent starts. Send a start. Make sure that the agent starts. |
| LFC-51 | Adopt a workspace and do a takeover. Remove the workspace. Make sure that the controller makes a snapshot. |
| LFC-52, LFC-53 | Adopt a workspace that runs. Make sure that each client shows `running` and the word "adopted". Stop its main container with the engine and do a host check. Make sure that each client shows `stopped` and that the controller sent only reads. |
| LFC-54, LFC-55 | Remove the gate of a `running` workspace with the engine and make its replacement fail. Make sure that the stored state stays `running`. Make sure that the window and `mindhead ls` show the network fault and its cause. |
| LFC-56 | Archive a workspace and remove the mark. Make sure that the state is `stopped` and that the controller sends no engine command. |
| LFC-57 | Archive a `running` workspace on a host that does not answer. Make sure that the mark is set and that the stored state is still `running`. |
| LFC-58 | Use an `offline` host with a workspace in each stored state and an adopted workspace. Give a loss confirmation for the host. Make sure that no workspace record of the host stays and that each workspace has a removal record. Repeat with a host that is `online`. Make sure that the records stay. |
| LFC-59 | Do the procedure for LFC-58. Let the host answer, and add it again. Make sure that each workspace appears with the word "adopted" and that the controller removes no object. |
