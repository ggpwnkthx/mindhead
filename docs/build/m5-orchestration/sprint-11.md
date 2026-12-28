# M5-S11 Schedules

Milestone: M5 orchestration
Sprint: M5-S11
Depends on: M5-S10
Requirements: TPL 27-59
Specifications: docs/specs/agents/prompts.md
Tasks: 13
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

- D1: A person makes a schedule with the checks of TPL-27 to TPL-30 and TPL-45 to TPL-52 (M5-S11-T01, M5-S11-T02, M5-S11-T03, M5-S11-T10, M5-S11-T11).
- D2: A schedule run is store-first, runs one time for one due time and survives a restart (M5-S11-T04, M5-S11-T05, M5-S11-T06, M5-S11-T07, M5-S11-T08, M5-S11-T09).
- D3: `sh scripts/demo/m5.sh` passes (M5-S11-T12, M5-S11-T13).

## Tasks

### M5-S11-T01 Calculate the times of a cron expression

- Size: medium
- Depends on: none
- Implements: TPL-27, TPL-36, TPL-37, TPL-45, TPL-48
- Read: docs/specs/agents/prompts.md section 4.3
- Files: create `src/shared/cron.ts`; create `src/shared/cron.test.ts`

**Goal.** Pure functions read a cron expression and give its next instants in a time zone, also in the two nights in which the clock changes.

**Steps**
1. Export `parseCron(text: string): Outcome<Cron, "bad_expression" | "never" | "too_frequent">`. The five fields accept `*`, numbers, ranges, steps and lists with commas. The day of the week is 0 to 7, and 0 and 7 are Sunday. Names of months and days are not accepted.
2. If the day of the month and the day of the week are both limited, a day agrees if one of them agrees. This is the usual rule of `cron`.
3. Look through the days of 8 years from 1 January 2024 with pure calendar arithmetic. If no day agrees, return `never` (TPL-27).
4. Calculate the smallest time between two scheduled times: in one day, and from the last time of a day to the first time of the next day, if two such days exist one after the other. Below `SCHEDULE_MIN_GAP_MINUTES = 10 // TPL-48` return `too_frequent`.
5. Export `nextTimes(cron: Cron, zone: string, after: number, count: number): number[]`. It gives instants in milliseconds that are later than `after`.
6. Change a local time to an instant with `Date.UTC` and the offset that `Intl.DateTimeFormat` with the zone gives. Do not call `new Date()` (rule R7 of the lint).
7. If a local time occurs two times, take the first instant only (TPL-36). If a local time is absent, take the first instant after the change (TPL-37). If two scheduled times give the same instant, it is one time.
8. Export `systemZone(): string` from `Intl.DateTimeFormat().resolvedOptions().timeZone`. The functions of this file take the zone as a parameter (TPL-45).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-27: a bad expression and one without a time are refused` | `src/shared/cron.test.ts` | `61 * * * *`, four fields and `a * * * *` give `bad_expression`. `0 0 30 2 *` gives `never`. `0 0 29 2 *` passes. |
| `TPL-48: less than 10 minutes is refused` | same | `*/5 * * * *` and `55,3 * * * *` give `too_frequent`. `*/10 * * * *` passes. |
| `TPL-45: the time is 09:00 in each zone` | same | `0 9 * * 1` in `Europe/Berlin` and in `America/New_York` gives three Mondays at 09:00 of that zone. |
| `TPL-36: a local time that occurs two times gives one instant` | same | `30 2 * * *` in `Europe/Berlin` around 25 October 2026 gives one instant for this day. |
| `TPL-37: an absent local time moves to the end of the change` | same | `30 2 * * *` in `Europe/Berlin` on 29 March 2026 gives 03:00 of the same day. |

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
- Read: docs/specs/agents/prompts.md section 4.3 with table 2; docs/specs/interfaces/data-model.md table 6 row "Schedule"; docs/specs/interfaces/server-interface.md table 26 rows `schedule.put` and `schedule.next`
- Files: create `src/controller/prompts/schedules.ts`; create `src/controller/prompts/schedules.test.ts`; change the operation catalog in `src/server/`

**Goal.** The store gets only a schedule that can run, with a copy of its text.

**Steps**
1. Export `putSchedule(input: { id?; name; projectId; cron?; date?; action: "start" | "send"; text; templateId?; workspaceId?; harness?; model?; enabled; actor }): Outcome<{ schedule: Schedule; next: number[] }, string>`. Use the record kind Schedule and `checkName` of `src/shared/prompt-rules.ts`.
2. Accept exactly one of `cron` and `date`. A `date` at `now` or earlier gives `in_the_past` (TPL-47).
3. Export `nextOf(schedule, now): number[]`: three times of `nextTimes` of `src/shared/cron.ts` for a cron expression, one for a date. Connect it to `schedule.next` and to the result of `schedule.put`, with the zone (TPL-28).
4. Take the text from the template, if `templateId` is there, and store the text only (TPL-50). Use `fieldsOf` of `src/shared/prompt-rules.ts`: each field that is not `project`, `base`, `branch` or `workspace` gives `unknown_field` with its name (TPL-29).
5. Refuse schedule 51 of a project with `too_many` and the limit `SCHEDULES_PER_PROJECT = 50 // TPL-49`. The count and the write are in one transaction.
6. Export `RELEASED_ACTIONS: readonly ("start" | "send")[] = ["start"]`. `putSchedule` refuses an action that is not in the list with `not_released` (TPL-52).
7. Refuse each actor that is not a person with `not_a_person`. Read each record alone, as for templates: a damaged one becomes a bad record.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-28 TPL-46: the answer has three times or one` | `src/controller/prompts/schedules.test.ts` | `0 9 * * 1` gives the next three Mondays at 09:00 with the zone. A date gives this time only. |
| `TPL-47: a time in the past is refused` | same | A date of one minute ago gives `in_the_past`. |
| `TPL-29: a field without a value is refused` | same | A text with `{{what}}` gives `unknown_field` with `what`. A text with `{{branch}}` passes. |
| `TPL-49: schedule 51 is refused with the limit` | same | 50 schedules pass, and the next one gives `too_many`. A second project still accepts one. |
| `TPL-50: a schedule keeps its text` | same | Change and then delete the template. The text of the schedule is the first one. |
| `TPL-52: an action that is not released is refused` | same | `send` gives `not_released`, and the list has only `start`. |
| `TPL-7 TPL-9: an agent changes no schedule and a damaged one hides no other` | same | A request of an agent gives `not_a_person`. One damaged record is a bad record, and the other schedules load. |

**Acceptance**

```sh
bun test src/controller/prompts/schedules.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The record has no reference to a template.

**Out of scope.** `RELEASED_ACTIONS` gets `send` in M5-S11-T11, after the tests of schedules that start work pass.

### M5-S11-T03 Manage schedules in the CLI

- Size: medium
- Depends on: M5-S11-T02
- Implements: TPL-28, TPL-43
- Read: docs/specs/interfaces/command-line.md table 10 rows of `schedule`
- Files: create `src/cli/commands/schedule.ts`; create `src/cli/commands/schedule.test.ts`; change `src/controller/prompts/schedules.ts` and `src/controller/prompts/schedules.test.ts`; change the server state and the operation catalog in `src/server/`

**Goal.** A person makes, lists, switches and deletes schedules, and sees the times before the save.

**Steps**
1. Create `mindhead schedule` with the list: name, project, zone, next times, on or off, and the last result.
2. `schedule put <name> --cron <expression> --project <project> "<text>"` and `--at <date and time>` first call `schedule.next` and print the times with the zone. Then they ask for a confirmation and call `schedule.put`. Read a date and time as `YYYY-MM-DD HH:MM` in the zone of the controller machine.
3. `schedule on <name>`, `off` and `rm` change the schedule. `rm` asks for a confirmation.
4. Export `setEnabled(scheduleId, on: boolean, actor)`. When a person switches a schedule on, store `countFrom = now`: scheduled times before it are neither due nor missed (TPL-43).
5. Add the objects Schedule and Schedule run of table 4 to the server state.
6. `schedule run <name>` calls `schedule.run`. Return the error of an operation that is not present, until the task M5-S11-T04 connects it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-28: the times are there before the save` | `src/cli/commands/schedule.test.ts` | A real CLI process prints three times with the zone. The answer no stores nothing. `--at` prints one time. |
| `TPL-43: times during off never count` | `src/controller/prompts/schedules.test.ts` | Off for three scheduled times and then on: `countFrom` is the time of the switch, and `nextOf` starts after it. |

**Acceptance**

```sh
bun test src/cli/commands/schedule.test.ts src/controller/prompts/schedules.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The CLI calculates no scheduled time by itself.

### M5-S11-T04 Start work at a scheduled time

- Size: medium
- Depends on: M5-S11-T03
- Implements: TPL-31, TPL-32, TPL-33
- Read: docs/specs/agents/prompts.md section 4.4; docs/specs/interfaces/data-model.md table 6 row "Schedule run"
- Files: create `src/controller/prompts/schedule-runs.ts`; create `src/controller/prompts/schedule-runs.test.ts`; create `tests/e2e/schedule.test.ts`; change the start of a workspace in `src/controller/lifecycle/`; change the start of the controller in `src/controller/components/`; change the operation catalog in `src/server/`

**Goal.** A due schedule makes one workspace with its text, and its record is in the store before the first action.

**Steps**
1. Export `class ScheduleTimer` with `{ clock, store, startWork(input): Promise<Outcome<{ workspaceId: string }, string>> }` and the methods `start()`, `stop()` and `tick()`. `tick` runs at each full minute of the `Clock` and 10 seconds or less after a schedule changed (TPL-33).
2. The key of a schedule run is the schedule identifier and the scheduled time. In one transaction, make the record with the state `open` only if the key is absent. If it is present, do nothing (TPL-32).
3. Then call `startWork` with the project, the harness, the model, the text and the run key. It uses the same function as `workspace.create`, with the known fields of the template functions filled for the new workspace.
4. Store the run key in the workspace record in the transaction that makes this record.
5. `success` gives the result `started` with the workspace. `failure` gives `failed` with the cause. Write the result after the action.
6. At the start of the controller, look at each open run. If a workspace has its key, the result is `started`. If the store has no workspace with it, the start did not occur, and `tick` does it now with the same key. If the store cannot tell it, the result is `not known`, and nothing starts.
7. Connect `schedule.run`: the present time is the scheduled time. The state on or off has no effect on it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-31: the record comes before the first action` | `src/controller/prompts/schedule-runs.test.ts` | Stop at the call of `startWork`. The store has the run with the state `open`. |
| `TPL-32: a restart makes no second workspace` | same | Stop the controller after the workspace record and before the result. After the start there is one workspace, and the result is `started`. |
| `TPL-33: the workspace record is there in less than 60 seconds` | same | A schedule for the next minute. On the test clock, the record is less than 60 seconds after the scheduled time. |
| `TPL-31 TPL-32 TPL-33: a scheduled agent works on a real engine` | `tests/e2e/schedule.test.ts` | The scripted harness runs the text of the schedule one time, and the run has the result `started`. |

**Acceptance**

```sh
bun test src/controller/prompts/schedule-runs.test.ts
bun test tests/e2e/schedule.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `schedule-runs.ts` calls no engine function.
- [ ] The states of a run are `open` and the four results of section 4.4.

### M5-S11-T05 End a single date and hold the clock changes

- Size: small
- Depends on: M5-S11-T04
- Implements: TPL-36, TPL-37, TPL-56
- Read: docs/specs/agents/prompts.md section 4.3
- Files: change `src/controller/prompts/schedule-runs.ts` and `src/controller/prompts/schedule-runs.test.ts`

**Goal.** A schedule with one date runs one time and switches itself off, and a change of the clock gives one run.

**Steps**
1. After the result of a run of a schedule with `date`, set `enabled` to `false` in the same transaction as the result. Do this for each result, also for `skipped` and `failed`.
2. Do not write a cause of an automatic switch-off for it: this is the normal end and gives no entry on the needs list.
3. Let `tick` take the scheduled times only from `nextTimes` of `src/shared/cron.ts`, thus the same instants for the calculation and for the run.
4. Keep the instant in the run key and not the local time as a text. Two equal local times then cannot make two keys.
5. Read the zone of the machine at each `tick`. If it changes, calculate the next times again, and do no run for an instant before the change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-56: a single date has one run and is then off` | `src/controller/prompts/schedule-runs.test.ts` | A date tomorrow and two days on the test clock give one run, and the schedule is off. |
| `TPL-36: the night with two times 02:30 has one run` | same | The test clock goes through 25 October 2026 in `Europe/Berlin`. There is one run for `30 2 * * *`. |
| `TPL-37: the night without 02:30 has its run at 03:00` | same | The test clock goes through 29 March 2026. The run occurs at 03:00 local time. |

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
- Files: create `src/shared/due-times.ts`; create `src/shared/due-times.test.ts`; change `src/controller/prompts/schedule-runs.ts` and `src/controller/prompts/schedule-runs.test.ts`

**Goal.** After a stop of the controller, each schedule has one run at most, and the person sees how many times it missed.

**Steps**
1. In `due-times.ts`, export the pure function `dueRun(times: number[], now: number): { at: number; missed: number; rule: "run" | "too_old" } | null`. `times` has the scheduled times after the newest run or `countFrom`, up to `now`.
2. No time gives `null`. A time counts as missed if it is 60 seconds old or older. `at` is the newest time, and `missed` is the number of missed times.
3. If the newest time is `MISSED_MAX_AGE_MS = 86400000 // TPL-53` old or older, `rule` is `too_old`.
4. `tick` makes one run with the key of `at` and the value `missed`. For `too_old` it writes the result `skipped` with the rule and starts nothing.
5. The state object of the run has `missed`, and the CLI prints `10 missed times, 1 schedule run: started`.
6. For a schedule with `date`, the same rule applies, and it then switches off.
7. Limit the calculation to 1000 times for one schedule. Above it, give the number as `1000 or more`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-34: ten missed times give one run` | `src/controller/prompts/schedule-runs.test.ts` | Stop the controller for 10 scheduled times. After the start there is one run and one workspace. |
| `TPL-35: the state has the number and the result` | same | The run of the same procedure has `missed: 10` and `started`. |
| `TPL-53: 24 hours or more give skipped` | `src/shared/due-times.test.ts` | A newest time of 25 hours and of exactly 24 hours ago gives `too_old`. One of 23 hours ago gives `run`. |
| `TPL-53: a skipped run makes no workspace` | `src/controller/prompts/schedule-runs.test.ts` | A start 25 hours after the last of three times gives `skipped` and no workspace. |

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

- Size: small
- Depends on: M5-S11-T06
- Implements: TPL-54, TPL-55
- Read: docs/specs/agents/prompts.md section 4.4 last paragraph
- Files: create `src/shared/agent-at-rest.ts`; create `src/shared/agent-at-rest.test.ts`; change `src/controller/prompts/schedule-runs.ts` and `src/controller/prompts/schedule-runs.test.ts`

**Goal.** A schedule that starts work does not start a second agent next to one that possibly works.

**Steps**
1. Export the pure function `agentAtRest(state: Outcome<string, string>): boolean`. Only `success` with `idle` or `exited` gives `true`. Each other state, a `failure` and `unknown` give `false`.
2. Find the last agent: the workspace of the newest run of this schedule that has a workspace. If there is none, or if this workspace was removed with a removal record, the run can start.
3. For a `stopped` workspace, use the last fact of the lifecycle: the container is stopped, thus the agent does not work.
4. In `tick`, examine this after the record of the run and before `startWork`. If the agent is not at rest, write the result `skipped` with the rule `the last agent works` or `the state of the last agent is not known`.
5. Do not apply this rule to `schedule.run` of a person. Tell the person in the CLI that the last agent works and ask for a confirmation.
6. Put the rule text into the run object of the state.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-54: only idle and exited let a run start` | `src/shared/agent-at-rest.test.ts` | Each state of Agent status, `failure` and `unknown` are in a table. Two give `true`. |
| `TPL-54 TPL-55: a working and an unknown agent skip the run` | `src/controller/prompts/schedule-runs.test.ts` | With `working` and then with `unknown` at the scheduled time, there is no second workspace, and the run has the rule. |

**Acceptance**

```sh
bun test src/shared/agent-at-rest.test.ts src/controller/prompts/schedule-runs.test.ts
bun run check
```

Expected: `11 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The rule text is in `src/controller/prompts/` one time, and the clients show it.

### M5-S11-T08 Tell failures and switch off after five

- Size: medium
- Depends on: M5-S11-T07
- Implements: TPL-38, TPL-39, TPL-57, TPL-58
- Read: docs/specs/agents/prompts.md section 4.3 table 2; docs/specs/window/navigation.md section 4.3 table 2 group 3
- Files: create `src/controller/prompts/schedule-failures.ts`; create `src/controller/prompts/schedule-failures.test.ts`; change `src/controller/prompts/schedule-runs.ts`; change the needs list (`bun run trace NAV-10` names its test)

**Goal.** A failed run is on the needs list with its cause, five in sequence switch the schedule off, and the other schedules continue.

**Steps**
1. Export the pure function `afterRun(schedule, newestFirst: ScheduleRun[]): { switchOff: boolean; cause: string | null }`. Count the runs with `failed` from the newest one up to the first `started`. A `skipped` and a `not known` run neither count nor end the sequence.
2. At `FAILED_RUNS_MAX = 5 // TPL-57`, set `enabled` to `false` and store the cause of the newest failure as the cause of the switch-off, in the transaction of the result.
3. The count starts again when a person switches the schedule on or changes it.
4. Add an entry to the needs list for a failed run with the schedule and the cause (TPL-38). A new failure of the same schedule replaces the entry. A `started` run or a change of the schedule ends it.
5. Add the entry for the switched-off schedule in place of the entry for the failed run (TPL-58). It ends with a change or the deletion of the schedule.
6. In `tick`, start each due schedule with its own error path. A failure or an exception of one gives its result `failed` or `not known`, and the next one starts (TPL-39). Do not wait for the end of one start before the next.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-38: a failed run is on the needs list` | `src/controller/prompts/schedule-failures.test.ts` | Remove the login of the harness. The entry has the schedule and the cause. |
| `TPL-57 TPL-58: the fifth failure switches the schedule off` | same | Six scheduled times give five runs. The schedule is off, and the needs list has one entry with the cause. |
| `TPL-39: one failure does not stop the other` | same | Two schedules for the same time. The first one fails, and also with an exception. The second one has `started`. |
| `TPL-57: a success starts the count again` | same | Four failures, one `started` and four failures leave the schedule on. |

**Acceptance**

```sh
bun test src/controller/prompts/schedule-failures.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One schedule has one entry on the needs list at most.

### M5-S11-T09 Keep and show the newest runs

- Size: small
- Depends on: M5-S11-T08
- Implements: TPL-44, TPL-59
- Read: nothing more
- Files: change `src/controller/prompts/schedule-runs.ts` and `src/controller/prompts/schedule-runs.test.ts`; change `src/cli/commands/schedule.ts` and `src/cli/commands/schedule.test.ts`

**Goal.** Each schedule has its 20 newest runs with time, result and cause.

**Steps**
1. In the transaction of a result, delete the runs of this schedule above `SCHEDULE_RUNS_KEPT = 20 // TPL-59`, the oldest first. Never delete an open run.
2. Keep the newest run that has a workspace also if it is older: the rule of the last agent needs it. Store its workspace identifier in the schedule record for this purpose, and not as an additional run.
3. Do not use the deleted runs for the check of a repeated time: `countFrom` or the newest run gives the lower limit of the scheduled times.
4. `mindhead schedule <name>` prints the runs, the newest first: scheduled time, result, missed times, workspace, and the cause or the rule. A text of a harness or of an engine in a cause is a quote.
5. `--json` gives the same fields.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-59: run 21 deletes the oldest` | `src/controller/prompts/schedule-runs.test.ts` | 21 runs leave the 20 newest ones. A repeat of `tick` for an old time makes no run. |
| `TPL-44: the list has the three values` | `src/cli/commands/schedule.test.ts` | A real CLI process prints the time, the result and the cause of each of the 20 runs. |

**Acceptance**

```sh
bun test src/controller/prompts/schedule-runs.test.ts src/cli/commands/schedule.test.ts
bun run check
```

Expected: `13 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The deletion of a schedule deletes its runs in one transaction.

### M5-S11-T10 Show schedules in the window

- Size: medium
- Depends on: M5-S11-T09
- Implements: TPL-28, TPL-30, TPL-35, TPL-44, TPL-55
- Read: docs/specs/window/navigation.md section 4.1 row "Settings"; docs/specs/controller/projects.md section 4.7
- Files: create `src/window/prompts/schedules-page.tsx`; create `src/window/prompts/schedules-page.test.tsx`; create `src/controller/prompts/project-schedules.test.ts`; change the settings pages in `src/window/`; change the effect of a project removal in `src/controller/projects/`; change `src/cli/commands/project.ts`

**Goal.** The window makes a schedule and shows its runs, and the removal of a project names the schedules that it deletes.

**Steps**
1. Create the component `SchedulesPage` with a form and a list. After each change of the expression or the date, call `schedule.next` and show the times with the zone adjacent to the save button. The button is disabled until the answer is there.
2. A refusal shows the cause of the controller adjacent to its field.
3. Show for each schedule the runs with the time, the result and the cause, the text `<n> missed times`, and the rule of a skipped run.
4. Show a switched-off schedule with its cause and a button that switches it on.
5. Add the names of the schedules to the effect of `project.remove` (`bun run trace PRJ-45` names the test of the removal). The CLI and the window show them before the confirmation.
6. If a schedule is added after the effect was shown, the effect is different, and the server refuses the removal (API-45).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-28: the times are there before the save` | `src/window/prompts/schedules-page.test.tsx` | `0 9 * * 1` shows three times with the zone. A date shows one. |
| `TPL-35 TPL-44 TPL-55: a run shows its values, missed times and rule` | same | A run with 10 missed times and a skipped run show the number, the time, the result and the rule. |
| `TPL-30: the removal of a project names its schedules` | `src/controller/prompts/project-schedules.test.ts` | The effect of a project with two schedules has the two names. A third schedule makes the old effect invalid. |

**Acceptance**

```sh
bun test src/window/prompts/schedules-page.test.tsx src/controller/prompts/project-schedules.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window has no calculation of a time from a cron expression.

### M5-S11-T11 Send a text at a scheduled time

- Size: medium
- Depends on: M5-S11-T10
- Implements: TPL-40, TPL-41, TPL-42, TPL-51, TPL-52
- Read: docs/specs/agents/prompts.md sections 4.3 and 4.4
- Files: create `src/controller/prompts/scheduled-text.ts`; create `src/controller/prompts/scheduled-text.test.ts`; change `src/controller/prompts/schedules.ts` and `src/controller/prompts/schedules.test.ts`; change `src/controller/prompts/schedule-runs.ts`; change `src/cli/commands/schedule.ts`; change `tests/e2e/schedule.test.ts`

**Goal.** The second case comes after the first one is complete: a schedule adds a text to the message queue of one workspace.

**Steps**
1. Run `bun test src/controller/prompts tests/e2e/schedule.test.ts` first. If it does not pass, stop and write a question. Then add `send` to `RELEASED_ACTIONS` of `schedules.ts` (TPL-52).
2. `putSchedule` with `send` needs a workspace of the project. If the harness of its agent has no structured source, return `no_structured_source` with the name of the harness (TPL-51).
3. Export `sendScheduledText(run): Promise<Outcome<{ entry: string }, "not_running" | "earlier_text_waits" | "queue_full">>`. If the state of the workspace is not `running`, return `not_running` and do not start it (TPL-42). `tick` gives the result `failed`.
4. If the message queue has an entry with the identifier of this schedule, return `earlier_text_waits`. `tick` gives the result `skipped` with this rule (TPL-41).
5. Add the text as an ordinary entry at the end (`bun run trace DLV-24` names the test of the queue), with the schedule identifier and the run key. The key prevents a second entry after a restart (TPL-40).
6. Fill the known fields with the values of the workspace. The rule about the last agent (TPL-54) does not apply.
7. `schedule put <name> <times> --workspace <workspace> "<text>"` makes such a schedule in the CLI.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TPL-51: a harness without a structured source is refused` | `src/controller/prompts/schedules.test.ts` | The result is `no_structured_source` with the harness, and there is no record. |
| `TPL-52: the released actions have their tests` | same | The list is `start` and `send`. For each of the two, `tests/e2e/schedule.test.ts` has a test whose name contains the action. |
| `TPL-41: one text waits at a time` | `src/controller/prompts/scheduled-text.test.ts` | Three scheduled times with a busy agent give one entry, and two runs with `skipped`. |
| `TPL-42: a stopped workspace stays stopped` | same | The run is `failed`, the needs list has the cause, and no start occurs. |
| `TPL-40: the text goes in after the earlier entries (send)` | `tests/e2e/schedule.test.ts` | An agent in the state `working` with one waiting entry. The text of the schedule is the second next prompt. |

**Acceptance**

```sh
bun test src/controller/prompts/schedules.test.ts src/controller/prompts/scheduled-text.test.ts
bun test tests/e2e/schedule.test.ts
bun run check
```

Expected: `12 pass`, `0 fail`; `2 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The names of the end-to-end tests contain `(start)` and `(send)`. Add `(start)` to the test of the first case.
- [ ] A scheduled text has no input authorization.

**Common mistakes.** Do not start a stopped workspace for a text. The person stopped it for a reason.

### M5-S11-T12 Demonstrate goals, tasks and a question

- Size: medium
- Depends on: M5-S11-T11
- Implements: none
- Read: docs/build/roadmap.md section "M5 orchestration" (exit demonstration); docs/build/conventions.md section 8
- Files: create `scripts/demo/m5.sh`; create `scripts/demo/m5-server.ts`; create `scripts/demo/m5-steps.ts`; create `scripts/demo/m5.test.ts`

**Goal.** The first three steps of the exit demonstration run with one command: goals, tasks, evidence, a question and the acceptance.

**Steps**
1. `m5-server.ts` starts the server of the product in its process with a temporary `MINDHEAD_HOME`, the test clock of `src/testing/test-clock.ts`, and the stand-ins `git-host-server` and `provider-server`. It reads lines from standard input: `advance <ms>` moves the clock, and `stop` ends the process. The product gets no such command.
2. `m5-steps.ts` starts `m5-server.ts` and uses the `mindhead` command for each action and each output. It finds the server through the server contact file.
3. Step 1 adds a project from a local bare repository and starts an orchestrator with the scripted harness. Its prompt has lines with `$ mindhead spawn` for one goal with the tasks `one` and `two`.
4. Step 2: each task prompt makes one commit, records evidence and sends a report. The prompt of `two` first asks a question with `mindhead ask`. The script reads `mindhead inbox`, verifies that the question is there one time, and answers with `mindhead answer`.
5. Step 3 sends the orchestrator the prompts that take and accept the two tasks. The script prints `mindhead status` and `mindhead tasks`, and verifies the two commits on the goal branch.
6. `m5.sh` runs `bun scripts/demo/m5-steps.ts` and passes its exit code on. A trap removes the workspaces, the server and the temporary directory at each end.
7. Each step waits for a state with a limit of 120 seconds and prints the last state if the limit passes. The script exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the demonstration has no private command of the product` | `scripts/demo/m5.test.ts` | Each `mindhead` command in `m5-steps.ts` is in the command table of `src/cli/`. |

**Acceptance**

```sh
bun test scripts/demo/m5.test.ts
sh scripts/demo/m5.sh
bun run check
```

Expected: `1 pass`, `0 fail`; `STEP 1 OK` to `STEP 3 OK`, and exit code 0; exit code 0.

**Done when**
- [ ] After the script, no process and no engine object of the demonstration stays.

**Out of scope.** The steps 4 to 6 and the last line (M5-S11-T13).

### M5-S11-T13 Complete the exit demonstration of M5

- Size: medium
- Depends on: M5-S11-T12
- Implements: none
- Read: docs/build/roadmap.md section "M5 orchestration" (exit demonstration)
- Files: change `scripts/demo/m5-steps.ts` and `scripts/demo/m5.test.ts`; create `scripts/dev/demo-m5-s11.ts`

**Goal.** The exit demonstration shows a skill, a schedule and the usage, and a separate script shows the schedules only.

**Steps**
1. Step 4 adds a skill with `mindhead skill repo add`, starts its assessment with `mindhead skill add <owner/repo/name>`, prints the result with its model, approves it for the project, and prints the skill files in a new workspace. Verify that no object with the label `mindhead.assessment` stays.
2. Step 5 stores the saved command `hello` with `mindhead command put`, and a schedule with `mindhead schedule put` whose text is one prompt line `$ <text of hello>`. A schedule has no direct action for a saved command (section 4.3 of `docs/specs/agents/prompts.md`). Send `advance` for one scheduled time to `m5-server.ts` and print `mindhead schedule <name>` with one run and the result `started`.
3. Step 6 prints `mindhead usage --now` with the figures of `provider-server`, their source and their age.
4. Print `M5 DEMO PASSED` as the last line, only after the removal of all objects.
5. `scripts/dev/demo-m5-s11.ts` uses `m5-server.ts` also. Step 1 prints the three next times of a schedule. Step 2 moves the clock and prints one run. Step 3 ends the server, moves over ten times, and prints `10 missed times` with one run.
6. Its step 4 lets five runs fail with a harness without a login and prints the entry of `mindhead inbox` and the schedule that is off. Its last line is `M5-S11 DEMO PASSED`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the exit demonstration has its six steps` | `scripts/demo/m5.test.ts` | The source text has `STEP` lines for six steps and the last line `M5 DEMO PASSED`. |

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
