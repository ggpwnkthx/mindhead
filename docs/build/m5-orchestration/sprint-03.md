# M5-S3 News and interruptions

Milestone: M5 orchestration
Sprint: M5-S3
Depends on: M5-S2
Requirements: CLI 56-62; SUP 19-33, 46-49, 58
Specifications: docs/specs/interfaces/command-line.md, docs/specs/orchestration/supervision.md
Tasks: 13
New dependencies: none

## Goal

The orchestrator gets each question, report and problem of its tasks one time, with the present board.
A lost host, a stop, a usage limit and a failed turn have one known effect on places and tasks.
A person sees and makes each open decision from the command line.

## Prerequisites

M5-S2 is complete: `mindhead orchestrate` starts an orchestrator, and `src/controller/supervision/` has the task queue and the board.
The cards name code of earlier sprints by its requirement:
`bun run trace <ID>` prints the test of that requirement, and the source file is adjacent to the test.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
python3 docs/build/tools/plan.py next
```

Expected: exit code 0; `true`; the line `TASK M5-S3-T01 ...`.

## Deliveries

- D1: The orchestrator gets each question, report and problem one time, as marked data with the board (M5-S3-T01, M5-S3-T02, M5-S3-T03, M5-S3-T04, M5-S3-T06).
- D2: After an interruption, places, tasks and the orchestrator have the state that a fact shows (M5-S3-T04, M5-S3-T05, M5-S3-T07, M5-S3-T08).
- D3: A usage limit costs no attempt and no work (M5-S3-T05, M5-S3-T06, M5-S3-T07).
- D4: A person makes each decision of CLI-56 to CLI-62 from the command line (M5-S3-T09, M5-S3-T10, M5-S3-T11, M5-S3-T12).
- D5: One script shows news and interruptions with real workspaces (M5-S3-T13).

## Tasks

### M5-S3-T01 Send each batch of news with the present board

- Size: medium
- Depends on: none
- Implements: SUP-19, SUP-20
- Read: docs/specs/orchestration/supervision.md section 4 "The board and Mindhead news"; docs/specs/agents/delivery.md requirements DLV-28 to DLV-37; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/news.ts`; change the function that forms a batch of news (`bun run trace DLV-29`); change `src/controller/agent-command/questions.ts`; change `src/controller/agent-command/reports.ts`; change `src/testing/agent-bench.ts`; create `src/controller/supervision/news.test.ts`

**Goal.** A question or a report of a task starts a turn of the orchestrator without a request, and the message has the board of that moment.

**Steps**
1. In `news.ts`, export `type NewsItem = { key: string; kind: "question" | "report" | "problem" | "limit" | "dropped" | "reminder" | "delay" | "tests"; taskId?: string; text: string; quote?: OutsideText }` and `postNews(ctx: AgentCommandContext, projectId: string, item: NewsItem): Promise<Outcome<true>>`. It sends with `ctx.news.send(workspaceId, key, text, quote)` to the orchestrator of the project.
2. Without an orchestrator, `postNews` keeps the item in the store for the next orchestrator of the project.
3. In `askQuestion`, post one item with the key of the question if the receiver is an orchestrator: `Question <id> of <task>:`, the quote, and the command `mindhead answer <task> "<text>"`.
4. In `recordReport`, use `postNews` with the kind `report` in place of the direct call, with the same key.
5. In the function that forms a batch, add one hook `batchEnd(workspaceId): Promise<string>`. For an orchestrator it returns `Board:` and `renderBoard(await readBoard(...), { now: false, wide: false })` of `src/controller/supervision/board.ts`. Call it at the first try of the delivery, not when an item arrives.
6. A retry of the same batch keeps its text (DLV-30). If `readBoard` does not give `success`, the batch has `The board is not known. Run mindhead ls.` in place of the board.
7. Add `deliveredNews(workspace: string): string[]` to the bench: the text of each batch that the terminal got.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-19: a question and a report arrive without a request` | `src/controller/supervision/news.test.ts` | `ask` in `api-1` and `report` in a second task. `lead-shop` is idle. The delivered batches have the two texts as quotes with the names of the tasks. |
| `SUP-20: the board has the state at the moment of the delivery` | same | A report waits. Then a new task is planned. The batch has the new task on its board. |
| `SUP-20: a board that cannot be read is not an empty board` | same | `readBoard` gives `unknown`. The batch has the item and the sentence about the board. |
| `SUP-19: a repeat of the event gives one message` | same | The same report record goes to `postNews` two times, with a restart between. One batch has it. |

**Acceptance**

```sh
bun test src/controller/supervision/news.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each item for an orchestrator goes through `postNews`.
- [ ] The board text comes from `renderBoard` and from no second function.

**Common mistakes.** Do not put the text of an agent into `text`. It goes into `quote`, so that each line gets `> `.

### M5-S3-T02 Send one reminder for an item without action

- Size: medium
- Depends on: M5-S3-T01
- Implements: SUP-21
- Read: docs/specs/orchestration/supervision.md section 4 "The board and Mindhead news"; docs/specs/orchestration/orchestrator-guide.md section 4 "Decisions after a notice"
- Files: create `src/controller/supervision/reminders.ts`; change `src/controller/supervision/news.ts`; create `src/controller/supervision/reminders.test.ts`

**Goal.** The orchestrator gets exactly one reminder for each question or report that still needs its action after a turn.

**Steps**
1. In `reminders.ts`, export `openItems(ctx, projectId): Outcome<{ key: string; taskId: string; kind: "question" | "report"; since: number }[]>`. A question is open without an answer. A report is open until the task is `done` or `dropped`, has a new attempt, or gets a text through `mindhead send` after the report.
2. Export `afterOrchestratorTurn(ctx, projectId, turn: number): Promise<void>`. The end of a turn comes from the event of the agent status (`bun run trace AST-5`). It posts one item of the kind `reminder` for each open item that the orchestrator got before this turn started.
3. Record in the store for each open item that its reminder exists, in the same transaction as the news message. The key is `reminder:<key of the item>`.
4. One batch holds all reminders of one turn. The text names the task, the kind and the command for the action: `mindhead answer`, `mindhead accept`, `mindhead send` or `mindhead retry`.
5. Do not post a reminder if the turn of the orchestrator failed or if its state is `limited`.
6. Export `checkDelays(ctx, projectId)`. For a task with `--expect`, post one item of the kind `delay` when its attempt is `working` for longer than the estimate, with `mindhead read <name>` as the next step. The key has the attempt number. Call it from the periodic task of the controller.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-21: two reports without action give one reminder each` | `src/controller/supervision/reminders.test.ts` | Two reports arrive. The orchestrator ends three turns without an action. The batches have exactly one reminder for each report. |
| `SUP-21: an action ends the need for a reminder` | same | One question gets an answer during the turn. There is no reminder for it. |
| `SUP-21: a restart does not repeat a reminder` | same | A restart between turn 1 and turn 2 gives no second reminder. |
| `SUP-20: a delay notice comes one time with the board` | same | A task with `--expect 20m` works for 21 and then 60 minutes of the clock. One batch has the notice and the board. |

**Acceptance**

```sh
bun test src/controller/supervision/reminders.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The reminder mark is in the store.
- [ ] `checkDelays` changes no task and stops no agent.

### M5-S3-T03 Tell the orchestrator about unexplained stops only

- Size: medium
- Depends on: M5-S3-T02
- Implements: SUP-26, SUP-27, SUP-28
- Read: docs/specs/orchestration/supervision.md section 4 "The board and Mindhead news"; docs/specs/agents/agent-status.md section 4.3, paragraph "Work after a turn", and table 4; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/unexplained-stops.ts`; change `src/controller/supervision/reminders.ts`; change the source file of AST-44; create `src/controller/supervision/unexplained-stops.test.ts`

**Goal.** An agent that ends its turn without a report and without a reason to wait gives one notice, and an agent with a reason gives none.

**Steps**
1. In `unexplained-stops.ts`, export `reasonToWait(ctx, taskId): Promise<Outcome<"question" | "publication" | "message_waits" | "background_command" | "limited" | "failed" | "report" | "none">>`.
2. `report`: a Report record of this attempt that is newer than the start of the turn. `question` and `publication`: an open record of this workspace. `message_waits`: an entry of its message queue, an answer or a news message without a confirmed delivery.
3. `background_command`: the agent status has the state `idle` with a number of commands in the background above 0. `limited` and `failed` come from the agent state, and other tasks tell about them.
4. Export `afterTaskTurn(ctx, taskId, turn: number)`. For `none`, post one item of the kind `problem` with the key `stop:<attempt>:<turn>`: `<task> ended its turn without a report.`, with `mindhead read <task>` and `mindhead send <task>` as the next steps.
5. If `reasonToWait` gives `unknown`, or the agent state is `unknown`, post nothing and examine again at the next status event.
6. When the last background command ends and no new turn starts in 60 seconds, examine the turn again.
7. Write the examined turn into the store, so that a restart does not post a second notice.
8. The news for the states `waiting`, `signed-out`, `failed`, `exited` and `unknown` (`bun run trace AST-44`) now also goes through `postNews` with the kind `problem`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-28: a stop without a report gives one notice, also after a restart` | `src/controller/supervision/unexplained-stops.test.ts` | The agent of `api` ends its turn. After a restart and two more status events, the batches have one notice in total. |
| `SUP-26: an answer or a message that waits prevents the notice` | same | The delivery of an answer waits after the turn, and in a second case a message of the queue waits. There is no notice. |
| `SUP-27: a background command prevents the notice` | same | The status is `idle` with 1 command for 30 minutes with and without output. There is no notice. After the end of the command and 60 seconds, there is one. |
| `SUP-28: a state that is not known gives no notice` | same | The state is `unknown`. There is no notice until a known state shows the stop. |
| `AST-44: each other state with news gives one message` | same | The states `waiting`, `signed-out`, `failed`, `exited` and `unknown` for its limit each give one batch entry with the name `api`. |

**Acceptance**

```sh
bun test src/controller/supervision/unexplained-stops.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code of this file reads screen text or the time without output.

**Common mistakes.** Silence is not a stop. Only the end of a turn starts the examination.

### M5-S3-T04 Show unreachable tasks and tell each loss of contact

- Size: medium
- Depends on: M5-S3-T01
- Implements: SUP-22, SUP-23, SUP-24
- Read: docs/specs/orchestration/supervision.md section 4 "Interruptions"; docs/specs/window/navigation.md requirements NAV-11 to NAV-13 and NAV-50; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/contact.ts`; change `src/controller/supervision/board.ts`; change the function of the needs list (`bun run trace NAV-13`); create `src/controller/supervision/unreachable.test.ts`; create `src/window/navigation/unreachable-task.test.tsx`

**Goal.** The orchestrator and the person see that Mindhead has no contact with a task, for each loss one time.

**Steps**
1. The shown state comes from the lifecycle (`bun run trace LFC-7`). It is `unreachable` if the host does not answer or the link of the supervisor is down.
2. In `contact.ts`, export `onShownStateChange(ctx, workspaceId, from: string, to: string)`. The controller calls it at each change of the shown state.
3. For a change to `unreachable` of a workspace with a `started` task, post one item of the kind `problem` with the key `unreachable:<workspace>:<number of the loss>`. The number is a counter in the task record that grows with each loss.
4. The text is `Mindhead has no contact with <task>. Its agent can continue to work.` and the cause. The next step is to continue with other tasks and not to retry.
5. `readBoard` puts `unreachable` into `shownState`, and `renderBoard` prints it in the place of the agent state.
6. The needs list has one entry for the task until the contact is back. For a lost host, one entry has the names of all its tasks (NAV-13).
7. In the window test, give the page a state object with this entry and look for the name of the task.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-22: the board shows unreachable for a lost host and for a lost link` | `src/controller/supervision/unreachable.test.ts` | The host does not answer; in a second case only the link is down. The row of `api` has `unreachable` in the two cases. |
| `SUP-23: each loss gives one notice` | same | Two losses with a recovery between give two items with the name `api`. Three failed host checks in one loss give one. |
| `SUP-24: the needs list has the task until the recovery` | same | The entry appears at the loss and is absent after the recovery. |
| `SUP-24: the Inbox shows the task` | `src/window/navigation/unreachable-task.test.tsx` | With the entry in the state, the Inbox shows `api` and the cause. Without it, the Inbox does not show the task. |

**Acceptance**

```sh
bun test src/controller/supervision/unreachable.test.ts
bun test src/window/navigation/unreachable-task.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `contact.ts` changes no task status and starts no retry.

**Out of scope.** The place of an unreachable task (T05).

### M5-S3-T05 Keep or release places for interrupted agents

- Size: small
- Depends on: M5-S3-T04
- Implements: SUP-25, SUP-46, SUP-47, SUP-48
- Read: docs/specs/orchestration/supervision.md section 4 "Interruptions"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: change `src/controller/supervision/places.ts`; change `src/controller/supervision/contact.ts`; create `src/controller/supervision/places-interruptions.test.ts`

**Goal.** A place becomes free only with a fact: the engine shows a stop, or a person confirms that the host is lost.

**Steps**
1. `usedPlaces(ctx, projectId)` of `src/controller/supervision/places.ts` counts each `started` task. Release a place only if the stored state of the workspace is `stopped` or `error`, or if its record is absent and a removal record exists.
2. A shown state `unreachable`, an engine answer `unknown` and an absent answer keep the place, without a time limit (SUP-46).
3. An agent in the state `limited` keeps its place (SUP-48).
4. When the lifecycle changes `running` to `stopped` (`bun run trace LFC-31`), post one item of the kind `problem` with the way the container ended, and call `onSupervisionEvent(ctx, projectId)` of `src/controller/supervision/task-queue.ts`.
5. When a person confirms the loss of a host (`bun run trace HST-64`), end the attempt of each of its tasks, set the task to `planned` with the hold cause `host_lost`, post one item with the task names and the saved work, and call `onSupervisionEvent`.
6. A task with the hold `host_lost` starts again only after `mindhead retry`, because its host is absent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-25: a stop that the engine confirms releases the place` | `src/controller/supervision/places-interruptions.test.ts` | With all places in use, the container of `api` ends with code 137. The next planned task starts. |
| `SUP-46: a host without an answer keeps the place for 24 hours` | same | The host does not answer and the clock moves 24 hours. No other task starts. |
| `SUP-47: a host-loss confirmation releases the places` | same | After SUP-46, a person confirms the loss. The next planned task starts. |
| `SUP-48: a usage limit keeps the place` | same | The agent state is `limited`. No other task starts. |

**Acceptance**

```sh
bun test src/controller/supervision/places-interruptions.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `usedPlaces` has a `switch` with `assertNever` for the three results of the state read.

**Common mistakes.** Do not release a place after a time limit. No answer is not a stop.

### M5-S3-T06 Tell the orchestrator about a usage limit

- Size: medium
- Depends on: M5-S3-T01
- Implements: SUP-29, SUP-30
- Read: docs/specs/orchestration/supervision.md section 4 "Interruptions"; docs/specs/agents/usage.md section 4.4; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/usage-limits.ts`; change `src/testing/agent-bench.ts`; create `src/controller/supervision/usage-limits.test.ts`

**Goal.** The orchestrator knows which tasks a usage limit holds and when it ends, or that the time is not known.

**Steps**
1. In `usage-limits.ts`, export `type LimitEvent = { kind: "started" | "time_changed" | "ended"; provider: string; endsAt?: number }` and `interface LimitSource { subscribe(listener: (event: LimitEvent) => void): () => void; current(provider: string): { endsAt?: number } | undefined }`.
2. Export `agentStatusLimits(ctx): LimitSource`. It is a stand-in for the provider status of M5-S6. A state `limited` of an agent starts a limit of its provider. A new end time gives `time_changed`. The limit ends when its end time comes, or when an agent of the provider starts a turn.
3. Export `onLimitEvent(ctx, event: LimitEvent)`. For each project with a `started` task or an orchestrator that uses the provider, post one item of the kind `limit`.
4. The text of `started`: `<provider> refuses requests because of a usage limit. End: <time>.` or `End: not known.`, then the names of the interrupted tasks and `Do not retry these tasks. They continue in their workspaces.`
5. `time_changed` posts the new time and `ended` posts the end. The key has provider, kind and a number that grows, so that each change comes one time and in sequence.
6. Two agents with the same refusal give one `started`. Print a time in the time zone of the controller machine, with the date.
7. Add `limitAgent(workspace: string, endsAt?: number)` and `endLimit(provider: string)` to the bench, which send the status events.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-29: the notice has the end time or not known` | `src/controller/supervision/usage-limits.test.ts` | A refusal with an end time and one without give the correct time and the words `not known`. |
| `SUP-30: each change arrives in sequence` | same | A refusal without a time, then a time, then a different time, then the end. The items have this sequence, each one time. |
| `SUP-29: one limit of two agents gives one notice` | same | Two tasks of one provider become `limited`. One item names the two tasks. |
| `SUP-30: a restart repeats no notice` | same | A restart during the limit adds no item. |

**Acceptance**

```sh
bun test src/controller/supervision/usage-limits.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `onLimitEvent` depends only on `LimitSource`, so that M5-S6 can replace the source.

**Out of scope.** Limit tries, held tasks and the provider status (M5-S6).

**Common mistakes.** An absent end time is `not known`. Do not calculate one.

### M5-S3-T07 Continue interrupted agents when a limit ends

- Size: medium
- Depends on: M5-S3-T06
- Implements: SUP-31, SUP-49, SUP-58
- Read: docs/specs/orchestration/supervision.md section 4 "Interruptions"; docs/specs/agents/delivery.md section 4 "Delivery order and delays" and requirement DLV-45; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/continue-after-limit.ts`; change `src/controller/supervision/usage-limits.ts`; create `src/controller/supervision/continue-after-limit.test.ts`

**Goal.** A task and an orchestrator that a usage limit stopped continue in the same workspace, with one message and without an attempt.

**Steps**
1. In `continue-after-limit.ts`, export `continueAfterLimit(ctx, provider: string): Promise<void>`. `onLimitEvent` calls it for `ended`.
2. For each agent of the provider in the state `limited`, send one text with the automatic delivery that DLV-45 permits (`bun run trace DLV-45`). The key is `continue:<workspace>:<number of the limit>`.
3. The text for a task is `[Mindhead] The usage limit ended. Continue your task. Your files are unchanged.` For an orchestrator it is `[Mindhead] The usage limit ended. Continue your work.`
4. If news waits for the orchestrator, send this news in the same delivery. If no news waits, send the text alone (SUP-58).
5. Do not call `beginAttempt`, `retryTask` or a start of the workspace. If the workspace is `stopped`, do nothing: the place rules and the notice about the stop apply.
6. Before the message, do not change a file or a branch of the workspace (SUP-49).
7. A delivery with the result `unknown` stays as `maybe` in the message queue of the agent and is not repeated. Tell the orchestrator, or the person for an orchestrator.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-31 SUP-49: a task continues in the same workspace with its changes` | `src/controller/supervision/continue-after-limit.test.ts` | `api-1` has a commit and a changed file. The limit starts and ends. The agent gets one message, the commit and the file are the same, and the task has one attempt. |
| `SUP-58: an orchestrator without news gets one message` | same | The turn of `lead-shop` is interrupted and no news waits. After the end, one message arrives and a turn starts. |
| `SUP-58: news and the continuation go in one delivery` | same | One report waits. The terminal gets one input with the two texts. |
| `SUP-31: a delivery that is not known is not repeated` | same | The delivery gives `unknown`. There is one try and one notice. |

**Acceptance**

```sh
bun test src/controller/supervision/continue-after-limit.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `continue-after-limit.ts` imports nothing from `attempts.ts` and `retry.ts`.

**Out of scope.** One task before the others, and limit tries (USG-34, USG-44 to USG-47, M5-S6).

### M5-S3-T08 Recover an orchestrator after a failed turn

- Size: small
- Depends on: M5-S3-T03, M5-S3-T07
- Implements: SUP-32, SUP-33
- Read: docs/specs/orchestration/supervision.md section 4 "Interruptions"; docs/specs/window/navigation.md table 2, row "A failed turn of an orchestrator"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/failed-turn.ts`; change the function of the needs list; create `src/controller/supervision/failed-turn.test.ts`

**Goal.** The person learns how to continue an orchestrator whose turn failed, and no news is lost.

**Steps**
1. In `failed-turn.ts`, export `afterFailedTurn(ctx, projectId, cause: OutsideText)`. The agent state `failed` of an orchestrator starts it.
2. Call `ctx.person.tell` with the key `orchestrator-failed:<project>`, the cause as a quote, and the next step `mindhead send <workspace> "Continue."`, or `mindhead launch <workspace>` if the harness ended.
3. The needs list has the entry "A failed turn of an orchestrator" with the same next step. It ends when a turn of the orchestrator starts.
4. During `failed`, the news items stay in the store. Do not try an automatic delivery in this state.
5. When the state becomes `idle` or a turn ends, the usual delivery sends all items that wait in one batch with the present board.
6. Post no reminder and no unexplained stop for a failed turn.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-32: the next step of the notice continues the orchestrator` | `src/controller/supervision/failed-turn.test.ts` | The turn of `lead-shop` fails. The notice has the cause and a command. The test runs exactly this command with the CLI, and a new turn starts. |
| `SUP-33: the news of the failed time arrives after the recovery` | same | Two reports arrive during `failed`. After the recovery, one batch has the two reports and the board. |
| `SUP-32: one failure gives one notice` | same | Three status events with the same failure and a restart give one notice and one entry. |

**Acceptance**

```sh
bun test src/controller/supervision/failed-turn.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The entry of the needs list ends without an action of the person when a turn starts.

### M5-S3-T09 List the needs list and answer in the terminal

- Size: medium
- Depends on: M5-S3-T04, M5-S3-T08
- Implements: CLI-59
- Read: docs/specs/interfaces/command-line.md table 9; docs/specs/window/navigation.md table 2
- Files: create the CLI commands `inbox` and `answer` adjacent to the other command files of `src/cli/`; create `src/cli/inbox.test.ts`

**Goal.** A person sees the same open entries in the terminal as in the window and answers a question.

**Steps**
1. `mindhead inbox` reads the Inbox entries of the state (`bun run trace API-42`). It uses the entries as the server gives them and forms no second list.
2. Print for each entry: identifier, group, project, agent, age, cause and the command that ends it. The sequence is the one of NAV-14. With `--json`, print the objects.
3. Print words of an agent with the quote function of the CLI (`bun run trace CLI-50`).
4. With no entry, print `Nothing needs you.` If the state cannot be read, print the error and end with 1 or 2. Never print this sentence then.
5. `mindhead answer <entry> "<text>"` calls `inbox.answer`. The entry can be the full identifier or a start of it that only one entry has (CLI-1, CLI-2).
6. For an entry that is not a question, `answer` is refused and names the correct command, for example `mindhead approve <entry>`.
7. An entry that a different client ended gives the error `request-ended` with the recorded answer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-59: inbox has the same entries as the needs list of the window` | `src/cli/inbox.test.ts` | The test makes one entry of each type of table 2 that this version can make. The identifiers of `inbox --json` equal those of the state object that the window uses. |
| `CLI-59: a state that cannot be read is not an empty inbox` | same | The server ends during the call. The code is not 0 and the output has no `Nothing needs you.` |
| `AGC-15 CLI-59: answer gives the text to the agent` | same | `answer <entry> "3000"` for a question of an orchestrator. The question has the answer, the entry is absent, and a second `answer` is refused. |

**Acceptance**

```sh
bun test src/cli/inbox.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The CLI has no rule about which entries exist.

**Out of scope.** Entries of later sprints, for example a failed schedule run (M5-S11).

### M5-S3-T10 Approve or refuse an entry after its contents

- Size: medium
- Depends on: M5-S3-T09
- Implements: CLI-58, CLI-60
- Read: docs/specs/interfaces/command-line.md table 9 and section 4 "Confirmation and force"; docs/specs/workspaces/git-flow.md requirements GIT-33 to GIT-36; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create or change the CLI commands `approve` and `refuse` adjacent to the other command files of `src/cli/` (`bun run trace GIT-33`); create `src/cli/approve.test.ts`

**Goal.** A person decides about exactly the contents that the command line showed.

**Steps**
1. `mindhead approve <entry>` reads the entry and selects one of four forms by its type: publication request, public skill, external address, confirmation request. An unknown type is refused.
2. Publication request: print the branch, the destination, the title, each commit and each changed file. Then ask `Approve this publication? [y/N]`.
3. Send `inbox.publish` with the commit that the command printed. If the server gives `commit-changed`, print the new contents and ask again. Never send the new commit without a new answer.
4. External address: print the address and the project, then `inbox.address`. Confirmation request: print the operation, each object and each loss, then `inbox.confirm` with the effect identifier that the command read. `effect-changed` starts again.
5. Public skill: print the repository, the commit and the content revision that the entry has. Without the text and the files of SKL-22, refuse with `Open the entry in the window.` M5-S8 completes this form.
6. Without a terminal for the answer, print that the entry stays in the Inbox and end with 3 (CLI-53, table 11). Do not make a second entry for it. There is no option that answers in advance.
7. `mindhead refuse <entry> [--reason <text>]` sends the refusal without a question.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-58: approve shows the commits, the files, the branch and the title` | `src/cli/approve.test.ts` | A publication request of `api-1`. The output has the four items before the question. |
| `CLI-60: a new commit after the display is not published` | same | The test makes a new commit between the display and the answer `y`. The origin does not have it. The command shows the new commit and asks again. |
| `CLI-60: a changed effect needs a new answer` | same | The effect of a confirmation request changes before the answer. The operation does not run, and the new effect is on the screen. |
| `CLI-58: approve without a terminal does nothing` | same | Standard input is not a terminal. The code is 3, the request stays open and there is no new entry. |

**Acceptance**

```sh
bun test src/cli/approve.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The value that goes to the server comes from the same variable as the printed text.

**Out of scope.** The contents of a public skill (M5-S8).

### M5-S3-T11 Show the effect before a takeover or a lost host

- Size: medium
- Depends on: M5-S3-T09
- Implements: CLI-56, CLI-57
- Read: docs/specs/interfaces/command-line.md table 1, row `host lost`, and table 9, row `takeover`; docs/specs/controller/store.md requirements STO-48 to STO-53; docs/specs/workspaces/snapshot.md requirements SNP-58 to SNP-60
- Files: create or change the CLI commands `takeover` and `host lost` adjacent to the other command files of `src/cli/` (`bun run trace HST-63`, `bun run trace STO-52`); create `src/cli/takeover.test.ts`

**Goal.** A person sees each owner or each possible loss before the command changes something.

**Steps**
1. `mindhead takeover <workspace>` and `mindhead takeover --owner <identifier>` read the effect with `effect.get` for `workspace.takeover`.
2. Print for each workspace its name, its host, the present owner, and if this owner has a link now (STO-48). An owner that cannot be read shows as `not known`.
3. Ask `Take over <n> workspaces? [y/N]`. Only `y` sends `workspace.takeover` with the effect identifier. Print one result line for each workspace. If one failed, end with 1.
4. `mindhead host lost <host>` reads the effect with `effect.get` for `host.lost`. A host that is not `offline` gives the refusal of the server.
5. Print for each workspace: name, the last saved commit with its time or `no saved work`, the git reference, and the words that newer work is lost.
6. Ask for the name of the host as the answer. Only the exact name sends `host.lost` with `loss: true` and the effect identifier. Each other answer prints `Nothing changed.` and ends with 1.
7. Without a terminal, make a confirmation request with `confirmation.add` and end with 3 (CLI-53).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-57: takeover shows the owner and needs yes` | `src/cli/takeover.test.ts` | An adopted workspace of a second controller. The output has its owner. The answer `n` changes nothing. The answer `y` changes the owner. |
| `CLI-57: one failed takeover does not hide the others` | same | Three workspaces of one owner, one fails. The output has two successes and one failure, and the code is 1. |
| `CLI-56: host lost shows each workspace and its saved work` | same | An `offline` host with two workspaces, one with saved work. The output has the two names and one git reference. The answer `n` keeps the host and the records. |
| `CLI-56: a host that answers is refused` | same | The host is `online`. The command changes nothing and names the state. |

**Acceptance**

```sh
bun test src/cli/takeover.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `loss: true` is in one place of this command, after the comparison of the typed name.

### M5-S3-T12 Name the network mode when a person adds a project

- Size: small
- Depends on: M5-S3-T09
- Implements: CLI-61, CLI-62
- Read: docs/specs/interfaces/command-line.md section 4 "The network mode of a new project"; docs/specs/controller/projects.md table 3 and requirements PRJ-51 and PRJ-52
- Files: change the CLI command `project add` (`bun run trace CLI-12`); create `src/cli/project-network.test.ts`

**Goal.** A person knows which network access the agents of a new project get and can select less access immediately.

**Steps**
1. In a terminal and without `--network`, `mindhead project add` prints `Network mode: public. Agents reach the internet but not the network of the host.`
2. Then it prints the names of the mode `allowlist`: the destinations of the harness definition of the project and the names of the global setting `allow`. Read them from the server and keep no list in the CLI.
3. Ask `Use allowlist with these names? [y/N]`. `y` sends `egress: { mode: "allowlist", allow: <the names> }`. Each other answer sends `public`.
4. With `--network public` or `--network allowlist`, do not ask. For `allowlist`, use the same names.
5. Send `open` only for `--network open`, and print that agents then also reach the network of the host.
6. Without a terminal and without the option, use `public` and print the mode on standard error.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-61: project add names public and offers allowlist` | `src/cli/project-network.test.ts` | The CLI runs in a pseudo terminal. The output has `public`, the offer, a destination of the harness and `registry.npmjs.org`. The answer `y` gives a project with the mode `allowlist` and these names. |
| `CLI-61: names that cannot be read give an error and no short list` | same | The read of the harness definition fails. The command names the cause and adds no project. |
| `CLI-62: open needs the explicit option` | same | `project add` without an option, with `y` and with an empty answer never gives `open`. `--network open` gives `open`. |

**Acceptance**

```sh
bun test src/cli/project-network.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text `open` is sent in one branch, which reads the option `--network`.

### M5-S3-T13 Show news and interruptions end to end

- Size: medium
- Depends on: M5-S3-T05, M5-S3-T07, M5-S3-T10, M5-S3-T11, M5-S3-T12
- Implements: none
- Read: docs/build/conventions.md sections 6.4, 7 and 8
- Files: create `tests/e2e/interruptions.test.ts`; create `scripts/dev/demo-m5-s3.ts`

**Goal.** A real orchestrator with the scripted harness gets news and continues after a stop of a task and a restart of the controller.

**Steps**
1. Use `forEachTarget("interruptions", (target) => { ... })` of `src/testing/e2e-target.ts`. Start an orchestrator and two tasks with the harness `scripted`.
2. Test 1: one task runs `$ mindhead ask "which port?"` and the other `$ mindhead report "ready"`. Read the terminal of the orchestrator.
3. Test 2: stop the main container of one task with the engine program. A third task that waits for a place starts.
4. Test 3: end the controller during an open question and start it again. The question arrives one time.
5. Create `scripts/dev/demo-m5-s3.ts`. Step 1 starts the orchestrator and two tasks. Step 2 prints the batch with the question, the report and the board.
6. Step 3 lets the orchestrator ask the person, prints `mindhead inbox`, answers with `mindhead answer`, and prints the answer in the terminal. Step 4 stops one container and prints the notice.
7. Step 5 requests a publication, answers `mindhead approve` in a pseudo terminal, and prints the log of the origin.
8. Print `STEP <n> OK: <text>` after each step and `M5-S3 DEMO PASSED` as the last line. Exit with 1 at the first step that fails. Remove all objects at the end.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-19 SUP-20: a question and a report reach the orchestrator with the board` | `tests/e2e/interruptions.test.ts` | The terminal has `[Mindhead]`, the two quotes and the names of the tasks on the board. |
| `SUP-25: a container that ends releases its place` | same | The third task gets the state `running` after the stop. |
| `SUP-19 AGC-12: a restart of the controller loses and repeats nothing` | same | The orchestrator terminal has the question one time. |

**Acceptance**

```sh
bun test tests/e2e/interruptions.test.ts
bun scripts/dev/demo-m5-s3.ts
bun run check
```

Expected: `3 pass`, `0 fail`; five lines `STEP <n> OK` and the last line `M5-S3 DEMO PASSED`; exit code 0.

**Done when**
- [ ] No test waits a fixed time.
- [ ] No container, volume or network of the demonstration stays.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| SUP-29 | The end time comes from the provider status and not only from the agent status. | M5-S6 |
| SUP-30 | A limit without an end time ends through limit tries, and the notice has the time of the next one. | M5-S6 |
| SUP-31 | Do the procedure with the real provider status and a limit without an end time. | M5-S6 |
| SUP-58 | Do the procedure with a limit without an end time. | M5-S6 |
| CLI-58 | Before `approve`, the CLI shows the data of SKL-22 for a public skill. | M5-S12 |
| CLI-60 | An approval of a public skill applies only to the content revision that the CLI showed. | M5-S12 |
| CLI-59 | The entries for failed schedule runs and schedules that are off. | M5-S11 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M5-S3
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m5-s3.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows a question and a report as quotes and a board with two tasks. Step 4 shows a notice about a stop. Step 5 shows the commit at the origin. The last line is `M5-S3 DEMO PASSED`.
