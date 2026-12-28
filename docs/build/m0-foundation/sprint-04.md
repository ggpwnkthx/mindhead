# M0-S4 Logs, error messages and controller start

Milestone: M0 foundation
Sprint: M0-S4
Depends on: M0-S3
Requirements: CMP 1-2; DGN 1-24, 39-48, 50
Specifications: docs/specs/controller/components.md, docs/specs/quality/diagnostics.md
Tasks: 15
New dependencies: none

## Goal

A controller process starts on an isolated home, opens the store and writes a log that holds no secret and no work of the person.
It gives errors in one form, tells a problem one time, and says after a crash what occurred.

## Prerequisites

M0-S3 is done.

```sh
bun run check
bun test src/controller/store src/controller/data-model
```

Expected: each exits with 0.

## Deliveries

- D1: Each component writes log lines in the form and with the limits of DGN-1 to DGN-15, and no secret goes to a log (M0-S4-T01 to M0-S4-T04, M0-S4-T10).
- D2: Each error message has the cause and the next step in the form of DGN-16 to DGN-24 (M0-S4-T06, M0-S4-T07, M0-S4-T08).
- D3: `bun scripts/dev/controller.ts` starts the controller on an isolated home, opens the store and writes the log. A failed start names its cause. The controller keeps the explanations of failed workspace starts (DGN-39, DGN-40) (M0-S4-T01, M0-S4-T01b, M0-S4-T05, M0-S4-T07).
- D4: An error outside a request is logged and does not stop the process (M0-S4-T09, M0-S4-T11).
- D5: `bun scripts/demo/m0.ts` passes (M0-S4-T14).

## Tasks

### M0-S4-T01 Start the controller and write its first log

- Size: medium
- Depends on: none
- Implements: DGN-1, DGN-2
- Read: docs/specs/quality/diagnostics.md section 4.2 with table 1
- Files: create `src/shared/log/log-entry.ts`; create `src/controller/diagnostics/logger.ts`; create `src/controller/components/start-controller.ts`; create `src/controller/components/start-controller.test.ts`
- Gives:
  - `LogInput` in `src/shared/log/log-entry.ts`: `type LogInput = { level: "error" | "warn" | "info" | "debug"; event: string; message: string; request?: string; workspace?: string; host?: string; project?: string; result?: "success" | "failure" | "not known"; code?: string; cause?: string }`
  - `LogEntry` in `src/shared/log/log-entry.ts`: `type LogEntry = LogInput & { time: string; component: "controller" | "server" | "supervisor" | "gate" }`
  - `formatLogEntry` in `src/shared/log/log-entry.ts`: `formatLogEntry(entry: LogEntry): string`
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void }`
  - `createLogger` in `src/controller/diagnostics/logger.ts`: `createLogger(options: { file: string; component: LogEntry["component"]; clock: Clock }): Logger`
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; clock: Clock; ids: IdSource; stop(): Promise<void> }`
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource }): Promise<Outcome<Controller, "start_failed">>`
- Uses:
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `makeDirectories` in `src/controller/installation/directories.ts`: `makeDirectories(dirs: MindheadDirectories): Promise<Outcome<MindheadDirectories, "not_a_directory" | "no_permission">>` (M0-S1-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)

**Goal.** One function makes the directories, opens the store and logs the start of a controller.

**Steps**
1. In `log-entry.ts`, export the types and `formatLogEntry`. It gives one line of JSON with a final newline and only the fields of table 1, in the sequence of the table. A field that is absent is not written.
2. In `logger.ts`, export `Logger` and `createLogger`. `log` adds `time` (`new Date(clock.now()).toISOString()`) and `component`, and appends the line synchronously. It makes the file with the mode `0600`, also with an open file mask.
3. In `start-controller.ts`, export `Controller` and `startController`. It does in sequence: `resolveDirectories(env, os.homedir(), os.tmpdir(), process.getuid())`, `makeDirectories`, `createLogger` with the file `controllerFiles(dirs).logFile("controller.log")`, `openStore` with `ALL_RECORD_KINDS`.
4. Keep the supplied `clock` and `ids` on the returned controller. Log the event `controller.start` (level `info`) with `PRODUCT_VERSION` in the message. A step that is not a `success` gives `failure("start_failed", <its message>)`.
5. `stop` logs `controller.end` with the version and closes the store.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-1: each log line is one JSON object with the fields of table 1` | `src/controller/components/start-controller.test.ts` | A start returns the same `clock` and `ids` objects it received. After `stop`, `controller.log` has two lines. Each parses, and its first five keys are `time`, `level`, `component`, `event` and `message`. `time` matches `/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/`. |
| `DGN-2: the log is in the state directory with the mode 0600` | same | With `process.umask(0)`, `<directories.state>/controller.log` exists and has the mode `0600`. |

**Acceptance**

```sh
bun test src/controller/components/start-controller.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `Controller` is the only place that holds the open store.
- [ ] The test sets the file mask back in a `finally` block.

### M0-S4-T01b Start the controller from a script

- Size: small
- Depends on: M0-S4-T01
- Implements: CMP-1
- Read: docs/specs/controller/components.md, the requirement CMP-1
- Files: create `scripts/dev/controller.ts`; create `scripts/dev/controller.test.ts`
- Gives:
  - `scripts/dev/controller.ts`: `bun scripts/dev/controller.ts [--seed] (prints READY <pid>, stops at SIGTERM)`
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource }): Promise<Outcome<Controller, "start_failed">>` (M0-S4-T01)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** A script starts the controller as its own process, and its records stay after a kill.

**Steps**
1. The script calls `startController` with `process.env`, `systemClock` and `systemIdSource`, prints `READY <pid>` and waits.
2. At `SIGTERM` it calls `stop` and exits with 0. If the start fails, it prints the message to the standard error output and exits with 1.
3. With `--seed`, it puts before `READY` in one `transact` the host `aaaaaaaaaa` with the name `seed-host`, the project `bbbbbbbbbb` with the name `seed` and the workspace `cccccccccc` with the name `seed-workspace` on this host.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-1: the records of host, project and workspace stay after a restart` | `scripts/dev/controller.test.ts` | Start the script with `--seed`, send `SIGKILL` after `READY` and call `startController` with the same `MINDHEAD_HOME`: `list` of the three kinds gives the three identifiers. |
| `CMP-1: a failed start exits with 1` | same | With `MINDHEAD_HOME` set to the path of a normal file, the exit code is 1, the standard output is empty and the standard error output is not empty. |

**Acceptance**

```sh
bun test scripts/dev/controller.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test ends each child process.
- [ ] The script has no rule of the product: it only calls `startController`.

### M0-S4-T02 Rotate the log files and limit them

- Size: small
- Depends on: M0-S4-T01b
- Implements: DGN-45, DGN-8, DGN-9
- Read: docs/specs/quality/diagnostics.md section 4.4
- Files: create `src/controller/diagnostics/log-files.ts`; create `src/controller/diagnostics/log-files.test.ts`; change `src/controller/diagnostics/logger.ts`
- Gives:
  - `pruneLogs` in `src/controller/diagnostics/log-files.ts`: `pruneLogs(stateDirectory: string, clock: Clock): void`
- Uses:
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void }` (M0-S4-T01)
  - `createLogger` in `src/controller/diagnostics/logger.ts`: `createLogger(options: { file: string; component: LogEntry["component"]; clock: Clock }): Logger` (M0-S4-T01)
  - `formatLogEntry` in `src/shared/log/log-entry.ts`: `formatLogEntry(entry: LogEntry): string` (M0-S4-T01)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The log files never exceed their size and age limits.

**Steps**
1. In `log-files.ts`, export `LOG_FILE_LIMIT_BYTES = 5 * 1048576 // DGN-45`, `LOG_TOTAL_LIMIT_BYTES = 50 * 1048576 // DGN-8` and `LOG_AGE_LIMIT_MS = 14 * 86400000 // DGN-9`.
2. In `logger.ts`: if the present file and the next line together have more than `LOG_FILE_LIMIT_BYTES`, rename the file first. The new name is `controller-<time in milliseconds>.log`. If this name exists, use the next number.
3. Export `pruneLogs`. All files `*.log` of the state directory count, also those of supervisors. First delete each file whose newest entry has a `time` older than the age limit. If the last line is not readable, use the time of the last change of the file.
4. Then delete the files with the oldest newest entry until the sum is at most `LOG_TOTAL_LIMIT_BYTES`. Never delete `controller.log`.
5. `createLogger` calls `pruneLogs` one time at its start and after each rename.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-45: 12 MiB of entries give three files of at most 5 MiB` | `src/controller/diagnostics/log-files.test.ts` | Log entries of 1 KiB until their sum is 12 MiB: the state directory has three files `*.log`, and none has more than 5242880 bytes. |
| `DGN-8: the oldest file goes when the sum is above 50 MiB` | same | Eleven files of 5 MiB, `controller-1.log` to `controller-11.log`, with an entry of rising time in the last line. After `pruneLogs`, `controller-1.log` is absent and ten files are there. |
| `DGN-9: a file with only old entries goes after 15 days` | same | A file `supervisor-a-1.log` and a file `controller-1.log` with entries of the present time. After `advance(15 * 86400000)`, a new `createLogger` and one entry, only `controller.log` is there. |

**Acceptance**

```sh
bun test src/controller/diagnostics/log-files.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `pruneLogs` deletes no file with a different ending than `.log`.
- [ ] The size of the present file is kept in memory and is not read before each entry.

### M0-S4-T03 Keep secrets and user text out of the log

- Size: medium
- Depends on: M0-S4-T02
- Implements: DGN-5, DGN-6, DGN-7, DGN-10
- Read: docs/specs/quality/diagnostics.md section 4.3
- Files: create `src/controller/diagnostics/redact.ts`; create `src/controller/diagnostics/redact.test.ts`; change `src/controller/diagnostics/logger.ts`; change `src/shared/log/log-entry.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `SecretRegistry` in `src/controller/diagnostics/redact.ts`: `interface SecretRegistry { add(secret: Secret): void; redact(text: string): string }`
  - `createSecretRegistry` in `src/controller/diagnostics/redact.ts`: `createSecretRegistry(): SecretRegistry`
  - `LogInput` in `src/shared/log/log-entry.ts`: `type LogInput = { level: "error" | "warn" | "info" | "debug"; event: string; message: string; request?: string; workspace?: string; host?: string; project?: string; result?: "success" | "failure" | "not known"; code?: string; cause?: string; about?: LogSubject }`
  - `LogSubject` in `src/shared/log/log-entry.ts`: `type LogSubject = { kind: "prompt" | "message" | "terminal" | "file"; bytes: number; id?: string }`
  - `createLogger` in `src/controller/diagnostics/logger.ts`: `createLogger(options: { file: string; component: LogEntry["component"]; clock: Clock; registry: SecretRegistry; onLogFailure: (message: string) => void }): Logger`
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; clock: Clock; ids: IdSource; registry: SecretRegistry; stop(): Promise<void> }`
  - `Controller.registry` in `src/controller/components/start-controller.ts`: `registry: SecretRegistry`
- Uses:
  - `LogEntry` in `src/shared/log/log-entry.ts`: `type LogEntry = LogInput & { time: string; component: "controller" | "server" | "supervisor" | "gate" }` (M0-S4-T01)
  - `formatLogEntry` in `src/shared/log/log-entry.ts`: `formatLogEntry(entry: LogEntry): string` (M0-S4-T01)
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void }` (M0-S4-T01)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource }): Promise<Outcome<Controller, "start_failed">>` (M0-S4-T01)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** No secret value and no text of the person can reach a log line, and a log that cannot be written does not stop the work.

**Steps**
1. In `redact.ts`, export `SecretRegistry` and `createSecretRegistry`. `redact` replaces each known value with `[secret]`, the longest value first.
2. Give `createLogger` the options `registry` and `onLogFailure`. It applies `redact` to each text field of an entry.
3. Add `about` to `LogInput`. Work of the person goes into the log only as its kind, its size and its identifier. `formatLogEntry` writes the fields of table 1 and then the three fields of `about`, and drops each other field.
4. Write this rule in the comment of `LogInput`: `message` is a fixed sentence of the caller with names and numbers, and the text of an external program goes only into `cause`.
5. If the append throws, `log` returns normally and calls `onLogFailure` with the text of the error. It calls it again only if an append succeeded in between.
6. In `start-controller.ts`, make the registry, add it to `Controller`, and give an `onLogFailure` that writes `The log cannot be written: <text>` to the standard error output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-5: a known secret value is never in the log` | `src/controller/diagnostics/redact.test.ts` | Five random values in the registry, one of them the start of a second one. Log each in `message` and in `cause` at the level `error`: the file contains none of the five texts and ten times `[secret]`. |
| `DGN-6: an external text shows [secret]` | same | With `s3cret-word` in the registry, the cause `fatal: https://x:s3cret-word@host/a.git` is in the file as `fatal: https://x:[secret]@host/a.git`. |
| `DGN-7: work of the person gives only size and identifier` | same | An entry with `about: { kind: "prompt", bytes: 12, id: "a" }` has these three values. An object with the extra field `text: "my prompt"`, given with a cast, gives a line without `my prompt`. |
| `DGN-10: a failed write tells once and does not throw` | same | With a directory at the path of the log, three `log` calls do not throw and `onLogFailure` has 1 call. |

**Acceptance**

```sh
bun test src/controller/diagnostics/redact.test.ts src/controller/diagnostics/log-files.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The registry has no function that gives its values.
- [ ] `log-files.test.ts` uses the new options of `createLogger`.

### M0-S4-T04 Write each event of table 2

- Size: medium
- Depends on: M0-S4-T03
- Implements: DGN-3, DGN-13, DGN-14
- Read: docs/specs/quality/diagnostics.md section 4.2 with table 2
- Files: create `src/controller/diagnostics/events.ts`; create `src/controller/diagnostics/read-log.ts`; create `src/controller/diagnostics/events.test.ts`; change `src/controller/diagnostics/logger.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `logEvents` in `src/controller/diagnostics/events.ts`: `const logEvents // one function per row of table 2 returning LogInput; hostState(host: string, from: string, to: string): LogInput; workspaceState has its own member signature`
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void; setLevel(level: LogInput["level"]): void }`
  - `readLogEntries` in `src/controller/diagnostics/read-log.ts`: `readLogEntries(stateDirectory: string, selection: { workspace?: string; host?: string; request?: string }): { entries: LogEntry[]; unreadable: number }`
  - `src/controller/diagnostics/events.ts`: `makers of LogInput for the controller log events in table 2 of docs/specs/quality/diagnostics.md`
  - `logEvents.workspaceState` in `src/controller/diagnostics/events.ts`: `workspaceState(workspace: string, from: string, to: string, cause?: string): LogInput`
- Uses:
  - `Store.migration` in `src/controller/store/store.ts`: `readonly migration?: { from: number; to: number }` (M0-S2-T08)
  - `LogInput` in `src/shared/log/log-entry.ts`: `type LogInput = { level: "error" | "warn" | "info" | "debug"; event: string; message: string; request?: string; workspace?: string; host?: string; project?: string; result?: "success" | "failure" | "not known"; code?: string; cause?: string; about?: LogSubject }` (M0-S4-T03)
  - `LogEntry` in `src/shared/log/log-entry.ts`: `type LogEntry = LogInput & { time: string; component: "controller" | "server" | "supervisor" | "gate" }` (M0-S4-T01)
  - `createLogger` in `src/controller/diagnostics/logger.ts`: `createLogger(options: { file: string; component: LogEntry["component"]; clock: Clock; registry: SecretRegistry; onLogFailure: (message: string) => void }): Logger` (M0-S4-T03)
  - `createSecretRegistry` in `src/controller/diagnostics/redact.ts`: `createSecretRegistry(): SecretRegistry` (M0-S4-T03)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Store.badRecords` in `src/controller/store/store.ts`: `badRecords(): readonly BadRecord[]` (M0-S2-T10)
  - `Store.onWriteFailure` in `src/controller/store/store.ts`: `onWriteFailure(listener: (failure: { message: string; requested: boolean }) => void): () => void` (M0-S2-T04)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource }): Promise<Outcome<Controller, "start_failed">>` (M0-S4-T01)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** Each event of table 2 has one maker with a fixed name and level, and entries can be selected.

**Steps**
1. In `events.ts`, export `logEvents`. The `info` makers are `controllerStart(version)`, `controllerEnd(version)`, `storeMigration(from, to)`, `workspaceState(workspace, from, to, cause?)`, `hostState(host, from, to)`, `linkOpen(workspace, reason)`, `linkClose(workspace, reason)`, `publication(workspace, branch, commit)`, `secretTransfer(workspace, name)` and `permissionGranted(permission, by)`.
2. The makers with the level `warn` are `engineFailure(host, command, result, code, cause)`, `serverRefused(request, code, cause)` and `agentRefused(workspace, code, cause)`. Those with the level `error` are `auditFailed(workspace, checks, cause)`, `storeWriteFailed(cause)`, `badRecord(kind, id, cause)` and `errorOutsideRequest(task, request, cause)`.
3. The event names are, in this sequence: `controller.start`, `controller.end`, `store.migration`, `workspace.state`, `host.state`, `link.open`, `link.close`, `publication`, `secret.transfer`, `permission.granted`, `engine.failure`, `server.refused`, `agent.refused`, `audit.failed`, `store.write_failed`, `store.bad_record`, `error.outside_request`.
4. The four `error` makers set the codes `audit-failed`, `store-not-writable`, `internal-error` and `internal-error`. The message of each maker is one sentence with the values of its parameters. Put each identifier into its own field and the optional workspace state cause into `cause`. No maker takes a text of the person.
5. Add `setLevel` to the logger. The default is `info`. The sequence is `error`, `warn`, `info`, `debug`: an entry after the set level is not written.
6. `startController` uses `logEvents` for the start and the end. After the open it logs `store.migration` if there was one, `store.bad_record` for each bad record, and `store.write_failed` through `store.onWriteFailure`.
7. In `read-log.ts`, export `readLogEntries`. It reads all files `controller*.log`, the oldest entry first, and gives the entries that agree with each given field. A line that is not a JSON object is counted in `unreadable`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-3: each event of table 2 has its name and level` | `src/controller/diagnostics/events.test.ts` | Log the result of the 17 makers with different values at the level `info`: the file has 17 lines with the names of step 3 and the levels of the steps 1 and 2. Each line contains each value of its call. A workspace state event with cause `user request` also has that value in its `cause` field. |
| `DGN-3: a start with a bad record logs it` | same | `startController` on a store with one row of the kind `nope` writes one entry `store.bad_record` with `nope` in its message. |
| `DGN-13: entries are selected by workspace, host and request` | same | With entries of two workspaces, two hosts and two requests in two files, each selection of one value gives only its entries, in the sequence of time. |
| `DGN-14: the level changes in a running logger` | same | A `debug` entry before `setLevel("debug")` is not in the file, and one after it is there. |

**Acceptance**

```sh
bun test src/controller/diagnostics/events.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The event names are written in `events.ts` only, except in tests.
- [ ] `start-controller.ts` has no event name as a text.

**Out of scope.** The calls of the events that later subsystems cause.

### M0-S4-T05 Keep the explanations of failed starts

- Size: small
- Depends on: M0-S4-T01b
- Implements: DGN-39, DGN-40
- Read: docs/specs/quality/diagnostics.md section 5 "Failed start"
- Files: create `src/controller/diagnostics/failed-starts.ts`; create `src/controller/diagnostics/failed-starts.test.ts`
- Gives:
  - `recordFailedStart` in `src/controller/diagnostics/failed-starts.ts`: `recordFailedStart(store: Store, clock: Clock, workspaceId: string, explanation: string): Promise<Outcome<Committed, StoreRefusal>>`
  - `readExplanation` in `src/controller/diagnostics/failed-starts.ts`: `readExplanation(store: Store, workspaceId: string): Found<{ text: string; at: number }>`
- Uses:
  - `failedStartKind` in `src/shared/records/runs.ts`: `const failedStartKind: RecordKind<FailedStartRecord>` (M0-S3-T05)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `StoreRefusal` in `src/controller/store/store.ts`: `type StoreRefusal = "invalid" | "not_writable" | "write_timeout" | "bad_record"` (M0-S2-T01b)
  - `Committed` in `src/controller/store/store.ts`: `type Committed = { revision: number; changes: readonly { kind: string; parts: readonly string[]; revision: number; deleted: boolean }[] }` (M0-S2-T03)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `removeWorkspaceRecords` in `src/controller/data-model/remove.ts`: `removeWorkspaceRecords(store: Store, removal: RemovalRecord): Promise<Outcome<Committed, StoreRefusal | "absent">>` (M0-S3-T09)
  - `removalKind` in `src/shared/records/runs.ts`: `const removalKind: RecordKind<RemovalRecord>` (M0-S3-T05)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The controller keeps the 200 newest explanations and gives one with one call.

**Steps**
1. Export `FAILED_START_MAXIMUM = 200 // DGN-40`.
2. Export `recordFailedStart`. In one `transact`, put a record of `failedStartKind` with `at: clock.now()`, and delete the records with the lowest `at` above the maximum. The maximum counts all workspaces together.
3. If the workspace has a record with this `at`, use the next free number for `at`.
4. Export `readExplanation`. It gives the record of the workspace with the highest `at`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-40: 210 failed starts keep the 200 newest after removals` | `src/controller/diagnostics/failed-starts.test.ts` | Record `text 1` to `text 210` for two workspaces in turn with `advance(1)` between them, then call `removeWorkspaceRecords` for the two: the store has 200 records, from `text 11` to `text 210`. |
| `DGN-39: one call gives the full explanation of a workspace` | same | After two records, the second with 100000 characters, `readExplanation` gives the full second text and its time. For a workspace without a record it gives `found: false`. |

**Acceptance**

```sh
bun test src/controller/diagnostics/failed-starts.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text is not cut here: LFC-37 to LFC-40 give the limits of the explanation (M2-S8).
- [ ] The number 200 is written in one place.

### M0-S4-T06 Build error messages with codes

- Size: medium
- Depends on: M0-S4-T01b
- Implements: DGN-16, DGN-17, DGN-18, DGN-19, DGN-24
- Read: docs/specs/quality/diagnostics.md section 4.5; docs/specs/interfaces/server-interface.md "Table 28: The error codes"
- Files: create `src/shared/errors/error-codes.ts`; create `src/shared/errors/error-message.ts`; create `src/shared/errors/error-codes.snapshot.json`; create `src/shared/errors/error-message.test.ts`
- Gives:
  - `ERROR_CODES` in `src/shared/errors/error-codes.ts`: `const ERROR_CODES // an as const object with one property per code in table 28 of docs/specs/interfaces/server-interface.md, valued at its HTTP status`
  - `ErrorCode` in `src/shared/errors/error-codes.ts`: `type ErrorCode = keyof typeof ERROR_CODES`
  - `ErrorBody` in `src/shared/errors/error-message.ts`: `type ErrorBody = { code: ErrorCode; outcome: "failure" | "not known"; what: string; cause: string; next: string; request: string; external?: string }`
  - `ErrorCause` in `src/shared/errors/error-message.ts`: `type ErrorCause = { known: true; text: string } | { known: false }`
  - `makeError` in `src/shared/errors/error-message.ts`: `makeError(input: Omit<ErrorBody, "cause"> & { cause: ErrorCause }): ErrorBody`
  - `renderError` in `src/shared/errors/error-message.ts`: `renderError(body: ErrorBody): string`
- Uses:
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)

**Goal.** Each error has what occurred, the cause, the next step, a code and a request identifier as separate fields.

**Steps**
1. In `error-codes.ts`, export `ERROR_CODES` with `as const`: the 59 codes of table 28 with their status as a number. Export `ErrorCode`.
2. Write the same codes and statuses to `error-codes.snapshot.json` as one JSON object. A later change can add a code. It never changes or removes one.
3. In `error-message.ts`, export `ErrorBody`, `ErrorCause` and `makeError`. For `known: false`, the cause is `The cause is not known. Request <request> has the details in the log.` An empty `what`, `cause` or `next` is a `Bug`.
4. Export `renderError`. Its lines are `<what>`, `Cause: <cause>`, `Next step: <next>` and `Code: <code>. Request: <request>.`
5. If `external` is there, one line for each of its lines follows, each with `> ` in front. Make it `outsideText` with the source `service` and remove its control characters with `stripControlCharacters`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-16: the three parts come in sequence and none is empty` | `src/shared/errors/error-message.test.ts` | The example of section 4.5 comes back as its exact four lines. `makeError` with `next: ""` throws a `Bug`. |
| `DGN-17: an unknown cause says so and names the request` | same | `cause: { known: false }` with the request `7f3a9c` gives the exact text of step 3 with `7f3a9c`. |
| `DGN-18: external text comes last as a quote` | same | With `external: "a\nb"`, the last two lines are `> a` and `> b`, after the line that starts with `Code:`. |
| `DGN-19: no code of the snapshot changed` | same | Each code of the snapshot is in `ERROR_CODES` with the same status, and the snapshot has at least 59 codes. |
| `DGN-24: the five fields are separate` | same | The keys of the result of `makeError` without `external` are `code`, `outcome`, `what`, `cause`, `next` and `request`. |

**Acceptance**

```sh
bun test src/shared/errors/error-message.test.ts
grep -c '": [0-9]' src/shared/errors/error-codes.snapshot.json
bun run check
```

Expected: `5 pass`, `0 fail`; `59`; exit code 0.

**Done when**
- [ ] The snapshot has one code on each line.
- [ ] No other file has a list of the codes.

### M0-S4-T07 Name objects and hide internals in errors

- Size: medium
- Depends on: M0-S4-T06, M0-S4-T04
- Implements: DGN-4, DGN-15, DGN-20, DGN-23
- Secondary: DGN-16
- Read: docs/specs/quality/diagnostics.md section 4.5
- Files: create `src/controller/diagnostics/request-errors.ts`; create `src/controller/diagnostics/request-errors.test.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `newRequestId` in `src/controller/diagnostics/request-errors.ts`: `newRequestId(ids: IdSource): string`
  - `reportError` in `src/controller/diagnostics/request-errors.ts`: `reportError(logger: Logger, body: ErrorBody): ErrorBody`
  - `unexpectedError` in `src/controller/diagnostics/request-errors.ts`: `unexpectedError(logger: Logger, request: string, what: string, error: unknown): ErrorBody`
  - `nameOf` in `src/controller/diagnostics/request-errors.ts`: `nameOf(store: Store, kind: "workspace" | "host" | "project", id: string): string`
  - `containerOutput` in `src/controller/diagnostics/request-errors.ts`: `containerOutput(read: () => Promise<Outcome<string>>): Promise<{ known: true; text: OutsideText } | { known: false; cause: string }>`
- Uses:
  - `ErrorBody` in `src/shared/errors/error-message.ts`: `type ErrorBody = { code: ErrorCode; outcome: "failure" | "not known"; what: string; cause: string; next: string; request: string; external?: string }` (M0-S4-T06)
  - `makeError` in `src/shared/errors/error-message.ts`: `makeError(input: Omit<ErrorBody, "cause"> & { cause: ErrorCause }): ErrorBody` (M0-S4-T06)
  - `renderError` in `src/shared/errors/error-message.ts`: `renderError(body: ErrorBody): string` (M0-S4-T06)
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void; setLevel(level: LogInput["level"]): void }` (M0-S4-T04)
  - `LogInput` in `src/shared/log/log-entry.ts`: `type LogInput = { level: "error" | "warn" | "info" | "debug"; event: string; message: string; request?: string; workspace?: string; host?: string; project?: string; result?: "success" | "failure" | "not known"; code?: string; cause?: string; about?: LogSubject }` (M0-S4-T03)
  - `readLogEntries` in `src/controller/diagnostics/read-log.ts`: `readLogEntries(stateDirectory: string, selection: { workspace?: string; host?: string; request?: string }): { entries: LogEntry[]; unreadable: number }` (M0-S4-T04)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `OpenRefusal` in `src/controller/store/store.ts`: `type OpenRefusal = "not_writable" | "locked" | "migration_failed" | "newer_schema"` (M0-S2-T01b)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource }): Promise<Outcome<Controller, "start_failed">>` (M0-S4-T01)

**Goal.** An error names objects as the person knows them, its request identifier leads to the log, and a failed start names its cause.

**Steps**
1. Export `newRequestId`: 3 random bytes as 6 hexadecimal digits.
2. Export `reportError`. It logs one entry with the level `error`, the event `request.failed`, the message `what`, and the `request`, `code` and `cause` of the body with the external text after the cause. It returns the body.
3. Export `unexpectedError`. It logs the text and the stack of `error` in `cause` of an entry `request.failed`. It returns a body with the code `internal-error`, a cause that is not known, and the next step `Run "mindhead logs" and examine the entry with the request <request>.`
4. Export `nameOf`. It gives the name of the record in quotes, for example `"fix-timer"`. Without a readable record it gives `<kind> <id>`.
5. Export `containerOutput`. A `success` gives the text as `outsideText` with the source `agent`. Each other outcome gives `known: false` with its message as the cause, never an empty text.
6. In `startController`, a step that is not a `success` gives `failure("start_failed", renderError(body))`. `what` is `The controller did not start.` The code is `file-not-writable` for the directories and `store-not-writable` for the store. The cause is the message of the step.
7. The next steps are: for the directories and `not_writable`, `Make sure that you can write to <directory> and that the disk has free space.`; for `locked`, `Stop the other controller, then start this one again.`; for `migration_failed`, `Keep the copy of the store and install the earlier version of Mindhead.`; for `newer_schema`, `Install the newer version of Mindhead again.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-4: the request identifier of an error is in the log` | `src/controller/diagnostics/request-errors.test.ts` | After `reportError` of a body with the request `7f3a9c`, `readLogEntries` with `{ request: "7f3a9c" }` gives one entry with the code of the body. |
| `DGN-20: an error names the workspace by its name` | same | `nameOf` of a stored workspace `fix-timer` gives `"fix-timer"` with its quotes. For an absent one it gives `workspace dddddddddd`. |
| `DGN-23: an unexpected error shows no stack and no path` | same | `renderError` of `unexpectedError` for `new Error("boom")` has no `boom`, no `.ts` and no `    at `. The entry in the log has `boom` and `    at `. |
| `DGN-15: an output without an answer is not known` | same | `unknown("timeout", "no answer in 10 seconds")` gives `{ known: false, cause: "no answer in 10 seconds" }`. `success("")` gives `known: true`. |
| `DGN-16: a second controller names the cause of its failed start` | same | A second `startController` on the same home gives `failure` with a message of four lines. The second starts with `Cause: The store is in use by process`, the third is `Next step: Stop the other controller, then start this one again.` |

**Acceptance**

```sh
bun test src/controller/diagnostics/request-errors.test.ts src/controller/components/start-controller.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The stack of an error goes only into the log.
- [ ] No message of `startController` has a text of `OpenRefusal`, for example `newer_schema`.

### M0-S4-T08 Tell a problem one time

- Size: small
- Depends on: M0-S4-T07
- Implements: DGN-21, DGN-22
- Read: docs/specs/quality/diagnostics.md section 4.5
- Files: create `src/controller/diagnostics/problems.ts`; create `src/controller/diagnostics/problems.test.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `Problem` in `src/controller/diagnostics/problems.ts`: `type Problem = { key: string; error: ErrorBody; since: number }`
  - `Problems` in `src/controller/diagnostics/problems.ts`: `interface Problems { raise(key: string, error: ErrorBody): void; end(key: string): void; present(): readonly Problem[]; onChange(listener: (event: { kind: "raised" | "changed" | "ended"; problem: Problem }) => void): () => void }`
  - `createProblems` in `src/controller/diagnostics/problems.ts`: `createProblems(clock: Clock): Problems`
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; clock: Clock; ids: IdSource; registry: SecretRegistry; problems: Problems; stop(): Promise<void> }`
  - `Controller.problems` in `src/controller/components/start-controller.ts`: `problems: Problems`
- Uses:
  - `ErrorBody` in `src/shared/errors/error-message.ts`: `type ErrorBody = { code: ErrorCode; outcome: "failure" | "not known"; what: string; cause: string; next: string; request: string; external?: string }` (M0-S4-T06)
  - `makeError` in `src/shared/errors/error-message.ts`: `makeError(input: Omit<ErrorBody, "cause"> & { cause: ErrorCause }): ErrorBody` (M0-S4-T06)
  - `newRequestId` in `src/controller/diagnostics/request-errors.ts`: `newRequestId(ids: IdSource): string` (M0-S4-T07)
  - `createLogger` in `src/controller/diagnostics/logger.ts`: `createLogger(options: { file: string; component: LogEntry["component"]; clock: Clock; registry: SecretRegistry; onLogFailure: (message: string) => void }): Logger` (M0-S4-T03)
  - `Store.onWriteFailure` in `src/controller/store/store.ts`: `onWriteFailure(listener: (failure: { message: string; requested: boolean }) => void): () => void` (M0-S2-T04)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource }): Promise<Outcome<Controller, "start_failed">>` (M0-S4-T01)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A problem that continues gives one message, and its end is visible to each reader.

**Steps**
1. Export `Problem`, `Problems` and `createProblems`. The problems are in memory only. A reader that comes later gets them from `present()`.
2. `raise` of a new key adds the problem with `since: clock.now()` and calls each listener with `raised`. For a present key with the same `code` and `cause` it does nothing. For a different code or cause it replaces the error, keeps `since` and calls the listeners with `changed`.
3. `end` removes the key and calls the listeners with `ended`. For an absent key it does nothing. A `raise` after an `end` is a new problem.
4. `onChange` returns a function that removes the listener.
5. In `startController`, add `problems` to `Controller`. `onLogFailure` raises `log-write` with the code `file-not-writable`. `store.onWriteFailure` raises `store-write` with the code `store-not-writable`.
6. For the two, `next` is `Make sure that the disk has free space.`, and `what` is `The log cannot be written.` or `The store did not save a change.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-21: ten equal raises give one message, a return gives two` | `src/controller/diagnostics/problems.test.ts` | 10 equal `raise` calls give 1 call of the listener, with `raised`. After `end` and one more `raise`, the kinds are `raised`, `ended`, `raised`. |
| `DGN-21: a changed cause gives one more message` | same | A `raise` with a different cause gives `changed`, and `since` is the time of the first `raise`. |
| `DGN-22: an ended problem is not present` | same | After `end`, `present()` is `[]`, and the last event is `ended` with the key. |

**Acceptance**

```sh
bun test src/controller/diagnostics/problems.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The comparison of two errors does not use the request identifier.
- [ ] The controller has one object of the type `Problems`.

### M0-S4-T09 Run background tasks safely

- Size: small
- Depends on: M0-S4-T08
- Implements: DGN-41, DGN-42
- Read: docs/specs/quality/diagnostics.md section 4.8; docs/build/conventions.md section 5.1 rule 5
- Files: create `src/controller/diagnostics/background.ts`; create `src/controller/diagnostics/background.test.ts`
- Gives:
  - `runBackgroundTask` in `src/controller/diagnostics/background.ts`: `runBackgroundTask(context: { logger: Logger; problems: Problems; ids: IdSource }, name: string, task: () => Promise<Outcome<true>>): Promise<void>`
- Uses:
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void; setLevel(level: LogInput["level"]): void }` (M0-S4-T04)
  - `logEvents` in `src/controller/diagnostics/events.ts`: `const logEvents // one function per row of table 2 returning LogInput; hostState(host: string, from: string, to: string): LogInput; workspaceState has its own member signature` (M0-S4-T04)
  - `createLogger` in `src/controller/diagnostics/logger.ts`: `createLogger(options: { file: string; component: LogEntry["component"]; clock: Clock; registry: SecretRegistry; onLogFailure: (message: string) => void }): Logger` (M0-S4-T03)
  - `createSecretRegistry` in `src/controller/diagnostics/redact.ts`: `createSecretRegistry(): SecretRegistry` (M0-S4-T03)
  - `readLogEntries` in `src/controller/diagnostics/read-log.ts`: `readLogEntries(stateDirectory: string, selection: { workspace?: string; host?: string; request?: string }): { entries: LogEntry[]; unreadable: number }` (M0-S4-T04)
  - `Problems` in `src/controller/diagnostics/problems.ts`: `interface Problems { raise(key: string, error: ErrorBody): void; end(key: string): void; present(): readonly Problem[]; onChange(listener: (event: { kind: "raised" | "changed" | "ended"; problem: Problem }) => void): () => void }` (M0-S4-T08)
  - `createProblems` in `src/controller/diagnostics/problems.ts`: `createProblems(clock: Clock): Problems` (M0-S4-T08)
  - `makeError` in `src/shared/errors/error-message.ts`: `makeError(input: Omit<ErrorBody, "cause"> & { cause: ErrorCause }): ErrorBody` (M0-S4-T06)
  - `newRequestId` in `src/controller/diagnostics/request-errors.ts`: `newRequestId(ids: IdSource): string` (M0-S4-T07)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A failed task is logged with its name and told one time, and all other work continues.

**Steps**
1. Export `runBackgroundTask`. It catches a throw of `task`: this is a top handler of conventions section 5.1. The returned promise never rejects.
2. A throw, a `failure` and an `unknown` make a request identifier and log `logEvents.errorOutsideRequest(name, request, cause)`. For a throw, the cause is the text and the stack of the error. For the others it is the message and the external text.
3. Then raise the problem `task:<name>` with the code `internal-error`, the text `The task "<name>" failed.` and the next step `Run "mindhead logs" and examine the entry with the request <request>.`
4. The cause in the problem is the message of the `failure` or the `unknown`. For a throw it is not known.
5. The cause text of a throw contains the request identifier and is thus new in each run. For a throw, raise the problem only if `problems.present()` does not have the key.
6. A `success` calls `problems.end("task:<name>")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-41: a failed task is logged and others continue` | `src/controller/diagnostics/background.test.ts` | Start a task `check` that throws `new Error("boom")` and a task `renew` that counts. The two promises resolve, `renew` ran 1 time, and the log has one entry `error.outside_request` with `check` in its message and `boom` in its cause. |
| `DGN-42: ten failed runs tell the person once` | same | 10 runs that throw and 10 runs of a different task with the same `failure` give 2 events `raised` and no `changed`. The cause of the second problem is the message of the `failure`, and each `next` starts with `Run "mindhead logs"`. |
| `DGN-42: a success ends the problem` | same | After a run with `success`, `present()` does not have the key `task:check`. |

**Acceptance**

```sh
bun test src/controller/diagnostics/background.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of an unexpected throw goes to the log and not into the problem (DGN-23).
- [ ] The function starts no timer: the caller gives the schedule.

### M0-S4-T10 Keep a supervisor log in memory and copy it

- Size: medium
- Depends on: M0-S4-T04
- Implements: DGN-11, DGN-12, DGN-46, DGN-47, DGN-48, DGN-50
- Read: docs/specs/quality/diagnostics.md section 4.4
- Files: create `src/shared/log/memory-log.ts`; create `src/shared/log/memory-log.test.ts`; create `src/controller/diagnostics/supervisor-log.ts`; create `src/controller/diagnostics/supervisor-log.test.ts`
- Gives:
  - `SUPERVISOR_LOG_LIMIT_BYTES` in `src/shared/log/memory-log.ts`: `const SUPERVISOR_LOG_LIMIT_BYTES = 1048576`
  - `MemoryLog` in `src/shared/log/memory-log.ts`: `interface MemoryLog { log(input: LogInput): void; newest(): string }`
  - `createMemoryLog` in `src/shared/log/memory-log.ts`: `createMemoryLog(clock: Clock, limit?: number): MemoryLog`
  - `keepSupervisorLog` in `src/controller/diagnostics/supervisor-log.ts`: `keepSupervisorLog(context: { stateDirectory: string; clock: Clock; logger: Logger; registry: SecretRegistry }, workspaceId: string, fetchLog: () => Promise<Outcome<string>>): Promise<Outcome<string, "not_writable">>`
  - `readSupervisorLog` in `src/controller/diagnostics/supervisor-log.ts`: `readSupervisorLog(stateDirectory: string, workspaceId: string): Promise<Outcome<Found<OutsideText>, "not_readable">>`
- Uses:
  - `LogInput` in `src/shared/log/log-entry.ts`: `type LogInput = { level: "error" | "warn" | "info" | "debug"; event: string; message: string; request?: string; workspace?: string; host?: string; project?: string; result?: "success" | "failure" | "not known"; code?: string; cause?: string; about?: LogSubject }` (M0-S4-T03)
  - `formatLogEntry` in `src/shared/log/log-entry.ts`: `formatLogEntry(entry: LogEntry): string` (M0-S4-T01)
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void; setLevel(level: LogInput["level"]): void }` (M0-S4-T04)
  - `createLogger` in `src/controller/diagnostics/logger.ts`: `createLogger(options: { file: string; component: LogEntry["component"]; clock: Clock; registry: SecretRegistry; onLogFailure: (message: string) => void }): Logger` (M0-S4-T03)
  - `SecretRegistry` in `src/controller/diagnostics/redact.ts`: `interface SecretRegistry { add(secret: Secret): void; redact(text: string): string }` (M0-S4-T03)
  - `createSecretRegistry` in `src/controller/diagnostics/redact.ts`: `createSecretRegistry(): SecretRegistry` (M0-S4-T03)
  - `writePrivateFile` in `src/controller/data-model/private-file.ts`: `writePrivateFile(path: string, data: string | Uint8Array): Promise<Outcome<true, "not_writable">>` (M0-S3-T12)
  - `readPrivateFile` in `src/controller/data-model/private-file.ts`: `readPrivateFile(path: string): Promise<Outcome<Found<string>, "not_readable">>` (M0-S3-T12)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The supervisor has a log buffer for its later use, and the controller can copy it within 5 seconds.

**Steps**
1. In `memory-log.ts`, export `SUPERVISOR_LOG_LIMIT_BYTES = 1048576 // DGN-11`, `MemoryLog` and `createMemoryLog`. The component of each entry is `supervisor`. It formats with `formatLogEntry` and keeps lines in memory.
2. Above the limit (the default is the constant) it drops the oldest full lines. `newest` joins the lines, the oldest first. The module writes no file.
3. In `supervisor-log.ts`, export `SUPERVISOR_LOG_WAIT_MS = 5000 // DGN-48` and `keepSupervisorLog`. `fetchLog` asks the supervisor. If it does not answer before the time limit of `context.clock`, the result is `unknown("timeout", "the supervisor gave no log in 5 seconds")`.
4. For each outcome of `fetchLog` that is not `success`, and for the time limit, log an entry with the level `warn`, the event `supervisor.log_absent`, the workspace, the code `workspace-no-answer` and the message as the cause. Return the outcome. The caller continues its stop.
5. For a `success`, cut the text at a line start so that the newest part has at most the limit, apply `registry.redact`, and write it with `writePrivateFile` to `<stateDirectory>/supervisor-<workspaceId>-<clock.now()>.log`. The result is this path.
6. Export `readSupervisorLog`. It reads the file of the workspace with the highest time in its name and gives `outsideText` with the source `agent`, or `ABSENT` without a file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-11: the answer has the newest entries and at most 1 MiB` | `src/shared/log/memory-log.test.ts` | After 2048 entries with a message of 1024 characters that starts with its number, `newest()` has at most 1048576 bytes, its last line has the number 2048, and no line has the number 1. |
| `DGN-46: the memory log writes no file` | same | The text of `src/shared/log/memory-log.ts` contains no `node:fs` and no `Bun.write`. |
| `DGN-50: the supervisor log takes no work of the person` | same | An entry with the extra field `text: "my prompt"`, given with a cast, is in `newest()` without `my prompt`. |
| `DGN-47: the log is kept in a file before a stop` | `src/controller/diagnostics/supervisor-log.test.ts` | `fetchLog` gives `success` with two lines, one with a value of the registry. The file of the returned path has the two lines with `[secret]` and the mode `0600`. |
| `DGN-48: a silent supervisor gives up after 5 seconds` | same | With a `fetchLog` that never ends, `advance(4999)` leaves the promise open and `advance(1)` gives `unknown` with `timeout`. The log has one entry `supervisor.log_absent` with the cause. |
| `DGN-12: the kept log is text from outside` | same | With two kept files, `readSupervisorLog` gives an `OutsideText` with the source `agent` and the text of the newer one. Without a file it gives `found: false`. |

**Acceptance**

```sh
bun test src/shared/log/memory-log.test.ts src/controller/diagnostics/supervisor-log.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The false `fetchLog` is in the test file only.
- [ ] `src/shared/log/` imports nothing from `src/controller/`.

**Out of scope.** The supervisor and the link request (M2-S5), the stop of a workspace (M2-S8).

### M0-S4-T11 Record a fatal error and tell it at the next start

- Size: medium
- Depends on: M0-S4-T01b, M0-S4-T09
- Implements: DGN-43, DGN-44
- Read: docs/specs/quality/diagnostics.md section 4.8
- Files: create `src/controller/components/fatal.ts`; create `src/controller/components/fatal.test.ts`; change `src/controller/components/start-controller.ts`; change `scripts/dev/controller.ts`; change `src/controller/diagnostics/events.ts`; change `src/controller/diagnostics/events.test.ts`
- Gives:
  - `endAfterError` in `src/controller/components/fatal.ts`: `endAfterError(logger: Logger, error: unknown, exit: (code: number) => void): void`
  - `tellLastEnd` in `src/controller/components/fatal.ts`: `tellLastEnd(context: { stateDirectory: string; logger: Logger; problems: Problems; ids: IdSource }): void`
  - `scripts/dev/controller.ts`: `bun scripts/dev/controller.ts [--seed] [--fatal] (prints READY <pid>, stops at SIGTERM)`
- Uses:
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void; setLevel(level: LogInput["level"]): void }` (M0-S4-T04)
  - `logEvents` in `src/controller/diagnostics/events.ts`: `const logEvents // one function per row of table 2 returning LogInput; hostState(host: string, from: string, to: string): LogInput; workspaceState has its own member signature` (M0-S4-T04)
  - `readLogEntries` in `src/controller/diagnostics/read-log.ts`: `readLogEntries(stateDirectory: string, selection: { workspace?: string; host?: string; request?: string }): { entries: LogEntry[]; unreadable: number }` (M0-S4-T04)
  - `Problems` in `src/controller/diagnostics/problems.ts`: `interface Problems { raise(key: string, error: ErrorBody): void; end(key: string): void; present(): readonly Problem[]; onChange(listener: (event: { kind: "raised" | "changed" | "ended"; problem: Problem }) => void): () => void }` (M0-S4-T08)
  - `makeError` in `src/shared/errors/error-message.ts`: `makeError(input: Omit<ErrorBody, "cause"> & { cause: ErrorCause }): ErrorBody` (M0-S4-T06)
  - `newRequestId` in `src/controller/diagnostics/request-errors.ts`: `newRequestId(ids: IdSource): string` (M0-S4-T07)
  - `unexpectedError` in `src/controller/diagnostics/request-errors.ts`: `unexpectedError(logger: Logger, request: string, what: string, error: unknown): ErrorBody` (M0-S4-T07)
  - `renderError` in `src/shared/errors/error-message.ts`: `renderError(body: ErrorBody): string` (M0-S4-T06)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource }): Promise<Outcome<Controller, "start_failed">>` (M0-S4-T01)

**Goal.** A controller that ends because of an error writes the cause, and the next one tells the time and the log command.

**Steps**
1. Add to `logEvents` the makers `controllerFatal(cause)` (event `controller.fatal`, level `error`, code `internal-error`) and `controllerFatalTold(time)` (event `controller.fatal_told`, level `info`). The test of the 17 makers gets the two new ones and the number 19.
2. In `fatal.ts`, export `endAfterError`. It logs `controller.fatal` with the text and the stack of the error as the cause, then calls `exit(1)`.
3. Export `tellLastEnd`. If the newest entry `controller.fatal` has no later entry `controller.fatal_told`, raise the problem `last-end` and log `controller.fatal_told`.
4. The problem has the code `internal-error`, the text `The controller ended because of an error at <time of the entry>.`, a cause that is not known, and the next step `Run "mindhead logs" to see the entries.`
5. `startController` calls `tellLastEnd` after the store is open. A throw in `startController` after the logger exists logs `controller.fatal`, closes the store if it is open, and gives `failure("start_failed", renderError(unexpectedError(...)))`.
6. In `scripts/dev/controller.ts`, handlers for `uncaughtException` and `unhandledRejection` log `logEvents.errorOutsideRequest("process", <request>, <text and stack>)` and keep the process.
7. With `--fatal`, the script calls `endAfterError` with `new Error("test end")` and `process.exit` after `READY`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-43: the last entry has the level error and the cause` | `src/controller/components/fatal.test.ts` | Run the script with `--fatal`: the exit code is 1, and the last line of `controller.log` has the event `controller.fatal`, the level `error` and `test end` in its cause. |
| `DGN-44: the next start tells the time and the command once` | same | Then `startController` on the same home has one entry in `problems.present()` with the key `last-end`, the `time` of the log entry in `what` and `mindhead logs` in `next`. After `stop`, a third start has none. |

**Acceptance**

```sh
bun test src/controller/components/fatal.test.ts src/controller/diagnostics/events.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No handler returns a success after an error.
- [ ] Only `scripts/dev/controller.ts` gives `process.exit` to `endAfterError`.

### M0-S4-T12 Keep secret and login files on this machine

- Size: small
- Depends on: M0-S4-T03
- Implements: CMP-2
- Read: docs/specs/interfaces/data-model.md section 4 "Files on the machine of the person"
- Files: create `src/controller/components/private-values.ts`; create `src/controller/components/private-values.test.ts`
- Gives:
  - `PrivateValues` in `src/controller/components/private-values.ts`: `interface PrivateValues { get(key: string): Promise<Outcome<Found<Secret>, PrivateValuesRefusal>>; set(key: string, value: Secret): Promise<Outcome<true, PrivateValuesRefusal>>; delete(key: string): Promise<Outcome<true, PrivateValuesRefusal>> }`
  - `PrivateValuesRefusal` in `src/controller/components/private-values.ts`: `type PrivateValuesRefusal = "not_readable" | "damaged" | "not_writable"`
  - `openPrivateValues` in `src/controller/components/private-values.ts`: `openPrivateValues(path: string, registry: SecretRegistry): PrivateValues`
- Uses:
  - `readPrivateFile` in `src/controller/data-model/private-file.ts`: `readPrivateFile(path: string): Promise<Outcome<Found<string>, "not_readable">>` (M0-S3-T12)
  - `writePrivateFile` in `src/controller/data-model/private-file.ts`: `writePrivateFile(path: string, data: string | Uint8Array): Promise<Outcome<true, "not_writable">>` (M0-S3-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `SecretRegistry` in `src/controller/diagnostics/redact.ts`: `interface SecretRegistry { add(secret: Secret): void; redact(text: string): string }` (M0-S4-T03)
  - `createSecretRegistry` in `src/controller/diagnostics/redact.ts`: `createSecretRegistry(): SecretRegistry` (M0-S4-T03)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource }): Promise<Outcome<Controller, "start_failed">>` (M0-S4-T01)

**Goal.** Private values go only to the login file and the key file of the configuration directory.

**Steps**
1. Export the two types and `openPrivateValues`. The file is one JSON object from the key to the value. The caller gives `controllerFiles(dirs).loginFile` or `controllerFiles(dirs).keyFile`.
2. Each call reads the file with `readPrivateFile`. An absent file is an empty object. A file that is not an object of texts gives `failure("damaged", "<path> is not a JSON object of texts")`, without a part of its contents.
3. `set` and `delete` read, change one key and write with `writePrivateFile`. After a read that is not a `success`, they write nothing and return its outcome.
4. The calls of one object run one after the other, thus two `set` calls at the same time keep the two values.
5. Add each value that is read or set to `registry`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-2: a secret is only in the private file of the configuration directory` | `src/controller/components/private-values.test.ts` | On a started controller, set a random value in the login file and one in the key file, and log the two in `cause`. A search of all files below `MINDHEAD_HOME` finds each value only in `config/logins.json` or `config/keys.json`. The two files have the mode `0600`. |
| `CMP-2: a damaged file is not overwritten` | same | With the contents `{"a":`, `get`, `set` and `delete` give `failure` with `damaged`, and the bytes stay. |
| `CMP-2: two changes at the same time keep the two values` | same | Two `set` calls without `await` between them: `get` gives the two values. |

**Acceptance**

```sh
bun test src/controller/components/private-values.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No record and no log holds a value of these files.
- [ ] No message contains a value of these files.

### M0-S4-T13 Add the demonstration of the sprint

- Size: small
- Depends on: M0-S4-T05, M0-S4-T10, M0-S4-T11, M0-S4-T12
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m0-s4.ts`
- Gives: none
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource }): Promise<Outcome<Controller, "start_failed">>` (M0-S4-T01)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; clock: Clock; ids: IdSource; registry: SecretRegistry; problems: Problems; stop(): Promise<void> }` (M0-S4-T08)
  - `runBackgroundTask` in `src/controller/diagnostics/background.ts`: `runBackgroundTask(context: { logger: Logger; problems: Problems; ids: IdSource }, name: string, task: () => Promise<Outcome<true>>): Promise<void>` (M0-S4-T09)
  - `scripts/dev/controller.ts`: `bun scripts/dev/controller.ts [--seed] [--fatal] (prints READY <pid>, stops at SIGTERM)` (M0-S4-T11)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** One script shows the logs, the error form and the problems.

**Steps**
1. Make a temporary directory and use it as `MINDHEAD_HOME`. Step 1 calls `startController` and prints the first line of `controller.log`.
2. Step 2 adds a random `Secret` to `registry`, logs an entry with it in `cause` and prints the line, which has `[secret]`.
3. Step 3 calls `startController` a second time on the same home and prints the message of the `failure`.
4. Step 4 runs with `runBackgroundTask` a task with a `failure` two times and prints the one entry of `problems.present()`.
5. Step 5 stops the controller, runs `scripts/dev/controller.ts --fatal` with the same home, calls `startController` again and prints the text of the problem `last-end`.
6. Print `STEP <n> OK: <text>` after each step and `M0-S4 DEMO PASSED` as the last line. Exit with 1 at the first step whose result is different. In a `finally` block, end each child and remove the directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m0-s4.ts
bun run check
```

Expected: `STEP 1 OK` to `STEP 5 OK` and the last line `M0-S4 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script leaves no process and no directory.
- [ ] The script compares each result in code before it prints `OK`.

### M0-S4-T14 Add the exit demonstration of the milestone

- Size: small
- Depends on: M0-S4-T13
- Implements: none
- Read: docs/build/roadmap.md "M0 foundation"
- Files: create `scripts/demo/m0.ts`
- Gives: none
- Uses:
  - `scripts/dev/controller.ts`: `bun scripts/dev/controller.ts [--seed] [--fatal] (prints READY <pid>, stops at SIGTERM)` (M0-S4-T11)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource }): Promise<Outcome<Controller, "start_failed">>` (M0-S4-T01)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; clock: Clock; ids: IdSource; registry: SecretRegistry; problems: Problems; stop(): Promise<void> }` (M0-S4-T08)
  - `Store.badRecords` in `src/controller/store/store.ts`: `badRecords(): readonly BadRecord[]` (M0-S2-T10)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** `bun scripts/demo/m0.ts` does the five steps of the exit demonstration.

**Steps**
1. Step 1 runs `bun run check` and needs the exit code 0.
2. Step 2 starts `scripts/dev/controller.ts --seed` with a temporary `MINDHEAD_HOME` and waits for the line `READY`. Step 3 sends `SIGKILL`, starts the script again without `--seed` and waits for `READY`.
3. Step 4 ends the script with `SIGTERM`, calls `startController`, reads one record of each of the three kinds and calls `stop`. Then it adds the row with the kind `project`, the key `["BAD"]`, the value `{}` and the revision 99 to `state/store.db` with `bun:sqlite`.
4. In the same step, it calls `startController` again and prints each entry of `badRecords()` as `<kind> <key>: <cause>`.
5. Step 5 prints the last five lines of `controller.log`, and the path and the mode of each of the four paths of `Controller.directories`. Each mode is `0700`.
6. Print `STEP <n> OK: <text>` after each step and `M0 DEMO PASSED` as the last line. Exit with 1 at the first step whose result is different. In a `finally` block, end each child and remove the directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/demo/m0.ts
bun run check
```

Expected: `STEP 1 OK` to `STEP 5 OK`, four lines with `0700` and the last line `M0 DEMO PASSED`; exit code 0.

**Done when**
- [ ] Step 4 shows `project ["BAD"]:` with a cause.
- [ ] The script leaves no process and no directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| CMP-2 | For a project on a remote host, the originals of login and secret stay on the machine of the person. | M3-S16 |
| DGN-3 | Each event of table 2, caused through its subsystem, gives its entry. | M6-S4 |
| DGN-4 | The server puts the identifier of an error answer into the log entries of the request. | M3-S1 |
| DGN-12 | The CLI shows a supervisor log as text from outside with its workspace. | M3-S15 |
| DGN-13 | The command `mindhead logs`. | M3-S15 |
| DGN-14 | A command changes the level of a running controller. | M3-S15 |
| DGN-15 | The output of each container of a workspace on request. | M2-S11 |
| DGN-16 | The server answers each error of the list in this form. | M3-S1 |
| DGN-22 | The window removes the message of an ended problem. | M4-S13 |
| DGN-39 | The CLI opens the explanation of a workspace in `error` with one command. | M3-S15 |
| DGN-39 | The window opens the explanation in one action. | M4-S12 |
| DGN-47 | A stop of a real workspace copies the supervisor log. | M2-S8 |
| DGN-50 | The real supervisor writes no secret and no work of the person. | M2-S11 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun test src/controller/diagnostics src/controller/components src/shared
bun run trace M0-S4
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/demo/m0.ts
bun scripts/dev/demo-m0-s4.ts
```

Expected: the first ends with `M0 DEMO PASSED`, the second with `M0-S4 DEMO PASSED`. Step 3 of the second shows `Cause:` and `Next step:`.
