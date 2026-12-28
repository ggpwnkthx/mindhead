# M0-S4 Logs, error messages and controller start

Milestone: M0 foundation
Sprint: M0-S4
Depends on: M0-S3
Requirements: CMP 1-2; DGN 1-24, 39-48, 50
Specifications: docs/specs/controller/components.md, docs/specs/quality/diagnostics.md
Tasks: 14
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
- D3: `bun scripts/dev/controller.ts` starts the controller on an isolated home, opens the store and writes the log. A failed start names its cause. The controller keeps the explanations of failed workspace starts (DGN-39, DGN-40) (M0-S4-T01, M0-S4-T05, M0-S4-T07).
- D4: An error outside a request is logged and does not stop the process (M0-S4-T09, M0-S4-T11).
- D5: `bun scripts/demo/m0.ts` passes (M0-S4-T14).

## Tasks

### M0-S4-T01 Start the controller and write its first log

- Size: medium
- Depends on: none
- Implements: CMP-1, DGN-1, DGN-2
- Read: docs/specs/quality/diagnostics.md section 4.2 with table 1
- Files: create `src/shared/log/log-entry.ts`; create `src/controller/diagnostics/logger.ts`; create `src/controller/components/start-controller.ts`; create `scripts/dev/controller.ts`; create `src/controller/components/start-controller.test.ts`

**Goal.** A controller process makes its directories, opens the store, logs its start and keeps its records across a restart.

**Steps**
1. `log-entry.ts`: export `type LogInput` with the fields of table 1 without `time` and `component`, and `formatLogEntry(entry): string`, which gives one line of JSON with a final newline.
2. `logger.ts`: export `createLogger(options: { file: string; component: "controller" | "server" | "supervisor" | "gate"; clock: Clock }): Logger` with `log(input: LogInput): void`. It appends synchronously to the file and makes it with mode `0600`.
3. `start-controller.ts`: export `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource }): Promise<Outcome<Controller, string>>` with `Controller = { directories, store, logger, stop(): Promise<void> }`.
4. It runs: `resolveDirectories` and `makeDirectories` of `src/controller/installation/directories.ts`; `createLogger` with `controllerFiles(dirs).logFile("controller.log")`; `openStore` with `ALL_RECORD_KINDS`; log `controller.start` with `PRODUCT_VERSION`.
5. `stop` logs `controller.end` and closes the store. A failure of a step is returned with its message.
6. `scripts/dev/controller.ts` calls `startController` with `process.env`, prints `READY <pid>` and waits. On `SIGTERM` it calls `stop`. With `--seed` it first writes one host, one project and one workspace in one `transact`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-1: the records of host, project and workspace stay after a restart` | `src/controller/components/start-controller.test.ts` | Start the script with `--seed`, kill it with `SIGKILL` after `READY`, call `startController`: the three records are there. |
| `DGN-1: each log line is one JSON object with the fields of table 1` | same | Parse each line: `time`, `level`, `component`, `event`, `message` are there. |
| `DGN-2: the log is in the state directory with the mode 0600` | same | Path and mode, also with `process.umask(0)`. |

**Acceptance**

```sh
bun test src/controller/components/start-controller.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `Controller` is the only place that holds the open store.
- [ ] The test ends each child process.

### M0-S4-T02 Rotate the log files and limit them

- Size: small
- Depends on: M0-S4-T01
- Implements: DGN-45, DGN-8, DGN-9
- Read: docs/specs/quality/diagnostics.md section 4.4
- Files: create `src/controller/diagnostics/log-files.ts`; create `src/controller/diagnostics/log-files.test.ts`; change `src/controller/diagnostics/logger.ts`

**Goal.** The log files never exceed their size and age limits.

**Steps**
1. Export `LOG_FILE_LIMIT_BYTES = 5 * 1048576 // DGN-45`, `LOG_TOTAL_LIMIT_BYTES = 50 * 1048576 // DGN-8`, `LOG_AGE_LIMIT_MS = 14 * 86400000 // DGN-9`.
2. When `controller.log` has 5 MiB or more, rename it to `controller-<time>.log` before the next entry.
3. Export `pruneLogs(stateDirectory, clock)`: each `*.log` file counts, supervisor logs too. Delete each file whose newest entry `time` is older than the age limit. Then delete the oldest files until the sum is at most the total limit.
4. A file whose newest entry is not readable is judged by its modification time.
5. The logger calls `pruneLogs` after each rename and at the start.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-45: 12 MiB of entries give three files of at most 5 MiB` | `src/controller/diagnostics/log-files.test.ts` | Three files; none above 5 MiB plus one entry. |
| `DGN-8: the oldest file goes when the sum is above 50 MiB` | same | With prepared files, the oldest is absent and the sum is below the limit. |
| `DGN-9: a file with only old entries goes after 15 days` | same | Advance the clock 15 days, write one entry: each older file is absent. |

**Acceptance**

```sh
bun test src/controller/diagnostics/log-files.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The current file is never deleted.

### M0-S4-T03 Keep secrets and user text out of the log

- Size: medium
- Depends on: M0-S4-T01
- Implements: DGN-5, DGN-6, DGN-7, DGN-10
- Read: docs/specs/quality/diagnostics.md section 4.3
- Files: create `src/controller/diagnostics/redact.ts`; create `src/controller/diagnostics/redact.test.ts`; change `src/controller/diagnostics/logger.ts`; change `src/shared/log/log-entry.ts`

**Goal.** No secret value and no text of the person can reach a log line, and a log that cannot be written does not stop the work.

**Steps**
1. `redact.ts`: export `createSecretRegistry(): { add(secret: Secret): void; redact(text: string): string }`. `redact` replaces each known value with `[secret]`, the longest first.
2. `createLogger` takes the options `registry` and `onLogFailure`, and applies `redact` to each text field of an entry, `cause` included.
3. `LogInput` has no field for free data. Work of the person goes in only as `about?: { kind: "prompt" | "message" | "terminal" | "file"; bytes: number; id?: string }`.
4. `message` is a fixed sentence of the caller; external text goes only into `cause`. Say this in the type comment.
5. If the append fails, `log` returns normally and calls `onLogFailure(message)` once. It calls it again only after an append succeeded in between.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-5: a known secret value is never in the log` | `src/controller/diagnostics/redact.test.ts` | Five values of the secret set, logged in `message` and `cause` at `debug`: none is in the file. |
| `DGN-6: an external text shows [secret]` | same | A git address with a token in `cause` has `[secret]`. |
| `DGN-7: work of the person gives only size and identifier` | same | An entry `about` a prompt has `bytes` and `id`; a `text` field is refused by the type check and dropped at run time. |
| `DGN-10: a failed write tells once and does not throw` | same | A directory at the log path: three entries, no throw, one call. |

**Acceptance**

```sh
bun test src/controller/diagnostics/redact.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `formatLogEntry` writes only the fields of table 1 and `about`.

### M0-S4-T04 Write each event of table 2

- Size: medium
- Depends on: M0-S4-T02, M0-S4-T03
- Implements: DGN-3, DGN-13, DGN-14
- Read: docs/specs/quality/diagnostics.md section 4.2 with table 2
- Files: create `src/controller/diagnostics/events.ts`; create `src/controller/diagnostics/read-log.ts`; create `src/controller/diagnostics/events.test.ts`; change `src/controller/diagnostics/logger.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/store/store.ts`

**Goal.** Each event of table 2 has one maker with the fixed name and level, and entries can be selected.

**Steps**
1. `events.ts`: one function for each row of table 2 that returns a `LogInput`: `controller.start`, `controller.end`, `store.migration`, `workspace.state`, `host.state`, `link.open`, `link.close`, `engine.failure`, `server.refused`, `agent.refused`, `audit.failed`, `store.write_failed`, `store.bad_record`, `publication`, `secret.transfer`, `permission.granted`, `error.outside_request`. Each takes identifiers, names and fixed words only.
2. Add `setLevel(level)` to the logger. The default is `info`. Levels in order: `error`, `warn`, `info`, `debug`.
3. `read-log.ts`: export `readLogEntries(stateDirectory, selection: { workspace?: string; host?: string; request?: string })`, over all log files, oldest first. A line that is not JSON is skipped and counted.
4. `startController` logs `store.bad_record` for each bad record and `store.write_failed` through `store.onWriteFailure`.
5. Add `migration?: { from: number; to: number }` to the `Store` object of `openStore` and log `store.migration` if it is there.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-3: each event of table 2 has its name and level` | `src/controller/diagnostics/events.test.ts` | Call each maker, log at `info`: one line each with the level of table 2. |
| `DGN-3: a start with a bad record logs it` | same | A controller on a store with a broken row writes `store.bad_record`. |
| `DGN-13: entries are selected by workspace, host and request` | same | Two workspaces and two hosts: each selection gives only its entries. |
| `DGN-14: the level changes in a running logger` | same | `setLevel("debug")` makes a later debug entry appear. |

**Acceptance**

```sh
bun test src/controller/diagnostics/events.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The event names are written in `events.ts` only.

**Out of scope.** The calls of the events that later subsystems cause.

### M0-S4-T05 Keep the explanations of failed starts

- Size: small
- Depends on: M0-S4-T01
- Implements: DGN-39, DGN-40
- Read: docs/specs/quality/diagnostics.md section 5 "Failed start"
- Files: create `src/controller/diagnostics/failed-starts.ts`; create `src/controller/diagnostics/failed-starts.test.ts`

**Goal.** The controller keeps the 200 newest explanations and gives one with one call.

**Steps**
1. Export `FAILED_START_MAXIMUM = 200 // DGN-40`.
2. Export `recordFailedStart(store, clock, workspaceId, explanation)`: in one `transact`, put a `failedStart` record [workspaceId, time] and delete the oldest ones above the maximum.
3. Export `readExplanation(store, workspaceId): Found<{ text: string; time: number }>`: the newest of this workspace.
4. The record stays after the removal of the workspace (`removeWorkspaceRecords` keeps it).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-40: 210 failed starts keep the 200 newest after removals` | `src/controller/diagnostics/failed-starts.test.ts` | Record 210, remove the workspaces: the 10 oldest are absent. |
| `DGN-39: one call gives the full explanation of a workspace` | same | `readExplanation` returns the full newest text. |

**Acceptance**

```sh
bun test src/controller/diagnostics/failed-starts.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text is not cut here (the limits of the explanation are LFC-37 to LFC-40).

### M0-S4-T06 Build error messages with codes

- Size: medium
- Depends on: M0-S4-T01
- Implements: DGN-16, DGN-17, DGN-18, DGN-19, DGN-24
- Read: docs/specs/quality/diagnostics.md section 4.5; docs/specs/interfaces/server-interface.md "Table 28: The error codes"
- Files: create `src/shared/errors/error-codes.ts`; create `src/shared/errors/error-message.ts`; create `src/shared/errors/error-codes.snapshot.json`; create `src/shared/errors/error-message.test.ts`

**Goal.** Each error has what occurred, the cause, the next step, a code and a request identifier as separate fields.

**Steps**
1. `error-codes.ts`: `ERROR_CODES` as a constant object from each code of table 28 to its status; `type ErrorCode`.
2. The snapshot file holds the same codes and statuses. A later change can add codes, never change or remove one.
3. `error-message.ts`: `type ErrorBody = { code: ErrorCode; outcome: "failure" | "not known"; what: string; cause: string; next: string; request: string; external?: string }`.
4. Export `makeError(input)`, where `cause` is `{ known: true; text: string }` or `{ known: false }`. For not known the cause text is `The cause is not known. Request <id> has the details in the log.`
5. Export `renderError(body): string` in the form of the example of section 4.5: what, `Cause:`, `Next step:`, `Code: <code>. Request: <id>.`, and last the external text as lines that start with `> `.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-16: the three parts come in sequence and none is empty` | `src/shared/errors/error-message.test.ts` | The order in the text; an empty part is a `Bug`. |
| `DGN-17: an unknown cause says so and names the request` | same | Text and request identifier are there. |
| `DGN-18: external text comes last as a quote` | same | After the code line, each line starts with `> `. |
| `DGN-19: no code of the snapshot changed` | same | Each code of the snapshot is in `ERROR_CODES` with its status. |
| `DGN-24: the five fields are separate` | same | `what`, `cause`, `next`, `code`, `request` are own fields. |

**Acceptance**

```sh
bun test src/shared/errors/error-message.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number of codes equals the number of rows of table 28.

### M0-S4-T07 Name objects and hide internals in errors

- Size: medium
- Depends on: M0-S4-T06, M0-S4-T04
- Implements: DGN-4, DGN-15, DGN-20, DGN-23
- Read: docs/specs/quality/diagnostics.md section 4.5
- Files: create `src/controller/diagnostics/request-errors.ts`; create `src/controller/diagnostics/request-errors.test.ts`; change `src/controller/components/start-controller.ts`

**Goal.** An error names objects as the person knows them, its request identifier leads to the log, and a failed start names its cause.

**Steps**
1. Export `newRequestId(ids: IdSource): string` (6 hexadecimal digits).
2. Export `reportError(logger, request, body)`: log one entry with `request`, `code` and `cause`, and return `body`.
3. Export `unexpectedError(logger, request, what, error: unknown): ErrorBody`: code `internal-error`, cause not known. The text and stack of `error` go only into the log `cause`.
4. Export `nameOf(store, kind: "workspace" | "host" | "project", id): string`: the record name in quotes, or `<kind> <id>` if there is no readable record.
5. Export `containerOutput(read: () => Promise<Outcome<string>>): Promise<{ known: true; text: OutsideText } | { known: false; cause: string }>`. It never gives an empty text for a failed read.
6. `startController` turns each failed step into an `ErrorBody` (`store-not-writable` for the store) and returns `renderError` of it as the message.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-4: the request identifier of an error is in the log` | `src/controller/diagnostics/request-errors.test.ts` | The log has an entry with the identifier of the body. |
| `DGN-20: an error names the workspace by its name` | same | The body of a workspace `fix-timer` contains `fix-timer`. |
| `DGN-23: an unexpected error shows no stack and no path` | same | The text has no `.ts`, no ` at ` line and not the error text; the log has it. |
| `DGN-15: an output without an answer is not known` | same | `unknown` gives `known` false with the cause, not `""`. |

**Acceptance**

```sh
bun test src/controller/diagnostics/request-errors.test.ts
bun test src/controller/components/start-controller.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; then `3 pass`; exit code 0.

**Done when**
- [ ] A second `startController` on a locked store returns a message with `Cause:` and `Next step:`.

### M0-S4-T08 Tell a problem one time

- Size: small
- Depends on: M0-S4-T07
- Implements: DGN-21, DGN-22
- Read: docs/specs/quality/diagnostics.md section 4.5
- Files: create `src/controller/diagnostics/problems.ts`; create `src/controller/diagnostics/problems.test.ts`; change `src/controller/components/start-controller.ts`

**Goal.** A problem that continues gives one message, and its end is visible to each reader.

**Steps**
1. Export `createProblems(clock)` with `raise(key: string, error: ErrorBody): void`, `end(key: string): void`, `present(): readonly { key; error; since }[]` and `onChange(listener)`.
2. `raise` of a present key with the same code and cause does nothing. A changed code or cause calls the listeners once.
3. `end` removes the key and calls the listeners with an `ended` event. A later `raise` tells again.
4. Add `problems` to `Controller`. A log write failure and a failed store write raise one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-21: ten equal raises give one message, a return gives two` | `src/controller/diagnostics/problems.test.ts` | Count the listener calls: 10 raises give 1; end and raise gives a second. |
| `DGN-22: an ended problem is not present` | same | After `end`, `present()` is empty and the listener got `ended`. |

**Acceptance**

```sh
bun test src/controller/diagnostics/problems.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Problems are in memory only, and a reader gets them from `present()`.

### M0-S4-T09 Run background tasks safely

- Size: small
- Depends on: M0-S4-T08
- Implements: DGN-41, DGN-42
- Read: docs/specs/quality/diagnostics.md section 4.8; docs/build/conventions.md section 5.1 rule 5
- Files: create `src/controller/diagnostics/background.ts`; create `src/controller/diagnostics/background.test.ts`

**Goal.** A failed task is logged with its name and told one time, and all other work continues.

**Steps**
1. Export `runBackgroundTask(context: { logger; problems; ids }, name: string, task: () => Promise<Outcome<true>>): Promise<void>`.
2. Catch a throw here (this is a top handler). A throw, a `failure` and an `unknown` log `error.outside_request` with the task name.
3. Raise the problem `task:<name>` with a cause and the next step `Run "mindhead logs" and examine the entry with the request <id>.`
4. A later success of the same name calls `problems.end`.
5. The function never rejects.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-41: a failed task is logged and others continue` | `src/controller/diagnostics/background.test.ts` | Two tasks, one throws: the log has its name, the other ran. |
| `DGN-42: ten failed runs tell the person once` | same | One problem message with cause and next step. |

**Acceptance**

```sh
bun test src/controller/diagnostics/background.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The cause of an unexpected throw goes to the log, not into the message (DGN-23).

### M0-S4-T10 Keep a supervisor log in memory and copy it

- Size: medium
- Depends on: M0-S4-T03
- Implements: DGN-11, DGN-12, DGN-46, DGN-47, DGN-48, DGN-50
- Read: docs/specs/quality/diagnostics.md section 4.4
- Files: create `src/shared/log/memory-log.ts`; create `src/shared/log/memory-log.test.ts`; create `src/controller/diagnostics/supervisor-log.ts`; create `src/controller/diagnostics/supervisor-log.test.ts`

**Goal.** The supervisor has a log buffer for its later use, and the controller can copy it within 5 seconds.

**Steps**
1. `memory-log.ts`: export `SUPERVISOR_LOG_LIMIT_BYTES = 1048576 // DGN-11` and `createMemoryLog(clock, limit)` with `log(input: LogInput)` and `newest(): string`. It drops the oldest lines above the limit and writes no file.
2. It formats with `formatLogEntry`, so it has no free data field.
3. `supervisor-log.ts`: export `SUPERVISOR_LOG_WAIT_MS = 5000 // DGN-48` and `keepSupervisorLog(context, workspaceId, fetch: () => Promise<Outcome<string>>): Promise<Outcome<string>>` (the path of the file).
4. A fetch that does not answer in 5 seconds of `Clock` gives `unknown("timeout", ...)`, and the cause goes to the controller log. The caller continues.
5. Write the text, redacted and cut to the limit at its newest end, to `supervisor-<workspaceId>-<time>.log` with `writePrivateFile`.
6. Export `readSupervisorLog(stateDirectory, workspaceId): Outcome<OutsideText>` with `source` `agent`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-11: the answer has the newest entries and at most 1 MiB` | `src/shared/log/memory-log.test.ts` | Write 2 MiB: the last entry is there, the first not. |
| `DGN-46: the memory log writes no file` | same | The source of the module imports no `node:fs` and uses no `Bun.write`. |
| `DGN-50: the supervisor log takes no work of the person` | same | An extra `text` field is not in `newest()`. |
| `DGN-47: the log is kept in a file before a stop` | `src/controller/diagnostics/supervisor-log.test.ts` | A stand-in fetch: the file has its text. |
| `DGN-48: a silent supervisor gives up after 5 seconds` | same | A fetch that never ends; `advance(5000)`: `unknown`, and the log names the cause. |
| `DGN-12: the kept log is text from outside` | same | `readSupervisorLog` returns an `OutsideText` with source `agent`. |

**Acceptance**

```sh
bun test src/shared/log/memory-log.test.ts src/controller/diagnostics/supervisor-log.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The stand-in `fetch` is in the test file only.

**Out of scope.** The supervisor and the link request (M2-S5), the stop of a workspace (M2-S8).

### M0-S4-T11 Record a fatal error and tell it at the next start

- Size: medium
- Depends on: M0-S4-T08
- Implements: DGN-43, DGN-44
- Read: docs/specs/quality/diagnostics.md section 4.8
- Files: create `src/controller/components/fatal.ts`; create `src/controller/components/fatal.test.ts`; change `src/controller/components/start-controller.ts`; change `scripts/dev/controller.ts`; change `src/controller/diagnostics/events.ts`

**Goal.** A controller that ends because of an error writes the cause, and the next one tells the time and the log command.

**Steps**
1. Add the events `controller.fatal` (level `error`) and `controller.fatal_told` to `events.ts`.
2. Export `endAfterError(logger, error: unknown, exit: (code: number) => void)`: log `controller.fatal` with the redacted cause, then `exit(1)`.
3. A throw inside `startController` after the logger exists calls it.
4. `uncaughtException` and `unhandledRejection` handlers in `scripts/dev/controller.ts` log `error.outside_request` and keep the process (design rule 12). The mode `--fatal` calls `endAfterError` after `READY`.
5. At a start, if the newest `controller.fatal` entry has no later `controller.fatal_told`, raise the problem `last-end` with its time and the next step `Run "mindhead logs" to see the entries.`, then log `controller.fatal_told`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-43: the last entry has the level error and the cause` | `src/controller/components/fatal.test.ts` | Run the script with `--fatal`: exit code 1; last log line `error` with the cause. |
| `DGN-44: the next start tells the time and the command once` | same | Start again: one problem with both; a third start has none. |

**Acceptance**

```sh
bun test src/controller/components/fatal.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No handler returns a success after an error.

### M0-S4-T12 Keep secret and login files on this machine

- Size: small
- Depends on: M0-S4-T03
- Implements: CMP-2
- Read: docs/specs/interfaces/data-model.md section 4 "Files on the machine of the person"
- Files: create `src/controller/components/private-values.ts`; create `src/controller/components/private-values.test.ts`

**Goal.** Private values go only to the login file and the key file of the configuration directory.

**Steps**
1. Export `openPrivateValues(path: string, registry)` with `set(key: string, value: Secret): Promise<Outcome<true>>`, `get(key): Outcome<Found<Secret>>` and `delete(key)`.
2. The file is one JSON object. Write it with `writePrivateFile`. An absent file is empty; a file that is not readable or not JSON is a `failure`, and then `set` writes nothing.
3. Callers use `controllerFiles(dirs).loginFile` or `.keyFile`.
4. Each value read or written goes into the secret registry.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-2: a secret is only in the private file of the configuration directory` | `src/controller/components/private-values.test.ts` | Set a login and a secret; search all Mindhead directories: each value is in its one file, mode `0600`. |
| `CMP-2: a damaged file is not overwritten` | same | Broken JSON: `get` and `set` give `failure`; the bytes stay. |

**Acceptance**

```sh
bun test src/controller/components/private-values.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No record and no log holds a value of these files.

### M0-S4-T13 Add the demonstration of the sprint

- Size: small
- Depends on: M0-S4-T05, M0-S4-T09, M0-S4-T10, M0-S4-T11, M0-S4-T12
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m0-s4.ts`

**Goal.** One script shows the logs, the error form and the problems.

**Steps**
1. Use a temporary `MINDHEAD_HOME`. Step 1 starts the controller and prints the first log line.
2. Step 2 logs a text with a random secret and prints the line with `[secret]`.
3. Step 3 starts a second controller and prints its rendered error. Step 4 runs a failing background task two times and prints the one problem.
4. Step 5 runs `scripts/dev/controller.ts --fatal`, starts again and prints the problem `last-end`.
5. Print `STEP <n> OK: <text>` and `M0-S4 DEMO PASSED`. Exit with 1 at the first failure. Remove the directory and end each child.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m0-s4.ts
bun run check
```

Expected: `STEP 1 OK` to `STEP 5 OK` and `M0-S4 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script leaves no process and no directory.

### M0-S4-T14 Add the exit demonstration of the milestone

- Size: small
- Depends on: M0-S4-T13
- Implements: none
- Read: docs/build/roadmap.md "M0 foundation"
- Files: create `scripts/demo/m0.ts`

**Goal.** `bun scripts/demo/m0.ts` does the five steps of the exit demonstration.

**Steps**
1. Step 1 runs `bun run check`.
2. Step 2 starts `scripts/dev/controller.ts --seed` on a temporary `MINDHEAD_HOME` and waits for `READY`. Step 3 kills it with `SIGKILL` and starts it again without `--seed`.
3. Step 4 stops it, reads the three records, adds a `project` row with the key `["BAD"]` with `bun:sqlite`, starts again and prints `badRecords()`.
4. Step 5 prints the last five log lines and the mode of each of the four Mindhead directories.
5. Print `STEP <n> OK: <text>` for each and `M0 DEMO PASSED` last. Exit with 1 at the first failure. Remove the directory and end each child.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/demo/m0.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`; each directory shows `0700`; the last line is `M0 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The bad record of step 4 is shown with its kind, identifier and cause.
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
