# Supervision

Domain: Orchestration
Identifier: SUP

## 1. Purpose

The orchestrator needs to know which tasks need action.
The person needs to know when the orchestrator cannot continue.

## 2. Scope

This specification covers the task queue and the decisions about open tasks.
It also covers notices to the orchestrator and the person.
For instructions to the orchestrator, see GDE-7 of Orchestrator guide.
For the snapshot before removal, see SNP-1 of Snapshot.
For workspace states, see LFC-7 and LFC-31 of Lifecycle.
For delivery to a terminal, see DLV-1 of Delivery.

## 3. Terms

| Term | Definition |
| --- | --- |
| controller | The Mindhead program on the machine of the person that manages hosts, projects and workspaces. |
| window | The Mindhead user interface in a browser tab. |
| agent command | The `mindhead` command in a workspace. |
| workspace | The containers, the volumes and the network of one agent. |
| host | A machine on which workspaces run. It is the machine of the controller or a remote machine. |
| store | The database in which the controller keeps its records. |
| agent | A harness that runs in a terminal of a workspace and does the work that it gets. |
| orchestrator | The agent that divides a goal into tasks, plans them and examines the results. |
| goal | The result that the person wants for a project. |
| task | A unit of work for an agent. |
| conversation | The history that a harness keeps and can continue after a new start. |
| turn | The work of an agent in response to one input. |
| board | The list of open tasks and their status. |
| acceptance | The decision to mark a task as `done`. |
| candidate | The exact revision that the orchestrator selects for acceptance after a merge. |
| removal | The sequence that deletes the containers, the volumes, the network and the record of a workspace. |
| shown state | The state that a client shows. It is the stored state or `unreachable`. |
| snapshot | A copy of the work in the repository that the supervisor makes for the controller. |
| dependency | A task that must be `done` before a different task can start. |
| task queue | The tasks that wait for a start. |
| attempt | One start of an agent for a task, also if the start fails. |
| start limit | The maximum number of attempts in a project until the person renews the limit. |
| place | Capacity for one agent below the limit of parallel tasks. |
| unexplained stop | The end of a turn when the agent waits neither for input nor for a command result. |
| needs list | The list of items that need action from the person. |
| report | The message in which an agent gives its result. |
| task head | The last commit on the branch of a task. |
| usage limit | A limit of a service that makes the service refuse more requests. |
| harness | The program that connects a model to its tools, for example Claude Code or Codex. |
| main container | The container of a workspace that runs the supervisor and the agent. |
| Mindhead news | Messages from the controller about tasks and workspaces. |
| model | The software that selects actions from instructions and observations. |
| skill | A separate set of instructions and files for a specific operation. |
| supervisor | The main Mindhead program in the main container. It operates the terminals, starts the agent and answers the controller. |
| terminal | The text interface that gives input to a program and shows its output. |
| engine | Podman or Docker on a host. |
| link | The data connection between the controller and one supervisor. |
| removal record | The record that tells who removed a workspace, when, and where its saved work is. |
| model service | A provider that runs models for a harness. |
| publication request | The request of an agent to publish one commit to one branch. |
| test command | The command of a project that starts its tests. |
| not known | The result when the controller cannot tell if an operation occurred, or what the answer of a remote object is. |

## 4. Concepts

### Goals and workspaces

The person gives the orchestrator a goal.
The orchestrator divides the work into tasks and examines the results on its own branch.
The controller keeps the goal and its task links apart from the conversation.
This record lets a new conversation start with the same plan.

Each task agent gets a separate workspace with a branch that starts at a commit of the orchestrator.
The task description tells the agent what to change and how to check the result.
A skill adds instructions and resources for a special operation.
The agent can use a skill without instructions about that operation in every task description.

### The task queue

The orchestrator can plan work before a place becomes free.
For example, `mindhead spawn --name client --after protocol "Update the client"` puts a task in the task queue.
The task waits for acceptance of `protocol`.
Independent tasks can use separate places at the same time.

A dependency identifies a particular task.
A replacement with the same name can have a different result.
The old link keeps the dependent task in the task queue until the orchestrator changes the link.
In a cycle, each task waits for another task in the cycle, so none can start.

### Attempts and recovery

A place limits simultaneous work.
The start limit controls the total number of attempts across the project, even for one task.
A failed start costs one attempt.
Renewal by the person gives the project a new allocation of attempts.

A start can stop between the decision to start and the first turn.
The attempt record lets the controller find the workspace or put the task back in the task queue.
A retry replaces the workspace.
A removal record lets the controller finish the removal after a restart without two workspaces for the same task.

### The board and Mindhead news

The board gives a status for each open task under its name.
The controller collects events into messages that start with `[Mindhead]`.
It adds the board to the batch and sends the text to the terminal of the orchestrator.
This input can start a turn without repeated requests for status.
A reminder concerns one unresolved item, even if the orchestrator ends several turns without action.

- An agent uses `mindhead ask "<question>"` when it needs a decision.
- The orchestrator uses `mindhead answer <name> "<text>"` to send the decision to that agent.
- An agent uses `mindhead report "<summary>"` to describe the result and any work that remains.

An answer can wait for delivery after the controller records it.
An agent can also wait for a command that gives no output.
In either case, silence alone gives no evidence of an unexplained stop.

### Interruptions

The needs list in the window directs the person to problems that need intervention.
The state `unreachable` indicates that the controller cannot confirm the state of the main container or cannot contact its supervisor.
The agent can still use a place.
The engine can confirm that the main container stopped or is absent.
The controller can then release the place.

A model service processes requests from the harness.
At a usage limit, the service refuses more requests and can give a time for access to start again.
This time can change.
Continuation uses the local work, which includes commits and edits outside commits.
A failed orchestrator turn can delay Mindhead news until the orchestrator can receive input again.

### Acceptance

A report gives evidence for review.
Acceptance ends the task and releases dependent tasks.
An active agent can still change the work.
An open question or a request for permission to publish still needs a decision.

For a merge, Git can follow parent links from the head of the orchestrator branch to the task head.
This ancestry check includes equal heads.
It proves that the branch history includes the task commits.
A merge message alone gives no such proof, and a later task commit can invalidate an earlier check.

The candidate identifies the exact commit after the merge.
The project test command checks that revision.
A result for an earlier commit gives no verdict on the candidate.
The final task record distinguishes acceptance from a local merge that succeeds.

## 5. Requirements

### Goals and tasks

- **SUP-1** The controller must keep each active goal outside the conversation.
- **SUP-2** After the loss of a conversation, the controller must give the orchestrator each active goal with its tasks.
- **SUP-3** The controller must let the orchestrator change the instructions and dependencies of a task in the task queue.
- **SUP-4** The controller must refuse a dependency on an unknown task or a dropped task.
- **SUP-5** The controller must refuse each change that creates a dependency cycle.
- **SUP-6** Until every dependency has the status `done`, the controller must keep the dependent task in the task queue.
- **SUP-7** If the orchestrator or person drops a dependency, the controller must tell the orchestrator which tasks it blocks.
- **SUP-8** The controller must let the orchestrator replace a dropped dependency under the same name.
- **SUP-9** The controller must keep old dependencies separate from replacements until the orchestrator changes the links.
- **SUP-10** If capacity and limits permit, the controller must start independent tasks in parallel without another request.

### Attempts and limits

- **SUP-11** The controller must record each attempt in the store before the start of workspace creation.
- **SUP-12** After a restart, the controller must recover each incomplete start through its workspace or the task queue.
- **SUP-13** The controller must record each workspace removal for a retry before removal starts.
- **SUP-14** After a restart, the controller must continue incomplete removals for retries before it starts a replacement.
- **SUP-15** The controller must count each attempt against the start limit until the person renews the limit.
- **SUP-16** At the start limit, the controller must prevent further starts until the person renews the limit.
- **SUP-17** At the start limit, the controller must tell the person the count and the procedure for renewal.
- **SUP-18** At the start limit, the controller must continue to send Mindhead news to the orchestrator.

### News and interruptions

- **SUP-19** Without a request, the controller must send each task question and report to the orchestrator.
- **SUP-20** The controller must include the current board with each batch of Mindhead news.
- **SUP-21** If an item still needs orchestrator action after a turn, the controller must send exactly one reminder for that item.
- **SUP-22** If the workspace of a task is `unreachable`, the controller must show this state on the board.
- **SUP-23** Each time the workspace of a task becomes `unreachable`, the controller must tell the orchestrator the task name.
- **SUP-24** If the workspace of a task is `unreachable`, the window must show the task on the needs list.
- **SUP-25** When the controller changes `running` to `stopped` under LFC-31 of Lifecycle, the controller must release the place of the agent.
- **SUP-26** If an answer or message waits for delivery, the controller must not send a notice about an absent report.
- **SUP-27** If an agent waits for its background command, the controller must not send a notice about an unexplained stop.
- **SUP-28** For each unexplained stop without a report, the controller must send one notice to the orchestrator.
- **SUP-29** If a usage limit interrupts work, the controller must tell the orchestrator the end time or "not known".
- **SUP-30** When the end time changes or the limit ends, the controller must send the new status to the orchestrator.
- **SUP-31** After a usage limit interrupts work, the controller must let the orchestrator continue the task with all local changes.
- **SUP-32** If the turn of the orchestrator fails, the controller must tell the person how to continue it.
- **SUP-33** After orchestrator recovery, the controller must send all news that waits for delivery without a new status request.

### Acceptance

- **SUP-34** For a merge, the controller must refuse acceptance unless the task head is an ancestor of the orchestrator branch head.
- **SUP-35** During an active task turn, the controller must refuse acceptance.
- **SUP-36** If a task has an open question or publication request, the controller must refuse acceptance.
- **SUP-37** If the project test command gives a result for the candidate, the controller must show that result before acceptance.
- **SUP-38** If the project test command gives no result for the candidate, the controller must report this fact before acceptance.
- **SUP-39** The agent command must report acceptance only after the controller records the task as `done`.

## 6. Verification

| Requirement | Procedure and expected result |
| --- | --- |
| SUP-1 | Give the controller two active goals. Delete the conversation. Both goal texts remain in the store. |
| SUP-2 | Start a new conversation after the loss of a conversation with two active goals. The orchestrator receives both goals with the correct tasks under each. |
| SUP-3 | Change the instructions and dependency of a task in the task queue. Only the new dependency controls the start. The agent receives the new instructions. |
| SUP-4 | Try an unknown dependency and a dropped dependency at creation and on an edit. The controller refuses all four requests. |
| SUP-5 | Create links that complete cycles of two and three tasks. The controller refuses each final link without a change to the task queue. |
| SUP-6 | Complete only one of two dependencies. The dependent task stays in the task queue. |
| SUP-7 | Drop a dependency of two tasks. Do this check separately for the person and the orchestrator. Each notice names both tasks. |
| SUP-8 | Drop a task. Create a replacement with the same name. The controller accepts the name. |
| SUP-9 | Complete a replacement with the same name as a dropped dependency. The dependent task still waits. Change the link to the replacement. The dependency no longer blocks the start. |
| SUP-10 | Give two independent tasks two free places and sufficient attempts. Both turns overlap without a further request. |
| SUP-11 | Pause workspace creation at its first operation. Read the store. The attempt record is already there. |
| SUP-12 | Interrupt a start before workspace creation. Repeat after creation. Restart the controller in each case. It recovers the workspace or queues the task without duplicate agents. |
| SUP-13 | Pause a retry at the first removal operation. The store already identifies the workspace for removal. |
| SUP-14 | Interrupt a workspace removal for a retry. Restart the controller. Removal finishes before the replacement starts. |
| SUP-15 | Cause repeated start failures for one task. Restart the controller. The count equals the number of attempts. |
| SUP-16 | Exhaust the start limit with a task in the task queue and a free place. The task waits. Renew the limit. The task starts. |
| SUP-17 | Reach the start limit with the board out of view. The person receives the correct count and instructions for renewal. |
| SUP-18 | Send a question at the start limit. The orchestrator receives it before renewal. |
| SUP-19 | Send a question and a report from separate tasks. The orchestrator receives both without a status request. |
| SUP-20 | Change the task queue before dispatch of a batch. The board in the batch matches the open tasks and their current status. |
| SUP-21 | Leave two reports without action for three turns. The orchestrator receives exactly one reminder for each report. |
| SUP-22 | Disconnect the host of a task. Repeat with only the supervisor link down. The board shows `unreachable` in both cases. |
| SUP-23 | Disconnect the same host twice with a recovery between failures. The orchestrator receives two notices with the correct task name. |
| SUP-24 | Disconnect a host with an open task. The needs list shows the task until recovery. |
| SUP-25 | Stop the main container with all places in use. Confirm the stop through the engine. The next eligible task starts in the free place. |
| SUP-26 | Delay delivery of an answer after a turn. Repeat with a message. Neither delay causes a notice about an absent report. |
| SUP-27 | Run a background command with intervals of silence and output. The orchestrator receives no notice of an unexplained stop during the command. |
| SUP-28 | End a turn without a report or a reason to wait. Restart the controller. The orchestrator receives one notice in total. |
| SUP-29 | Cause a service refusal with an end time. Repeat without a time. The notices give the correct time and the words "not known". |
| SUP-30 | Supply an end time after a refusal. Change the time. Remove the limit. The orchestrator receives each update in sequence. |
| SUP-31 | Interrupt a task with a usage limit after a commit and a local edit. Continue the task when access returns. Both changes remain intact. |
| SUP-32 | Cause an orchestrator turn to fail. Follow the instructions in the notice to the person. The orchestrator can continue. |
| SUP-33 | Send two reports during a failed orchestrator turn. Restore the orchestrator. Both reports arrive without a status request. |
| SUP-34 | Request merge acceptance with a task commit outside the history of the orchestrator branch. The controller refuses. Repeat with a merged task head and with equal heads. With all other checks complete, the controller accepts both cases. |
| SUP-35 | Request acceptance during an active task command. The controller refuses. |
| SUP-36 | Request acceptance with an open question. Repeat with an open publication request. The controller refuses both requests. |
| SUP-37 | Run the project test command on the candidate. Request acceptance. The controller shows the actual result before acceptance. Repeat for success and failure. |
| SUP-38 | Change the candidate after a successful test. Request acceptance without another test. The controller identifies the lack of a result before acceptance. |
| SUP-39 | Advance the task head during a merge. The agent command reports no acceptance. Merge the new head. Repeat the request. A success response follows the record of `done`. |

## 7. Open items

- Keep 30 attempts per authorization or set a different limit? We recommend 30 until attempt counts give better data.
- Keep the place when the loss of a host is not certain, or release it after a delay? We recommend that the task keep its place to prevent excess parallel work.
- Continue automatically after a usage limit, or wait for approval? We recommend automatic continuation under the original authorization.
- Block acceptance after absent or failed tests, or permit an exception? We recommend a block with exceptions that the person records.
- Keep one orchestrator per project or give independent goals separate orchestrators with separate branches and conversations?
  We recommend separation to prevent interference between goals.
