# M0-S2 Store

Milestone: M0 foundation
Sprint: M0-S2
Depends on: M0-S1
Requirements: STO 1-29, 42, 55
Specifications: docs/specs/controller/store.md
Tasks: 12
New dependencies: zod (checked data for each record that comes from the store file, conventions.md section 2)

## Goal

The controller has a store on disk that confirms a change only after the disk has it.
A change is complete or absent, a second process cannot write, an old store migrates after a copy, and a bad record stays apart.

## Prerequisites

M0-S1 is done.

```sh
bun run check
bun -e 'console.log(typeof require("bun:sqlite").Database)'
```

Expected: exit code 0; `function`.

## Deliveries

- D1: A change is confirmed only after the disk has it, and a killed process loses no confirmed change (M0-S2-T01, M0-S2-T03).
- D2: A transaction saves all its writes or none, also with a refused or a slow disk (M0-S2-T03, M0-S2-T04, M0-S2-T05, M0-S2-T07).
- D3: A store with an older schema migrates after a store copy. A store with a newer schema is refused (M0-S2-T08, M0-S2-T09).
- D4: A bad record is set apart with kind, identifier and cause, and the good records still load (M0-S2-T10).
- D5: A second process cannot write to the same store (M0-S2-T06).
- D6: `runOperation` records the intention before an action and the result after it (M0-S2-T11).

## Tasks

### M0-S2-T01 Save one record durably through a writer thread

- Size: medium
- Depends on: none
- Implements: STO-1, STO-12
- Read: docs/specs/controller/store.md section 4 "Records and changes"; docs/build/conventions.md sections 2 (row "Store") and 5
- Files: create `src/shared/records/record-kind.ts`; create `src/controller/store/store.ts`; create `src/controller/store/writer-worker.ts`; create `src/controller/store/messages.ts`; create `src/controller/store/store.test.ts`; change `package.json` (by `bun add`)

**Goal.** `openStore` opens `store.db` in the state directory, and a record put through it is on disk before the store shows it.

**Steps**
1. Run `bun add --exact zod`.
2. In `record-kind.ts` export `type RecordKey = { readonly kind: string; readonly parts: readonly string[] }` and `type RecordKind<T> = { readonly name: string; readonly schema: z.ZodType<T>; readonly refs?: (value: T) => readonly RecordKey[] }`.
3. In `messages.ts` export the message types between the store and the worker: `open` (path), `commit` (id, writes `{ kind, key, value: string | null, revision }[]`), `close`, and one reply type for each.
4. In `writer-worker.ts` own the only `Database` of `bun:sqlite`: set `journal_mode=WAL` and `synchronous=FULL`; make `meta(name TEXT PRIMARY KEY, value TEXT)` and `records(kind TEXT, key TEXT, value TEXT, revision INTEGER, PRIMARY KEY(kind, key))`; write `schema_version` = `1` into `meta` for a new file; do each `commit` in one database transaction.
5. In `store.ts` export `openStore(options: { stateDirectory: string; kinds: readonly RecordKind<unknown>[]; clock: Clock }): Promise<Outcome<Store, string>>` and `CONTROLLER_SCHEMA_VERSION = 1`. Start the worker with `new Worker(new URL("./writer-worker.ts", import.meta.url).href)`.
6. `Store` has `get(kind, parts): Found<T>`, `list(kind): readonly { parts, value, revision }[]`, `put(kind, parts, value): Promise<Outcome<number, string>>` (the new revision) and `close(): Promise<void>`.
7. The store keeps all records in memory. The key column is `JSON.stringify(parts)`. `put` changes the memory only after the worker answered that the commit is on disk. A value that fails the schema gives `failure("invalid", ...)` and no write.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-12: a new store contains the controller schema version` | `src/controller/store/store.test.ts` | Close a new store. Read `meta` with `bun:sqlite`: `schema_version` is `1`. |
| `STO-1: a record is shown only after the commit` | same | Call `put`; before the `await`, `get` gives `found: false`; after it, `found: true`. |
| `STO-1: a confirmed record is there after a new open` | same | Put, close, open again, `get` gives the value and the revision. |
| `STO-1: a value that fails the schema is not saved` | same | `put` gives `failure` `invalid`; `get` and a new open give `found: false`. |

**Acceptance**

```sh
bun test src/controller/store/store.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `bun:sqlite` is imported in `writer-worker.ts` only, apart from test files.
- [ ] `zod` has an exact version in `package.json`.

**Out of scope.** Changes with more than one write (T03), disk faults (T04), bad records (T10).

### M0-S2-T02 Put the store writer into the program file

- Size: small
- Depends on: M0-S2-T01
- Implements: none
- Read: nothing more
- Files: change `scripts/build.ts`; change `scripts/build.test.ts`; change `src/controller/store/store.ts`; create `src/testing/fixtures/store/open-store.ts`

**Goal.** A compiled program can start the writer thread of the store.

**Steps**
1. In `scripts/build.ts` export `buildProgram(entry: string, outfile: string): Promise<number>`. It runs `bun build --compile --root src <entry> src/controller/store/writer-worker.ts --outfile <outfile>`. The main part calls it with `src/cli/main.ts` and `dist/mindhead` behind `if (import.meta.main)`.
2. In `store.ts` start the worker from `import.meta.url.includes("$bunfs") ? "./controller/store/writer-worker.ts" : new URL("./writer-worker.ts", import.meta.url).href`, with a comment that says why.
3. `open-store.ts` takes a state directory as its argument, opens the store with one test record kind, puts one record, closes and prints `stored`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `a compiled program starts the store writer` | `scripts/build.test.ts` | Build `open-store.ts` into a temporary directory. Run the file with `cwd` `/`. It prints `stored` and exits with 0. |

**Acceptance**

```sh
bun test scripts/build.test.ts
bun run check
```

Expected: all tests of the file pass; exit code 0.

**Done when**
- [ ] The path of the worker is written in `store.ts` and `scripts/build.ts` only.
- [ ] `dist/mindhead --version` still prints the version.

**Common mistakes.** In a compiled program `new URL(..., import.meta.url)` does not find the worker. Keep both forms of step 2.

### M0-S2-T03 Commit several writes as one change

- Size: medium
- Depends on: M0-S2-T02
- Implements: STO-5, STO-6, STO-7, STO-11
- Read: docs/specs/controller/store.md section 4 "Records and changes"
- Files: change `src/controller/store/store.ts`; change `src/controller/store/writer-worker.ts`; create `src/controller/store/faults.ts`; create `src/testing/store-child.ts`; create `src/controller/store/transaction.test.ts`

**Goal.** `transact` saves all writes of a change or none, and concurrent changes of one record both stay.

**Steps**
1. Add to `Store` the method `transact(change: (tx: Transaction) => Outcome<true, string>): Promise<Outcome<Committed, string>>`, with `Transaction` = `get`, `list`, `put`, `delete`, and `Committed = { revision: number; changes: readonly { kind: string; parts: readonly string[]; revision: number; deleted: boolean }[] }`.
2. Run changes one after the other: a change function runs only after the commit before it ended, and reads the newest values. A `failure` of the function writes nothing. Make `put` use `transact`.
3. The revision is one counter of the store that grows with each written or deleted record. Keep it in `meta`, in the same database transaction.
4. In `faults.ts` export `type StoreFaults = { failAtWrite?: number; killAtWrite?: number }`. `openStore` takes `faults?: StoreFaults` and sends the object with each `commit`.
5. In the worker, before write number `failAtWrite` (from 1) throw an error inside the transaction. Before write number `killAtWrite` call `process.kill(process.pid, "SIGKILL")`. Reply `failure("not_writable", <text of the error>)` after a rollback.
6. `store-child.ts` takes a state directory and a mode as arguments. Mode `write <n>` puts `n` records and prints `confirmed <i>` after each. Mode `change <killAtWrite>` puts 3 records as `old`, then changes them to `new` in one change with that fault.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-5: a killed process loses no confirmed change` | `src/controller/store/transaction.test.ts` | Start the child with `write 1000`, send `SIGKILL` after `confirmed 20`, open the store: each confirmed record is there. |
| `STO-6: a failed second write keeps all old values` | same | A change of three records with `failAtWrite: 2` gives `failure`; memory and a new open show the three old values. |
| `STO-7: a kill at each write leaves all old or all new` | same | For `killAtWrite` 1, 2 and 3: the three records are all `old` after a new open. Without the fault they are all `new`. |
| `STO-11: two concurrent changes of one record both stay` | same | Two `transact` calls without `await` between them change different fields; the record has both. |

**Acceptance**

```sh
bun test src/controller/store/transaction.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `put` and `delete` of `Store` go through `transact`.
- [ ] The child processes of the tests end before the test ends.

### M0-S2-T04 Keep old values when the disk refuses a write

- Size: small
- Depends on: M0-S2-T03
- Implements: STO-2, STO-3, STO-4
- Read: docs/build/conventions.md section 5.1
- Files: change `src/controller/store/store.ts`; change `src/controller/store/faults.ts`; change `src/controller/store/writer-worker.ts`; create `src/controller/store/write-failure.test.ts`

**Goal.** A refused write keeps the old values, gives the caller the cause, and tells a listener.

**Steps**
1. Add `refuseCommit?: boolean` to `StoreFaults`. The worker then throws `disk refused the write` before `COMMIT` and rolls back.
2. A refused commit gives the caller `failure("not_writable", <cause>)`, and the memory stays as before.
3. Add `onWriteFailure(listener: (failure: { message: string; requested: boolean }) => void): () => void` to `Store`.
4. Give `transact` a second argument `options?: { requested: boolean }`, default `true`. A timer or background caller passes `false`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-2: a refused write keeps the old value also after a new open` | `src/controller/store/write-failure.test.ts` | Set `refuseCommit`, change a record, read before and after a new open: the old value. |
| `STO-3: the caller gets the failure with its cause` | same | The outcome is `failure` `not_writable`, and `message` has the text of the cause. |
| `STO-4: a refused change without a client reaches the listener` | same | A change with `requested: false` calls the listener one time with `requested` `false`. |

**Acceptance**

```sh
bun test src/controller/store/write-failure.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No path changes the memory after a refused commit.
- [ ] A test can switch `refuseCommit` on and off on an open store.

**Out of scope.** The error answer of the server (M3-S1) and the message in the window (M4-S4).

### M0-S2-T05 Limit the block and the duration of a write

- Size: medium
- Depends on: M0-S2-T04
- Implements: STO-28, STO-29
- Read: docs/specs/controller/store.md section 4 "Records and changes"; docs/build/conventions.md section 5.5
- Files: change `src/controller/store/store.ts`; change `src/controller/store/writer-worker.ts`; change `src/controller/store/messages.ts`; change `src/controller/store/faults.ts`; create `src/controller/store/write-limits.test.ts`

**Goal.** A slow disk does not block the other work, and a write that takes more than 5 seconds is cancelled and reported.

**Steps**
1. Export `WRITE_BLOCK_LIMIT_MS = 10` (STO-28) and `WRITE_TIME_LIMIT_MS = 5000` (STO-29).
2. Add `delayMs?: number` (the worker waits with `Atomics.wait` before `COMMIT`) and `pause?: SharedArrayBuffer` (the worker waits while element 0 is `1`) to `StoreFaults`.
3. Send with each `commit` a new `SharedArrayBuffer` of one `Int32`: `0` open, `1` cancelled, `2` in commit. The worker does `Atomics.compareExchange(flag, 0, 0, 2)` immediately before `COMMIT` and rolls back if the old value was `1`.
4. The store starts `clock.after(WRITE_TIME_LIMIT_MS, ...)` for each commit. The timer does `Atomics.compareExchange(flag, 0, 0, 1)`.
5. If the old value was `0`, resolve the caller with `failure("write_timeout", ...)`. The memory stays as before.
6. If the old value was `2`, the commit is in the disk and cannot be cancelled: resolve with `unknown("timeout", ...)`, and apply the change to the memory when the worker answers success.
7. The next change still waits until the worker answered for this one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-28: a slow disk does not block other work` | `src/controller/store/write-limits.test.ts` | `delayMs: 20`, 1000 puts, time limit of the test 60000 ms. A `setImmediate` loop records the longest gap with `performance.now()`: at most 10 ms. |
| `STO-29: a write paused for more than 5 seconds fails` | same | Pause, start a put, `TestClock.advance(5000)`: `failure` `write_timeout`. Release, close, open: the old value. |
| `STO-29: a write under the limit succeeds` | same | Pause, start a put, `advance(4999)`, release: `success`. |

**Acceptance**

```sh
bun test src/controller/store/write-limits.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No database call runs on the main thread.
- [ ] The time limit uses the `Clock` of `openStore`.

**Common mistakes.** Do not test the time limit with a real 5 second wait. Use `TestClock` of `src/testing/test-clock.ts`.

### M0-S2-T06 Give one process exclusive write access

- Size: medium
- Depends on: M0-S2-T03
- Implements: STO-25, STO-26, STO-27
- Read: docs/specs/controller/store.md section 4 "Records and changes"
- Files: change `src/controller/store/store.ts`; change `src/controller/store/writer-worker.ts`; change `src/testing/store-child.ts`; create `src/controller/store/exclusive.test.ts`

**Goal.** Only one process can open a store, and it gets the lock before it reads a record.

**Steps**
1. In the worker, as the first actions after the open: `PRAGMA locking_mode=EXCLUSIVE`, then `BEGIN EXCLUSIVE` and `COMMIT`. Only then read `meta` and `records`.
2. If this gives `SQLITE_BUSY`, close the database and reply `locked`.
3. After a successful lock, `openStore` writes `store.owner` (mode `0600`) in the state directory with `{ "pid": <number> }`.
4. For `locked`, `openStore` returns `failure("locked", ...)`. The message has the text `process <pid>` from `store.owner`, or says that the process is not known if the file is not readable.
5. The operating system releases the lock when the process ends. Do not delete or examine a lock file for this.
6. Add the mode `hold` to `store-child.ts`: open the store, print `open <pid>`, and wait. If the open fails, print the reason and message and exit with 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-25: of two processes only one reads records` | `src/controller/store/exclusive.test.ts` | Start two `hold` children at the same time: one prints `open`, one prints `locked` and exits with 1. |
| `STO-26: the second process names the first` | same | The message of the second contains the process identifier of the first. |
| `STO-27: a killed process leaves the store free` | same | Kill the first with `SIGKILL`; a new `openStore` gives `success` with no other action. |

**Acceptance**

```sh
bun test src/controller/store/exclusive.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No record is read before the exclusive transaction.
- [ ] A second `openStore` in the same process also gives `locked`.

### M0-S2-T07 Move queue positions and remove records in one change

- Size: medium
- Depends on: M0-S2-T03
- Implements: STO-8, STO-9, STO-10
- Read: docs/specs/controller/store.md section 4 "Records and changes"
- Files: create `src/controller/store/changes.ts`; create `src/controller/store/changes.test.ts`

**Goal.** Two functions give the transactions of a queue move and of a removal, for any record kind.

**Steps**
1. Export `moveToPosition<T extends { position: number }>(store: Store, kind: RecordKind<T>, group: (value: T) => boolean, parts: readonly string[], index: number): Promise<Outcome<Committed, string>>`. It orders the records of the group by `position`, moves the named one to `index`, and writes each new position (0, 1, 2 ...) in one `transact`.
2. An absent record gives `failure("absent", ...)`.
3. Export `removeWithRecord<R>(store: Store, keys: readonly RecordKey[], removalKind: RecordKind<R>, removalParts: readonly string[], removal: R): Promise<Outcome<Committed, string>>`. One `transact` deletes each key and puts the removal record.
4. Make `Transaction.delete` accept a `RecordKey`, also for a kind that this process knows only by name.
5. In the tests, use two test record kinds defined in the test file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-8: a move saves all new positions in one change` | `src/controller/store/changes.test.ts` | Ten entries, move entry 8 to index 1: positions are 0 to 9 in the new sequence; `Committed.changes` has each moved entry. |
| `STO-8: a failed fifth write keeps the old sequence` | same | The same with `failAtWrite: 5`: the old sequence, also after a new open. |
| `STO-9: a removal leaves no record of the object` | same | Three records and `removeWithRecord`: the three are absent; with `failAtWrite` 1, 2 and 3 in separate stores, all three stay. |
| `STO-10: the removal record and the old records never exist together` | same | For `failAtWrite` 1 to 4: after a new open, there are all old records and no removal record. Without fault: only the removal record. |

**Acceptance**

```sh
bun test src/controller/store/changes.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each function calls `transact` exactly one time.
- [ ] The functions name no record kind of the data model.

**Out of scope.** The message queue (M3-S5) and the removal of a workspace (M3-S12). Both call these functions.

### M0-S2-T08 Migrate an older store after a copy

- Size: medium
- Depends on: M0-S2-T06
- Implements: STO-13, STO-14, STO-15, STO-16, STO-55
- Read: docs/specs/controller/store.md section 4 "Versions and bad records"
- Files: create `src/controller/store/migrations.ts`; change `src/controller/store/writer-worker.ts`; change `src/controller/store/store.ts`; change `src/controller/store/messages.ts`; create `src/controller/store/migration.test.ts`

**Goal.** An older store is copied, converted in one transaction and only then used.

**Steps**
1. In `migrations.ts` export `type Migration = { to: number; statements: readonly string[] }` and `MIGRATIONS: readonly Migration[] = []`. The statements are SQL text, because functions cannot go to a worker.
2. `openStore` takes `migrations?: readonly Migration[]` (default `MIGRATIONS`). The controller version is the highest `to`, or `CONTROLLER_SCHEMA_VERSION` if the list is empty.
3. If `schema_version` is lower, the worker first makes the store copy with `VACUUM INTO 'store-copy-<time>-v<old>.db'` in the state directory, with `<time>` = `clock.now()`, and sets its mode to `0600`.
4. Then it runs all needed migrations and the new `schema_version` in one transaction. The `pause` fault applies before the first statement. `openStore` returns only after the commit.
5. A failed statement rolls back and gives `failure("migration_failed", ...)`. The message has the cause and the full path of the copy. No store object exists.
6. After a successful migration only, delete all store copies except the three with the newest time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-13: the open ends only after the migration` | `src/controller/store/migration.test.ts` | Pause; `openStore` is not resolved. Release; the records are the converted ones. |
| `STO-14: the copy exists before the first conversion` | same | During the pause, open the copy with `bun:sqlite`: all old records and the old version. |
| `STO-15: a failed step keeps version and records` | same | Make the first, then the second of two statements invalid: the store equals its copy after each. |
| `STO-16: a failed migration names cause and copy` | same | `failure` `migration_failed`; the message contains the path of the copy, which exists. |
| `STO-55: three copies stay, and a failure deletes none` | same | Five migrations (advance the clock between them) leave three copies; a sixth that fails leaves them and its own. |

**Acceptance**

```sh
bun test src/controller/store/migration.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The copy is made before any statement changes the store.
- [ ] `MIGRATIONS` is the only list of migrations.

### M0-S2-T09 Refuse a newer store and keep an unversioned one

- Size: small
- Depends on: M0-S2-T08
- Implements: STO-17, STO-18, STO-19
- Read: docs/specs/controller/store.md section 4 "Versions and bad records"
- Files: change `src/controller/store/writer-worker.ts`; change `src/controller/store/store.ts`; create `src/controller/store/version.test.ts`

**Goal.** A store from a newer controller stays unchanged, and a store with records and no version gets one without loss.

**Steps**
1. In the worker, read `schema_version` after the lock and before each pragma or statement that writes, `journal_mode` included.
2. If it is higher than the controller version, close and give `failure("newer_schema", ...)`. The message has both numbers.
3. A file with a `records` table and no `schema_version` has version `0`. Migrate it with the steps of T08: copy, then the built-in step to `1` that only writes the version.
4. A file without tables is a new store and gets the controller version.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-17: a newer store is not written` | `src/controller/store/version.test.ts` | Set version 99 with `bun:sqlite`. After the refused open, the bytes of `store.db` are the same. |
| `STO-18: the refusal shows the two versions` | same | The message contains `99` and `1`. |
| `STO-19: a store without a version keeps all records` | same | Build a `records` table with three rows and no version: after the open, three records, version `1`, one store copy. |

**Acceptance**

```sh
bun test src/controller/store/version.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No write runs before the version is known to be permitted.

### M0-S2-T10 Set bad records apart

- Size: medium
- Depends on: M0-S2-T09
- Implements: STO-20, STO-21, STO-22, STO-23, STO-24, STO-42
- Read: docs/specs/controller/store.md section 4 "Versions and bad records"
- Files: create `src/controller/store/load-records.ts`; change `src/controller/store/store.ts`; create `src/controller/store/bad-records.test.ts`

**Goal.** A record that cannot be read is listed with kind, identifier and cause, stays unchanged on disk, and does not affect the others.

**Steps**
1. In `load-records.ts` export `type BadRecord = { kind: string; parts: readonly string[] | null; key: string; cause: string }` and a pure function that splits the loaded rows into good records and bad records.
2. A row is bad if the kind is unknown, if the key or the value is not JSON, or if the value fails the schema. The cause says which, with the path of the first schema fault. It does not contain the value.
3. One bad row never stops the loop. Add `badRecords(): readonly BadRecord[]` to `Store`.
4. `list` and `get` give good records only. `put` and `delete` of the key of a bad record give `failure("bad_record", ...)`.
5. Add `deleteBadRecord(kind: string, key: string): Promise<Outcome<Committed, string>>` for a person who decides to delete one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-20: each kind of damage leaves the good records` | `src/controller/store/bad-records.test.ts` | Unknown kind, broken JSON and schema fault beside two good records: the open succeeds and lists the two. |
| `STO-21: a bad record keeps its bytes` | same | Open, try `put` and `delete`, close: the row in the file is byte equal. |
| `STO-22: each bad record has kind, identifier and cause` | same | Two records with different faults give two entries with different causes. |
| `STO-23: the list of one kind holds all good records` | same | With one bad record of a kind, `list` of that kind gives each good one. |
| `STO-24: a record with an unknown harness name is kept` | same | A record kind with a `harness` text field holds `nope`: it is a good record and shows the name. |
| `STO-42: an error in one record does not stop the store` | same | After the open with a bad record, a `put` of another record succeeds. |

**Acceptance**

```sh
bun test src/controller/store/bad-records.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No schema of a record kind has a `default` or a `catch` that hides a fault.
- [ ] A cause never contains the value of the record.

**Common mistakes.** Do not delete or rewrite a bad row at the open. A failed parse is not an absent record.

### M0-S2-T11 Run an operation with a stored intention

- Size: medium
- Depends on: M0-S2-T10
- Implements: none
- Read: docs/build/conventions.md section 5.4; docs/specs/README.md "Design rules" 5 and 6
- Files: create `src/shared/records/operation.ts`; create `src/controller/store/run-operation.ts`; create `src/controller/store/run-operation.test.ts`

**Goal.** `runOperation` writes the intention before an action and its outcome after it, and a repeat has no second effect.

**Steps**
1. In `operation.ts` export the record kind `OPERATION` with the key `[id]` and the fields `id` (32 hexadecimal digits), `method`, `object`, `paramsHash`, `state: "intended" | "success" | "failure" | "not_known"`, `startedAt`, and optional `endedAt`, `result`, `reason`, `message`.
2. Export `runOperation<T>(store, clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>`.
3. Write `intended` first. If this write is not a success, do not call `action` and return that outcome.
4. After `action`, write its outcome. If this write fails, return `unknown("interrupted", ...)`.
5. A repeat with the same identifier, method and hash returns the stored outcome without a call. For a run in progress it returns the same promise.
6. A stored `intended` without a run in progress (after a restart) gives `unknown("interrupted", ...)`. A different method or hash gives `failure("operation_id_reused", ...)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the intention is stored before the action` | `src/controller/store/run-operation.test.ts` | Inside `action`, the store has the record with `intended`. |
| `a repeat has no second effect` | same | Two calls with one identifier call `action` one time and give equal outcomes, also after a new open. |
| `an open intention after a restart is not known` | same | A stored `intended` gives `unknown` and no call. |
| `a reused identifier is refused` | same | Another method gives `failure` `operation_id_reused`. |
| `a failed intention write stops the action` | same | With `refuseCommit`, `action` is not called. |

**Acceptance**

```sh
bun test src/controller/store/run-operation.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `runOperation` is exported from `run-operation.ts` and nothing else does the same work.

**Out of scope.** The 30 days of an operation identifier and its age check (M4-S1).

### M0-S2-T12 Add the store demonstration

- Size: small
- Depends on: M0-S2-T05, M0-S2-T07, M0-S2-T11
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m0-s2.ts`

**Goal.** One script shows the deliveries of the sprint.

**Steps**
1. Use a temporary state directory and `src/testing/store-child.ts`.
2. Step 1: run the child with `write 5`, then open the store and print the count. Step 2: run `change 2` and print that the three records are `old`.
3. Step 3: start a `hold` child, try to open the store, print the message. Step 4: add a broken row with `bun:sqlite`, open, print `badRecords()`.
4. Step 5: set `schema_version` to `99`, open, print the message.
5. Print `STEP <n> OK: <text>` for each step and `M0-S2 DEMO PASSED` last. Exit with 1 at the first failed step. Remove the directory and end each child.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m0-s2.ts
bun run check
```

Expected: `STEP 1 OK` to `STEP 5 OK` and `M0-S2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script leaves no process and no directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| STO-3 | The server sends the error with its cause (`store-not-writable`) to the client. | M3-S1 |
| STO-4 | The window shows the failure of a change that no client requested (listener of M0-S2-T04). | M4-S13 |
| STO-13 | No client request is answered before the migration ends. | M3-S1 |
| STO-22 | A client shows kind, identifier and cause of each bad record. | M3-S15 |
| STO-23 | A client that connects gets the state of all good records. | M4-S13 |
| STO-24 | The window shows the workspace and the harness name. | M4-S13 |
| STO-42 | The server serves a second client after an error in one record. | M3-S1 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| STO-5 | For the loss of power: a person does the STO-5 procedure in a virtual machine and switches off its power. The kill test is in M0-S2-T03. |

## Sprint check

```sh
bun run check
bun test src/controller/store
bun run trace M0-S2
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m0-s2.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 3 names a process identifier. Step 4 shows one bad record with its cause. Step 5 shows `99` and `1`. The last line is `M0-S2 DEMO PASSED`.
