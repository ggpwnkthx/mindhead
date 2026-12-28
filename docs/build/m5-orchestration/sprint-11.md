# M5-S11 Schedules

Milestone: M5 orchestration
Sprint: M5-S11
Depends on: M5-S10
Requirements: TPL 27-59
Specifications: docs/specs/agents/prompts.md
Tasks: 17
New dependencies: none

## Goal

A person plans work for a later time, and Mindhead starts it one time for each scheduled time, also after a stop of the controller.
Each schedule run has a record with its result and its cause, and a person learns of each failure.
The last sprint of the milestone also completes the exit demonstration of M5.

## Prerequisites

Each earlier sprint is checked off.

```sh
python3 docs/build/tools/plan.py status | grep M5-S10
bun run check
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: `M5-S10` with `done`; exit code 0; `true`.

## Deliveries

- D1: A person makes a schedule with the checks of TPL-27 to TPL-30 and TPL-45 to TPL-52 (M5-S11-T01, M5-S11-T02, M5-S11-T03, M5-S11-T03b, M5-S11-T03b, M5-S11-T10, M5-S11-T10b, M5-S11-T10b, M5-S11-T11b).
- D2: A schedule run is store-first, runs one time for one due time and survives a restart (M5-S11-T04, M5-S11-T05, M5-S11-T06, M5-S11-T07, M5-S11-T08, M5-S11-T09, M5-S11-T11, M5-S11-T11b, M5-S11-T12).
- D3: `sh scripts/demo/m5.sh` passes (M5-S11-T13, M5-S11-T14).

## Tasks

### M5-S11-T01 Calculate the times of a cron expression

- Size: medium
- Depends on: none
- Implements: TPL-27, TPL-36, TPL-37, TPL-45, TPL-48
- Read: docs/specs/agents/prompts.md section 4.3
- Files: create `src/shared/cron.ts`; create `src/shared/cron.test.ts`
- Gives:
  - `Cron` in `src/shared/cron.ts`: `type Cron = { minutes: number[]; hours: number[]; days: number[]; months: number[]; weekdays: number[]; dayRule: "both" | "one" }`
  - `parseCron` in `src/shared/cron.ts`: `parseCron(text: string): Outcome<Cron, "bad_expression" | "never" | "too_frequent">`
  - `nextTimes` in `src/shared/cron.ts`: `nextTimes(cron: Cron, zone: string, after: number, count: number): number[]`
  - `systemZone` in `src/shared/cron.ts`: `systemZone(): string`
- Uses: none

**Goal.** Pure functions read a cron expression and give its next instants in a time zone, also in the two nights in which the clock changes.

**Steps**
1. In `cron.ts`, export `Cron` and `parseCron`. The five fields accept `*`, numbers, ranges, steps and lists with commas. The day of the week is 0 to 7, and 0 and 7 are Sunday. Names of months and days give `bad_expression`.
2. If the day of the month and the day of the week are both limited, `dayRule` is `one`: a day agrees if one of the two agrees. Else it is `both`.
3. Look through the days of 8 years from 1 January 2024 with calendar arithmetic. If no day agrees, give `never` (TPL-27).
4. Calculate the smallest time between two scheduled times: in one day, and from the last time of a day to the first time of the next day, if two such days follow each other. Below `SCHEDULE_MIN_GAP_MINUTES = 10 // TPL-48` give `too_frequent`.
5. Export `nextTimes`. It gives instants in milliseconds that are later than `after`. Go from calendar day to calendar day in the zone. Do not add 24 hours.
6. Change a local time to an instant with `Date.UTC` and the offset that `Intl.DateTimeFormat` with the zone gives. Do not call `new Date()` without an argument (rule R7 of the lint).
7. If a local time occurs two times, take the first instant only (TPL-36). If a local time is absent, take the first instant after the change (TPL-37). Two scheduled times with the same instant are one time.
8. Export `systemZone` with `Intl.DateTimeFormat().resolvedOptions().timeZone`. The other functions take the zone as a parameter (TPL-45).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-27: a bad expression and one without a time are refused` | `src/shared/cron.test.ts` | `61 * * * *`, `* * * *` and `a * * * *` give `bad_expression`. `0 0 30 2 *` gives `never`. `0 0 29 2 *` gives a `success`. |
| `TPL-48: less than 10 minutes is refused` | same | `*/5 * * * *` and `55,3 * * * *` give `too_frequent`. `*/10 * * * *` gives a `success`. |
| `TPL-45: the time is 09:00 in each zone` | same | `0 9 * * 1` after 2026-12-01T00:00Z gives 2026-12-07, -14 and -21 at 08:00Z for `Europe/Berlin` and at 14:00Z for `America/New_York`. |
| `TPL-36: a local time that occurs two times gives one instant` | same | `30 2 * * *` in `Europe/Berlin` after 2026-10-24T12:00Z gives first 2026-10-25T00:30Z and then 2026-10-26T01:30Z. |
| `TPL-37: an absent local time moves to the end of the change` | same | `30 2 * * *` in `Europe/Berlin` after 2026-03-28T12:00Z gives first 2026-03-29T01:00Z. |

**Acceptance**

```sh
bun test src/shared/cron.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/shared/cron.ts` has no dependency and reads no clock.

**Common mistakes.** Do not add 24 hours to get the next day. A day has 23 or 25 hours at a change of the clock.

### M5-S11-T02 Check and store a schedule

- Size: medium
- Depends on: M5-S11-T01
- Implements: TPL-28, TPL-29, TPL-46, TPL-47, TPL-49, TPL-50, TPL-52
- Secondary: TPL-7, TPL-9
- Read: docs/specs/agents/prompts.md section 4.3 with table 2; docs/specs/interfaces/data-model.md table 6 row "Schedule"; docs/specs/interfaces/server-interface.md table 26 rows `schedule.put` and `schedule.next`
- Files: create `src/controller/prompts/schedules.ts`; change `src/controller/prompts/calls.ts`; change `src/shared/records/texts.ts`; create `src/controller/prompts/schedules.test.ts`; change `src/controller/prompts/calls.test.ts`
- Gives:
  - `ScheduleRecord` in `src/shared/records/texts.ts`: `type ScheduleRecord = { id: string; name: string; projectId: string; cron?: string; at?: number; action: "start" | "send"; text: string; workspaceId?: string; harness?: string; model?: string; on: boolean; offCause?: string; countFrom: number; lastWorkspaceId?: string }`
  - `ScheduleInput` in `src/controller/prompts/schedules.ts`: `type ScheduleInput = { id?: string; name: string; projectId: string; cron?: string; date?: number; action: "start" | "send"; text: string; workspaceId?: string; harness?: string; model?: string; enabled: boolean }`
  - `putSchedule` in `src/controller/prompts/schedules.ts`: `putSchedule(controller: Controller, input: ScheduleInput, zone: string): Promise<Outcome<{ id: string; schedule: ScheduleRecord; next: number[] }, ScheduleReason>>`
  - `ScheduleReason` in `src/controller/prompts/schedules.ts`: `type ScheduleReason = "bad_name" | "name_in_use" | "bad_time" | "never" | "too_frequent" | "in_the_past" | "unknown_field" | "empty" | "too_long" | "too_many" | "not_released" | "no_workspace" | "no_structured_source" | "not_found"`
  - `nextOf` in `src/controller/prompts/schedules.ts`: `nextOf(schedule: { cron?: string; at?: number }, zone: string, now: number): number[]`
  - `RELEASED_ACTIONS` in `src/controller/prompts/schedules.ts`: `const RELEASED_ACTIONS: readonly ("start" | "send")[]`
- Uses:
  - `scheduleKind` in `src/shared/records/texts.ts`: `const scheduleKind: RecordKind<ScheduleRecord>` (M0-S3-T07c)
  - `checkName` in `src/shared/prompt-rules.ts`: `checkName(name: string): Outcome<string, "empty" | "too_long" | "two_lines">` (M5-S10-T01)
  - `checkTemplate` in `src/shared/prompt-rules.ts`: `checkTemplate(text: string): Outcome<string, "empty" | "too_long" | "bad_field">` (M5-S10-T01)
  - `parseCron` in `src/shared/cron.ts`: `parseCron(text: string): Outcome<Cron, "bad_expression" | "never" | "too_frequent">` (M5-S11-T01)
  - `fieldsOf` in `src/shared/prompt-rules.ts`: `fieldsOf(text: string): Outcome<string[], "bad_field">` (M5-S10-T01)
  - `nextTimes` in `src/shared/cron.ts`: `nextTimes(cron: Cron, zone: string, after: number, count: number): number[]` (M5-S11-T01)
  - `schedule.put` in `src/shared/api/library.ts`: `schedule.put({ id?: string; name: string; projectId: string; cron?: string; date?: number; action: "start" | "send"; text: string; workspaceId?: string; harness?: string; model?: string; enabled: boolean }): Schedule & { next: number[] }` (M4-S1-T09b)
  - `schedule.next` in `src/shared/api/library.ts`: `schedule.next({ cron?: string; date?: number }): { next: number[] }` (M4-S1-T09b)
  - `systemZone` in `src/shared/cron.ts`: `systemZone(): string` (M5-S11-T01)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `dispatchAgentRequest` in `src/controller/agent-command/dispatch.ts`: `dispatchAgentRequest(ctx: AgentCommandContext, workspaceId: string, request: AgentRequest): Promise<Outcome<unknown>>` (M5-S1-T01)

**Goal.** The store gets only a schedule that can run, with a copy of its text.

**Steps**
1. In `texts.ts` of the records, let `scheduleKind` have the fields of `ScheduleRecord`. `name`, `harness`, `model`, `countFrom` and `lastWorkspaceId` are not in the row of Data model (addition to the specification). A name is in use only in the same project.
2. In `schedules.ts`, export `putSchedule` with `checkName`, `checkTemplate` for the text, and `parseCron`. Accept exactly one of `cron` and `date`, else give `bad_time`. A `date` at `now` or earlier gives `in_the_past` (TPL-47). `countFrom` is the time of the write.
3. Each field of `fieldsOf` that is not `project`, `base`, `branch` or `workspace` gives `unknown_field` with its name (TPL-29).
4. The record has only a text. A client that makes a schedule from a template sends the text of the template, thus a later change of the template has no effect (TPL-50).
5. Refuse schedule 51 of a project with `too_many` and the limit `SCHEDULES_PER_PROJECT = 50 // TPL-49`. The count and the write are in one transaction.
6. Export `nextOf`: three times of `nextTimes` for a cron expression, and one for a date (TPL-28, TPL-46).
7. Export `RELEASED_ACTIONS = ["start"]`. `putSchedule` refuses an action that is not in the list with `not_released` (TPL-52).
8. In `calls.ts`, connect `schedule.put` and `schedule.next` with `systemZone`. Only a client with the token of the server reaches them, thus the caller is the person, and no method of an agent request leads to them (TPL-7). Each reason becomes `parameter-not-valid` with its message.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-28 TPL-46: the answer has three times or one` | `src/controller/prompts/schedules.test.ts` | `nextOf` for `0 9 * * 1` in `Europe/Berlin` gives 3 Mondays at 09:00 of the zone. A date gives this one time. |
| `TPL-47: a time in the past is refused` | same | `date` equal to `now` and one minute before it give `in_the_past`. One minute later gives a `success`. |
| `TPL-29: a field without a value is refused` | same | `Fix {{what}}` gives `unknown_field`, and its message contains `what`. `On {{branch}}` gives a `success`. |
| `TPL-49: schedule 51 is refused with the limit` | same | 50 schedules give a `success`, and the next one gives `too_many` with `50` in its message. A second project still accepts one. |
| `TPL-50: a schedule keeps its text` | same | A schedule with the text of a template: after a change and then the deletion of the template, `text` is the first text. |
| `TPL-52: an action that is not released is refused` | same | `send` gives `not_released`, and `scheduleKind` has no record. |
| `TPL-7: an agent changes no schedule` | `src/controller/prompts/calls.test.ts` | On `startAgentBench`, `dispatchAgentRequest` with `schedule.put`, `schedule.delete` and `schedule.run` from `lead-shop` gives 3 times `method_not_known`, and there is no record. |
| `TPL-9: a damaged schedule hides no other one` | `src/controller/prompts/schedules.test.ts` | One of two records has bytes that are not JSON. `Store.badRecords()` has one entry, and the other schedule loads. |

**Acceptance**

```sh
bun test src/controller/prompts/schedules.test.ts src/controller/prompts/calls.test.ts
bun run check
```

Expected: `11 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The record has no reference to a template.

**Out of scope.** `RELEASED_ACTIONS` gets `send` in M5-S11-T11, after the tests of schedules that start work pass.

### M5-S11-T03 Switch and delete a schedule in the controller

- Size: small
- Depends on: M5-S11-T02
- Implements: TPL-43
- Read: docs/specs/interfaces/server-interface.md table 26 rows of `schedule`, row `Schedule` of its types
- Files: change `src/controller/prompts/schedules.ts`; change `src/controller/prompts/calls.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/prompts/schedules.test.ts`
- Gives:
  - `deleteSchedule` in `src/controller/prompts/schedules.ts`: `deleteSchedule(store: Store, id: string): Promise<Outcome<true, "not_found">>`
- Uses:
  - `putSchedule` in `src/controller/prompts/schedules.ts`: `putSchedule(controller: Controller, input: ScheduleInput, zone: string): Promise<Outcome<{ id: string; schedule: ScheduleRecord; next: number[] }, ScheduleReason>>` (M5-S11-T02)
  - `scheduleRunKind` in `src/shared/records/texts.ts`: `const scheduleRunKind: RecordKind<ScheduleRunRecord>` (M0-S3-T07c)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `Schedule` in `src/shared/api/types.ts`: `type Schedule = z.infer<typeof scheduleSchema>` (M4-S1-T06b)
  - `nextOf` in `src/controller/prompts/schedules.ts`: `nextOf(schedule: { cron?: string; at?: number }, zone: string, now: number): number[]` (M5-S11-T02)
  - `scheduleKind` in `src/shared/records/texts.ts`: `const scheduleKind: RecordKind<ScheduleRecord>` (M0-S3-T07c)

**Goal.** A person switches a schedule on and off, and the times while it was off never count.

**Steps**
1. In `putSchedule`, a change of `enabled` from `false` to `true` sets `countFrom` to `now` and deletes `offCause`. Scheduled times before `countFrom` are neither due nor missed (TPL-43). A change of `cron`, `date`, `text` or `harness` does the same.
2. Export `deleteSchedule`: it deletes the record and all its records of `scheduleRunKind` in one transaction. In `calls.ts`, connect `schedule.delete`.
3. In `state.ts`, add the readers of the kinds `schedule` and `scheduleRun` to `STATE_READERS`. A schedule has the fields of `Schedule` with `zone`, and also `next`, `cause`, which is the `offCause` of the record, and `lastResult` (addition to the specification). A run has the `id` `<schedule>:<time>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-43: times during off never count` | `src/controller/prompts/schedules.test.ts` | An hourly schedule is off for 3 scheduled times and then on: `countFrom` is the time of the switch, and the first value of `nextOf` is after it. |
| `TPL-43: a deletion takes the runs with it` | same | A schedule with 2 runs: after `deleteSchedule`, `scheduleKind` and `scheduleRunKind` have no record. |

**Acceptance**

```sh
bun test src/controller/prompts/schedules.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `state` calculates `next` and no client does.

### M5-S11-T03b Manage schedules in the CLI

- Size: medium
- Depends on: M5-S11-T03
- Implements: none
- Secondary: TPL-28, TPL-43
- Read: docs/specs/interfaces/command-line.md table 10 rows of `schedule` and requirement CLI-53
- Files: create `src/cli/commands/schedule.ts`; change `src/cli/command.ts`; create `src/cli/date-text.ts`; create `src/cli/commands/schedule.test.ts`
- Gives:
  - `SCHEDULE_COMMANDS` in `src/cli/commands/schedule.ts`: `const SCHEDULE_COMMANDS: CommandSpec[]`
  - `dateInZone` in `src/cli/date-text.ts`: `dateInZone(at: number, zone: string): string`
  - `readDate` in `src/cli/date-text.ts`: `readDate(text: string, zone: string): Outcome<number, "bad_date">`
- Uses:
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `schedule.next` in `src/shared/api/library.ts`: `schedule.next({ cron?: string; date?: number }): { next: number[] }` (M4-S1-T09b)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `schedule.put` in `src/shared/api/library.ts`: `schedule.put({ id?: string; name: string; projectId: string; cron?: string; date?: number; action: "start" | "send"; text: string; workspaceId?: string; harness?: string; model?: string; enabled: boolean }): Schedule & { next: number[] }` (M4-S1-T09b)
  - `confirmation.add` in `src/shared/api/effects.ts`: `confirmation.add({ method: string; params: object; effect: string }): { id: string; expiresAt: number }` (M3-S2-T09)
  - `schedule.run` in `src/shared/api/library.ts`: `schedule.run({ id: string }): { scheduleId: string; at: number; result: string; cause?: string }` (M4-S1-T09b)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** A person makes, lists, switches and deletes schedules, and sees the times before the save.

**Steps**
1. In `date-text.ts`, export `dateInZone` with the form `2026-12-07 09:00 Europe/Berlin`, and `readDate` for `YYYY-MM-DD HH:MM` in the zone. For an absent local time, `readDate` gives `bad_date`.
2. In `schedule.ts`, export `SCHEDULE_COMMANDS` and add it to `COMMANDS`. `mindhead schedule` prints `NAME`, `PROJECT`, `NEXT`, `ON` and `LAST` for each schedule. A schedule object with a `cause` has `off: <cause>`.
3. `schedule put <name> --cron <expression>` or `--at <date and time>`, with `--project <project> "<text>"`, first calls `schedule.next` and prints each time with `dateInZone`. The zone comes from the object of the server.
4. Then it asks `Store the schedule <name>? [y/N]` and calls `schedule.put` after `y`. Without a terminal, it stores the schedule without a question, because this deletes nothing.
5. `schedule on <name>` and `schedule off <name>` send `schedule.put` with the changed `enabled`. `schedule rm <name>` asks as other deletions do. Without a terminal, it sends `confirmation.add` and ends with the exit code 3.
6. `schedule run <name>` calls `schedule.run` and prints its result. Until M5-S11-T05, the server answers `function-not-available`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-28: the times are there before the save` | `src/cli/commands/schedule.test.ts` | On `startTestServer({ clock: "system" })`, `runWithAnswer` with the answer `n` and `--cron "0 9 * * 1"` prints 3 lines that end in the zone, and no schedule exists. `--at "2030-01-01 09:00"` prints 1 line. |
| `TPL-43: off and on change the schedule` | same | After `runCli` of `schedule off nightly`, the object has `enabled: false`. After `schedule on nightly`, it has `true`, and `schedule` prints its next time. |

**Acceptance**

```sh
bun test src/cli/commands/schedule.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The CLI calculates no scheduled time itself.
- [ ] A refusal prints the message of the controller and ends with the exit code 1.

### M5-S11-T04 Start work at a scheduled time

- Size: medium
- Depends on: M5-S11-T03b
- Implements: TPL-31, TPL-32, TPL-33
- Read: docs/specs/agents/prompts.md section 4.4; docs/specs/interfaces/data-model.md table 6 row "Schedule run"
- Files: create `src/controller/prompts/schedule-runs.ts`; change `src/controller/lifecycle/create-workspace.ts`; change `src/shared/records/projects.ts`; change `src/shared/records/texts.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/prompts/schedule-runs.test.ts`; create `tests/e2e/schedule.test.ts`
- Gives:
  - `CreateInput` in `src/controller/lifecycle/create-workspace.ts`: `type CreateInput = { id?: string; projectId: string; hostId: string; name?: string; taskPrompt: string | PromptText; role?: WorkspaceRecord["role"]; parentId?: string; branch?: string; base?: string; values?: Partial<WorkspaceValues>; known?: KnownValues; operation?: string; scheduleRun?: string }`
  - `ScheduleRunRecord` in `src/shared/records/texts.ts`: `type ScheduleRunRecord = { projectId: string; scheduleId: string; at: number; state: "open" | "ended"; result?: "started" | "failed" | "skipped" | "not known"; cause?: string; rule?: string; missed: number; workspaceId?: string; endedAt?: number }`
  - `ScheduleTimer` in `src/controller/prompts/schedule-runs.ts`: `class ScheduleTimer { constructor(deps: ScheduleTimerDeps); start(): void; stop(): void; tick(): Promise<void>; runNow(scheduleId: string): Promise<Outcome<ScheduleRunRecord & { at: number }, "not_found">> }`
  - `ScheduleTimerDeps` in `src/controller/prompts/schedule-runs.ts`: `type ScheduleTimerDeps = { store: Store; clock: Clock; zone(): string; startWork(input: ScheduledWork): Promise<Outcome<{ workspaceId: string }, string>> }`
  - `ScheduledWork` in `src/controller/prompts/schedule-runs.ts`: `type ScheduledWork = { projectId: string; harness?: string; model?: string; text: string; scheduleRun: string }`
- Uses:
  - `scheduleRunKind` in `src/shared/records/texts.ts`: `const scheduleRunKind: RecordKind<ScheduleRunRecord>` (M0-S3-T07c)
  - `fillTemplate` in `src/shared/fill-template.ts`: `fillTemplate(text: string, known: KnownFields, given: Record<string, string>): Outcome<string, "field_without_value" | "blank_value" | "unknown_field" | "bad_field">` (M5-S10-T03)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `JumpClock` in `src/testing/jump-clock.ts`: `class JumpClock implements Clock { constructor(base: Clock); jump(ms: number): void }` (M5-S6-T09b)
  - `CreateInput` in `src/controller/lifecycle/create-workspace.ts`: `type CreateInput = { id?: string; projectId: string; hostId: string; name?: string; taskPrompt: string | PromptText; role?: WorkspaceRecord["role"]; parentId?: string; branch?: string; base?: string; values?: Partial<WorkspaceValues>; known?: KnownValues; operation?: string }` (M5-S10-T04)
  - `PromptText` in `src/controller/lifecycle/create-workspace.ts`: `type PromptText = (record: WorkspaceRecord) => string` (M5-S10-T04)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<Controller>` (M5-S6-T09b)
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId` (M0-S3-T02b)

**Goal.** A due schedule makes one workspace with its text, and its record is in the store before the first action.

**Steps**
1. In `texts.ts` of the records, let `scheduleRunKind` have the fields of `ScheduleRunRecord`. Its key stays `[projectId, scheduleId, at]`, and `at` is the scheduled time. `state`, `rule`, `workspaceId` and `endedAt` are an addition to the specification.
2. In `schedule-runs.ts`, export `ScheduleTimer`. `tick` runs at each full minute of the `Clock`, and 10 seconds or less after a schedule changed (TPL-33). It takes the scheduled times of each schedule that is on, after its `countFrom` and its newest run.
3. In one transaction, make the run with the state `open` only if its key is absent. If it is present, do nothing (TPL-32). Call `startWork` only after this transaction (TPL-31).
4. In `start-controller.ts`, make one `ScheduleTimer`. `startWork` calls `createWorkspace` with the harness and the model in `values`. Its `taskPrompt` is a `PromptText` that calls `fillTemplate` with the known fields of the new record.
5. In `create-workspace.ts`, give `CreateInput` the optional field `scheduleRun: "<schedule>:<time>"`, and store it in the new optional field `scheduleRun` of `WorkspaceRecord` in the transaction that makes the record (addition to the specification).
6. A `success` gives the result `started` with the workspace, a `failure` gives `failed` with its message, and `unknown` gives `not known`. Write the result after the action.
7. At `start()`, look at each run with the state `open`. A workspace with its `scheduleRun` gives `started`. No workspace with it means that no start occurred, and `tick` does it now with the same key. If the workspaces are not readable, give `not known` and start nothing.
8. `runNow` uses the present time as the scheduled time. The value of `on` has no effect on it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-31: the record comes before the first action` | `src/controller/prompts/schedule-runs.test.ts` | A `startWork` that reads the store sees the run with `state: "open"`. |
| `TPL-32: a restart makes no second workspace` | same | Stop after the workspace record and before the result. A new `ScheduleTimer` on the same store gives no second call of `startWork`, and the result is `started`. |
| `TPL-33: the workspace record is there in less than 60 seconds` | same | A schedule for the next minute: after `TestClock.advance(60000)`, `startWork` has one call at less than 60000 ms after the scheduled time. |
| `TPL-31 TPL-32 TPL-33: a scheduled agent works on a real engine (start)` | `tests/e2e/schedule.test.ts` | With a `JumpClock` as `clock` of `targetController`, the text `$ echo hello-schedule` is one time in the conversation record of the scripted harness, and the run has `started`. |

**Acceptance**

```sh
bun test src/controller/prompts/schedule-runs.test.ts
bun test tests/e2e/schedule.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `schedule-runs.ts` calls no engine function.
- [ ] The states of a run are `open` and the four results of section 4.4.

### M5-S11-T05 End a single date and hold the clock changes

- Size: small
- Depends on: M5-S11-T01, M5-S11-T04
- Implements: TPL-56
- Secondary: TPL-36, TPL-37
- Read: docs/specs/agents/prompts.md section 4.3
- Files: change `src/controller/prompts/schedule-runs.ts`; change `src/controller/prompts/calls.ts`; change `src/controller/prompts/schedule-runs.test.ts`
- Gives: none
- Uses:
  - `nextTimes` in `src/shared/cron.ts`: `nextTimes(cron: Cron, zone: string, after: number, count: number): number[]` (M5-S11-T01)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `schedule.run` in `src/shared/api/library.ts`: `schedule.run({ id: string }): { scheduleId: string; at: number; result: string; cause?: string }` (M4-S1-T09b)
  - `promptHandlers` in `src/controller/prompts/calls.ts`: `promptHandlers(controller: Controller): Map<string, Handler>` (M5-S10-T02)

**Goal.** A schedule with one date runs one time and switches itself off, and a change of the clock gives one run.

**Steps**
1. After the result of a run of a schedule with `at`, set `on` to `false` in the transaction of the result. Do this for each result, also for `skipped` and `failed`.
2. Do not write `offCause` for it: this is the normal end and gives no entry on the needs list.
3. Let `tick` take the scheduled times only from `nextTimes`, thus the calculation and the run have the same instants. The key has the instant and no text of a local time.
4. Read `zone()` at each `tick`. If it changed, set `countFrom` of each schedule to `now`, so that no run occurs for an instant before the change.
5. In `calls.ts`, connect `schedule.run` to `runNow` of the `ScheduleTimer` of the controller. `not_found` becomes `not-found`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-56: a single date has one run and is then off` | `src/controller/prompts/schedule-runs.test.ts` | A date in 24 hours and 48 hours on the `TestClock` give one call of `startWork`, and the schedule has `on: false` and no `offCause`. |
| `TPL-36: the night with two times 02:30 has one run` | same | `30 2 * * *` in `Europe/Berlin` from 2026-10-24T22:00Z to 2026-10-25T12:00Z, with one `tick` for each minute, gives 1 run with the time 2026-10-25T00:30Z. |
| `TPL-37: the night without 02:30 has its run at 03:00` | same | From 2026-03-28T22:00Z to 2026-03-29T12:00Z, the one run has the time 2026-03-29T01:00Z. |

**Acceptance**

```sh
bun test src/controller/prompts/schedule-runs.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No text of a local time is in a key.

### M5-S11-T06 Join the missed times into one run

- Size: medium
- Depends on: M5-S11-T04
- Implements: TPL-34, TPL-35, TPL-53
- Read: docs/specs/agents/prompts.md section 4.4
- Files: create `src/shared/due-times.ts`; change `src/controller/prompts/schedule-runs.ts`; change `src/controller/prompts/schedule-runs.test.ts`; create `src/shared/due-times.test.ts`
- Gives:
  - `dueRun` in `src/shared/due-times.ts`: `dueRun(times: number[], now: number): { at: number; missed: number; rule: "run" | "too_old" } | null`
- Uses: none

**Goal.** After a stop of the controller, each schedule has one run at most, and the person sees how many times it missed.

**Steps**
1. In `due-times.ts`, export the pure function `dueRun`. `times` has the scheduled times after the newest run or `countFrom`, up to `now`. No time gives `null`.
2. A time counts as missed if it is 60 seconds old or older. `at` is the newest time, and `missed` is the number of missed times.
3. If the newest time is `MISSED_MAX_AGE_MS = 86400000 // TPL-53` old or older, `rule` is `too_old`.
4. In `tick`, make one run with the key of `at` and the value `missed` (TPL-34). For `too_old`, write the result `skipped` with the rule `The newest missed time is 24 hours old or older.` and start nothing (TPL-53).
5. A schedule with one date uses the same rule, and then switches off.
6. Limit the calculation to `MISSED_TIMES_MAX = 1000` times for one schedule (addition to the specification). A client shows this value as `1000 or more`. The state object of the run has `missed`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-34: ten missed times give one run` | `src/controller/prompts/schedule-runs.test.ts` | Stop the timer for 10 scheduled times of an hourly schedule. After `start()` there is 1 run and 1 call of `startWork`. |
| `TPL-35: the state has the number and the result` | same | The same procedure gives an object `scheduleRun` with `missed: 10` and `result: "started"`. |
| `TPL-53: 24 hours or more give skipped` | `src/shared/due-times.test.ts` | A newest time of 90000000 ms and of 86400000 ms ago gives `too_old`. One of 86399999 ms ago gives `run`. |
| `TPL-53: a skipped run makes no workspace` | `src/controller/prompts/schedule-runs.test.ts` | A start 25 hours after the last of 3 times gives 1 run with `skipped`, and `startWork` has no call. |

**Acceptance**

```sh
bun test src/controller/prompts/schedule-runs.test.ts src/shared/due-times.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `dueRun` reads no store and no clock.

**Common mistakes.** A machine that sleeps gives the same condition as a stop. Do not calculate missed times only at the start of the controller: `tick` does it each time.

### M5-S11-T07 Skip a run if the last agent works

- Size: medium
- Depends on: M5-S11-T04, M5-S11-T06
- Implements: TPL-54, TPL-55
- Read: docs/specs/agents/prompts.md section 4.4 last paragraph
- Files: create `src/shared/agent-at-rest.ts`; change `src/controller/prompts/schedule-runs.ts`; change `src/controller/components/start-controller.ts`; create `src/shared/agent-at-rest.test.ts`; change `src/controller/prompts/schedule-runs.test.ts`
- Gives:
  - `agentAtRest` in `src/shared/agent-at-rest.ts`: `agentAtRest(state: Outcome<string, string>): boolean`
- Uses:
  - `ScheduleTimerDeps` in `src/controller/prompts/schedule-runs.ts`: `type ScheduleTimerDeps = { store: Store; clock: Clock; zone(): string; startWork(input: ScheduledWork): Promise<Outcome<{ workspaceId: string }, string>> }` (M5-S11-T04)
  - `agentView` in `src/controller/agent-status/view.ts`: `agentView(controller: Controller, workspaceId: string): AgentView | undefined` (M3-S4-T08)
  - `AgentStatus` in `src/shared/agent-status.ts`: `type AgentStatus // the fields of agentStatusSchema: runId, state, source, ageMs, message?, cause?, background?, exitCode?, signal?, stopped?, limitLeftMs?` (M5-S6-T07)

**Goal.** A schedule that starts work does not start a second agent next to one that possibly works.

**Steps**
1. In `agent-at-rest.ts`, export the pure function `agentAtRest`. Only a `success` with `idle` or `exited` gives `true`. Each other state, a `failure` and `unknown` give `false`.
2. In `ScheduleTimerDeps`, add `agentState(workspaceId: string): Outcome<string, string>`. In `start-controller.ts`, it gives the `state` of `agentView`, `unknown` without a view, `exited` for a workspace that is `stopped` or `archived`, and `exited` for one with a removal record.
3. In `tick`, find the last agent: the workspace of the newest run of this schedule that has one, or `lastWorkspaceId`. If there is none, the run can start.
4. Examine this after the record of the run and before `startWork`. If the agent is not at rest, write the result `skipped` with the rule `The last agent is still active.` or, for `unknown`, `The state of the last agent is not known.` (TPL-54)
5. Do not use this rule for `runNow`: the person decides. The object `scheduleRun` has `rule`, which the clients show (TPL-55).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-54: only idle and exited let a run start` | `src/shared/agent-at-rest.test.ts` | A table with each state of `AgentStatus`, a `failure` and an `unknown`: only `idle` and `exited` give `true`. |
| `TPL-54 TPL-55: a working and an unknown agent skip the run` | `src/controller/prompts/schedule-runs.test.ts` | With `working` and then with `unknown` at two scheduled times, `startWork` has no second call. The two runs have `skipped` with `The last agent is still active.` and `The state of the last agent is not known.` |
| `TPL-54: a person can start a run at any time` | same | With `working`, `runNow` calls `startWork` one time. |

**Acceptance**

```sh
bun test src/shared/agent-at-rest.test.ts src/controller/prompts/schedule-runs.test.ts
bun run check
```

Expected: `12 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two rule texts are in `schedule-runs.ts` one time.

### M5-S11-T08 Tell failures and switch off after five

- Size: medium
- Depends on: M5-S11-T04, M5-S11-T07
- Implements: TPL-38, TPL-39, TPL-57, TPL-58
- Secondary: NAV-10
- Read: docs/specs/agents/prompts.md section 4.3 table 2; docs/specs/window/navigation.md section 4.3 table 2 group 3
- Files: create `src/controller/prompts/schedule-failures.ts`; change `src/controller/prompts/schedule-runs.ts`; change `src/controller/navigation/failure-entries.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/prompts/schedule-failures.test.ts`
- Gives:
  - `afterRun` in `src/controller/prompts/schedule-failures.ts`: `afterRun(newestFirst: ScheduleRunRecord[]): { switchOff: boolean; cause?: string }`
- Uses:
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T01)
  - `failureEntries` in `src/controller/navigation/failure-entries.ts`: `failureEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T03)
  - `readInboxFacts` in `src/controller/navigation/inbox-facts.ts`: `readInboxFacts(controller: Controller): InboxFacts` (M4-S4-T01)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** A failed run is on the needs list with its cause, five in sequence switch the schedule off, and the other schedules continue.

**Steps**
1. In `schedule-failures.ts`, export the pure function `afterRun`. Count the runs with `failed` from the newest one up to the first `started`. A run with `skipped` or `not known` does not count and does not end the sequence.
2. In `schedule-runs.ts`, give it only the runs after `countFrom`. At `FAILED_RUNS_MAX = 5 // TPL-57`, set `on` to `false` and `offCause` to the cause of the newest failure, in the transaction of the result.
3. In `failure-entries.ts`, limit the entry of the kind `schedule-run`: the schedule is on, and its newest ended run after `countFrom` is `failed`. It has the name of the schedule in `text` and the cause (TPL-38). A `started` run or a change of the schedule ends it. For this, the state object of a schedule also has `countFrom`.
4. A schedule that is off with a `cause` gives only the entry of the kind `schedule-off`, also with its name in `text` (TPL-58). It ends with a change or the deletion of the schedule.
5. In `tick`, start each due schedule in its own promise with its own error path. An exception gives this run the result `not known`, and the other ones continue (TPL-39). Do not wait for the end of one start before the next.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-38 NAV-10: a failed run is on the needs list` | `src/controller/prompts/schedule-failures.test.ts` | `startWork` gives `failure("no_login", "scripted has no login.")`: `inboxEntries(readInboxFacts(controller))` has one entry `schedule-run` with the name of the schedule and this text. After a run with `started`, it is absent. |
| `TPL-57 TPL-58 NAV-10: the fifth failure switches the schedule off` | same | 6 scheduled times give 5 runs. The schedule has `on: false`, and `inboxEntries` has only one entry, `schedule-off`, with the cause. |
| `TPL-39: one failure does not stop the other` | same | Two schedules have the same time. The first `startWork` gives a `failure`, and at the next time it throws. The second schedule has `started` two times. |
| `TPL-57: a success starts the count again` | same | 4 times `failed`, one `started` and 4 times `failed` leave `on: true`. |

**Acceptance**

```sh
bun test src/controller/prompts/schedule-failures.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One schedule has one entry on the needs list at most.

### M5-S11-T09 Keep and show the newest runs

- Size: medium
- Depends on: M5-S11-T03b, M5-S11-T04, M5-S11-T08
- Implements: TPL-44, TPL-59
- Read: docs/specs/agents/prompts.md section 4.3 table 2 and section 4.4
- Files: change `src/controller/prompts/schedule-runs.ts`; change `src/cli/commands/schedule.ts`; change `src/controller/prompts/schedule-runs.test.ts`; change `src/cli/commands/schedule.test.ts`
- Gives: none
- Uses:
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string` (M3-S2-T12)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)

**Goal.** Each schedule has its 20 newest runs with time, result and cause.

**Steps**
1. In the transaction of a result, delete the ended runs of this schedule above `SCHEDULE_RUNS_KEPT = 20 // TPL-59`, the oldest first. Never delete an open run.
2. Store the workspace of each `started` run as `lastWorkspaceId` in the schedule record, because the rule of the last agent can need it after the deletion.
3. The lower limit of the scheduled times is the newest run or `countFrom`, whichever is later. Thus a deleted run does not occur again.
4. In `schedule.ts` of the CLI, let `mindhead schedule <name>` print the runs, the newest first, with `TIME`, `RESULT`, `MISSED`, `WORKSPACE` and `CAUSE`, which has the cause or the rule. A cause goes through `inlineOutside`.
5. With missed times, print below the run `<n> missed times, 1 schedule run: <result>`. The option `--json` gives the same values.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-59: run 21 deletes the oldest` | `src/controller/prompts/schedule-runs.test.ts` | 21 runs leave the 20 newest ones. A further `tick` at the same time makes no run. |
| `TPL-44: the list has the three values` | `src/cli/commands/schedule.test.ts` | On `startTestServer({ clock: "system" })`, 20 runs, one of them `failed` with `no login`: `schedule nightly` prints 20 rows with their time and their result, and one contains `no login`. A run with `missed: 10` gives `10 missed times, 1 schedule run: started`. |

**Acceptance**

```sh
bun test src/controller/prompts/schedule-runs.test.ts src/cli/commands/schedule.test.ts
bun run check
```

Expected: `15 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only a result deletes a run, besides `deleteSchedule`.

### M5-S11-T10 Show schedules in the window

- Size: medium
- Depends on: M5-S11-T09
- Implements: none
- Secondary: TPL-28, TPL-35, TPL-44, TPL-50, TPL-55, NAV-44
- Read: docs/specs/window/navigation.md section 4.1 row "Settings" and requirement NAV-44; docs/specs/agents/prompts.md section 4.3
- Files: create `src/window/prompts/schedules-page.tsx`; create `src/window/prompts/schedule-form.tsx`; change `src/window/main.tsx`; change `src/testing/window-pages.ts`; create `src/window/prompts/schedules-page.test.tsx`
- Gives:
  - `SchedulesPage` in `src/window/prompts/schedules-page.tsx`: `SchedulesPage(): ReactNode`
  - `ScheduleForm` in `src/window/prompts/schedule-form.tsx`: `ScheduleForm(props: { schedule?: Schedule; onSaved(): void }): ReactNode`
- Uses:
  - `schedule.next` in `src/shared/api/library.ts`: `schedule.next({ cron?: string; date?: number }): { next: number[] }` (M4-S1-T09b)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `schedule.put` in `src/shared/api/library.ts`: `schedule.put({ id?: string; name: string; projectId: string; cron?: string; date?: number; action: "start" | "send"; text: string; workspaceId?: string; harness?: string; model?: string; enabled: boolean }): Schedule & { next: number[] }` (M4-S1-T09b)
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void` (M4-S3-T11)
  - `schedule.run` in `src/shared/api/library.ts`: `schedule.run({ id: string }): { scheduleId: string; at: number; result: string; cause?: string }` (M4-S1-T09b)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `fullState` in `src/testing/window-pages.ts`: `fullState(): StateObjects` (M4-S11-T01)
  - `SettingsPage` in `src/window/navigation/settings-page.tsx`: `SettingsPage(props: { part: string }): ReactElement` (M4-S3-T11)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** The settings have one part for the schedules, which makes a schedule and shows its runs.

**Steps**
1. In `schedule-form.tsx`, export `ScheduleForm` with the name, the project, a cron expression or a date, the harness, the model and the text. A `<select>` `Template` copies the text of a template into the field (TPL-50).
2. After each change of the expression or the date, call `schedule.next`, and show the times with the zone above the button `Save the schedule`. The button is not active until the answer is there. `useAction` sends `schedule.put`.
3. A refusal shows the message of the controller at its field.
4. In `schedules-page.tsx`, export `SchedulesPage`, call `registerSettingsPart("schedules", SchedulesPage)` in this file, and import the file in `main.tsx`. It shows each schedule with its next times and a switch, which sends `schedule.put` with the changed `enabled`. `off: <cause>` is adjacent to it.
5. For each schedule, show the runs with the time, the result, `<n> missed times`, and the cause or the rule, as characters. The button `Run now` sends `schedule.run`. `Delete` opens a `Dialog` and sends `schedule.delete`.
6. In `window-pages.ts`, add the page `#/settings/schedules` with one schedule and two runs in the result of `fullState()`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-28: the times are there before the save` | `src/window/prompts/schedules-page.test.tsx` | With `renderInPage`, `schedule.next` answers 3 times: the form shows 3 lines with `Europe/Berlin`, and only then the button is active. A date shows 1 line. |
| `TPL-35 TPL-44 TPL-55: a run shows its values, missed times and rule` | same | A run with `missed: 10` and `started`, and one with `skipped`: the page contains `10 missed times`, the two times, `started`, `skipped` and `The last agent is still active.` |
| `TPL-50: a template gives a copy of its text` | same | After the selection of the template `night` with `Fix it`, the text field has `Fix it`, and `schedule.put` has the `text` `Fix it` and no identifier of a template. |
| `NAV-44: the part for schedules has one place` | same | `SettingsPage` with the part `schedules` shows the heading `Schedules`, and not `This part comes in a later version.` |

**Acceptance**

```sh
bun test src/window/prompts/schedules-page.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window has no calculation of a time from a cron expression.

### M5-S11-T10b Name the schedules before a project removal

- Size: medium
- Depends on: M5-S11-T10
- Implements: TPL-30
- Read: docs/specs/controller/projects.md section 4.7; docs/specs/interfaces/server-interface.md section 4 "Effects and confirmations"
- Files: change `src/controller/projects/remove-project.ts`; change `src/cli/commands/project.ts`; change `src/controller/projects/remove-project.test.ts`; change `tests/e2e/command-line.test.ts`
- Gives: none
- Uses:
  - `scheduleRunKind` in `src/shared/records/texts.ts`: `const scheduleRunKind: RecordKind<ScheduleRunRecord>` (M0-S3-T07c)
  - `Schedule` in `src/shared/api/types.ts`: `type Schedule = z.infer<typeof scheduleSchema>` (M4-S1-T06b)
  - `scheduleKind` in `src/shared/records/texts.ts`: `const scheduleKind: RecordKind<ScheduleRecord>` (M0-S3-T07c)
  - `readProjectEffect` in `src/controller/projects/remove-project.ts`: `readProjectEffect(deps: ProjectRemovalDeps, projectId: string, agents: boolean, operationId: string): Promise<Outcome<{ effect: RemovalEffect; id: string }, "not_found" | "has_workspaces">>` (M3-S12-T09)
  - `effect.get` in `src/shared/api/effects.ts`: `effect.get({ method: string; params: object }): Effect` (M3-S2-T09)

**Goal.** The removal of a project names each schedule that it deletes, before the person confirms it.

**Steps**
1. In `remove-project.ts`, `readProjectEffect` already gives one item of the kind `schedule` for each schedule. Let the `name` of this item be the name of the schedule, and not its identifier.
2. The effect identifier covers these items. A schedule that a person adds after the effect was shown gives `effect-changed`, and nothing is deleted (API-45).
3. In `remove-project.ts`, delete the records of `scheduleRunKind` of these schedules in the same transaction as the schedules.
4. In `project.ts` of the CLI, let `project rm` print `Schedule <name>` for each item before the question. The window shows each item of the effect in its dialog, thus it needs no change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-30: the removal of a project names its schedules` | `src/controller/projects/remove-project.test.ts` | A project with the schedules `nightly` and `weekly`: `effect.get` has two items of the kind `schedule` with these names. After a third schedule, `project.remove` with the old effect gives `effect-changed`. |
| `TPL-30: the runs go with the project` | same | After the removal, `scheduleKind` and `scheduleRunKind` have no record of the project, and the schedule of a second project stays. |
| `TPL-30: the CLI prints the names before the question` | `tests/e2e/command-line.test.ts` | `mindhead project rm shop` with the answer `n` prints `Schedule nightly` before the question, and the project stays. |

**Acceptance**

```sh
bun test src/controller/projects/remove-project.test.ts
bun test tests/e2e/command-line.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The transaction of the removal deletes all or nothing.

### M5-S11-T11 Send a text at a scheduled time

- Size: medium
- Depends on: M5-S11-T02, M5-S11-T04, M5-S11-T10b
- Implements: TPL-40, TPL-41, TPL-42, TPL-51
- Secondary: TPL-52
- Read: docs/specs/agents/prompts.md sections 4.3 and 4.4; docs/specs/interfaces/data-model.md table 4 row "Queue entry"
- Files: create `src/controller/prompts/scheduled-text.ts`; change `src/controller/prompts/schedules.ts`; change `src/controller/prompts/schedule-runs.ts`; change `src/controller/delivery/queue.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/prompts/schedules.test.ts`; create `src/controller/prompts/scheduled-text.test.ts`; change `tests/e2e/schedule.test.ts`
- Gives:
  - `QueueChanges` in `src/controller/delivery/queue.ts`: `interface QueueChanges { add(workspaceId: string, text: string, origin?: { scheduleId: string; scheduleRun: string }): Q<StoredEntry> } // update, move and pause stay as they are`
  - `sendScheduledText` in `src/controller/prompts/scheduled-text.ts`: `sendScheduledText(controller: Controller, input: { workspaceId: string; scheduleId: string; scheduleRun: string; text: string }): Promise<Outcome<{ entry: string }, "not_running" | "earlier_text_waits" | "queue_full">>`
  - `ScheduleTimerDeps` in `src/controller/prompts/schedule-runs.ts`: `type ScheduleTimerDeps = { store: Store; clock: Clock; zone(): string; startWork(input: ScheduledWork): Promise<Outcome<{ workspaceId: string }, string>>; addText(input: { workspaceId: string; scheduleId: string; scheduleRun: string; text: string }): Promise<Outcome<{ entry: string }, string>> }`
- Uses:
  - `RELEASED_ACTIONS` in `src/controller/prompts/schedules.ts`: `const RELEASED_ACTIONS: readonly ("start" | "send")[]` (M5-S11-T02)
  - `putSchedule` in `src/controller/prompts/schedules.ts`: `putSchedule(controller: Controller, input: ScheduleInput, zone: string): Promise<Outcome<{ id: string; schedule: ScheduleRecord; next: number[] }, ScheduleReason>>` (M5-S11-T02)
  - `hasStructuredSource` in `src/shared/harness-definition.ts`: `hasStructuredSource(definition: HarnessDefinition): boolean` (M3-S3-T01)
  - `MessageQueue` in `src/controller/delivery/queue.ts`: `class MessageQueue { constructor(store: Store, clock: Clock, ids: IdSource); list(workspaceId: string): StoredEntry[]; status(workspaceId: string): { paused: boolean; revision: number }; onChange(listener: (workspaceId: string) => void): void } // and the functions of QueueChanges and QueueRemovals` (M3-S5-T07)
  - `ScheduleTimerDeps` in `src/controller/prompts/schedule-runs.ts`: `type ScheduleTimerDeps = { store: Store; clock: Clock; zone(): string; startWork(input: ScheduledWork): Promise<Outcome<{ workspaceId: string }, string>> }` (M5-S11-T04)
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T01)
  - `StoredEntry` in `src/controller/delivery/queue.ts`: `type StoredEntry = { id: string; workspaceId: string; text: string; position: number; time: number; sendNow: boolean; sendNowAt?: number; deliveryId: string; deliveryStatus: "waits" | "maybe"; cause?: string }` (M3-S5-T07)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `readInboxFacts` in `src/controller/navigation/inbox-facts.ts`: `readInboxFacts(controller: Controller): InboxFacts` (M4-S4-T01)

**Goal.** The second case comes after the first one is complete: a schedule adds a text to the message queue of one workspace.

**Steps**
1. First run `bun test src/controller/prompts tests/e2e/schedule.test.ts`. If it does not end with `0 fail`, stop and write a question. Then add `send` to `RELEASED_ACTIONS` (TPL-52).
2. In `putSchedule`, `send` needs a workspace of the project, else it gives `no_workspace`. If `hasStructuredSource` is `false` for the harness of its agent, give `no_structured_source` with the name of the harness (TPL-51).
3. In `queue.ts`, give `add` of `QueueChanges` the optional parameter `origin?: { scheduleId: string; scheduleRun: string }`, and store it with the entry (addition to the specification). An entry with the same `scheduleRun` is not added a second time.
4. In `scheduled-text.ts`, export `sendScheduledText`. A workspace that is not `running` gives `not_running`, and nothing starts it (TPL-42). An entry that waits with the same `scheduleId` gives `earlier_text_waits` (TPL-41).
5. Else fill the known fields with the values of the workspace, and add the text at the end as an ordinary entry (TPL-40). It has no input authorization.
6. In `schedule-runs.ts`, add `addText` to `ScheduleTimerDeps`, and call it for the action `send` without the rule of the last agent. In `start-controller.ts`, it is `sendScheduledText`. `not_running` and `queue_full` give `failed`. `earlier_text_waits` gives `skipped` with the rule `An earlier text of this schedule waits.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-51: a harness without a structured source is refused` | `src/controller/prompts/schedules.test.ts` | `send` to an agent whose harness has only weak sources gives `no_structured_source` with the name of the harness, and there is no record. |
| `TPL-52: the released actions have their tests` | same | `RELEASED_ACTIONS` is `["start", "send"]`, and `tests/e2e/schedule.test.ts` has a test name with `(start)` and one with `(send)`. |
| `TPL-41: one text waits at a time` | `src/controller/prompts/scheduled-text.test.ts` | On `startTestServer`, 3 scheduled times with a `working` agent give 1 queue entry and 2 runs with `skipped`. |
| `TPL-42: a stopped workspace stays stopped` | same | The run is `failed`, `inboxEntries(readInboxFacts(controller))` has `schedule-run`, and the record of the workspace is the same as before. |
| `TPL-40: the text goes in after the earlier entries (send)` | `tests/e2e/schedule.test.ts` | An agent that is `working` with one waiting entry: the prompts of the conversation record are the first one, the waiting entry and then the text of the schedule. |

**Acceptance**

```sh
bun test src/controller/prompts/schedules.test.ts src/controller/prompts/scheduled-text.test.ts
bun test tests/e2e/schedule.test.ts
bun run check
```

Expected: `13 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A scheduled text has no input authorization.

**Common mistakes.** Do not start a stopped workspace for a text. The person stopped it for a reason.

### M5-S11-T11b Make a schedule that sends a text

- Size: medium
- Depends on: M5-S11-T03b, M5-S11-T10, M5-S11-T11
- Implements: none
- Secondary: TPL-40, TPL-51
- Read: docs/specs/interfaces/command-line.md table 10 row `schedule put <name> <times> --workspace`
- Files: change `src/cli/commands/schedule.ts`; change `src/window/prompts/schedule-form.tsx`; change `src/cli/commands/schedule.test.ts`; change `src/window/prompts/schedules-page.test.tsx`
- Gives: none
- Uses:
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `schedule.put` in `src/shared/api/library.ts`: `schedule.put({ id?: string; name: string; projectId: string; cron?: string; date?: number; action: "start" | "send"; text: string; workspaceId?: string; harness?: string; model?: string; enabled: boolean }): Schedule & { next: number[] }` (M4-S1-T09b)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** The two clients can make a schedule that sends a text to a workspace.

**Steps**
1. In `schedule.ts`, let `schedule put <name> <times> --workspace <workspace> "<text>"` send `action: "send"` with the workspace and its project. `--project` and `--workspace` together give a usage error with the exit code of table 11.
2. In `schedule-form.tsx`, add the selection `Start a new agent` or `Send a text to an agent`. The second one shows a `<select>` with the workspaces of the project, and hides the harness and the model.
3. A refusal `no_structured_source` shows the message of the controller at the workspace.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-40: the CLI makes a schedule for a text` | `src/cli/commands/schedule.test.ts` | On `startTestServer({ clock: "system" })`, `runCli` of `schedule put morning --cron "0 9 * * *" --workspace api-1 "status?"` gives an object `schedule` with `action: "send"` and the `workspaceId` of `api-1`. |
| `TPL-51: the form shows the refusal at the workspace` | `src/window/prompts/schedules-page.test.tsx` | The `StandInServer` refuses `schedule.put` with `plain has no structured source.` The page shows this text at the field `Agent`, and the text of the person stays. |

**Acceptance**

```sh
bun test src/cli/commands/schedule.test.ts src/window/prompts/schedules-page.test.tsx
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No client checks the harness itself.

### M5-S11-T12 Show the entries of schedules in the inbox

- Size: medium
- Depends on: M5-S11-T08, M5-S11-T11
- Implements: none
- Secondary: CLI-59, NAV-10
- Read: docs/specs/window/navigation.md section 4.3 table 2 group 3; docs/specs/interfaces/command-line.md requirement CLI-59
- Files: change `src/cli/commands/inbox.ts`; change `src/window/navigation/failure-entries.tsx`; change `src/cli/commands/inbox.test.ts`; change `src/window/navigation/failure-entries.test.tsx`
- Gives: none
- Uses:
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string` (M3-S2-T12)
  - `registerEntry` in `src/window/navigation/inbox-page.tsx`: `registerEntry(kind: string, words: string, component: (props: EntryProps) => ReactNode): void` (M4-S4-T01b)
  - `schedule.run` in `src/shared/api/library.ts`: `schedule.run({ id: string }): { scheduleId: string; at: number; result: string; cause?: string }` (M4-S1-T09b)
  - `schedule.put` in `src/shared/api/library.ts`: `schedule.put({ id?: string; name: string; projectId: string; cron?: string; date?: number; action: "start" | "send"; text: string; workspaceId?: string; harness?: string; model?: string; enabled: boolean }): Schedule & { next: number[] }` (M4-S1-T09b)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** The two clients show a failed schedule run and a schedule that is off, with the actions of the person.

**Steps**
1. In `inbox.ts`, print for `schedule-run` the line `<schedule>: the last run failed: <cause>` and the command `mindhead schedule run <schedule>`.
2. For `schedule-off`, print `<schedule>: off after 5 failed runs: <cause>` and the commands `mindhead schedule on <schedule>` and `mindhead schedule rm <schedule>`. A cause goes through `inlineOutside`.
3. In `failure-entries.tsx`, replace the components of the kinds `schedule-run` and `schedule-off` with `registerEntry` and the present words. The buttons are `Run now` (`schedule.run`), and for the second kind `Switch on` (`schedule.put`) and `Delete` with a `Dialog` (`schedule.delete`). A link opens `#/settings/schedules`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-59: mindhead inbox shows the two entries of schedules` | `src/cli/commands/inbox.test.ts` | `makeCliBench` with a `RecordingTarget` whose `state` has one entry of each kind: `run(["inbox"])` prints `nightly: the last run failed: no login` and `weekly: off after 5 failed runs: no login`, and the two are in group 3. |
| `NAV-10: the entry in the window switches the schedule on` | `src/window/navigation/failure-entries.test.tsx` | With `renderInPage`, a click on `Switch on` gives one request `schedule.put` with `enabled: true` and the fields of the schedule. |

**Acceptance**

```sh
bun test src/cli/commands/inbox.test.ts src/window/navigation/failure-entries.test.tsx
bun run check
```

Expected: `12 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each entry has one action at least that ends it.

**Out of scope.** The steps 4 to 6 and the last line (M5-S11-T13).

### M5-S11-T13 Demonstrate goals, tasks and a question

- Size: medium
- Depends on: M5-S11-T12
- Implements: none
- Read: docs/build/roadmap.md section "M5 orchestration" (exit demonstration); docs/build/conventions.md section 8
- Files: create `scripts/demo/m5.sh`; create `scripts/demo/m5-server.ts`; create `scripts/demo/m5-steps.ts`; create `scripts/demo/m5.test.ts`
- Gives: none
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)
  - `JumpClock` in `src/testing/jump-clock.ts`: `class JumpClock implements Clock { constructor(base: Clock); jump(ms: number): void }` (M5-S6-T09b)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitServer>` (M3-S9-T04)
  - `startHttpsFront` in `src/testing/https-front.ts`: `startHttpsFront(target: string): Promise<{ url: string; caFile: string; requests: { method: string; path: string; headers: Record<string, string> }[]; breakNext(): void; close(): Promise<void> }>` (M5-S8-T06)
  - `startProviderServer` in `src/testing/provider-server.ts`: `startProviderServer(options?: { mode?: ProviderMode }): Promise<ProviderServer>` (M5-S6-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)

**Goal.** The first three steps of the exit demonstration run with one command: goals, tasks, evidence, a question and the acceptance.

**Steps**
1. `m5-server.ts` starts the product with `startController` and `serveController` in its own process, with a temporary `MINDHEAD_HOME`, a `JumpClock`, `startGitServer` behind `startHttpsFront`, and `startProviderServer`. From standard input, `advance <ms>` calls `jump` and `stop` ends it. The product has no such command.
2. `m5-steps.ts` starts `m5-server.ts` and uses the `mindhead` command for each action and each output. It finds the server through the server contact file.
3. Step 1 adds a project from a local bare repository and starts an orchestrator with the scripted harness. Its prompt has lines with `$ mindhead spawn` for one goal with the tasks `one` and `two`.
4. Step 2: each task prompt makes one commit, records evidence and sends a report. The prompt of `two` first asks a question with `mindhead ask`. The script verifies that `mindhead inbox` has the question one time, and answers with `mindhead answer`.
5. Step 3 sends the orchestrator the prompts that take and accept the two tasks. The script prints `mindhead status` and `mindhead tasks`, and verifies the two commits on the goal branch.
6. `m5.sh` runs `bun scripts/demo/m5-steps.ts` and passes its exit code on. A trap removes the workspaces, the server and the temporary directory at each end.
7. Each step waits for a state with a limit of 120 seconds and prints the last state after it. The script exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the demonstration has no private command of the product` | `scripts/demo/m5.test.ts` | Each word after `mindhead` in a call of `m5-steps.ts` is the name of a `CommandSpec` of `COMMANDS`. |

**Acceptance**

```sh
bun test scripts/demo/m5.test.ts
sh scripts/demo/m5.sh
bun run check
```

Expected: `1 pass`, `0 fail`; `STEP 1 OK`, `STEP 2 OK` and `STEP 3 OK`; exit code 0.

**Done when**
- [ ] After the script, no process and no engine object of the demonstration stays.

**Out of scope.** The steps 4 to 6 and the last line (M5-S11-T14).

### M5-S11-T14 Complete the exit demonstration of M5

- Size: medium
- Depends on: M5-S11-T13
- Implements: none
- Read: docs/build/roadmap.md section "M5 orchestration" (exit demonstration)
- Files: change `scripts/demo/m5-steps.ts`; create `scripts/dev/demo-m5-s11.ts`; change `scripts/demo/m5.test.ts`
- Gives: none
- Uses:
  - `startProviderServer` in `src/testing/provider-server.ts`: `startProviderServer(options?: { mode?: ProviderMode }): Promise<ProviderServer>` (M5-S6-T01)

**Goal.** The exit demonstration shows a skill, a schedule and the usage, and a separate script shows the schedules only.

**Steps**
1. In `m5-steps.ts`, let step 4 add a repository with `mindhead skill repo add`, start the assessment with `mindhead skill add <owner/repo/name>`, print the result with its model, and approve it with `mindhead approve`. Print the skill files in a new workspace. Verify that no object with the label `mindhead.assessment` stays.
2. Step 5 stores the saved command `hello` with `mindhead command put`, and a schedule with `mindhead schedule put` whose text is `$ <text of hello>`. A schedule has no direct action for a saved command. Send `advance` for one scheduled time, and print `mindhead schedule <name>` with one run and `started`.
3. Step 6 prints `mindhead usage --now` with the figures of `startProviderServer`, their source and their age. Print `M5 DEMO PASSED` as the last line, only after the removal of all objects.
4. `demo-m5-s11.ts` starts the same server program as `m5-steps.ts`. Step 1 prints the three next times of a schedule. Step 2 moves the clock and prints one run with `started`. Step 3 ends the server, starts it again ten scheduled times later, and prints `10 missed times` with one run.
5. Its step 4 lets five runs fail with a harness without a login, and prints the entry of `mindhead inbox` and the schedule that is off. Its last line is `M5-S11 DEMO PASSED`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the exit demonstration has its six steps` | `scripts/demo/m5.test.ts` | The source text contains `STEP 1` to `STEP 6` and `M5 DEMO PASSED`. |

**Acceptance**

```sh
bun test scripts/demo/m5.test.ts
sh scripts/demo/m5.sh
bun scripts/dev/demo-m5-s11.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `STEP 1 OK` to `STEP 6 OK` and the last line `M5 DEMO PASSED`; `STEP 1 OK` to `STEP 4 OK` and the last line `M5-S11 DEMO PASSED`; exit code 0.

**Done when**
- [ ] `podman ps -a --filter label=mindhead.managed=1` lists nothing of the two demonstrations.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M5-S11
sh scripts/demo/m5.sh
```

Expected: each command exits with 0; `0 fail`; `0 requirements without a test`; the last line is `M5 DEMO PASSED`.

## Demonstration

```sh
bun scripts/dev/demo-m5-s11.ts
```

Expected: `STEP 1 OK` to `STEP 4 OK`. Step 1 shows three times with the zone, step 2 shows one run with `started`, step 3 shows `10 missed times` with one run, step 4 shows the schedule that is off with its cause. The last line is `M5-S11 DEMO PASSED`.
