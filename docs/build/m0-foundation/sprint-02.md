# M0-S2 Store

Milestone: M0 foundation
Sprint: M0-S2
Depends on: M0-S1
Requirements: STO 1-29, 42, 55
Specifications: docs/specs/controller/store.md
Tasks: 13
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

- D1: A change is confirmed only after the disk has it, and a killed process loses no confirmed change (M0-S2-T01, M0-S2-T01b, M0-S2-T03).
- D2: A transaction saves all its writes or none, also with a refused or a slow disk (M0-S2-T03, M0-S2-T04, M0-S2-T05, M0-S2-T07).
- D3: A store with an older schema migrates after a store copy. A store with a newer schema is refused (M0-S2-T08, M0-S2-T09).
- D4: A bad record is set apart with kind, identifier and cause, and the good records still load (M0-S2-T10).
- D5: A second process cannot write to the same store (M0-S2-T06).
- D6: `runOperation` records the intention before an action and the result after it (M0-S2-T11).

## Tasks

### M0-S2-T01 Save one record durably through a writer thread

- Size: small
- Depends on: none
- Implements: none
- Read: docs/build/conventions.md section 2 (rows "Store" and "Checked data")
- Files: create `src/shared/records/record-kind.ts`; create `src/shared/records/record-kind.test.ts`; change `package.json` (by `bun add`); change `bun.lock` (by `bun add`)
- Gives:
  - `RecordKey` in `src/shared/records/record-kind.ts`: `type RecordKey = { readonly kind: string; readonly parts: readonly string[] }`
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }`
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>`
- Uses:
  - `package.json`: `the package file, with "version": "0.1.0" and the scripts typecheck, lint, format, test, test:e2e, test:browser, build, trace and check` (M0-S1-T01)

**Goal.** Each kind of record has one object with its name, its checked schema, its key and its references to other records.

**Steps**
1. Run `bun add --exact zod`.
2. In `record-kind.ts`, export `RecordKey`: the name of a kind and the parts of the key. The parts stay separate texts (DAT-6).
3. Export the interface `RecordKind<T>`. Write `key` and `refs` as methods, not as function properties: thus a `RecordKind<HostRecord>` can go into a list of `RecordKind<unknown>`.
4. Export `defineKind`. It returns the four members. Without `refs` in the definition, `refs` returns `[]`.
5. The value of a record contains the fields of its key. `key` takes them from the value. A number in a key becomes a text with `String`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `defineKind gives the key and the references of a value` | `src/shared/records/record-kind.test.ts` | A kind `note` with the fields `id: string`, `number: number`, `owner: string`: for `{ id: "a", number: 7, owner: "o" }`, `key` gives `["a", "7"]` and `refs` gives `[{ kind: "owner", parts: ["o"] }]`. |
| `a kind without references gives an empty list` | same | `refs` gives `[]`. |
| `kinds of different types go into one list` | same | `const list: readonly RecordKind<unknown>[] = [a, b]` with two kinds of different value types passes the type check, and `list.map((k) => k.name)` gives the two names. |

**Acceptance**

```sh
bun test src/shared/records/record-kind.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `zod` has an exact version in `dependencies` of `package.json`.
- [ ] `record-kind.ts` imports only `zod`.

### M0-S2-T01b Open the store and write through its thread

- Size: medium
- Depends on: M0-S2-T01
- Implements: STO-1, STO-12
- Read: docs/specs/controller/store.md section 4 "Records and changes"
- Files: create `src/controller/store/store.ts`; create `src/controller/store/writer-worker.ts`; create `src/controller/store/messages.ts`; create `src/testing/test-kind.ts`; create `src/controller/store/store.test.ts`
- Gives:
  - `CONTROLLER_SCHEMA_VERSION` in `src/controller/store/store.ts`: `const CONTROLLER_SCHEMA_VERSION = 1`
  - `StoreRefusal` in `src/controller/store/store.ts`: `type StoreRefusal = "invalid" | "not_writable" | "write_timeout" | "bad_record"`
  - `OpenRefusal` in `src/controller/store/store.ts`: `type OpenRefusal = "not_writable" | "locked" | "migration_failed" | "newer_schema"`
  - `StoreOptions` in `src/controller/store/store.ts`: `type StoreOptions = { stateDirectory: string; kinds: readonly RecordKind<unknown>[]; clock: Clock }`
  - `StoredRecord` in `src/controller/store/store.ts`: `type StoredRecord<T> = { readonly parts: readonly string[]; readonly value: T; readonly revision: number }`
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>; close(): Promise<void> }`
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>`
  - `src/controller/store/messages.ts`: `type StoreRow = { kind: string; key: string; value: string; revision: number }; type StoreWrite = { kind: string; key: string; value: string | null; revision: number }; types ToWorker and FromWorker`
  - `src/controller/store/writer-worker.ts`: `the writer thread: it owns the only Database object of the store`
  - `TEST_KIND` in `src/testing/test-kind.ts`: `const TEST_KIND: RecordKind<{ id: string; text: string; count: number }>`
  - `TEST_REMOVAL_KIND` in `src/testing/test-kind.ts`: `const TEST_REMOVAL_KIND: RecordKind<{ id: string }>`
  - `Store.put` in `src/controller/store/store.ts`: `put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** `openStore` opens `store.db` in the state directory, and a record put through it is on disk before the store shows it.

**Steps**
1. In `messages.ts`, define `StoreRow` and `StoreWrite` as in Gives. Export the unions `ToWorker` with the types `open` (`path`, `version`), `commit` (`id: number`, `writes: StoreWrite[]`) and `close`, and `FromWorker` with `opened` (`rows: StoreRow[]`), `open_refused` (`reason: OpenRefusal`, `message`), `committed` (`id`), `refused` (`id`, `message`) and `closed`.
2. In `writer-worker.ts`, at `open`: make the `Database` of `bun:sqlite`, set `journal_mode=WAL` and `synchronous=FULL`, and make the tables `meta(name TEXT PRIMARY KEY, value TEXT)` and `records(kind TEXT, key TEXT, value TEXT, revision INTEGER, PRIMARY KEY(kind, key))` if they are absent. For a new file, write the row `schema_version` with the text of `version`.
3. At `commit`, do all writes in one database transaction and answer after `COMMIT`. A `value` of `null` deletes the row. An error gives a rollback and `refused` with the text of the error.
4. In `store.ts`, export the types and `CONTROLLER_SCHEMA_VERSION = 1 // STO-12`. `openStore` starts the thread with `new Worker(new URL("./writer-worker.ts", import.meta.url).href)` and opens `<stateDirectory>/store.db`. If the file cannot be opened, it returns `failure("not_writable", <text of the error>)`.
5. The store keeps all records in memory. The column `key` is `JSON.stringify(kind.key(value))`. `get` and `list` read the memory. `list` gives the sequence of the keys.
6. `put` checks the value with the schema first: a fault gives `failure("invalid", <path and message of the first fault>)` and no write. Else it sends one `commit` with the next revision (one more than the highest revision of the store).
7. `put` changes the memory only after `committed`, then returns `success` with the revision. `refused` gives `failure("not_writable", <message>)`.
8. In `src/testing/test-kind.ts`, export `TEST_KIND` (name `test`, key `[id]`, `z.strictObject`) and `TEST_REMOVAL_KIND` (name `test_removal`, key `[id]`).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-12: a new store contains the controller schema version` | `src/controller/store/store.test.ts` | Open a store in a temporary directory and close it. `SELECT value FROM meta WHERE name = 'schema_version'` through a `Database` of the test gives `1`. |
| `STO-1: a record is shown only after the commit` | same | Call `put(TEST_KIND, { id: "a", text: "x", count: 1 })` without `await`: `get(TEST_KIND, ["a"])` gives `found: false`. After the `await` it gives `found: true` with the value. |
| `STO-1: a confirmed record is there after a new open` | same | Put, close, open again: `list(TEST_KIND)` has one entry with `parts` `["a"]`, the value, and the revision that `put` returned. |
| `STO-1: a value that fails the schema is not saved` | same | A value with `count: "x"` (built with `JSON.parse`) gives `failure` with `invalid`. `get` gives `found: false` before and after a new open. |

**Acceptance**

```sh
bun test src/controller/store/store.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `bun:sqlite` is imported in `writer-worker.ts` only, apart from test files.
- [ ] `openStore` does not throw for a directory that does not exist: it gives `failure`.

**Out of scope.** Changes with more than one write (M0-S2-T03), disk faults (M0-S2-T04), a second process (M0-S2-T06), bad records (M0-S2-T10).

**Common mistakes.** Do not use the default argument of a schema. A value that the schema changes is a different value.

### M0-S2-T02 Put the store writer into the program file

- Size: small
- Depends on: M0-S2-T01b
- Implements: none
- Read: nothing more
- Files: change `scripts/build.ts`; change `scripts/build.test.ts`; change `src/controller/store/store.ts`; create `src/testing/fixtures/store/open-store.ts`
- Gives:
  - `buildProgram` in `scripts/build.ts`: `buildProgram(entry: string, outfile: string): Promise<number> // the exit code of bun build --compile`
- Uses:
  - `scripts/build.ts`: `bun scripts/build.ts (makes dist/mindhead from src/cli/main.ts)` (M0-S1-T04)
  - `src/cli/main.ts`: `the entry of the program of a person; --version and -v print PRODUCT_VERSION` (M0-S1-T04)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TEST_KIND` in `src/testing/test-kind.ts`: `const TEST_KIND: RecordKind<{ id: string; text: string; count: number }>` (M0-S2-T01b)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** A compiled program can start the writer thread of the store.

**Steps**
1. In `scripts/build.ts`, export `buildProgram`. It runs `bun build --compile --root src <entry> src/controller/store/writer-worker.ts --outfile <outfile>` in the root directory with `Bun.spawn`, passes the output through and returns the exit code.
2. Put the main part behind `if (import.meta.main)`. It calls `buildProgram("src/cli/main.ts", "dist/mindhead")` and exits with its result.
3. In `store.ts`, start the worker from `import.meta.url.includes("$bunfs") ? "./controller/store/writer-worker.ts" : new URL("./writer-worker.ts", import.meta.url).href`. Add the comment `a compiled program finds the worker by its path below --root`.
4. Create `src/testing/fixtures/store/open-store.ts`. It takes a state directory as its argument, opens the store with `TEST_KIND` and `systemClock`, puts `{ id: "a", text: "x", count: 1 }`, closes the store and prints `stored`. A result that is not `success` prints its message and exits with 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `a compiled program starts the store writer` | `scripts/build.test.ts` | `buildProgram("src/testing/fixtures/store/open-store.ts", <temporary file>)` gives 0. `runProgram` of that file with a new temporary directory as argument and `cwd: "/"` gives exit code 0 and the output `stored` and a newline. |

**Acceptance**

```sh
bun test scripts/build.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The path of the worker is written in `store.ts` and `scripts/build.ts` only.
- [ ] `dist/mindhead --version` still prints the version.

**Common mistakes.** In a compiled program `new URL(..., import.meta.url)` does not find the worker. Keep the two forms of step 3.

### M0-S2-T03 Commit several writes as one change

- Size: medium
- Depends on: M0-S2-T02
- Implements: STO-5, STO-6, STO-7, STO-11
- Read: docs/specs/controller/store.md section 4 "Records and changes"
- Files: change `src/controller/store/store.ts`; change `src/controller/store/writer-worker.ts`; change `src/controller/store/messages.ts`; create `src/controller/store/faults.ts`; create `src/testing/store-child.ts`; create `src/controller/store/transaction.test.ts`
- Gives:
  - `Transaction` in `src/controller/store/store.ts`: `interface Transaction { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): void; delete(key: RecordKey): void }`
  - `Committed` in `src/controller/store/store.ts`: `type Committed = { revision: number; changes: readonly { kind: string; parts: readonly string[]; revision: number; deleted: boolean }[] }`
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>): Promise<Outcome<Committed, StoreRefusal | R>>`
  - `StoreFaults` in `src/controller/store/faults.ts`: `type StoreFaults = { failAtWrite?: number; killAtWrite?: number }`
  - `StoreOptions` in `src/controller/store/store.ts`: `type StoreOptions = { stateDirectory: string; kinds: readonly RecordKind<unknown>[]; clock: Clock; faults?: StoreFaults }`
  - `src/testing/store-child.ts`: `bun src/testing/store-child.ts <state directory> write <n> | change <killAtWrite>`
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>; close(): Promise<void> } // plus Store.transact`
- Uses:
  - `RecordKey` in `src/shared/records/record-kind.ts`: `type RecordKey = { readonly kind: string; readonly parts: readonly string[] }` (M0-S2-T01)
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>; close(): Promise<void> }` (M0-S2-T01b)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `StoredRecord` in `src/controller/store/store.ts`: `type StoredRecord<T> = { readonly parts: readonly string[]; readonly value: T; readonly revision: number }` (M0-S2-T01b)
  - `StoreRefusal` in `src/controller/store/store.ts`: `type StoreRefusal = "invalid" | "not_writable" | "write_timeout" | "bad_record"` (M0-S2-T01b)
  - `src/controller/store/messages.ts`: `type StoreRow = { kind: string; key: string; value: string; revision: number }; type StoreWrite = { kind: string; key: string; value: string | null; revision: number }; types ToWorker and FromWorker` (M0-S2-T01b)
  - `src/controller/store/writer-worker.ts`: `the writer thread: it owns the only Database object of the store` (M0-S2-T01b)
  - `TEST_KIND` in `src/testing/test-kind.ts`: `const TEST_KIND: RecordKind<{ id: string; text: string; count: number }>` (M0-S2-T01b)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** `transact` saves all writes of a change or none, and concurrent changes of one record both stay.

**Steps**
1. Add the method `transact` to `Store`. `change` gets a `Transaction` whose `get` and `list` show the newest committed values and the writes of this change. `put` and `delete` collect the writes. A `delete` of an absent key writes nothing.
2. Run the changes one after the other: call a change function only after the commit before it ended. A `failure` of the function, or the first value that fails its schema (`failure("invalid", "<kind> <key>: <path>: <message of the first fault of zod>")`, the key with ` ` between its parts), writes nothing. Make `Store.put` call `transact`.
3. The revision is one counter of the store. Each written and each deleted record gets the next number. Keep the counter in `meta` as `revision` and write it in the same database transaction. `opened` gives it to the store.
4. A change without a write returns `success` with the present revision and `changes: []`, and sends no message.
5. In `faults.ts`, export `StoreFaults`. The store sends the present object `options.faults` with each `commit`, thus a test can change the object while the store is open.
6. In the worker, throw an error with the text `test fault` before write number `failAtWrite` (from 1, deletes count too). Before write number `killAtWrite`, call `process.kill(process.pid, "SIGKILL")`.
7. Create `store-child.ts` with `TEST_KIND`. `write <n>` puts the records `r1` to `r<n>` one after the other and prints `confirmed <i>` after each. `change <killAtWrite>` puts `a`, `b` and `c` with the text `old`, then changes the three to `new` in one `transact` with that fault, or without a fault for `0`, and prints `changed`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-5: a killed process loses no confirmed change` | `src/controller/store/transaction.test.ts` | Start the child with `write 1000`, read its lines, send `SIGKILL` after the line `confirmed 20`, wait for its end and open the store: each record whose line was read is there. |
| `STO-6: a failed second write keeps all old values` | same | Three records with `old`, then `faults.failAtWrite = 2` and a change of the three to `new`: `failure` with `not_writable`. The three texts are `old` in the memory and after a new open. |
| `STO-7: a kill at each write leaves all old or all new` | same | For the child with `change 1`, `change 2` and `change 3`: after its end, the three texts are `old`. With `change 0` they are `new`. |
| `STO-11: two concurrent changes of one record both stay` | same | Two `transact` calls without `await` between them read the record `a` and set `text: "new"` and `count: 9`. The record has the two new values. |

**Acceptance**

```sh
bun test src/controller/store/transaction.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `Store.put` has no `commit` message of its own: it goes through `transact`.
- [ ] The child processes of the tests end before the test ends.

### M0-S2-T04 Keep old values when the disk refuses a write

- Size: small
- Depends on: M0-S2-T03
- Implements: STO-2, STO-3, STO-4
- Read: docs/build/conventions.md section 5.1
- Files: change `src/controller/store/store.ts`; change `src/controller/store/faults.ts`; change `src/controller/store/writer-worker.ts`; create `src/controller/store/write-failure.test.ts`
- Gives:
  - `StoreFaults` in `src/controller/store/faults.ts`: `type StoreFaults = { failAtWrite?: number; killAtWrite?: number; refuseCommit?: boolean }`
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>`
  - `Store.onWriteFailure` in `src/controller/store/store.ts`: `onWriteFailure(listener: (failure: { message: string; requested: boolean }) => void): () => void`
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>; close(): Promise<void> } // plus transact and onWriteFailure`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>; close(): Promise<void> } // plus Store.transact` (M0-S2-T03)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `Transaction` in `src/controller/store/store.ts`: `interface Transaction { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): void; delete(key: RecordKey): void }` (M0-S2-T03)
  - `TEST_KIND` in `src/testing/test-kind.ts`: `const TEST_KIND: RecordKind<{ id: string; text: string; count: number }>` (M0-S2-T01b)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** A refused write keeps the old values, gives the caller the cause, and tells a listener.

**Steps**
1. Add `refuseCommit` to `StoreFaults`. With `true`, the worker throws an error with the text `disk refused the write` before `COMMIT` and rolls back.
2. After each refused commit, the caller of `transact` gets `failure("not_writable", <text of the error>)`, and the memory and the revision counter stay as before.
3. Add the second parameter `options` to `transact`, with the default `{ requested: true }`. A timer or a different caller without a client gives `{ requested: false }`.
4. Add `onWriteFailure` to `Store`. It returns a function that removes the listener. The store calls each listener one time for each commit that ends with `not_writable`, with the text of the error and the value `requested`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-2: a refused write keeps the old value also after a new open` | `src/controller/store/write-failure.test.ts` | Put `a` with `old`, set `faults.refuseCommit = true`, put `a` with `new`: `get` gives `old`. After close and a new open it gives `old`. |
| `STO-3: the caller gets the failure with its cause` | same | The outcome of the refused `put` is `failure` with `not_writable` and the message `disk refused the write`. |
| `STO-4: a refused change without a client reaches the listener` | same | A refused `transact` with `{ requested: false }` calls the listener one time with `{ message: "disk refused the write", requested: false }`. |

**Acceptance**

```sh
bun test src/controller/store/write-failure.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No path changes the memory after a refused commit.
- [ ] After `faults.refuseCommit = false`, the same open store saves the next change.

**Out of scope.** The error answer of the server (M3-S1) and the message in the window (M4-S13).

### M0-S2-T05 Limit the block and the duration of a write

- Size: medium
- Depends on: M0-S2-T04
- Implements: STO-28, STO-29
- Read: docs/specs/controller/store.md section 4 "Records and changes"; docs/build/conventions.md sections 5.5 and 6.2
- Files: change `src/controller/store/store.ts`; change `src/controller/store/writer-worker.ts`; change `src/controller/store/messages.ts`; change `src/controller/store/faults.ts`; create `src/testing/pause-writer.ts`; create `src/controller/store/write-limits.test.ts`
- Gives:
  - `StoreFaults` in `src/controller/store/faults.ts`: `type StoreFaults = { failAtWrite?: number; killAtWrite?: number; refuseCommit?: boolean; delayMs?: number; pause?: SharedArrayBuffer }`
  - `pauseWriter` in `src/testing/pause-writer.ts`: `pauseWriter(faults: StoreFaults): { waiting(): Promise<void>; release(): void }`
  - `WRITE_TIME_LIMIT_MS` in `src/controller/store/store.ts`: `const WRITE_TIME_LIMIT_MS = 5000`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>; close(): Promise<void> } // plus transact and onWriteFailure` (M0-S2-T04)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TEST_KIND` in `src/testing/test-kind.ts`: `const TEST_KIND: RecordKind<{ id: string; text: string; count: number }>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** A slow disk does not block the other work, and a write that takes more than 5 seconds is cancelled and reported.

**Steps**
1. In `store.ts`, export `WRITE_BLOCK_LIMIT_MS = 10 // STO-28` and `WRITE_TIME_LIMIT_MS = 5000 // STO-29`.
2. Add `delayMs` and `pause` to `StoreFaults`. Before `COMMIT`, the worker waits `delayMs` with `Atomics.wait`. Then, if `pause` is there, it sets element 1 of its `Int32Array` to 1 and waits with `Atomics.wait` while element 0 is 1.
3. Create `pauseWriter`. It sets `faults.pause` to a buffer of two `Int32` with element 0 at 1. `waiting()` ends when element 1 is 1; it looks again in each turn of `setImmediate`. `release()` sets element 0 to 0, calls `Atomics.notify` and removes `faults.pause`.
4. Send with each `commit` a new `SharedArrayBuffer` of one `Int32`, the flag: 0 is open, 1 is cancelled, 2 is in commit. After the waits of step 2 and immediately before `COMMIT`, the worker does `Atomics.compareExchange(flag, 0, 0, 2)`. If the old value was 1, it rolls back.
5. In `transact`, start `clock.after(WRITE_TIME_LIMIT_MS, ...)` when the `commit` is sent, and cancel it at the answer. The timer does `Atomics.compareExchange(flag, 0, 0, 1)`.
6. If the old value was 0, give the caller `failure("write_timeout", "the write took more than 5 seconds")`. The memory stays as before.
7. If the old value was 2, the commit cannot be cancelled: give `unknown("timeout", "the write took more than 5 seconds")`, and change the memory when the worker answers `committed`.
8. The next change starts only after the worker answered for this one, also after a cancelled write.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-28: a slow disk does not block other work` | `src/controller/store/write-limits.test.ts` | With `systemClock` and `faults.delayMs = 20`, do 1000 puts one after the other, with the time limit 60000 ms for the test. A loop of `setImmediate` keeps the longest gap between two turns of `performance.now()`. It is at most `WRITE_BLOCK_LIMIT_MS`. |
| `STO-29: a write paused for more than 5 seconds fails` | same | With a `TestClock`: put `a` with `old`, `pauseWriter`, put `a` with `new` without `await`, `await waiting()`, `advance(5000)`: `failure` with `write_timeout`. After `release()`, close and a new open, the text is `old`. |
| `STO-29: a write under the limit succeeds` | same | The same with `advance(4999)` and then `release()` gives `success`, and the text is `new`. |

**Acceptance**

```sh
bun test src/controller/store/write-limits.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No database call runs on the main thread.
- [ ] The time limit uses the `Clock` of `StoreOptions`.

**Common mistakes.** Do not test the time limit with a real wait of 5 seconds. Only the test of STO-28 measures real time: say this in a comment there (conventions section 6.2).

### M0-S2-T06 Give one process exclusive write access

- Size: medium
- Depends on: M0-S2-T05
- Implements: STO-25, STO-26, STO-27
- Read: docs/specs/controller/store.md section 4 "Records and changes"
- Files: change `src/controller/store/store.ts`; change `src/controller/store/writer-worker.ts`; change `src/testing/store-child.ts`; create `src/controller/store/exclusive.test.ts`
- Gives:
  - `src/testing/store-child.ts`: `bun src/testing/store-child.ts <state directory> write <n> | change <killAtWrite> | hold`
- Uses:
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `OpenRefusal` in `src/controller/store/store.ts`: `type OpenRefusal = "not_writable" | "locked" | "migration_failed" | "newer_schema"` (M0-S2-T01b)
  - `src/controller/store/messages.ts`: `type StoreRow = { kind: string; key: string; value: string; revision: number }; type StoreWrite = { kind: string; key: string; value: string | null; revision: number }; types ToWorker and FromWorker` (M0-S2-T01b)
  - `TEST_KIND` in `src/testing/test-kind.ts`: `const TEST_KIND: RecordKind<{ id: string; text: string; count: number }>` (M0-S2-T01b)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** Only one process can open a store, and it gets the lock before it reads a record.

**Steps**
1. In the worker, after the `Database` is made and before each other statement, run `PRAGMA locking_mode=EXCLUSIVE`, then `BEGIN EXCLUSIVE` and `COMMIT`. Read `meta` and `records` only after that.
2. If one of them gives the error code `SQLITE_BUSY`, close the database and answer `open_refused` with the reason `locked`. Do not wait: set `PRAGMA busy_timeout=0`.
3. After a successful open, `openStore` writes `<stateDirectory>/store.owner` with the mode `0600` and the text `{"pid":<number>}`.
4. For `locked`, `openStore` reads `store.owner` and returns `failure("locked", "The store is in use by process <pid>.")`. If the file is not readable, the message is `The store is in use by a process that is not known.`
5. The operating system releases the lock when the process ends. Do not delete `store.owner` and do not decide from it if the store is free.
6. Add the mode `hold` to `store-child.ts`: open the store, print `open <pid>` and wait for a signal. If the open fails, print `<reason>: <message>` and exit with 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-25: of two processes only one reads records` | `src/controller/store/exclusive.test.ts` | Start two `hold` children at the same time on one directory. One prints `open <pid>`. The other prints a line that starts with `locked: ` and exits with 1. |
| `STO-26: the second process names the first` | same | Start one `hold` child and wait for its line. `openStore` in the test gives `failure` with `locked` and the message `The store is in use by process <pid>.` with the process identifier of the child. |
| `STO-27: a killed process leaves the store free` | same | Send `SIGKILL` to the `hold` child and wait for its end. `openStore` gives `success` with no other action. |
| `STO-25: a second open in the same process is refused` | same | A second `openStore` of a directory that is open in the test gives `failure` with `locked`. |

**Acceptance**

```sh
bun test src/controller/store/exclusive.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No record is read before the exclusive transaction.
- [ ] No code deletes `store.owner`.

### M0-S2-T07 Move queue positions and remove records in one change

- Size: medium
- Depends on: M0-S2-T06
- Implements: STO-8, STO-9, STO-10
- Read: docs/specs/controller/store.md section 4 "Records and changes"
- Files: create `src/controller/store/changes.ts`; create `src/controller/store/changes.test.ts`; change `src/testing/store-child.ts`
- Gives:
  - `moveToPosition` in `src/controller/store/changes.ts`: `moveToPosition<T extends { position: number }>(store: Store, kind: RecordKind<T>, group: (value: T) => boolean, parts: readonly string[], index: number): Promise<Outcome<Committed, StoreRefusal | "absent">>`
  - `removeWithRecord` in `src/controller/store/changes.ts`: `removeWithRecord<R>(store: Store, keys: readonly RecordKey[], removalKind: RecordKind<R>, removal: R): Promise<Outcome<Committed, StoreRefusal>>`
  - `src/testing/store-child.ts`: `bun src/testing/store-child.ts <state directory> write <n> | change <killAtWrite> | hold | remove <killAtWrite>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `RecordKey` in `src/shared/records/record-kind.ts`: `type RecordKey = { readonly kind: string; readonly parts: readonly string[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>; close(): Promise<void> } // plus transact and onWriteFailure` (M0-S2-T04)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `Committed` in `src/controller/store/store.ts`: `type Committed = { revision: number; changes: readonly { kind: string; parts: readonly string[]; revision: number; deleted: boolean }[] }` (M0-S2-T03)
  - `StoreRefusal` in `src/controller/store/store.ts`: `type StoreRefusal = "invalid" | "not_writable" | "write_timeout" | "bad_record"` (M0-S2-T01b)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TEST_KIND` in `src/testing/test-kind.ts`: `const TEST_KIND: RecordKind<{ id: string; text: string; count: number }>` (M0-S2-T01b)
  - `TEST_REMOVAL_KIND` in `src/testing/test-kind.ts`: `const TEST_REMOVAL_KIND: RecordKind<{ id: string }>` (M0-S2-T01b)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** Two functions give the transactions of a queue move and of a removal, for any record kind.

**Steps**
1. Export `moveToPosition`. In one `transact`, order the records for which `group` is `true` by `position`, move the record with the key `parts` to the place `index` (from 0), and give the sequence the positions 0, 1, 2 and so on. Write only records whose position changes.
2. If no record of the group has the key, return `failure("absent", "there is no such entry")`. An `index` above the last place means the last place.
3. Export `removeWithRecord`. One `transact` deletes each key of `keys` and puts `removal`.
4. Add the mode `remove <killAtWrite>` to `store-child.ts`: put `a`, `b` and `c` of `TEST_KIND`, then call `removeWithRecord` for the three with `{ id: "x" }` of `TEST_REMOVAL_KIND` and that fault, or without a fault for `0`, and print `removed`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-8: a move saves all new positions in one change` | `src/controller/store/changes.test.ts` | A kind of the test file with the fields `id`, `queue` and `position` has the entries `e0` to `e9` of one queue. `moveToPosition` of `e8` to index 1 gives the sequence `e0 e8 e1 e2 e3 e4 e5 e6 e7 e9` with the positions 0 to 9. `Committed.changes` has 8 entries. |
| `STO-8: a failed fifth write keeps the old sequence` | same | The same with `faults.failAtWrite = 5` gives `failure` with `not_writable`, and the old sequence before and after a new open. |
| `STO-9: a removal leaves no record of the object` | same | `removeWithRecord` of three records: the three are absent. In separate stores with `failAtWrite` 1, 2 and 3, all three stay. |
| `STO-10: the removal record and the old records never exist together` | same | For the child with `remove 1` to `remove 4`: after its end, a new open has the three records and no removal record. With `remove 0` it has the removal record `x` and none of the three. |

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
- Gives:
  - `Migration` in `src/controller/store/migrations.ts`: `type Migration = { to: number; statements: readonly string[] }`
  - `MIGRATIONS` in `src/controller/store/migrations.ts`: `const MIGRATIONS: readonly Migration[]`
  - `StoreOptions` in `src/controller/store/store.ts`: `type StoreOptions = { stateDirectory: string; kinds: readonly RecordKind<unknown>[]; clock: Clock; faults?: StoreFaults; migrations?: readonly Migration[] }`
  - `ToWorker` in `src/controller/store/messages.ts`: `type ToWorker = { type: "open"; path: string; version: number; migrations: readonly Migration[]; time: number; faults?: StoreFaults } | { type: "commit"; id: number; writes: StoreWrite[]; faults?: StoreFaults; flag: SharedArrayBuffer } | { type: "close" }`
  - `FromWorker` in `src/controller/store/messages.ts`: `type FromWorker = { type: "opened"; rows: StoreRow[]; revision: number; migration?: { from: number; to: number } } | { type: "open_refused"; reason: OpenRefusal; message: string } | { type: "committed"; id: number } | { type: "refused"; id: number; message: string } | { type: "closed" }`
  - `Store.migration` in `src/controller/store/store.ts`: `readonly migration?: { from: number; to: number }`
- Uses:
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `OpenRefusal` in `src/controller/store/store.ts`: `type OpenRefusal = "not_writable" | "locked" | "migration_failed" | "newer_schema"` (M0-S2-T01b)
  - `CONTROLLER_SCHEMA_VERSION` in `src/controller/store/store.ts`: `const CONTROLLER_SCHEMA_VERSION = 1` (M0-S2-T01b)
  - `StoreFaults` in `src/controller/store/faults.ts`: `type StoreFaults = { failAtWrite?: number; killAtWrite?: number; refuseCommit?: boolean; delayMs?: number; pause?: SharedArrayBuffer }` (M0-S2-T05)
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `pauseWriter` in `src/testing/pause-writer.ts`: `pauseWriter(faults: StoreFaults): { waiting(): Promise<void>; release(): void }` (M0-S2-T05)
  - `TEST_KIND` in `src/testing/test-kind.ts`: `const TEST_KIND: RecordKind<{ id: string; text: string; count: number }>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** An older store is copied, converted in one transaction and only then used.

**Steps**
1. In `migrations.ts`, export `Migration` and `MIGRATIONS`, an empty list. The statements are SQL text, because a function cannot go to a worker.
2. `StoreOptions` gets `migrations` with the default `MIGRATIONS`. The controller version is the highest `to` of the list, or `CONTROLLER_SCHEMA_VERSION` if the list is empty. Send `migrations`, `time: clock.now()`, `version` and `faults` with `open`.
3. If the stored `schema_version` is lower than the controller version, the worker first runs `VACUUM INTO` with the path `<stateDirectory>/store-copy-<time>-v<old version>.db`, and sets the mode of that file to `0600`. If this fails, answer `open_refused` with `not_writable` and change nothing.
4. Then the worker runs the statements of each migration with a higher `to`, in sequence, and writes the new `schema_version`, all in one transaction. The fault `pause` applies before the first statement.
5. A statement that fails gives a rollback and `open_refused` with `migration_failed`. The message is `The migration from version <old> to <new> failed: <text of the error>. The copy of the store is <path>.`
6. The worker reads the records and answers `opened` only after the commit of the migration. Include `migration: { from, to }` only after a conversion. Keep that field in the open store, with its absence preserved.
7. After a successful migration, and only then, `openStore` deletes all files `store-copy-*.db` of the state directory except the three with the highest time in the name.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-13: the open ends only after the migration` | `src/controller/store/migration.test.ts` | A store of version 1 has the record `a` with `old`. Open it with a migration to 2 that runs `UPDATE records SET value = replace(value, 'old', 'new')`, and `pauseWriter`. After `waiting()`, the promise of `openStore` is not settled. After `release()`, the text of `a` is `new` and the open store has `migration: { from: 1, to: 2 }`. |
| `STO-14: the copy exists before the first conversion` | same | After `waiting()` of the same case, a `Database` of the test opens the one file whose name matches `^store-copy-.+-v1\.db$`: `a` has the text `old` and `schema_version` is `1`. |
| `STO-15: a failed step keeps version and records` | same | Two trials with a migration of two statements, first with the first and then with the second as `UPDATE nothing SET x = 1`. After each, the rows of `meta` and `records` of `store.db` equal those of the copy. |
| `STO-16: a failed migration names cause and copy` | same | The outcome is `failure` with `migration_failed`. The message contains `no such table: nothing` and the full path of the copy, and that file exists. |
| `STO-55: three copies stay, and a failure deletes none` | same | Five opens with migrations to 2, 3, 4, 5 and 6, with `advance(1000)` between them, leave the copies of the last three. A sixth open with a migration that fails leaves these three and its own. |

**Acceptance**

```sh
bun test src/controller/store/migration.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The copy is made before any statement changes the store.
- [ ] `MIGRATIONS` is the only list of migrations of the product.

**Out of scope.** The stop of the controller process and its message (M0-S4-T07).

### M0-S2-T09 Refuse a newer store and keep an unversioned one

- Size: small
- Depends on: M0-S2-T08
- Implements: STO-17, STO-18, STO-19
- Read: docs/specs/controller/store.md section 4 "Versions and bad records"
- Files: change `src/controller/store/writer-worker.ts`; create `src/controller/store/version.test.ts`
- Gives: none
- Uses:
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `src/controller/store/messages.ts`: `type StoreRow = { kind: string; key: string; value: string; revision: number }; type StoreWrite = { kind: string; key: string; value: string | null; revision: number }; types ToWorker and FromWorker` (M0-S2-T01b)
  - `CONTROLLER_SCHEMA_VERSION` in `src/controller/store/store.ts`: `const CONTROLLER_SCHEMA_VERSION = 1` (M0-S2-T01b)
  - `TEST_KIND` in `src/testing/test-kind.ts`: `const TEST_KIND: RecordKind<{ id: string; text: string; count: number }>` (M0-S2-T01b)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** A store from a newer controller stays unchanged, and a store with records and no version gets one without loss.

**Steps**
1. In the worker, read the list of tables and `schema_version` immediately after the lock of M0-S2-T06, before `journal_mode=WAL` and before each statement that writes.
2. If `schema_version` is higher than the controller version, close the database and answer `open_refused` with `newer_schema`. The message is `The store has the schema version <stored>. This controller supports the version <controller version>.`
3. A file that has the table `records` and no `schema_version` has the version 0. Make the store copy as for each migration. Then make the table `meta` if it is absent and write the version 1, before the migrations of the list and in the same transaction.
4. A file without tables is a new store. It gets the controller version, and no copy is made.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-17: a newer store is not written` | `src/controller/store/version.test.ts` | Set `schema_version` to `99` with a `Database` of the test and close it. After the refused `openStore`, the bytes of `store.db` are the same as before. |
| `STO-18: the refusal shows the two versions` | same | The outcome is `failure` with `newer_schema` and the message `The store has the schema version 99. This controller supports the version 1.` |
| `STO-19: a store without a version keeps all records` | same | The test makes a file with only the table `records` of M0-S2-T01b and three rows of `TEST_KIND`. After `openStore`, `list(TEST_KIND)` has the three values, `schema_version` is `1`, and one file whose name matches `^store-copy-.+-v0\.db$` exists. |

**Acceptance**

```sh
bun test src/controller/store/version.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No statement that writes runs before the version is known to be permitted.
- [ ] A new store has no file `store-copy-*.db`.

### M0-S2-T10 Set bad records apart

- Size: medium
- Depends on: M0-S2-T09
- Implements: STO-20, STO-21, STO-22, STO-23, STO-24, STO-42
- Read: docs/specs/controller/store.md section 4 "Versions and bad records"
- Files: create `src/controller/store/load-records.ts`; change `src/controller/store/store.ts`; create `src/controller/store/bad-records.test.ts`
- Gives:
  - `BadRecord` in `src/controller/store/load-records.ts`: `type BadRecord = { kind: string; parts: readonly string[] | null; key: string; cause: string }`
  - `Store.badRecords` in `src/controller/store/store.ts`: `badRecords(): readonly BadRecord[]`
  - `Store.deleteBadRecord` in `src/controller/store/store.ts`: `deleteBadRecord(kind: string, key: string): Promise<Outcome<Committed, StoreRefusal | "absent">>`
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures`
  - `splitRows` in `src/controller/store/load-records.ts`: `splitRows(rows: readonly { kind: string; key: string; value: string; revision: number }[], kinds: readonly RecordKind<unknown>[]): { good: Map<string, StoredRecord<unknown>[]>; bad: BadRecord[] }`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `StoredRecord` in `src/controller/store/store.ts`: `type StoredRecord<T> = { readonly parts: readonly string[]; readonly value: T; readonly revision: number }` (M0-S2-T01b)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>; close(): Promise<void> } // plus transact and onWriteFailure` (M0-S2-T04)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `Committed` in `src/controller/store/store.ts`: `type Committed = { revision: number; changes: readonly { kind: string; parts: readonly string[]; revision: number; deleted: boolean }[] }` (M0-S2-T03)
  - `StoreRefusal` in `src/controller/store/store.ts`: `type StoreRefusal = "invalid" | "not_writable" | "write_timeout" | "bad_record"` (M0-S2-T01b)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TEST_KIND` in `src/testing/test-kind.ts`: `const TEST_KIND: RecordKind<{ id: string; text: string; count: number }>` (M0-S2-T01b)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** A record that cannot be read is listed with kind, identifier and cause, stays unchanged on disk, and does not affect the others.

**Steps**
1. In `load-records.ts`, export `BadRecord` and the pure function `splitRows`. `rows` are the rows of the message `opened`. `key` is the text of the column. `parts` is `null` if that text is not a JSON list of texts.
2. Give the causes in this sequence of checks: `the kind is not known`; `the key is not readable`; `the value is not JSON`; `<path of the field>: <message of zod>` for the first schema fault; `the key does not agree with the value` if `kind.key(value)` is different from the parts.
3. One bad row never stops the loop. `openStore` uses `splitRows`. Its result is `success` also with bad records.
4. Add `badRecords` to `Store`. `get` and `list` give good records only.
5. A `put` or `delete` in a change with the key of a bad record gives `failure("bad_record", "the record <kind> <key> is not readable")` for the full change and writes nothing.
6. Add `deleteBadRecord` to `Store`: it deletes the row of a bad record in one commit and removes it from `badRecords`. A key that is not in the list gives `failure("absent", "There is no bad record <kind> <key>.")`. Only a decision of a person calls it (STO-21).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-20: each kind of damage leaves the good records` | `src/controller/store/bad-records.test.ts` | Beside two good rows, the test adds with a `Database`: a row of the kind `nope`, a row with the value `{"id":`, a row with `count` as a text, and a row whose key is `["z"]` and whose `id` is `y`. `openStore` gives `success`, `list(TEST_KIND)` has the two, and `badRecords()` has four. |
| `STO-21: a bad record keeps its bytes` | same | Open, try `put` and `Transaction.delete` of the row with the broken JSON (each `failure` with `bad_record`), and close. Key, value and revision of the row are the same as before. |
| `STO-22: each bad record has kind, identifier and cause` | same | The rows of the kind `nope` and with the broken JSON give the causes `the kind is not known` and `the value is not JSON`, with their `kind` and `parts`. |
| `STO-23: the list of one kind holds all good records` | same | With three good rows and one bad row of `TEST_KIND`, `list` has the three identifiers. |
| `STO-24: a record with an unknown harness name is kept` | same | A kind of the test file with the field `harness: z.string()` holds `nope`: `list` gives it with `harness` `nope`, and `badRecords()` is empty. |
| `STO-42: an error in one record does not stop the store` | same | After an open with a bad record, `put` of a different record gives `success`. |
| `STO-21: a person can delete a bad record` | same | `deleteBadRecord("nope", <its key>)` gives `success`. After a new open, `badRecords()` does not have it. |

**Acceptance**

```sh
bun test src/controller/store/bad-records.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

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
- Gives:
  - `StoredOperation` in `src/shared/records/operation.ts`: `type StoredOperation = { id: string; method: string; object: string; paramsHash: string; state: "intended" | "success" | "failure" | "not_known"; startedAt: number; endedAt?: number; result?: unknown; reason?: string; cause?: UnknownCause; message?: string; externalText?: string }`
  - `OPERATION` in `src/shared/records/operation.ts`: `const OPERATION: RecordKind<StoredOperation>`
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `StoreOptions` in `src/controller/store/store.ts`: `type StoreOptions = { stateDirectory: string; kinds: readonly RecordKind<unknown>[]; clock: Clock; faults?: StoreFaults; migrations?: readonly Migration[] }` (M0-S2-T08)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** `runOperation` writes the intention before an action and its outcome after it, and a repeat has no second effect.

**Steps**
1. In `operation.ts`, export `StoredOperation` and `OPERATION` (name `operation`, key `[id]`). `id` has 32 characters of `0-9a-f`. `cause` has the eight values of `UnknownCause`.
2. Export `runOperation`. If no operation has the identifier, write the record with `intended`, `startedAt` and the four values of `request`. If this write is not a `success`, return its outcome and do not call `action`.
3. Then call `action` and write its outcome: `success` with `result`, `failure` with `reason`, `message` and `externalText`, `unknown` with `cause`, `message` and `externalText`. Set `endedAt`. Return the outcome of `action`.
4. If the second write is not a `success`, return `unknown("interrupted", "the result of the operation could not be saved")`.
5. Keep the promises of the operations that run now in a `WeakMap` with the store as its key. A call with the same identifier, method and hash returns the promise that runs, or the stored outcome, and does not call `action`.
6. A stored `intended` without a promise that runs is left from an earlier process: return `unknown("interrupted", "the controller stopped during the operation")` and do not call `action`.
7. A stored identifier with a different `method` or `paramsHash` gives `failure("operation_id_reused", "the operation identifier belongs to a different operation")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the intention is stored before the action` | `src/controller/store/run-operation.test.ts` | Inside `action`, `get(OPERATION, [id])` has the state `intended`. After the end it has `success` and the `result`. |
| `a repeat has no second effect` | same | Two calls at the same time and a third after a new open call `action` one time. The three outcomes are equal. |
| `each outcome is stored and comes back` | same | A `failure("refused", "m", "x")` and an `unknown("timeout", "m")` come back equal from a repeat. |
| `an open intention after a restart is not known` | same | A record `intended` that the test puts gives `unknown` with `interrupted`, and `action` is called 0 times. |
| `a reused identifier is refused` | same | The same identifier with a different `method` gives `failure` with `operation_id_reused`. |
| `a failed intention write stops the action` | same | With `faults.refuseCommit = true`, the outcome is `failure` with `not_writable`, and `action` is called 0 times. |

**Acceptance**

```sh
bun test src/controller/store/run-operation.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `run-operation.ts` calls `action` in one place only.
- [ ] The result of an action is JSON data. The function has a comment that says so.

**Out of scope.** The 30 days of an operation identifier and its age check (M4-S1).

### M0-S2-T12 Add the store demonstration

- Size: small
- Depends on: M0-S2-T07, M0-S2-T11
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m0-s2.ts`
- Gives: none
- Uses:
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Store.badRecords` in `src/controller/store/store.ts`: `badRecords(): readonly BadRecord[]` (M0-S2-T10)
  - `TEST_KIND` in `src/testing/test-kind.ts`: `const TEST_KIND: RecordKind<{ id: string; text: string; count: number }>` (M0-S2-T01b)
  - `src/testing/store-child.ts`: `bun src/testing/store-child.ts <state directory> write <n> | change <killAtWrite> | hold | remove <killAtWrite>` (M0-S2-T07)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** One script shows the deliveries of the sprint.

**Steps**
1. Make a temporary directory, and one state directory in it for each step. Start `src/testing/store-child.ts` with `Bun.spawn` and `process.execPath`.
2. Step 1 runs the child with `write 5`, opens the store and prints `5 records`. Step 2 runs the child with `change 2` and prints `old old old`, the three texts after a new open.
3. Step 3 starts a `hold` child, waits for its line, calls `openStore` and prints the message of the `failure`. Then it ends the child.
4. Step 4 puts two records, closes the store, adds the row with the kind `nope`, the key `["b"]` and the value `{}` with `bun:sqlite`, opens the store and prints `badRecords()` as JSON.
5. Step 5 sets `schema_version` to `99` with `bun:sqlite`, opens the store and prints the message of the `failure`.
6. Print `STEP <n> OK: <text>` after each step and `M0-S2 DEMO PASSED` as the last line. Exit with 1 at the first step whose result is different. In a `finally` block, end each child and remove the directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m0-s2.ts
bun run check
```

Expected: five lines `STEP 1 OK` to `STEP 5 OK` and the last line `M0-S2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script leaves no process and no directory.
- [ ] The script compares each result in code before it prints `OK`.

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
