# M6-S6 Performance

Milestone: M6 release
Sprint: M6-S6
Depends on: M6-S5
Requirements: PRF 1-40
Specifications: docs/specs/quality/performance.md
Tasks: 24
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

A card that measures changes no product file. If a verdict is `fail`, the product needs a change that the card does not know: the executor writes a question with the measured value.

## Deliveries

- D1: `bun run test:perf` measures each limit of table 2 of Performance by the method of PRF-1 to PRF-4 and PRF-34 to PRF-37 (M6-S6-T01, M6-S6-T01b, M6-S6-T01c, M6-S6-T02, M6-S6-T02b, M6-S6-T07, M6-S6-T15).
- D2: The start of a workspace, the response of the controller and the store hold PRF-5 to PRF-16 (M6-S6-T03, M6-S6-T04b, M6-S6-T05, M6-S6-T09, M6-S6-T09b, M6-S6-T09c, M6-S6-T10, M6-S6-T10b, M6-S6-T11).
- D3: The state traffic, the memory and the load without work hold PRF-17 to PRF-25 and PRF-31 to PRF-33 (M6-S6-T02b, M6-S6-T04, M6-S6-T04b, M6-S6-T06, M6-S6-T11, M6-S6-T12, M6-S6-T14, M6-S6-T14b).
- D4: The capacity of PRF-26 to PRF-30 and PRF-38 to PRF-40 holds with the scripted harness (M6-S6-T04b, M6-S6-T08, M6-S6-T08b, M6-S6-T09, M6-S6-T13).

## Tasks

### M6-S6-T01 Write a measurement record for one limit

- Size: medium
- Depends on: none
- Implements: PRF-2, PRF-37
- Read: docs/specs/quality/performance.md section 4.2 and section 5 "The limits" with tables 2 and 3
- Files: create `src/shared/performance-limits.ts`; create `src/testing/measurement.ts`; create `src/testing/measurement.test.ts`
- Gives:
  - `LimitId` in `src/shared/performance-limits.ts`: `type LimitId = "L-1" | "L-2" | "L-3" | "L-4" | "L-5" | "L-6" | "L-7" | "L-8" | "L-9" | "L-10" | "L-11" | "L-12" | "L-13" | "L-14" | "L-15" | "L-16" | "L-17"`
  - `LIMITS` in `src/shared/performance-limits.ts`: `const LIMITS: Record<LimitId, { name: string; requirement: string; value: number; remoteValue?: number; unit: string; kind: "operations" | "each" | "minimum" }>`
  - `Machine` in `src/testing/measurement.ts`: `type Machine = { processors: number; memoryMiB: number; solidStateDisk: boolean; system: string; reference: "machine" | "host" | "none" }`
  - `MeasurementRecord` in `src/testing/measurement.ts`: `type MeasurementRecord = { limit: LimitId; case: string; value: number; limitValue: number; permitted: number; unit: string; version: string; revision: string; at: string; machine: Machine; complete: boolean; verdict: "pass" | "fail" }`
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>`
  - `measurementRecordSchema` in `src/testing/measurement.ts`: `const measurementRecordSchema: z.ZodType<MeasurementRecord>`
  - `sampleCount` in `src/testing/measurement.ts`: `sampleCount(full: number): number`
  - `isShortRun` in `src/testing/measurement.ts`: `isShortRun(): boolean`
- Uses:
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** One function turns measured values into a verdict and a record on disk. Each performance test uses it.

**Steps**
1. In `performance-limits.ts`, write `LIMITS` with the 17 rows of table 2: the name, the requirement, the value and the unit (`ms`, `bytes`, `connections`, `MiB`, `workspaces`, `hosts`, `percent`, `MB/s`). `remoteValue` is 10000 for L-1 and 80 for L-6. L-1 is 5000 ms, L-2 is 30000 ms, L-5 is 3000 ms, L-7 is 1048576 bytes.
2. `kind` is `operations` for L-1, L-3, L-5 and L-6, `minimum` for L-9, L-14, L-15 and L-17, and `each` for all other limits.
3. In `measurement.ts`, write the local function `readMachine(): Promise<Machine>`. `processors` and `memoryMiB` come from `node:os`. `solidStateDisk` is `true` if a file `/sys/block/<disk>/queue/rotational` has the text `0`, for a disk whose name does not start with `loop` or `zram`.
   `reference` is `machine` for 4 processors and 8192 MiB, `host` for 8 processors and 32768 MiB, else `none`. Each memory value permits 10 percent more or less, and the disk must be a solid-state disk.
4. Write `judge(limit, values, reference, remote)`, exported for the test only. The permitted value is the limit (`remoteValue` if `remote`) for the reference `machine` or `host`, else two times the limit. For `minimum` it is the limit, or one half of it.
5. `judge` gives `fail` for `operations` if more than 5 percent of the values are above the permitted value, for `each` if one value is above it, and for `minimum` if one value is below it. An empty list of values gives `fail`.
6. `recordMeasurement` writes `<directory>/<limit>-<case>.json`. The directory is `MINDHEAD_PERF_RECORDS`, or `dist/perf`. `value` is the 95th of each 100 values in rising sequence for `operations`, the smallest for `minimum`, else the largest. `revision` is the output of `git rev-parse HEAD`, or `not known`. `at` is an ISO 8601 text.
7. After the write, print `<limit> <case>: <value> <unit>, permitted <permitted>, <pass or FAIL>`. For the verdict `fail`, throw `new Error` with the same line. The record stays.
8. `isShortRun` is `true` if `MINDHEAD_PERF_SHORT` is `1`. `sampleCount` returns `full`, or in a short run one twentieth of it, rounded up, and a minimum of 3. In a short run, `recordMeasurement` writes `complete: false` for each input.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-37: five slow operations of 100 pass and six fail` | `src/testing/measurement.test.ts` | `judge("L-3", values, "machine", false)` gives `pass` for 95 values of 50 and 5 of 150, and `fail` for 94 values of 50 and 6 of 150. |
| `PRF-37: one value above an each limit fails` | same | `judge("L-4", values, "machine", false)` gives `fail` for 99 values of 10 and one of 51, and `pass` for 100 values of 50. |
| `PRF-2: a record has the value, the limit, the version, the date and the machine` | same | With `MINDHEAD_PERF_RECORDS` set to a temporary directory, `recordMeasurement` for L-4 with the values 10 and 1000 throws an error that contains `L-4 block: 1000 ms` and `FAIL`. The file `L-4-block.json` agrees with `measurementRecordSchema`, and its `version` is `PRODUCT_VERSION`. |
| `PRF-2: a short run is marked as not complete` | same | With `MINDHEAD_PERF_SHORT=1`, `sampleCount(100)` is 5, `sampleCount(20)` is 3, and a record of the input `complete: true` has `complete: false`. |

**Acceptance**

```sh
bun test src/testing/measurement.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/shared/performance-limits.ts` is the only file with the 17 values, and each row has its requirement.
- [ ] `judge` reads no file and no clock.

**Out of scope.** The first performance test (M6-S6-T01b).

**Common mistakes.** Do not raise a limit for a slow machine. `judge` already permits two times the limit there, and the record has the machine.

### M6-S6-T01b Measure the response of an empty controller

- Size: small
- Depends on: M6-S6-T01
- Implements: none
- Secondary: PRF-2
- Read: docs/specs/quality/performance.md section 4.2; docs/build/conventions.md section 6.2
- Files: create `src/testing/serve-process.ts`; create `tests/perf/change-response.test.ts`; change `package.json` (scripts `test:perf` and `test:perf:change`)
- Gives:
  - `ServeProcess` in `src/testing/serve-process.ts`: `type ServeProcess = { pid: number; spawnedAt: number; address: string; token: Secret; client: ApiClient; stop(): Promise<void> }`
  - `startMeasuredServe` in `src/testing/serve-process.ts`: `startMeasuredServe(options: { home: string; env?: Record<string, string>; preload?: string }): Promise<Outcome<ServeProcess, "start_failed">>`
  - `tests/perf/change-response.test.ts`: `bun test tests/perf/change-response.test.ts`
- Uses:
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>` (M6-S6-T01)
  - `sampleCount` in `src/testing/measurement.ts`: `sampleCount(full: number): number` (M6-S6-T01)
  - `readConnection` in `src/cli/server-connection.ts`: `readConnection(directories: MindheadDirectories): Promise<Outcome<Found<ServerConnection>, "contact-file-not-readable">>` (M3-S2-T02)
  - `ServerConnection` in `src/cli/api-client.ts`: `type ServerConnection = { address: string; token: Secret }` (M3-S1-T09)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }>; demo?: boolean } // demo: the answer of /api/hello, absent before the first call` (M6-S3-T15b)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** A test starts the real `mindhead serve` in a process of its own, and the first performance test records its response time.

**Steps**
1. In `serve-process.ts`, make `startMeasuredServe` run `bun [--preload <preload>] src/cli/main.ts serve --port 0` with `Bun.spawn`, with `MINDHEAD_HOME=<home>` and `env` added to the present environment. `spawnedAt` is `performance.now()` immediately before the spawn.
2. Read the contact file with `readConnection(resolveDirectories({ MINDHEAD_HOME: home }, home, "/tmp", process.getuid()))` every 10 ms until it has an address and `GET <address>/health` answers with the status 200.
3. If the process ends first, give `failure("start_failed", <its standard error>)`. After 30 seconds, end the process and give `unknown("timeout", ...)`. The wait measures real time: write this as a comment (conventions section 6.2).
4. `client` is `createApiClient(connection, systemIdSource, systemClock)`. `stop` sends `SIGTERM`, waits for the end, and sends `SIGKILL` after 5 seconds.
5. In `package.json`, add `"test:perf": "bun test tests/perf"` and `"test:perf:change": "bun test tests/perf/change-"`.
6. In `change-response.test.ts`, start one server on a temporary home. Send `sampleCount(100)` calls `client.call("state", {})` one after the other, measure each one with `performance.now()`, and call `recordMeasurement({ limit: "L-3", case: "empty", values, complete: true })`. Each call must give `success`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-2: the response time of an empty controller has a record` | `tests/perf/change-response.test.ts` | `recordMeasurement` of step 6 does not throw, and the record has the limit `L-3`, the case `empty` and the verdict `pass`. |

**Acceptance**

```sh
bun test tests/perf/change-response.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No process of the test runs after it, also when an assertion fails.
- [ ] `bun run test` does not start the files of `tests/perf/`.

**Common mistakes.** Do not call `startMeasuredServe` two times for one home at the same time: the store permits one process.

### M6-S6-T01c Prepare the stand-ins and the records of the workload

- Size: medium
- Depends on: M6-S6-T01b
- Implements: none
- Read: docs/build/conventions.md section 6.5; docs/specs/quality/performance.md section 4.1 with table 1
- Files: change `src/testing/fake-engine/fake-engine.ts`; change `src/testing/fake-engine/main.ts`; change `src/testing/fake-ssh.ts`; create `src/testing/reference-workload/values.ts`; create `src/testing/reference-workload/records.ts`; create `src/testing/reference-workload/records.test.ts`; change `src/testing/fake-engine/fake-engine.test.ts`; change `src/testing/fake-ssh.test.ts`
- Gives:
  - `FakeAnswer` in `src/testing/fake-engine/fake-engine.ts`: `type FakeAnswer = { stdout?: string; stderr?: string; exitCode?: number; hang?: true; cutStdoutAt?: number; run?: string[] }`
  - `SshRule` in `src/testing/fake-ssh.ts`: `type SshRule = { target?: string; answer: { stdout: string; exitCode: number } | { refuse: true } | { hang: true } | { run: true; env: Record<string, string>; delayMs: number } }`
  - `REFERENCE_WORKLOAD` in `src/testing/reference-workload/values.ts`: `const REFERENCE_WORKLOAD: { workspaces: 60; running: 40; tasks: 240; projects: 10; hosts: 4; runningOnEachHost: 10; remoteDelayMs: 50; changesEachSecond: 25; changeSeconds: 60; outputBytesEachSecond: 1048576; outputSeconds: 10; aged: { removals: 1000; messages: 100000; tasks: 10000 } }`
  - `writeWorkloadRecords` in `src/testing/reference-workload/records.ts`: `writeWorkloadRecords(home: string, options: { hosts: number; aged: boolean }): Promise<Outcome<{ workspaceIds: string[]; hostIds: string[]; projectId: string }, string>>`
  - `FakeSsh` in `src/testing/fake-ssh.ts`: `type FakeSsh = { directory: string; lines(): string[][]; setAction(a: FakeSshAction, times?: number): void; setRules(rules: SshRule[]): void; remove(): Promise<void> }`
  - `FakeSshAction` in `src/testing/fake-ssh.ts`: `type FakeSshAction = { kind: "answer"; stdout: string; exitCode: number } | { kind: "refuse"; stderr: string } | { kind: "hang" } | { kind: "ask"; question: string }`
- Uses:
  - `FakeRule` in `src/testing/fake-engine/fake-engine.ts`: `type FakeRule = { match: readonly string[]; times?: number; answer: FakeAnswer }` (M1-S1-T05)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)

**Goal.** The fake engine can answer a command with a program, and the fake ssh can run the remote command on this machine with a delay. One function writes the records of the reference workload. The next card joins the three.

**Steps**
1. Add `run?: string[]` to `FakeAnswer`. In `main.ts`, a rule with `run` starts this argument list with the standard input, output and error of the fake engine, and exits with its exit code. A signal `SIGTERM` goes to the program.
2. In `fake-ssh.ts`, name the parameter type of `setAction` `FakeSshAction`, and add `setRules`. The first rule whose `target` is that of the call, or that has none, applies; else the action of `setAction`. For the answer `{ run: true, env, delayMs }`, the program runs its last argument (the command line of the product) with `sh -c` and `env` added to its environment.
3. For this answer, it delays the bytes of the standard input and of the standard output each by one half of `delayMs`, in their sequence, with one queue for each direction. It exits with the exit code of the command.
4. With `run: true`, an argument list that has `-O` (a control command of a shared connection) exits with 0 and runs nothing.
5. In `values.ts`, write `REFERENCE_WORKLOAD` with the values of table 1 and a comment `PRF-1`.
6. In `records.ts`, open the store of `<home>/state` with `openStore` and write, in one `transact`: the hosts with `hostKind` (host 1 is `local` without `ssh`, the others have `ssh: { target: "w@host-<n>.test" }`, all have `engine: "podman"`), 10 projects with `projectKind`, 60 workspaces with `workspaceKind` and 240 tasks of the status `planned` with `taskKind`.
7. The first 40 workspaces have the state `running`, `agentStartMark: "started"` and `supervisorInstance: "ref-<n>"`, 10 on each of the first 4 hosts. The other 20 have the state `stopped`. Then close the store.
8. `aged: true` gives `failure("not_available", "The aged store comes with M6-S6-T05.")` in this card.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the fake engine runs a program as its answer` | `src/testing/fake-engine/fake-engine.test.ts` | With the rule `{ match: ["exec"], answer: { run: ["sh", "-c", "cat; exit 3"] } }` and the input `abc`, the output is `abc` and the exit code is 3. |
| `the fake ssh runs the command on this machine with a delay` | `src/testing/fake-ssh.test.ts` | With `env: { HOSTNO: "2" }` and `delayMs: 50`, the command `cat; echo $HOSTNO` with the input `abc` gives `abc2` and the exit code 0, and it needs 50 ms or more. |
| `the fake ssh accepts a control command` | same | An argument list with `-O check` exits with 0 and prints nothing. |
| `the records of the workload have the numbers of table 1` | `src/testing/reference-workload/records.test.ts` | After `writeWorkloadRecords(home, { hosts: 4, aged: false })` and a new open, the store has 4 hosts, 10 projects, 60 workspaces (40 `running`) and 240 tasks. |

**Acceptance**

```sh
bun test src/testing/fake-engine/fake-engine.test.ts src/testing/fake-ssh.test.ts
bun test src/testing/reference-workload/records.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The rules without `run` have the same effect as before.
- [ ] The second program does not shorten the delay for a large input.

### M6-S6-T02 Make the reference workload

- Size: medium
- Depends on: M6-S6-T01c
- Implements: PRF-1
- Read: docs/specs/quality/performance.md section 4.1 with table 1; docs/build/conventions.md section 6.5
- Files: create `src/testing/reference-workload/start.ts`; change `src/testing/reference-state.ts`; create `src/testing/reference-workload/start.test.ts`
- Gives:
  - `Workload` in `src/testing/reference-workload/start.ts`: `type Workload = { home: string; serve: ServeProcess; workspaceIds: string[]; hostIds: string[]; supervisors: Map<string, TestSupervisor>; stop(): Promise<void> }`
  - `startReferenceWorkload` in `src/testing/reference-workload/start.ts`: `startReferenceWorkload(options: { aged?: boolean; silentHost?: number; helloDelayMs?: number; hosts?: number }): Promise<Outcome<Workload, "start_failed">>`
- Uses:
  - `REFERENCE_WORKLOAD` in `src/testing/reference-workload/values.ts`: `const REFERENCE_WORKLOAD: { workspaces: 60; running: 40; tasks: 240; projects: 10; hosts: 4; runningOnEachHost: 10; remoteDelayMs: 50; changesEachSecond: 25; changeSeconds: 60; outputBytesEachSecond: 1048576; outputSeconds: 10; aged: { removals: 1000; messages: 100000; tasks: 10000 } }` (M6-S6-T01c)
  - `writeWorkloadRecords` in `src/testing/reference-workload/records.ts`: `writeWorkloadRecords(home: string, options: { hosts: number; aged: boolean }): Promise<Outcome<{ workspaceIds: string[]; hostIds: string[]; projectId: string }, string>>` (M6-S6-T01c)
  - `startMeasuredServe` in `src/testing/serve-process.ts`: `startMeasuredServe(options: { home: string; env?: Record<string, string>; preload?: string }): Promise<Outcome<ServeProcess, "start_failed">>` (M6-S6-T01b)
  - `ServeProcess` in `src/testing/serve-process.ts`: `type ServeProcess = { pid: number; spawnedAt: number; address: string; token: Secret; client: ApiClient; stop(): Promise<void> }` (M6-S6-T01b)
  - `FakeRule` in `src/testing/fake-engine/fake-engine.ts`: `type FakeRule = { match: readonly string[]; times?: number; answer: FakeAnswer }` (M1-S1-T05)
  - `FakeAnswer` in `src/testing/fake-engine/fake-engine.ts`: `type FakeAnswer = { stdout?: string; stderr?: string; exitCode?: number; hang?: true; cutStdoutAt?: number; run?: string[] }` (M6-S6-T01c)
  - `SshRule` in `src/testing/fake-ssh.ts`: `type SshRule = { target?: string; answer: { stdout: string; exitCode: number } | { refuse: true } | { hang: true } | { run: true; env: Record<string, string>; delayMs: number } }` (M6-S6-T01c)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `OwnershipRecord` in `src/shared/ownership.ts`: `type OwnershipRecord = { version: 1; controllerId: string; controllerName: string; revision: number; changedAt: number }` (M2-S9-T01)

**Goal.** One function starts the real controller process with the workload of table 1 on the existing stand-ins, so that all performance tests use the same conditions.

**Steps**
1. In `reference-state.ts`, take the numbers of workspaces, tasks, hosts, projects and changes from `REFERENCE_WORKLOAD`.
2. In `start.ts`, call `writeWorkloadRecords` for a new temporary home.
3. Start one test supervisor for each running workspace: `startTestSupervisor(defaultScript({ instance: "ref-<n>" }))`, with the answer `{ ok: { entries: [], cut: false } }` for the method `fs.list` in `answers`. With `helloDelayMs`, its first answer to `hello` is `{ afterMs: helloDelayMs, ok: <the answer of defaultScript> }`.
4. Make one fake engine for each host. Its rules answer `version`, `info`, `ps` and `container inspect` with the containers of its workspaces (the main container has the name `mindhead-<workspace id>`, the label `mindhead.managed=1`), `exec` with `/mindhead/owner/owner.json` with the `OwnershipRecord` of the store, and `exec -i <main container>` with `run: <argv of the test supervisor>`.
5. The `PATH` of the server has first a directory with a program `podman` that starts the fake engine of the host number in `HOSTNO` (1 without the variable), then the directory of the fake ssh. The rule of `setRules` for `w@host-<n>.test` is `{ run: true, env: { HOSTNO: "<n>" }, delayMs: 50 }`. For `silentHost: <n>` it is `{ hang: true }`.
6. Start the server with `startMeasuredServe({ home, env })`. Call `state` every 100 ms until 40 workspaces (30 with `silentHost`) have `shown: "running"`. With `helloDelayMs`, do not wait. After 60 seconds, stop all and give `unknown("timeout", <the first call of a fake engine that has no rule>)`.
7. `stop` ends the server, each test supervisor and each stand-in, and removes the temporary home. `hosts` above 4 is for PRF-27: the hosts above 4 have no workspace, each remote host other than the last one gives no answer (`{ hang: true }`), and the wait of step 6 is for the 10 workspaces of host 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-1: the workload has each value of table 1` | `src/testing/reference-workload/start.test.ts` | The `state` answer of one started workload has 60 objects `workspace`, 40 of them with `shown: "running"`, 240 objects `task` and 4 objects `host`. Each host has 10 running workspaces. |
| `PRF-1: a remote host has a delay of 50 milliseconds` | same | `file.list` with `{ id, path: "." }` for a workspace of host 2 needs 50 ms or more. The same call for a workspace of host 1 needs less than 50 ms. |
| `PRF-1: the workload leaves no process` | same | After `stop()`, the process `serve.pid` and the process of each test supervisor are absent from `/proc`, and `home` does not exist. |
| `PRF-1: each performance test uses the one workload` | same | No file of `tests/perf/` contains the texts `startTestServer(` or `startTestSupervisor(`. |

**Acceptance**

```sh
bun test src/testing/reference-workload/start.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The workload has no engine, supervisor or ssh program of its own: it uses `fake-engine`, `test-supervisor` and `fake-ssh`.
- [ ] The three first tests share one workload of a `beforeAll`.

**Out of scope.** The changes, the terminal output and the windows (M6-S6-T02b).

**Common mistakes.** Do not write records with SQL. Use the store module, or a changed schema breaks the workload without a message.

### M6-S6-T02b Make the changes, the terminal output and the windows of the workload

- Size: medium
- Depends on: M6-S6-T02
- Implements: none
- Secondary: PRF-1, CLS-38
- Read: docs/specs/quality/performance.md section 4.1 with table 1; docs/specs/window/client-state.md requirement CLS-38
- Files: create `src/testing/window-probe.ts`; create `src/testing/reference-workload/load.ts`; create `src/testing/reference-workload/load.test.ts`
- Gives:
  - `ProbeMessage` in `src/testing/window-probe.ts`: `type ProbeMessage = { at: number; bytes: number; message: ServerMessage }`
  - `WindowProbe` in `src/testing/window-probe.ts`: `type WindowProbe = { messages(): ProbeMessage[]; outputBytes(): number; type(text: string): void; waitForOutput(text: string, timeoutMs: number): Promise<Outcome<{ at: number }, "closed">>; closed(): { code: number; reason: string } | undefined; close(): Promise<void> }`
  - `openWindowProbe` in `src/testing/window-probe.ts`: `openWindowProbe(serve: ServeProcess, terminal?: { workspaceId: string; terminal: string }): Promise<Outcome<WindowProbe, "refused">>`
  - `runChanges` in `src/testing/reference-workload/load.ts`: `runChanges(workload: Workload, seconds: number): Promise<{ sent: number }>`
  - `runTerminalOutput` in `src/testing/reference-workload/load.ts`: `runTerminalOutput(workload: Workload, workspaceId: string, seconds: number): Promise<{ bytes: number }>`
- Uses:
  - `Workload` in `src/testing/reference-workload/start.ts`: `type Workload = { home: string; serve: ServeProcess; workspaceIds: string[]; hostIds: string[]; supervisors: Map<string, TestSupervisor>; stop(): Promise<void> }` (M6-S6-T02)
  - `startReferenceWorkload` in `src/testing/reference-workload/start.ts`: `startReferenceWorkload(options: { aged?: boolean; silentHost?: number; helloDelayMs?: number; hosts?: number }): Promise<Outcome<Workload, "start_failed">>` (M6-S6-T02)
  - `REFERENCE_WORKLOAD` in `src/testing/reference-workload/values.ts`: `const REFERENCE_WORKLOAD: { workspaces: 60; running: 40; tasks: 240; projects: 10; hosts: 4; runningOnEachHost: 10; remoteDelayMs: 50; changesEachSecond: 25; changeSeconds: 60; outputBytesEachSecond: 1048576; outputSeconds: 10; aged: { removals: 1000; messages: 100000; tasks: 10000 } }` (M6-S6-T01c)
  - `ServeProcess` in `src/testing/serve-process.ts`: `type ServeProcess = { pid: number; spawnedAt: number; address: string; token: Secret; client: ApiClient; stop(): Promise<void> }` (M6-S6-T01b)
  - `ServerMessage` in `src/shared/api/state.ts`: `type ServerMessage = { type: "state"; revision: string; objects: StateObjects } | { type: "state"; from: string; revision: string; changes: StateObjectChange[] } | { type: "revision"; revision: string; recovery?: true } | { type: "announce"; text: string }` (M4-S1-T01c)
  - `TestSupervisor` in `src/testing/test-supervisor.ts`: `type TestSupervisor = { argv: string[]; received(): Promise<{ method: string; id: number; params: unknown }[]>; answers(): Promise<unknown[]>; send(step: ScriptedStep): Promise<void>; stop(): Promise<void> }` (M2-S5-T04)
  - `ScriptedStep` in `src/testing/test-supervisor.ts`: `type ScriptedStep = { request: string; params: unknown } | { event: string; data: unknown } | { raw: string } | { frame: { kind: number; channel: number; payload: string } }` (M2-S5-T04)
  - `TRAFFIC_LIMIT_BYTES` in `src/testing/reference-state.ts`: `const TRAFFIC_LIMIT_BYTES = 102400` (M4-S2-T11)
  - `encodeFrame` in `src/shared/link/frames.ts`: `encodeFrame(frame: Frame): Outcome<Uint8Array, "too_large">` (M2-S5-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** The workload changes 25 records in each second, writes 1 MiB of terminal output in each second, and a probe acts as a window that counts what it gets.

**Steps**
1. In `window-probe.ts`, open `ws://<address>/ws/events` with the two protocol names of the access check: `mindhead` and the token. Send `{ type: "follow", revision: null }`. Keep each message with the time of `performance.now()` and its size in bytes of UTF-8. A close before the first message gives `failure("refused", <the reason of the close>)`.
2. With `terminal`, also open `ws://<address>/ws/terminal?workspace=<id>&terminal=<terminal>&version=1&client=probe`. `type` sends the text as a binary message. `waitForOutput` looks for the text in the output that arrived after the last call of `type`.
3. In `load.ts`, make `runChanges` send 25 events in each second, one every 40 ms, to the test supervisors in turn: `send({ event: "agent", data: { instance: "ref-<n>", revision: <next number>, state: "working" } })`, and `idle` for the next turn of the same workspace.
4. `runTerminalOutput` sends 16 frames in each second to the test supervisor of the workspace: `{ frame: { kind: 1, channel, payload } }` with 65536 bytes of text in lines of 80 characters, as hexadecimal digits. `channel` is the one of the last `term.attach` request in `received()`.
5. The waits measure real time and use `systemClock` (conventions section 6.2). Write this as a comment.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-1: 25 changes in each second arrive` | `src/testing/reference-workload/load.test.ts` | `runChanges(workload, 2)` gives `sent: 50`. In 1 second after its end, `messages()` of one probe has 50 changes of the kind `workspace` with the action `replace`. |
| `PRF-1: one MiB of terminal output arrives in each second` | same | With a probe on the terminal `agent` of the first workspace, `runTerminalOutput(workload, id, 2)` gives `bytes: 2097152`, and `outputBytes()` of the probe increases by the same number. |
| `CLS-38: no second of the workload has more than 100 KiB for one window` | same | During `runChanges(workload, 10)` with 2 probes, the sum of the `bytes` of `messages()` of each probe in each second after the first full state is at most 102400 (`TRAFFIC_LIMIT_BYTES`). |

**Acceptance**

```sh
bun test src/testing/reference-workload/load.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The probe counts bytes and not characters.
- [ ] The three tests share one workload of a `beforeAll`.

**Common mistakes.** An update can join more than one change (CLS-3). Count the entries of `changes`, not the messages.

### M6-S6-T03 Measure the response, block and write times

- Size: medium
- Depends on: M6-S6-T02b
- Implements: PRF-9, PRF-10, PRF-15
- Read: docs/specs/quality/performance.md section 4.3
- Files: create `src/testing/block-meter.ts`; create `src/testing/reference-workload/measure.ts`; change `src/testing/reference-workload/start.ts`; change `tests/perf/change-response.test.ts`; create `tests/perf/change-block.test.ts`
- Gives:
  - `src/testing/block-meter.ts`: `bun --preload ./src/testing/block-meter.ts <program>, with MINDHEAD_BLOCK_LOG=<file>`
  - `Workload` in `src/testing/reference-workload/start.ts`: `type Workload = { home: string; serve: ServeProcess; workspaceIds: string[]; hostIds: string[]; supervisors: Map<string, TestSupervisor>; meter(): Promise<Outcome<MeterLog, "not_readable">>; stop(): Promise<void> }`
  - `MeterLog` in `src/testing/reference-workload/measure.ts`: `type MeterLog = { blockMs: number[]; writeMs: number[] }`
  - `readMeterLog` in `src/testing/reference-workload/measure.ts`: `readMeterLog(file: string): Promise<Outcome<MeterLog, "not_readable">>`
  - `measureReads` in `src/testing/reference-workload/measure.ts`: `measureReads(serve: ServeProcess, workspaceIds: string[], count: number): Promise<number[]>`
- Uses:
  - `startReferenceWorkload` in `src/testing/reference-workload/start.ts`: `startReferenceWorkload(options: { aged?: boolean; silentHost?: number; helloDelayMs?: number; hosts?: number }): Promise<Outcome<Workload, "start_failed">>` (M6-S6-T02)
  - `runChanges` in `src/testing/reference-workload/load.ts`: `runChanges(workload: Workload, seconds: number): Promise<{ sent: number }>` (M6-S6-T02b)
  - `runTerminalOutput` in `src/testing/reference-workload/load.ts`: `runTerminalOutput(workload: Workload, workspaceId: string, seconds: number): Promise<{ bytes: number }>` (M6-S6-T02b)
  - `openWindowProbe` in `src/testing/window-probe.ts`: `openWindowProbe(serve: ServeProcess, terminal?: { workspaceId: string; terminal: string }): Promise<Outcome<WindowProbe, "refused">>` (M6-S6-T02b)
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>` (M6-S6-T01)
  - `sampleCount` in `src/testing/measurement.ts`: `sampleCount(full: number): number` (M6-S6-T01)
  - `isShortRun` in `src/testing/measurement.ts`: `isShortRun(): boolean` (M6-S6-T01)
  - `startMeasuredServe` in `src/testing/serve-process.ts`: `startMeasuredServe(options: { home: string; env?: Record<string, string>; preload?: string }): Promise<Outcome<ServeProcess, "start_failed">>` (M6-S6-T01b)
  - `ServeProcess` in `src/testing/serve-process.ts`: `type ServeProcess = { pid: number; spawnedAt: number; address: string; token: Secret; client: ApiClient; stop(): Promise<void> }` (M6-S6-T01b)
  - `WRITE_TIME_LIMIT_MS` in `src/controller/store/store.ts`: `const WRITE_TIME_LIMIT_MS = 5000` (M0-S2-T05)
  - `ToWorker` in `src/controller/store/messages.ts`: `type ToWorker = { type: "open"; path: string; version: number; migrations: readonly Migration[]; time: number; faults?: StoreFaults } | { type: "commit"; id: number; writes: StoreWrite[]; faults?: StoreFaults; flag: SharedArrayBuffer } | { type: "close" }` (M0-S2-T08)
  - `FromWorker` in `src/controller/store/messages.ts`: `type FromWorker = { type: "opened"; rows: StoreRow[]; revision: number; migration?: { from: number; to: number } } | { type: "open_refused"; reason: OpenRefusal; message: string } | { type: "committed"; id: number } | { type: "refused"; id: number; message: string } | { type: "closed" }` (M0-S2-T08)

**Goal.** Three values under the reference workload have a measurement: the response time, the block time and the time of each write.

**Steps**
1. In `block-meter.ts`, start an interval of 5 ms when the file loads. Keep each time between two runs that is above 15 ms, minus the 5 ms. A comment says why it also counts writes: STO-28 limits them to 10 ms.
2. In the same file, replace the global `Worker` by a subclass. For each message `ToWorker` with `type: "commit"`, keep the time of its `id`. For the message `FromWorker` with `type: "committed"` and this `id`, keep the difference as a write time.
3. Write `{ blockMs, writeMs }` as JSON to the file `MINDHEAD_BLOCK_LOG` one time in each second and at the exit of the process.
4. In `measure.ts`, write `readMeterLog`. An absent or damaged file gives `failure("not_readable", ...)`. Write `measureReads`: it sends `count` calls one after the other, in turn `state` and `file.list` with `{ id, path: "." }` for the next workspace, and gives each time in milliseconds. A call without `success` throws an error with its message.
5. In `start.ts`, start the server with `preload: "./src/testing/block-meter.ts"` and a file for `MINDHEAD_BLOCK_LOG`. `meter()` waits 1100 ms and gives `readMeterLog` of this file.
6. In `change-response.test.ts`, start the workload and 2 probes, one with a terminal. At the same time do `runChanges(workload, sampleCount(60))`, `runTerminalOutput(workload, id, isShortRun() ? 3 : 10)` and `measureReads(workload.serve, <the workspaces of host 1>, sampleCount(1000))`. Record L-3 with the case `workload`.
7. In `change-block.test.ts`, do the same work, then record L-4 with the case `workload` and the values `blockMs`. An empty `blockMs` gives the one value 0 only if the file has `writeMs`.
8. For PRF-15, read `state` 1 second after the changes, and compare the agent state of each workspace with the last event that it got. Compare the largest of `writeMs` with `WRITE_TIME_LIMIT_MS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-9: reads under the workload obey the response limit` | `tests/perf/change-response.test.ts` | The record of L-3 `workload` has the verdict `pass`. |
| `PRF-10: each block time is below the block limit` | `tests/perf/change-block.test.ts` | The record of L-4 `workload` has the verdict `pass`. |
| `PRF-15: the store has all changes in time` | same | `writeMs` has 1 value or more and each is below 5000. No log line of the server has the event `store.write_failed`. Each workspace has the agent state of its last event. |

**Acceptance**

```sh
bun test tests/perf/change-response.test.ts
bun test tests/perf/change-block.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No file outside `src/testing/` names the block meter.
- [ ] A verdict `fail` changed no product file: the session wrote a question with the value and the three slowest functions of `bun --cpu-prof`.

**Common mistakes.** A run without a readable log is a failed measurement, not a value of 0.

### M6-S6-T04 Refuse a state connection above the client limit

- Size: small
- Depends on: M6-S6-T01
- Implements: PRF-20
- Read: docs/specs/quality/performance.md section 5 "State traffic"
- Files: change `src/server/server.ts`; create `src/server/client-limit.test.ts`
- Gives:
  - `CLIENT_LIMIT_CLOSE_CODE` in `src/server/server.ts`: `const CLIENT_LIMIT_CLOSE_CODE = 4003`
- Uses:
  - `LIMITS` in `src/shared/performance-limits.ts`: `const LIMITS: Record<LimitId, { name: string; requirement: string; value: number; remoteValue?: number; unit: string; kind: "operations" | "each" | "minimum" }>` (M6-S6-T01)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `TestServer` in `src/testing/test-server.ts`: `type TestServer = { address: string; token: string; clock: TestClock; controller: Controller; engine: FakeEngine; call(method: string, params?: object, headers?: object): Promise<{ status: number; body: unknown }>; openEvents(revision?: string | null): Promise<EventsProbe>; stop(): Promise<void> }` (M4-S1-T01c)
  - `EventsProbe` in `src/testing/test-server.ts`: `type EventsProbe = { messages: ServerMessage[]; next(): Promise<ServerMessage>; closed: Promise<number>; close(): void }` (M4-S1-T01c)

**Goal.** The 17th state connection gets a refusal with the limit, and the 16 others stay open.

**Steps**
1. In `server.ts`, count the open connections of `/ws/events`. The limit is `LIMITS["L-9"].value` (16).
2. If the count is at the limit, accept the WebSocket and close it at once with the code `CLIENT_LIMIT_CLOSE_CODE` and the reason `The server has its maximum of 16 state connections. Close a window.` A browser shows no text of a refused upgrade, thus the reason carries it. The close code is an addition to the specification.
3. Add 1 when a connection is accepted and subtract 1 at its close event. A refused connection does not count.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-20: the server refuses the 17th state connection with the limit` | `src/server/client-limit.test.ts` | After 16 calls of `openEvents()`, a WebSocket of the test to `/ws/events` closes with the code 4003 and the reason of step 2. After `controller` stores a new project, each of the 16 probes gets a message. |
| `PRF-20: a closed connection makes a place` | same | After `close()` of one of the 16 probes, a new `openEvents()` gets the message of the type `state`. |

**Acceptance**

```sh
bun test src/server/client-limit.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number 16 is in `src/shared/performance-limits.ts` only.

### M6-S6-T04b Hold the limits with a silent host and more clients

- Size: medium
- Depends on: M6-S6-T03, M6-S6-T04
- Implements: PRF-11, PRF-19, PRF-27
- Read: docs/specs/quality/performance.md section 4.6; docs/specs/hosts/hosts.md requirement HST-46
- Files: create `tests/perf/machine-hosts.test.ts`; create `tests/perf/machine-clients.test.ts`
- Gives: none
- Uses:
  - `startReferenceWorkload` in `src/testing/reference-workload/start.ts`: `startReferenceWorkload(options: { aged?: boolean; silentHost?: number; helloDelayMs?: number; hosts?: number }): Promise<Outcome<Workload, "start_failed">>` (M6-S6-T02)
  - `Workload` in `src/testing/reference-workload/start.ts`: `type Workload = { home: string; serve: ServeProcess; workspaceIds: string[]; hostIds: string[]; supervisors: Map<string, TestSupervisor>; meter(): Promise<Outcome<MeterLog, "not_readable">>; stop(): Promise<void> }` (M6-S6-T03)
  - `runChanges` in `src/testing/reference-workload/load.ts`: `runChanges(workload: Workload, seconds: number): Promise<{ sent: number }>` (M6-S6-T02b)
  - `openWindowProbe` in `src/testing/window-probe.ts`: `openWindowProbe(serve: ServeProcess, terminal?: { workspaceId: string; terminal: string }): Promise<Outcome<WindowProbe, "refused">>` (M6-S6-T02b)
  - `measureReads` in `src/testing/reference-workload/measure.ts`: `measureReads(serve: ServeProcess, workspaceIds: string[], count: number): Promise<number[]>` (M6-S6-T03)
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>` (M6-S6-T01)
  - `sampleCount` in `src/testing/measurement.ts`: `sampleCount(full: number): number` (M6-S6-T01)
  - `CHECK_INTERVAL_MS` in `src/controller/hosts/check-loop.ts`: `const CHECK_INTERVAL_MS = 45000` (M1-S2-T10)

**Goal.** Measurements show that one host without an answer, ten hosts and more windows do not slow the controller.

**Steps**
1. In `machine-hosts.test.ts`, start the workload with `silentHost: 2`. Do `runChanges(workload, sampleCount(60))` and `measureReads` of `sampleCount(1000)` calls for the workspaces of the hosts 1, 3 and 4. Record L-3 and L-4 (`blockMs` of `meter()`) with the case `silent-host`.
2. Read `state`: no workspace of host 2 has `shown: "stopped"`, and all 60 workspaces are in the list.
3. In a second test, start the workload with `hosts: 10`. The hosts 2 to 9 then give no answer, and host 10 answers.
4. Read `lastCheck` of host 10 from `state` every second until it changed 3 times. In a short run, 2 times. The differences are the values.
5. Record L-15 with the case `ten-hosts` and the value 10 only if each difference is at most `CHECK_INTERVAL_MS` plus 5000 ms. Else the test fails with the largest difference.
6. In `machine-clients.test.ts`, start the workload with 8 probes. Do `runChanges(workload, sampleCount(60))` and `measureReads`. Record L-3 with the case `8-clients`. Then open 8 more probes, and record L-9 with the case `accepted` and the number of probes that are not closed.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-11: a silent host does not slow the other hosts` | `tests/perf/machine-hosts.test.ts` | The records of L-3 and L-4 with the case `silent-host` have the verdict `pass`, and step 2 is true. |
| `PRF-27: the check of the tenth host occurs in each interval` | same | The record of L-15 has the value 10 and the verdict `pass`. |
| `PRF-19: eight state connections keep the response limit` | `tests/perf/machine-clients.test.ts` | The record of L-3 `8-clients` has the verdict `pass`, and the record of L-9 has the value 16. |

**Acceptance**

```sh
MINDHEAD_PERF_SHORT=1 bun test tests/perf/machine-hosts.test.ts
MINDHEAD_PERF_SHORT=1 bun test tests/perf/machine-clients.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each test sets its own time limit above its full run time (5 minutes).

### M6-S6-T05 Measure the start of the controller with the aged store

- Size: medium
- Depends on: M6-S6-T03
- Implements: PRF-12, PRF-13, PRF-16
- Read: docs/specs/quality/performance.md section 5 "Response of the controller" and "Store"
- Files: change `src/testing/reference-workload/records.ts`; change `src/testing/reference-workload/start.ts`; create `tests/perf/change-controller-start.test.ts`; create `tests/perf/machine-aged-store.test.ts`
- Gives:
  - `Workload` in `src/testing/reference-workload/start.ts`: `type Workload = { home: string; serve: ServeProcess; workspaceIds: string[]; hostIds: string[]; supervisors: Map<string, TestSupervisor>; meter(): Promise<Outcome<MeterLog, "not_readable">>; restart(): Promise<Outcome<number, "start_failed">>; stop(): Promise<void> }`
- Uses:
  - `startReferenceWorkload` in `src/testing/reference-workload/start.ts`: `startReferenceWorkload(options: { aged?: boolean; silentHost?: number; helloDelayMs?: number; hosts?: number }): Promise<Outcome<Workload, "start_failed">>` (M6-S6-T02)
  - `writeWorkloadRecords` in `src/testing/reference-workload/records.ts`: `writeWorkloadRecords(home: string, options: { hosts: number; aged: boolean }): Promise<Outcome<{ workspaceIds: string[]; hostIds: string[]; projectId: string }, string>>` (M6-S6-T01c)
  - `REFERENCE_WORKLOAD` in `src/testing/reference-workload/values.ts`: `const REFERENCE_WORKLOAD: { workspaces: 60; running: 40; tasks: 240; projects: 10; hosts: 4; runningOnEachHost: 10; remoteDelayMs: 50; changesEachSecond: 25; changeSeconds: 60; outputBytesEachSecond: 1048576; outputSeconds: 10; aged: { removals: 1000; messages: 100000; tasks: 10000 } }` (M6-S6-T01c)
  - `measureReads` in `src/testing/reference-workload/measure.ts`: `measureReads(serve: ServeProcess, workspaceIds: string[], count: number): Promise<number[]>` (M6-S6-T03)
  - `runChanges` in `src/testing/reference-workload/load.ts`: `runChanges(workload: Workload, seconds: number): Promise<{ sent: number }>` (M6-S6-T02b)
  - `openWindowProbe` in `src/testing/window-probe.ts`: `openWindowProbe(serve: ServeProcess, terminal?: { workspaceId: string; terminal: string }): Promise<Outcome<WindowProbe, "refused">>` (M6-S6-T02b)
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>` (M6-S6-T01)
  - `sampleCount` in `src/testing/measurement.ts`: `sampleCount(full: number): number` (M6-S6-T01)
  - `startMeasuredServe` in `src/testing/serve-process.ts`: `startMeasuredServe(options: { home: string; env?: Record<string, string>; preload?: string }): Promise<Outcome<ServeProcess, "start_failed">>` (M6-S6-T01b)
  - `agentMessageKind` in `src/shared/records/messages.ts`: `const agentMessageKind: RecordKind<AgentMessageRecord>` (M0-S3-T06b)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `removalKind` in `src/shared/records/runs.ts`: `const removalKind: RecordKind<RemovalRecord>` (M0-S3-T05)

**Goal.** Measurements show that the server answers soon after the start of its process, also with years of records and without a link.

**Steps**
1. In `records.ts`, remove the refusal of `aged`. With `aged: true`, write 1000 records of `removalKind`, 100000 of `agentMessageKind` for 100 receivers, and 10000 of `taskKind` with the status `done`. Write them with `transact` in groups of 1000.
2. In `start.ts`, pass `aged` on, and add `restart()` to `Workload`. It calls `serve.stop()`, starts the server again on the same home with the same environment, sends the call `state`, and gives the time from `spawnedAt` to the end of this answer in milliseconds. The new process replaces `serve`.
3. In `change-controller-start.test.ts`, start the workload with `aged: true` and call `restart()` `sampleCount(100)` times. Record L-5 with the case `aged`. A result other than `success` fails the test.
4. In a second test, start the workload with `helloDelayMs: 20000`. Send the call `state` immediately after the start. Then read `received()` of each test supervisor and `shown` of each running workspace.
5. In `machine-aged-store.test.ts`, start the workload with `aged: true` and 2 probes. Do `runChanges(workload, sampleCount(60))` and `measureReads` of `sampleCount(1000)` calls. Record L-3 and L-4 (`blockMs` of `meter()`) with the case `aged`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-12: the first answer comes in the controller start limit` | `tests/perf/change-controller-start.test.ts` | The record of L-5 `aged` has the verdict `pass`. |
| `PRF-13: the server answers before the first link` | same | The call `state` of step 4 gives `success` in less than 20 seconds after `spawnedAt`. The 40 workspaces have `shown: "unreachable"`, and none has `shown: "stopped"`. |
| `PRF-16: the aged store keeps the response and block limits` | `tests/perf/machine-aged-store.test.ts` | The records of L-3 and L-4 with the case `aged` have the verdict `pass`. |

**Acceptance**

```sh
MINDHEAD_PERF_SHORT=1 bun test tests/perf/change-controller-start.test.ts
MINDHEAD_PERF_SHORT=1 bun test tests/perf/machine-aged-store.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The time starts at `spawnedAt`, before the process exists, and not at a line that the process prints.
- [ ] Each test sets its own time limit above its full run time (10 minutes).

**Common mistakes.** Do not make the aged store again for each start. `restart()` uses the same home.

### M6-S6-T06 Measure the full state and the update of one change

- Size: small
- Depends on: M6-S6-T03
- Implements: PRF-17, PRF-18
- Read: docs/specs/quality/performance.md section 4.4
- Files: create `tests/perf/change-state-size.test.ts`
- Gives: none
- Uses:
  - `startReferenceWorkload` in `src/testing/reference-workload/start.ts`: `startReferenceWorkload(options: { aged?: boolean; silentHost?: number; helloDelayMs?: number; hosts?: number }): Promise<Outcome<Workload, "start_failed">>` (M6-S6-T02)
  - `openWindowProbe` in `src/testing/window-probe.ts`: `openWindowProbe(serve: ServeProcess, terminal?: { workspaceId: string; terminal: string }): Promise<Outcome<WindowProbe, "refused">>` (M6-S6-T02b)
  - `WindowProbe` in `src/testing/window-probe.ts`: `type WindowProbe = { messages(): ProbeMessage[]; outputBytes(): number; type(text: string): void; waitForOutput(text: string, timeoutMs: number): Promise<Outcome<{ at: number }, "closed">>; closed(): { code: number; reason: string } | undefined; close(): Promise<void> }` (M6-S6-T02b)
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>` (M6-S6-T01)
  - `ScriptedStep` in `src/testing/test-supervisor.ts`: `type ScriptedStep = { request: string; params: unknown } | { event: string; data: unknown } | { raw: string } | { frame: { kind: number; channel: number; payload: string } }` (M2-S5-T04)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** The two sizes of the state traffic have records and hold their limits.

**Steps**
1. Start the workload with 2 probes of `openWindowProbe(workload.serve)`. Record L-7 with the case `workload` and the size of the first message of each probe (`bytes` of `messages()`).
2. Send `{ event: "agent", data: { instance: "ref-1", revision: 1, state: "working" } }` through the test supervisor of the first workspace. Wait until `messages()` of each probe has a change of this workspace.
3. Call `effect.get` with `{ method: "task.drop", params: { id: <the first task> } }`, then `task.drop` with this `id` and the `effect` of the answer, and with `operation: newOperationId(systemIdSource, systemClock)`. Wait until each probe has a change of the kind `task`.
4. Record L-8 with the case `one-change` and the sizes of these updates, two for each probe.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-17: the full state of the workload is below 1 MiB` | `tests/perf/change-state-size.test.ts` | The record of L-7 has the verdict `pass`. |
| `PRF-18: the update of one record is below 4096 bytes` | same | The record of L-8 has the verdict `pass` for 4 values. The first update of each probe has exactly one change, with the identifier of the first workspace. |

**Acceptance**

```sh
bun test tests/perf/change-state-size.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The sizes are the bytes of the message text before compression.

### M6-S6-T07 Fail the automatic run above a limit

- Size: medium
- Depends on: M6-S6-T03, M6-S6-T05, M6-S6-T06
- Implements: PRF-3, PRF-35, PRF-36
- Read: docs/specs/quality/performance.md section 4.2; docs/build/conventions.md section 9
- Files: change `.github/workflows/check.yml`; change `scripts/workflows.test.ts`; create `src/testing/answer-delay.ts`; change `src/testing/reference-workload/start.ts`; create `tests/perf/change-gate.test.ts`
- Gives:
  - `startAnswerDelay` in `src/testing/answer-delay.ts`: `startAnswerDelay(target: string, delayMs: number): Promise<{ address: string; close(): Promise<void> }>`
- Uses:
  - `startReferenceWorkload` in `src/testing/reference-workload/start.ts`: `startReferenceWorkload(options: { aged?: boolean; silentHost?: number; helloDelayMs?: number; hosts?: number }): Promise<Outcome<Workload, "start_failed">>` (M6-S6-T02)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `tests/perf/change-response.test.ts`: `bun test tests/perf/change-response.test.ts` (M6-S6-T01b)
  - `scripts/workflows.test.ts`: `bun test scripts/workflows.test.ts` (M0-S1-T14)

**Goal.** The build service measures five limits for each change, and a value above its permitted value stops the run with the name of the limit.

**Steps**
1. In `answer-delay.ts`, write an HTTP server on a free port of `127.0.0.1` that sends each request to `target` and holds each answer for `delayMs`.
2. In `start.ts`, read the environment variable `MINDHEAD_WORKLOAD_ANSWER_DELAY_MS` of the test process. With a value, start `startAnswerDelay` before the server, and make `serve.client` send its calls to this address. The product gets no option for this.
3. In `change-gate.test.ts`, run `bun test tests/perf/change-response.test.ts` with `runProgram`, `MINDHEAD_PERF_SHORT=1`, `MINDHEAD_WORKLOAD_ANSWER_DELAY_MS=300`, a temporary `MINDHEAD_PERF_RECORDS` and `timeoutMs: 300000`.
4. In `check.yml`, add the job `perf` with these steps: check out, install Bun by the file ".bun-version", `bun install --frozen-lockfile`, and `bun run test:perf:change` with `MINDHEAD_PERF_SHORT: "1"`. The job `check` stays as it is.
5. In `scripts/workflows.test.ts`, read `check.yml` and the files `tests/perf/change-*.test.ts` as text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-3 PRF-36: a value of three times its limit fails the run` | `tests/perf/change-gate.test.ts` | The child process ends with an exit code other than 0. Its output contains a line that starts with `L-3 workload: ` and ends with `, FAIL`, and the text `permitted `. |
| `PRF-35: each change measures five limits` | `scripts/workflows.test.ts` | The job `perf` of `check.yml` contains `bun run test:perf:change`. The texts of the files `change-*` together contain `"L-3"`, `"L-4"`, `"L-5"`, `"L-7"` and `"L-8"`. |

**Acceptance**

```sh
bun test tests/perf/change-gate.test.ts
bun test scripts/workflows.test.ts -t "PRF-35"
bun run check
```

Expected: `1 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The delay is in `src/testing/` only.
- [ ] `check.yml` has only `bun install` and `bun run` commands.

**Common mistakes.** Do not let the child process start `change-gate.test.ts`: give it the one file `change-response.test.ts`.

### M6-S6-T08 Limit the running workspaces of a host

- Size: medium
- Depends on: M6-S6-T01
- Implements: PRF-28, PRF-29, PRF-39, PRF-40
- Read: docs/specs/quality/performance.md section 4.6
- Files: create `src/controller/performance/workspace-maximum.ts`; create `src/controller/performance/workspace-maximum.test.ts`; change `src/controller/hosts/host-records.ts`; change `src/controller/lifecycle/start.ts`; change `src/controller/lifecycle/calls.ts`; change `src/controller/lifecycle/create-workspace.ts`
- Gives:
  - `takePlace` in `src/controller/performance/workspace-maximum.ts`: `takePlace(tx: Transaction, hostId: string, workspaceId: string): Outcome<true, "host_full">`
  - `hasPlace` in `src/controller/performance/workspace-maximum.ts`: `hasPlace(store: Store, hostId: string): Outcome<true, "host_full">`
- Uses:
  - `LIMITS` in `src/shared/performance-limits.ts`: `const LIMITS: Record<LimitId, { name: string; requirement: string; value: number; remoteValue?: number; unit: string; kind: "operations" | "each" | "minimum" }>` (M6-S6-T01)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Transaction` in `src/controller/store/store.ts`: `interface Transaction { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): void; delete(key: RecordKey): void }` (M0-S2-T03)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `checkHostChange` in `src/controller/hosts/host-values.ts`: `checkHostChange(host: HostRecord, change: HostChange, others: readonly HostRecord[], workspaceCount: number): Outcome<HostRecord, HostRefusal>` (M1-S2-T07)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { hostId: string; projectId: string; setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } (and the members of M2-S7-T01)` (M2-S7-T01b)
  - `DEFAULT_MAX_WORKSPACES` in `src/controller/hosts/host-records.ts`: `const DEFAULT_MAX_WORKSPACES = 20` (M1-S2-T01)
  - `lifecycleHandlers` in `src/controller/lifecycle/calls.ts`: `lifecycleHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T08)

**Goal.** A start above the workspace maximum of its host gets a refusal that gives the maximum, before the first engine command.

**Steps**
1. In `host-records.ts`, make `DEFAULT_MAX_WORKSPACES` equal to `LIMITS["L-14"].value`, so that the number 20 is at one place. The maximum of a host is the field `maxWorkspaces` of its record.
2. In `workspace-maximum.ts`, count the workspaces of the host with the state `creating` or `running`, without `workspaceId`. If the count is the maximum or above it, both functions give `failure("host_full", ...)` with the message `The host "<name>" has its maximum of <n> workspaces. Stop a workspace there, or run: mindhead host set <name> --max-workspaces <number>`.
3. Call `takePlace` in the transaction that stores `creating`: in `create-workspace.ts` for a new workspace, in `start.ts` in `startWorkspace` for a stopped one. A failure writes nothing and sends no engine command. Two starts at the same time cannot take one place, because the store runs one transaction after the other.
4. In `calls.ts`, give the reason `host_full` the error code `resource-limit` with the same message.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-28: a new host has the workspace maximum 20` | `src/controller/performance/workspace-maximum.test.ts` | The host of `makeLifecycleBench()` has 20. After a write of `maxWorkspaces: 5` and `restartController()`, the read gives 5. |
| `PRF-39: the maximum accepts only 1 to 100` | same | `checkHostChange` with `maxWorkspaces` 0 and 101 gives `failure` `maximum_not_valid`. With 1 and 100 it gives `success`. |
| `PRF-29: the third start on a full host gets a refusal` | same | With the maximum 2 and 3 calls of `createWorkspace` without `await` between them, one gives `failure` `host_full` with `maximum of 2 workspaces` in its message. `commands()` has no command with the third workspace, and the store has 2 workspaces. |
| `PRF-29: a failed start gives its place back` | same | With the maximum 1, a start ends in the state `error`. The next `createWorkspace` gives `success`. |
| `PRF-40: the total number of workspaces has no limit` | same | The store has 200 workspaces with the state `stopped` on one host. One more `createWorkspace` gives `success`. |

**Acceptance**

```sh
bun test src/controller/performance/workspace-maximum.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number 20 is in `src/shared/performance-limits.ts` only.
- [ ] A workspace in the state `stopping`, `stopped` or `error` uses no place.

**Out of scope.** The task queue (M6-S6-T08b). The option `--max-workspaces` exists since M3-S2-T06, and `checkHostChange` examines the value since M1-S2-T07.

### M6-S6-T08b Keep a task in the queue while its host is full

- Size: small
- Depends on: M6-S6-T08
- Implements: PRF-30
- Read: docs/specs/quality/performance.md section 4.6; docs/specs/orchestration/supervision.md section 4 "The task queue"
- Files: change `src/controller/supervision/task-queue.ts`; create `src/controller/supervision/host-full.test.ts`
- Gives: none
- Uses:
  - `hasPlace` in `src/controller/performance/workspace-maximum.ts`: `hasPlace(store: Store, hostId: string): Outcome<true, "host_full">` (M6-S6-T08)
  - `runTaskQueue` in `src/controller/supervision/task-queue.ts`: `runTaskQueue(ctx: AgentCommandContext, projectId: string): Promise<void>` (M5-S2-T02)
  - `onSupervisionEvent` in `src/controller/supervision/task-queue.ts`: `onSupervisionEvent(ctx: AgentCommandContext, projectId: string): Promise<void> // a place, a task or the crew changed` (M5-S2-T04)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `AgentBench` in `src/testing/agent-bench.ts`: `type AgentBench = { controller: Controller; ctx: AgentCommandContext; clock: TestClock; id(name: string): string; close(): Promise<void> } // and the members that later cards give` (M5-S1-T01)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `TaskHold` in `src/shared/records/tasks.ts`: `type TaskHold = { cause: "start_failed" | "start_limit" | "host_full" | "host_not_known" | "removal" | "host_lost"; text: string; at: number }` (M5-S2-T02)
  - `onCommit` in `src/controller/store/store.ts`: `onCommit(store: Store, run: () => void): () => void` (M4-S1-T01b)

**Goal.** A task whose host is full waits in the task queue with its cause, uses no attempt of the start limit, and starts when a place comes free.

**Steps**
1. In `runTaskQueue`, call `hasPlace` for the host of the task before creating an attempt. With `host_full`, write no attempt, store a `TaskHold` with the cause `host_full` and the message of `hasPlace` as `text` in the task, and go to the next task.
2. A hold with the cause `host_full` ends at the next `runTaskQueue` in which `hasPlace` gives `success`.
3. Use `onCommit` of the store of `ctx`. If a workspace of a host left the states `creating` and `running`, or `maxWorkspaces` of a host changed, call `onSupervisionEvent` for each project that has a task with the hold `host_full` for this host. `ctx.live.onChange` calls it only for the project of the workspace that changed.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-30: the third task waits for a place and starts when one comes free` | `src/controller/supervision/host-full.test.ts` | The host has the maximum 2 more than its present workspaces. After 3 calls of `runInProcess("lead-shop", ["spawn", "x"])`, the third task has the status `planned`, the hold cause `host_full`, a hold `text` with `maximum of`, and 0 attempts. After one of the two workspaces gets the state `stopped` and `onSupervisionEvent` ran, it has the status `started` and 1 attempt. |
| `PRF-30: spawn tells that the task waits` | same | The third `spawn` exits with 0 and prints a line that starts with `<name> waits: The host "`. |

**Acceptance**

```sh
bun test src/controller/supervision/host-full.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A full host does not hold a task for a different host.

**Common mistakes.** Do not count a hold as an attempt: the start limit (SUP-15) counts attempts.

### M6-S6-T09 Let starts wait for their turn and warn about little memory

- Size: medium
- Depends on: M6-S6-T08
- Implements: PRF-38
- Secondary: PRF-8
- Read: docs/specs/quality/performance.md section 4.5; docs/specs/hosts/hosts.md requirements HST-41 to HST-44
- Files: create `src/controller/performance/start-slots.ts`; create `src/controller/performance/start-slots.test.ts`; change `src/controller/lifecycle/start.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/hosts/start-permission.ts`
- Gives:
  - `StartSlots` in `src/controller/performance/start-slots.ts`: `class StartSlots { constructor(limit: number, clock: Clock); enter(hostId: string, workspaceId: string): Promise<() => void>; waiting(workspaceId: string): Found<{ before: number; since: number }> }`
  - `STARTS_AT_ONCE` in `src/controller/performance/start-slots.ts`: `const STARTS_AT_ONCE = 10`
  - `StartWarning` in `src/controller/hosts/start-permission.ts`: `type StartWarning = { warning: "little_free_space" | "little_free_memory"; message: string }`
  - `startSlotsOf` in `src/controller/performance/start-slots.ts`: `startSlotsOf(store: Store): StartSlots // the one object of the controller that has this store`
  - `waitStep` in `src/controller/performance/start-slots.ts`: `waitStep(slots: StartSlots, workspaceId: string): Found<Step>`
- Uses:
  - `mayStartOn` in `src/controller/hosts/start-permission.ts`: `mayStartOn(host: HostRecord, status: HostStatus): Outcome<StartWarning[], StartRefusal>` (M1-S2-T12)
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number; load?: HostLoad }` (M1-S2-T11)
  - `Known` in `src/shared/known.ts`: `type Known<T> = { known: true; value: T; at: number } | { known: false; cause: string }` (M1-S2-T02)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { hostId: string; projectId: string; setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } (and the members of M2-S7-T01)` (M2-S7-T01b)
  - `stateHandlers` in `src/controller/server-interface/state.ts`: `stateHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `Step` in `src/shared/api/types.ts`: `type Step = z.infer<typeof stepSchema>` (M4-S1-T06b)

**Goal.** A host does ten starts at the same time, a further start waits and tells it, and a host with little free memory gives a warning before a start.

**Steps**
1. In `start-slots.ts`, write `STARTS_AT_ONCE = 10` with the comment `PRF-7`. The specification has no number for the starts of one host that run at the same time: this value is an addition to the specification.
2. `enter` resolves at once if fewer than `limit` starts of this host are in progress. Else it waits, in the sequence of the calls. The function that it returns ends the start and lets the next one begin. `waiting` gives the number of starts of this host that are in progress or wait before this one, and the time of the call.
3. In `start-slots.ts`, export `startSlotsOf`: a `WeakMap` with the store as its key has one `StartSlots` for each controller. In `start.ts`, `startWorkspace` calls `enter` after the state `creating` is in the store and before the first step, and calls the returned function at its end, also after a failure.
4. Export `waitStep`. For a workspace that waits, it gives `{ id: "wait", label: "Waits for <before> other starts on this host", state: "doing", startedAt: <since> }`. In `state.ts`, put this step first in `progress` of the workspace. The other steps have the state `todo`.
5. In `start-permission.ts`, export `LOW_MEMORY_BYTES = 2147483648 // PRF-38: 2048 MiB`. If `status.load.freeMemoryBytes` is known and below it, `mayStartOn` adds the warning `little_free_memory` with the message `The host "<name>" has <n> MiB of free memory. Mindhead recommends 2048 MiB for a start.` If the value is not known, it adds nothing (HST-43).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-8: a start that waits is in the state as a wait` | `src/controller/performance/start-slots.test.ts` | A bench has one host, 30 stopped workspaces of `addWorkspace`, `maxWorkspaces: 100`, and one step whose `run` waits for the test. After 30 calls of `startWorkspace`, `waitStep` finds a step with the identifier `wait` for 20 workspaces. The label of the last one is `Waits for 29 other starts on this host`. |
| `PRF-8: a wait ends when a start before it ends` | same | With `new StartSlots(1, clock)`, the second `enter` resolves only after the first returned function ran, and `waiting` then gives `found: false`. |
| `PRF-38: less than 2048 MiB gives a warning and the start continues` | same | `mayStartOn` with 2000 MiB gives `success` with one warning whose message contains `2000 MiB`. With 2100 MiB it gives `success` with no warning. |
| `PRF-38: unknown memory gives no warning and no refusal` | same | With `freeMemoryBytes` `{ known: false, cause: "x" }`, `mayStartOn` gives `success` with no warning. |

**Acceptance**

```sh
bun test src/controller/performance/start-slots.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A start that failed or was ended by a removal gives its turn to the next one.
- [ ] The clients show `little_free_memory` in the same way as `little_free_space`: no client compares the word.

**Common mistakes.** Do not show 0 MiB if the free memory is not known.

### M6-S6-T09b Show the step and the wait in the command line

- Size: medium
- Depends on: M6-S6-T09
- Implements: PRF-6
- Secondary: PRF-8
- Read: docs/specs/quality/performance.md section 4.5
- Files: create `src/shared/start-note.ts`; create `src/shared/start-note.test.ts`; change `src/cli/commands/workspaces.ts`; change `src/cli/commands/status.ts`; create `src/cli/commands/start-progress.test.ts`
- Gives:
  - `startNote` in `src/shared/start-note.ts`: `startNote(progress: readonly Step[] | undefined, now: number): Found<string>`
- Uses:
  - `Step` in `src/shared/api/types.ts`: `type Step = z.infer<typeof stepSchema>` (M4-S1-T06b)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]` (M3-S2-T08b)
  - `STATUS_COMMANDS` in `src/cli/commands/status.ts`: `const STATUS_COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)

**Goal.** `mindhead ls` and `mindhead status` show what a slow start does, for how long, and that a start waits.

**Steps**
1. In `start-note.ts`, take the step with the state `doing`. For the identifier `wait`, give its label. For each other step, give `<label>, <n> seconds` with the whole seconds from `startedAt` to `now`, but only if the first step with `startedAt` is more than 2000 ms old (PRF-6). Else give `ABSENT`.
2. In `workspaces.ts`, let `ls` print the text of `startNote` in the column of the state, after the state and `: `, for example `creating: Checkout, 10 seconds`.
3. In `status.ts`, do the same in the table of the workspaces.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-6: a slow step shows its name and its time` | `src/shared/start-note.test.ts` | For one step `{ id: "checkout", label: "Checkout", state: "doing", startedAt: 1000 }`, `now` 11000 gives `Checkout, 10 seconds`, and `now` 2000 gives `found: false`. |
| `PRF-8: a wait shows its words at once` | same | For the step `wait` with the label `Waits for 3 other starts on this host` and `now` equal to `startedAt`, the text is this label. |
| `PRF-6 PRF-8: the command line shows the step and the wait` | `src/cli/commands/start-progress.test.ts` | The target of `makeCliBench` is a `RecordingTarget` that answers `state` with two workspaces in `creating`: one with the step of the first test that started 10 seconds before the present time, one with the wait. `run(["ls"])` and `run(["status"])` each print `Checkout, 1` and `Waits for 3 other starts on this host`. |

**Acceptance**

```sh
bun test src/shared/start-note.test.ts src/cli/commands/start-progress.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `startNote` is the only source of the two texts.

### M6-S6-T09c Show the step and the wait in the window

- Size: small
- Depends on: M6-S6-T09b
- Implements: PRF-8
- Secondary: PRF-6
- Read: docs/specs/quality/performance.md section 4.5
- Files: change `src/window/client-state/workspace-state.tsx`; create `src/window/client-state/start-progress.test.tsx`
- Gives: none
- Uses:
  - `startNote` in `src/shared/start-note.ts`: `startNote(progress: readonly Step[] | undefined, now: number): Found<string>` (M6-S6-T09b)
  - `Step` in `src/shared/api/types.ts`: `type Step = z.infer<typeof stepSchema>` (M4-S1-T06b)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `WorkspaceState` in `src/window/client-state/workspace-state.tsx`: `WorkspaceState(props: { workspace: Workspace; unseenResult?: boolean }): ReactElement` (M4-S2-T09)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `testEnvironment` in `src/testing/page.tsx`: `testEnvironment(overrides?: Partial<WindowEnvironment>): WindowEnvironment` (M4-S2-T03)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)

**Goal.** Each page that shows the state of a workspace shows the step of a slow start, its time until now, and the wait.

**Steps**
1. In `workspace-state.tsx`, show the text of `startNote(workspace.progress, now)` after the sign, in a `<span class="start-note">`. `now` comes from `useWindow().env.clock`.
2. While the note exists, draw the component again each 1000 ms with `clock.after`, so that the seconds increase without a message of the server. End the timer when the component goes away or the note is absent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-6: the window shows the step and counts its seconds` | `src/window/client-state/start-progress.test.tsx` | With a workspace in `creating` whose step `Checkout` started 10 seconds before the test clock, the text is `Checkout, 10 seconds`. After `clock.advance(1000)` it is `Checkout, 11 seconds`. |
| `PRF-8: the window shows the wait` | same | With the step `wait`, the text is `Waits for 3 other starts on this host`. |

**Acceptance**

```sh
bun test src/window/client-state/start-progress.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window makes no text of its own for a step or a wait.

### M6-S6-T10 Measure the start time on the local host

- Size: small
- Depends on: M6-S6-T01b, M6-S6-T09
- Implements: PRF-5
- Read: docs/specs/quality/performance.md section 4.5; docs/build/conventions.md section 6.4
- Files: create `src/testing/start-measure.ts`; create `tests/perf/host-start.test.ts`
- Gives:
  - `StartProject` in `src/testing/start-measure.ts`: `type StartProject = { serve: ServeProcess; projectId: string; stop(): Promise<void> }`
  - `openStartProject` in `src/testing/start-measure.ts`: `openStartProject(home: string, env?: Record<string, string>, preload?: string): Promise<Outcome<StartProject, "start_failed">>`
  - `measureStart` in `src/testing/start-measure.ts`: `measureStart(project: StartProject, hostId: string, name: string, prompt?: string): Promise<Outcome<{ ms: number; workspaceId: string }, "start_failed">>`
  - `removeMeasuredWorkspace` in `src/testing/start-measure.ts`: `removeMeasuredWorkspace(project: StartProject, workspaceId: string): Promise<Outcome<true, "not_removed">>`
  - `tests/perf/host-start.test.ts`: `bun test tests/perf/host-start.test.ts`
- Uses:
  - `startMeasuredServe` in `src/testing/serve-process.ts`: `startMeasuredServe(options: { home: string; env?: Record<string, string>; preload?: string }): Promise<Outcome<ServeProcess, "start_failed">>` (M6-S6-T01b)
  - `ServeProcess` in `src/testing/serve-process.ts`: `type ServeProcess = { pid: number; spawnedAt: number; address: string; token: Secret; client: ApiClient; stop(): Promise<void> }` (M6-S6-T01b)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>` (M6-S6-T01)
  - `sampleCount` in `src/testing/measurement.ts`: `sampleCount(full: number): number` (M6-S6-T01)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** The time from the start command to an agent terminal that accepts input has a record for the local host.

**Steps**
1. In `start-measure.ts`, make `openStartProject` start the server, make a repository of 1000 files of 9216 bytes with `makeGitRepository`, and call `project.add` with its path, then `project.update` with the harness `scripted`, the nested engine off and the network mode `public`.
2. `measureStart` calls `workspace.create` with the project, the host, the name and the prompt (`$ true` without a value). It then calls `state` every 20 ms until the workspace has `shown: "running"` and the agent state `idle`. `ms` is the time from the send of `workspace.create` to this answer. The state `error`, or 120 seconds without the end, gives `failure` with the cause of the workspace.
3. `removeMeasuredWorkspace` calls `effect.get` for `workspace.remove`, then `workspace.remove` with the `effect` and `loss: true`, and waits until the object is absent from `state`.
4. In `host-start.test.ts`, use `forEachTarget("start time", ...)`. Do one start that is not measured first, so that the images exist. Then do `sampleCount(100)` starts one after the other, and remove each workspace before the next start.
5. Record L-1 with the case `local`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-5: a local start obeys the start time limit` | `tests/perf/host-start.test.ts` | The record of L-1 `local` has the verdict `pass`. The store of the controller has one audit result for each measured workspace name in the log, thus the audit ran in each start. |

**Acceptance**

```sh
MINDHEAD_PERF_SHORT=1 bun test tests/perf/host-start.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `podman ps --all --quiet --filter label=mindhead.managed=1` prints nothing after the test.

**Common mistakes.** Never omit or shorten the audit to reach the limit. The build of the images is before the measurement.

### M6-S6-T10b Measure remote and parallel starts

- Size: medium
- Depends on: M6-S6-T10
- Implements: PRF-7
- Secondary: PRF-5
- Read: docs/specs/quality/performance.md section 4.5; docs/build/conventions.md section 6.4
- Files: create `src/testing/delay-relay.ts`; create `src/testing/delay-relay.test.ts`; create `src/testing/delayed-host.ts`; change `tests/perf/host-start.test.ts`
- Gives:
  - `startDelayRelay` in `src/testing/delay-relay.ts`: `startDelayRelay(target: { host: string; port: number }, delayMs: number): Promise<{ port: number; close(): Promise<void> }>`
  - `DelayedHost` in `src/testing/delayed-host.ts`: `type DelayedHost = { env: Record<string, string>; target: string; port: number; close(): Promise<void> }`
  - `startDelayedHost` in `src/testing/delayed-host.ts`: `startDelayedHost(): Promise<Outcome<DelayedHost, "start_failed">>`
- Uses:
  - `openStartProject` in `src/testing/start-measure.ts`: `openStartProject(home: string, env?: Record<string, string>, preload?: string): Promise<Outcome<StartProject, "start_failed">>` (M6-S6-T10)
  - `measureStart` in `src/testing/start-measure.ts`: `measureStart(project: StartProject, hostId: string, name: string, prompt?: string): Promise<Outcome<{ ms: number; workspaceId: string }, "start_failed">>` (M6-S6-T10)
  - `removeMeasuredWorkspace` in `src/testing/start-measure.ts`: `removeMeasuredWorkspace(project: StartProject, workspaceId: string): Promise<Outcome<true, "not_removed">>` (M6-S6-T10)
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>` (M6-S6-T01)
  - `sampleCount` in `src/testing/measurement.ts`: `sampleCount(full: number): number` (M6-S6-T01)
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)
  - `scripts/e2e/sshd-stop.sh`: `sh scripts/e2e/sshd-stop.sh // ends the server of the same directory and deletes the directory` (M3-S13-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `tests/perf/host-start.test.ts`: `bun test tests/perf/host-start.test.ts` (M6-S6-T10)
  - `listenOnFreePort` in `src/testing/free-port.ts`: `listenOnFreePort(): Promise<{ port: number; close(): Promise<void> }>` (M0-S1-T09)

**Goal.** The start time on a remote host and the time of ten parallel starts have records.

**Steps**
1. In `delay-relay.ts`, listen on a free port of `127.0.0.1` and carry the TCP bytes to `target`. Hold the bytes of each direction for one half of `delayMs`, in their sequence.
2. In `delayed-host.ts`, run `sh scripts/e2e/sshd-start.sh` with a temporary directory in `MINDHEAD_E2E_SSHD_DIR` and a free port in `MINDHEAD_E2E_SSHD_PORT`. Start `startDelayRelay({ host: "127.0.0.1", port: <that port> }, 50)`.
3. `env.PATH` has first a directory with a program `ssh` that runs the real `ssh -F <directory>/ssh_config` with the given arguments. `target` is `<user>@127.0.0.1`, and `port` is the port of the relay. Write a second `Host` entry with this port and the same keys into `ssh_config`. `close` ends the relay and runs `sh scripts/e2e/sshd-stop.sh`.
4. In `host-start.test.ts`, add the host with `host.add` `{ target, port }` on a server that has this `env`, and do `sampleCount(100)` starts with `measureStart`. Record L-1 with the case `remote` and `remote: true`.
5. In the last test, call `measureStart` 10 times for the local host with `Promise.all`. Record L-2 with the case `local` and the largest `ms`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-5: a relay delays a message and its answer by 50 ms` | `src/testing/delay-relay.test.ts` | An echo of 100000 bytes through `startDelayRelay(target, 50)` arrives equal and needs 50 ms or more. |
| `PRF-5: a remote start obeys the start time limit` | `tests/perf/host-start.test.ts` | The record of L-1 `remote` has the verdict `pass`, and its `limitValue` is 10000. |
| `PRF-7: ten parallel starts obey the parallel start limit` | same | The record of L-2 has the verdict `pass`, and the state has 10 workspaces with `shown: "running"`. |

**Acceptance**

```sh
bun test src/testing/delay-relay.test.ts
MINDHEAD_PERF_SHORT=1 bun test tests/perf/host-start.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test ends the SSH server and removes each workspace, also after a failed assertion.

### M6-S6-T11 Measure a terminal and the rate during a transfer

- Size: medium
- Depends on: M6-S6-T02b, M6-S6-T10b
- Implements: PRF-14, PRF-33
- Read: docs/specs/quality/performance.md section 5 "Response of the controller" and "Load without work"
- Files: create `src/testing/transfer.ts`; create `tests/perf/host-forward.test.ts`
- Gives: none
- Uses:
  - `openStartProject` in `src/testing/start-measure.ts`: `openStartProject(home: string, env?: Record<string, string>, preload?: string): Promise<Outcome<StartProject, "start_failed">>` (M6-S6-T10)
  - `measureStart` in `src/testing/start-measure.ts`: `measureStart(project: StartProject, hostId: string, name: string, prompt?: string): Promise<Outcome<{ ms: number; workspaceId: string }, "start_failed">>` (M6-S6-T10)
  - `startDelayedHost` in `src/testing/delayed-host.ts`: `startDelayedHost(): Promise<Outcome<DelayedHost, "start_failed">>` (M6-S6-T10b)
  - `openWindowProbe` in `src/testing/window-probe.ts`: `openWindowProbe(serve: ServeProcess, terminal?: { workspaceId: string; terminal: string }): Promise<Outcome<WindowProbe, "refused">>` (M6-S6-T02b)
  - `WindowProbe` in `src/testing/window-probe.ts`: `type WindowProbe = { messages(): ProbeMessage[]; outputBytes(): number; type(text: string): void; waitForOutput(text: string, timeoutMs: number): Promise<Outcome<{ at: number }, "closed">>; closed(): { code: number; reason: string } | undefined; close(): Promise<void> }` (M6-S6-T02b)
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>` (M6-S6-T01)
  - `sampleCount` in `src/testing/measurement.ts`: `sampleCount(full: number): number` (M6-S6-T01)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** Measurements show that a large transfer on a forward keeps its rate and does not delay a typed character.

**Steps**
1. In `transfer.ts`, export for this test `SEND_SERVER` and `COUNT_SERVER`, two `python3` programs as text. The first listens on the port 9001 and sends `<count>` bytes to each client, then closes. The second listens on 9002, reads to the end of the input, and answers with the number of bytes as decimal digits.
2. In the same file, export `receive(port: number): Promise<{ bytes: number; ms: number }>` and `send(port: number, count: number): Promise<{ bytes: number; ms: number }>`. The time starts at the first byte and ends at the last byte or at the answer.
3. In the test, start a workspace with `measureStart` and the prompt `$ python3 -c '<SEND_SERVER>' > /dev/null 2>&1 & python3 -c '<COUNT_SERVER>' > /dev/null 2>&1 &`. Call `port.open` for 9001 and 9002, and use the `localPort` of each answer.
4. Send 1073741824 bytes in each direction (107374182 in a short run). Record L-17 with the case `local` and the two rates, in megabytes of 1000000 bytes for each second.
5. Call `terminal.shell` for the workspace, and open a probe on this terminal. During a transfer in a loop, type `sampleCount(100)` texts `k<n>;` one after the other. Each value is the time from `type` to the time of `waitForOutput`. Record L-6 with the case `local`.
6. Do step 3 and step 5 on the host of `startDelayedHost`. Record L-6 with the case `remote` and `remote: true`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-33: a forward carries 30 megabytes in each second in each direction` | `tests/perf/host-forward.test.ts` | The record of L-17 has the verdict `pass`. `bytes` of `receive` and of `send` is the count of step 4. |
| `PRF-14: a typed character shows in time during a local transfer` | same | The record of L-6 `local` has the verdict `pass`, and the transfer did not end before the last text. |
| `PRF-14: a typed character shows in time during a remote transfer` | same | The record of L-6 `remote` has the verdict `pass`, and its `limitValue` is 80. |

**Acceptance**

```sh
MINDHEAD_PERF_SHORT=1 bun test tests/perf/host-forward.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A new transfer starts as soon as one ends, until the last text arrived.

**Common mistakes.** The time that a browser needs to draw is not in this value. The probe is the display.

### M6-S6-T12 Measure the memory and the idle load in a workspace

- Size: medium
- Depends on: M6-S6-T02b, M6-S6-T10
- Implements: PRF-23, PRF-25, PRF-32
- Read: docs/specs/quality/performance.md section 5 "Memory" and "Load without work"
- Files: create `src/testing/process-use.ts`; create `src/testing/process-use.test.ts`; create `tests/perf/host-workspace-use.test.ts`
- Gives:
  - `parseProcStatus` in `src/testing/process-use.ts`: `parseProcStatus(text: string): Outcome<{ rssKiB: number; peakKiB: number }, "bad_format">`
  - `parseProcStat` in `src/testing/process-use.ts`: `parseProcStat(text: string): Outcome<{ ticks: number }, "bad_format">`
  - `src/testing/process-use.test.ts`: `bun test src/testing/process-use.test.ts`
- Uses:
  - `openStartProject` in `src/testing/start-measure.ts`: `openStartProject(home: string, env?: Record<string, string>, preload?: string): Promise<Outcome<StartProject, "start_failed">>` (M6-S6-T10)
  - `measureStart` in `src/testing/start-measure.ts`: `measureStart(project: StartProject, hostId: string, name: string, prompt?: string): Promise<Outcome<{ ms: number; workspaceId: string }, "start_failed">>` (M6-S6-T10)
  - `openWindowProbe` in `src/testing/window-probe.ts`: `openWindowProbe(serve: ServeProcess, terminal?: { workspaceId: string; terminal: string }): Promise<Outcome<WindowProbe, "refused">>` (M6-S6-T02b)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>` (M6-S6-T01)
  - `isShortRun` in `src/testing/measurement.ts`: `isShortRun(): boolean` (M6-S6-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** Measurements show that the supervisor and the containers of Mindhead leave the memory and the processors of a host to the agents.

**Steps**
1. In `process-use.ts`, make `parseProcStatus` read the lines `VmRSS:` and `VmHWM:` in kB. Make `parseProcStat` add the fields 14 and 15. The process name in brackets can contain spaces and brackets: count the fields after the last `)`. An absent line or field gives `failure("bad_format", ...)`.
2. In the perf test, start a workspace. The supervisor is the process in the main container whose `/proc/<pid>/cmdline` is `/opt/mindhead/bin/mindhead supervisor`. Read its files with `readEngine(target.engine, { args: ["exec", workspaceNames(id).main, "cat", "/proc/<pid>/status"] })`.
3. Call `terminal.shell` 5 times, open a probe on each terminal, and type `head -c 15728640 /dev/urandom | base64; echo end-$((40+2))` in each one, which is 20 MiB of text. Wait for `end-42` in each. Record L-11 with the case `five-terminals` and `peakKiB / 1024`.
4. Start a second workspace with the nested engine on and the prompt `$ true`. Wait 5 minutes (30 seconds in a short run) with `systemClock.after`. Read the memory of the gate and of the engine container with `stats --no-stream --format {{.MemUsage}}`. Record L-13 with the case `idle` and the sum in MiB.
5. In the same workspace, read the ticks of the supervisor before and after 10 minutes (60 seconds in a short run). One tick is 10 ms. The load is the ticks times 10 ms, divided by the time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-23: the reader of process data refuses a damaged text` | `src/testing/process-use.test.ts` | `parseProcStat` of `7 (a b) c) S 1 1 1 0 -1 0 0 0 0 0 30 12 0 0` gives `ticks: 42`. `parseProcStatus` of a text without `VmHWM` gives `failure` `bad_format`. |
| `PRF-23: the supervisor holds its memory limit` | `tests/perf/host-workspace-use.test.ts` | The record of L-11 has the verdict `pass`. |
| `PRF-25: the gate and the engine container hold their memory limit` | same | The record of L-13 has the verdict `pass`. |
| `PRF-32: a supervisor without work uses less than 1 percent` | same | The load of step 5 is below 0.01. |

**Acceptance**

```sh
bun test src/testing/process-use.test.ts
MINDHEAD_PERF_SHORT=1 bun test tests/perf/host-workspace-use.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A value that the engine did not give fails the test: no `failure` and no `unknown` becomes 0.

**Common mistakes.** The wait measures real time. Use `systemClock`, not a test clock, and say so in a comment.

### M6-S6-T13 Measure the workspace capacity of one host

- Size: medium
- Depends on: M6-S6-T03, M6-S6-T08, M6-S6-T10b
- Implements: PRF-26
- Secondary: PRF-28
- Read: docs/specs/quality/performance.md section 4.6; docs/specs/hosts/transport.md requirements TRN-15 to TRN-18
- Files: create `tests/perf/host-capacity.test.ts`; create `src/cli/host-maximum.test.ts`
- Gives: none
- Uses:
  - `openStartProject` in `src/testing/start-measure.ts`: `openStartProject(home: string, env?: Record<string, string>, preload?: string): Promise<Outcome<StartProject, "start_failed">>` (M6-S6-T10)
  - `measureStart` in `src/testing/start-measure.ts`: `measureStart(project: StartProject, hostId: string, name: string, prompt?: string): Promise<Outcome<{ ms: number; workspaceId: string }, "start_failed">>` (M6-S6-T10)
  - `startDelayedHost` in `src/testing/delayed-host.ts`: `startDelayedHost(): Promise<Outcome<DelayedHost, "start_failed">>` (M6-S6-T10b)
  - `src/testing/block-meter.ts`: `bun --preload ./src/testing/block-meter.ts <program>, with MINDHEAD_BLOCK_LOG=<file>` (M6-S6-T03)
  - `readMeterLog` in `src/testing/reference-workload/measure.ts`: `readMeterLog(file: string): Promise<Outcome<MeterLog, "not_readable">>` (M6-S6-T03)
  - `measureReads` in `src/testing/reference-workload/measure.ts`: `measureReads(serve: ServeProcess, workspaceIds: string[], count: number): Promise<number[]>` (M6-S6-T03)
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>` (M6-S6-T01)
  - `sampleCount` in `src/testing/measurement.ts`: `sampleCount(full: number): number` (M6-S6-T01)
  - `isShortRun` in `src/testing/measurement.ts`: `isShortRun(): boolean` (M6-S6-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `writeServerContact` in `src/controller/data-model/server-contact.ts`: `writeServerContact(path: string, contact: ServerContact): Promise<Outcome<true, "not_writable">>` (M3-S1-T02)

**Goal.** Measurements show that the controller holds its limits with 20 real workspaces on one host. A test shows that a person sets the maximum with a command.

**Steps**
1. In `host-maximum.test.ts`, write the address and the token of a test server with `writeServerContact` into the home of the test, and give this home to `runCli`. The commands `host set` and `status` exist since M3-S2.
2. In `host-capacity.test.ts`, call `openStartProject(home, { MINDHEAD_BLOCK_LOG: <file> }, "./src/testing/block-meter.ts")`. Start `sampleCount(20)` workspaces with `measureStart` and the prompt `$ while sleep 1; do date; done &`.
3. Call `measureReads` with these workspaces and `sampleCount(1000)`. Record L-3, and L-4 with `blockMs` of `readMeterLog`, both with the case `capacity`.
4. Record L-14 with the case `local` and the number of workspaces with `shown: "running"` after the calls. In a short run (`isShortRun()`), do not record L-14: 3 workspaces do not show the capacity.
5. Do the steps 2 and 3 on the host of `startDelayedHost`, with the case `capacity-remote`. Read `shown` of each workspace after the calls.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-28: host set changes the workspace maximum` | `src/cli/host-maximum.test.ts` | `host set local --max-workspaces 5` exits with 0. In the output of `status --json`, the host has `maxWorkspaces: 5`. `host set local --max-workspaces 101` exits with 1, and its standard error contains `from 1 to 100`. |
| `PRF-26: the controller holds its limits at the workspace capacity` | `tests/perf/host-capacity.test.ts` | The records of L-3 and L-4 with the case `capacity` have the verdict `pass`. The number of step 4 is `sampleCount(20)`. |
| `PRF-26: a remote host holds the same capacity` | same | The records with the case `capacity-remote` have the verdict `pass`, and each workspace has `shown: "running"` after the calls. |

**Acceptance**

```sh
bun test src/cli/host-maximum.test.ts
MINDHEAD_PERF_SHORT=1 bun test tests/perf/host-capacity.test.ts -t "PRF-26"
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No record of L-14 comes from a short run.
- [ ] No workspace of the test stays on the host.

**Common mistakes.** A full run needs about 16 GiB of free memory. Do not lower the number 20 for a smaller machine: use the short run.

### M6-S6-T14 Measure one hour of the controller

- Size: small
- Depends on: M6-S6-T02b, M6-S6-T12
- Implements: PRF-21, PRF-22, PRF-31
- Read: docs/specs/quality/performance.md section 5 "Memory" and "Load without work"
- Files: change `src/testing/process-use.ts`; change `src/testing/process-use.test.ts`; create `tests/perf/long-controller.test.ts`
- Gives:
  - `readProcessUse` in `src/testing/process-use.ts`: `readProcessUse(pid: number): Promise<Outcome<{ rssKiB: number; peakKiB: number; ticks: number }, "no_process" | "bad_format">>`
- Uses:
  - `parseProcStatus` in `src/testing/process-use.ts`: `parseProcStatus(text: string): Outcome<{ rssKiB: number; peakKiB: number }, "bad_format">` (M6-S6-T12)
  - `parseProcStat` in `src/testing/process-use.ts`: `parseProcStat(text: string): Outcome<{ ticks: number }, "bad_format">` (M6-S6-T12)
  - `src/testing/process-use.test.ts`: `bun test src/testing/process-use.test.ts` (M6-S6-T12)
  - `startReferenceWorkload` in `src/testing/reference-workload/start.ts`: `startReferenceWorkload(options: { aged?: boolean; silentHost?: number; helloDelayMs?: number; hosts?: number }): Promise<Outcome<Workload, "start_failed">>` (M6-S6-T02)
  - `runChanges` in `src/testing/reference-workload/load.ts`: `runChanges(workload: Workload, seconds: number): Promise<{ sent: number }>` (M6-S6-T02b)
  - `openWindowProbe` in `src/testing/window-probe.ts`: `openWindowProbe(serve: ServeProcess, terminal?: { workspaceId: string; terminal: string }): Promise<Outcome<WindowProbe, "refused">>` (M6-S6-T02b)
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>` (M6-S6-T01)
  - `sampleCount` in `src/testing/measurement.ts`: `sampleCount(full: number): number` (M6-S6-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** Measurements show that the memory of the controller stays limited during long use, and that an idle controller uses little energy.

**Steps**
1. In `process-use.ts`, make `readProcessUse` read `/proc/<pid>/status` and `/proc/<pid>/stat`. An absent file gives `failure("no_process", ...)`.
2. In the perf test, start the workload with 2 probes. Repeat `runChanges(workload, 60)` for `sampleCount(60)` times. After each one, keep `rssKiB` of `workload.serve.pid`.
3. Record L-10 with the case `hour` and `peakKiB / 1024`. Compare the last value with the value after minute 5, or after minute 1 in a short run.
4. Then send no changes for `sampleCount(10)` minutes, with the probes open. Record L-16 with the case `idle`: the ticks of this time times 10 ms, divided by the time, in percent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-21: an absent process is a failure and not zero` | `src/testing/process-use.test.ts` | `readProcessUse(4194305)`, an identifier above the largest one of Linux, gives `failure` `no_process`. |
| `PRF-21: the controller holds its memory limit` | `tests/perf/long-controller.test.ts` | The record of L-10 has the verdict `pass`. |
| `PRF-22: the memory of the controller does not grow` | same | The last value is at most 1.1 times the value of the comparison in step 3. |
| `PRF-31: a controller without changes uses less than 5 percent` | same | The record of L-16 has the verdict `pass`. |

**Acceptance**

```sh
bun test src/testing/process-use.test.ts
MINDHEAD_PERF_SHORT=1 bun test tests/perf/long-controller.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test sets a time limit of 90 minutes.
- [ ] The last message of the session says that a person does the run without `MINDHEAD_PERF_SHORT`.

### M6-S6-T14b Measure one hour of the window

- Size: small
- Depends on: M6-S6-T14
- Implements: PRF-24
- Read: docs/specs/quality/performance.md section 5 "Memory"; docs/build/conventions.md section 6.6
- Files: create `tests/perf/long-window.test.ts`
- Gives: none
- Uses:
  - `readProcessUse` in `src/testing/process-use.ts`: `readProcessUse(pid: number): Promise<Outcome<{ rssKiB: number; peakKiB: number; ticks: number }, "no_process" | "bad_format">>` (M6-S6-T14)
  - `startReferenceWorkload` in `src/testing/reference-workload/start.ts`: `startReferenceWorkload(options: { aged?: boolean; silentHost?: number; helloDelayMs?: number; hosts?: number }): Promise<Outcome<Workload, "start_failed">>` (M6-S6-T02)
  - `runChanges` in `src/testing/reference-workload/load.ts`: `runChanges(workload: Workload, seconds: number): Promise<{ sent: number }>` (M6-S6-T02b)
  - `runTerminalOutput` in `src/testing/reference-workload/load.ts`: `runTerminalOutput(workload: Workload, workspaceId: string, seconds: number): Promise<{ bytes: number }>` (M6-S6-T02b)
  - `findBrowser` in `src/testing/browser.ts`: `findBrowser(env: Record<string, string | undefined>, exists: (path: string) => boolean): Outcome<{ program: string } | { address: string }, "no_browser">` (M4-S2-T02)
  - `browserDecision` in `src/testing/browser.ts`: `browserDecision(found: Outcome<unknown, "no_browser">, required: boolean): "run" | "skip" | "fail"` (M4-S2-T02)
  - `recordMeasurement` in `src/testing/measurement.ts`: `recordMeasurement(input: { limit: LimitId; case: string; values: number[]; remote?: boolean; complete: boolean }): Promise<MeasurementRecord>` (M6-S6-T01)
  - `sampleCount` in `src/testing/measurement.ts`: `sampleCount(full: number): number` (M6-S6-T01)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)

**Goal.** A measurement shows that the memory of a browser tab stays below its limit after one hour of the workload.

**Steps**
1. Find the browser with `findBrowser(process.env, existsSync)`. With `browserDecision(found, false)` equal to `skip`, throw an error that names `MINDHEAD_E2E_BROWSER`: a performance test does not skip.
2. Start the workload. Start the browser with `launch({ executablePath, headless: true })` of `puppeteer-core`. Call `login.code` with `workload.serve.client`, and open `<address>/#code=<code>` in one page. Then set `location.hash` to `formatAddress({ page: "agent", id: <the first workspace>, view: "terminal" })`.
3. Repeat `sampleCount(60)` times: `runChanges(workload, 60)` and, in the same minute, `runTerminalOutput(workload, id, 10)`.
4. Send `SystemInfo.getProcessInfo` through `browser.target().createCDPSession()`. Take the processes of the type `renderer`, read each one with `readProcessUse`, and record L-12 with the case `hour` and the largest `rssKiB / 1024`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-24: the window holds its memory limit` | `tests/perf/long-window.test.ts` | The record of L-12 has the verdict `pass`. The page shows the name of the first workspace at the end. |

**Acceptance**

```sh
MINDHEAD_PERF_SHORT=1 bun test tests/perf/long-window.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test ends the browser and the workload, also after a failed assertion.
- [ ] The test sets a time limit of 90 minutes.

### M6-S6-T15 Report the measured values and add the demonstration

- Size: small
- Depends on: M6-S6-T04, M6-S6-T04b, M6-S6-T05, M6-S6-T06, M6-S6-T07, M6-S6-T08b, M6-S6-T09c, M6-S6-T11, M6-S6-T12, M6-S6-T13, M6-S6-T14b
- Implements: PRF-4, PRF-34
- Read: docs/specs/quality/performance.md section 5 "Measurement"; docs/build/conventions.md section 8
- Files: create `scripts/perf-report.ts`; create `scripts/perf-report.test.ts`; create `scripts/dev/demo-m6-s6.ts`
- Gives:
  - `readRecords` in `scripts/perf-report.ts`: `readRecords(directory: string): Promise<Outcome<MeasurementRecord[], "bad_record" | "not_readable">>`
  - `newestValues` in `scripts/perf-report.ts`: `newestValues(records: readonly MeasurementRecord[]): { limit: LimitId; value: Found<MeasurementRecord> }[]`
  - `renderLimitTable` in `scripts/perf-report.ts`: `renderLimitTable(values: { limit: LimitId; value: Found<MeasurementRecord> }[]): string`
  - `releaseGaps` in `scripts/perf-report.ts`: `releaseGaps(records: readonly MeasurementRecord[], version: string): string[]`
- Uses:
  - `MeasurementRecord` in `src/testing/measurement.ts`: `type MeasurementRecord = { limit: LimitId; case: string; value: number; limitValue: number; permitted: number; unit: string; version: string; revision: string; at: string; machine: Machine; complete: boolean; verdict: "pass" | "fail" }` (M6-S6-T01)
  - `measurementRecordSchema` in `src/testing/measurement.ts`: `const measurementRecordSchema: z.ZodType<MeasurementRecord>` (M6-S6-T01)
  - `LimitId` in `src/shared/performance-limits.ts`: `type LimitId = "L-1" | "L-2" | "L-3" | "L-4" | "L-5" | "L-6" | "L-7" | "L-8" | "L-9" | "L-10" | "L-11" | "L-12" | "L-13" | "L-14" | "L-15" | "L-16" | "L-17"` (M6-S6-T01)
  - `LIMITS` in `src/shared/performance-limits.ts`: `const LIMITS: Record<LimitId, { name: string; requirement: string; value: number; remoteValue?: number; unit: string; kind: "operations" | "each" | "minimum" }>` (M6-S6-T01)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `startReferenceWorkload` in `src/testing/reference-workload/start.ts`: `startReferenceWorkload(options: { aged?: boolean; silentHost?: number; helloDelayMs?: number; hosts?: number }): Promise<Outcome<Workload, "start_failed">>` (M6-S6-T02)
  - `openWindowProbe` in `src/testing/window-probe.ts`: `openWindowProbe(serve: ServeProcess, terminal?: { workspaceId: string; terminal: string }): Promise<Outcome<WindowProbe, "refused">>` (M6-S6-T02b)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `tests/perf/change-response.test.ts`: `bun test tests/perf/change-response.test.ts` (M6-S6-T01b)

**Goal.** One command shows the newest value of each limit and tells which limits have no complete record for a release.

**Steps**
1. In `perf-report.ts`, make `readRecords` read each `L-*.json` of the directory with `measurementRecordSchema`. A file that does not agree gives `failure("bad_record", <file name and cause>)`. An absent directory gives `not_readable`.
2. `newestValues` gives one entry for each of the 17 limits in their sequence. It takes the records with the newest `at` of each `case`, and of these the worst one: the largest `value` divided by `limitValue`, or the smallest for `minimum`.
3. `renderLimitTable` gives a Markdown table with the columns `Limit`, `Permitted value`, `Measured value`, `Date`, `Machine` and `Result`. A limit without a record has `not measured` in the third column and `-` in the last three. `Date` has the form `2026-01-31`.
4. `releaseGaps` gives one text `<limit> <name>: no complete record of a reference machine for <version>` for each limit without a record that has `complete: true`, this `version`, the verdict `pass` and a `reference` other than `none`.
5. The main part prints the table for the directory of its first argument, or `dist/perf`. With `--release` it prints the gaps instead and exits with 1 if there is one. A failure prints its message and exits with 1.
6. Create `demo-m6-s6.ts`: step 1 starts the workload and prints its counts; step 2 runs `bun run test:perf:change` with `MINDHEAD_PERF_SHORT=1`; step 3 opens 17 probes and prints the reason of the refusal; step 4 runs `bun test tests/perf/change-response.test.ts` with `MINDHEAD_WORKLOAD_ANSWER_DELAY_MS=300` and prints its line with `FAIL`; step 5 prints the table.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRF-4: the table has the newest value and date of each limit` | `scripts/perf-report.test.ts` | Two records of L-3 `workload` with the values 40 of `2026-01-01` and 60 of `2026-01-02` give one row with `60 ms` and `2026-01-02`. The table has 17 rows, and the 16 other rows contain `not measured`. |
| `PRF-34: a release needs complete records of a reference machine` | same | With one good record for each limit, but L-1 with `complete: false`, L-2 with the reference `none`, L-3 with the verdict `fail` and none for L-4, `releaseGaps` gives 4 texts, which start with `L-1 `, `L-2 `, `L-3 ` and `L-4 `. |
| `PRF-34: a damaged record is not a missing value` | same | A file `L-5-aged.json` with the text `{` gives `failure` `bad_record` with `L-5-aged.json` in its message, and the command exits with 1. |

**Acceptance**

```sh
bun test scripts/perf-report.test.ts
bun scripts/dev/demo-m6-s6.ts
bun run check
```

Expected: `3 pass`, `0 fail`; five lines that start with `STEP 1 OK` to `STEP 5 OK` and the last line `M6-S6 DEMO PASSED`; exit code 0.

**Done when**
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
