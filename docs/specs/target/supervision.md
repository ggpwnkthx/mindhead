# Task supervision

Group: Target
Identifier: SUP

## 1. Purpose

The orchestrator needs to know which tasks need action.
The person needs to know when the orchestrator cannot continue.

## 2. Scope

This specification includes the task queue and the notices about tasks.
For the states of a workspace, for example `unreachable` and `stopping`, refer to `target/lifecycle.md`.
For the delivery of text to a terminal, refer to `as-built/delivery.md`.
For the instructions to the orchestrator, refer to `target/orchestrator-guide.md`.
For the snapshot before a removal, refer to `target/snapshot.md`.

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

## 4. Requirements

### Goals and tasks

- **SUP-1** The controller must keep each active goal outside the conversation.
- **SUP-2** After the loss of a conversation, the controller must give the orchestrator each active goal with its tasks.
- **SUP-3** The controller must let the orchestrator change the instructions and dependencies of a task in the task queue.
- **SUP-4** The controller must refuse a dependency on an unknown task or a dropped task.
- **SUP-5** The controller must refuse each change that creates a dependency cycle.
- **SUP-6** Until all dependencies have the status `done`, the controller must not start the dependent task.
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
- **SUP-18** At the start limit, the controller must continue to send task news to the orchestrator.

### News and interruptions

- **SUP-19** Without a request, the controller must send each task question and report to the orchestrator.
- **SUP-20** The controller must include the current board with each batch of task news.
- **SUP-21** For each item that still needs orchestrator action after a turn, the controller must send exactly one reminder.
- **SUP-22** If the workspace of a task is `unreachable`, the controller must show this state on the board.
- **SUP-23** Each time the workspace of a task becomes `unreachable`, the controller must tell the orchestrator the name of the task.
- **SUP-24** If the workspace of a task is `unreachable`, the window must show the task on the needs list.
- **SUP-25** When transition T8 of `target/lifecycle.md` occurs, the controller must release the place of the agent.
- **SUP-26** If an answer or message waits for delivery, the controller must not send a notice about an absent report.
- **SUP-27** If an agent waits for its background command, the controller must not send a notice about an unexplained stop.
- **SUP-28** For each unexplained stop without a report, the controller must send one notice to the orchestrator.
- **SUP-29** If a usage limit interrupts work, the controller must tell the orchestrator when it ends, or that this is unknown.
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

## 5. Verification

| Requirement | Procedure |
| --- | --- |
| SUP-1 | Remove the conversation after two goals. Compare both records with the original text. |
| SUP-2 | Start a new conversation. Examine the task names under each goal. |
| SUP-3 | Change the instructions and the dependencies before a start. Examine the new start order and instructions. |
| SUP-4 | Try each case on a new task and on an edit. |
| SUP-5 | Try a cycle of two tasks and a cycle of three tasks. Make sure that the task queue did not change. |
| SUP-6 | Complete only one of two dependencies. Make sure that the task stays in the task queue. |
| SUP-7 | Drop a dependency of two tasks. Make sure that the notice has the two names. |
| SUP-8 | Drop a task. Plan a replacement with the original name. |
| SUP-9 | Complete the replacement. Make sure that the dependent task still waits. |
| SUP-10 | Give two tasks two places. Make sure that their turns occur at the same time. |
| SUP-11 | Interrupt the creation of a workspace at its start. Read the record after a restart. |
| SUP-12 | Interrupt a start before and after workspace creation. Look for duplicate agents. |
| SUP-13 | Interrupt the retry at the removal. Examine the record after a restart. |
| SUP-14 | Interrupt the removal. Compare the times of removal and replacement after a restart. |
| SUP-15 | Retry one task after failures. Start the controller again. Compare the count with the attempt history. |
| SUP-16 | Request more retries than the start limit permits. Renew the limit. Examine the next start. |
| SUP-17 | Reach the start limit when the board is not visible. Examine the notice. |
| SUP-18 | Send a question at the start limit. Make sure that the orchestrator gets it before the renewal. |
| SUP-19 | Send a question and a report without a status request. Make sure that the orchestrator gets them. |
| SUP-20 | Change the task queue before the controller sends the news. Compare the notice with the board. |
| SUP-21 | Leave a report without action for three turns. Count the reminders. |
| SUP-22 | Disconnect the host, then the container. Make sure that the board does not show active work. |
| SUP-23 | Disconnect two times with a recovery between the failures. Make sure that there are two notices. |
| SUP-24 | Disconnect an agent with an open question. Examine the needs list until the recovery. |
| SUP-25 | Remove the container with no free places. Make sure that the next task starts. |
| SUP-26 | Delay an answer, then a message, after a turn. Look for false notices. |
| SUP-27 | During one command, make periods with output and periods without output. Count the false notices. |
| SUP-28 | End a turn without a report. Examine the notice count across a restart. |
| SUP-29 | Cause a refusal with an end time and one without an end time. Compare the notices. |
| SUP-30 | Supply a time after a refusal. Change it. Remove the limit. Examine each notice. |
| SUP-31 | Continue a task after a refusal. Compare the commits and uncommitted files. |
| SUP-32 | Cause a turn failure. Do the recovery instructions in the notice. |
| SUP-33 | Send reports during a failure. Let the orchestrator continue. Make sure that it gets the reports. |
| SUP-34 | Try acceptance before and after a merge. Repeat with identical heads. |
| SUP-35 | Request acceptance during a command. |
| SUP-36 | Request acceptance with an open question, then with an open publication request. |
| SUP-37 | Compare the result with the command output for the candidate. |
| SUP-38 | Change the candidate after a successful test. Examine the status. |
| SUP-39 | Add a commit to the task branch during a merge. Compare the final response with the board. |

## 6. Present behavior

- `src/core/orchestrators.ts:297-302` restricts dependencies to earlier tasks. It also keeps the names of dropped tasks from new tasks.
  The controller refuses retries for tasks in the task queue at `src/core/orchestrators.ts:501`. The advice at `src/core/orchestrators.ts:936` gives no way to edit a blocked task.
- `src/core/orchestrators.ts:540-542` records workspaces for removal. Lines 575–580 continue the removal. Lines 640–645 recover starts that lines 963–965 record.
- `src/core/orchestrators.ts:1108-1113` adds the board to news. Lines 817–827 track reminders.
  Lines 733 and 948 do not send the notice for an unreachable workspace but still count the task.
  `src/web/attention.ts:46` omits it from the needs list.
- `src/core/controller.ts:386-393` records the answer before delivery. `src/core/orchestrators.ts:389` clears the notice record on a message.
  Lines 723 and 753–754 can report a stop before delivery or during a command after a change of idle time.
- `src/core/orchestrators.ts:53` sets a limit of 30 starts. Line 950 counts tasks with start times. Line 509 clears the time on retry.
  Thus the count can stay below the limit after 40 attempts on one task.
  Line 957 pauses the project. `src/web/attention.ts:52` lists the pause for a live orchestrator.
  The pause itself sends no direct notice at `src/core/orchestrators.ts:143-145`.
- `src/core/messenger.ts:64` blocks news during the pause. `src/core/workspaces.ts:173-175` also blocks news if a failed turn leaves the orchestrator in `waiting`.
- `src/core/orchestrators.ts:742-745` includes a known end time but does not send changes for the same idle period.
  Lines 509–516 remove the workspace on retry.
- `src/core/orchestrators.ts:421-446` examines publication requests and ancestry for a merge.
  It does not examine active turns and questions. It also does not examine the project test command at `src/core/workspaces.ts:1319`.
  `src/guest/cli.ts:412-413` claims success without the second decision.
- `src/core/orchestrators.ts:183-201` directs goals to one project workspace with one branch and conversation.
  The initial prompt can contain a goal. Line 1185 gives no goal after conversation loss.

## 7. Open items

- Keep 30 starts per authorization or set a different limit? We recommend 30 until attempt counts give better data.
- Keep the place when the loss of a host is not certain, or release it after a delay? We recommend to keep it, to prevent too much parallel work.
- Continue automatically after a usage limit, or wait for approval? We recommend to continue automatically with the original authorization.
- Block acceptance after absent or failed tests, or permit an exception? We recommend a block with exceptions that the person records.
- Keep one orchestrator per project or give independent goals separate orchestrators with separate branches and conversations?
  We recommend separation to prevent interference between goals.
