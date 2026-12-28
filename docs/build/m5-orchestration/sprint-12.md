# M5-S12 Window parts of orchestration and carried parts

Milestone: M5 orchestration
Sprint: M5-S12
Depends on: M5-S11
Requirements: none
Specifications: none
Tasks: 14
New dependencies: none

## Goal

Complete the window for the functions of M5, and show the parts of earlier requirements that the full sprints of M5 could not take.
This sprint implements no new requirement. `docs/build/review/carried-open.md` lists the rows that it takes.

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> M5-S12 '
```

Expected: exit code 0; `30`, the number of carried rows for this sprint.

## Deliveries

- D1: No part of `SETTINGS_PARTS` shows "This part comes in a later version.": usage, models, harnesses, skills, templates and schedules have their one place in the window (NAV-44; M5-S12-T12).
- D2: The Environment view shows the skills of an agent, and a person gives and takes a skill there (M5-S12-T11).
- D3: The charts of the Usage page have a text with the same values (ACC-25; M5-S12-T12).
- D4: Each row of the Carried tables that names this sprint has a card here, with a test whose name starts with the requirement (M5-S12-T01, M5-S12-T02, M5-S12-T03, M5-S12-T04, M5-S12-T05, M5-S12-T06, M5-S12-T07, M5-S12-T08, M5-S12-T08b, M5-S12-T08b, M5-S12-T09, M5-S12-T10).
- D5: `sh scripts/demo/m5.sh` still passes (M5-S12-T13).

## Tasks

### M5-S12-T01 Refuse the decisions of a person from an agent

- Size: medium
- Depends on: none
- Implements: none
- Secondary: HRN-4, HRN-58, GIT-36, GIT-59
- Read: docs/specs/agents/harnesses.md requirements HRN-4 and HRN-58; docs/specs/workspaces/git-flow.md requirements GIT-36 and GIT-59
- Files: create `src/testing/agent-attempts.ts`; change `src/controller/agent-command/dispatch.ts`; create `src/controller/agent-command/person-only.test.ts`
- Gives:
  - `tryAsAgent` in `src/testing/agent-attempts.ts`: `tryAsAgent(bench: AgentBench, workspace: string, method: string, params: unknown): Promise<Outcome<unknown>>`
- Uses:
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `AgentRequest` in `src/shared/agent-requests.ts`: `type AgentRequest = { method: string; params: unknown; operationId: string }` (M5-S1-T01)
  - `dispatchAgentRequest` in `src/controller/agent-command/dispatch.ts`: `dispatchAgentRequest(ctx: AgentCommandContext, workspaceId: string, request: AgentRequest): Promise<Outcome<unknown>>` (M5-S1-T01)
  - `AGENT_HANDLERS` in `src/controller/agent-command/dispatch.ts`: `const AGENT_HANDLERS: Record<AgentMethod, AgentHandler>` (M5-S4-T13)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `Controller.harnesses` in `src/controller/components/start-controller.ts`: `controller.harnesses: HarnessSet // each read gives the present set` (M5-S7-T01)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)

**Goal.** A request with the name of a method for a person never has an effect if an agent or an orchestrator sends it.

**Steps**
1. In `agent-attempts.ts`, export `tryAsAgent`. It makes an `AgentRequest` with an operation identifier of `newOperationId` and gives it to `dispatchAgentRequest` for the named workspace, as the supervisor does for a request of the socket.
2. In `dispatch.ts`, give `failure("method_not_known", "An agent cannot send <method>.")` for each method that is not an own key of `AGENT_HANDLERS`. Use `Object.hasOwn`, so that `constructor` is not a method. Add no handler for a method of the server.
3. In the test, send for `api-1` and for `lead-shop` the methods `agent.harness`, `harness.update`, `harness.except`, `inbox.publish` and `inbox.address`. Seed a harness definition, a version that waits, a publication request and an external address.
4. Compare the store before and after each attempt with a full copy of its records.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-4: an orchestrator cannot change a definition` | `src/controller/agent-command/person-only.test.ts` | `agent.harness` and `harness.update` from `lead-shop` and `api-1` give 4 times `method_not_known`, and `controller.harnesses.list()` gives the same definitions as before. |
| `HRN-58: an exception of an agent does not end the wait` | same | `harness.except` from the two agents gives `method_not_known`, and the version still waits. |
| `GIT-36: an orchestrator cannot approve a publication` | same | `inbox.publish` with `approve: true` from `lead-shop` and `api-1` gives `method_not_known`. The request is open, and `mindhead approve 1` in `lead-shop` has the exit code 1. |
| `GIT-59: an agent cannot approve an external address` | same | `inbox.address` from the two agents gives `method_not_known`, and the project has no approved address. |

**Acceptance**

```sh
bun test src/controller/agent-command/person-only.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No key of `AGENT_HANDLERS` is a name of `METHODS`.

### M5-S12-T02 Refuse a deletion and a loss from an agent

- Size: medium
- Depends on: M5-S12-T01
- Implements: none
- Secondary: SNP-21, SNP-63, HST-62, DLV-48
- Read: docs/specs/workspaces/snapshot.md requirements SNP-21 and SNP-63; docs/specs/hosts/hosts.md requirement HST-62; docs/specs/agents/delivery.md requirement DLV-48
- Files: change `src/controller/agent-command/send.ts`; create `src/controller/agent-command/person-loss.test.ts`
- Gives: none
- Uses:
  - `tryAsAgent` in `src/testing/agent-attempts.ts`: `tryAsAgent(bench: AgentBench, workspace: string, method: string, params: unknown): Promise<Outcome<unknown>>` (M5-S12-T01)
  - `AGENT_COMMAND_RUNNERS` in `src/agentcmd/run.ts`: `const AGENT_COMMAND_RUNNERS: Record<string, (args: string[], io: AgentCommandIo) => Promise<number>>` (M5-S1-T01b)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: { name: "start" | "remove" | "stop"; id: string; input: unknown }[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<RemovalEnd>; stopResult?: Outcome<{ state: "stopped" }, string> } // a member of AgentBench` (M5-S2-T08)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `linkSupervisor` in `src/testing/agent-bench.ts`: `linkSupervisor(workspace: string, answers?: SupervisorScript["answers"]): Promise<TestSupervisor> // a member of AgentBench; received() has the link requests of the controller` (M5-S8-T04)

**Goal.** An agent cannot confirm a loss of work, delete saved work, give up a host or give an input authorization.

**Steps**
1. In `send.ts`, refuse a parameter with the name `authorization`, `terminalAuthorization` or `force` of a type other than `boolean` with `input_not_authorized`. Only `authorizedTerminal` can give an authorization.
2. In the test, send `workspace.remove` with `loss: true`, `removal.delete` and `host.lost` with `tryAsAgent` for `api-1`, `lead-shop` and `solo`. Seed a workspace whose snapshot failed, a removal record with saved work, and an `offline` host.
3. Open a harness prompt in `solo-child`. Send `agent.send` with an invented authorization from `solo-child`, from `lead-shop` and from `solo`, which started it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-21: a loss confirmation of an agent has no effect` | `src/controller/agent-command/person-loss.test.ts` | `workspace.remove` with `loss: true` gives 3 times `method_not_known`. The workspace record is there, and `operations.calls` is empty. |
| `SNP-63: an agent cannot delete saved work` | same | `removal.delete` gives 3 times `method_not_known`, the removal record is there, and no key of `AGENT_COMMAND_RUNNERS` has the name `removed`. |
| `HST-62: an agent cannot confirm a lost host` | same | `host.lost` gives 3 times `method_not_known`, and the record of the host is the same. |
| `DLV-48: an authorization of an agent reaches no terminal` | same | The three requests `agent.send` each give a `failure`, and `received()` of `linkSupervisor("solo-child")` has no `agent.tell`. |

**Acceptance**

```sh
bun test src/controller/agent-command/person-loss.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The three senders of DLV-48 are the agent itself, its orchestrator and its parent.

### M5-S12-T03 Tell the agent about secrets and give the skill files

- Size: medium
- Depends on: none
- Implements: none
- Secondary: PRJ-62, AGC-19
- Read: docs/specs/controller/projects.md requirements PRJ-60 to PRJ-62; docs/specs/interfaces/agent-command.md requirement AGC-19 with table 3
- Files: change `src/controller/supervision/plan.ts`; change `src/controller/agent-command/children.ts`; change `src/agentcmd/commands/spawn.ts`; change `src/controller/supervision/plan.test.ts`; change `src/controller/agent-command/children.test.ts`; change `tests/e2e/orchestration.test.ts`
- Gives:
  - `planTask` in `src/controller/supervision/plan.ts`: `planTask(ctx: AgentCommandContext, caller: AgentCaller, params: PlanInput): Promise<Outcome<{ name: string; state: "starts" | "waits"; reason?: string; usage?: string[]; secretsNotSent?: string[] }>>`
- Uses:
  - `skillDeliveryKind` in `src/shared/records/skills.ts`: `const skillDeliveryKind: RecordKind<{ delivered: { name: string; revision: string; way: string }[]; exceptions: { name: string; cause: string }[] }> // key: [workspaceId]` (M5-S8-T04)
  - `secretsNotSent` in `src/controller/projects/select-secrets.ts`: `secretsNotSent(controller: Controller, projectId: string, harnessId: string, hostId: string): Promise<Outcome<string[], "not_readable">>` (M3-S8-T10)
  - `planTask` in `src/controller/supervision/plan.ts`: `planTask(ctx: AgentCommandContext, caller: AgentCaller, params: PlanInput): Promise<Outcome<{ name: string; state: "starts" | "waits"; reason?: string; usage?: string[] }>>` (M5-S6-T08)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)

**Goal.** The answer of `spawn` names the secrets that the new agent does not get, and `--skill` puts real files into its workspace.

**Steps**
1. In `plan.ts` and `children.ts`, add `secretsNotSent?: string[]` to the value of the answer (addition to the specification). Await `secretsNotSent` for the project, the harness and the host, and use the names of its `success`. A result other than `success` omits the field and prints `It is not known which secrets the new agent does not get.`
2. In `spawn.ts` of the agent command, print for a list that is not empty the line `Secrets that the new agent does not get: <names>.` after the line with the name and the status. Never print a value.
3. In the end-to-end test, share the library skill `lint` with the project, and let a scripted orchestrator run `mindhead spawn "$ cat <skill directory>/lint/SKILL.md" --name db --skill lint`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-62: spawn names the omitted secrets` | `src/controller/supervision/plan.test.ts` | The secret `ONLY_A` is permitted only for a different harness. `runInProcess("lead-shop", ["spawn", "x", "--name", "db"])` prints `db starts.` and `Secrets that the new agent does not get: ONLY_A.`, and the output has no value of a secret. |
| `PRJ-62: an independent agent gets the same line` | `src/controller/agent-command/children.test.ts` | The same `spawn` in `solo` prints the line with `ONLY_A`. |
| `AGC-19: a skill of spawn is in the new workspace` | `tests/e2e/orchestration.test.ts` | The output of the terminal of `db` contains the text of `SKILL.md` of `lint`, and `skillDeliveryKind` of the workspace has `lint`. |

**Acceptance**

```sh
bun test src/controller/supervision/plan.test.ts src/controller/agent-command/children.test.ts
bun test tests/e2e/orchestration.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A `spawn` without an omitted secret prints no further line.

### M5-S12-T04 Show the states of real agents on the board

- Size: small
- Depends on: none
- Implements: none
- Secondary: AST-40, AST-42, AGC-21
- Read: docs/specs/agents/agent-status.md requirements AST-40 and AST-42; docs/specs/interfaces/agent-command.md requirement AGC-21
- Files: change `src/controller/supervision/board.ts`; change `src/controller/supervision/board.test.ts`
- Gives:
  - `BoardRow` in `src/controller/supervision/board.ts`: `type BoardRow = { name: string; status: string; hold?: string; dependsOn: string[]; agent?: { state: string; source: string; ageMs: number; cause?: string; last?: { state: string; ageMs: number } }; shown?: string; activity?: string; workspace?: string; host?: string; attempts: number }`
- Uses:
  - `readBoard` in `src/controller/supervision/board.ts`: `readBoard(ctx: AgentCommandContext, projectId: string): Outcome<BoardRow[]>` (M5-S2-T10)
  - `agentView` in `src/controller/agent-status/view.ts`: `agentView(controller: Controller, workspaceId: string): AgentView | undefined` (M3-S4-T08)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: StateObjects }` (M4-S1-T01c)
  - `renderBoard` in `src/controller/supervision/board.ts`: `renderBoard(rows: BoardRow[], options: { now: boolean; wide: boolean }): string` (M5-S2-T10)
  - `UsageLimits` in `src/controller/usage/limits.ts`: `class UsageLimits implements LimitSource { constructor(deps: { store: Store; clock: Clock }); start(): Promise<void>; onRefusal(provider: string, account: string, leftMs?: number): Promise<void>; onAnswer(provider: string, account: string): Promise<void> }` (M5-S6-T07b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `limitAgent` in `src/testing/agent-bench.ts`: `limitAgent(workspace: string, endsAt?: number): Promise<void> // a member of AgentBench; endsAt is a time in milliseconds` (M5-S3-T06)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)

**Goal.** The board gives for each task the state, the source and the age, also if the workspace is not reachable or the provider is at its limit.

**Steps**
1. In `readBoard`, take the state, the source and the age of `agent` from `agentView`. Do not calculate a second state.
2. For an `unreachable` workspace, `state` is `unknown`, and the new field `last` has the last known state with its age (addition to the specification). `renderBoard` prints `unknown (last: working, 5m ago)`.
3. For an agent whose provider is at its limit, `activity` is `waits for <provider> until <time>`, with the provider and the end time of `ctx.limits`. Without an end time, it is `waits for <provider>, end not known`.
4. `renderBoard` prints the source after the state for `--now`, for example `working (hook, 12s)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-40: the board shows the last known state` | `src/controller/supervision/board.test.ts` | `api-1` is `working`, then its host is `offline` for 300000 ms of the `TestClock`. `runInProcess("lead-shop", ["ls"])` contains `unknown (last: working, 5m ago)`. |
| `AST-42: each task has its three values` | same | `readBoard` for `shop` gives for `api` an `agent` with `state: "working"`, a `source` that is not empty and `ageMs` equal to the time of the `TestClock` since the status. |
| `AGC-21: the activity has the provider and the end time` | same | After `limitAgent("api-1", 3600000)`, an end at 1970-01-01T01:00Z, `ls --now` contains `waits for scripted until` and `01:00`. |

**Acceptance**

```sh
bun test src/controller/supervision/board.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A state of `readBoard` never comes from the text of a terminal.

### M5-S12-T05 Test the only orchestrator and the only owner

- Size: medium
- Depends on: none
- Implements: none
- Secondary: CMP-34, PRJ-42, STO-36
- Read: docs/specs/controller/components.md requirement CMP-34; docs/specs/controller/projects.md requirement PRJ-42; docs/specs/controller/store.md requirement STO-36
- Files: create `tests/e2e/helpers/second-controller.ts`; create `tests/e2e/one-orchestrator.test.ts`
- Gives:
  - `startSecondController` in `tests/e2e/helpers/second-controller.ts`: `startSecondController(target: E2eTarget): Promise<{ home: string; stop(): Promise<void> }>`
- Uses:
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)

**Goal.** Real containers show that a project keeps one orchestrator, and that only the owner gets the requests of an agent.

**Steps**
1. The first controller is that of `targetController(target)`. In `second-controller.ts`, export `startSecondController`. It starts a controller with `startController` and its own temporary `MINDHEAD_HOME` on the same engine, and `stop` removes only the objects of this controller.
2. For CMP-34, start a real orchestrator with `mindhead orchestrate`. Make a second workspace, delete its record from the store and give its label data the role `orchestrator`. Restart the controller, so that the adoption finds it.
3. For PRJ-42, give the orchestrator two open tasks, one of which waits. Run `mindhead project rm <project> --agents` with `runWithAnswer` and the answer `y`.
4. For STO-36, let the second controller try a link to a workspace of the first one while the link of the owner is open. Then the agent runs `mindhead ask "one or two?"`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-34: adoption makes no second orchestrator` | `tests/e2e/one-orchestrator.test.ts` | After the restart, the project has 1 workspace with the role `orchestrator`, the same one as before. The adopted workspace is there with a different role. |
| `PRJ-42: a removed project starts nothing` | same | The first removed container is the one of the orchestrator. 30 seconds after the command, `podman ps -a` with the label of the project gives an empty list, and no container was created after the start of the command. |
| `STO-36: only the owner gets a real agent command` | same | The attempt of the second controller is refused. The question is one time in the store of the first controller, and the store of the second one has no question. |

**Acceptance**

```sh
bun test tests/e2e/one-orchestrator.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test deletes the store record only in its own `MINDHEAD_HOME`.

### M5-S12-T06 Test the three results of a question to a provider

- Size: small
- Depends on: none
- Implements: none
- Secondary: ENG-1, ENG-35
- Read: docs/specs/hosts/engine-results.md section 4 table 1 and requirements ENG-1 and ENG-35
- Files: change `src/controller/usage/ask-provider.ts`; change `src/testing/provider-server.ts`; change `src/controller/usage/ask-provider.test.ts`
- Gives:
  - `ProviderMode` in `src/testing/provider-server.ts`: `type ProviderMode = "ok" | "silent" | "error" | "damaged" | "unauthorized" | "endless"`
  - `openConnections` in `src/testing/provider-server.ts`: `openConnections(): number // a member of ProviderServer`
- Uses:
  - `askProvider` in `src/controller/usage/ask-provider.ts`: `askProvider(entry: ProviderInterface, account: string, credential: Secret, clock: Clock): Promise<Outcome<UsageFigure[], "refused_credential" | "provider_error">>` (M5-S6-T01)
  - `ProviderServer` in `src/testing/provider-server.ts`: `interface ProviderServer { url: string; requests: { method: string; path: string; headers: Record<string, string> }[]; setMode(mode: ProviderMode): void; setUsage(answer: unknown): void; close(): Promise<void> }` (M5-S6-T01)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `startProviderServer` in `src/testing/provider-server.ts`: `startProviderServer(options?: { mode?: ProviderMode }): Promise<ProviderServer>` (M5-S6-T01)

**Goal.** A question to a provider gives exactly one of success, failure and not known, also for an answer that has no end.

**Steps**
1. In `provider-server.ts`, add the mode `endless`: the status 200 and then 65536 bytes again and again, until the client closes the connection. Add `openConnections(): number` to `ProviderServer`.
2. In `ask-provider.ts`, read a maximum of `USAGE_ANSWER_MAX_BYTES = 1048576` bytes (addition to the specification). Above it, close the connection and give `unknown("too_large", "The answer of <provider> has no end.")`.
3. The time limit of `USAGE_QUESTION_LIMIT_MS` applies up to the last byte of the answer, not only up to its first one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-1: a question to a provider has one of three results` | `src/controller/usage/ask-provider.test.ts` | The modes `ok`, `error` and `silent` give a `success`, a `failure` with `provider_error`, and `unknown` with `timeout` after `TestClock.advance(10000)`. |
| `ENG-35: no answer and no readable answer are not known` | same | The modes `silent`, `damaged` and `endless` give 3 times `unknown`, with the causes `timeout`, `not_readable` and `too_large`. After `endless`, `openConnections()` is 0. |

**Acceptance**

```sh
bun test src/controller/usage/ask-provider.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No `failure` of `askProvider` tells that the provider gave no answer.

### M5-S12-T07 Approve only the shown contents of a public skill

- Size: medium
- Depends on: none
- Implements: none
- Secondary: DAT-16, CLI-58, CLI-60
- Read: docs/specs/interfaces/command-line.md requirements CLI-58 to CLI-60; docs/specs/agents/skills.md requirement SKL-22 and section 4.5; docs/specs/interfaces/data-model.md requirement DAT-16
- Files: change `src/cli/commands/inbox.ts`; change `src/controller/skills/approvals.ts`; change `src/cli/commands/inbox.test.ts`; create `tests/e2e/skills.test.ts`; change `src/controller/skills/approvals.test.ts`
- Gives: none
- Uses:
  - `assessmentLines` in `src/shared/assessment-text.ts`: `assessmentLines(assessment: AssessmentRecord | undefined, before?: number): string[]` (M5-S9-T08)
  - `itemLines` in `src/shared/skill-items.ts`: `itemLines(items: SkillItems): string[]` (M5-S8-T09)
  - `inbox.skill` in `src/shared/api/tasks.ts`: `inbox.skill({ id: string; rev: string; approve: boolean; reason?: string }): SkillDecision` (M4-S1-T09)
  - `decideSkill` in `src/controller/skills/approvals.ts`: `decideSkill(ctx: AgentCommandContext, input: { projectId: string; revision: string; approve: boolean | null; reason?: string; actor: ActionCaller }): Promise<Outcome<SkillDecision | null, "not_a_person" | "no_request" | "needs_assessment">>` (M5-S8-T10)
  - `skillPermission` in `src/controller/skills/approvals.ts`: `skillPermission(store: Store, projectId: string, revision: string): Outcome<true, "setting_off" | "refused" | "needs_approval" | "needs_assessment">` (M5-S8-T10)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)
  - `skill.public.get` in `src/shared/api/library.ts`: `skill.public.get({ rev: string }): { files: Record<string, string>; exec: string[]; runs: object }` (M4-S1-T09b)

**Goal.** An approval applies to one project and to the exact contents that the CLI showed.

**Steps**
1. In `inbox.ts`, let `approve` for a `public-skill` print the repository, the commit, the lines of `assessmentLines` and `itemLines`, the name and the size of each file, and the full text of `SKILL.md`. Send `inbox.skill` with the `rev` of the answer that it printed.
2. If the state has a different revision for this entry after the answer of the person, send the request with the old one. Do not read the entry again.
3. In `approvals.ts`, let `decideSkill` compare `rev` with the open request in its transaction. A different one gives `no_request`, and the CLI prints `The skill changed. Run mindhead approve <entry> again.` with the exit code 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-58: approve shows the data of SKL-22` | `src/cli/commands/inbox.test.ts` | `makeCliBench` with a `RecordingTarget` that answers `skill.public.get` with `run.sh`, an address and `allowed-tools`: before the question, the output has `acme/skills`, the commit, `run.sh`, the address, the allowed tools and the text of `SKILL.md`. |
| `CLI-60: a changed skill is not approved` | same | The revision changes from `r1` to `r2` while `approve` waits for the answer. After `y`, the `inbox.skill` in `calls` has `rev: "r1"`, the target answers a failure, the exit code is 1, and `r2` has no approval. |
| `DAT-16: a second project asks for a new approval` | `tests/e2e/skills.test.ts` | After the approval of `demo` in the project `shop`, `mindhead new --project blog --skill acme/skills/demo` gives a new entry `public-skill` for `blog`, and the skill is not in a workspace of `blog`. |
| `DAT-16: a changed file has no assessment` | `src/controller/skills/approvals.test.ts` | `r1` has an assessment and an approval. One changed file gives a new revision, for which `skillPermission` gives `needs_assessment`. |

**Acceptance**

```sh
bun test src/cli/commands/inbox.test.ts src/controller/skills/approvals.test.ts
bun test tests/e2e/skills.test.ts
bun run check
```

Expected: `16 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `approve` has no option that omits the text.

### M5-S12-T08 Put the guide skills into the supervisor

- Size: medium
- Depends on: none
- Implements: none
- Secondary: GDE-39
- Read: docs/specs/orchestration/orchestrator-guide.md requirement GDE-39; docs/specs/agents/skills.md section 4.3
- Files: create `src/supervisor/guide-skills.ts`; change `src/shared/link/catalog.ts`; change `src/supervisor/supervisor.ts`; create `src/supervisor/guide-skills.test.ts`
- Gives:
  - `guideSkills` in `src/supervisor/guide-skills.ts`: `guideSkills(directory: string): Promise<SkillPut[]>`
  - `skill.guide` in `src/shared/link/catalog.ts`: `skill.guide({ directory: string }): { delivered: string[]; exceptions: { name: string; cause: string }[] }`
- Uses:
  - `contentRevision` in `src/shared/skill-files.ts`: `contentRevision(files: SkillFileBytes[]): Promise<string>` (M5-S8-T01)
  - `SkillCopies` in `src/supervisor/skills.ts`: `class SkillCopies { constructor(options: { home: string }); repair(): Promise<void>; plan(input: SkillPlan): Promise<SkillPlanAnswer>; put(input: SkillPut): Promise<SkillPutAnswer> }` (M5-S8-T03)
  - `SkillPut` in `src/shared/link/catalog.ts`: `type SkillPut = { directory: string; name: string; revision: string; files: { path: string; content: string; executable: boolean }[] }` (M5-S8-T03)

**Goal.** The supervisor has the two skills of the guide and puts them into the skill directory on a request.

**Steps**
1. In `guide-skills.ts`, export `guideSkills`. It imports as text the two files `SKILL.md` that M5-S5-T11 made in the directories `find-skills` and `mindhead` below `src/supervisor/skills/`, so that they are in the program file, and gives each one with its `contentRevision` and with `directory`.
2. In `catalog.ts`, add the link request `skill.guide` (addition to the specification). `directory` is the skill directory of the harness, relative to the home directory.
3. In `supervisor.ts`, answer it with `SkillCopies.put` for each of the two. A result that is not a `success` gives an entry in `exceptions`, and the other skill continues.
4. A second request with the same revisions changes no file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GDE-39: the supervisor puts the two skills` | `src/supervisor/guide-skills.test.ts` | `skill.guide` with `.scripted/skills` gives `delivered: ["find-skills", "mindhead"]`, and each file `SKILL.md` has the bytes of `src/supervisor/skills/<name>/SKILL.md`. |
| `GDE-39: a changed copy stays` | same | After the agent changed `mindhead/SKILL.md`, a second request gives one exception with `mindhead`, and the file has the text of the agent. |

**Acceptance**

```sh
bun test src/supervisor/guide-skills.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The built program needs no file of the source tree for the two skills.

### M5-S12-T08b Give the guide skills to each orchestrator

- Size: medium
- Depends on: M5-S12-T08
- Implements: none
- Secondary: GDE-39
- Read: docs/specs/orchestration/orchestrator-guide.md requirement GDE-39; docs/specs/agents/skills.md section 4.3
- Files: change `src/controller/skills/delivery.ts`; change `src/controller/skills/delivery.test.ts`; change `tests/e2e/orchestration.test.ts`
- Gives: none
- Uses:
  - `deliverSkills` in `src/controller/skills/delivery.ts`: `deliverSkills(ctx: AgentCommandContext, workspaceId: string): Promise<Outcome<DeliveryReport, "no_skill_directory" | "link_failed">>` (M5-S8-T04)
  - `skill.guide` in `src/shared/link/catalog.ts`: `skill.guide({ directory: string }): { delivered: string[]; exceptions: { name: string; cause: string }[] }` (M5-S12-T08)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `skillDeliveryKind` in `src/shared/records/skills.ts`: `const skillDeliveryKind: RecordKind<{ delivered: { name: string; revision: string; way: string }[]; exceptions: { name: string; cause: string }[] }> // key: [workspaceId]` (M5-S8-T04)
  - `readGuideSkill` in `src/testing/guide-text.ts`: `readGuideSkill(name: string): Guide` (M5-S5-T11)
  - `linkSupervisor` in `src/testing/agent-bench.ts`: `linkSupervisor(workspace: string, answers?: SupervisorScript["answers"]): Promise<TestSupervisor> // a member of AgentBench; received() has the link requests of the controller` (M5-S8-T04)

**Goal.** Each orchestrator has the skills `find-skills` and `mindhead` before its first turn, and no other agent gets them.

**Steps**
1. In `deliverSkills`, send `skill.guide` with `requestChange` for a workspace with the role `orchestrator`, before the other skills. The directory comes from the element `skills` of the harness definition.
2. Write the two names to `skillDeliveryKind` with the way `guide`. An exception goes the same way as for each other skill, and it does not stop the start (SKL-65).
3. A harness without a skill directory gives one exception for each of the two with `This harness has no skill directory.`
4. The names stay reserved: a library skill cannot have them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GDE-39: only an orchestrator gets the two skills` | `src/controller/skills/delivery.test.ts` | With `linkSupervisor` and an answer for `skill.guide`, `received()` after `deliverSkills` has one `skill.guide` for `lead-shop`, and none for `api-1` and `solo`. |
| `GDE-39: a real orchestrator reads the skill` | `tests/e2e/orchestration.test.ts` | The prompt `$ cat <skill directory>/find-skills/SKILL.md` of a scripted orchestrator prints each line of `readGuideSkill("find-skills").text`. |

**Acceptance**

```sh
bun test src/controller/skills/delivery.test.ts
bun test tests/e2e/orchestration.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The start of an orchestrator continues after a failed delivery of the two skills.

### M5-S12-T09 Keep questions, answers, reports and tasks for the search

- Size: medium
- Depends on: none
- Implements: none
- Secondary: SRC-9, SRC-35
- Read: docs/specs/window/search.md section 4.1 with table 1, table 3 and requirements SRC-9 and SRC-35
- Files: change `src/controller/agent-command/questions.ts`; change `src/controller/agent-command/answers.ts`; change `src/controller/agent-command/reports.ts`; change `src/controller/supervision/plan.ts`; change `src/controller/agent-command/change-task.ts`; create `src/controller/agent-command/kept-texts.test.ts`; change `src/controller/supervision/plan.test.ts`; change `tests/e2e/orchestration.test.ts`
- Gives: none
- Uses:
  - `askQuestion` in `src/controller/agent-command/questions.ts`: `askQuestion(ctx: AgentCommandContext, caller: AgentCaller, params: { text: string }): Promise<Outcome<{ id: string; wait: boolean }>>` (M5-S1-T06)
  - `answerQuestion` in `src/controller/agent-command/answers.ts`: `answerQuestion(ctx: AgentCommandContext, by: AgentCaller | "person", params: { target: string; text: string }): Promise<Outcome<{ id: string; at: number }, "question_not_known" | "question_not_unique" | "question_ended">>` (M5-S1-T08)
  - `recordReport` in `src/controller/agent-command/reports.ts`: `recordReport(ctx: AgentCommandContext, caller: AgentCaller, params: { summary: string }): Promise<Outcome<{ number: number; receiver: string }>>` (M5-S1-T09)
  - `keepText` in `src/controller/search/kept-text.ts`: `keepText(store: Store, input: KeptInput): Promise<Outcome<true, string>>` (M4-S10-T01)
  - `planTask` in `src/controller/supervision/plan.ts`: `planTask(ctx: AgentCommandContext, caller: AgentCaller, params: PlanInput): Promise<Outcome<{ name: string; state: "starts" | "waits"; reason?: string; usage?: string[] }>>` (M5-S6-T08)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `listActivity` in `src/controller/chat/activity-list.ts`: `listActivity(controller: Controller, params: { id: string; cursor?: string; before?: string; limit?: number }): Promise<Outcome<EventPage, ErrorCode>>` (M4-S6-T01)
  - `toSteps` in `src/window/search/timeline-steps.ts`: `toSteps(events: readonly unknown[], testRuns: ReadonlySet<string>): TimelineStep[]` (M4-S10-T13c)
  - `serveBench` in `src/testing/agent-bench.ts`: `serveBench(): Promise<{ bench: AgentBench; home: string; call(method: string, params: unknown): Promise<{ status: number; body: unknown }>; setLosses(workspace: string, causes: string[]): void; stop(): Promise<void> }> // the seeded bench behind a real server` (M5-S1-T08c)
  - `search` in `src/shared/api/agent-view.ts`: `search({ query: string; projectId?: string; workspaceId?: string }): { hits: Hit[]; gaps: { workspaceId: string; cause: string }[]; more: number; tookMs: number }` (M3-S10-T14)

**Goal.** A person finds each text between agents with `search`, and sees it in the timeline.

**Steps**
1. In `askQuestion`, `answerQuestion` and `recordReport`, call `keepText` in the transaction that stores the record. The kinds are `question`, `answer` and `report`. `key` is the kind with the identifier of the record.
2. `workspaceId` is the workspace of the sender of a question and of a report. An answer belongs to the workspace of the question. `by` is the name of the sender, or `person`.
3. In `planTask`, call it with the kind `task`, the key `task:<project>:<task>`, the workspace of the orchestrator and its name. In `change-task.ts`, a changed prompt replaces the text with the same key.
4. A `failure` of `keepText` stops the transaction, thus the record and its text are there together or not at all.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-9: a question, an answer and a report are found` | `src/controller/agent-command/kept-texts.test.ts` | `api-1` asks `which zebra`, `lead-shop` answers `the giraffe`, and `api-1` reports `okapi done`. On `serveBench`, `call("search", ...)` for `zebra`, `giraffe` and `okapi` gives one hit each, with the source `Kept text`, the author `api-1`, `lead-shop` and `api-1`, and the time of the `TestClock`. |
| `SRC-9: a task is found, also after a change` | `src/controller/supervision/plan.test.ts` | `spawn "paint the walrus" --name db` gives one hit for `walrus` with the author `lead-shop`. After a change of the prompt to `paint the lynx`, `walrus` gives none and `lynx` one. |
| `SRC-35: the three texts are steps of the kind Mindhead` | `tests/e2e/orchestration.test.ts` | A scripted task agent asks a question, gets its answer and sends a report. `listActivity` for its workspace has 3 events of these kinds, and `toSteps` gives for each of them the kind `mindhead`. |

**Acceptance**

```sh
bun test src/controller/agent-command/kept-texts.test.ts src/controller/supervision/plan.test.ts
bun test tests/e2e/orchestration.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No text of a question, an answer, a report or a task goes to the store without `keepText`.

### M5-S12-T10 Show why real tasks wait

- Size: medium
- Depends on: M5-S12-T04
- Implements: none
- Secondary: NAV-9
- Read: docs/specs/window/navigation.md requirement NAV-9 with its verification
- Files: change `src/controller/supervision/board.ts`; change `src/window/navigation/board-view.tsx`; change `src/controller/server-interface/state.test.ts`; create `src/window/navigation/board-view.test.tsx`; create `tests/browser/orchestration.browser.ts`
- Gives: none
- Uses:
  - `BoardRow` in `src/controller/supervision/board.ts`: `type BoardRow = { name: string; status: string; hold?: string; dependsOn: string[]; agent?: { state: string; source: string; ageMs: number; cause?: string; last?: { state: string; ageMs: number } }; shown?: string; activity?: string; workspace?: string; host?: string; attempts: number }` (M5-S12-T04)
  - `readBoard` in `src/controller/supervision/board.ts`: `readBoard(ctx: AgentCommandContext, projectId: string): Outcome<BoardRow[]>` (M5-S2-T10)
  - `limitAgent` in `src/testing/agent-bench.ts`: `limitAgent(workspace: string, endsAt?: number): Promise<void> // a member of AgentBench; endsAt is a time in milliseconds` (M5-S3-T06)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: StateObjects }` (M4-S1-T01c)
  - `StateTask` in `src/controller/supervision/board.ts`: `type StateTask = TaskObject & { row?: BoardRow; problem?: string } // id is the objectId of the key, as in TaskObject` (M5-S2-T13b)
  - `taskObjects` in `src/controller/supervision/board.ts`: `taskObjects(ctx: AgentCommandContext): StateTask[] // the state objects of the kind "task"` (M5-S2-T13b)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `BoardView` in `src/window/navigation/board-view.tsx`: `BoardView(props: { projectId: string }): ReactElement` (M4-S3-T08)

**Goal.** The window shows for each waiting task the real cause: a dependency, a full host, an `offline` host or a usage limit.

**Steps**
1. The task object of the state is a `StateTask`, thus its field `waits` has the `hold` of the row of `readBoard`. In `board.ts`, make the text for a full host exactly `<name of the host> is full` and for a host that is `offline` exactly `<name of the host> is offline`.
2. In `board-view.tsx`, show `waits` below the name of each task with the status `planned`. For a task with `waitsFor`, the present line with the provider and the end time stays in the place of `waits`, so that the cause is there one time.
3. A task that is `planned` without `waits` shows `starts soon`.
4. In the end-to-end test, make the four conditions with real records: a dependency that is not `done`, `atOnce: 1` with a running task, a stopped SSH target, and `limitAgent` of a scripted harness.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-9: the state has the cause of each real wait` | `src/controller/server-interface/state.test.ts` | On a bench with 4 planned tasks, one for each condition, `state` gives 4 objects `task` with `waits`. The texts contain the name of the task that is not done, `full`, `offline` and `scripted`. |
| `NAV-9: the window shows each cause` | `src/window/navigation/board-view.test.tsx` | With `renderInPage`, the page of `BoardView` contains the 4 causes, each in the row of its task. A task without `waits` has `starts soon`. |
| `NAV-9: a real dependency is in the window` | `tests/browser/orchestration.browser.ts` | A scripted orchestrator runs `mindhead spawn` for `one` and for `two --after one`. The row of `two` contains `one` until `one` is accepted, and then the text is absent. |

**Acceptance**

```sh
bun test src/controller/server-interface/state.test.ts src/window/navigation/board-view.test.tsx
bun test tests/browser/orchestration.browser.ts
bun run check
```

Expected: `10 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window calculates no cause itself.

### M5-S12-T11 Show and change the skills of an agent in its environment

- Size: medium
- Depends on: M5-S12-T08b
- Implements: none
- Secondary: NAV-36
- Read: docs/specs/window/navigation.md section 4.6 table 4 row "Environment"; docs/specs/agents/skills.md sections 4.2 and 4.3
- Files: create `src/window/skills/agent-skills.tsx`; change `src/window/environment/environment-view.tsx`; change `src/controller/server-interface/state.ts`; change `src/testing/window-pages.ts`; create `src/window/skills/agent-skills.test.tsx`
- Gives:
  - `AgentSkills` in `src/window/skills/agent-skills.tsx`: `AgentSkills(props: { workspace: Workspace }): ReactNode`
- Uses:
  - `skillDeliveryKind` in `src/shared/records/skills.ts`: `const skillDeliveryKind: RecordKind<{ delivered: { name: string; revision: string; way: string }[]; exceptions: { name: string; cause: string }[] }> // key: [workspaceId]` (M5-S8-T04)
  - `skill.give` in `src/shared/api/library.ts`: `skill.give({ id: string; skill: SkillPick }): { when?: string; why?: string }` (M4-S1-T09b)
  - `skill.take` in `src/shared/api/library.ts`: `skill.take({ id: string; skill: string }): { removed: boolean; why?: string }` (M4-S1-T09b)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `fullState` in `src/testing/window-pages.ts`: `fullState(): StateObjects` (M4-S11-T01)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `EnvironmentView` in `src/window/environment/environment-view.tsx`: `EnvironmentView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S12-T14)

**Goal.** The Environment view of an agent shows its skills, and a person gives and takes a skill there.

**Steps**
1. In `state.ts`, add `skills: { name: string; revision: string; way: string }[]` and `skillExceptions: { name: string; cause: string }[]` from `skillDeliveryKind` to the workspace object (addition to the specification).
2. In `agent-skills.tsx`, export `AgentSkills` with a list of the skills. Each one has its name and its way: `given to this agent`, `from its task`, `from the project` or `from the guide`. Below it, show each exception with its cause as characters.
3. `Give a skill` has a `<select>` with the library skills and the approved public skills, and sends `skill.give`. After a success, show the answer `when`.
4. A skill `given to this agent` has the button `Take <name>`, which sends `skill.take`. `ActionResult` shows each refusal, for example that the agent changed its copy.
5. In `environment-view.tsx`, let `EnvironmentView` show `AgentSkills` below the network and the isolation. In `window-pages.ts`, give one workspace of the result of `fullState()` two skills and one exception.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-36: the Environment view shows the skills` | `src/window/skills/agent-skills.test.tsx` | A workspace with `lint` from the project and `scan` given to it, and one exception `demo`: with `renderInPage`, the view `environment` contains `lint`, `from the project`, `scan`, `given to this agent`, `demo` and its cause. |
| `NAV-36: a person gives and takes a skill` | same | The selection of `scan` and a click on `Give a skill` give one request `skill.give` with the name `scan`. A click on `Take scan` gives one `skill.take`. For `lint`, there is no button `Take lint`. |

**Acceptance**

```sh
bun test src/window/skills/agent-skills.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The view shows what the agent has now, and not what the project shares.

### M5-S12-T12 Give the usage charts a text and each setting one place

- Size: medium
- Depends on: M5-S12-T11
- Implements: none
- Secondary: ACC-25, NAV-44
- Read: docs/specs/quality/accessibility.md requirement ACC-25; docs/specs/window/navigation.md requirement NAV-44
- Files: change `src/window/usage/usage-page.tsx`; change `src/window/navigation/setting-places.ts`; change `src/window/navigation/settings-page.tsx`; change `src/window/usage/usage-page.test.tsx`; create `src/window/navigation/setting-places.test.ts`; change `src/window/navigation/settings-page.test.tsx`
- Gives: none
- Uses:
  - `DataText` in `src/window/accessibility/data-text.tsx`: `DataText(props: { title: string; columns: string[]; rows: string[][] }): ReactNode` (M4-S11-T09)
  - `UsageFigure` in `src/shared/usage.ts`: `type UsageFigure = { provider: string; account: string; period: string; periodMs: number | null; usedPercent: number | null; used: number | null; limit: number | null; left: number | null; unit: string | null; endsAt: number | null; source: UsageSource; at: number }` (M5-S6-T01)
  - `SettingsPage` in `src/window/navigation/settings-page.tsx`: `SettingsPage(props: { part: string }): ReactElement` (M4-S3-T11)
  - `SETTINGS_PARTS` in `src/window/navigation/setting-places.ts`: `const SETTINGS_PARTS: readonly { part: string; name: string }[]` (M4-S3-T11)
  - `SETTING_PLACES` in `src/window/navigation/setting-places.ts`: `const SETTING_PLACES: SettingPlace[]` (M4-S3-T11)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** Each chart of the Usage page has the same values as text, and no part of the settings is empty.

**Steps**
1. In `usage-page.tsx`, add below the bars of each provider a `DataText` with the title `Usage of <provider>` and the columns `Limit`, `Used`, `Left`, `Ends`, `Source` and `Age`. Its rows come from the same `UsageFigure` values as the bars.
2. A value that is not known is `not known`, and never `0`. The bar of such a figure is absent.
3. In `setting-places.ts`, let the usage preferences have the one place `#/usage`. Delete the text `This part comes in a later version.` and the case for a part without a component from `SettingsPage`.
4. Let the type of the table of the parts need a component for each value of `SETTINGS_PARTS`, so that an absent one is an error of the type check.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-25: the text has the values of the chart` | `src/window/usage/usage-page.test.tsx` | With `renderInPage`, a figure with 40 percent used and one without a value: the table `Usage of scripted` has a row with `40%`, and one with `not known`. The number of bars is 1 and its `aria-valuenow` is `40`. |
| `NAV-44: the usage preferences have one place` | `src/window/navigation/setting-places.test.ts` | The entries of `SETTING_PLACES` for the preference and the permission of each provider are one each, with the address `#/usage`. |
| `NAV-44: the part for skills and each other part exists` | `src/window/navigation/settings-page.test.tsx` | `SettingsPage` for each value of `SETTINGS_PARTS`, also `skills`, shows a heading and never the text `later version`. |

**Acceptance**

```sh
bun test src/window/usage/usage-page.test.tsx src/window/navigation/setting-places.test.ts src/window/navigation/settings-page.test.tsx
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A text search for `This part comes in a later version` in `src/` finds nothing.

### M5-S12-T13 Demonstrate the carried parts of orchestration

- Size: small
- Depends on: M5-S12-T02, M5-S12-T03, M5-S12-T05, M5-S12-T06, M5-S12-T07, M5-S12-T08b, M5-S12-T09, M5-S12-T10, M5-S12-T12
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m5-s12.ts`; create `scripts/dev/demo-m5-s12.test.ts`
- Gives: none
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `skill.give` in `src/shared/api/library.ts`: `skill.give({ id: string; skill: SkillPick }): { when?: string; why?: string }` (M4-S1-T09b)
  - `skill.take` in `src/shared/api/library.ts`: `skill.take({ id: string; skill: string }): { removed: boolean; why?: string }` (M4-S1-T09b)

**Goal.** One script shows the parts of this sprint with the `mindhead` command and the server interface.

**Steps**
1. The script starts a controller with `startController` and `serveController` in its own process, on a temporary `MINDHEAD_HOME`, with a project from `makeGitRepository` and the scripted harness.
2. Step 1 reads the built window with `GET /` and prints that the program files have no text `This part comes in a later version`. Step 2 gives a library skill to an agent with `skill.give`, prints the `skills` of its workspace object, takes it with `skill.take` and prints them again.
3. Step 3 prints the usage objects of the state, which are the values of the charts and of their text.
4. Step 4 lets the orchestrator send `mindhead ask`, a `spawn` with a dependency and a request for an approval. It prints the refusal, the cause of the wait and one hit of `mindhead search`.
5. Step 5 runs `sh scripts/demo/m5.sh` and prints its last line `M5 DEMO PASSED`.
6. The script removes its workspaces and its directory, prints `STEP <n> OK: <text>` for each step and ends with `M5-S12 DEMO PASSED`. It exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the script names its five steps` | `scripts/dev/demo-m5-s12.test.ts` | The source text contains `STEP 1` to `STEP 5` and `M5-S12 DEMO PASSED`. |

**Acceptance**

```sh
bun test scripts/dev/demo-m5-s12.test.ts
bun scripts/dev/demo-m5-s12.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M5-S12 DEMO PASSED`; exit code 0.

**Done when**
- [ ] After the script, `podman ps -a --filter label=mindhead.managed=1` lists nothing of the demonstration.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M5-S12
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m5-s12.ts
```

Expected: one line `STEP <n> OK` for each delivery. The last line is `M5-S12 DEMO PASSED`.
