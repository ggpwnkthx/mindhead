# Task supervision

Group: Target
Identifier: SUP

## 1. Purpose

The orchestrator needs to know which tasks need action.
The person needs to know when the orchestrator cannot continue.

## 2. Scope

This specification covers the task queue and notices about tasks.
See `lifecycle.md` for workspace states.
See `../as-built/delivery.md` for text delivery to a terminal.
See `orchestrator-guide.md` for instructions to the orchestrator.

## 3. Terms

- Goal — The result that the person wants for a project.
- Orchestrator — The agent that plans and checks the work for a goal.
- Task — A unit of work for an agent.
- Dependency — A task that must finish before another task can start.
- Queue — The tasks that await a start.
- Attempt — One start of an agent for a task, even if the start fails.
- Place — Capacity for one agent under the parallel task limit.
- Workspace — The environment of an agent in a container on a host.
- Turn — The work of an agent in response to input.
- Unexplained stop — The end of a turn when the agent awaits neither input nor a command result.
- Board — The list of open tasks and their status.
- Needs list — The list of items that need action from the person.
- Report — The account of the result from an agent.
- Head — The commit at the tip of a Git branch.
- Acceptance — The decision to mark a task as `done`.
- Candidate — The exact revision that the orchestrator proposes for acceptance after a merge.
- Usage limit — A restriction that causes a service to refuse further requests.

## 4. Requirements

### Goals and tasks

- SUP-1 Mindhead must keep each active goal outside the conversation.
- SUP-2 After the loss of a conversation, Mindhead must give the orchestrator each active goal with its tasks.
- SUP-3 Mindhead must let the orchestrator change the instructions and dependencies of a task in the queue.
- SUP-4 Mindhead must reject a dependency on an unknown task or a dropped task.
- SUP-5 Mindhead must reject each change that creates a dependency cycle.
- SUP-6 Until all dependencies have the status `done`, Mindhead must not start the dependent task.
- SUP-7 If the orchestrator or person drops a dependency, Mindhead must tell the orchestrator which tasks it blocks.
- SUP-8 Mindhead must let the orchestrator replace a dropped dependency under the same name.
- SUP-9 Mindhead must keep old dependencies separate from replacements until the orchestrator changes the links.
- SUP-10 If capacity and limits permit, Mindhead must start independent tasks in parallel without another request.

### Attempts and limits

- SUP-11 Mindhead must record each attempt in permanent storage before the start of workspace creation.
- SUP-12 After a restart, Mindhead must recover each incomplete start through its workspace or the queue.
- SUP-13 Mindhead must record each workspace removal for a retry before removal starts.
- SUP-14 After a restart, Mindhead must resume incomplete removals for retries before replacement starts.
- SUP-15 Mindhead must count each attempt against the start limit until the person renews the limit.
- SUP-16 At the start limit, Mindhead must prevent further starts until the person renews the limit.
- SUP-17 At the start limit, Mindhead must notify the person of the count and the procedure for renewal.
- SUP-18 At the start limit, Mindhead must continue to send task news to the orchestrator.

### News and interruptions

- SUP-19 Without a request, Mindhead must send each task question and report to the orchestrator.
- SUP-20 Mindhead must include the current board with each batch of task news.
- SUP-21 For each item that still needs orchestrator action after a turn, Mindhead must send exactly one reminder.
- SUP-22 If a task loses contact with its host or container, Mindhead must show the loss on the board.
- SUP-23 For each loss of contact, Mindhead must tell the orchestrator which task lost contact.
- SUP-24 During a loss of contact, Mindhead must show the task on the needs list.
- SUP-25 After confirmation of container loss, Mindhead must release the place of the agent.
- SUP-26 If an answer or message awaits delivery, Mindhead must suppress notices that the previous turn lacks a report.
- SUP-27 If an agent waits for its background command, Mindhead must suppress notices that the agent stopped without a report.
- SUP-28 For each unexplained stop without a report, Mindhead must send one notice to the orchestrator.
- SUP-29 If a usage limit interrupts work, Mindhead must tell the orchestrator the end time or state that it is unknown.
- SUP-30 When the end time changes or the limit ends, Mindhead must send the new status to the orchestrator.
- SUP-31 After a usage limit interrupts work, Mindhead must let the orchestrator resume the task with all local changes intact.
- SUP-32 If the turn of the orchestrator fails, Mindhead must tell the person how to resume it.
- SUP-33 After orchestrator recovery, Mindhead must send all news that awaits delivery without a new status request.

### Acceptance

- SUP-34 For a merge, Mindhead must refuse acceptance unless the task head is an ancestor of the orchestrator branch head.
- SUP-35 During an active task turn, Mindhead must refuse acceptance.
- SUP-36 If a task has an open question or publication request, Mindhead must refuse acceptance.
- SUP-37 If the project test command gives a result for the candidate, Mindhead must show that result before acceptance.
- SUP-38 If the project test command gives no result for the candidate, Mindhead must report this fact before acceptance.
- SUP-39 Mindhead must report acceptance only after it records the task as `done`.

## 5. Verification

- SUP-1 Remove the conversation after two goals. Compare both records with the original text.
- SUP-2 Start a new conversation. Check the task names under each goal.
- SUP-3 Change both before a start. Check the new start order and instructions.
- SUP-4 Try each case on a new task and on an edit.
- SUP-5 Try a direct cycle and a cycle through three tasks. Check the original queue.
- SUP-6 Complete only one of two dependencies. Check the queue.
- SUP-7 Drop a dependency of two tasks. Check both names in the notice.
- SUP-8 Drop a task. Plan a replacement with the original name.
- SUP-9 Complete the replacement. Check that the dependent task still waits.
- SUP-10 Give two tasks two places. Check that their turns overlap.
- SUP-11 Interrupt creation at entry. Read the record after a restart.
- SUP-12 Interrupt a start before and after workspace creation. Check for duplicate agents.
- SUP-13 Interrupt the retry at removal. Check the record after a restart.
- SUP-14 Interrupt removal. Compare the times of removal and replacement after a restart.
- SUP-15 Retry one task after failures. Restart Mindhead. Compare the count with the attempt history.
- SUP-16 Request more retries than the limit permits. Renew the limit. Check the next start.
- SUP-17 Reach the limit without the board on display. Check the notice.
- SUP-18 Send a question at the limit. Check receipt before renewal.
- SUP-19 Submit both items without a status request. Check receipt.
- SUP-20 Change the queue before dispatch. Compare the notice with the board.
- SUP-21 Leave a report without action for three turns. Count reminders.
- SUP-22 Disconnect each in turn. Check that the board no longer indicates active work.
- SUP-23 Disconnect twice with a recovery between failures. Check both notices.
- SUP-24 Disconnect an agent with an open question. Check the list until recovery.
- SUP-25 Remove the container with no free places. Check that the next task starts.
- SUP-26 Delay each type of input after a turn. Check for false notices.
- SUP-27 Alternate activity and silence during one command. Count false notices.
- SUP-28 End a turn without a report. Check the notice count across a restart.
- SUP-29 Simulate a refusal with and without an end time. Compare notices.
- SUP-30 Supply a time after a refusal. Change it. Remove the limit. Check each notice.
- SUP-31 Resume after a refusal. Compare commits and uncommitted files.
- SUP-32 Force a turn failure. Follow the recovery instructions in the notice.
- SUP-33 Submit reports during a failure. Resume the orchestrator. Check receipt.
- SUP-34 Try acceptance before and after a merge. Repeat with identical heads.
- SUP-35 Request acceptance during a command.
- SUP-36 Try each open item separately.
- SUP-37 Compare the result with the command output for the candidate.
- SUP-38 Change the candidate after a successful test. Check the status.
- SUP-39 Advance the task head during a merge. Compare the final response with the board.

## 6. Present behavior

- `src/core/orchestrators.ts:297-302` restricts dependencies to earlier tasks. It reserves even the names of dropped tasks.
  Mindhead refuses retries for tasks in the queue at `src/core/orchestrators.ts:501`. The advice at `src/core/orchestrators.ts:936` gives no way to edit a blocked task.
- `src/core/orchestrators.ts:540-542` records workspaces for removal. Lines 575–580 resume removal. Lines 640–645 recover starts that lines 963–965 record.
- `src/core/orchestrators.ts:1108-1113` adds the board to news. Lines 817–827 track reminders.
  Lines 733 and 948 skip the notice for an unreachable workspace but still count the task.
  `src/web/attention.ts:46` omits it from the needs list.
- `src/core/controller.ts:386-393` records the answer before delivery. `src/core/orchestrators.ts:389` clears the notice record on a message.
  Lines 723 and 753–754 can report a stop before delivery or during a command after a change of idle time.
- `src/core/orchestrators.ts:53` sets a limit of 30 starts. Line 950 counts tasks with start times. Line 509 clears the time on retry.
  Thus 40 attempts on one task can escape the limit.
  Line 957 pauses the project. `src/web/attention.ts:52` lists the pause for a live orchestrator.
  The pause itself sends no direct notice at `src/core/orchestrators.ts:143-145`.
- `src/core/messenger.ts:64` blocks news during the pause. `src/core/workspaces.ts:173-175` also blocks news if a failed turn leaves the orchestrator in `waiting`.
- `src/core/orchestrators.ts:742-745` includes a known end time but suppresses updates for the same idle period.
  Lines 509–516 remove the workspace on retry.
- `src/core/orchestrators.ts:421-446` checks publication requests and ancestry for a merge.
  It ignores active turns and questions. It also ignores the project test command at `src/core/workspaces.ts:1319`.
  `src/guest/cli.ts:412-413` claims success without the second decision.
- `src/core/orchestrators.ts:183-201` directs goals to one project workspace with one branch and conversation.
  The initial prompt can contain a goal. Line 1185 gives no goal after conversation loss.

## 7. Open items

- Keep 30 starts per authorization or set a different limit? We recommend 30 until attempt counts give better data.
- Reserve a place during uncertain host loss or release it after a delay? We recommend reservation to prevent excess parallel work.
- Resume automatically after a usage limit or wait for approval? We recommend automatic resumption under the original authorization.
- Block acceptance after absent or failed tests or permit an explicit exception? We recommend a block with exceptions that the person records.
- Keep one orchestrator per project or give independent goals separate orchestrators with separate branches and conversations?
  We recommend separation to prevent interference between goals.
