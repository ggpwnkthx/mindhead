# M5-S2 Goals, tasks and attempts

Milestone: M5 orchestration
Sprint: M5-S2
Depends on: M5-S1
Requirements: AGC 19-27; CLI 14-15; SUP 1-18, 40-45, 57
Specifications: docs/specs/interfaces/agent-command.md, docs/specs/interfaces/command-line.md, docs/specs/orchestration/supervision.md
Tasks: 24
New dependencies: none

## Goal

A person gives a goal to a project, and Mindhead starts the orchestrator of this project.
The orchestrator plans tasks with dependencies, and the controller starts them below the limit of parallel tasks and the start limit.
A retry replaces a workspace without a loss of work.

## Prerequisites

M5-S1 is complete: an agent command goes through `src/agentcmd/run.ts` and `src/controller/agent-command/dispatch.ts`.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
python3 docs/build/tools/plan.py next
```

Expected: exit code 0; `true`; the line `TASK M5-S2-T01 ...`.

## Deliveries

- D1: An orchestrator makes tasks for a goal, and each task gets a workspace (M5-S2-T01, M5-S2-T02, M5-S2-T02b, M5-S2-T03, M5-S2-T04, M5-S2-T09, M5-S2-T14).
- D2: The attempts and limits hold: the start limit, the recovery after a restart, and a retry with and without a complete snapshot (M5-S2-T02, M5-S2-T05, M5-S2-T05b, M5-S2-T06, M5-S2-T07, M5-S2-T08).
- D3: The orchestrator plans and examines tasks with `spawn`, `ls`, `show`, `diff`, `read` and `send` (M5-S2-T02b, M5-S2-T03, M5-S2-T10, M5-S2-T10b, M5-S2-T11, M5-S2-T11b, M5-S2-T12, M5-S2-T12b).
- D4: `mindhead orchestrate` starts an orchestration, and `mindhead tasks` shows the tasks (M5-S2-T01b, M5-S2-T09b, M5-S2-T13, M5-S2-T13b, M5-S2-T13c).
- D5: One script shows two tasks in real workspaces (M5-S2-T15).

## Tasks

### M5-S2-T01 Give a goal and start the orchestrator

- Size: medium
- Depends on: none
- Implements: SUP-1
- Secondary: HRN-64, HRN-65
- Read: docs/specs/orchestration/supervision.md section 4 "Goals and workspaces"; docs/specs/interfaces/data-model.md table 4, row "Goal"
- Files: change `src/shared/records/tasks.ts`; create `src/controller/supervision/goals.ts`; change `src/controller/agent-command/workspace-operations.ts`; change `src/controller/lifecycle/create-workspace.ts`; create `src/controller/supervision/orchestrator.ts`; create `src/controller/supervision/goals.test.ts`
- Gives:
  - `StartInput` in `src/controller/agent-command/workspace-operations.ts`: `type StartInput = { projectId: string; prompt: string; workspaceId?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; skills: string[]; parentId?: string; role?: "orchestrator" | "task" }`
  - `GoalRecord` in `src/shared/records/tasks.ts`: `type GoalRecord = { projectId: string; id: string; text: string; at: number; progress: "active" | "ended" }`
  - `activeGoals` in `src/controller/supervision/goals.ts`: `activeGoals(ctx: AgentCommandContext, projectId: string): { id: string; record: GoalRecord }[]`
  - `addGoal` in `src/controller/supervision/goals.ts`: `addGoal(ctx: AgentCommandContext, projectId: string, text: string): Promise<Outcome<{ id: string }>>`
  - `beginGoal` in `src/controller/supervision/orchestrator.ts`: `beginGoal(ctx: AgentCommandContext, projectId: string, text?: string, hostId?: string): Promise<Outcome<{ workspaceId: string; started: boolean }>>`
  - `orchestratorOf` in `src/controller/supervision/orchestrator.ts`: `orchestratorOf(ctx: AgentCommandContext, projectId: string): string | undefined // the workspace of the orchestrator`
  - `orchestratorPrompt` in `src/controller/supervision/orchestrator.ts`: `orchestratorPrompt(goals: { id: string; record: GoalRecord }[]): string`
  - `newWorkspaceId` in `src/controller/supervision/orchestrator.ts`: `newWorkspaceId(ctx: AgentCommandContext, tx: Transaction): Outcome<string, "no_free_identifier">`
  - `CreateInput` in `src/controller/lifecycle/create-workspace.ts`: `type CreateInput = { projectId: string; hostId: string; id?: string; name?: string; taskPrompt: string; role?: WorkspaceRecord["role"]; parentId?: string; branch?: string; base?: string; values?: Partial<WorkspaceValues>; known?: KnownValues; operation?: string }`
- Uses:
  - `AgentCommandContext` in `src/controller/agent-command/dispatch.ts`: `type AgentCommandContext = { controller: Controller; store: Store; clock: Clock; ids: IdSource; live: LiveStates; news: AgentNews; workspaces: WorkspaceOperations; skills: SkillCatalog }` (M5-S1-T13)
  - `goalKind` in `src/shared/records/tasks.ts`: `const goalKind: RecordKind<GoalRecord>` (M0-S3-T06)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `reserveId` in `src/controller/data-model/reserve.ts`: `reserveId(tx: Transaction, ids: IdSource, kind: RecordKind<unknown>, kinds: readonly RecordKind<unknown>[]): Outcome<string, "no_free_identifier">` (M0-S3-T03)
  - `checkForOrchestrator` in `src/controller/harnesses/selection.ts`: `checkForOrchestrator(harness: KnownHarness): Outcome<true, "no-structured-source" | "no-status-fixtures" | "not-built-in">` (M3-S3-T10)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: string; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }> } // a member of AgentBench` (M5-S1-T10)
  - `Controller.harnesses` in `src/controller/components/start-controller.ts`: `controller.harnesses: HarnessSet` (M3-S3-T01)
  - `makeWorkspaceRecord` in `src/controller/lifecycle/create-workspace.ts`: `makeWorkspaceRecord(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<CreatedStart, string>>` (M2-S7-T02b)
  - `newShortId` in `src/shared/records/identifiers.ts`: `newShortId(ids: IdSource): string` (M0-S3-T01)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)

**Goal.** The goal is in the store before anything starts, and the project has one orchestrator that gets it.

**Steps**
1. In `tasks.ts`, give `GoalRecord` the field `at` and the two values of `progress`. This is an addition to the specification. The field `orchestratorId` of `ProjectRecord` (M5-S1-T10) reserves the one place of the orchestrator.
2. In `goals.ts`, export `addGoal`, which writes the goal with `active` and a `newShortId` that no goal of the project has, and `activeGoals`, the oldest first. A goal stays `active` until the removal or the reset of its orchestrator (T13c).
3. In `orchestrator.ts`, export `orchestratorOf`: `orchestratorId` of the project if its workspace record exists. Export `orchestratorPrompt`: `You are the orchestrator of this project. Run "mindhead guide" first.`, then for each goal the line `Goal <id>:` and its text.
4. Export `beginGoal`. It first calls `addGoal` if there is a text. If the project has an orchestrator, call `ctx.news.send(tx, <workspace>, <key>, <text>)` in one transaction, with the key `goal:<goal identifier>` and the text `The person gives you a new goal:`, a line feed and the goal. The answer has `started: false`.
5. Export `newWorkspaceId`: `reserveId(tx, ctx.ids, workspaceKind, ALL_RECORD_KINDS)`. Without an orchestrator, `beginGoal` writes one as `orchestratorId` in one transaction. Then it calls `ctx.workspaces.start` with the role `orchestrator`, this `workspaceId`, `orchestratorPrompt(activeGoals(...))`, and the harness and model of `settings.orchestrator`, if they are there.
6. In `workspace-operations.ts`, add `workspaceId` to `StartInput`; `makeWorkspaceRecord` gets it as `id`. In `create-workspace.ts`, add `id` to `CreateInput`. With `id`, `makeWorkspaceRecord` writes the record in one `transact` of its own, after the same checks of project and host. A record with this `id` gives the failure `invalid`.
7. A `failure` of the start removes the reservation. An `unknown` keeps it, so that a second call makes no second orchestrator.
8. Before the reservation, examine the harness with `ctx.controller.harnesses.get` and `checkForOrchestrator`. A refusal gives `failure("harness_not_permitted", "<harness> cannot be an orchestrator: <cause>.")`. The goal stays.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-1: two goals stay after the loss of the conversation` | `src/controller/supervision/goals.test.ts` | The project `empty`, which the test seeds, gets `beginGoal` with `a` and `b`. After `stopController()` and `restartController()`, `activeGoals` gives the texts `a` and `b`. `operations.calls` has one `start`, and the news of its orchestrator has `b`. |
| `SUP-1: a start that is not known keeps the goal and makes no second orchestrator` | same | `startResult` is `unknown("connection_lost", ...)`. The goal is in the store, and the next `beginGoal` adds no `start` to `operations.calls`. |
| `SUP-1: a start that fails lets the person try again` | same | `startResult` is `failure("start_failed", "no space")`. The answer has the message `no space`, the goal stays, and the next `beginGoal` with a good result starts one orchestrator. |
| `HRN-64: a harness without a structured source is refused for the orchestrator` | same | The project has the harness `shell`. `beginGoal` gives `harness_not_permitted`, and `operations.calls` is `[]`. |
| `HRN-65: a harness without complete status fixtures is refused for the orchestrator` | same | The bench gets a built-in definition `unfinished` that is a copy of the scripted one with `fixtures: "incomplete"`. `beginGoal` gives `harness_not_permitted`. |

**Acceptance**

```sh
bun test src/controller/supervision/goals.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The goal text is in the store before the start of the workspace.
- [ ] Only `beginGoal` writes `orchestratorId` in this card, in a transaction that reads it first.

**Out of scope.** The command `mindhead orchestrate` (T01b). The complete guide (M5-S5).

### M5-S2-T01b Give a goal from the command line

- Size: medium
- Depends on: M5-S2-T01
- Implements: none
- Secondary: CLI-14
- Read: docs/specs/interfaces/command-line.md table 2, row `orchestrate`; docs/specs/interfaces/server-interface.md table 24, row `orchestrator.begin`
- Files: create `src/controller/supervision/calls.ts`; change `src/controller/server-interface/state.ts`; create `src/cli/commands/orchestrate.ts`; change `src/cli/command.ts`; create `src/cli/commands/orchestrate.test.ts`
- Gives:
  - `supervisionHandlers` in `src/controller/supervision/calls.ts`: `supervisionHandlers(controller: Controller): Map<string, Handler>`
  - `ORCHESTRATE_COMMANDS` in `src/cli/commands/orchestrate.ts`: `const ORCHESTRATE_COMMANDS: CommandSpec[]`
- Uses:
  - `beginGoal` in `src/controller/supervision/orchestrator.ts`: `beginGoal(ctx: AgentCommandContext, projectId: string, text?: string, hostId?: string): Promise<Outcome<{ workspaceId: string; started: boolean }>>` (M5-S2-T01)
  - `agentCommandContext` in `src/controller/agent-command/dispatch.ts`: `agentCommandContext(controller: Controller): AgentCommandContext` (M5-S1-T01)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `orchestrator.begin` in `src/shared/api/tasks.ts`: `orchestrator.begin({ projectId: string; goal?: string; template?: { id: string; values: Record<string, string> }; crew?: Crew; hostId?: string; force?: string }): { workspace: Workspace; delivery?: Delivery }` (M4-S1-T09)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: StateObjects }` (M4-S1-T01c)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `findProject` in `src/cli/select.ts`: `findProject(option: string | undefined, repository: Outcome<Found<Repository>, "git-failed">, projects: readonly (NamedObject & { source: string })[]): Outcome<NamedObject, "absent" | "ambiguous" | "ask-for-project">` (M3-S2-T05)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `serveBench` in `src/testing/agent-bench.ts`: `serveBench(): Promise<{ bench: AgentBench; home: string; call(method: string, params: unknown): Promise<{ status: number; body: unknown }>; setLosses(workspace: string, causes: string[]): void; stop(): Promise<void> }> // the seeded bench behind a real server` (M5-S1-T08c)
  - `readRepository` in `src/cli/repository.ts`: `readRepository(cwd: string, clock: Clock): Promise<Outcome<Found<Repository>, "git-failed">>` (M3-S2-T05)

**Goal.** `mindhead orchestrate "<goal>"` sends the goal to the one orchestrator of the project.

**Steps**
1. In `calls.ts`, export `supervisionHandlers` with the handler of `orchestrator.begin`. It calls `beginGoal(agentCommandContext(controller), projectId, goal, hostId)`. The answer has the `Workspace` object of the orchestrator from the result of `state`, and `delivery: { status: "waits" }` if `started` is `false`.
2. Store a `crew` of the call as `settings.orchestrator` first. A `template` gives `function-not-available` until M5-S10. Map the reasons: `harness_not_permitted` to `harness-not-available`, an absent project to `object-not-known`, each other reason to `state-not-permitted`.
3. Add `supervisionHandlers(controller)` to `productHandlers`.
4. In `orchestrate.ts`, export `ORCHESTRATE_COMMANDS` with `orchestrate ["<goal>"] [--project <name>] [--host <name>]`, and add the list to `COMMANDS`. It finds the project with `findProject`, which gets `readRepository(context.cwd, context.clock)`, and calls `orchestrator.begin`.
5. Print `<workspace name> starts with the goal.` for a new orchestrator, and `<workspace name> gets the goal.` for a present one. Without a goal and with an orchestrator, print `The orchestrator of <project> is <workspace name>.`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-14: two goals go to one orchestrator` | `src/cli/commands/orchestrate.test.ts` | Each test of this card uses `serveBench` and gives its `home` to `runCli`. The test seeds the project `empty` without an orchestrator and runs `orchestrate "a" --project empty` and `orchestrate "b" --project empty`. The two exit codes are 0. The outputs have `starts with the goal.` and `gets the goal.`, and `empty` has one workspace with the role `orchestrator` and two goals. |
| `CLI-14: a project that is not known starts nothing` | same | `orchestrate "a" --project none` gives the exit code 1, and the store has no goal. |

**Acceptance**

```sh
bun test src/cli/commands/orchestrate.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The CLI sends the identifier of the project and not its name.
- [ ] `calls.ts` is the only file that has handlers for `orchestrator.*` and `task.*`.

**Out of scope.** The options for issues and settings (T13), and `--reset` and `--remove` (T13c).

### M5-S2-T02 Plan a task and start its workspace

- Size: medium
- Depends on: M5-S2-T01
- Implements: SUP-11
- Secondary: DAT-11
- Read: docs/specs/orchestration/supervision.md section 4 "Attempts and recovery"; docs/specs/interfaces/data-model.md table 4, rows "Task", "Attempt" and "Task history"
- Files: change `src/shared/records/tasks.ts`; create `src/controller/supervision/attempts.ts`; create `src/controller/supervision/task-queue.ts`; change `src/controller/agent-command/workspace-operations.ts`; change `src/testing/agent-bench.ts`; create `src/controller/supervision/attempts.test.ts`
- Gives:
  - `TaskOptions` in `src/shared/records/tasks.ts`: `type TaskOptions = { from?: string; hostId?: string; harness?: string; model?: string; skills: string[]; expectMs?: number; why?: string }`
  - `TaskHold` in `src/shared/records/tasks.ts`: `type TaskHold = { cause: "start_failed" | "start_limit" | "host_full" | "host_not_known" | "removal" | "host_lost"; text: string; at: number }`
  - `TaskRecord` in `src/shared/records/tasks.ts`: `type TaskRecord = { projectId: string; id: string; name: string; prompt: string; status: string; position: number; dependencies: string[]; reasons: string[]; currentAttempt?: number; historyCut?: boolean; options?: TaskOptions; hold?: TaskHold; goalId?: string }`
  - `AttemptRecord` in `src/shared/records/tasks.ts`: `type AttemptRecord = { projectId: string; taskId: string; number: number; hostId: string; harness: string; model?: string; skills: string[]; workspaceId: string; at: number; result?: "started" | "failed"; cause?: string } // no result: the start is open`
  - `startEnd` in `src/controller/agent-command/workspace-operations.ts`: `startEnd(workspaceId: string): Promise<Outcome<true, "start_failed">> // a member of WorkspaceOperations; the end of the state "creating"`
  - `beginAttempt` in `src/controller/supervision/attempts.ts`: `beginAttempt(ctx: AgentCommandContext, projectId: string, taskId: string): Promise<Outcome<{ number: number; record: AttemptRecord }>>`
  - `endAttemptStart` in `src/controller/supervision/attempts.ts`: `endAttemptStart(ctx: AgentCommandContext, projectId: string, taskId: string, number: number, result: Outcome<unknown>): Promise<Outcome<true>>`
  - `runTaskQueue` in `src/controller/supervision/task-queue.ts`: `runTaskQueue(ctx: AgentCommandContext, projectId: string): Promise<void>`
- Uses:
  - `AgentCommandContext` in `src/controller/agent-command/dispatch.ts`: `type AgentCommandContext = { controller: Controller; store: Store; clock: Clock; ids: IdSource; live: LiveStates; news: AgentNews; workspaces: WorkspaceOperations; skills: SkillCatalog }` (M5-S1-T13)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `attemptKind` in `src/shared/records/tasks.ts`: `const attemptKind: RecordKind<AttemptRecord>` (M0-S3-T06)
  - `WorkspaceOperations` in `src/controller/agent-command/workspace-operations.ts`: `interface WorkspaceOperations { start(input: StartInput): Promise<Outcome<{ id: string; name: string }>>; remove(workspaceId: string, by: string, reason?: string): Promise<Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }>> }` (M5-S1-T10)
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(controller: Controller, workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>` (M3-S9-T01)
  - `orchestratorOf` in `src/controller/supervision/orchestrator.ts`: `orchestratorOf(ctx: AgentCommandContext, projectId: string): string | undefined // the workspace of the orchestrator` (M5-S2-T01)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: string; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }> } // a member of AgentBench` (M5-S1-T10)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)
  - `liveStates` in `src/controller/agent-command/live-states.ts`: `liveStates(controller: Controller): LiveStates` (M5-S1-T08)
  - `addTaskEvent` in `src/controller/data-model/task-history.ts`: `addTaskEvent(tx: Transaction, event: { projectId: string; taskId: string; at: number; by: RecordActor; type: string; evidence?: Record<string, unknown>; testException?: boolean }): number // the number of the event; the store has evidence as JSON text` (M5-S1-T14)
  - `valuesForWorkspace` in `src/controller/projects/workspace-values.ts`: `valuesForWorkspace(request: Partial<WorkspaceValues>, project: ProjectRecord): WorkspaceValues` (M1-S5-T06)
  - `newWorkspaceId` in `src/controller/supervision/orchestrator.ts`: `newWorkspaceId(ctx: AgentCommandContext, tx: Transaction): Outcome<string, "no_free_identifier">` (M5-S2-T01)

**Goal.** The task queue starts a planned task, and the attempt is in the store before the first operation of the start.

**Steps**
1. In `tasks.ts`, add the new fields of `TaskRecord` and `AttemptRecord` (additions to the specification). An absent `options` counts as `{ skills: [] }`.
2. In `workspace-operations.ts`, add the member `startEnd` to `WorkspaceOperations`. It waits with `onChange` of `liveStates(controller)` until the stored state is not `creating`: `running` gives `success`, and `error` gives `failure("start_failed", <the cause>)`. The bench has the result in `operations.startEndResult`, with `success(true)` as the default.
3. In `attempts.ts`, export `beginAttempt`. In one transaction it writes the attempt with the next number, the host, harness, model and skills of the task or else of `valuesForWorkspace({}, <project record>)`, and an identifier of `newWorkspaceId`. It sets the task to `started` with this `currentAttempt`, and adds the event `started` with `addTaskEvent`.
4. Export `endAttemptStart`. `success` writes the result `started`. `failure` writes `failed` and the cause, sets the task to `planned` with the hold `start_failed` and adds the event `start_failed`. `unknown` changes nothing: the attempt stays open.
5. In `task-queue.ts`, export `runTaskQueue`. For each `planned` task without a hold, by `position`: `beginAttempt`, then `ctx.workspaces.start` with the identifier of the attempt, the role `task`, the task name as the name, and `base`. Then `startEnd`, and `endAttemptStart` with the first result that is not `success`, or with `success`.
6. `base` is `options.from`, or the commit of `fetchWorkspaceHead` for the workspace of `orchestratorOf`. If this commit is not known, the start does not begin: call `endAttemptStart` with this result.
7. One run at a time for each project: a second call during a run lets the present one do one more pass. `runTaskQueue` resolves when each `start` of its pass was sent, and not at the end of the starts.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-11: the attempt is in the store before the first operation of the start` | `src/controller/supervision/attempts.test.ts` | The test seeds the planned task `db`, and `operations.startResult` is a promise that does not resolve. At the call of `start`, the store has the attempt 1 of `db` with the same workspace identifier, and `db` is `started`. |
| `SUP-11: a start that fails stays as an attempt` | same | `startEndResult` is `failure("start_failed", "no space")`. The attempt 1 has `failed` and `no space`, and `db` is `planned` with the hold `start_failed`. A second `runTaskQueue` adds no `start`. |
| `SUP-11: a start that is not known stays open` | same | `startResult` is `unknown("connection_lost", ...)`. The attempt 1 has no `result`, `db` is `started`, and a second `runTaskQueue` adds no `start`. |
| `DAT-11: two attempts name the correct workspace identifiers` | same | The attempt 1 of `api` is in `api-1`. After the test changes the `name` of its record to `other`, and after a second `beginAttempt`, `api` has two attempts. The first leads to the record with the name `other`, and the second has a different identifier. |

**Acceptance**

```sh
bun test src/controller/supervision/attempts.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `beginAttempt` makes an attempt record.
- [ ] A task refers to its attempts by number and to a workspace by identifier, never by a workspace name.

**Out of scope.** `mindhead spawn` (T02b). Dependencies (T03), places (T04), the start limit (T05).

**Common mistakes.** Do not start the workspace inside the transaction. The record comes first, then the remote operation.

### M5-S2-T02b Plan a task with `mindhead spawn`

- Size: medium
- Depends on: M5-S2-T02
- Implements: AGC-19
- Read: docs/specs/interfaces/agent-command.md section 4 "Tasks and names" with table 3
- Files: create `src/controller/supervision/plan.ts`; change `src/controller/agent-command/dispatch.ts`; change `src/agentcmd/commands/spawn.ts`; create `src/controller/supervision/plan.test.ts`
- Gives:
  - `PlanInput` in `src/controller/supervision/plan.ts`: `type PlanInput = { prompt: string; name?: string; from?: string; after?: string[]; because?: string; why?: string; host?: string; harness?: string; model?: string; expect?: string; skills?: string[] }`
  - `planTask` in `src/controller/supervision/plan.ts`: `planTask(ctx: AgentCommandContext, caller: AgentCaller, params: PlanInput): Promise<Outcome<{ name: string; state: "starts" | "waits"; reason?: string }>>`
- Uses:
  - `runTaskQueue` in `src/controller/supervision/task-queue.ts`: `runTaskQueue(ctx: AgentCommandContext, projectId: string): Promise<void>` (M5-S2-T02)
  - `TaskOptions` in `src/shared/records/tasks.ts`: `type TaskOptions = { from?: string; hostId?: string; harness?: string; model?: string; skills: string[]; expectMs?: number; why?: string }` (M5-S2-T02)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `AGENT_HANDLERS` in `src/controller/agent-command/dispatch.ts`: `const AGENT_HANDLERS: Record<string, AgentHandler>` (M5-S1-T01)
  - `AgentCaller` in `src/controller/agent-command/dispatch.ts`: `type AgentCaller = { workspaceId: string; workspaceName: string; projectId: string; role: "orchestrator" | "task" | "independent"; taskId?: string; taskName?: string }` (M5-S1-T01)
  - `runSpawn` in `src/agentcmd/commands/spawn.ts`: `runSpawn(args: string[], io: AgentCommandIo): Promise<number>` (M5-S1-T10b)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `newShortId` in `src/shared/records/identifiers.ts`: `newShortId(ids: IdSource): string` (M0-S3-T01)
  - `taskNameFrom` in `src/controller/data-model/names.ts`: `taskNameFrom(input: string): Outcome<string, "empty">` (M0-S3-T04)
  - `addTaskEvent` in `src/controller/data-model/task-history.ts`: `addTaskEvent(tx: Transaction, event: { projectId: string; taskId: string; at: number; by: RecordActor; type: string; evidence?: Record<string, unknown>; testException?: boolean }): number // the number of the event; the store has evidence as JSON text` (M5-S1-T14)

**Goal.** `mindhead spawn` of an orchestrator records a task with its options and tells if it starts or waits.

**Steps**
1. In `plan.ts`, export `planTask`, and call it in the handler of `agent.spawn` for the role `orchestrator`. In one transaction it writes the task with a new identifier of `newShortId`, the status `planned`, the next `position`, the prompt and the options, and adds the event `planned` with `addTaskEvent`.
2. The name is `taskNameFrom(name)`, or without `--name` that of the first 40 characters of the prompt. Its `failure` gives `failure("parameter_not_valid", "The task needs a name with a letter or a digit. Use --name.")`. If a task that is not `done` or `dropped` has this name, give `failure("name_in_use", "The task <name> exists. Use mindhead change <name>, or mindhead retry <name>.")`.
3. `host` is the name of a host. A name that is not known gives `failure("host_not_known", "There is no host <name>.")`.
4. `expect` has the form `<number>m` or `<number>h` with a number from 1 to 999 (addition to the specification). A different form gives `failure("parameter_not_valid", "The estimate has the form 20m or 2h.")`.
5. `after`, `because` and `why` give the failure `not_available` until T03.
6. After the write, start `runTaskQueue` and read the task again. `starts` is for the status `started`. `waits` has the text of its hold as `reason`, or `a free place`.
7. In `runSpawn`, print `<name> starts.` or `<name> waits: <reason>.`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-19: spawn prints the name and that the task starts` | `src/controller/supervision/plan.test.ts` | `runInProcess("lead-shop", ["spawn", "x", "--name", "db"])` prints `db starts.` with `exitCode` 0. `operations.calls` has one `start` with the prompt `x` and the role `task`. |
| `AGC-19: spawn keeps each option of table 3` | same | With `--from main --host local --harness scripted --model m --expect 20m --skill lint-rules`, the task record has `main`, the identifier of the host, `scripted`, `m`, `expectMs` 1200000 and `["lint-rules"]`. |
| `AGC-19: spawn with a bad estimate makes no task` | same | `--expect soon` gives `exitCode` 1 and `The estimate has the form 20m or 2h.`. The number of tasks does not change. |
| `AGC-19: a second task with the same name is refused` | same | `spawn "y" --name api` gives `exitCode` 1, and `stderr` has `mindhead change api` and `mindhead retry api`. |

**Acceptance**

```sh
bun test src/controller/supervision/plan.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `planTask` starts no workspace by itself.
- [ ] Each option of table 3 is in `PlanInput`.

### M5-S2-T03 Hold a task until its dependencies are done

- Size: medium
- Depends on: M5-S2-T02b
- Implements: AGC-20, SUP-4, SUP-5, SUP-6, SUP-8, SUP-9
- Read: docs/specs/orchestration/supervision.md section 4 "The task queue"; docs/specs/interfaces/agent-command.md section 4 "Tasks and names"
- Files: create `src/controller/supervision/dependencies.ts`; change `src/controller/supervision/plan.ts`; change `src/controller/supervision/task-queue.ts`; change `src/controller/agent-command/change-task.ts`; change `src/testing/agent-bench.ts`; create `src/controller/supervision/dependencies.test.ts`
- Gives:
  - `resolveDependencies` in `src/controller/supervision/dependencies.ts`: `resolveDependencies(tx: { list: Transaction["list"] }, projectId: string, names: string[]): Outcome<string[], "task_not_known" | "task_dropped">`
  - `findCycle` in `src/controller/supervision/dependencies.ts`: `findCycle(tasks: { id: string; name: string; after: string[] }[], changed: { id: string; after: string[] }): string[] | undefined // the names of the cycle`
  - `openDependencies` in `src/controller/supervision/dependencies.ts`: `openDependencies(ctx: AgentCommandContext, projectId: string, taskId: string): { id: string; name: string; status: string }[]`
  - `setTaskDone` in `src/testing/agent-bench.ts`: `setTaskDone(name: string): Promise<void> // a member of AgentBench; sets the status "done" and runs the task queue`
- Uses:
  - `planTask` in `src/controller/supervision/plan.ts`: `planTask(ctx: AgentCommandContext, caller: AgentCaller, params: PlanInput): Promise<Outcome<{ name: string; state: "starts" | "waits"; reason?: string }>>` (M5-S2-T02b)
  - `changeTask` in `src/controller/agent-command/change-task.ts`: `changeTask(ctx: AgentCommandContext, caller: AgentCaller, params: { name: string; prompt: string; after?: string[] }): Promise<Outcome<{ name: string }, "task_not_known" | "task_started" | "not_available">>` (M5-S1-T14)
  - `runTaskQueue` in `src/controller/supervision/task-queue.ts`: `runTaskQueue(ctx: AgentCommandContext, projectId: string): Promise<void>` (M5-S2-T02)
  - `Transaction` in `src/controller/store/store.ts`: `interface Transaction { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): void; delete(key: RecordKey): void }` (M0-S2-T03)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `TaskOptions` in `src/shared/records/tasks.ts`: `type TaskOptions = { from?: string; hostId?: string; harness?: string; model?: string; skills: string[]; expectMs?: number; why?: string }` (M5-S2-T02)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: string; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }> } // a member of AgentBench` (M5-S1-T10)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)

**Goal.** A task with `--after` starts only when each named task is `done`. A reason from `--because` holds nothing.

**Steps**
1. In `dependencies.ts`, export `resolveDependencies`. A name selects the task with this name that is not `done` or `dropped`, else the newest `done` task. If only a dropped task has the name, give `failure("task_dropped", "The task <name> is dropped.")`. No task gives `failure("task_not_known", "There is no task <name>.")`.
2. Export `findCycle`, a pure function, and `openDependencies`: each dependency whose status is not `done`. A dropped dependency stays open.
3. `planTask` and `changeTask` store the identifiers in `dependencies`. In the transaction of the write, a cycle gives `failure("dependency_cycle", "These tasks wait for each other: <names with a comma>.")`, and nothing changes.
4. `changeTask` with `after` replaces the complete list. An empty list removes all dependencies. Remove its failure `not_available`. After the write, call `runTaskQueue`.
5. `planTask` stores `because` as the identifier in `reasons` and `why` in `options.why`. `why` without `because` gives `failure("parameter_not_valid", "The option --why needs --because.")`. A name in `because` that is not known gives `task_not_known`.
6. `runTaskQueue` starts no task with an open dependency. `planTask` then gives `waits` with the reason `it needs <names with a comma>`.
7. A new task can have the name of a `dropped` task and gets its own identifier. The dependent task keeps the identifier of the old one.
8. Add `setTaskDone` to `AgentBench`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-4: an unknown and a dropped dependency are refused` | `src/controller/supervision/dependencies.test.ts` | The test seeds the dropped task `old` and the planned task `web`. `spawn "x" --after none`, `spawn "x" --after old`, `change web "x" --after none` and `change web "x" --after old` give `exitCode` 1, and no record changes. |
| `SUP-5: a link that makes a cycle is refused` | same | For two and for three planned tasks, the last `change --after` of the cycle gives `These tasks wait for each other:` with their names. The stored dependencies are the same as before. |
| `SUP-6: a task waits until each dependency is done` | same | `client` has the dependencies `a` and `b`. `spawn` prints `client waits: it needs a, b.`. After `setTaskDone("a")`, it is `planned`. After `setTaskDone("b")`, `operations.calls` has its `start`. |
| `SUP-8: a replacement can have the name of a dropped task` | same | `old` is dropped. `spawn "x" --name old` gives `exitCode` 0 and a task with a different identifier. |
| `SUP-9: a dependency on the old task stays until a change` | same | `web` depends on the dropped `old`, and the replacement `old` is `done`. `web` stays `planned`. After `change web "x" --after old`, it is `started`. |
| `AGC-20: a reason does not hold a task` | same | `spawn "x" --name n --because api` prints `n starts.`, and its record has `api` in `reasons` and `[]` in `dependencies`. `spawn "y" --why "a reason"` gives `exitCode` 1 with `The option --why needs --because.`. |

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
- Secondary: HRN-64, HRN-65
- Read: docs/specs/orchestration/supervision.md section 4 "The task queue"; docs/specs/interfaces/server-interface.md table 16, row `Crew`
- Files: create `src/controller/supervision/crew.ts`; create `src/controller/supervision/places.ts`; change `src/controller/supervision/task-queue.ts`; change `src/controller/supervision/plan.ts`; change `src/testing/agent-bench.ts`; create `src/controller/supervision/places.test.ts`
- Gives:
  - `Crew` in `src/controller/supervision/crew.ts`: `type Crew = { harness: string; model?: string; harnesses: string[]; allowedModels?: Record<string, string[]>; hosts: string[]; atOnce: number; assessor?: { harness: string; model?: string }; paused?: "person" | "limit" }`
  - `readCrew` in `src/controller/supervision/crew.ts`: `readCrew(ctx: AgentCommandContext, projectId: string): Crew`
  - `checkCrewChoice` in `src/controller/supervision/crew.ts`: `checkCrewChoice(ctx: AgentCommandContext, projectId: string, choice: { hostId?: string; harness?: string; model?: string }): Outcome<true, "not_in_crew" | "harness_not_permitted">`
  - `usedPlaces` in `src/controller/supervision/places.ts`: `usedPlaces(ctx: AgentCommandContext, projectId: string): { taskId: string; workspaceId: string }[]`
  - `onSupervisionEvent` in `src/controller/supervision/task-queue.ts`: `onSupervisionEvent(ctx: AgentCommandContext, projectId: string): Promise<void> // a place, a task or the crew changed`
- Uses:
  - `runTaskQueue` in `src/controller/supervision/task-queue.ts`: `runTaskQueue(ctx: AgentCommandContext, projectId: string): Promise<void>` (M5-S2-T02)
  - `planTask` in `src/controller/supervision/plan.ts`: `planTask(ctx: AgentCommandContext, caller: AgentCaller, params: PlanInput): Promise<Outcome<{ name: string; state: "starts" | "waits"; reason?: string }>>` (M5-S2-T02b)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `attemptKind` in `src/shared/records/tasks.ts`: `const attemptKind: RecordKind<AttemptRecord>` (M0-S3-T06)
  - `checkForOrchestrator` in `src/controller/harnesses/selection.ts`: `checkForOrchestrator(harness: KnownHarness): Outcome<true, "no-structured-source" | "no-status-fixtures" | "not-built-in">` (M3-S3-T10)
  - `setLive` in `src/testing/agent-bench.ts`: `setLive(workspace: string, value: { shown?: Partial<ShownState>; agent?: Partial<AgentView> }): void // a member of AgentBench; makes one change of LiveStates` (M5-S1-T08)
  - `setTaskDone` in `src/testing/agent-bench.ts`: `setTaskDone(name: string): Promise<void> // a member of AgentBench; sets the status "done" and runs the task queue` (M5-S2-T03)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: string; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }> } // a member of AgentBench` (M5-S1-T10)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `Controller.harnesses` in `src/controller/components/start-controller.ts`: `controller.harnesses: HarnessSet` (M3-S3-T01)
  - `valuesForWorkspace` in `src/controller/projects/workspace-values.ts`: `valuesForWorkspace(request: Partial<WorkspaceValues>, project: ProjectRecord): WorkspaceValues` (M1-S5-T06)

**Goal.** The task queue fills each free place without a further request.

**Steps**
1. In `crew.ts`, export `readCrew` with the values of `settings.orchestrator` of the project. The defaults: `harness` and `hosts` from `valuesForWorkspace({}, <project record>)`, `harnesses` with this one harness, no limit for the models, and `atOnce` from `PARALLEL_TASKS_DEFAULT = 4` (addition to the specification).
2. Export `checkCrewChoice`. Another value gives `failure("not_in_crew", "<value> is not permitted. Permitted: <values with a comma>.")`. For the harness, or that of the crew without one, call `controller.harnesses.get` and `checkForOrchestrator`; a refusal gives `failure("harness_not_permitted", "<harness> cannot do a task of an orchestrator: <cause>.")`. `planTask` calls it before the write.
3. In `places.ts`, export `usedPlaces`: each task with the status `started`, except one whose workspace has the stored state `stopped` or `error`. A workspace whose state is not known uses its place.
4. A task with the status `done` or `dropped` uses no place. Its workspace stays until its removal.
5. `runTaskQueue` starts tasks by `position` until `atOnce` places are in use, and does not wait for the end of one start before the next. A task without a place gets no hold, and `planTask` gives the reason `a free place`.
6. If `start` gives a failure with the reason `host_full`, write the hold `host_full` with its message. `runTaskQueue` removes this hold when a workspace of the same host ended.
7. In `task-queue.ts`, export `onSupervisionEvent`, which calls `runTaskQueue`. Call it after a change of the crew, of a task status and, through `ctx.live.onChange(run)`, of the stored state of a workspace of the project.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-10: two independent tasks run at the same time` | `src/controller/supervision/places.test.ts` | With `atOnce` 3 and `api` in use, `spawn "a"` and `spawn "b"` give two open calls of `start` before one of them resolves. |
| `SUP-10: the next task starts when a place becomes free` | same | With `atOnce` 1, `spawn "x" --name b` prints `b waits: a free place.`. After `setTaskDone("api")`, `operations.calls` has the `start` of `b` without a further command. |
| `SUP-10: a place is in use when the state is not known` | same | With `atOnce` 1 and `setLive("api-1", { shown: { state: "unreachable" } })`, the task `b` has no `start`. |
| `SUP-10: a value outside the crew is refused` | same | `spawn "x" --model other` with the `allowedModels` `{ scripted: ["m"] }` gives `exitCode` 1 and `other is not permitted. Permitted: m.`. The number of tasks does not change. |
| `HRN-64: a harness without a structured source is refused in spawn` | same | The crew has `shell` in `harnesses`. `spawn "x" --harness shell` gives `exitCode` 1 and `shell cannot do a task of an orchestrator`. |
| `HRN-65: a harness without complete status fixtures is refused in spawn` | same | The built-in definition `unfinished` with `fixtures: "incomplete"` is in `harnesses`. `spawn "x" --harness unfinished` gives `exitCode` 1 and no task. |

**Acceptance**

```sh
bun test src/controller/supervision/places.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `usedPlaces` is the only function that counts places.
- [ ] `PARALLEL_TASKS_DEFAULT` has its unit and a comment that the specifications give no value.

**Out of scope.** The release of places after a stop and a lost host (M5-S3).

**Common mistakes.** Do not count a state that is not known as a free place.

### M5-S2-T05 Count attempts against the start limit

- Size: medium
- Depends on: M5-S2-T04
- Implements: SUP-15, SUP-16, SUP-18, SUP-44
- Read: docs/specs/orchestration/supervision.md section 4 "Attempts and recovery"
- Files: create `src/controller/supervision/start-limit.ts`; change `src/shared/records/projects.ts`; change `src/controller/supervision/attempts.ts`; change `src/controller/supervision/task-queue.ts`; create `src/controller/supervision/start-limit.test.ts`
- Gives:
  - `START_LIMIT` in `src/controller/supervision/start-limit.ts`: `const START_LIMIT = 30 // attempts, SUP-44`
  - `attemptsLeft` in `src/controller/supervision/start-limit.ts`: `attemptsLeft(tx: { list: Transaction["list"]; get: Transaction["get"] }, projectId: string): { used: number; left: number }`
  - `pauseStarts` in `src/controller/supervision/start-limit.ts`: `pauseStarts(ctx: AgentCommandContext, projectId: string, paused: boolean): Promise<Outcome<true>>`
- Uses:
  - `beginAttempt` in `src/controller/supervision/attempts.ts`: `beginAttempt(ctx: AgentCommandContext, projectId: string, taskId: string): Promise<Outcome<{ number: number; record: AttemptRecord }>>` (M5-S2-T02)
  - `runTaskQueue` in `src/controller/supervision/task-queue.ts`: `runTaskQueue(ctx: AgentCommandContext, projectId: string): Promise<void>` (M5-S2-T02)
  - `onSupervisionEvent` in `src/controller/supervision/task-queue.ts`: `onSupervisionEvent(ctx: AgentCommandContext, projectId: string): Promise<void> // a place, a task or the crew changed` (M5-S2-T04)
  - `attemptKind` in `src/shared/records/tasks.ts`: `const attemptKind: RecordKind<AttemptRecord>` (M0-S3-T06)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `Transaction` in `src/controller/store/store.ts`: `interface Transaction { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): void; delete(key: RecordKey): void }` (M0-S2-T03)
  - `AgentCommandContext` in `src/controller/agent-command/dispatch.ts`: `type AgentCommandContext = { controller: Controller; store: Store; clock: Clock; ids: IdSource; live: LiveStates; news: AgentNews; workspaces: WorkspaceOperations; skills: SkillCatalog }` (M5-S1-T13)
  - `askQuestion` in `src/controller/agent-command/questions.ts`: `askQuestion(ctx: AgentCommandContext, caller: AgentCaller, params: { text: string }): Promise<Outcome<{ id: string; wait: boolean }>>` (M5-S1-T06)
  - `newsOf` in `src/testing/agent-bench.ts`: `newsOf(workspace: string): string[] // a member of AgentBench; the texts of the news that wait` (M5-S1-T08)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: string; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }> } // a member of AgentBench` (M5-S1-T10)

**Goal.** After 30 attempts, no task of the project starts until a person renews the limit.

**Steps**
1. In `projects.ts`, add `startLimit?: { renewedAt: number; attemptsBefore: number }` to `ProjectRecord` (addition to the specification). `attemptsBefore` is the number of all attempts of the project at the renewal.
2. In `start-limit.ts`, export `START_LIMIT` and `attemptsLeft`. `used` is the number of attempt records of all tasks of the project minus `attemptsBefore`.
3. `beginAttempt` reads `attemptsLeft` in its own transaction. With 0 left, it writes no attempt and gives `failure("start_limit", "The project used 30 of 30 attempts.")`. When the attempt 30 is written, set `settings.orchestrator.paused` to `limit` in the same transaction.
4. Export `pauseStarts`. `true` sets `paused` to `person`. `false` removes `paused` and writes `startLimit` in one transaction, and then calls `onSupervisionEvent`.
5. `runTaskQueue` starts nothing while `paused` is set. It writes to each `planned` task without a hold the hold `start_limit` with the text `the start limit` for `limit`, or `the person paused new starts` for `person`. Without `paused`, it removes these holds first.
6. The limit and the pause stop no news: only `beginAttempt` and `runTaskQueue` read them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-15: the count is the number of attempts, also after a restart` | `src/controller/supervision/start-limit.test.ts` | Three failed starts of one task, then `stopController()` and `restartController()`. `attemptsLeft` gives `used` 3 more than before the test. |
| `SUP-44: attempt 31 is refused and a renewal gives 30 more` | same | First starts, second attempts of a task and failed starts give 30 attempts. The next `beginAttempt` gives `start_limit`. After `pauseStarts(ctx, shop, false)`, 30 more succeed and the next is refused. |
| `SUP-16: a planned task waits at the limit and starts after the renewal` | same | With a free place and 30 used attempts, the task has the hold `start_limit`. After the renewal, `operations.calls` has its `start`. |
| `SUP-18: a question goes to the orchestrator at the limit` | same | At the limit, `agent.ask` of `api-1` writes one question with the receiver `id("lead-shop")`, and `agent.report` of `api-1` gives one entry in `newsOf("lead-shop")`. |

**Acceptance**

```sh
bun test src/controller/supervision/start-limit.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The check and the write of the attempt are in one transaction.
- [ ] `START_LIMIT` is in one file.

**Out of scope.** The notice for the person and the method `orchestrator.pause` (T05b).

**Common mistakes.** Do not delete attempt records to renew the limit. The history needs them.

### M5-S2-T05b Tell the person about the start limit

- Size: medium
- Depends on: M5-S2-T05, M5-S2-T01b
- Implements: SUP-17, SUP-45
- Read: docs/specs/orchestration/supervision.md section 4 "Attempts and recovery"; docs/specs/window/navigation.md table 2, row "A project at its start limit"
- Files: create `src/controller/supervision/person-notices.ts`; change `src/controller/agent-command/dispatch.ts`; change `src/controller/supervision/start-limit.ts`; change `src/controller/supervision/calls.ts`; change `src/testing/agent-bench.ts`; create `src/controller/supervision/person-notices.test.ts`
- Gives:
  - `PersonNotices` in `src/controller/supervision/person-notices.ts`: `interface PersonNotices { tell(notice: { key: string; what: string; cause: string; nextStep: string }): void; end(key: string): void }`
  - `personNotices` in `src/controller/supervision/person-notices.ts`: `personNotices(controller: Controller): PersonNotices`
  - `AgentCommandContext` in `src/controller/agent-command/dispatch.ts`: `type AgentCommandContext = { controller: Controller; store: Store; clock: Clock; ids: IdSource; live: LiveStates; news: AgentNews; workspaces: WorkspaceOperations; skills: SkillCatalog; person: PersonNotices }`
  - `told` in `src/testing/agent-bench.ts`: `told: { key: string; what: string; cause: string; nextStep: string }[] // a member of AgentBench; the notices for the person`
- Uses:
  - `Problems` in `src/controller/diagnostics/problems.ts`: `interface Problems { raise(key: string, error: ErrorBody): void; end(key: string): void; present(): readonly Problem[]; onChange(listener: (event: { kind: "raised" | "changed" | "ended"; problem: Problem }) => void): () => void }` (M0-S4-T08)
  - `makeError` in `src/shared/errors/error-message.ts`: `makeError(input: Omit<ErrorBody, "cause"> & { cause: ErrorCause }): ErrorBody` (M0-S4-T06)
  - `pauseStarts` in `src/controller/supervision/start-limit.ts`: `pauseStarts(ctx: AgentCommandContext, projectId: string, paused: boolean): Promise<Outcome<true>>` (M5-S2-T05)
  - `attemptsLeft` in `src/controller/supervision/start-limit.ts`: `attemptsLeft(tx: { list: Transaction["list"]; get: Transaction["get"] }, projectId: string): { used: number; left: number }` (M5-S2-T05)
  - `agentCommandContext` in `src/controller/agent-command/dispatch.ts`: `agentCommandContext(controller: Controller): AgentCommandContext` (M5-S1-T01)
  - `supervisionHandlers` in `src/controller/supervision/calls.ts`: `supervisionHandlers(controller: Controller): Map<string, Handler>` (M5-S2-T01b)
  - `orchestrator.pause` in `src/shared/api/tasks.ts`: `orchestrator.pause({ projectId: string; paused: boolean }): null` (M4-S1-T09)
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T01)
  - `readInboxFacts` in `src/controller/navigation/inbox-facts.ts`: `readInboxFacts(controller: Controller): InboxFacts` (M4-S4-T01)
  - `AGENT_HANDLERS` in `src/controller/agent-command/dispatch.ts`: `const AGENT_HANDLERS: Record<string, AgentHandler>` (M5-S1-T01)
  - `beginAttempt` in `src/controller/supervision/attempts.ts`: `beginAttempt(ctx: AgentCommandContext, projectId: string, taskId: string): Promise<Outcome<{ number: number; record: AttemptRecord }>>` (M5-S2-T02)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)

**Goal.** The person learns one time that a project is at its start limit and how to renew it, and only the person can do it.

**Steps**
1. In `person-notices.ts`, export `PersonNotices` and `personNotices`. `tell` calls `raise(key, makeError({ code: "resource-limit", outcome: "failure", what, cause: { known: true, text: cause }, next: nextStep, request: key }))` of `controller.problems`. An equal key with the same cause tells nothing again (DGN-21). `end` calls `end(key)`.
2. Add `person` to `AgentCommandContext`; `agentCommandContext` sets it. In the bench, `tell` also adds a notice with a new key to `told`.
3. In `start-limit.ts`, call `ctx.person.tell` after the attempt 30 with the key `start-limit:<project identifier>`, `what` `The project <name> used 30 of 30 attempts.`, `cause` `the start limit` and `nextStep` `mindhead orchestrate --resume --project <name>`.
4. In `pauseStarts` with `false`, call `ctx.person.end` with this key.
5. The needs list has the kind `start-limit` from `settings.orchestrator.paused` already (M4-S4). Do not add a second entry.
6. In `calls.ts`, add the handler of `orchestrator.pause`. It calls `pauseStarts` and gives `null`. No key of `AGENT_HANDLERS` calls `pauseStarts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-17: the person gets the count and the procedure one time` | `src/controller/supervision/person-notices.test.ts` | 30 calls of `beginAttempt`, then three more. `told` has one item with `30 of 30 attempts` and `mindhead orchestrate --resume --project shop`. |
| `SUP-17: the needs list has the project until the renewal` | same | At the limit, `inboxEntries(readInboxFacts(controller))` has one entry with the kind `start-limit` and the project `shop`. After `pauseStarts(ctx, shop, false)`, it has none. |
| `SUP-45: an agent cannot renew the limit` | same | An agent request with the method `orchestrator.pause` and `{ paused: false }` from `lead-shop` and from `api-1` gives a `failure`, and `AGENT_HANDLERS` has no key that starts with `orchestrator.`. `attemptsLeft` gives `left` 0, and the planned task has the hold `start_limit`. |

**Acceptance**

```sh
bun test src/controller/supervision/person-notices.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `personNotices` is the only way of `src/controller/supervision/` to `controller.problems`.
- [ ] `pauseStarts` has two callers: the handler and the tests.

### M5-S2-T06 Continue interrupted starts after a restart

- Size: medium
- Depends on: M5-S2-T05b
- Implements: SUP-12, SUP-43
- Secondary: LFC-46
- Read: docs/specs/orchestration/supervision.md section 4 "Attempts and recovery"; docs/specs/workspaces/lifecycle.md requirements LFC-17 to LFC-24, LFC-45 and LFC-46
- Files: create `src/controller/supervision/recover.ts`; change `src/controller/lifecycle/host-events.ts`; change `src/controller/agent-command/connect.ts`; change `src/testing/agent-bench.ts`; create `src/controller/supervision/recover.test.ts`
- Gives:
  - `onHostChecked` in `src/controller/lifecycle/host-events.ts`: `onHostChecked(controller: Controller, run: (hostId: string, workspaceIds: Outcome<string[]>) => Promise<void>): () => void // after the reconciliation of each host check; the workspaces that have a container`
  - `recoverAttempts` in `src/controller/supervision/recover.ts`: `recoverAttempts(ctx: AgentCommandContext, hostId: string, workspaceIds: Outcome<string[]>): Promise<void>`
  - `stopControllerAt` in `src/testing/agent-bench.ts`: `stopControllerAt(step: "attempt_recorded" | "workspace_recorded" | "start_answered"): void // a member of AgentBench; the controller ends at this step of the next start`
- Uses:
  - `endAttemptStart` in `src/controller/supervision/attempts.ts`: `endAttemptStart(ctx: AgentCommandContext, projectId: string, taskId: string, number: number, result: Outcome<unknown>): Promise<Outcome<true>>` (M5-S2-T02)
  - `startEnd` in `src/controller/agent-command/workspace-operations.ts`: `startEnd(workspaceId: string): Promise<Outcome<true, "start_failed">> // a member of WorkspaceOperations; the end of the state "creating"` (M5-S2-T02)
  - `onSupervisionEvent` in `src/controller/supervision/task-queue.ts`: `onSupervisionEvent(ctx: AgentCommandContext, projectId: string): Promise<void> // a place, a task or the crew changed` (M5-S2-T04)
  - `attemptsLeft` in `src/controller/supervision/start-limit.ts`: `attemptsLeft(tx: { list: Transaction["list"]; get: Transaction["get"] }, projectId: string): { used: number; left: number }` (M5-S2-T05)
  - `attemptKind` in `src/shared/records/tasks.ts`: `const attemptKind: RecordKind<AttemptRecord>` (M0-S3-T06)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `connectAgentCommands` in `src/controller/agent-command/connect.ts`: `connectAgentCommands(controller: Controller): AgentCommandContext` (M5-S1-T02b)
  - `agentCommandContext` in `src/controller/agent-command/dispatch.ts`: `agentCommandContext(controller: Controller): AgentCommandContext` (M5-S1-T01)
  - `restartController` in `src/testing/agent-bench.ts`: `restartController(): Promise<void> // a member of AgentBench; opens the same store and new links` (M5-S1-T04)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: string; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }> } // a member of AgentBench` (M5-S1-T10)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)
  - `onHostOnline` in `src/controller/lifecycle/host-events.ts`: `onHostOnline(deps: LifecycleDeps, hostId: string): Promise<void>` (M2-S8-T06b)

**Goal.** After a restart of the controller, each open attempt gets its workspace or goes back to the task queue, with the same attempt number.

**Steps**
1. In `host-events.ts`, export `onHostChecked`. It keeps `run` for `controller.lifecycle`. `onHostOnline(deps, hostId)` calls each `run` of its `deps` as its last step. The function `reconcile` of this file calls them too, after each later list of a host that is `online`. A container list that is not known gives `unknown` to `run`.
2. In `recover.ts`, export `recoverAttempts`. It reads each attempt without a `result` whose `hostId` is this host.
3. If the workspace record with the identifier of the attempt exists, the lifecycle continues its start (LFC-17). Wait for `ctx.workspaces.startEnd` and call `endAttemptStart`.
4. If the record is absent and `workspaceIds` is a `success` without this identifier, call `ctx.workspaces.start` again with the same identifier and the values of the attempt, then `startEnd` and `endAttemptStart`.
5. If the record is absent and `workspaceIds` is `failure` or `unknown`, write the hold `host_not_known` with the text `the host <name> does not answer`, and start nothing. The next good host check removes the hold and does step 4. Never select a different host.
6. In `connectAgentCommands`, register `recoverAttempts` with `onHostChecked`. Call `onSupervisionEvent` for each project of this host only after its first `recoverAttempts` ended.
7. Add `stopControllerAt` to `AgentBench`. It ends the controller part at the step without the results that were open. After `restartController()`, the bench calls `recoverAttempts` with the workspaces that `operations` started, or with the value of `operations.hostList`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-12: a stop before the workspace gives one workspace` | `src/controller/supervision/recover.test.ts` | `stopControllerAt("attempt_recorded")`, `spawn "x" --name db`, `restartController()`. `operations.calls` has one `start` for `db`, with the workspace identifier of the attempt 1. |
| `SUP-12: a stop after the workspace gives no second agent` | same | With `workspace_recorded` and with `start_answered`, `operations.calls` has one `start` for `db` after the restart, and the attempt 1 has the result `started`. |
| `SUP-43: the number of attempts stays the same` | same | In the three cases, `db` has one attempt, and `attemptsLeft` gives the same `used` before and after `restartController()`. |
| `SUP-12: a host that does not answer starts nothing` | same | `operations.hostList` is `unknown("no_answer", ...)`. `db` has the hold `host_not_known` and no `start`. After a host list `success([])`, there is one `start`. |
| `LFC-46: a start that continues keeps its attempt number` | same | After `stopControllerAt("workspace_recorded")` and a restart, the `currentAttempt` of `db` is 1. |

**Acceptance**

```sh
bun test src/controller/supervision/recover.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `recover.ts` does not import `beginAttempt`.
- [ ] The hold tells the person which host does not answer.

**Common mistakes.** An empty answer and no answer of a host are different. Only a known list without the workspace lets the start repeat.

### M5-S2-T07 Replace the workspace of a task for a retry

- Size: medium
- Depends on: M5-S2-T06
- Implements: SUP-13, SUP-14
- Secondary: DAT-11
- Read: docs/specs/orchestration/supervision.md section 4 "Attempts and recovery"; docs/specs/workspaces/snapshot.md section 4.6
- Files: change `src/shared/records/tasks.ts`; create `src/controller/supervision/retry.ts`; change `src/controller/supervision/recover.ts`; create `src/controller/supervision/retry.test.ts`
- Gives:
  - `RetryChanges` in `src/controller/supervision/retry.ts`: `type RetryChanges = { hostId?: string; harness?: string; model?: string; skills?: string[] }`
  - `retryTask` in `src/controller/supervision/retry.ts`: `retryTask(ctx: AgentCommandContext, projectId: string, taskId: string, by: string, changes: RetryChanges): Promise<Outcome<{ state: "starts" | "waits_for_removal" | "waits"; oldWorkspace?: string }, "task_done">>`
  - `continueRetry` in `src/controller/supervision/retry.ts`: `continueRetry(ctx: AgentCommandContext, projectId: string, taskId: string): Promise<void>`
  - `RetryIntention` in `src/shared/records/tasks.ts`: `type RetryIntention = { workspaceId: string; by: string; at: number; keepOld: boolean } // the field retry of TaskRecord`
- Uses:
  - `recoverAttempts` in `src/controller/supervision/recover.ts`: `recoverAttempts(ctx: AgentCommandContext, hostId: string, workspaceIds: Outcome<string[]>): Promise<void>` (M5-S2-T06)
  - `onSupervisionEvent` in `src/controller/supervision/task-queue.ts`: `onSupervisionEvent(ctx: AgentCommandContext, projectId: string): Promise<void> // a place, a task or the crew changed` (M5-S2-T04)
  - `attemptsLeft` in `src/controller/supervision/start-limit.ts`: `attemptsLeft(tx: { list: Transaction["list"]; get: Transaction["get"] }, projectId: string): { used: number; left: number }` (M5-S2-T05)
  - `TaskRecord` in `src/shared/records/tasks.ts`: `type TaskRecord = { projectId: string; id: string; name: string; prompt: string; status: string; position: number; dependencies: string[]; reasons: string[]; currentAttempt?: number; historyCut?: boolean; options?: TaskOptions; hold?: TaskHold; goalId?: string }` (M5-S2-T02)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `WorkspaceOperations` in `src/controller/agent-command/workspace-operations.ts`: `interface WorkspaceOperations { start(input: StartInput): Promise<Outcome<{ id: string; name: string }>>; remove(workspaceId: string, by: string, reason?: string): Promise<Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }>> }` (M5-S1-T10)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: string; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }> } // a member of AgentBench` (M5-S1-T10)
  - `stopController` in `src/testing/agent-bench.ts`: `stopController(): Promise<void> // a member of AgentBench; ends the links and closes the store` (M5-S1-T04)
  - `restartController` in `src/testing/agent-bench.ts`: `restartController(): Promise<void> // a member of AgentBench; opens the same store and new links` (M5-S1-T04)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)
  - `addTaskEvent` in `src/controller/data-model/task-history.ts`: `addTaskEvent(tx: Transaction, event: { projectId: string; taskId: string; at: number; by: RecordActor; type: string; evidence?: Record<string, unknown>; testException?: boolean }): number // the number of the event; the store has evidence as JSON text` (M5-S1-T14)

**Goal.** `retryTask` saves and removes the old workspace, then starts a new attempt, also after a restart in the middle.

**Steps**
1. In `tasks.ts`, add `retry?: RetryIntention` to `TaskRecord` (addition to the specification).
2. In `retry.ts`, export `retryTask`. In one transaction, write the changes into `options`, set the task to `planned` with the hold `removal`, write `retry` with the identifier of the old workspace, and add the event `retry_requested` with `addTaskEvent`; its `by` has the kind `person` or `orchestrator`. Then call `continueRetry` (SUP-13).
3. Export `continueRetry`. It calls `ctx.workspaces.remove(<old workspace>, by, "retry")`. For `removed`, remove `retry` and the hold in one transaction, add the event `workspace_removed`, and call `onSupervisionEvent`. An old workspace whose record is absent counts as `removed`.
4. For `continues`, keep the hold. When the workspace record is absent, `ctx.live.onChange` lets `continueRetry` run again.
5. For `failure`, `unknown` and `waits_for_person`, keep the hold and `retry`, and write the cause into the text of the hold. The next good host check runs `continueRetry` again. T08 changes the result for `waits_for_person`.
6. In `recoverAttempts`, first call `continueRetry` for each task with `retry` on this host. The task gets a new attempt only after its removal ended (SUP-14).
7. A retry of a `planned` task without a workspace writes the changes, removes a hold `start_failed` or `host_lost`, and calls `onSupervisionEvent`. A `done` or `dropped` task gives `failure("task_done", "The task <name> is <status>.")`.
8. The answer is `starts` for a started attempt, `waits_for_removal` for the hold `removal`, and else `waits`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-13: the store names the old workspace before the removal starts` | `src/controller/supervision/retry.test.ts` | At the call of `remove`, the record of `api` has `retry.workspaceId` `id("api-1")` and the hold `removal`. |
| `SUP-14: a removal ends before the replacement starts` | same | `stopController()` during `remove`, then `restartController()`. After the end of the removal, the calls for `api` are `remove`, `remove`, `start`, and `api` has one workspace record. |
| `SUP-14: a removal that is not known starts no replacement` | same | `removeResult` is `unknown("no_answer", ...)`. There is no `start`. After a host check with the result `removed`, there is one. |
| `SUP-13: a retry uses the changed host and costs one attempt` | same | `retryTask` with the `hostId` of a second host. The attempt 2 has this host, and `used` of `attemptsLeft` is 1 more. |
| `DAT-11: a retry with a new workspace keeps the first attempt` | same | After the retry, the attempt 1 of `api` has the identifier of `api-1`, and the attempt 2 has a different one. |

**Acceptance**

```sh
bun test src/controller/supervision/retry.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The old workspace and the new one never run at the same time in this path.
- [ ] `retry.ts` makes no attempt record: `runTaskQueue` does it through `beginAttempt`.

**Out of scope.** A snapshot that fails or is incomplete (T08). The command `mindhead retry` (M5-S4).

### M5-S2-T08 Keep the old workspace if its snapshot is not complete

- Size: medium
- Depends on: M5-S2-T07
- Implements: SUP-40, SUP-41, SUP-42, SUP-57
- Read: docs/specs/orchestration/supervision.md section 4 "Attempts and recovery", the paragraph "There is one exception"; docs/specs/workspaces/snapshot.md section 4.7
- Files: change `src/controller/supervision/retry.ts`; change `src/controller/agent-command/workspace-operations.ts`; change `src/testing/agent-bench.ts`; create `src/controller/supervision/keep-old-workspace.test.ts`
- Gives:
  - `RemovalEnd` in `src/controller/agent-command/workspace-operations.ts`: `type RemovalEnd = { state: "removed" | "continues" | "waits_for_person"; cause?: string; omitted?: { path: string; cause: string }[] } // the result of remove of WorkspaceOperations`
  - `stopKeepVolumes` in `src/controller/agent-command/workspace-operations.ts`: `stopKeepVolumes(workspaceId: string): Promise<Outcome<{ state: "stopped" }, string>> // a member of WorkspaceOperations`
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: "start" | "remove" | "stop"; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<RemovalEnd>; stopResult?: Outcome<{ state: "stopped" }, string> } // a member of AgentBench`
- Uses:
  - `continueRetry` in `src/controller/supervision/retry.ts`: `continueRetry(ctx: AgentCommandContext, projectId: string, taskId: string): Promise<void>` (M5-S2-T07)
  - `retryTask` in `src/controller/supervision/retry.ts`: `retryTask(ctx: AgentCommandContext, projectId: string, taskId: string, by: string, changes: RetryChanges): Promise<Outcome<{ state: "starts" | "waits_for_removal" | "waits"; oldWorkspace?: string }, "task_done">>` (M5-S2-T07)
  - `stopWorkspace` in `src/controller/lifecycle/stop.ts`: `stopWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "stopped" }, string>>` (M2-S8-T01)
  - `orchestratorOf` in `src/controller/supervision/orchestrator.ts`: `orchestratorOf(ctx: AgentCommandContext, projectId: string): string | undefined // the workspace of the orchestrator` (M5-S2-T01)
  - `quoteAgentText` in `src/shared/quote.ts`: `quoteAgentText(text: OutsideText): string` (M3-S4-T09)
  - `onSupervisionEvent` in `src/controller/supervision/task-queue.ts`: `onSupervisionEvent(ctx: AgentCommandContext, projectId: string): Promise<void> // a place, a task or the crew changed` (M5-S2-T04)
  - `told` in `src/testing/agent-bench.ts`: `told: { key: string; what: string; cause: string; nextStep: string }[] // a member of AgentBench; the notices for the person` (M5-S2-T05b)
  - `newsOf` in `src/testing/agent-bench.ts`: `newsOf(workspace: string): string[] // a member of AgentBench; the texts of the news that wait` (M5-S1-T08)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: string; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }> } // a member of AgentBench` (M5-S1-T10)
  - `AgentNews` in `src/controller/agent-command/answers.ts`: `interface AgentNews { send(tx: Transaction, workspaceId: string, key: string, text: string): void } // one Mindhead news message; a key is sent one time` (M5-S1-T08)
  - `PersonNotices` in `src/controller/supervision/person-notices.ts`: `interface PersonNotices { tell(notice: { key: string; what: string; cause: string; nextStep: string }): void; end(key: string): void }` (M5-S2-T05b)

**Goal.** If a removal for a retry can delete work, the old workspace stops and stays, and the task continues in a new workspace.

**Steps**
1. In `workspace-operations.ts`, export `RemovalEnd` as the result of `remove`. For `waits_for_person`, `omitted` is `path` and `cause` of each item of `savedWork.report.omitted` of the workspace record, if that report has the result `incomplete`, else it is absent.
2. Add `stopKeepVolumes`, which calls `stopWorkspace(controller.lifecycle, workspaceId)`. The bench records it as `stop` and gives `operations.stopResult`, else `success({ state: "stopped" })`.
3. In `continueRetry`, for `waits_for_person`, write in one `transact`: `keepOld: true` into `retry` of the task, and `Kept after a retry of <name of the task>` into `explanation` of the old workspace record. A task with `keepOld: true` does not call `remove` again: it continues with step 4.
4. Call `stopKeepVolumes` and wait for its answer, or 60000 ms of `ctx.clock.after` (addition to the specification). After this time, go on without it: the stop itself continues. A `failure`, an `unknown` and the end of this time do not hold the task (SUP-40).
5. In one `transact`, call `ctx.news.send(tx, <the workspace of orchestratorOf>, "kept:<old workspace identifier>", text)`, and remove `retry` and the hold of the task. `text` is `The old workspace <name> of the task <task> stays: <cause>.`, and for each omitted item a line with `quoteAgentText(outsideText("<path>: <its cause>", "agent"))`. Without an orchestrator, send no news.
6. Before this `transact`, call `ctx.person.tell` with the same key, `what` `The old workspace <name> of the task <task> stays.`, `cause` = the cause, then for each omitted item `; <path>: <its cause>`, and `nextStep` `mindhead rm <name>`. If the stop gave no `success`, `cause` ends with ` It is not known if <name> stopped.`. An equal key tells nothing again.
7. After the `transact`, call `onSupervisionEvent`. The new attempt gets a new workspace identifier. `start` gives the workspace the name of the task with the first free suffix `-2`, `-3` and so on, because the old workspace keeps its name.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-40 SUP-57: a failed snapshot gives a new workspace and keeps the old one` | `src/controller/supervision/keep-old-workspace.test.ts` | On `startAgentBench`, `operations.removeResult` is `success({ state: "waits_for_person", cause: "no space" })`. After `retryTask(ctx, id("shop"), id("api"), "person", {})`, `operations.calls` has one `start` whose `id` is not `id("api-1")`. The record of `api-1` is in the store with `explanation` `Kept after a retry of api`. |
| `SUP-42: the stop of the old workspace comes before the new start` | same | `operations.calls` for `api` has the names `remove`, `stop` and `start` in this sequence. |
| `SUP-41: the person and the orchestrator each get one message` | same | `removeResult` also has `omitted` `[{ path: "data/big.bin", cause: "permission denied" }]`. `told` and `newsOf("lead-shop")` each have one item with `api-1`, `data/big.bin` and `permission denied`. After `stopController()` and `restartController()`, each has the same one item. |
| `SUP-40: a stop that is not known does not hold the task` | same | `stopResult` is `unknown("timeout", "x")`. There is one `start`, and the `cause` of the notice in `told` ends with `It is not known if api-1 stopped.`. |

**Acceptance**

```sh
bun test src/controller/supervision/keep-old-workspace.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `retry.ts` never sends a loss confirmation.
- [ ] The two messages have the fixed key `kept:<workspace identifier>`.

**Out of scope.** The end-to-end test with a real snapshot (M5-S4).

**Common mistakes.** An incomplete snapshot is not a success. It has the same path as a failed one.

### M5-S2-T09 Change planned tasks and drop tasks

- Size: medium
- Depends on: M5-S2-T08
- Implements: SUP-3, SUP-7
- Secondary: AGC-48
- Read: docs/specs/orchestration/supervision.md section 4 "The task queue"; docs/specs/interfaces/agent-command.md section 4 "Removal by an agent"
- Files: create `src/controller/supervision/drop.ts`; change `src/controller/supervision/retry.ts`; change `src/controller/agent-command/dispatch.ts`; change `src/agentcmd/commands/rm.ts`; create `src/controller/supervision/drop.test.ts`
- Gives:
  - `dropTask` in `src/controller/supervision/drop.ts`: `dropTask(ctx: AgentCommandContext, projectId: string, taskId: string, by: string, reason?: string): Promise<Outcome<{ removal: "none" | RemovalEnd["state"] | "not_known"; blocked: string[]; cause?: string }>> // by is a workspace identifier or "person"`
- Uses:
  - `RemovalEnd` in `src/controller/agent-command/workspace-operations.ts`: `type RemovalEnd = { state: "removed" | "continues" | "waits_for_person"; cause?: string; omitted?: { path: string; cause: string }[] } // the result of remove of WorkspaceOperations` (M5-S2-T08)
  - `findTask` in `src/controller/agent-command/change-task.ts`: `findTask(tx: { list: Transaction["list"] }, projectId: string, name: string): Outcome<{ id: string; record: TaskRecord }, "task_not_known">` (M5-S1-T14)
  - `runRm` in `src/agentcmd/commands/rm.ts`: `runRm(args: string[], io: AgentCommandIo): Promise<number>` (M5-S1-T10b)
  - `runTaskQueue` in `src/controller/supervision/task-queue.ts`: `runTaskQueue(ctx: AgentCommandContext, projectId: string): Promise<void>` (M5-S2-T02)
  - `continueRetry` in `src/controller/supervision/retry.ts`: `continueRetry(ctx: AgentCommandContext, projectId: string, taskId: string): Promise<void>` (M5-S2-T07)
  - `orchestratorOf` in `src/controller/supervision/orchestrator.ts`: `orchestratorOf(ctx: AgentCommandContext, projectId: string): string | undefined // the workspace of the orchestrator` (M5-S2-T01)
  - `onSupervisionEvent` in `src/controller/supervision/task-queue.ts`: `onSupervisionEvent(ctx: AgentCommandContext, projectId: string): Promise<void> // a place, a task or the crew changed` (M5-S2-T04)
  - `setTaskDone` in `src/testing/agent-bench.ts`: `setTaskDone(name: string): Promise<void> // a member of AgentBench; sets the status "done" and runs the task queue` (M5-S2-T03)
  - `newsOf` in `src/testing/agent-bench.ts`: `newsOf(workspace: string): string[] // a member of AgentBench; the texts of the news that wait` (M5-S1-T08)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: "start" | "remove" | "stop"; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<RemovalEnd>; stopResult?: Outcome<{ state: "stopped" }, string> } // a member of AgentBench` (M5-S2-T08)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `addTaskEvent` in `src/controller/data-model/task-history.ts`: `addTaskEvent(tx: Transaction, event: { projectId: string; taskId: string; at: number; by: RecordActor; type: string; evidence?: Record<string, unknown>; testException?: boolean }): number // the number of the event; the store has evidence as JSON text` (M5-S1-T14)

**Goal.** A task goes away at once from the board when the orchestrator or the person drops it, and the orchestrator learns which tasks this blocks.

**Steps**
1. In `drop.ts`, export `dropTask`. In one transaction, set the status `dropped`, write the event `dropped` with `addTaskEvent` and the evidence `{ reason }`, and send the news message of step 2. `blocked` has the name of each `planned` task that depends on this task.
2. The news message goes to the orchestrator with the key `dropped:<task identifier>`, also if the orchestrator dropped the task: `The task <name> is dropped.`, and for blocked tasks `These tasks wait for it: <names with a comma>. Use mindhead change <task> "<text>" --after <new task>.`.
3. Then call `ctx.workspaces.remove` for the workspace of the present attempt, and give its state. Without a workspace, `removal` is `none`. `failure` and `unknown` give `not_known` with the cause, and write `retry` with the old workspace, so that `continueRetry` repeats the removal at the next good host check. For a `dropped` task, `continueRetry` starts no attempt and stops no workspace.
4. A drop of a task whose start is open also ends this start: `remove` ends it (LFC-28). `runTaskQueue` never starts a `dropped` task.
5. The handler of `agent.rm` for the role `orchestrator` finds the task with `findTask` and calls `dropTask`.
6. In `runRm`, print `<name> is dropped.` first for an orchestrator, and then the line for the end of the removal that an independent agent also gets. `none` prints no second line. `not_known` prints `The removal of <name> is not known: <cause>. Mindhead tries it again.` with the code 0.
7. After `dropTask`, call `onSupervisionEvent`, because a place can be free.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-3 AGC-48: only the new dependency and the new prompt control the start` | `src/controller/supervision/drop.test.ts` | `web` depends on `a` with the prompt `old`. After `change web "new" --after b` and `setTaskDone("a")`, it is `planned`. After `setTaskDone("b")`, `operations.calls` has its `start` with the prompt `new`. Its history has one event `prompt_changed` whose `evidence` parses to `{ before: "old", after: "new" }`. |
| `SUP-7: the notice names each blocked task` | same | `client` and `server` depend on `db`. `rm db` of `lead-shop`, and in a second bench `dropTask` with `by` `"person"`, each give one message in `newsOf("lead-shop")` with `client, server`. |
| `SUP-7: a drop with a removal that is not known leaves the board` | same | `removeResult` is `unknown("no_answer", ...)`. `rm api` prints `api is dropped.` and `The removal of api is not known:`. The task is `dropped`, and its record has `retry` with `id("api-1")`. |

**Acceptance**

```sh
bun test src/controller/supervision/drop.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `dropTask` is the only function that sets the status `dropped`.
- [ ] A drop never confirms a loss.

**Out of scope.** The command of the person (T09b). The test of `rm` with a removal that continues (M5-S4).

### M5-S2-T09b Drop a task from the command line

- Size: medium
- Depends on: M5-S2-T09, M5-S2-T01b
- Implements: none
- Secondary: SUP-7, API-45
- Read: docs/specs/interfaces/server-interface.md table 24, row `task.drop`; docs/specs/interfaces/command-line.md table 10, row `task drop`
- Files: change `src/controller/supervision/calls.ts`; create `src/cli/commands/tasks.ts`; change `src/cli/command.ts`; create `src/cli/commands/tasks.test.ts`
- Gives:
  - `TASK_COMMANDS` in `src/cli/commands/tasks.ts`: `const TASK_COMMANDS: CommandSpec[]`
  - `findTaskId` in `src/controller/supervision/calls.ts`: `findTaskId(controller: Controller, id: string): Outcome<{ projectId: string; taskId: string }, "object-not-known"> // id is the task identifier of the call`
- Uses:
  - `dropTask` in `src/controller/supervision/drop.ts`: `dropTask(ctx: AgentCommandContext, projectId: string, taskId: string, by: string, reason?: string): Promise<Outcome<{ removal: "none" | RemovalEnd["state"] | "not_known"; blocked: string[]; cause?: string }>> // by is a workspace identifier or "person"` (M5-S2-T09)
  - `supervisionHandlers` in `src/controller/supervision/calls.ts`: `supervisionHandlers(controller: Controller): Map<string, Handler>` (M5-S2-T01b)
  - `task.drop` in `src/shared/api/tasks.ts`: `task.drop({ id: string; effect: string; loss?: boolean }): null` (M4-S1-T09)
  - `effect.get` in `src/shared/api/effects.ts`: `effect.get({ method: string; params: object }): Effect` (M3-S2-T09)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `confirmEffect` in `src/cli/confirm.ts`: `confirmEffect(client: ApiClient, method: string, params: object, context: CliContext): Promise<Outcome<string, "refused" | "waits" | ErrorCode>>` (M3-S2-T09b)
  - `confirmResult` in `src/cli/confirm.ts`: `confirmResult(outcome: Outcome<string, "refused" | "waits" | ErrorCode>): CommandResult` (M3-S2-T09b)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `serveBench` in `src/testing/agent-bench.ts`: `serveBench(): Promise<{ bench: AgentBench; home: string; call(method: string, params: unknown): Promise<{ status: number; body: unknown }>; setLosses(workspace: string, causes: string[]): void; stop(): Promise<void> }> // the seeded bench behind a real server` (M5-S1-T08c)
  - `Controller.effects` in `src/controller/components/start-controller.ts`: `controller.effects: Effects` (M3-S2-T09)

**Goal.** A person drops a task after the command showed what goes away.

**Steps**
1. In `calls.ts`, export `findTaskId`. It looks for the task in all projects.
2. Register the effect of `task.drop` with `controller.effects.register`. The items are the task with the action `delete`, and the workspace of its present attempt with the action `delete`. The losses are those of the effect of `workspace.remove` for this workspace, which `get` of the same object gives.
3. Add the handler of `task.drop`. It first calls `check` with the `effect` of the call: a difference gives `effect-changed`. Losses without `loss: true` give `loss-not-confirmed` (API-45). Then it calls `dropTask` with `by` `person`, and gives `null`.
4. `loss: true` only permits the drop. `dropTask` gives no loss confirmation: a removal whose snapshot is not complete waits as the kind `removal-loss` in the needs list, and the person confirms it there.
5. In `tasks.ts` of the CLI, export `TASK_COMMANDS` with `task drop <task> [--project <name>]`, and add the list to `COMMANDS`. Read the tasks of the project from the state object `task`, and accept its `name` or its `taskId`. The call sends the `taskId` as `id`.
6. The command calls `confirmEffect` for `task.drop`, sends the call only after its `success`, and prints `<task> is dropped. The removal of its workspace continues.`. `waits` and `refused` go through `confirmResult`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-7: a drop by the person shows the workspace and drops the task` | `src/cli/commands/tasks.test.ts` | Each test of this card uses `serveBench`; `runCli` gets its `home`, and `runWithAnswer` gets it as `MINDHEAD_HOME`. `runWithAnswer` for `task drop api --project shop` with the answer `y` prints the name `api-1` before the question. The exit code is 0, and `api` is `dropped`. |
| `API-45: a drop without the present effect is refused` | same | A call of `task.drop` with an `effect` that was read before `setLosses("api-1", ["no space"])` gives the code `effect-changed`, and `api` keeps the status `started`. |
| `API-45: a drop with a loss needs the confirmation` | same | `setLosses("api-1", ["no space"])`, and then the effect is read. The call with it and without `loss` gives `loss-not-confirmed`, and `api` keeps the status `started`. |

**Acceptance**

```sh
bun test src/cli/commands/tasks.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The command sends the effect identifier that it showed.
- [ ] `task.drop` has no path that skips `check`.

### M5-S2-T10 Print the board and one task

- Size: medium
- Depends on: M5-S2-T09
- Implements: AGC-21
- Secondary: DAT-43
- Read: docs/specs/interfaces/agent-command.md section 4 "Tasks and names"; docs/specs/orchestration/supervision.md section 4 "The board and Mindhead news"
- Files: create `src/controller/supervision/board.ts`; create `src/controller/supervision/task-details.ts`; change `src/controller/agent-command/dispatch.ts`; create `src/controller/supervision/board.test.ts`
- Gives:
  - `BoardRow` in `src/controller/supervision/board.ts`: `type BoardRow = { name: string; status: string; hold?: string; dependsOn: string[]; agent?: { state: string; ageMs: number; cause?: string }; shown?: string; activity?: string; workspace?: string; host?: string; attempts: number }`
  - `readBoard` in `src/controller/supervision/board.ts`: `readBoard(ctx: AgentCommandContext, projectId: string): Outcome<BoardRow[]>`
  - `renderBoard` in `src/controller/supervision/board.ts`: `renderBoard(rows: BoardRow[], options: { now: boolean; wide: boolean }): string`
  - `TaskDetails` in `src/controller/supervision/task-details.ts`: `type TaskDetails = { name: string; status: string; prompt: string; options: TaskOptions; dependsOn: string[]; questions: OpenQuestion[]; report?: { text: string; at: number }; events?: { at: number; actor: string; type: string; evidence?: unknown }[]; historyCut?: true }`
  - `readTaskDetails` in `src/controller/supervision/task-details.ts`: `readTaskDetails(ctx: AgentCommandContext, projectId: string, taskId: string, history: boolean): Outcome<TaskDetails>`
- Uses:
  - `TaskOptions` in `src/shared/records/tasks.ts`: `type TaskOptions = { from?: string; hostId?: string; harness?: string; model?: string; skills: string[]; expectMs?: number; why?: string }` (M5-S2-T02)
  - `OpenQuestion` in `src/controller/agent-command/answers.ts`: `type OpenQuestion = { id: string; sender: string; text: string; at: number }` (M5-S1-T08)
  - `questionKind` in `src/shared/records/messages.ts`: `const questionKind: RecordKind<QuestionRecord>` (M0-S3-T06b)
  - `latestReport` in `src/controller/agent-command/reports.ts`: `latestReport(store: Store, senderId: string): Found<{ number: number; text: string; at: number; received: boolean }>` (M5-S1-T09)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `attemptKind` in `src/shared/records/tasks.ts`: `const attemptKind: RecordKind<AttemptRecord>` (M0-S3-T06)
  - `LiveStates` in `src/controller/agent-command/live-states.ts`: `interface LiveStates { shown(workspaceId: string): ShownState | undefined; agent(workspaceId: string): AgentView | undefined; onChange(run: () => void): () => void }` (M5-S1-T08)
  - `setLive` in `src/testing/agent-bench.ts`: `setLive(workspace: string, value: { shown?: Partial<ShownState>; agent?: Partial<AgentView> }): void // a member of AgentBench; makes one change of LiveStates` (M5-S1-T08)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)
  - `AGENT_HANDLERS` in `src/controller/agent-command/dispatch.ts`: `const AGENT_HANDLERS: Record<string, AgentHandler>` (M5-S1-T01)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)
  - `taskEventKind` in `src/shared/records/tasks.ts`: `const taskEventKind: RecordKind<TaskEventRecord>` (M0-S3-T06)

**Goal.** The controller gives the status of each task as rows and as one text, and the complete history of one task.

**Steps**
1. In `board.ts`, export `readBoard`. It has each task that is not `done` or `dropped`, by `position`, and then the 10 newest `done` tasks (addition to the specification). `agent` and `shown` come from `ctx.live` for the present attempt, and `activity` from the `message` of the agent view.
2. A task whose live state is absent gets `agent: { state: "unknown", ageMs: 0, cause: "no answer" }`. The other rows stay complete (AST-35). A read of the store that throws gives `unknown("bad_answer", ...)`.
3. Export `renderBoard`, a pure function. Each task has one line: the name, the status, the agent state with its age as `3 min`, and `waits: <hold, or the names of dependsOn>`. A shown state `unreachable` replaces the agent state. Without a task, the text is `No tasks.`.
4. `now` adds the activity, and `wide` adds `workspace=<name>`, `host=<name>` and `attempts=<number>`. Each text of an agent goes through `stripControlCharacters` and has no line feed and at most 200 characters.
5. In `task-details.ts`, export `readTaskDetails`. The questions are the open questions of all attempts, and `report` is the newest report of all attempts. With `history`, `events` has each record of `taskEventKind` by number, with the kind and the workspace name of `by` as `actor` and the parsed `evidence`, and `historyCut` is `true` for the mark of DAT-43.
6. Use the two functions in the handlers of `agent.ls` and `agent.show` for the role `orchestrator`. `agent.ls` gives `{ rows, text }`, where `text` is `renderBoard` with `now` and `wide` of the parameters. `agent.show` finds the newest task with the name, also a `done` one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-21: the options add activity and locations` | `src/controller/supervision/board.test.ts` | With `setLive("api-1", { agent: { state: "working", message: "edits a.ts" } })`, `renderBoard` has a line with `api`, `started` and `working`. `now` adds `edits a.ts`. `wide` adds `workspace=api-1` and `attempts=1`. Without the options, the two are absent. |
| `AGC-21: a state that cannot be read shows as unknown` | same | The live state of `api-1` is absent, and `web` is `planned` with a dependency. The line of `api` has `unknown`, and the line of `web` has `waits: api`. |
| `AGC-21: text of an agent cannot change the board` | same | The activity is `x\u001b[2J` with a line feed and `done done`. The text of the board has no `U+001B` and one line for `api`. |
| `DAT-43: a cut history has its mark` | same | The task `api` has 10001 events. `readTaskDetails` with `history` gives `historyCut: true` and 10000 events. With 10000 events, the field is absent. |

**Acceptance**

```sh
bun test src/controller/supervision/board.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `renderBoard` is pure. M5-S3 puts the same text into each batch of news.
- [ ] The name in each row is the task name and not the workspace name.

### M5-S2-T10b Print the commands ls and show for an orchestrator

- Size: small
- Depends on: M5-S2-T10
- Implements: AGC-22
- Secondary: AGC-8, AGC-21, DAT-43
- Read: docs/specs/interfaces/agent-command.md section 4 "Tasks and names" and "Text from other agents"
- Files: change `src/agentcmd/commands/ls.ts`; create `src/agentcmd/commands/show.ts`; change `src/agentcmd/run.ts`; create `src/agentcmd/commands/show.test.ts`
- Gives: none
- Uses:
  - `TaskDetails` in `src/controller/supervision/task-details.ts`: `type TaskDetails = { name: string; status: string; prompt: string; options: TaskOptions; dependsOn: string[]; questions: OpenQuestion[]; report?: { text: string; at: number }; events?: { at: number; actor: string; type: string; evidence?: unknown }[]; historyCut?: true }` (M5-S2-T10)
  - `BoardRow` in `src/controller/supervision/board.ts`: `type BoardRow = { name: string; status: string; hold?: string; dependsOn: string[]; agent?: { state: string; ageMs: number; cause?: string }; shown?: string; activity?: string; workspace?: string; host?: string; attempts: number }` (M5-S2-T10)
  - `runLs` in `src/agentcmd/commands/ls.ts`: `runLs(args: string[], io: AgentCommandIo): Promise<number>` (M5-S1-T10b)
  - `printQuote` in `src/agentcmd/commands/inbox.ts`: `printQuote(text: string, sender: string): string` (M5-S1-T08b)
  - `parseAgentArguments` in `src/agentcmd/commands/spawn.ts`: `parseAgentArguments(command: string, args: string[]): Outcome<{ words: string[]; options: Record<string, string | true | string[]> }, "usage">` (M5-S1-T10b)
  - `sendAgentRequest` in `src/agentcmd/run.ts`: `sendAgentRequest(io: AgentCommandIo, method: string, params: unknown): Promise<Outcome<unknown>>` (M5-S1-T01b)
  - `AGENT_COMMAND_RUNNERS` in `src/agentcmd/run.ts`: `const AGENT_COMMAND_RUNNERS: Record<string, (args: string[], io: AgentCommandIo) => Promise<number>>` (M5-S1-T01b)
  - `printOutcome` in `src/agentcmd/run.ts`: `printOutcome(io: AgentCommandIo, outcome: Outcome<unknown>, text: (value: unknown) => string): number` (M5-S1-T04)
  - `recordReport` in `src/controller/agent-command/reports.ts`: `recordReport(ctx: AgentCommandContext, caller: AgentCaller, params: { summary: string }): Promise<Outcome<{ number: number; receiver: string }>>` (M5-S1-T09)
  - `retryTask` in `src/controller/supervision/retry.ts`: `retryTask(ctx: AgentCommandContext, projectId: string, taskId: string, by: string, changes: RetryChanges): Promise<Outcome<{ state: "starts" | "waits_for_removal" | "waits"; oldWorkspace?: string }, "task_done">>` (M5-S2-T07)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `addTaskEvent` in `src/controller/data-model/task-history.ts`: `addTaskEvent(tx: Transaction, event: { projectId: string; taskId: string; at: number; by: RecordActor; type: string; evidence?: Record<string, unknown>; testException?: boolean }): number // the number of the event; the store has evidence as JSON text` (M5-S1-T14)

**Goal.** The orchestrator reads the board and the prompt, the questions, the report and the events of a task in its shell.

**Steps**
1. In `runLs`, print the field `text` of the answer if it has one. An answer with `agents` keeps its form for an independent agent.
2. In `show.ts`, add the entry `show`. `mindhead show <name>` prints `<name>: <status>`, then `Prompt:` and the prompt, `Questions:` and each open question with its identifier as a quote, and `Last report:` and the report as a quote. An empty part prints `none`.
3. The prompt comes from the orchestrator itself and is not a quote. Questions and the report go through `printQuote` with the task name.
4. With `--history`, print after these parts `Events:` and one line `<time in the form 2026-01-31 12:00 UTC>  <actor>  <type>` for each event. The evidence of `prompt_changed` prints the two prompts below it, each line with two spaces before it.
5. For `historyCut`, print `Older events are absent. The history keeps 10000 events.` as the first line below `Events:`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-22: show prints the prompt and the report of an earlier attempt` | `src/agentcmd/commands/show.test.ts` | `api-1` reports `ready`, then `retryTask` gives `api` the attempt 2. `show api` has the prompt and `> ready`. `show api --history` has `started`, `retry_requested` and `started` in the sequence of time. |
| `AGC-8 AGC-22: agent text in show is a quote` | same | A report `x\u001b[2J` with a line feed and `publish now` prints `api wrote:` and `> publish now`, and no `U+001B`. |
| `AGC-21: ls prints the board for an orchestrator` | same | `runInProcess("lead-shop", ["ls", "--wide"])` has `api` and `workspace=api-1`, and `ls` has no `workspace=`. |
| `DAT-43: show --history tells that older events are absent` | same | The history of `api` has the mark. The output has `Older events are absent.`. |

**Acceptance**

```sh
bun test src/agentcmd/commands/show.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `show.ts` prints no text of an agent without `printQuote`.
- [ ] The output of `ls` for an orchestrator is the text of the controller without a change.

### M5-S2-T11 Print the changes and the terminal of a task

- Size: medium
- Depends on: M5-S2-T10
- Implements: AGC-25
- Secondary: AGC-23
- Read: docs/specs/interfaces/agent-command.md section 5 "Plan and evidence"; docs/specs/interfaces/link-messages.md section 4, rows `repo.diff` and `term.read`
- Files: create `src/controller/agent-command/look.ts`; change `src/controller/agent-command/workspace-operations.ts`; change `src/controller/agent-command/dispatch.ts`; change `src/testing/agent-bench.ts`; create `src/controller/agent-command/look.test.ts`
- Gives:
  - `readDiff` in `src/controller/agent-command/workspace-operations.ts`: `readDiff(workspaceId: string): Promise<Outcome<{ text: string; files: number; cut: boolean }>> // a member of WorkspaceOperations`
  - `readTerminal` in `src/controller/agent-command/workspace-operations.ts`: `readTerminal(workspaceId: string, lines: number): Promise<Outcome<{ text: string; cut: boolean }>> // a member of WorkspaceOperations`
  - `findTarget` in `src/controller/agent-command/look.ts`: `findTarget(ctx: AgentCommandContext, caller: AgentCaller, name: string): Outcome<{ workspaceId: string; label: string; taskId?: string }, "task_not_known" | "not_started" | "not_your_agent">`
  - `READ_LINES_MAX` in `src/controller/agent-command/look.ts`: `const READ_LINES_MAX = 1000 // lines, AGC-25`
  - `READ_LINES_DEFAULT` in `src/controller/agent-command/look.ts`: `const READ_LINES_DEFAULT = 80 // lines, AGC-24`
- Uses:
  - `findTask` in `src/controller/agent-command/change-task.ts`: `findTask(tx: { list: Transaction["list"] }, projectId: string, name: string): Outcome<{ id: string; record: TaskRecord }, "task_not_known">` (M5-S1-T14)
  - `findChild` in `src/controller/agent-command/children.ts`: `findChild(ctx: AgentCommandContext, caller: AgentCaller, name: string): Outcome<{ id: string; record: WorkspaceRecord }, "not_your_agent">` (M5-S1-T10)
  - `openLink` in `src/controller/lifecycle/control.ts`: `openLink(controller: Pick<Controller, "lifecycle">, workspaceId: string): Found<WorkspaceLink>` (M2-S8-T10)
  - `WorkspaceOperations` in `src/controller/agent-command/workspace-operations.ts`: `interface WorkspaceOperations { start(input: StartInput): Promise<Outcome<{ id: string; name: string }>>; remove(workspaceId: string, by: string, reason?: string): Promise<Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }>> }` (M5-S1-T10)
  - `attemptKind` in `src/shared/records/tasks.ts`: `const attemptKind: RecordKind<AttemptRecord>` (M0-S3-T06)
  - `AGENT_HANDLERS` in `src/controller/agent-command/dispatch.ts`: `const AGENT_HANDLERS: Record<string, AgentHandler>` (M5-S1-T01)
  - `dispatchAgentRequest` in `src/controller/agent-command/dispatch.ts`: `dispatchAgentRequest(ctx: AgentCommandContext, workspaceId: string, request: AgentRequest): Promise<Outcome<unknown>>` (M5-S1-T01)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: "start" | "remove" | "stop"; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<RemovalEnd>; stopResult?: Outcome<{ state: "stopped" }, string> } // a member of AgentBench` (M5-S2-T08)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)
  - `agentTerminalId` in `src/controller/delivery/say.ts`: `agentTerminalId(controller: Controller, workspaceId: string): Found<string>` (M3-S5-T01b)

**Goal.** The controller gives the orchestrator the changes and the last terminal lines of a task, and never an empty text for a broken link.

**Steps**
1. In `workspace-operations.ts`, add `readDiff`, which sends `repo.diff` for the complete repository on the link of `openLink`, and `readTerminal`, which sends `term.read` for the terminal of `agentTerminalId` with the number of lines. Without an open link or an agent terminal, each gives `unknown("connection_lost", "Mindhead has no contact with this workspace.")`.
2. In `look.ts`, export `findTarget`. For an orchestrator it finds the task with `findTask` and gives the workspace of its present attempt. A task without one gives `failure("not_started", "The task <name> did not start.")`. For an independent agent it uses `findChild`. `label` is the name that the caller used.
3. Add the handler of `agent.diff`. It gives the answer of `readDiff`, which compares with the base commit and has changes without a commit.
4. Add the handler of `agent.read`. `lines` is a positive integer; the default is `READ_LINES_DEFAULT`. It asks for at most `READ_LINES_MAX` lines and gives `{ text, cut }`. `cut` is `true` if the request had more lines than the maximum, or if the supervisor cut the text.
5. The two handlers serve the roles `orchestrator` and `independent`. A `failure` and an `unknown` go through without a change.
6. In the bench, `operations.diffs` and `operations.terminals` are tables by workspace name that a test fills. `readTerminal` gives the last lines of the text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-25: read gives at most 1000 lines and tells the cut` | `src/controller/agent-command/look.test.ts` | `operations.terminals` has 1100 numbered lines for `api-1`. `agent.read` with `lines: 1001` gives the lines 101 to 1100 and `cut: true`. With `lines: 1000`, `cut` is `false`. |
| `AGC-23: a broken link is not an empty result` | same | `operations.diffs` has `unknown("connection_lost", ...)` for `api-1`. `agent.diff` gives `unknown` with this cause. |
| `AGC-23: a task that did not start has no changes to show` | same | `agent.diff` for a planned task gives `not_started`. |

**Acceptance**

```sh
bun test src/controller/agent-command/look.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `look.ts` uses `findTarget` for each name.
- [ ] The two limits have their requirement in a comment.

### M5-S2-T11b Print the commands diff and read

- Size: small
- Depends on: M5-S2-T11
- Implements: AGC-23, AGC-24
- Secondary: AGC-25
- Read: docs/specs/interfaces/agent-command.md section 5 "Plan and evidence"
- Files: create `src/agentcmd/commands/diff.ts`; create `src/agentcmd/commands/read.ts`; change `src/agentcmd/run.ts`; create `src/agentcmd/commands/look.test.ts`
- Gives: none
- Uses:
  - `AGENT_COMMAND_RUNNERS` in `src/agentcmd/run.ts`: `const AGENT_COMMAND_RUNNERS: Record<string, (args: string[], io: AgentCommandIo) => Promise<number>>` (M5-S1-T01b)
  - `parseAgentArguments` in `src/agentcmd/commands/spawn.ts`: `parseAgentArguments(command: string, args: string[]): Outcome<{ words: string[]; options: Record<string, string | true | string[]> }, "usage">` (M5-S1-T10b)
  - `sendAgentRequest` in `src/agentcmd/run.ts`: `sendAgentRequest(io: AgentCommandIo, method: string, params: unknown): Promise<Outcome<unknown>>` (M5-S1-T01b)
  - `printOutcome` in `src/agentcmd/run.ts`: `printOutcome(io: AgentCommandIo, outcome: Outcome<unknown>, text: (value: unknown) => string): number` (M5-S1-T04)
  - `printQuote` in `src/agentcmd/commands/inbox.ts`: `printQuote(text: string, sender: string): string` (M5-S1-T08b)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)
  - `readDiff` in `src/controller/agent-command/workspace-operations.ts`: `readDiff(workspaceId: string): Promise<Outcome<{ text: string; files: number; cut: boolean }>> // a member of WorkspaceOperations` (M5-S2-T11)
  - `readTerminal` in `src/controller/agent-command/workspace-operations.ts`: `readTerminal(workspaceId: string, lines: number): Promise<Outcome<{ text: string; cut: boolean }>> // a member of WorkspaceOperations` (M5-S2-T11)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: "start" | "remove" | "stop"; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<RemovalEnd>; stopResult?: Outcome<{ state: "stopped" }, string> } // a member of AgentBench` (M5-S2-T08)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)

**Goal.** `mindhead diff` prints the changes or that there are none, and `mindhead read` prints the last lines of the terminal.

**Steps**
1. In `diff.ts`, add the entry `diff`. It prints `Changes of <name>:` and then the text through `stripControlCharacters` with its line feeds. If `files` is 0 in a `success`, print only `<name> has no changes.`.
2. If `cut` is `true`, `diff` prints `The text is cut.` as its last line.
3. In `read.ts`, add the entry `read`. `--lines` needs a positive integer; else print `Usage: mindhead read <name> [--lines <number>]` to `io.err` and return 1. Without the option, send no field `lines`.
4. `read` prints the text with `printQuote(text, name)`. If `cut` is `true`, the last line is `The text is cut. The maximum is 1000 lines.`.
5. A `failure` and an `unknown` of the two commands go to `printOutcome`. No other path prints `has no changes`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-23: diff prints the changes or that there are none` | `src/agentcmd/commands/look.test.ts` | `operations.diffs` has the text `+a` with 1 file for `api-1`. `diff api` prints `Changes of api:` and `+a`. With 0 files, it prints `api has no changes.`. |
| `AGC-23: a broken link is an error` | same | `operations.diffs` has `unknown("connection_lost", ...)`. `exitCode` is 2, and neither output has `no changes`. |
| `AGC-24: read gives 80 lines or the selected number` | same | With 1100 numbered lines, `read api` has `> 1021` to `> 1100`, and `read api --lines 12` has `> 1089` to `> 1100` and not `> 1088`. |
| `AGC-25: read tells the cut` | same | `read api --lines 1001` ends with `The text is cut. The maximum is 1000 lines.` and has `> 101` and not `> 100`. |

**Acceptance**

```sh
bun test src/agentcmd/commands/look.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `has no changes` is in one place of the source.
- [ ] The default of 80 lines comes from the controller and is not in `read.ts`.

### M5-S2-T12 Send a text to the agent of a task

- Size: medium
- Depends on: M5-S2-T11
- Implements: AGC-27
- Secondary: AGC-26
- Read: docs/specs/interfaces/agent-command.md section 4 "Messages to an agent"; docs/specs/agents/delivery.md requirements DLV-16, DLV-17 and DLV-48
- Files: create `src/controller/agent-command/send.ts`; create `src/controller/agent-command/input-authorizations.ts`; change `src/controller/agent-command/workspace-operations.ts`; change `src/controller/agent-command/dispatch.ts`; change `src/testing/agent-bench.ts`; create `src/controller/agent-command/send.test.ts`
- Gives:
  - `sendText` in `src/controller/agent-command/workspace-operations.ts`: `sendText(workspaceId: string, text: string, terminalId?: string): Promise<Outcome<{ status: "sent" | "waits" | "started"; cause?: string }>> // a member of WorkspaceOperations; terminalId is an input authorization`
  - `agentTerminalOf` in `src/controller/agent-command/workspace-operations.ts`: `agentTerminalOf(workspaceId: string): Outcome<string> // a member of WorkspaceOperations; the identifier of the present agent terminal`
  - `permitInput` in `src/controller/agent-command/input-authorizations.ts`: `permitInput(workspaceId: string, terminalId: string): void`
  - `takeAuthorization` in `src/controller/agent-command/input-authorizations.ts`: `takeAuthorization(workspaceId: string, terminalId: string): boolean // true one time for the permitted terminal`
- Uses:
  - `findTarget` in `src/controller/agent-command/look.ts`: `findTarget(ctx: AgentCommandContext, caller: AgentCaller, name: string): Outcome<{ workspaceId: string; label: string; taskId?: string }, "task_not_known" | "not_started" | "not_your_agent">` (M5-S2-T11)
  - `sendNow` in `src/controller/delivery/send-now.ts`: `sendNow(controller: Controller, input: SendNow): Promise<Outcome<Delivery, ErrorCode>>` (M3-S5-T10)
  - `agentTerminalId` in `src/controller/delivery/say.ts`: `agentTerminalId(controller: Controller, workspaceId: string): Found<string>` (M3-S5-T01b)
  - `LiveStates` in `src/controller/agent-command/live-states.ts`: `interface LiveStates { shown(workspaceId: string): ShownState | undefined; agent(workspaceId: string): AgentView | undefined; onChange(run: () => void): () => void }` (M5-S1-T08)
  - `setLive` in `src/testing/agent-bench.ts`: `setLive(workspace: string, value: { shown?: Partial<ShownState>; agent?: Partial<AgentView> }): void // a member of AgentBench; makes one change of LiveStates` (M5-S1-T08)
  - `AGENT_HANDLERS` in `src/controller/agent-command/dispatch.ts`: `const AGENT_HANDLERS: Record<string, AgentHandler>` (M5-S1-T01)
  - `dispatchAgentRequest` in `src/controller/agent-command/dispatch.ts`: `dispatchAgentRequest(ctx: AgentCommandContext, workspaceId: string, request: AgentRequest): Promise<Outcome<unknown>>` (M5-S1-T01)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: "start" | "remove" | "stop"; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<RemovalEnd>; stopResult?: Outcome<{ state: "stopped" }, string> } // a member of AgentBench` (M5-S2-T08)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `addTaskEvent` in `src/controller/data-model/task-history.ts`: `addTaskEvent(tx: Transaction, event: { projectId: string; taskId: string; at: number; by: RecordActor; type: string; evidence?: Record<string, unknown>; testException?: boolean }): number // the number of the event; the store has evidence as JSON text` (M5-S1-T14)
  - `authorize` in `src/controller/delivery/authorization.ts`: `authorize(actor: Actor, force: string | undefined): Outcome<Authorization | undefined, "not-permitted">` (M3-S5-T11)

**Goal.** The controller tells which of three things occurred with a text, and never answers a harness prompt without the person.

**Steps**
1. In `workspace-operations.ts`, add `sendText`, which calls `sendNow(controller, { workspaceId, text, authorization })`. With `terminalId`, `authorization` is the value of `authorize({ kind: "person", client: "agent command" }, terminalId)`. `sent`, `waits` and `started` stay. `failed` gives `failure`, and `maybe` gives `unknown("connection_lost", "It is not known if the text arrived.")`.
2. Add `agentTerminalOf`: an absent `agentTerminalId` gives `failure("no_terminal", ...)`. In `input-authorizations.ts`, export `permitInput` and `takeAuthorization`. The values are in memory only. A value ends after one use, when a different terminal asks, and when the controller stops (additions to the specification).
3. In `send.ts`, export the handler of `agent.send` for the roles `orchestrator` and `independent`. The receiver comes from `findTarget`. The text is `[Mindhead] Message from <sender name>:`, a line feed and the text of the caller.
4. With `force: true`, and the agent state `waiting` or `unknown`: if `takeAuthorization` is `true` for the present agent terminal, send with this terminal. Else give `failure("input_not_authorized", "A harness prompt of <name> is open. Only a person can answer it, in the terminal of <name>.")`, and send nothing.
5. With `force: true` and each other agent state, send as without `force`.
6. A successful send to a task adds the event `message_sent` with `addTaskEvent`. M5-S3 reads it for the reminders.
7. No handler of `AGENT_HANDLERS` calls `permitInput`. M6-S7 connects it to a person if the specifications name a command for it; until then each `--force` at a prompt is refused.
8. In the bench, `operations.sendResult` is the result of `sendText`, and `operations.terminalIds` is a table by workspace name.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-26: the three results of a delivery come through` | `src/controller/agent-command/send.test.ts` | `sendResult` is `sent`, `waits` with the cause `the agent is in a turn`, and `started`. `agent.send` gives the same `status` and `cause`. The text of the call starts with `[Mindhead] Message from lead-shop:`. |
| `AGC-27: force at a harness prompt needs the person` | same | `setLive("api-1", { agent: { state: "waiting" } })`. `agent.send` with `force: true` gives `input_not_authorized`, and `operations.calls` has no `sendText`. |
| `AGC-27: a permission applies only to its terminal` | same | After `permitInput(id("api-1"), "t1")`, the present terminal is `t2`. `agent.send` with `force: true` gives `input_not_authorized`, and `operations.calls` has no `sendText`. |
| `AGC-27: a permission applies one time` | same | After `permitInput` for the present terminal, the first `agent.send` with `force: true` succeeds, and the second gives `input_not_authorized`. |

**Acceptance**

```sh
bun test src/controller/agent-command/send.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `permitInput` has no caller below `src/controller/agent-command/` except the test.
- [ ] The text of one agent never goes to a second agent as a message of the person.

### M5-S2-T12b Print the command send

- Size: small
- Depends on: M5-S2-T12, M5-S2-T10b
- Implements: AGC-26
- Secondary: AGC-27
- Read: docs/specs/interfaces/agent-command.md section 4 "Messages to an agent"
- Files: create `src/agentcmd/commands/send.ts`; change `src/agentcmd/run.ts`; create `src/agentcmd/commands/send.test.ts`
- Gives: none
- Uses:
  - `AGENT_COMMAND_RUNNERS` in `src/agentcmd/run.ts`: `const AGENT_COMMAND_RUNNERS: Record<string, (args: string[], io: AgentCommandIo) => Promise<number>>` (M5-S1-T01b)
  - `parseAgentArguments` in `src/agentcmd/commands/spawn.ts`: `parseAgentArguments(command: string, args: string[]): Outcome<{ words: string[]; options: Record<string, string | true | string[]> }, "usage">` (M5-S1-T10b)
  - `sendAgentRequest` in `src/agentcmd/run.ts`: `sendAgentRequest(io: AgentCommandIo, method: string, params: unknown): Promise<Outcome<unknown>>` (M5-S1-T01b)
  - `printOutcome` in `src/agentcmd/run.ts`: `printOutcome(io: AgentCommandIo, outcome: Outcome<unknown>, text: (value: unknown) => string): number` (M5-S1-T04)
  - `sendText` in `src/controller/agent-command/workspace-operations.ts`: `sendText(workspaceId: string, text: string, terminalId?: string): Promise<Outcome<{ status: "sent" | "waits" | "started"; cause?: string }>> // a member of WorkspaceOperations; terminalId is an input authorization` (M5-S2-T12)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: "start" | "remove" | "stop"; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<RemovalEnd>; stopResult?: Outcome<{ state: "stopped" }, string> } // a member of AgentBench` (M5-S2-T08)
  - `setLive` in `src/testing/agent-bench.ts`: `setLive(workspace: string, value: { shown?: Partial<ShownState>; agent?: Partial<AgentView> }): void // a member of AgentBench; makes one change of LiveStates` (M5-S1-T08)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)

**Goal.** `mindhead send` tells if the text arrived, waits or started the harness again.

**Steps**
1. In `send.ts`, add the entry `send`. `mindhead send <name> "<text>" [--force]` sends `agent.send` with `{ name, text }`, and with `force: true` for the option.
2. Print `The text arrived.` for `sent`, `The text waits: <cause>.` for `waits`, and `The harness started again with the text.` for `started`. The code is 0 for each one.
3. A `failure` and an `unknown` go to `printOutcome`. The command never sends the text a second time (LNK-21).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-26: send tells arrived, waits and started again` | `src/agentcmd/commands/send.test.ts` | For the three values of `sendResult`, `send api "y"` prints `The text arrived.`, `The text waits: the agent is in a turn.` and `The harness started again with the text.`. |
| `AGC-26: a delivery that is not known ends with code 2` | same | `sendResult` is `unknown("connection_lost", ...)`. `exitCode` is 2, `stderr` starts with `The result is not known:`, and `operations.calls` has one `sendText`. |
| `AGC-27: a refused force ends with code 1` | same | The agent of `api-1` has the state `waiting`. `send api "y" --force` gives `exitCode` 1 and `Only a person can answer it, in the terminal of api.`. |

**Acceptance**

```sh
bun test src/agentcmd/commands/send.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `send.ts` has no repeat of its own.
- [ ] The three sentences are in one `switch` over the status.

### M5-S2-T13 Show the plan and change the crew from the command line

- Size: medium
- Depends on: M5-S2-T05b, M5-S2-T10
- Implements: CLI-14
- Secondary: SUP-45
- Read: docs/specs/interfaces/command-line.md table 2 and the list below it; docs/specs/interfaces/server-interface.md table 24, rows `orchestrator.issues` and `orchestrator.update`
- Files: change `src/controller/supervision/calls.ts`; change `src/controller/supervision/crew.ts`; change `src/controller/supervision/orchestrator.ts`; change `src/cli/commands/orchestrate.ts`; change `src/cli/commands/orchestrate.test.ts`
- Gives:
  - `writeCrew` in `src/controller/supervision/crew.ts`: `writeCrew(ctx: AgentCommandContext, projectId: string, crew: Crew): Promise<Outcome<Crew, "parameter_not_valid">>`
  - `beginGoals` in `src/controller/supervision/orchestrator.ts`: `beginGoals(ctx: AgentCommandContext, projectId: string, texts: string[]): Promise<Outcome<{ workspaceId: string; started: boolean }>>`
- Uses:
  - `readIssue` in `src/controller/git-flow/issues.ts`: `readIssue(controller: Controller, projectId: string, number: number): Promise<Outcome<{ issue: Issue; comments: { author: string; body: string }[] }, IssueRefusal>>` (M3-S10-T03)
  - `beginGoal` in `src/controller/supervision/orchestrator.ts`: `beginGoal(ctx: AgentCommandContext, projectId: string, text?: string, hostId?: string): Promise<Outcome<{ workspaceId: string; started: boolean }>>` (M5-S2-T01)
  - `checkCrewChoice` in `src/controller/supervision/crew.ts`: `checkCrewChoice(ctx: AgentCommandContext, projectId: string, choice: { hostId?: string; harness?: string; model?: string }): Outcome<true, "not_in_crew" | "harness_not_permitted">` (M5-S2-T04)
  - `onSupervisionEvent` in `src/controller/supervision/task-queue.ts`: `onSupervisionEvent(ctx: AgentCommandContext, projectId: string): Promise<void> // a place, a task or the crew changed` (M5-S2-T04)
  - `orchestrator.issues` in `src/shared/api/tasks.ts`: `orchestrator.issues({ projectId: string; numbers: number[]; force?: string }): { workspace: Workspace; delivery?: Delivery }` (M4-S1-T09)
  - `orchestrator.update` in `src/shared/api/tasks.ts`: `orchestrator.update({ projectId: string; crew: Crew }): Crew` (M4-S1-T09)
  - `pauseStarts` in `src/controller/supervision/start-limit.ts`: `pauseStarts(ctx: AgentCommandContext, projectId: string, paused: boolean): Promise<Outcome<true>>` (M5-S2-T05)
  - `ORCHESTRATE_COMMANDS` in `src/cli/commands/orchestrate.ts`: `const ORCHESTRATE_COMMANDS: CommandSpec[]` (M5-S2-T01b)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `Crew` in `src/controller/supervision/crew.ts`: `type Crew = { harness: string; model?: string; harnesses: string[]; allowedModels?: Record<string, string[]>; hosts: string[]; atOnce: number; assessor?: { harness: string; model?: string }; paused?: "person" | "limit" }` (M5-S2-T04)
  - `serveBench` in `src/testing/agent-bench.ts`: `serveBench(): Promise<{ bench: AgentBench; home: string; call(method: string, params: unknown): Promise<{ status: number; body: unknown }>; setLosses(workspace: string, causes: string[]): void; stop(): Promise<void> }> // the seeded bench behind a real server` (M5-S1-T08c)
  - `issuePrompt` in `src/controller/git-flow/issue-prompt.ts`: `issuePrompt(issue: Issue, comments: { author: string; body: string }[]): string` (M3-S10-T03b)

**Goal.** A person gives issues as goals, sets the limits of the agents and renews the start limit in a terminal.

**Steps**
1. In `orchestrator.ts`, export `beginGoals`. It writes all goals in one transaction and then starts or tells the orchestrator one time, with the rules of `beginGoal`.
2. Add the handler of `orchestrator.issues` for 1 to 10 numbers. It reads each issue with `readIssue`. The goal text is `issuePrompt(issue, comments)`, which has the text of the issue as a quote. If one read is not a `success`, write no goal and give its error with `Issue <number>:` before the message. Else call `beginGoals`.
3. In `crew.ts`, export `writeCrew`. It checks each host, harness and model, and `atOnce` from 1 to 100 (addition to the specification). One value that is not correct refuses all (PRJ-10) and names the value. A `paused` of the project stays. After the write, call `onSupervisionEvent`.
4. Add the handler of `orchestrator.update`, which calls `writeCrew`.
5. Add to `mindhead orchestrate` the options `--issue <numbers>`, `--pause`, `--resume`, `--harness`, `--model`, `--agents`, `--models`, `--hosts`, `--at-once`, `--assessor` and `--assessor-model`. Lists have commas. `--pause` and `--resume` call `orchestrator.pause`.
6. `validate` of the command refuses more than 10 numbers with `At most 10 issues are possible in one command.`, and a goal together with `--issue`, `--pause` or `--resume`.
7. The settings options read the present `Crew` of the project from the state, change only the given values, send `orchestrator.update`, and print the new values. `--models` limits the models of the harness of `--harness` or of the present one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-14: more than 10 issues are refused` | `src/cli/commands/orchestrate.test.ts` | Each test of this card uses `serveBench` and gives its `home` to `runCli`. `orchestrate --issue 1,2,3,4,5,6,7,8,9,10,11 --project shop` gives the exit code 1 and `At most 10 issues are possible in one command.`. The number of goals is the same. |
| `CLI-14: an issue that cannot be read makes no goal` | same | The project `shop` of the bench has no git host, thus `readIssue` is not a `success`. `orchestrate --issue 1,2 --project shop` gives an exit code that is not 0 and `Issue 1:`, and the store has no new goal. |
| `CLI-14: one bad setting changes no setting` | same | `orchestrate --at-once 2 --hosts none --project shop` gives the exit code 1 and names `none`. `settings.orchestrator` is the same as before. |
| `SUP-45 CLI-14: resume renews the limit as a person` | same | `settings.orchestrator.paused` of `shop` is `limit`, and the test seeds the planned task `db`. `orchestrate --resume --project shop` gives the exit code 0, and the task is `started`. |

**Acceptance**

```sh
bun test src/cli/commands/orchestrate.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `writeCrew` is the only function that writes the crew.
- [ ] Each number of an issue goes to the server as a number.

### M5-S2-T13b Show the tasks in a terminal

- Size: medium
- Depends on: M5-S2-T13, M5-S2-T09b
- Implements: CLI-15
- Read: docs/specs/interfaces/command-line.md table 2, rows `tasks` and `tasks --problems`; docs/specs/interfaces/server-interface.md table 4, row "Task"
- Files: change `src/controller/server-interface/state.ts`; change `src/controller/supervision/board.ts`; change `src/cli/commands/tasks.ts`; change `src/cli/commands/tasks.test.ts`
- Gives:
  - `taskObjects` in `src/controller/supervision/board.ts`: `taskObjects(ctx: AgentCommandContext): StateTask[] // the state objects of the kind "task"`
  - `StateTask` in `src/controller/supervision/board.ts`: `type StateTask = TaskObject & { row?: BoardRow; problem?: string } // id is the objectId of the key, as in TaskObject`
- Uses:
  - `readBoard` in `src/controller/supervision/board.ts`: `readBoard(ctx: AgentCommandContext, projectId: string): Outcome<BoardRow[]>` (M5-S2-T10)
  - `findTaskProblems` in `src/controller/agent-command/task-problems.ts`: `findTaskProblems(ctx: AgentCommandContext, projectId: string): { task: string; problem: string; nextStep: string }[]` (M5-S1-T12)
  - `agentCommandContext` in `src/controller/agent-command/dispatch.ts`: `agentCommandContext(controller: Controller): AgentCommandContext` (M5-S1-T01)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: StateObjects }` (M4-S1-T01c)
  - `TASK_COMMANDS` in `src/cli/commands/tasks.ts`: `const TASK_COMMANDS: CommandSpec[]` (M5-S2-T09b)
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string` (M3-S2-T12)
  - `findProject` in `src/cli/select.ts`: `findProject(option: string | undefined, repository: Outcome<Found<Repository>, "git-failed">, projects: readonly (NamedObject & { source: string })[]): Outcome<NamedObject, "absent" | "ambiguous" | "ask-for-project">` (M3-S2-T05)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `serveBench` in `src/testing/agent-bench.ts`: `serveBench(): Promise<{ bench: AgentBench; home: string; call(method: string, params: unknown): Promise<{ status: number; body: unknown }>; setLosses(workspace: string, causes: string[]): void; stop(): Promise<void> }> // the seeded bench behind a real server` (M5-S1-T08c)
  - `readRepository` in `src/cli/repository.ts`: `readRepository(cwd: string, clock: Clock): Promise<Outcome<Found<Repository>, "git-failed">>` (M3-S2-T05)
  - `TaskObject` in `src/shared/task-object.ts`: `type TaskObject = { id: string; taskId: string; projectId: string; name: string; status: "planned" | "started" | "done" | "dropped"; position: number; dependencies: string[]; reasons: string[]; workspaceId?: string; waits?: string; reported?: boolean; acceptedAt?: number }` (M4-S3-T04b)

**Goal.** `mindhead tasks` prints the states and the dependencies of the tasks, and the details that an option selects.

**Steps**
1. In `board.ts`, export `StateTask` and `taskObjects`. It keeps each object and field that the present reader of the kind `task` makes, and moves that code from `state.ts` to `board.ts`. A task with a row of `readBoard` gets this row as `row`, and its `hold` as `waits`. A task of `findTaskProblems` gets `<problem>. Next: <next step>` as `problem` (addition to the specification).
2. In `state.ts`, give the reader of the kind `task` the function `taskObjects`.
3. Add `tasks [--project <name>] [--now] [--wide] [--problems]` to `TASK_COMMANDS`. It finds the project with `findProject` and `readRepository`, reads the state and prints a table of the tasks with a `row`, by `position`, with the columns `NAME`, `STATUS`, `AGENT` and `WAITS FOR`. `--now` adds `ACTIVITY`, and `--wide` adds `WORKSPACE`, `HOST` and `ATTEMPTS`.
4. `--problems` prints only the tasks with a `problem`, one line `<task>: <problem>` for each, or `No task has a problem.`.
5. Each text of an agent goes through `inlineOutside`. `--json` prints the objects of the server without a change. Without a task, print `No tasks.`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-15: tasks shows states, dependencies and the selected details` | `src/cli/commands/tasks.test.ts` | Each test of this card uses `serveBench` and gives its `home` to `runCli`. The test seeds `a` as `started` with a workspace and `b`, which depends on `a`. `tasks --project shop` has the columns `NAME`, `STATUS`, `AGENT` and `WAITS FOR`, and `a` in the line of `b`. `--now` adds `ACTIVITY`, and `--wide` adds `WORKSPACE`, `HOST` and `ATTEMPTS`. |
| `CLI-15: tasks --problems shows only the task without its workspace` | same | The workspace record of `a` is deleted. The output has `a: its workspace is absent.` and no line for `b`. |
| `CLI-15: a server that does not answer is not an empty list` | same | The server ends before the command. The exit code is not 0, and the output has no `No tasks.`. |

**Acceptance**

```sh
bun test src/cli/commands/tasks.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The CLI has no function that reads or orders tasks by itself.
- [ ] The problems come only from `findTaskProblems`.

### M5-S2-T13c Reset and remove the orchestrator

- Size: medium
- Depends on: M5-S2-T13
- Implements: none
- Secondary: API-45, CLI-14
- Read: docs/specs/interfaces/command-line.md table 2, row `orchestrate --reset`, and table 10, row `orchestrate --remove`; docs/specs/interfaces/server-interface.md table 24, rows `orchestrator.reset` and `orchestrator.remove`
- Files: create `src/controller/supervision/end-orchestrator.ts`; change `src/controller/supervision/calls.ts`; change `src/controller/agent-command/workspace-operations.ts`; change `src/cli/commands/orchestrate.ts`; change `src/testing/agent-bench.ts`; change `src/cli/commands/orchestrate.test.ts`
- Gives:
  - `resetOrchestrator` in `src/controller/supervision/end-orchestrator.ts`: `resetOrchestrator(ctx: AgentCommandContext, projectId: string, answer: { effect: string; loss?: boolean }, operationId: string): Promise<Outcome<{ workspaceId: string }, string>>`
  - `removeForPerson` in `src/controller/agent-command/workspace-operations.ts`: `removeForPerson(workspaceId: string, answer: { loss?: boolean }, operationId: string): Promise<Outcome<Removal, string>> // a member of WorkspaceOperations; the actor is the person`
  - `removeOrchestrator` in `src/controller/supervision/end-orchestrator.ts`: `removeOrchestrator(ctx: AgentCommandContext, projectId: string, answer: { agents: boolean; effect: string; loss?: boolean }, operationId: string): Promise<Outcome<Removal[], string>>`
- Uses:
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>` (M3-S12-T01b)
  - `orchestratorOf` in `src/controller/supervision/orchestrator.ts`: `orchestratorOf(ctx: AgentCommandContext, projectId: string): string | undefined // the workspace of the orchestrator` (M5-S2-T01)
  - `beginGoal` in `src/controller/supervision/orchestrator.ts`: `beginGoal(ctx: AgentCommandContext, projectId: string, text?: string, hostId?: string): Promise<Outcome<{ workspaceId: string; started: boolean }>>` (M5-S2-T01)
  - `goalKind` in `src/shared/records/tasks.ts`: `const goalKind: RecordKind<GoalRecord>` (M0-S3-T06)
  - `orchestrator.reset` in `src/shared/api/tasks.ts`: `orchestrator.reset({ projectId: string; effect: string; loss?: boolean }): Workspace` (M4-S1-T09)
  - `orchestrator.remove` in `src/shared/api/tasks.ts`: `orchestrator.remove({ projectId: string; agents?: boolean; effect: string; loss?: boolean }): { removed: Removal[] }` (M4-S1-T09)
  - `confirmEffect` in `src/cli/confirm.ts`: `confirmEffect(client: ApiClient, method: string, params: object, context: CliContext): Promise<Outcome<string, "refused" | "waits" | ErrorCode>>` (M3-S2-T09b)
  - `ORCHESTRATE_COMMANDS` in `src/cli/commands/orchestrate.ts`: `const ORCHESTRATE_COMMANDS: CommandSpec[]` (M5-S2-T01b)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `serveBench` in `src/testing/agent-bench.ts`: `serveBench(): Promise<{ bench: AgentBench; home: string; call(method: string, params: unknown): Promise<{ status: number; body: unknown }>; setLosses(workspace: string, causes: string[]): void; stop(): Promise<void> }> // the seeded bench behind a real server` (M5-S1-T08c)
  - `Controller.effects` in `src/controller/components/start-controller.ts`: `controller.effects: Effects` (M3-S2-T09)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)

**Goal.** A person replaces or removes the orchestrator of a project after the command showed what goes away.

**Steps**
1. In `workspace-operations.ts`, add the member `removeForPerson`. It calls `removeWorkspace(makeSnapshotDeps(controller.lifecycle), ...)` with `by` `{ kind: "person" }`. For `loss: true`, it also gives `loss` and the `effect` of `controller.effects.get("workspace.remove", { id: workspaceId })`. The bench records the call, deletes the record and gives a `Removal` without saved work.
2. Register the effects of `orchestrator.reset` and `orchestrator.remove` with `controller.effects.register`. The items are the workspace of the orchestrator, and with `agents: true` also the workspace of each attempt of an open task. The losses are those of `workspace.remove` for each of them.
3. In `end-orchestrator.ts`, export `removeOrchestrator`. It first pauses the starts, then calls `ctx.workspaces.removeForPerson` for the orchestrator and after it for each other workspace, each with an operation identifier of its own. Then it sets the goals of the project to `ended`, removes `orchestratorId` and the pause, and gives each removal.
4. If one removal is not a `success`, stop there, keep the goals `active`, and give this result with the name of the workspace.
5. Export `resetOrchestrator`. A project with a `started` task gives `failure("state-not-permitted", "A task of <project> still runs.")`. Else remove the orchestrator as above without the agents, and call `beginGoal` without a text. The new orchestrator starts without a goal.
6. Add the two handlers. Each first calls `check` with its `effect`; losses without `loss: true` give `loss-not-confirmed` (API-45).
7. Add `--reset` and `--remove [--agents]` to `mindhead orchestrate`. They call `confirmEffect` and send the call only after its `success`. Print the name and the saved work of each removal.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-14: reset is refused while a task runs` | `src/cli/commands/orchestrate.test.ts` | Each test of this card uses `serveBench`; `runCli` gets its `home`, and `runWithAnswer` gets it as `MINDHEAD_HOME`. `runWithAnswer` for `orchestrate --reset --project shop` with the answer `y` and the `started` task `api` gives the exit code 1 and `A task of shop still runs.`. The orchestrator and its goals stay. |
| `API-45: remove needs the present effect` | same | `orchestrator.remove` with an effect that was read before `setLosses("lead-shop", ["no space"])` gives `effect-changed`, and the workspace of the orchestrator stays. |
| `API-45: remove shows each workspace and ends the goals` | same | `runWithAnswer` for `orchestrate --remove --agents` with the answer `y` prints the names of the orchestrator and of the agent before the question. After it, `activeGoals` is `[]`. |

**Acceptance**

```sh
bun test src/cli/commands/orchestrate.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The orchestrator goes away before the workspaces of its tasks (PRJ-42).
- [ ] No removal of this file runs without the effect that the person saw.

### M5-S2-T14 Give the goals to a new conversation

- Size: small
- Depends on: M5-S2-T10
- Implements: SUP-2
- Read: docs/specs/orchestration/supervision.md section 4 "Goals and workspaces"
- Files: change `src/controller/supervision/orchestrator.ts`; change `src/controller/supervision/plan.ts`; change `src/controller/harnesses/start-agent.ts`; create `src/controller/supervision/continue-goals.test.ts`
- Gives:
  - `continueText` in `src/controller/supervision/orchestrator.ts`: `continueText(ctx: AgentCommandContext, projectId: string): string`
  - `firstPrompt` in `src/controller/harnesses/start-agent.ts`: `firstPrompt(controller: Controller, workspaceId: string, newConversation: boolean): string // the text for a harness that does not continue a conversation`
- Uses:
  - `activeGoals` in `src/controller/supervision/goals.ts`: `activeGoals(ctx: AgentCommandContext, projectId: string): { id: string; record: GoalRecord }[]` (M5-S2-T01)
  - `orchestratorPrompt` in `src/controller/supervision/orchestrator.ts`: `orchestratorPrompt(goals: { id: string; record: GoalRecord }[]): string` (M5-S2-T01)
  - `readBoard` in `src/controller/supervision/board.ts`: `readBoard(ctx: AgentCommandContext, projectId: string): Outcome<BoardRow[]>` (M5-S2-T10)
  - `planTask` in `src/controller/supervision/plan.ts`: `planTask(ctx: AgentCommandContext, caller: AgentCaller, params: PlanInput): Promise<Outcome<{ name: string; state: "starts" | "waits"; reason?: string }>>` (M5-S2-T02b)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `startAgent` in `src/controller/harnesses/start-agent.ts`: `startAgent(controller: Controller, workspace: WorkspaceRecord, options?: { resume?: boolean; prompt?: string; model?: string; operation?: string }): Promise<Outcome<{ runId: string }, "harness-not-available" | "start-refused">>` (M3-S3-T09)
  - `agentCommandContext` in `src/controller/agent-command/dispatch.ts`: `agentCommandContext(controller: Controller): AgentCommandContext` (M5-S1-T01)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `AgentCommands` in `src/controller/lifecycle/agent-start.ts`: `type AgentCommands = { first(taskPrompt: string): string[]; resume(): string[]; promptRoute: "argument" | "terminal"; env: Record<string, string>; files: Record<string, string>; statusInterface?: string; statusTested: boolean }` (M3-S4-T05b)

**Goal.** After the loss of its conversation, the orchestrator gets each active goal with its tasks.

**Steps**
1. In `planTask`, store `goalId`: the goal of the first task of `after`, else of `because`, else the newest active goal. Add no option for it, because table 3 of Agent command is complete.
2. In `orchestrator.ts`, export `continueText`. It starts with `[Mindhead] You start a new conversation. Run "mindhead guide" first.`. For each active goal it has `Goal <id>:`, its text, and below it one line `- <task>: <status>` for each task of this goal. Tasks without a goal come last below `Tasks without a goal:`.
3. If `readBoard` is not a `success`, `continueText` has the goals without tasks and the sentence `The state of the tasks is not known. Run mindhead ls.`.
4. In `start-agent.ts`, export `firstPrompt`. For a workspace with the role `orchestrator` whose `agentStartMark` is not `none`, it returns `continueText`. Each other workspace gets its task prompt.
5. In `startAgent`, replace the function `first` of the `AgentCommands` by one that gets the text of `firstPrompt`. Thus a first start and a harness that did not continue (LFC-22) use it.
6. For `resume: false` without a `prompt` (`mindhead launch --new`), `startAgent` uses `continueText` for an orchestrator, and no prompt for each other workspace. A conversation that continues gets no text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-2: a new conversation gets the two goals with their tasks` | `src/controller/supervision/continue-goals.test.ts` | Two active goals `a` and `b` with one and two tasks. `firstPrompt(controller, id("lead-shop"), true)` with the mark `started` has the text `a` and below it one task name, and then `b` with its two. |
| `SUP-2: the first start gets the goals without a second text` | same | With the mark `none`, `firstPrompt` gives exactly the task prompt of the workspace, which is `orchestratorPrompt`. |
| `SUP-2: goals arrive also if the board cannot be read` | same | `readBoard` gives `unknown`. The text has `a`, `b` and `The state of the tasks is not known. Run mindhead ls.`. |

**Acceptance**

```sh
bun test src/controller/supervision/continue-goals.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of a goal comes from the store and never from the conversation.
- [ ] `startAgent` has one place that selects the first prompt.

### M5-S2-T15 Run two tasks end to end and add the demonstration

- Size: medium
- Depends on: M5-S2-T11b, M5-S2-T12b, M5-S2-T13b, M5-S2-T13c, M5-S2-T14
- Implements: none
- Secondary: SUP-6, SUP-10, SUP-13, SUP-14, AGC-19, SNP-17
- Read: docs/build/conventions.md sections 6.4, 7 and 8
- Files: create `tests/e2e/orchestration.test.ts`; create `scripts/dev/demo-m5-s2.ts`
- Gives: none
- Uses:
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `writeScriptedDefinition` in `src/testing/scripted-harness/definition.ts`: `writeScriptedDefinition(directories: MindheadDirectories): Promise<void>` (M3-S3-T02b)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `retryTask` in `src/controller/supervision/retry.ts`: `retryTask(ctx: AgentCommandContext, projectId: string, taskId: string, by: string, changes: RetryChanges): Promise<Outcome<{ state: "starts" | "waits_for_removal" | "waits"; oldWorkspace?: string }, "task_done">>` (M5-S2-T07)
  - `agentCommandContext` in `src/controller/agent-command/dispatch.ts`: `agentCommandContext(controller: Controller): AgentCommandContext` (M5-S1-T01)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)

**Goal.** A scripted orchestrator plans two tasks in real workspaces, and a retry keeps the work of the old one.

**Steps**
1. In `orchestration.test.ts`, use `forEachTarget("orchestration", (target) => { ... })`, and start a controller on `target.home` with `startController` and `serveController`. Each `runCli` gets `target.home` as `home`. Add a project of `makeGitRepository` with the harness `scripted`. Start the orchestrator with `runCli(["orchestrate", "x"])`.
2. Test 1: send with `mindhead say` the line `$ mindhead spawn --name protocol '$ echo a > a.txt; git add a.txt; git commit -m a'` and the line `$ mindhead spawn --name client --after protocol '$ echo b'` to the orchestrator.
3. Test 2: call `retryTask` for `protocol` through `agentCommandContext` of this controller.
4. In `demo-m5-s2.ts`, start `dist/mindhead serve` on a temporary `MINDHEAD_HOME`, after `writeScriptedDefinition` for the `resolveDirectories` of this home. Step 1 gives the goal. Step 2 plans the two tasks and prints `mindhead tasks --wide`. Step 3 lets the orchestrator run `mindhead show protocol --history` and `mindhead diff protocol` and prints its terminal.
5. Step 4 runs `mindhead orchestrate --pause`, plans the task `third`, prints that it waits, runs `--resume` and prints that it starts. Step 5 drops `client` with `mindhead task drop client` through `runWithAnswer`, and prints `mindhead tasks`.
6. Print `STEP <n> OK: <text>` after each step and `M5-S2 DEMO PASSED` as the last line. Exit with 1 at the first step that fails. Remove all objects at the end, also after a failure.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-6 SUP-10 AGC-19: a dependent task waits in the task queue` | `tests/e2e/orchestration.test.ts` | `mindhead tasks --json` has `protocol` with `started` and `client` with `planned` and the dependency `protocol`. |
| `SUP-13 SUP-14 SNP-17: a retry saves the work and starts one replacement` | same | The mirror has a commit with the message `a`. The engine lists no container and no volume with the label of the old workspace, and one container of the new one with the state `running`. |

**Acceptance**

```sh
bun test tests/e2e/orchestration.test.ts
bun scripts/dev/demo-m5-s2.ts
bun run check
```

Expected: `2 pass`, `0 fail`; five lines `STEP <n> OK` and the last line `M5-S2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script and the tests wait for each event with a limit of 120 seconds.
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
