# M5-S2 Goals, tasks and attempts

Milestone: M5 orchestration
Sprint: M5-S2
Depends on: M5-S1
Requirements: AGC 19-27; CLI 14-15; SUP 1-18, 40-45, 57
Specifications: docs/specs/interfaces/agent-command.md, docs/specs/interfaces/command-line.md, docs/specs/orchestration/supervision.md
Tasks: 15
New dependencies: none

## Goal

A person gives a goal to a project, and Mindhead starts the orchestrator of this project.
The orchestrator plans tasks with dependencies, and the controller starts them below the limit of parallel tasks and the start limit.
A retry replaces a workspace without a loss of work.

## Prerequisites

M5-S1 is complete: an agent command goes through `src/agentcmd/run.ts` and `src/controller/agent-command/dispatch.ts`.
The cards name code of earlier sprints by its requirement:
`bun run trace <ID>` prints the test of that requirement, and the source file is adjacent to the test.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
python3 docs/build/tools/plan.py next
```

Expected: exit code 0; `true`; the line `TASK M5-S2-T01 ...`.

## Deliveries

- D1: An orchestrator makes tasks for a goal, and each task gets a workspace (M5-S2-T01, M5-S2-T02, M5-S2-T03, M5-S2-T04, M5-S2-T09, M5-S2-T14).
- D2: The attempts and limits hold: the start limit, the recovery after a restart, and a retry with and without a complete snapshot (M5-S2-T02, M5-S2-T05, M5-S2-T06, M5-S2-T07, M5-S2-T08).
- D3: The orchestrator plans and examines tasks with `spawn`, `ls`, `show`, `diff`, `read` and `send` (M5-S2-T02, M5-S2-T03, M5-S2-T10, M5-S2-T11, M5-S2-T12).
- D4: `mindhead orchestrate` starts an orchestration, and `mindhead tasks` shows the tasks (M5-S2-T01, M5-S2-T13).
- D5: One script shows two tasks in real workspaces (M5-S2-T15).

## Tasks

### M5-S2-T01 Give a goal and start the orchestrator

- Size: medium
- Depends on: none
- Implements: SUP-1
- Read: docs/specs/orchestration/supervision.md section 4 "Goals and workspaces"; docs/specs/interfaces/server-interface.md table 12 and table 24, row `orchestrator.begin`
- Files: create `src/controller/supervision/goals.ts`; create `src/controller/supervision/orchestrator.ts`; change the method catalog of the server (`bun run trace API-40`); create the CLI command `orchestrate` adjacent to the other command files of `src/cli/`; create `src/controller/supervision/goals.test.ts`

**Goal.** `mindhead orchestrate "<goal>"` keeps the goal in the store and starts one orchestrator for the project, or gives the goal to the present one.

**Steps**
1. In `goals.ts`, export `addGoal(ctx: AgentCommandContext, projectId: string, text: string): Promise<Outcome<GoalRecord>>` and `activeGoals(ctx, projectId): Outcome<GoalRecord[]>`. `AgentCommandContext` is in `src/controller/agent-command/dispatch.ts`. The Goal record of `src/shared/records/` has project, goal identifier, text, time and the status `active` or `ended`. A goal stays `active` until the removal or the reset of its orchestrator.
2. In `orchestrator.ts`, export `beginGoal(ctx, projectId, text: string, options: { crew?: Crew; hostId?: string }): Promise<Outcome<{ workspaceId: string; started: boolean }>>`. It writes the goal first.
3. If the project has no workspace with the role `orchestrator`, start one with `ctx.workspaces.start(...)` (`src/controller/agent-command/workspace-operations.ts`) and set the role in the same transaction that makes the workspace record. Add `role?: "orchestrator"` to the input of `start`.
4. If there is one, send the goal with `ctx.news.send(workspaceId, goalId, "[Mindhead] The person gives you a new goal:\n" + text)`.
5. Two calls at the same time make one orchestrator: reserve the role in the store with the project as the key before the start. If the start gives `failure`, release the reservation. If it gives `unknown`, keep it.
6. Refuse a harness without a structured source or without complete status fixtures with the check of HRN-64 and HRN-65 (`bun run trace HRN-64`).
7. Add the server method `orchestrator.begin` with the parameters and the result of table 24, and the CLI command `mindhead orchestrate ["<goal>"] [--project <name>]` that calls it.
8. The first prompt of the orchestrator is the result of the exported function `orchestratorPrompt(goals: GoalRecord[]): string`: the instruction to run `mindhead guide`, then each goal with its identifier.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-1: two goals stay after the loss of the conversation` | `src/controller/supervision/goals.test.ts` | `beginGoal` two times, then the conversation file of the workspace is deleted and the controller starts again. `activeGoals` gives the two texts. |
| `CLI-14: two goals go to one orchestrator` | same | The CLI in a real process runs `orchestrate "a"` and `orchestrate "b"`. The store has one workspace with the role and two goals. |
| `SUP-1: a start that is not known keeps the goal and makes no second orchestrator` | same | `start` gives `unknown`. The goal is in the store, and the next `beginGoal` calls `start` no second time. |
| `SUP-1: a start that fails lets the person try again` | same | `start` gives `failure`. The answer has the cause, the goal stays, and the next `beginGoal` starts one orchestrator. |

**Acceptance**

```sh
bun test src/controller/supervision/goals.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The goal text is in the store before the start of the workspace.
- [ ] A project has at most one reservation of the role `orchestrator`.

**Out of scope.** The options for issues and settings (T13). The complete guide (M5-S5).

### M5-S2-T02 Plan a task and start its workspace

- Size: medium
- Depends on: M5-S2-T01
- Implements: AGC-19, SUP-11
- Read: docs/specs/orchestration/supervision.md section 4 "Attempts and recovery"; docs/specs/interfaces/agent-command.md section 4 "Tasks and names" with table 3; docs/specs/interfaces/data-model.md table 4, rows "Task", "Attempt" and "Task history"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/plan.ts`; create `src/controller/supervision/attempts.ts`; create `src/controller/supervision/task-queue.ts`; change `src/controller/agent-command/dispatch.ts`; change `src/agentcmd/commands/spawn.ts`; create `src/controller/supervision/plan.test.ts`; change `src/agentcmd/run.ts` (register the command)

**Goal.** `mindhead spawn` of an orchestrator records a task, and the task queue starts an agent for it.

**Steps**
1. In `plan.ts`, export `planTask(ctx, caller: Caller, params): Promise<Outcome<{ name: string; state: "starts" | "waits"; reason?: string }>>`, the handler of `agent.spawn` for the role `orchestrator`. It writes the Task record with a new identifier, the status `planned`, the position, the prompt and each option of table 3.
2. Make the name from `--name`, or from the first words of the prompt with the function of DAT-4 and DAT-5 (`bun run trace DAT-4`). A second active task with this name gives `failure("name_in_use", ...)` with the advice to use `mindhead change` or `mindhead retry`.
3. In `attempts.ts`, export `beginAttempt(ctx, taskId): Promise<Outcome<AttemptRecord>>`. In one transaction it writes the Attempt record with the number, host, harness, model, skills and the workspace identifier that it reserves, and sets the task to `started`.
4. Export `endAttemptStart(ctx, taskId, number, result: Outcome<{ id: string }>)`. A `failure` writes the cause into the attempt and sets the task to `planned` with the hold cause `start_failed`. An `unknown` leaves the attempt open.
5. In `task-queue.ts`, export `runTaskQueue(ctx, projectId: string): Promise<void>`. For the first `planned` task without a hold it calls `beginAttempt`, then `ctx.workspaces.start(...)` with the reserved identifier, then `endAttemptStart`. The base is `--from` or the last commit of the orchestrator (`bun run trace GIT-25`).
6. Call `runTaskQueue` after each `planTask`. One run at a time for each project: a second call during a run marks that one more run is necessary.
7. Write one Task history event for `planned`, `started`, `start_failed` with time and actor. `mindhead spawn` prints `<name> starts.` or `<name> waits: <reason>.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-19: spawn prints the name and that the task starts` | `src/controller/supervision/plan.test.ts` | `spawn "x" --name db` in `lead-shop` prints `db starts.` and the workspace has the prompt `x`. |
| `AGC-19: spawn keeps each option of table 3` | same | With `--from`, `--host`, `--harness`, `--model`, `--expect 20m` and `--skill`, the Task record has each value, and a bad `--expect` is refused with the permitted form. |
| `SUP-11: the attempt is in the store before the first operation of the start` | same | `start` of the bench waits at its first call. The store already has attempt 1 with the reserved workspace identifier. |
| `SUP-11: a start that fails and one that is not known stay as attempts` | same | `failure` gives attempt 1 with its cause and a planned task with a hold. `unknown` gives an open attempt and no second start. |

**Acceptance**

```sh
bun test src/controller/supervision/plan.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `beginAttempt` makes an Attempt record.
- [ ] A task refers to its attempts by identifier and not by a workspace name (DAT-11).

**Out of scope.** Dependencies (T03), the limit of parallel tasks (T04), the start limit (T05).

**Common mistakes.** Do not start the workspace inside the transaction. The record comes first, then the remote operation.

### M5-S2-T03 Hold a task until its dependencies are done

- Size: medium
- Depends on: M5-S2-T02
- Implements: AGC-20, SUP-4, SUP-5, SUP-6, SUP-8, SUP-9
- Read: docs/specs/orchestration/supervision.md section 4 "The task queue"; docs/specs/interfaces/agent-command.md section 4 "Tasks and names"
- Files: create `src/controller/supervision/dependencies.ts`; change `src/controller/supervision/plan.ts`; change `src/controller/supervision/task-queue.ts`; change `src/controller/agent-command/change-task.ts`; create `src/controller/supervision/dependencies.test.ts`

**Goal.** A task with `--after` starts only when each named task is `done`. A reason from `--because` holds nothing.

**Steps**
1. In `dependencies.ts`, export `resolveDependencies(ctx, projectId, names: string[]): Outcome<string[], "task_not_known" | "task_dropped">`. It gives task identifiers. A name selects the active task with this name, or else a `done` task. If only a dropped task has the name, give `task_dropped`.
2. Export `findCycle(tasks: { id: string; after: string[] }[], changed: { id: string; after: string[] }): string[] | undefined`, a pure function that gives the names of the cycle.
3. Export `openDependencies(ctx, task): Outcome<{ id: string; name: string; status: string }[]>`: each dependency whose status is not `done`. A dropped dependency is open and stays open.
4. `planTask` and `changeTask` (`src/controller/agent-command/change-task.ts`) store identifiers and call `findCycle` before the write. A cycle gives `failure("dependency_cycle", ...)` with the names, and nothing changes.
5. `changeTask` with `after` replaces the list of dependencies. An empty list removes all of them. Remove its refusal `not_available` for `after`.
6. `runTaskQueue` skips a task with an open dependency. `mindhead spawn` then prints `<name> waits for <names>.`
7. Store `--because <task>` and `--why "<text>"` in fields of their own (DAT-12). `--why` without `--because` gives `failure("parameter_not_valid", ...)`. An unknown name in `--because` is refused.
8. Permit a new task with the name of a dropped task (SUP-8). The dependent task keeps the identifier of the old one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-4: an unknown and a dropped dependency are refused` | `src/controller/supervision/dependencies.test.ts` | `spawn --after` and `change --after` with an unknown name and with a dropped task give four refusals. |
| `SUP-5: a link that makes a cycle is refused` | same | The last link of a cycle of two and of three tasks is refused. The stored dependencies are the same as before. |
| `SUP-6: a task waits until each dependency is done` | same | Of two dependencies one is `done`. The task stays `planned`. After the second one, `start` has one call. |
| `SUP-8: a replacement can have the name of a dropped task` | same | After the drop of `db`, `spawn --name db` succeeds with a new identifier. |
| `SUP-9: a dependency on the old task stays until a change` | same | The replacement `db` is `done`. The dependent task waits. After `change <name> "<text>" --after db` it starts. |
| `AGC-20: a reason does not hold a task` | same | `spawn "x" --because a` with `a` not `done` starts at once. `spawn "y" --why "a reason"` is refused. |

**Acceptance**

```sh
bun test src/controller/supervision/dependencies.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Dependencies are stored as task identifiers.
- [ ] `findCycle` reads no store.

**Out of scope.** The notice about a dropped dependency (T09).

### M5-S2-T04 Start independent tasks in parallel

- Size: medium
- Depends on: M5-S2-T03
- Implements: SUP-10
- Read: docs/specs/orchestration/supervision.md section 4 "The task queue" and "Attempts and recovery"; docs/specs/interfaces/server-interface.md table 16, row `Crew`; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/places.ts`; create `src/controller/supervision/crew.ts`; change `src/controller/supervision/task-queue.ts`; change `src/testing/agent-bench.ts`; create `src/controller/supervision/places.test.ts`

**Goal.** The task queue fills each free place without a further request.

**Steps**
1. In `crew.ts`, export `readCrew(ctx, projectId): Outcome<Crew>` with the values of the project record. Defaults: `harness` and `hosts` from the project settings, `harnesses` with this one harness, no model limit, `atOnce` with `PARALLEL_TASKS_DEFAULT = 4`, permitted from 1 to 100.
2. In `places.ts`, export `usedPlaces(ctx, projectId): Outcome<{ taskId: string; workspaceId: string }[]>`: each task with the status `started` whose attempt has a workspace that does not have the stored state `stopped` or `error`. A workspace with a state that is not known uses its place.
3. A task that is `done` or dropped uses no place. Its workspace stays until its removal.
4. `runTaskQueue` starts tasks in the sequence of their position until `atOnce` places are in use. It does not wait for the end of one start before the next one begins.
5. Refuse in `planTask` a `--host`, `--harness` or `--model` that the crew does not permit, with the permitted values in the message.
6. If a host refuses a start because of its workspace maximum, hold the task with the cause `host_full` and try again when a workspace of that host ends.
7. Call `runTaskQueue` also when a task becomes `done`, when a task is dropped, when a workspace ends, and when the crew changes. Use one function `onSupervisionEvent(ctx, projectId)`, exported from `task-queue.ts`.
8. Add `setTaskDone(name: string)` and `endWorkspace(workspace: string)` to the bench, which make these events.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-10: two independent tasks run at the same time` | `src/controller/supervision/places.test.ts` | With `atOnce` 2, two `spawn` commands give two open calls of `start` before one of them ends. |
| `SUP-10: the next task starts when a place becomes free` | same | With `atOnce` 1 the second task waits with the cause. After `setTaskDone` for the first, the second starts without a request. |
| `SUP-10: a place is in use when the state is not known` | same | The state read of the only workspace gives `unknown`. The second task does not start. |
| `SUP-10: a value outside the crew is refused` | same | `spawn --host other` gives code 1 with the names of the permitted hosts, and no task record. |

**Acceptance**

```sh
bun test src/controller/supervision/places.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `usedPlaces` is the only function that counts places.
- [ ] The constant `PARALLEL_TASKS_DEFAULT` has its unit and a comment that the specifications give no value.

**Out of scope.** The release of places after a stop and a lost host (M5-S3).

**Common mistakes.** Do not count `unknown` as a free place.

### M5-S2-T05 Count attempts against the start limit

- Size: medium
- Depends on: M5-S2-T04
- Implements: SUP-15, SUP-16, SUP-17, SUP-18, SUP-44, SUP-45
- Read: docs/specs/orchestration/supervision.md section 4 "Attempts and recovery"; docs/specs/window/navigation.md table 2; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/start-limit.ts`; create `src/controller/supervision/person-notices.ts`; change `src/controller/supervision/attempts.ts`; change `src/controller/supervision/task-queue.ts`; change the function of the needs list (`bun run trace NAV-10`); change the method catalog of the server; create `src/controller/supervision/start-limit.test.ts`

**Goal.** After 30 attempts, no task of the project starts until a person renews the limit, and the person learns this one time.

**Steps**
1. In `start-limit.ts`, export `START_LIMIT = 30` (attempts, SUP-44) and `attemptsLeft(ctx, projectId): Outcome<{ used: number; left: number }>`. `used` is the number of Attempt records after the last renewal. The renewal is a field of the project record with the time and the number of attempts at that time.
2. `beginAttempt` reads `attemptsLeft` in its own transaction. With 0 left it gives `failure("start_limit", ...)` and writes no attempt. The task stays `planned` with the hold cause `start_limit`.
3. Export `pauseStarts(ctx, projectId, paused: boolean)`. `paused: false` ends a pause and renews the limit in one transaction. It is the server method `orchestrator.pause`. No `agent.*` method calls it.
4. In `person-notices.ts`, export `interface PersonNotices { tell(notice: { key: string; what: string; cause: string; nextStep: string }): void; end(key: string): void }`, bound to the function that tells the person of a problem one time (`bun run trace DGN-21`). Add `person: PersonNotices` to `AgentCommandContext`. The bench records each notice.
5. When `used` becomes 30, call `ctx.person.tell` with the count and the text `mindhead orchestrate --resume --project <name>`. The needs list gets the entry "A project at its start limit" with the same text.
6. After a renewal, call `ctx.person.end` and `onSupervisionEvent(ctx, projectId)` of `src/controller/supervision/task-queue.ts`.
7. The limit and the pause do not stop `ctx.news.send`: only `runTaskQueue` reads them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-15: the count is the number of attempts, also after a restart` | `src/controller/supervision/start-limit.test.ts` | Three failed starts of one task and a restart of the controller. `used` is 3. |
| `SUP-44: attempt 31 is refused and a renewal gives 30 more` | same | First starts, retries and failed starts give 30 attempts. The next one is refused. After `pauseStarts(false)`, 30 more succeed and the next is refused. |
| `SUP-16: a planned task waits at the limit and starts after the renewal` | same | With a free place and 30 used attempts, the task waits. After the renewal, `start` has one call. |
| `SUP-17: the person gets the count and the procedure one time` | same | At 30, one notice has `30` and `mindhead orchestrate --resume`. Three more tries add none. The needs list has one entry, which ends after the renewal. |
| `SUP-45: an agent cannot renew the limit` | same | `orchestrator.pause` through the link from `lead-shop` and from `api-1` is refused, and the task waits. |
| `SUP-18: a question goes to the orchestrator at the limit` | same | At the limit, `ask` in `api-1` gives one news message for `lead-shop`. |

**Acceptance**

```sh
bun test src/controller/supervision/start-limit.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The check and the write of the attempt are in one transaction.
- [ ] `START_LIMIT` is in one file.

**Common mistakes.** Do not delete Attempt records to renew the limit. The history needs them.

### M5-S2-T06 Continue interrupted starts after a restart

- Size: medium
- Depends on: M5-S2-T05
- Implements: SUP-12, SUP-43
- Read: docs/specs/orchestration/supervision.md section 4 "Attempts and recovery"; docs/specs/workspaces/lifecycle.md requirements LFC-17 to LFC-24, LFC-45 and LFC-46; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/recover.ts`; change the start sequence of the controller (`bun run trace LFC-17`); change `src/testing/agent-bench.ts`; create `src/controller/supervision/recover.test.ts`

**Goal.** After a restart of the controller, each open attempt gets its workspace or goes back to the task queue, with the same attempt number.

**Steps**
1. In `recover.ts`, export `recoverAttempts(ctx): Promise<void>`. It reads each attempt without a result of its start. The controller calls it after the reconciliation of each host and before the first `runTaskQueue`.
2. If the workspace record with the reserved identifier exists, the lifecycle continues the start (LFC-17). `recoverAttempts` only waits for the result and calls `endAttemptStart`.
3. If the record is absent and the host list is known and has no object with this identifier, call `ctx.workspaces.start` with the same identifier and the same attempt.
4. If the host does not answer, keep the attempt open with the hold cause `host_not_known`, and try again at the next good host check. Do not start on a different host.
5. No path of this file calls `beginAttempt`. Thus the count for the start limit stays the same (SUP-43).
6. Add `stopControllerAt(step: "attempt_recorded" | "workspace_recorded" | "start_answered")` to the bench. It ends the controller part at this step without a clean stop.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-12: a stop before the workspace gives one workspace` | `src/controller/supervision/recover.test.ts` | `stopControllerAt("attempt_recorded")` and a restart. There is one workspace with the reserved identifier. |
| `SUP-12: a stop after the workspace gives no second agent` | same | `stopControllerAt("workspace_recorded")` and `stopControllerAt("start_answered")`. After each restart, one agent runs for the task. |
| `SUP-43: the number of attempts stays the same` | same | In the three cases, the task has one attempt and `attemptsLeft` gives `used: 1`. |
| `SUP-12: a host that does not answer starts nothing` | same | The host list gives `unknown`. No start occurs. After a good answer without the object, one start occurs. |

**Acceptance**

```sh
bun test src/controller/supervision/recover.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `recover.ts` does not import `beginAttempt`.
- [ ] The hold cause of the task tells the person which host does not answer.

**Common mistakes.** An empty answer and no answer of a host are different. Only a known list without the object lets the start repeat.

### M5-S2-T07 Replace the workspace of a task for a retry

- Size: medium
- Depends on: M5-S2-T06
- Implements: SUP-13, SUP-14
- Read: docs/specs/orchestration/supervision.md section 4 "Attempts and recovery"; docs/specs/workspaces/snapshot.md section 4.6; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/retry.ts`; change `src/controller/supervision/recover.ts`; change `src/controller/agent-command/workspace-operations.ts`; create `src/controller/supervision/retry.test.ts`

**Goal.** `retryTask` saves and removes the old workspace, then starts a new attempt, also after a restart in the middle.

**Steps**
1. In `retry.ts`, export `retryTask(ctx, by: string, taskId: string, changes: { hostId?: string; harness?: string; model?: string; skills?: string[] }): Promise<Outcome<{ state: "starts" | "waits_for_removal" | "waits"; oldWorkspace?: string }>>`.
2. In one transaction, write the changes into the task, set it to `planned` with the hold cause `removal`, and write a retry intention with the identifier of the old workspace. After this write, start the removal (SUP-13).
3. Call `ctx.workspaces.remove(oldId, by, "retry")`. `removed`: clear the hold and call `onSupervisionEvent` of `src/controller/supervision/task-queue.ts`. `continues`: keep the hold and wait for the end of the removal.
4. `failure` or `unknown` of a removal keeps the hold and the intention. Tell the cause in the hold, and try again after the next good host check.
5. In `recoverAttempts`, first continue each open retry intention. Only after its removal ended does the task get a new attempt (SUP-14).
6. A retry of a `planned` task without a workspace only writes the changes. A retry of a `done` task gives `failure("task_done", ...)`.
7. The new attempt goes through `beginAttempt` of `src/controller/supervision/attempts.ts` and thus costs one attempt.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-13: the store names the old workspace before the removal starts` | `src/controller/supervision/retry.test.ts` | `remove` of the bench waits at its first call. The store has the intention with the identifier of `api-1`. |
| `SUP-14: a removal ends before the replacement starts` | same | `stopController()` during `remove`, then `startController()`. The calls are `remove` and then `start`, and there is one workspace for `api`. |
| `SUP-14: a removal that is not known starts no replacement` | same | `remove` gives `unknown`. There is no `start` until a later call gives `removed`. |
| `SUP-13: a retry uses the changed host and costs one attempt` | same | `retryTask` with `hostId` b. The new attempt has the number 2 and the host b, and `used` grew by 1. |

**Acceptance**

```sh
bun test src/controller/supervision/retry.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The old workspace and the new one never run at the same time in this path.
- [ ] The history has the events `retry_requested`, `workspace_removed` and `started`.

**Out of scope.** A snapshot that fails or is incomplete (T08). The command `mindhead retry` (M5-S4).

### M5-S2-T08 Keep the old workspace if its snapshot is not complete

- Size: medium
- Depends on: M5-S2-T07
- Implements: SUP-40, SUP-41, SUP-42, SUP-57
- Read: docs/specs/orchestration/supervision.md section 4 "Attempts and recovery", the paragraph "There is one exception"; docs/specs/workspaces/snapshot.md section 4.7; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: change `src/controller/supervision/retry.ts`; change `src/controller/agent-command/workspace-operations.ts`; create `src/controller/supervision/keep-old-workspace.test.ts`

**Goal.** If a removal for a retry can delete work, the old workspace stops and stays, and the task continues in a new workspace.

**Steps**
1. Extend `remove` in `WorkspaceOperations`: `waits_for_person` also has `omitted: { path: string; cause: string }[]` and `workspaceName`. Add `stop(workspaceId): Promise<Outcome<true>>`, bound to the stop of the lifecycle (`bun run trace LFC-26`).
2. In `retryTask`, handle `waits_for_person` as follows, with one store transaction before each remote step. First mark the retry intention as `keep_old`.
3. Request the stop of the old workspace. Its volumes stay (SUP-42). Do not wait for the end of the stop: the request must be in the store and sent before the new start.
4. Release the link between the task and the old workspace: the attempt keeps the identifier, and the workspace record gets the text `Kept after a retry of <task>`. No code deletes its volumes without a loss confirmation (SUP-57).
5. Send one news message to the orchestrator with the key `kept:<workspace identifier>`: the name of the old workspace, the cause, each omitted path as a quote, and the next step.
6. Call `ctx.person.tell` with the same data and the next step `mindhead rm <workspace>`. The two messages go out one time, also after a restart.
7. Clear the hold and call `onSupervisionEvent`. The replacement gets a new workspace identifier and a new name with a suffix (DAT-4).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-40 SUP-57: a failed snapshot gives a new workspace and keeps the old one` | `src/controller/supervision/keep-old-workspace.test.ts` | `remove` gives `waits_for_person` without `omitted`. `start` has one call with a new identifier, and the record of `api-1` stays. |
| `SUP-42: the stop of the old workspace comes before the new start` | same | The recorded calls are `remove`, `stop`, `start`, and no call deletes a volume. |
| `SUP-41: the person and the orchestrator each get one message` | same | With `omitted` `data/big.bin`, each of the two messages has the name `api-1`, the cause and the path. A restart adds no message. |
| `SUP-40: a stop that is not known does not block the task` | same | `stop` gives `unknown`. The new start occurs, and the person notice tells that the state of the old workspace is not known. |

**Acceptance**

```sh
bun test src/controller/supervision/keep-old-workspace.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `retry.ts` never sends a loss confirmation.
- [ ] The two messages have fixed keys.

**Out of scope.** The end-to-end test with a real snapshot (M5-S4).

**Common mistakes.** An incomplete snapshot is not a success. It has the same path as a failed one.

### M5-S2-T09 Change planned tasks and drop tasks

- Size: medium
- Depends on: M5-S2-T08
- Implements: SUP-3, SUP-7
- Read: docs/specs/orchestration/supervision.md section 4 "The task queue"; docs/specs/interfaces/server-interface.md table 24, row `task.drop`
- Files: create `src/controller/supervision/drop.ts`; change `src/agentcmd/commands/rm.ts`; change `src/controller/agent-command/dispatch.ts`; change the method catalog of the server; create the CLI command `task` adjacent to the other command files of `src/cli/`; create `src/controller/supervision/drop.test.ts`; change `src/agentcmd/run.ts` (register the command)

**Goal.** A task goes away at once from the board when the orchestrator or the person drops it, and the orchestrator learns which tasks this blocks.

**Steps**
1. In `drop.ts`, export `dropTask(ctx, by: Caller | "person", taskId: string, reason?: string): Promise<Outcome<{ removal: "none" | "removed" | "continues" | "waits_for_person"; blocked: string[]; cause?: string }>>`.
2. In one transaction, set the status `dropped`, write the history event with actor and reason, and find each `planned` task that depends on it. Then call `ctx.workspaces.remove` if the task has a workspace.
3. Send one news message to the orchestrator with the key `dropped:<task identifier>`: the name of the dropped task and the name of each blocked task, with `mindhead change <name> "<task>" --after <new name>` as the next step. Send it for a drop by the person and by the orchestrator.
4. `mindhead rm <name> [reason]` of an orchestrator calls `dropTask`. It uses the same words for the end of the removal as for an independent agent.
5. Add the server method `task.drop` with `id`, `effect` and optional `loss`. The effect names the workspace and its losses (`bun run trace API-45`). Add `mindhead task drop <task>`, which shows the effect and asks before the call (CLI-47).
6. A drop of a task with a start in progress ends this start through the removal (LFC-28). No new attempt starts for a dropped task.
7. `changeTask(ctx, caller, { name, prompt, after })` of `src/controller/agent-command/change-task.ts` already replaces prompt and dependencies. Call `onSupervisionEvent` after it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-3 AGC-48: only the new dependency and the new prompt control the start` | `src/controller/supervision/drop.test.ts` | A planned task gets a new prompt and a new dependency. When the old dependency is `done`, it waits. When the new one is `done`, it starts with the new prompt. `show --history` data has the two prompts. |
| `SUP-7: the notice names each blocked task` | same | Two tasks depend on `db`. A drop by the orchestrator, and in a second case by `task.drop` of the person, each gives one message with the two names. |
| `SUP-7: a drop with a removal that is not known leaves the board` | same | `remove` gives `unknown`. The task is `dropped`, the answer has the cause, and the retry of the removal stays in the store. |

**Acceptance**

```sh
bun test src/controller/supervision/drop.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `dropTask` is the only function that sets the status `dropped`.
- [ ] A drop never confirms a loss for an agent.

**Out of scope.** The test of `rm` with a removal that continues (M5-S4).

### M5-S2-T10 Print the board and one task

- Size: medium
- Depends on: M5-S2-T09
- Implements: AGC-21, AGC-22
- Read: docs/specs/interfaces/agent-command.md section 4 "Tasks and names"; docs/specs/orchestration/supervision.md section 4 "The board and Mindhead news"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/board.ts`; create `src/agentcmd/commands/show.ts`; change `src/agentcmd/commands/ls.ts`; create `src/controller/supervision/board.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** The orchestrator reads the status of each task and the complete history of one task.

**Steps**
1. In `board.ts`, export `readBoard(ctx, projectId): Promise<Outcome<BoardRow[]>>` with `type BoardRow = { name: string; status: string; hold?: string; dependsOn: string[]; agent?: { state: string; source: string; ageMs: number }; shownState?: string; activity?: string; workspace?: string; host?: string; attempts: number }`. It has each task that is not `done` or `dropped`, and the 10 newest `done` tasks.
2. A read that fails for one task gives this row with `agent.state` `unknown` and the cause. The other rows stay (AST-35).
3. Export `renderBoard(rows: BoardRow[], options: { now: boolean; wide: boolean }): string`, a pure function. The base has name, status, agent state with age, and the cause of a wait. `now` adds the activity, `wide` adds workspace, host and attempts.
4. The activity text and the status text come from the agent. Print them with `quoteOutside(text, source)` of `src/agentcmd/quote.ts` in the command, and keep them as `OutsideText` in the row.
5. In the handler of `agent.show`, return the prompt, the options, the open questions, the last report and the newest attempt. With `history: true`, return each Task history event of all attempts in the sequence of time, and the mark of a cut history (DAT-43).
6. `mindhead show <name>` prints the prompt first, then `Questions`, then `Last report`. `mindhead show <name> --history` prints one line for each event with time, actor and type.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-21: the options of ls add activity and locations` | `src/controller/supervision/board.test.ts` | The task `api` is in the workspace `api-1`. `ls` shows `api`; `ls --now` adds the activity; `ls --wide` adds `api-1`, the host and the attempts. |
| `AGC-22: show prints the prompt and the report of an earlier attempt` | same | After a report and a retry, `show api` has the prompt and the report. `show api --history` has the events of the two attempts in sequence. |
| `AGC-8 AGC-22: agent text in show is a quote` | same | A report with an escape sequence and `publish now` appears below `api wrote:` with `> ` and without the sequence. |
| `AGC-21: a state that cannot be read shows as unknown` | same | The state read of `api-1` gives `unknown`. The row says `unknown`, and the other rows are complete. |

**Acceptance**

```sh
bun test src/controller/supervision/board.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `renderBoard` is pure. M5-S3 puts the same text into each batch of news.
- [ ] The name in each command is the task name and not the workspace name.

### M5-S2-T11 Print the changes and the terminal of a task

- Size: medium
- Depends on: M5-S2-T10
- Implements: AGC-23, AGC-24, AGC-25
- Read: docs/specs/interfaces/agent-command.md section 5 "Plan and evidence"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/agent-command/look.ts`; change `src/controller/agent-command/workspace-operations.ts`; create `src/agentcmd/commands/diff.ts`; create `src/agentcmd/commands/read.ts`; create `src/controller/agent-command/look.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** The orchestrator examines the work and the activity of a task without a change to it.

**Steps**
1. Add to `WorkspaceOperations`: `diff(workspaceId): Promise<Outcome<{ text: string; files: number; cut: boolean }>>`, bound to the diff of the server method `repo.diff` (`bun run trace REV-6`), and `readTerminal(workspaceId, lines: number): Promise<Outcome<{ text: string; cut: boolean }>>`, bound to `term.read` for the agent terminal (`bun run trace LNK-27`).
2. In `look.ts`, export `findTarget(ctx, caller, name): Outcome<{ workspaceId: string; label: string }>`. For an orchestrator it selects the workspace of the present attempt of a task of its project. For an independent agent it uses `findChild` of `src/controller/agent-command/children.ts`.
3. The handler of `agent.diff` compares with the base commit of the workspace and includes changes without a commit. A task without a workspace gives `failure("not_started", ...)`.
4. `mindhead diff <name>` prints the diff with a line that names the task as the source. If `files` is 0, print `<name> has no changes.` Only a `success` with 0 files can print this.
5. The handler of `agent.read` accepts `lines` as a positive integer. It asks for at most `READ_LINES_MAX = 1000` lines (AGC-25). The default is `READ_LINES_DEFAULT = 80` (AGC-24).
6. If the request had more than 1000 lines, or the supervisor cut the text, print as the last line `The text is cut. The maximum is 1000 lines.`
7. Print the terminal text with `quoteOutside` of `src/agentcmd/quote.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-23: diff prints the changes or that there are none` | `src/controller/agent-command/look.test.ts` | One changed file is in the output. After its undo, the output tells that there are no changes. |
| `AGC-23: a broken link is an error and not no changes` | same | `cutLink("api-1")` between controller and task. `diff api` in `lead-shop` gives a code that is not 0 and does not contain `no changes`. |
| `AGC-24: read gives 80 lines or the selected number` | same | With 1100 numbered lines, `read api` has 1021 to 1100 and `read api --lines 12` has the last 12. |
| `AGC-25: read gives at most 1000 lines and tells the cut` | same | `read api --lines 1001` has 1000 lines and the sentence about the cut. |

**Acceptance**

```sh
bun test src/controller/agent-command/look.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `look.ts` uses `findTarget` for each name.
- [ ] The two limits have their requirement in a comment.

### M5-S2-T12 Send a text to the agent of a task

- Size: medium
- Depends on: M5-S2-T11
- Implements: AGC-26, AGC-27
- Read: docs/specs/interfaces/agent-command.md section 4 "Messages to an agent"; docs/specs/agents/delivery.md requirements DLV-16, DLV-17 and DLV-48
- Files: create `src/controller/agent-command/send.ts`; create `src/controller/agent-command/input-authorizations.ts`; change `src/controller/agent-command/workspace-operations.ts`; create `src/agentcmd/commands/send.ts`; create `src/controller/agent-command/send.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** `mindhead send` tells which of three things occurred with the text, and never answers a harness prompt without the person.

**Steps**
1. Add `sendText(workspaceId, input: { key: string; text: OutsideText; terminalAuthorization?: string }): Promise<Outcome<{ status: "sent" | "waits" | "started"; cause?: string }>>` to `WorkspaceOperations`. Bind it to the delivery that a person also uses (`bun run trace DLV-16`). If the harness does not run, it starts the harness again with the text (`bun run trace LFC-16`).
2. In `send.ts`, export the handler of `agent.send`. It uses `findTarget` of `src/controller/agent-command/look.ts`. The text goes to the receiver with the prefix `[Mindhead] Message from <sender>:`.
3. `mindhead send <name> "<text>"` prints `The text arrived.`, `The text waits: <cause>.` or `The harness started again with the text.`
4. In `input-authorizations.ts`, export `permitInput(workspaceId, terminalId)` and `authorizedTerminal(workspaceId): string | undefined`. The value is in memory only, and it ends after one use, when the terminal is replaced and when the controller stops. No `agent.*` handler calls `permitInput`.
5. With `--force` at a harness prompt or in the agent state `unknown`: if `authorizedTerminal` is the present agent terminal, send with this authorization. Else give `failure("input_not_authorized", ...)` with the next step that the person answers in the terminal.
6. With `--force` and an agent that accepts input, send as without `--force`.
7. A result `unknown` prints `not known`, and the text is not sent again (LNK-21).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-26: send tells arrived, waits and started again` | `src/controller/agent-command/send.test.ts` | An `idle` agent, an agent in a turn and an agent whose harness ended give the three sentences. |
| `AGC-26: a delivery that is not known ends with code 2` | same | `sendText` gives `unknown`. The output has `not known` and there is one call. |
| `AGC-27: force at a harness prompt needs the person` | same | With an open prompt, `send api "y" --force` is refused and the terminal gets no text. |
| `AGC-27: a permission applies only to its terminal` | same | After `permitInput` for the present terminal and a replacement of the terminal, `send --force` is refused and the new terminal gets no text. |

**Acceptance**

```sh
bun test src/controller/agent-command/send.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `permitInput` has no caller below `src/controller/agent-command/` except the test.
- [ ] The text of one agent never goes to a second agent as a message of the person.

### M5-S2-T13 Show the plan and change the crew from the command line

- Size: medium
- Depends on: M5-S2-T05, M5-S2-T10
- Implements: CLI-14, CLI-15
- Read: docs/specs/interfaces/command-line.md table 2 and the list below it; docs/specs/interfaces/server-interface.md table 24
- Files: change the CLI command `orchestrate`; create the CLI command `tasks` adjacent to the other command files of `src/cli/`; change the method catalog of the server; change `src/controller/supervision/orchestrator.ts`; change `src/controller/supervision/crew.ts`; create `src/cli/orchestrate.test.ts`

**Goal.** A person gives issues as goals, sets the limits of the agents, renews the start limit and reads the task graph in a terminal.

**Steps**
1. Add `orchestrator.issues`: 1 to 10 numbers. More than 10 give `failure("parameter_not_valid", ...)` before a goal is written. Read each issue from the git host (`bun run trace GIT-45`), with its text as a marked quote. If one read fails, write no goal and name the issue.
2. Add `orchestrator.update` with a `Crew`. Check each host, harness and model against the project, and `atOnce` from 1 to 100. Refuse all values if one is not correct (PRJ-10).
3. Add to `mindhead orchestrate`: `--issue <numbers>`, `--pause`, `--resume`, `--harness`, `--model`, `--agents`, `--models`, `--hosts`, `--at-once`, `--assessor`, `--assessor-model`. `--pause` and `--resume` call `orchestrator.pause`.
4. Add `orchestrator.reset` and `orchestrator.remove` with their effect, and the options `--reset` and `--remove [--agents]`. They use the removal of the lifecycle ask before a loss (CLI-47) and set the goals of the project to `ended`. `--reset` is refused if a task is `started`.
5. `mindhead tasks [--project]` prints the rows of `readBoard` (`src/controller/supervision/board.ts`) with their dependencies. `--now` and `--wide` pass to `renderBoard`. The column names are fixed, and `--json` prints the rows.
6. `mindhead tasks --problems` prints the result of `findTaskProblems` (`src/controller/agent-command/task-problems.ts`) or `No task has a problem.`
7. Print text of an agent with the quote function of the CLI (`bun run trace CLI-50`).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-14: more than 10 issues are refused` | `src/cli/orchestrate.test.ts` | `orchestrate --issue` with 11 numbers gives a code that is not 0. The number of goals is the same. |
| `CLI-14: an issue that cannot be read makes no goal` | same | The stand-in git host refuses one of two issues. The output names it and there is no new goal. |
| `CLI-15: tasks shows states, dependencies and the selected details` | same | Two tasks with a dependency. The workspace record of the first is absent. `tasks`, `--now` and `--wide` each add their data. |
| `CLI-15: tasks --problems shows only the task without its workspace` | same | The output has the first task and not the second. |
| `SUP-45 CLI-14: resume renews the limit as a person` | same | `orchestrate --resume` at the limit lets the waiting task start. |

**Acceptance**

```sh
bun test src/cli/orchestrate.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The CLI has no second function that forms the board.
- [ ] Each new method is in the method catalog of the server.

**Out of scope.** The list of goals in the window (it reads the state).

### M5-S2-T14 Give the goals to a new conversation

- Size: small
- Depends on: M5-S2-T10
- Implements: SUP-2
- Read: docs/specs/orchestration/supervision.md section 4 "Goals and workspaces"
- Files: change `src/controller/supervision/orchestrator.ts`; change `src/controller/supervision/plan.ts`; create `src/controller/supervision/continue-goals.test.ts`

**Goal.** After the loss of its conversation, the orchestrator gets each active goal with its tasks.

**Steps**
1. Store the goal identifier with each task. `planTask` of `src/controller/supervision/plan.ts` takes the goal of the first task that `--after` or `--because` names, else the active goal that the orchestrator got last. Add no option for it: table 3 of Agent command is complete.
2. In `orchestrator.ts`, export `continueText(ctx, projectId): Promise<Outcome<string>>`: `[Mindhead] You start a new conversation.`, the instruction to run `mindhead guide`, then for each active goal its text and below it each task with name and status. Tasks without a goal come last.
3. Find a new conversation at each start of the agent run of an orchestrator: the harness did not continue (`bun run trace LFC-22`), or the person used `mindhead launch <workspace> --new`. Then send `continueText` as the first prompt.
4. The start that `beginGoal` makes uses `orchestratorPrompt` and gets no second text.
5. A read that fails gives `unknown`. Then send the goals with the sentence `The state of the tasks is not known. Run mindhead ls.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-2: a new conversation gets the two goals with their tasks` | `src/controller/supervision/continue-goals.test.ts` | Two active goals with one and two tasks. The conversation is lost. The first prompt has each goal text and below it the correct names. |
| `SUP-2: a conversation that continues gets no text` | same | A restart with a conversation that continues sends nothing. |
| `SUP-2: goals arrive also if the board cannot be read` | same | `readBoard` gives `unknown`. The prompt has the two goals and the sentence about the state. |

**Acceptance**

```sh
bun test src/controller/supervision/continue-goals.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of a goal comes from the store and never from the conversation.

### M5-S2-T15 Run two tasks end to end and add the demonstration

- Size: medium
- Depends on: M5-S2-T12, M5-S2-T13, M5-S2-T14
- Implements: none
- Read: docs/build/conventions.md sections 6.4, 7 and 8
- Files: create `tests/e2e/orchestration.test.ts`; create `scripts/dev/demo-m5-s2.ts`

**Goal.** A scripted orchestrator plans two tasks in real workspaces, and a retry keeps the work of the old one.

**Steps**
1. Use `forEachTarget("orchestration", (target) => { ... })` of `src/testing/e2e-target.ts` and the harness `scripted`.
2. Test 1: `mindhead orchestrate` with a goal. Then send the orchestrator the lines `$ mindhead spawn --name protocol '$ echo a > a.txt && git add a.txt && git commit -m a'` and `$ mindhead spawn --name client --after protocol '$ echo b'`. `protocol` starts and `client` waits.
3. Test 2: call `retryTask` of `src/controller/supervision/retry.ts` for `protocol` through the controller of the target. The mirror has the commit `a` as saved work, and one workspace exists for the task.
4. Create `scripts/dev/demo-m5-s2.ts`. Step 1 gives the goal. Step 2 plans the two tasks and prints `mindhead tasks --wide`. Step 3 prints `mindhead show protocol --history` and `mindhead diff protocol` from the terminal of the orchestrator.
5. Step 4 runs `mindhead orchestrate --pause`, plans a third task, prints that it waits, runs `--resume` and prints that it starts. Step 5 drops `client` with `mindhead task drop client` and prints the board.
6. Print `STEP <n> OK: <text>` after each step and `M5-S2 DEMO PASSED` as the last line. Exit with 1 at the first step that fails. Remove all objects at the end.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-6 SUP-10 AGC-19: a dependent task waits in the task queue` | `tests/e2e/orchestration.test.ts` | `mindhead tasks --json` has `protocol` as `started` and `client` as `planned` with the dependency. |
| `SUP-13 SUP-14 SNP-17: a retry saves the work and starts one replacement` | same | The mirror has the commit of the old workspace, the old containers and volumes are absent, and one new workspace runs. |

**Acceptance**

```sh
bun test tests/e2e/orchestration.test.ts
bun scripts/dev/demo-m5-s2.ts
bun run check
```

Expected: `2 pass`, `0 fail`; five lines `STEP <n> OK` and the last line `M5-S2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script and the tests wait for events with a time limit.
- [ ] No container, volume or network of the demonstration stays.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| AGC-19 | `--skill` puts the real files of a skill into the workspace of the task. | M5-S12 |
| AGC-21 | The activity of an agent whose provider is at a usage limit has the provider and the end time. | M5-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M5-S2
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m5-s2.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows `protocol` as `started` and `client` as a task that waits for `protocol`. Step 4 shows a task that starts after `--resume`. The last line is `M5-S2 DEMO PASSED`.
