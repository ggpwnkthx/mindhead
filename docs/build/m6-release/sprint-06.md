# M6-S6 Performance

Milestone: M6 release
Sprint: M6-S6
Depends on: M6-S5
Requirements: PRF 1-40
Specifications: docs/specs/quality/performance.md
Tasks: 15
New dependencies: none

## Goal

`bun run test:perf` measures each limit of Performance and writes a measurement record for each value.
The product gets the functions that the limits need: the client limit, the workspace maximum, the memory warning and the shown progress of a start.
A value above its limit fails the run, and the build service measures five limits for each change.

## Prerequisites

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
chromium --version || google-chrome --version
sh scripts/e2e/sshd-start.sh && sh scripts/e2e/sshd-stop.sh
```

Expected: exit code 0; `true`; a browser version; the entry of the SSH test target.
A machine that is not a reference machine or reference host of table 3 can do each card. Its records then do not count for a release.

## Deliveries

- D1: `bun run test:perf` measures each limit of table 2 of Performance by the method of PRF-1 to PRF-4 and PRF-34 to PRF-37 (M6-S6-T01, M6-S6-T02, M6-S6-T07, M6-S6-T15).
- D2: The start of a workspace, the response of the controller and the store hold PRF-5 to PRF-16 (M6-S6-T03, M6-S6-T04, M6-S6-T05, M6-S6-T09, M6-S6-T10, M6-S6-T11).
- D3: The state traffic, the memory and the load without work hold PRF-17 to PRF-25 and PRF-31 to PRF-33 (M6-S6-T04, M6-S6-T06, M6-S6-T11, M6-S6-T12, M6-S6-T14).
- D4: The capacity of PRF-26 to PRF-30 and PRF-38 to PRF-40 holds with the scripted harness (M6-S6-T04, M6-S6-T08, M6-S6-T09, M6-S6-T13).

## Tasks

### M6-S6-T01 Write a measurement record for one limit

- Size: medium
- Depends on: none
- Implements: PRF-2, PRF-37
- Read: docs/specs/quality/performance.md section 4.2 and section 5 "The limits" with tables 2 and 3
- Files: create `src/shared/performance-limits.ts`; create `src/testing/measurement.ts`; create `src/testing/measurement.test.ts`; create `tests/perf/change-response.test.ts`; change `package.json` (scripts)

**Goal.** One performance test measures one value on a live controller and writes a measurement record. Each later test uses the same functions.

**Steps**
1. Create `src/shared/performance-limits.ts` with `type LimitId = "L-1" | ... | "L-17"` and `const LIMITS`, which gives for each row of table 2 `name`, `requirement`, `value`, `unit`, `kind` and an optional `remoteValue` (L-1 and L-6).
2. `kind` is `"operations"` for L-1, L-3, L-5 and L-6, `"minimum"` for L-17 and `"each"` for all other limits.
3. In `src/testing/measurement.ts`, export `readMachine(): Machine` with `processors`, `memoryMiB`, `solidStateDisk`, `system` and `reference`. `reference` is `"machine"` for 4 processors and 8 GiB, `"host"` for 8 processors and 32 GiB (each memory value plus or minus 10 percent, with a solid-state disk), else `"none"`.
4. Export `judge(limit: LimitId, values: number[], machine: Machine, remote?: boolean): Verdict`. The permitted value is the limit on a reference machine or host, and two times the limit on each other machine. For `minimum`, divide by two.
5. For `operations`, `judge` fails if more than 5 of each 100 values exceed the permitted value. For `each`, one value above it fails.
6. Export `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): MeasurementRecord`. It writes `<MINDHEAD_PERF_RECORDS or dist/perf>/<limit>-<case>.json` with the value (the 95th of each 100 for `operations`, else the worst), the limit, the permitted value, `PRODUCT_VERSION`, the git revision, the date, the machine, `complete` and the verdict. It then throws an `Error` that names the limit and both values if the verdict is a fail.
7. Export `sampleCount(full: number): number`. It returns `full`, or one twentieth of it and a minimum of 3 if `MINDHEAD_PERF_SHORT` is `1`. Such a record has `complete: false`.
8. Add the scripts `"test:perf": "bun test tests/perf"` and `"test:perf:change": "bun test tests/perf/change-"`. In `change-response.test.ts`, start `mindhead serve` on a temporary `MINDHEAD_HOME`, send 100 `state` calls and record L-3 with the case `empty`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-37: five slow operations of 100 pass and six fail` | `src/testing/measurement.test.ts` | `judge("L-3", ...)` on a reference machine passes for 95 values of 50 and 5 of 150, and fails for 94 and 6. |
| `PRF-37: one value above an each limit fails` | same | `judge("L-4", ...)` fails for 99 values of 10 and one of 51. |
| `PRF-2: a record has the value, the limit, the version, the date and the machine` | same | The JSON file of `recordMeasurement` has each field of step 6, also when the function throws because of the verdict. |
| `PRF-2: a short run is marked as not complete` | same | With `MINDHEAD_PERF_SHORT=1`, `sampleCount(100)` is 5 and `sampleCount(20)` is 3. |
| `PRF-2: the response time of an empty controller has a record` | `tests/perf/change-response.test.ts` | After 100 `state` calls, `dist/perf/L-3-empty.json` exists with a verdict of pass. |

**Acceptance**

```sh
bun test src/testing/measurement.test.ts
bun test tests/perf/change-response.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/shared/performance-limits.ts` is the only file with the 17 values, and each one has its requirement.
- [ ] `judge` reads no file and no clock.

**Out of scope.** The reference workload (T02) and the job of the build service (T07).

**Common mistakes.** Do not raise a limit for a slow machine. `judge` already permits two times the limit there, and the record tells it.

### M6-S6-T02 Make the reference workload

- Size: medium
- Depends on: M6-S6-T01
- Implements: PRF-1
- Read: docs/specs/quality/performance.md section 4.1 with table 1; docs/build/conventions.md section 6.5
- Files: create `src/testing/reference-workload/values.ts`; create `src/testing/reference-workload/engine.ts`; create `src/testing/reference-workload/supervisor.ts`; create `src/testing/reference-workload/ssh.ts`; create `src/testing/reference-workload/start.ts`; create `src/testing/reference-workload/start.test.ts`

**Goal.** One function starts a real controller process with the workload of table 1 on stand-ins, so that all performance tests use the same conditions.

**Steps**
1. In `values.ts`, export `REFERENCE_WORKLOAD` with each value of table 1: 60 workspaces with 40 `running`, 240 tasks, 2 windows, 4 hosts with 10 `running` workspaces each, 50 ms delay, 25 changes in each second for 60 seconds, 1 MiB of output in each second for 10 seconds, and the three counts of the aged store.
2. `engine.ts` is the test engine: a program that acts as `podman`. It answers version, info, container list, inspect and free memory from the JSON file that `MINDHEAD_WORKLOAD_FILE` names. For the link command (`exec -i`) it starts `supervisor.ts`.
3. `supervisor.ts` is the test supervisor. It answers `hello` after `helloDelayMs`, sends agent status changes, echoes terminal input and writes terminal output on command. It uses the frame functions of `src/shared/` (find them with `bun run trace TRN-37`).
4. `ssh.ts` acts as `ssh`. It starts the remote command on this machine with the host number in its environment, and delays the bytes of each direction by 25 ms. It answers each control command of a shared connection with exit code 0.
5. In `start.ts`, export `startReferenceWorkload(options: { aged?: boolean; silentHost?: number; helloDelayMs?: number; hosts?: number }): Promise<Outcome<Workload, "start_failed">>`. It writes the records through the store module of the controller, puts the three programs first in `PATH`, and starts `bun src/cli/main.ts serve --port 0`.
6. `Workload` has `address`, `token: Secret`, `controllerPid`, `openWindow()` (a state connection and one terminal connection), `runChanges(seconds)`, `runTerminalOutput()` and `stop()`. Wait for 40 `running` workspaces before you return `success`; after 60 seconds return `unknown("timeout", ...)`.
7. Run `bun run trace CLS-38`. If its test has a workload of its own, change that test to import `values.ts` and `startReferenceWorkload`, and delete the second form.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-1: the workload has each value of table 1` | `src/testing/reference-workload/start.test.ts` | The `state` answer has 60 workspaces with 40 `running`, 240 tasks and 4 hosts. Each host has 10 `running` workspaces. |
| `PRF-1: 25 changes in each second arrive` | same | `runChanges(2)` gives 50 updates of one record at one window. |
| `PRF-1: a remote host has a delay of 50 milliseconds` | same | One link message to a remote host and its answer need at least 50 ms. To the local host they need less. |
| `PRF-1: each performance test uses the one workload` | same | No file in `tests/perf/` contains a number of workspaces, tasks or hosts of its own: each one that starts a workload imports `reference-workload/`. |

**Acceptance**

```sh
bun test src/testing/reference-workload/start.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No program of the workload contacts an engine or an SSH server.
- [ ] `stop()` ends the controller and each test supervisor.

**Common mistakes.** Do not write records with SQL. Use the store module, or a changed schema breaks the workload without a message.

### M6-S6-T03 Measure the response, block and write times

- Size: medium
- Depends on: M6-S6-T02
- Implements: PRF-9, PRF-10, PRF-15
- Read: docs/specs/quality/performance.md section 4.3
- Files: create `src/testing/block-meter.ts`; change `src/testing/reference-workload/start.ts`; change `tests/perf/change-response.test.ts`; create `tests/perf/change-block.test.ts`; change the controller module that a failed measurement shows

**Goal.** Three values under the reference workload have records, and the controller holds their limits.

**Steps**
1. In `src/testing/block-meter.ts`, start an interval of 5 ms when the file loads. Keep each time between two runs that is more than 15 ms, minus the 5 ms. Write the list to the file of `MINDHEAD_BLOCK_LOG` one time in each second and at the exit.
2. In `start.ts`, start the controller with `bun --preload src/testing/block-meter.ts` and add `blockTimes(): Promise<number[]>` to `Workload`.
3. In `change-response.test.ts`, run the workload with 2 windows, `runChanges(60)` and `runTerminalOutput()`. Send 1000 read calls during it: 500 `state` and 500 `file.list` for one workspace on the local host. Record L-3 with the case `workload`.
4. In `change-block.test.ts`, do the same run and record L-4 with each block time.
5. For PRF-15, read the 1500 changes back from the store after the run. Read the write times from the controller (find the measurement of STO-28 with `bun run trace STO-28`) and compare each one with the write time limit of Store.
6. If a value is above its limit, find the slow step with `bun --cpu-prof`, and divide it into steps or send only the changed records. Change the controller and not the test.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-9: reads under the workload obey the response limit` | `tests/perf/change-response.test.ts` | 1000 response times give a record for L-3 with a verdict of pass. The test of T01 stays in the file. |
| `PRF-2: the response time of an empty controller has a record` | same | The test of T01, unchanged. |
| `PRF-10: each block time is below the block limit` | `tests/perf/change-block.test.ts` | The list of `blockTimes()` gives a record for L-4 with a verdict of pass. |
| `PRF-15: the store has all 1500 changes in time` | same | The store has the last value of each change, no write failed, and each write time is below the write time limit. |

**Acceptance**

```sh
bun test tests/perf/change-response.test.ts
bun test tests/perf/change-block.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The block meter is in `src/testing/` only, and the product does not load it.
- [ ] A comment in the block meter says why it also counts writes: STO-28 limits them to 10 ms.

**Common mistakes.** A run without a list of block times is a failed measurement, not a value of 0.

### M6-S6-T04 Hold the limits with a silent host and more clients

- Size: medium
- Depends on: M6-S6-T03
- Implements: PRF-11, PRF-19, PRF-20, PRF-27
- Read: docs/specs/quality/performance.md section 4.6; docs/specs/hosts/hosts.md section 5 (HST-46)
- Files: create `tests/perf/machine-hosts.test.ts`; create `tests/perf/machine-clients.test.ts`; change the module in `src/server/` that accepts state connections (`bun run trace API-32` names its test); create `src/server/client-limit.test.ts`

**Goal.** One host that does not answer and more windows do not slow the controller, and the 17th state connection gets a clear refusal.

**Steps**
1. In the server module, count the state connections. If a new one exceeds `LIMITS["L-9"].value` (16, PRF-20), refuse it with an error that has the number 16 and the next step "Close a window". The other connections stay open.
2. Count a connection until its close event. A refused connection does not count.
3. In `machine-hosts.test.ts`, start the workload with `silentHost: 2`: the test engine of that host answers no command. Measure as in PRF-9 and PRF-10 with requests about the three other hosts. Record L-3 and L-4 with the case `silent-host`.
4. In the same file, start the workload with `hosts: 10`, where 9 hosts give no answer. Read the time of the last host check of host 10 from the state. Make sure that a new one arrives in each check interval of 45 seconds, for 3 intervals. Record L-15 with the value 10.
5. In `machine-clients.test.ts`, open 8 state connections, send 1000 read calls during `runChanges(60)` and record L-3 with the case `8-clients`. Then open connections up to 16 and record L-9 with the number that the server accepted.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-20: the server refuses the 17th state connection with the limit` | `src/server/client-limit.test.ts` | 16 connections open. The next one gets a refusal that contains `16`. A message still arrives at each of the 16. |
| `PRF-20: a closed connection makes a place` | same | After one of 16 connections closes, a new one opens. |
| `PRF-11: a silent host does not slow the other hosts` | `tests/perf/machine-hosts.test.ts` | L-3 and L-4 have a verdict of pass with one silent host. |
| `PRF-27: the check of the tenth host occurs in each interval` | same | With 9 silent hosts, three successive checks of the last host are at most 45 seconds apart, plus the time of one check. |
| `PRF-19: eight state connections keep the response limit` | `tests/perf/machine-clients.test.ts` | L-3 has a verdict of pass with 8 state connections. |

**Acceptance**

```sh
bun test src/server/client-limit.test.ts
bun test tests/perf/machine-hosts.test.ts
bun test tests/perf/machine-clients.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The limit 16 comes from `src/shared/performance-limits.ts`.
- [ ] The state of the silent host is not `stopped` and its workspaces are not absent during the test.

### M6-S6-T05 Measure the start of the controller with the aged store

- Size: medium
- Depends on: M6-S6-T03
- Implements: PRF-12, PRF-13, PRF-16
- Read: docs/specs/quality/performance.md section 5 "Response of the controller" and "Store"
- Files: change `src/testing/reference-workload/start.ts`; create `tests/perf/change-controller-start.test.ts`; create `tests/perf/machine-aged-store.test.ts`; change the start sequence of the controller in `src/controller/components/`

**Goal.** The server answers soon after the start of its process, also with years of records and with no link.

**Steps**
1. In `start.ts`, make `aged: true` add the removal records of 1000 workspaces, 100000 messages and 10000 ended tasks. Write them in transactions of 1000 records and keep the store file for the other tests of the run.
2. Export `measureControllerStart(home: string): Promise<Outcome<number, "start_failed">>`. It starts the process, repeats `POST /api/state` every 10 ms until the first answer with `result`, and returns the time from the start of the process. After 30 seconds it returns `unknown("timeout", ...)`.
3. In `change-controller-start.test.ts`, call it `sampleCount(100)` times and record L-5.
4. If the value is above the limit, make the controller load the records of ended tasks and removed workspaces only on demand, and open the links after the server listens.
5. For PRF-13, start the workload with `helloDelayMs: 20000`. Until a supervisor answers, the state shows its workspace as `unreachable` and not as `stopped`.
6. In `machine-aged-store.test.ts`, do the measurements of PRF-9 and PRF-10 with `aged: true` and record L-3 and L-4 with the case `aged`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-12: the first answer comes in the controller start limit` | `tests/perf/change-controller-start.test.ts` | The record for L-5 has a verdict of pass with the aged store. |
| `PRF-13: the server answers before the first link` | same | With a `hello` delay of 20 seconds, a `state` call gets its answer before the first `hello` answer. |
| `PRF-16: the aged store keeps the response and block limits` | `tests/perf/machine-aged-store.test.ts` | L-3 and L-4 with the case `aged` have a verdict of pass. |

**Acceptance**

```sh
MINDHEAD_PERF_SHORT=1 bun test tests/perf/change-controller-start.test.ts
bun test tests/perf/machine-aged-store.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No step of the controller start waits for a link before the server listens.
- [ ] A workspace without an answer of its supervisor is never `stopped` in the first state.

**Common mistakes.** Do not start the measurement after the process prints a line. The time starts when the process starts.

### M6-S6-T06 Measure the full state and the update of one change

- Size: small
- Depends on: M6-S6-T03
- Implements: PRF-17, PRF-18
- Read: docs/specs/quality/performance.md section 4.4
- Files: create `tests/perf/change-state-size.test.ts`; change the module in `src/server/` that makes the updates (`bun run trace CLS-2` names its test)

**Goal.** The two sizes of the state traffic have records and hold their limits.

**Steps**
1. Start the reference workload and open one state connection for each of the 2 windows. Count the bytes of the text of each message before compression.
2. Record L-7 with the size of the first message of type `state`.
3. Change the agent state of one workspace, then the status of one task. Record L-8 with the size of each of the two updates at each window.
4. If the full state is too large, send counts in the place of lists that a page asks for with a call (section "The state connection" of Server interface).
5. If an update is too large, send only the changed object and not its parent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-17: the full state of the workload is below 1 MiB` | `tests/perf/change-state-size.test.ts` | The record for L-7 has a verdict of pass. |
| `PRF-18: the update of one record is below 4096 bytes` | same | The updates of a workspace state and of a task status have records for L-8 with a verdict of pass at both windows. |

**Acceptance**

```sh
bun test tests/perf/change-state-size.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test counts bytes and not characters.
- [ ] The update of one workspace contains no other workspace.

### M6-S6-T07 Fail the automatic run above a limit

- Size: small
- Depends on: M6-S6-T03, M6-S6-T05, M6-S6-T06
- Implements: PRF-3, PRF-35, PRF-36
- Read: docs/specs/quality/performance.md section 4.2; docs/build/conventions.md section 9
- Files: change `.github/workflows/check.yml`; change `scripts/workflows.test.ts`; create `tests/perf/change-gate.test.ts`; change `src/testing/reference-workload/start.ts`

**Goal.** The build service measures five limits for each change, and a value above its permitted value stops the run with the name of the limit.

**Steps**
1. Add the job `perf` to `check.yml`: check out, install Bun by `.bun-version`, `bun install --frozen-lockfile`, `bun run test:perf:change`. The job `check` stays as it is.
2. Add the option `answerDelayMs` to `startReferenceWorkload`. It puts a stand-in relay before the server that delays each answer. The variable `MINDHEAD_WORKLOAD_ANSWER_DELAY_MS` sets the same value. The product gets no option for this.
3. In `change-gate.test.ts`, start `bun test tests/perf/change-response.test.ts` as a child process with `MINDHEAD_WORKLOAD_ANSWER_DELAY_MS=300` and a temporary `MINDHEAD_PERF_RECORDS`. Read the exit code and the output.
4. Make `recordMeasurement` print one line for each record: `<limit> <case>: <value> <unit>, permitted <value>, <pass or FAIL>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-3 PRF-36: a value of three times its limit fails the run` | `tests/perf/change-gate.test.ts` | The child process ends with an exit code that is not 0, and its output names `L-3`, the value and the permitted value. |
| `PRF-35: each change measures five limits` | `scripts/workflows.test.ts` | `check.yml` has a job with `bun run test:perf:change`, and the files `tests/perf/change-*.test.ts` record `L-3`, `L-4`, `L-5`, `L-7` and `L-8`. |

**Acceptance**

```sh
bun test tests/perf/change-gate.test.ts
bun test scripts/workflows.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `0 fail`, and the tests of the table and the earlier tests of the file pass; exit code 0.

**Done when**
- [ ] The delay is in `src/testing/` only.
- [ ] The workflow file has only `bun install` and `bun run` commands.

**Common mistakes.** Do not name a test file of the gate `change-response`: the child process must not start itself again.

### M6-S6-T08 Limit the running workspaces of a host

- Size: medium
- Depends on: M6-S6-T01
- Implements: PRF-28, PRF-29, PRF-30, PRF-39, PRF-40
- Read: docs/specs/quality/performance.md section 4.6; docs/specs/orchestration/supervision.md section 4 "The task queue"
- Files: create `src/controller/performance/workspace-maximum.ts`; create `src/controller/performance/workspace-maximum.test.ts`; change the host record in `src/shared/records/`; change the start of a workspace (`bun run trace LFC-10` names its test); change the task queue (`bun run trace SUP-16` names its test)

**Goal.** Each host has a workspace maximum. A start above it gets a refusal, and a task of an orchestrator waits.

**Steps**
1. Add the field `maxWorkspaces` to the host record, with the default `LIMITS["L-14"].value` (20). An older record without the field gets the default through a migration.
2. In `workspace-maximum.ts`, export `parseWorkspaceMaximum(value: number): Outcome<number, "out_of_range">`. It accepts the integers from 1 to 100 (PRF-39).
3. Export `placeOnHost(counted: Outcome<number>, maximum: number): Outcome<true, "host_full">`. `counted` is the number of `running` and `creating` workspaces of the host in the store. The message of `host_full` contains the maximum and the next step. An unknown count gives `unknown`.
4. Call `placeOnHost` before the first engine command of a start. Reserve the place in the same transaction that writes the intention, so that two starts cannot use one place.
5. In the task queue, a task whose host is full stays in the queue with the cause "The host has its maximum of <n> workspaces". It starts when a place comes free, and it uses no attempt of the start limit.
6. Make `host.update` accept `maxWorkspaces`, checked by `parseWorkspaceMaximum`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-28: a new host has the workspace maximum 20` | `src/controller/performance/workspace-maximum.test.ts` | A new host has `maxWorkspaces` 20. After `host.update` with 5, a read gives 5, also after a restart of the controller. |
| `PRF-39: the maximum accepts only 1 to 100` | same | 0 and 101 get a refusal that names the permitted values. 1 and 100 are stored. |
| `PRF-29: the third start on a full host gets a refusal` | same | With the maximum 2, the third start gives `failure` `host_full`. The message contains `2`, and the engine got no command for it. |
| `PRF-29: an unknown count refuses the start` | same | A count with the result `unknown` gives `unknown`, and no container is made. |
| `PRF-30: a task waits for a place` | same | With the maximum 2 and 3 tasks, the third task stays in the task queue with its cause and starts after one workspace stops. |
| `PRF-40: the total number of workspaces has no limit` | same | The controller accepts 201 workspaces in the state `stopped`. |

**Acceptance**

```sh
bun test src/controller/performance/workspace-maximum.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number 20 is in `src/shared/performance-limits.ts` only.
- [ ] A start that failed gives its place back.

**Out of scope.** The option `--max-workspaces` of `mindhead host set` (T13).

### M6-S6-T09 Show the progress, the wait and the memory of a start

- Size: medium
- Depends on: M6-S6-T08
- Implements: PRF-6, PRF-8, PRF-38
- Read: docs/specs/quality/performance.md section 4.5; docs/specs/hosts/hosts.md section 5 (HST-41 to HST-44)
- Files: create `src/controller/performance/start-notes.ts`; create `src/controller/performance/start-notes.test.ts`; change the progress of the workspace state in `src/shared/`; change the workspace list in `src/cli/`; change the workspace view in `src/window/navigation/` with its test

**Goal.** A person sees what a slow start does, why a start waits, and that a host has little memory.

**Steps**
1. Give the workspace state the field `progress`: `{ kind: "step"; step: string; since: number }` or `{ kind: "waits"; before: number }`. The controller writes it to the store at each step of the start.
2. In `start-notes.ts`, export `startNote(progress, now: number): Found<string>`. It gives "<step>, <n> seconds" when the start is older than 2 seconds, and "Waits for <n> other starts on this host" for a wait.
3. Show the text of `startNote` in `mindhead status`, `mindhead ls` and in the workspace row of the window. The window counts the seconds itself from `since`.
4. Export `memoryWarning(freeMiB: Outcome<number>): Found<string>`. Below `MEMORY_WARNING_MIB = 2048` (PRF-38) it gives a warning with the free memory. At 2048 or more, and for a value that is not known, it gives none (HST-43).
5. Before a start, read the load values of the host and send the warning to the client that asked. The start continues in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-6: a slow step shows its name and its time` | `src/controller/performance/start-notes.test.ts` | For a step that started 10 seconds ago, the text has the step and `10 seconds`. After 1 second there is no text. |
| `PRF-8: a start that waits shows the wait` | same | With 30 starts on one host of the test engine, each start that did not begin has a progress `waits`, and none shows a step. |
| `PRF-38: less than 2048 MiB gives a warning and the start continues` | same | 2000 MiB gives a warning, 2100 MiB none. Both starts reach `running`. |
| `PRF-38: unknown memory gives no warning and no refusal` | same | A load value with the result `unknown` starts the workspace without a warning. |
| `PRF-6 PRF-8: the window shows the step and the wait` | `src/window/navigation/start-progress.test.tsx` | With a state of a step and a state of a wait, the row has the step with its seconds, and the words of the wait. |
| `PRF-6 PRF-8: the CLI shows the step and the wait` | `src/controller/performance/start-notes.test.ts` | `mindhead ls` as a real process shows the same two texts. |

**Acceptance**

```sh
bun test src/controller/performance/start-notes.test.ts
bun test src/window/navigation/start-progress.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `startNote` and `memoryWarning` are the only sources of the texts.

**Common mistakes.** Do not show 0 MiB if the free memory is not known.

### M6-S6-T10 Measure the start time on a real engine

- Size: medium
- Depends on: M6-S6-T01, M6-S6-T09
- Implements: PRF-5, PRF-7
- Read: docs/specs/quality/performance.md section 4.5; docs/build/conventions.md section 6.4
- Files: create `src/testing/delay-relay.ts`; create `src/testing/delay-relay.test.ts`; create `tests/perf/host-start.test.ts`; change the start of a workspace in `src/controller/lifecycle/` if the value is above its limit

**Goal.** The start time and the time of 10 parallel starts have records for the local host and for a remote host.

**Steps**
1. Create `delay-relay.ts` with `startDelayRelay(target: { host: string; port: number }, delayMs: number): Promise<Outcome<{ port: number; close(): Promise<void> }, "not_reachable">>`. It carries TCP bytes and delays each direction by one half of `delayMs`, in order.
2. In `host-start.test.ts`, make a repository of 1000 files and 9 MiB, a project without a nested engine, and the images. The prompt of the scripted harness is `$ true`.
3. Measure one start from the `workspace.create` call to the first state in which the agent terminal accepts input. Remove the workspace after each measurement.
4. Do `sampleCount(100)` starts one after the other on the local host. Record L-1 with the case `local`.
5. Start the SSH test target with `scripts/e2e/sshd-start.sh`, put `startDelayRelay` with 50 ms before its port, add it as a host, and record L-1 with the case `remote` and `remote: true`.
6. Send 10 `workspace.create` calls at the same moment. Record L-2 with the time until the last agent terminal accepts input.
7. If a value is above its limit, print the time of each step from the progress of the workspace, and do the steps that do not depend on each other at the same time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-5: a relay delays a message and its answer by 50 ms` | `src/testing/delay-relay.test.ts` | An echo through the relay needs 50 ms or more and arrives complete and in order. |
| `PRF-5: a local start obeys the start time limit` | `tests/perf/host-start.test.ts` | The record of L-1 `local` has a verdict of pass. |
| `PRF-5: a remote start obeys the start time limit` | same | The record of L-1 `remote` has a verdict of pass against 10 seconds. |
| `PRF-7: ten parallel starts obey the parallel start limit` | same | The record of L-2 has a verdict of pass, and the 10 workspaces are `running`. |

**Acceptance**

```sh
bun test src/testing/delay-relay.test.ts
MINDHEAD_PERF_SHORT=1 bun test tests/perf/host-start.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The audit runs in each measured start.
- [ ] The test removes each workspace, network and volume that it made.

**Common mistakes.** Never omit or shorten the audit to reach the limit. The build of the images is before the measurement.

### M6-S6-T11 Measure a terminal and the rate during a transfer

- Size: medium
- Depends on: M6-S6-T10
- Implements: PRF-14, PRF-33
- Read: docs/specs/quality/performance.md section 5 "Response of the controller" and "Load without work"; docs/specs/hosts/transport.md section 5 (TRN-43 to TRN-49)
- Files: create `tests/perf/host-forward.test.ts`; change the forwarded connections in `src/controller/transport/` and `src/supervisor/` if a value is not in its limit

**Goal.** A large transfer on a forward keeps its rate and does not delay a typed character.

**Steps**
1. In a workspace on the local host, let the scripted harness start a TCP server that sends 1 GiB, and one that reads and counts bytes. Open a forward to each with the `port.open` call.
2. Measure the rate of 1 GiB in each direction. Record L-17 with the two values, in megabytes of 1000000 bytes in each second.
3. Open a terminal connection to a shell of the same workspace. During a transfer, send 100 different characters, one after the echo of the one before. Record L-6 with the case `local`: the time from the send to the binary message with the character.
4. Repeat the characters on the remote host behind `startDelayRelay` of `src/testing/delay-relay.ts` with 50 ms. Record L-6 with the case `remote` and `remote: true`.
5. If the terminal waits, give terminal frames priority over the frames of forwarded connections in the write queue of the link.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-33: a forward carries 30 megabytes in each second in each direction` | `tests/perf/host-forward.test.ts` | The record of L-17 has a verdict of pass, and the received bytes are exactly 1 GiB. |
| `PRF-14: a typed character shows in time during a local transfer` | same | The record of L-6 `local` has a verdict of pass. |
| `PRF-14: a typed character shows in time during a remote transfer` | same | The record of L-6 `remote` has a verdict of pass against 80 ms. |

**Acceptance**

```sh
bun test tests/perf/host-forward.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The transfer continues during each of the 100 characters.
- [ ] The order of the bytes of one connection does not change.

**Common mistakes.** Browser drawing is not in this value. Do not measure a transfer that ended before the first key.

### M6-S6-T12 Measure the memory and the idle load in a workspace

- Size: medium
- Depends on: M6-S6-T10
- Implements: PRF-23, PRF-25, PRF-32
- Read: docs/specs/quality/performance.md section 5 "Memory" and "Load without work"
- Files: create `src/testing/process-use.ts`; create `src/testing/process-use.test.ts`; create `tests/perf/host-workspace-use.test.ts`; change the terminals in `src/supervisor/` if a value is above its limit

**Goal.** The supervisor and the containers of Mindhead leave the memory and the processors of a host to the agents.

**Steps**
1. In `process-use.ts`, export `parseProcStatus(text: string): Outcome<{ rssKiB: number; peakKiB: number }, "bad_format">` (`VmRSS`, `VmHWM`) and `parseProcStat(text: string): Outcome<{ ticks: number }, "bad_format">` (fields 14 and 15; the process name can contain spaces).
2. In the perf test, start a workspace with a nested engine and a gate. Read `/proc/1/status` and the entry of the supervisor in the main container through `<engine> exec`.
3. Open 5 terminals and write 20 MiB of text in each one. Record L-11 with the peak memory of the supervisor process.
4. Start a second workspace whose scripted harness waits. After 5 minutes without work, read the memory of the gate and of the engine container from `<engine> stats --no-stream`. Record L-13 with their sum.
5. In the same 10 minutes, read the ticks of the supervisor at the start and at the end. The idle use must be below 1 percent of one processor (PRF-32). `MINDHEAD_PERF_SHORT=1` divides the times by 10.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-23: the reader of process data refuses a damaged text` | `src/testing/process-use.test.ts` | A name with spaces and brackets is read correctly. A text without `VmHWM` gives `failure` and not 0. |
| `PRF-23: the supervisor holds its memory limit` | `tests/perf/host-workspace-use.test.ts` | The record of L-11 has a verdict of pass after 100 MiB of output in 5 terminals. |
| `PRF-25: the gate and the engine container hold their memory limit` | same | The record of L-13 has a verdict of pass after the wait. |
| `PRF-32: a supervisor without work uses less than 1 percent` | same | The ticks of the interval divided by its time are below 1 percent of one processor. |

**Acceptance**

```sh
bun test src/testing/process-use.test.ts
MINDHEAD_PERF_SHORT=1 bun test tests/perf/host-workspace-use.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A value that the engine did not give fails the test.
- [ ] The supervisor keeps a limited part of the output of each terminal, not all of it.

**Common mistakes.** This wait is a measurement over real time. Use `systemClock.after`, and do not use a test clock here.

### M6-S6-T13 Measure the workspace capacity of one host

- Size: medium
- Depends on: M6-S6-T08, M6-S6-T10
- Implements: PRF-26, PRF-28
- Read: docs/specs/quality/performance.md section 4.6; docs/specs/hosts/transport.md section 5 (TRN-15 to TRN-20)
- Files: create `tests/perf/host-capacity.test.ts`; change the command `host set` in `src/cli/`; create `src/cli/host-maximum.test.ts`; change the module that a failed measurement shows

**Goal.** The controller holds its limits with 20 real workspaces on one host, and a person sets the maximum of a host with a command.

**Steps**
1. Accept `--max-workspaces <n>` in `mindhead host set`, send it with `host.update` as `maxWorkspaces`, and show the value in the list of hosts of `mindhead status`.
2. Start `sampleCount(20)` workspaces on the local host with the scripted harness. The prompt writes one line in each second: `$ while sleep 1; do date; done`.
3. Start the controller with `bun --preload src/testing/block-meter.ts` and `MINDHEAD_BLOCK_LOG`, as `src/testing/reference-workload/start.ts` does.
4. Send 1000 read calls, 500 `state` and 500 `file.list` for changing workspaces. Record L-3 and L-4 with the case `capacity`.
5. Record L-14 with the number of `running` workspaces for which the two verdicts were a pass.
6. Repeat the start of the workspaces and the calls on the SSH test target, with the case `capacity-remote`. More than 7 links must use more than one shared connection (TRN-18).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-28: host set changes the workspace maximum` | `src/cli/host-maximum.test.ts` | `mindhead host set <host> --max-workspaces 5` as a real process ends with 0, and `mindhead status` shows 5. The value 101 ends with 1 and names the permitted values. |
| `PRF-26: the controller holds its limits at the workspace capacity` | `tests/perf/host-capacity.test.ts` | With the number of `sampleCount(20)` workspaces, L-3 and L-4 have a verdict of pass, and each workspace is `running` at the end. |
| `PRF-26: a remote host holds the same capacity` | same | The same on the SSH test target. No link closed during the calls. |

**Acceptance**

```sh
bun test src/cli/host-maximum.test.ts
MINDHEAD_PERF_SHORT=1 bun test tests/perf/host-capacity.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The record of a short run has `complete: false` and the value 3.
- [ ] No workspace of the test stays on the host.

**Common mistakes.** A full run needs about 16 GiB of free memory. Do not lower the number 20 for a smaller machine: use the short run, whose record tells it.

### M6-S6-T14 Measure one hour of the workload

- Size: medium
- Depends on: M6-S6-T03
- Implements: PRF-21, PRF-22, PRF-24, PRF-31
- Read: docs/specs/quality/performance.md section 5 "Memory" and "Load without work"; docs/build/conventions.md section 6.6
- Files: create `tests/perf/long-controller.test.ts`; create `tests/perf/long-window.test.ts`; change `src/testing/process-use.ts`; change `src/testing/process-use.test.ts`

**Goal.** The memory of the controller and of the window stays limited during long use, and an idle controller uses little energy.

**Steps**
1. In `process-use.ts`, export `readProcessUse(pid: number): Promise<Outcome<{ rssKiB: number; peakKiB: number; ticks: number }, "no_process">>` from `/proc/<pid>/status` and `/proc/<pid>/stat`.
2. In `long-controller.test.ts`, start the reference workload with 2 windows. Repeat `runChanges(60)` for `sampleCount(60)` minutes. Read the memory of `controllerPid` after each minute.
3. Record L-10 with the peak. Compare the value after minute 5 (minute 1 in a short run) with the last value: the increase must be 10 percent or less.
4. Then send no changes for `sampleCount(10)` minutes, with the windows open. Record L-16 with the ticks of the controller as a percentage of one processor.
5. In `long-window.test.ts`, open the window in the browser of `src/testing/browser.ts` with one terminal. Repeat `runChanges(60)` and `runTerminalOutput()` each minute.
6. Get the process of the tab with the protocol command `SystemInfo.getProcessInfo` (type `renderer`) and record L-12 with its `VmRSS` after the last minute.
7. If a value increases, take a heap snapshot at two times and remove the reference that keeps old updates, terminals or messages.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-21: an absent process is a failure and not zero` | `src/testing/process-use.test.ts` | `readProcessUse` of an identifier without a process gives `failure` `no_process`. |
| `PRF-23: the reader of process data refuses a damaged text` | same | The test of T12, unchanged. |
| `PRF-21: the controller holds its memory limit` | `tests/perf/long-controller.test.ts` | The record of L-10 has a verdict of pass. |
| `PRF-22: the memory of the controller does not grow` | same | The last value is at most 10 percent above the value after minute 5. |
| `PRF-31: a controller without changes uses less than 5 percent` | same | The record of L-16 has a verdict of pass. |
| `PRF-24: the window holds its memory limit` | `tests/perf/long-window.test.ts` | The record of L-12 has a verdict of pass. |

**Acceptance**

```sh
bun test src/testing/process-use.test.ts
MINDHEAD_PERF_SHORT=1 bun test tests/perf/long-controller.test.ts
MINDHEAD_PERF_SHORT=1 bun test tests/perf/long-window.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each test sets its own time limit above its full run time.
- [ ] The two files ran one time without `MINDHEAD_PERF_SHORT`, or the last message of the session says that this is left for a person.

### M6-S6-T15 Report the measured values and add the demonstration

- Size: small
- Depends on: M6-S6-T04, M6-S6-T05, M6-S6-T06, M6-S6-T07, M6-S6-T11, M6-S6-T12, M6-S6-T13, M6-S6-T14
- Implements: PRF-4, PRF-34
- Read: docs/specs/quality/performance.md section 5 "Measurement"; docs/build/conventions.md section 8
- Files: create `scripts/perf-report.ts`; create `scripts/perf-report.test.ts`; create `scripts/dev/demo-m6-s6.ts`

**Goal.** One command shows the newest value of each limit and tells which limits have no complete record for a release.

**Steps**
1. In `scripts/perf-report.ts`, export `readRecords(directory: string): Outcome<MeasurementRecord[], "bad_record">`. A file that does not agree with the schema is a failure that names the file.
2. Export `newestValues(records): { limit: LimitId; value: Found<MeasurementRecord> }[]` with one entry for each of the 17 limits. For a limit with more than one case, take the worst value of the newest revision.
3. Export `renderLimitTable(values): string`: a table with the limit, its permitted value, the measured value, the date and the machine. A limit without a record has the text `not measured`. The status page uses this function.
4. Export `releaseGaps(records, version: string): string[]`. It names each limit without a record that has `complete: true`, the version, a verdict of pass, and a machine with `reference` `machine` or `host`.
5. The main part prints the table for `dist/perf` or the directory of its argument. With `--release` it prints the gaps and exits with 1 if there is one.
6. Create `scripts/dev/demo-m6-s6.ts`. Step 1 starts the reference workload and prints its counts. Step 2 runs `bun run test:perf:change` and prints the five values. Step 3 opens 17 state connections and prints the refusal. Step 4 runs one measurement with an answer delay of 300 ms and prints its fail line. Step 5 prints the table of `scripts/perf-report.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-4: the table has the newest value and date of each limit` | `scripts/perf-report.test.ts` | Two records for L-3 with different dates give one row with the newer value. The table has 17 rows, and a limit without a record says `not measured`. |
| `PRF-34: a release needs complete records of a reference machine` | same | `releaseGaps` names a limit with a short run, one with the machine `none`, one with a failed verdict and one without a record. |
| `PRF-34: a damaged record is not a missing value` | same | A file with invalid JSON gives `failure` `bad_record` with its name, and the command exits with 1. |

**Acceptance**

```sh
bun test scripts/perf-report.test.ts
bun scripts/dev/demo-m6-s6.ts
bun run check
```

Expected: `3 pass`, `0 fail`; five lines `STEP <n> OK` and the last line `M6-S6 DEMO PASSED`; exit code 0.

**Done when**
- [ ] `renderLimitTable` is exported for the status page.
- [ ] The demonstration leaves no process and no directory.

**Out of scope.** The status page (M6-S8) and the check of the release (M6-S9).

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| PRF-4 | The status page shows the newest value and its date for each limit. This sprint makes the table, and the page does not exist yet. | M6-S8 |
| PRF-34 | The release check refuses a release if a limit has no complete record from a reference machine or reference host. | M6-S9 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| PRF-34 | A person runs `bun run test:perf` on a reference machine and a reference host before each release. The command `bun scripts/perf-report.ts --release` then shows that each limit has a complete record. |
| PRF-35 | A person pushes a change to the build service and reads five values in the output of the job `perf`. The unit test of M6-S6-T07 shows only the contents of the workflow file. |

## Sprint check

```sh
bun run check
bun run test:e2e
bun run test:perf:change
MINDHEAD_PERF_SHORT=1 bun run test:perf
bun run trace M6-S6
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.
A run of `bun run test:perf` without `MINDHEAD_PERF_SHORT` needs some hours. A person does it before the milestone demonstration.

## Demonstration

```sh
bun scripts/dev/demo-m6-s6.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows the measured values of L-3, L-4, L-5, L-7 and L-8 next to their limits. Step 4 names the limit L-3 as above its limit. The last line is `M6-S6 DEMO PASSED`.
