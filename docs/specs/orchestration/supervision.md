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
| limit try | One request after a usage limit without a known end time, which shows if the limit continues. |
| loss confirmation | The answer of a person that permits a removal although the removal deletes work. |
| test exception | The recorded decision of a person that one candidate can be accepted without a passed test result. |
| test run | One execution of a test command in a workspace, with its result. |
| incomplete snapshot | A snapshot with one omitted item or more. |
| failed snapshot | An operation that did not give a snapshot. |
| omitted item | A file, a nested repository or a commit that a snapshot or a checkpoint does not contain. An ignored file is not an omitted item. |

## 4. Concepts

### Goals and workspaces

The person gives the orchestrator a goal.
A project has one orchestrator, and this orchestrator can have more than one active goal.
CMP-34 of Components and CLI-14 of Command line use the same rule.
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
The limit is 30 attempts. Renewal by the person gives the project 30 new attempts.
The count includes each attempt: the first one, a retry and a failed start.
A start that continues after an interruption is the same attempt, because it started only one time.

A start can stop between the decision to start and the first turn.
The attempt record lets the controller find the workspace or put the task back in the task queue.
A retry replaces the workspace.
A removal record lets the controller finish the removal after a restart without two workspaces for the same task.

There is one exception. If the snapshot of the old workspace fails or is incomplete, a removal can delete work.
The old workspace then stays until a person repairs the cause or gives a loss confirmation.
The task does not wait for this person, and the replacement starts in a new workspace.
The controller stops the containers of the old workspace, and its volumes keep the work.
The person and the orchestrator learn what the snapshot does not contain.
A later removal of the old workspace needs the loss confirmation of SNP-18 or SNP-19 of Snapshot.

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
A host that never answers gives no such fact. A person can confirm that this host is lost, and the agent then has no place.

A model service processes requests from the harness.
At a usage limit, the service refuses more requests and can give a time for access to start again.
This time can change.
Continuation uses the local work, which includes commits and edits outside commits.
The harness usually still operates in the workspace, thus the task continues there with one message.
Such a message is not a new start and costs no attempt.
The goal of the person already permits the work, thus the continuation needs no second approval.
If the end time is not known, limit tries find the end of the limit. Refer to USG-45 to USG-47 of Usage.
The agent keeps its place during the limit, because its containers still use memory.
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
The result must come from a test run on exactly this commit, without other changes in the files.
If the candidate has no result, the controller starts the test command itself and sends the result later.
This also applies if `mindhead accept` made the merge, because the merge makes a new candidate.
The orchestrator then sends the command again.

A candidate without a passed result can contain a defect that no agent saw.
A person can still have a good reason to accept it, for example a test that needs a device.
The test exception records this decision for one candidate. A later candidate needs its own result.
Only a merge has a candidate. AGC-29 of Agent command gives the acceptance without a merge.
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
- **SUP-43** The controller must count a start that continues after an interruption as the same attempt.
- **SUP-13** The controller must record each workspace removal for a retry before removal starts.
- **SUP-14** After a restart, the controller must continue incomplete removals for retries before it starts a replacement, except under SUP-40.
- **SUP-40** If a task snapshot fails or is incomplete, the controller must start the replacement in a new workspace.
- **SUP-57** If the snapshot of a task workspace fails or is incomplete, the controller must keep the old workspace.
- **SUP-41** After such a snapshot, the controller must tell the person and the orchestrator the cause and each omitted item.
- **SUP-42** Before a replacement under SUP-40 starts, the controller must request a stop of the old workspace and keep its volumes.
- **SUP-15** The controller must count each attempt against the start limit until the person renews the limit.
- **SUP-44** The controller must use a start limit of 30 attempts for each authorization by the person.
- **SUP-45** The controller must refuse a renewal of the start limit from an agent or an orchestrator.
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
- **SUP-46** If the state of a main container is not known, the controller must keep the place of its agent.
- **SUP-47** If a person confirms that a host is lost, the controller must release the places of its agents.
- **SUP-48** If a usage limit stops an agent, the controller must keep the place of the agent.
- **SUP-26** If an answer or message waits for delivery, the controller must not send a notice about an absent report.
- **SUP-27** If an agent waits for its background command, the controller must not send a notice about an unexplained stop.
- **SUP-28** For each unexplained stop without a report, the controller must send one notice to the orchestrator.
- **SUP-29** If a usage limit interrupts work, the controller must tell the orchestrator the end time or "not known".
- **SUP-30** When the end time changes or the limit ends, the controller must send the new status to the orchestrator.
- **SUP-31** When a usage limit ends, the controller must continue each interrupted task in the same workspace without an approval.
- **SUP-49** When a task continues after a usage limit, the controller must keep all local changes.
- **SUP-58** When a usage limit ends, the controller must continue an interrupted turn of the orchestrator with one message.
- **SUP-32** If the turn of the orchestrator fails, the controller must tell the person how to continue it.
- **SUP-33** After orchestrator recovery, the controller must send all news that waits for delivery without a new status request.

### Acceptance

- **SUP-34** For a merge, the controller must refuse acceptance unless the task head is an ancestor of the orchestrator branch head.
- **SUP-35** During an active task turn, the controller must refuse acceptance.
- **SUP-36** If a task has an open question or publication request, the controller must refuse acceptance.
- **SUP-37** If the project test command gives a result for the candidate, the controller must show that result before acceptance.
- **SUP-38** If the project has no test command, the controller must report the absence of a test result before acceptance.
- **SUP-50** If the project has a test command, the controller must refuse acceptance of a candidate without a passed result.
- **SUP-55** If the candidate has no result, the controller must start the test command in the workspace of the orchestrator.
- **SUP-56** When this test run ends, the controller must send its result to the orchestrator as Mindhead news.
- **SUP-51** If a person records a test exception for a candidate, the controller must accept this candidate without a passed result.
- **SUP-52** The controller must refuse a test exception from an agent, an orchestrator or an automatic operation.
- **SUP-53** The controller must keep each test exception with its candidate, its reason and its time in the task history.
- **SUP-54** If the controller cannot learn if there is a test command, it must refuse acceptance without a test exception.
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
| SUP-40, SUP-41, SUP-42, SUP-57 | Fill the volume of a task workspace so that its snapshot fails. Request a retry. The replacement starts in a new workspace. The old workspace stays with all its files, and its containers do not run. The person and the orchestrator each get one message with the cause. Repeat with an unreadable file in the workspace, which makes the snapshot incomplete. The result is the same, and each message names the file. |
| SUP-43 | Do the procedure for SUP-12. The number of attempts stays the same after each restart. |
| SUP-15 | Cause repeated start failures for one task. Restart the controller. The count equals the number of attempts. |
| SUP-44 | Do 30 attempts, with first starts, retries and failed starts. The controller refuses attempt 31. Renew the limit. The controller permits 30 more attempts. |
| SUP-45 | Request a renewal from the orchestrator and from a task agent at the start limit. The controller refuses the two requests, and the task waits. |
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
| SUP-46 | Disconnect the host of a task for 24 hours with all places in use. No other task starts in its place. |
| SUP-47 | Do the procedure for SUP-46. Confirm that the host is lost. The next eligible task starts. |
| SUP-48 | Stop an agent with a usage limit with all places in use. No other task starts in its place. |
| SUP-26 | Delay delivery of an answer after a turn. Repeat with a message. Neither delay causes a notice about an absent report. |
| SUP-27 | Run a background command with intervals of silence and output. The orchestrator receives no notice of an unexplained stop during the command. |
| SUP-28 | End a turn without a report or a reason to wait. Restart the controller. The orchestrator receives one notice in total. |
| SUP-29 | Cause a service refusal with an end time. Repeat without a time. The notices give the correct time and the words "not known". |
| SUP-30 | Supply an end time after a refusal. Change the time. Remove the limit. The orchestrator receives each update in sequence. |
| SUP-31, SUP-49 | Interrupt a task with a usage limit after a commit and a local edit. End the limit. The task continues in the same workspace without an action of a person. Both changes remain, and the number of attempts stays the same. |
| SUP-58 | Interrupt a turn of the orchestrator with a usage limit when no news waits. End the limit. The orchestrator gets one message and continues without an action of a person. |
| SUP-32 | Cause an orchestrator turn to fail. Follow the instructions in the notice to the person. The orchestrator can continue. |
| SUP-33 | Send two reports during a failed orchestrator turn. Restore the orchestrator. Both reports arrive without a status request. |
| SUP-34 | Request merge acceptance with a task commit outside the history of the orchestrator branch. The controller refuses. Repeat with a merged task head and with equal heads. With all other checks complete, the controller accepts both cases. |
| SUP-35 | Request acceptance during an active task command. The controller refuses. |
| SUP-36 | Request acceptance with an open question. Repeat with an open publication request. The controller refuses both requests. |
| SUP-37 | Run the project test command on the candidate. Request acceptance. The controller shows the actual result before acceptance. Repeat for success and failure. |
| SUP-38 | Remove the test command from a project that has no tests in its repository. Request acceptance. The controller tells that there is no test result, and then records `done`. |
| SUP-50 | Request acceptance without a test run. Repeat after a failed test run, after a passed test run for an earlier candidate, and after a passed test run with an uncommitted file. The controller refuses each request and gives the next step. |
| SUP-55, SUP-56 | Request acceptance of a candidate without a test run. The test command starts one time in the workspace of the orchestrator. The orchestrator gets the result as Mindhead news. Repeat the request after a passed result. The controller records `done`. |
| SUP-51, SUP-53 | Record a test exception with a reason. Request acceptance. The controller accepts the candidate, and the task history has the candidate, the reason and the time. Change the candidate. The controller refuses the new candidate. |
| SUP-52 | Send a test exception from the orchestrator and from a task agent. The controller refuses the two requests. |
| SUP-54 | Make the read of the test command fail. Request acceptance. The controller refuses it and gives the cause. |
| SUP-39 | Advance the task head during a merge. The agent command reports no acceptance. Merge the new head. Repeat the request. A success response follows the record of `done`. |
