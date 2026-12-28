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
- a host that goes away and comes back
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
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| agent terminal | The terminal in which the supervisor runs the agent. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| task | A unit of work for an agent. |
| task prompt | The first text that an agent gets. It gives the task. |
| conversation | The history that a harness keeps and can continue after a new start. |
| audit | The set of checks that the controller does on the containers of a workspace. |
| engine command | One call of the engine program on a host. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of an engine or an external system is. |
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

Table 2: The values of the agent-start mark

| Value | Definition |
| --- | --- |
| `none` | The controller did not send the command that starts the agent. |
| `asked` | The controller is about to send the command, or sent it, and the store has no answer. |
| `started` | The supervisor answered that the agent started. |

When a new controller finds the mark `asked`, the first answer of the supervisor gives one of three conditions:

- There is an agent terminal. The agent started, and only the answer is absent from the store.
- There is no agent terminal, and the supervisor instance is the stored one.
  The supervisor keeps each terminal in its list. Thus the command did not get to the supervisor, and the agent did not start.
- There is no agent terminal, and the supervisor instance is new.
  The container started again after the command, and the old list is lost. It is not known if the agent started.
  The harness knows the answer: either it has a conversation, or it ends immediately.

### 4.8 Reconciliation

The store and the host can disagree. A host can start again, a person can use the engine directly, or a controller can end during a stop.
Reconciliation finds these differences when a host answers again and at the host checks.
The controller reads the list of containers and compares it with the stored states of that host.
It continues a sequence that did not end, corrects a stored state, or stops a container that has no permission to run.
If the list is not known, there is nothing to compare, and the stored states stay.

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

### 4.11 The explanation of a failed start

A start can fail for many reasons: an image is not available, the host has no memory, or the audit finds an incorrect value.
The error text of the failed step is frequently only "no answer".
The cause is in the state of the container, in its last output or in the load of the host.
These facts disappear when the controller stops or replaces the containers.
Thus the controller collects them immediately after the failure and keeps them with the state `error`.

The host can be the cause of the failure and can also give no answer to these reads. The explanation has a time limit for this reason.

## 5. Requirements

### States and transitions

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
| T14 | All states but `removing` | `removing` | A removal command came, and SNP-18 to SNP-24 of Snapshot permit the removal. |
| T15 | `removing` | `error` | An engine command of the removal gave a failure, or the controller cannot get the snapshot that SNP-23 of Snapshot needs. |
| T16 | `removing` | No record | Each object of the workspace is absent. |

T2 and T3 make only a record. They do not give control of the workspace.
STO-33 of Store applies to all other transitions and to reconciliation: only the owner starts, changes, stops or removes a workspace.
If a removal command comes and T14 does not occur, the stored state does not change.

For SNP-39 of Snapshot, the main container of a `stopped` workspace runs for a short time.
This run is not a start, and the stored state stays `stopped`.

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
- **LFC-18** If the controller process ends during a start, the next controller process must not record a failed start.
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
- **LFC-30** For a `running` workspace with the same supervisor instance, the controller must not start, stop or remove a container during reconciliation.
- **LFC-31** If the main container does not run, the controller must change `running` to `stopped` and store how the container ended.
- **LFC-32** If reconciliation finds a container that runs for a workspace in `error`, the controller must stop that container.
- **LFC-33** If reconciliation finds a container that runs for an archived workspace, the controller must stop that workspace.

### Adoption

- **LFC-36** The controller must not take from label data a project value that permits more than the default value.
- **LFC-41** The controller must not take the supervisor instance of an adopted workspace from its label data.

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
| LFC-8 | Close the link of the test supervisor. Set the test engine to show the main container as one that runs. Make sure that the shown state is `unreachable`. |
| LFC-9 | Do the procedure for LFC-7. Make sure that the client shows the stored state, the cause and the time. |
| LFC-10 | Send a start to a workspace in `stopped`. Make sure that a read of the main container comes before the first command that removes a container. |
| LFC-11 | Set the test engine to give no answer to that read. Make sure that the start ends with an error and that the controller removes and makes no object. |
| LFC-12 | Give the store the state `stopped` for a workspace whose test supervisor has an agent that runs. Send a start. Make sure that the controller removes no container and that the agent process stays. |
| LFC-13 | Do an adoption, a reconciliation and a start for a workspace with an agent that runs. Make sure that the controller sends no command that stops or removes its containers. |
| LFC-14 | End the controller at the command that starts the agent. Make sure that the store has the mark `asked` and the supervisor instance. |
| LFC-15 | Do a full start on a real engine. Make sure that the store has the mark `started` and the state `running`. |
| LFC-16 | Stop and start a workspace with the mark `started`. Make sure that the command that starts the agent tells the harness to continue. |
| LFC-17 | Give the store a workspace in `creating`. Start a controller. Make sure that the start continues and the agent gets the task prompt. |
| LFC-18 | End the controller during a start. Start a new controller. Make sure that the number of failed starts is 0 and that the state does not become `error`. |
| LFC-19 | Give the store the mark `asked` and the test supervisor an agent terminal. Start a controller. Make sure that the mark is `started` and that no second agent terminal opens. |
| LFC-20 | Give the store the mark `asked`. Give the test supervisor the stored instance and no agent terminal. Start a controller. Make sure that the agent starts with the task prompt. |
| LFC-21 | Give the store the mark `asked`. Give the test supervisor a new instance and no agent terminal. Start a controller. Make sure that the first command that starts the agent tells the harness to continue. |
| LFC-22 | Do the procedure for LFC-21 with a harness that ends with an exit code that is not 0. Make sure that the next command that starts the agent contains the task prompt. |
| LFC-23 | Do the procedure for LFC-22 with a record that says that the task prompt went into the terminal. Make sure that the agent gets the text about the lost conversation and not the task prompt. |
| LFC-24 | Continue a start with a checkout that is complete, and one with a checkout that is not complete. Make sure that only the second start does the checkout again. |
| LFC-25 | Send a stop during each step of a start. Make sure that the start ends, the state becomes `stopped` and the number of failed starts is 0. |
| LFC-26 | Set the test engine to answer `stop` with an error and to show the container as one that runs. Stop the workspace. Make sure that the stored state stays `stopping`. |
| LFC-27 | Do the procedure for LFC-26. Then set the test engine to accept `stop` and do a host check. Make sure that the state becomes `stopped`. Do the same with a removal, and make sure that the record is absent. |
| LFC-28 | Send a removal with a loss confirmation during each step of a start. Make sure that the shown state is `removing` in less than 1 second. |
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

## 7. Open items

1. **A main container that ends by itself on a host that answers.**
   LFC-31 sets `stopped` and stores how the container ended.
   - Option A: the workspace stays `stopped` until a person starts it.
   - Option B: the controller starts it again by itself, a maximum of N times.
   - Recommendation: option A. The engine starts a container again by itself, and T6 then continues the agent.
     A container that stays down has a cause that a person must see.
2. **A container that runs for a workspace in the stored state `stopped`.**
   The controller did not start it. A different controller or a person at the engine did.
   - Option A: the controller connects and the state becomes `running`. This needs a transition from `stopped` to `running` in table 3.
   - Option B: the controller stops the container.
   - Recommendation: option A, because an agent can be at work in it. STO-33 of Store applies to the two options.
3. **An adopted workspace whose supervisor shows no agent terminal.**
   - Option A: the controller starts no agent. A person or the orchestrator gives the command.
   - Option B: the controller starts the agent. LFC-21 gives the procedure.
     This is possible only if the controller is the owner.
   - Recommendation: option A. The controller does not know the workspace, and a different controller can be in the middle of its start.
4. **A removal that the end of the controller interrupts.**
   LFC-27 continues it when the host answers.
   - Option A: the next controller continues the removal without a command.
   - Option B: the next controller shows `error` and waits for a person. LFC-27 then needs an exception.
   - Recommendation: option A. T14 occurs only after the snapshot or a loss confirmation.
5. **A step of a start that gives not known.**
   - Option A: it is a failed step. T5 occurs, and T10 occurs when the host answers again. Table 3 has this option.
   - Option B: the controller waits for the host and continues the start.
   - Recommendation: option A. A person gets an explanation and can start again.
6. **The archived mark.**
   - Option A: it is a mark and not a state. A person can archive a workspace on a host that does not answer.
   - Option B: a seventh stored state `archived`.
   - Recommendation: option A. CLS-41 and CLS-42 of Client state then need no change.
7. **The state `stopping` in the window.**
   - Option A: the window shows `stopping` as a state with its own name and sign.
   - Option B: the window shows the state before the stop, with the detail "Stopping".
   - Recommendation: option A. The person then sees the same state that the store has.
     CLS-42 of Client state and its open item for the words of the states agree with this option.
8. **The time limits of LFC-28 and LFC-38.**
   - Option A: 1 second for LFC-28 and 8 seconds for LFC-38.
   - Option B: different values, after measurements on a remote host.
   - Recommendation: option A. The two values do not depend on an answer of the host.
9. **A removal command during a start.**
   T14 occurs only after a snapshot or a loss confirmation. Refer to SNP-23 and SNP-24 of Snapshot.
   No requirement tells what occurs to the start before T14.
   - Option A: the controller ends the start, and then the supervisor makes the snapshot.
   - Option B: if the agent did not start, no snapshot is necessary, and T14 occurs immediately. SNP-24 then needs an exception.
   - Option C: a new stored state shows that a snapshot is in progress.
   - Recommendation: option B. Without an agent, a first start has no work that a removal can delete.
10. **The number of attempts for a start that continues.**
    LFC-17 continues an interrupted start, and SUP-12 of Supervision recovers it.
    SUP-15 of Supervision counts each attempt against the start limit, but does not tell if this start is a new attempt.
    - Option A: the same attempt continues, and the count does not change.
    - Option B: each start that continues is a new attempt.
    - Recommendation: option A. The end of the controller is not a failure of the task.
11. **The shown state of an adopted workspace.**
    T2 stores `running` for an adopted workspace whose main container runs.
    CMP-36 of Components opens a link only to a workspace that the controller controls.
    LFC-8 thus gives `unreachable` for each adopted workspace, although its main container runs.
    - Option A: LFC-8 applies only to a workspace that the controller controls. The clients show the stored state and the owner.
    - Option B: LFC-8 applies always, and each adopted workspace has the shown state `unreachable`.
    - Option C: the controller opens a link that only reads. CMP-36 and STO-35 of Store then need an exception.
    - Recommendation: option A, because `unreachable` tells the person about a failure, and there is no failure.
