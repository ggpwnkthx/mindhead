# M0-S3 Data model

Milestone: M0 foundation
Sprint: M0-S3
Depends on: M0-S2
Requirements: DAT 1-19, 30-43
Specifications: docs/specs/interfaces/data-model.md
Tasks: 23
New dependencies: none

## Goal

Each record kind of the data model has a checked schema, a key and its references, and passes a round trip through the store.
The controller makes identifiers, removes records by table 8, and knows the location and mode of each of its files.

## Prerequisites

M0-S2 is done.

```sh
bun run check
bun test src/controller/store
```

Expected: each exits with 0.

## Deliveries

- D1: Each record kind of Data model has a schema in `src/shared/records/` and a store round trip test (M0-S3-T02, M0-S3-T02b, M0-S3-T05, M0-S3-T05b, M0-S3-T06, M0-S3-T06b, M0-S3-T06c, M0-S3-T07, M0-S3-T07b, M0-S3-T07c).
- D2: Identifiers obey the forms of table 1, and a record with a bad identifier is refused (M0-S3-T01, M0-S3-T02c, M0-S3-T03, M0-S3-T04).
- D3: A record that refers to an absent record becomes a bad record entry, not a crash (M0-S3-T11).
- D4: The controller files of DAT-34 to DAT-36 have their location and mode in one module each for paths, private writes and harness definitions (M0-S3-T12, M0-S3-T13).
- D5: The removal of an object deletes and keeps the records of table 8 (M0-S3-T09, M0-S3-T09b, M0-S3-T10).

## Tasks

### M0-S3-T01 Check identifiers and names

- Size: small
- Depends on: none
- Implements: DAT-1, DAT-39
- Read: docs/specs/interfaces/data-model.md section 4 "Identity" with table 1
- Files: create `src/shared/records/identifiers.ts`; create `src/shared/records/identifiers.test.ts`; change `src/shared/records/operation.ts`
- Gives:
  - `ShortId` in `src/shared/records/identifiers.ts`: `const ShortId: z.ZodType<string> // 10 of 0-9a-f; the same form of constant: HostId (or "local"), DiscoveryId, LongId, OperationId`
  - `WorkspaceName` in `src/shared/records/identifiers.ts`: `const WorkspaceName: z.ZodType<string> // the same form of constant: TaskName, ProjectName, HostName, LibrarySkillName, PublicSkillName, HarnessId, ProviderId, BranchName`
  - `newShortId` in `src/shared/records/identifiers.ts`: `newShortId(ids: IdSource): string`
  - `newLongId` in `src/shared/records/identifiers.ts`: `newLongId(ids: IdSource): string`
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string`
- Uses:
  - `OPERATION` in `src/shared/records/operation.ts`: `const OPERATION: RecordKind<StoredOperation>` (M0-S2-T11)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** One module has a schema for each form of table 1 and makes new identifiers from `IdSource`.

**Steps**
1. Export the `zod` schemas `ShortId` (10 of `0-9a-f`), `HostId` (`ShortId` or `local`), `DiscoveryId` (6 to 32 of `a-z0-9`), `LongId` (32 of `0-9a-f`) and `OperationId` (`LongId`).
2. Export one schema for each name of table 1: `WorkspaceName`, `TaskName`, `ProjectName`, `HostName`, `LibrarySkillName`, `PublicSkillName`, `HarnessId`, `ProviderId` (the form of `HarnessId`) and `BranchName` (1 to 201 characters).
3. Give each schema one message that starts with the name of the value and gives the rule: `workspace name: 1 to 40 of a-z, 0-9 and -, no hyphen at an end, no two hyphens together`. The other messages have the same form: `short identifier: 10 of 0-9 and a-f`, `host name: 1 to 100 characters without control characters`.
4. Export `newShortId` (5 random bytes) and `newLongId` (16 random bytes) from `ids.randomBytes` as hexadecimal digits.
5. Export `newOperationId`: the 12 hexadecimal digits of `clock.now()`, with zeros in front, then 10 random bytes as 20 hexadecimal digits.
6. In `operation.ts`, use `OperationId` for the field `id` and remove the regular expression there.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-1: each form accepts its limit values` | `src/shared/records/identifiers.test.ts` | A table in the test has, for each of the 14 schemas, one value at each limit of table 1 (for `WorkspaceName`: `a` and 40 times `a`). `safeParse` succeeds for each. |
| `DAT-1: each form refuses one above the limit and a bad character` | same | For each of the 14 schemas, a value one character above the limit and a value with a forbidden character fail. For `WorkspaceName` the values `a--b`, `-a` and `A` fail, and the message is the text of step 3. |
| `DAT-39: 10000 identifiers have the form and differ` | same | With `systemIdSource`, 5000 results of `newLongId` and 5000 of `newOperationId` pass `LongId`, and a `Set` of them has 10000 entries. |
| `DAT-39: the random digits come from the identifier source` | same | With a new `SequenceIdSource` and a `TestClock` at 1000, `newOperationId` starts with `0000000003e8`, and a second run with new sources gives the same text. |

**Acceptance**

```sh
bun test src/shared/records/identifiers.test.ts src/controller/store/run-operation.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other file of `src/` has a regular expression for an identifier of table 1.
- [ ] `identifiers.ts` calls no random function by itself.

**Out of scope.** The narrower rules for template names, saved command names (TPL-1, TPL-2 in M5-S10) and secret names (PRJ-31 in M3-S8).

### M0-S3-T02 Define the host, project and workspace records

- Size: medium
- Depends on: M0-S3-T01
- Implements: none
- Secondary: DAT-9
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" with table 2
- Files: create `src/shared/records/common.ts`; create `src/shared/records/hosts.ts`; create `src/shared/records/all-kinds.ts`; create `src/controller/data-model/host-records.test.ts`
- Gives:
  - `Timestamp` in `src/shared/records/common.ts`: `const Timestamp: z.ZodType<number> // milliseconds since 1970, an integer of 0 or more`
  - `RecordActor` in `src/shared/records/common.ts`: `const RecordActor: z.ZodType<RecordActor>; type RecordActor = { kind: "person" | "agent" | "orchestrator" | "automatic"; workspaceId?: string; name?: string; via?: string }`
  - `ControllerIdentity` in `src/shared/records/hosts.ts`: `type ControllerIdentity = { controllerId: string; schemaVersion: number } // const controllerIdentityKind, key ["controller"]`
  - `HostRecord` in `src/shared/records/hosts.ts`: `type HostRecord = { id: string; name: string; ssh?: { target: string; port?: number; identityFile?: string }; engine?: "podman" | "docker"; logins: boolean; maxWorkspaces: number; mark?: string; lastGoodCheck?: number }`
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>`
  - `HarnessVersionRecord` in `src/shared/records/hosts.ts`: `type HarnessVersionRecord = { harness: string; version: string; tests: Record<string, "pass" | "fail">; current: boolean; publishedAt?: number; exception: boolean; integrity?: string; registryAnswerAt?: number } // const harnessVersionKind`
  - `HarnessOnHostRecord` in `src/shared/records/hosts.ts`: `type HarnessOnHostRecord = { hostId: string; harness: string; versions: string[]; lastGoodVersion?: string; failureCause?: string; lastGoodImage?: string } // const harnessOnHostKind`
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]`
  - `harnessVersionKind` in `src/shared/records/hosts.ts`: `const harnessVersionKind: RecordKind<HarnessVersionRecord>`
  - `harnessOnHostKind` in `src/shared/records/hosts.ts`: `const harnessOnHostKind: RecordKind<HarnessOnHostRecord>`
  - `machineMoveKind` in `src/shared/records/hosts.ts`: `const machineMoveKind: RecordKind<{ oldMachineId: string }> // key ["machine"]`
  - `hostCleanupKind` in `src/shared/records/hosts.ts`: `const hostCleanupKind: RecordKind<{ hostId: string; object: "container" | "volume" | "network" | "image"; name: string; projectId?: string }> // key [hostId, object, name]`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `OPERATION` in `src/shared/records/operation.ts`: `const OPERATION: RecordKind<StoredOperation>` (M0-S2-T11)
  - `ShortId` in `src/shared/records/identifiers.ts`: `const ShortId: z.ZodType<string> // 10 of 0-9a-f; the same form of constant: HostId (or "local"), DiscoveryId, LongId, OperationId` (M0-S3-T01)
  - `WorkspaceName` in `src/shared/records/identifiers.ts`: `const WorkspaceName: z.ZodType<string> // the same form of constant: TaskName, ProjectName, HostName, LibrarySkillName, PublicSkillName, HarnessId, ProviderId, BranchName` (M0-S3-T01)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** Each row of table 2 has a schema and a kind, and one list has all kinds.

**Steps**
1. In `common.ts`, export the schemas `Timestamp` and `RecordActor` and the type `RecordActor`.
2. In `hosts.ts`, export for controller identity, machine move, host, harness version, harness on host and host cleanup a schema `<name>Schema` with `z.strictObject`, the type with `z.infer`, and the kind with `defineKind`. The kind name is the constant without `Kind`.
3. The keys are `["controller"]`, `["machine"]`, `[id]`, `[harness, version]`, `[hostId, harness]` and `[hostId, object, name]`, for controller identity, machine move, host, harness version, harness on host and host cleanup respectively.
4. Define `MachineMove` and `HostCleanupRecord` with the value types of their kind entries. `harnessOnHostKind` and `hostCleanupKind` refer to the host. The optional `projectId` of a cleanup uses `DiscoveryId` and has no reference, because the project may be gone. This field is an addition to the specification. The other kinds have no references.
5. Use the schemas of `identifiers.ts`: `HostId` for each host identifier, `HostName` for the name of a host, `HarnessId` for a harness. `maxWorkspaces` is an integer from 1 to 100, `port` one from 1 to 65535.
6. In `all-kinds.ts`, export `ALL_RECORD_KINDS` with these six kinds and `OPERATION`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: each record of table 2 keeps its contents` | `src/controller/data-model/host-records.test.ts` | Put one record of each of the six kinds with all optional fields set and a different value in each field. After a new open with `ALL_RECORD_KINDS`, `list` of each kind has one entry that equals its input. |
| `DAT-9: a host cleanup refers to its host` | same | `refs` of a host cleanup with `hostId: "local"` and `projectId: "aaaaaaaaaa"` is `[{ kind: "host", parts: ["local"] }]`. |
| `DAT-9: no two kinds have one name` | same | The names of `ALL_RECORD_KINDS` are all different. |

**Acceptance**

```sh
bun test src/controller/data-model/host-records.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each schema is `z.strictObject` and has no default value.
- [ ] `src/shared/records/` imports only `zod` and files of `src/shared/`.

**Out of scope.** The records about projects and workspaces (M0-S3-T02b).

### M0-S3-T02b Define the project and workspace records

- Size: medium
- Depends on: M0-S3-T02
- Implements: none
- Secondary: DAT-9
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records", the first three rows of table 3
- Files: create `src/shared/records/projects.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/data-model/core-records.test.ts`
- Gives:
  - `ProjectRecord` in `src/shared/records/projects.ts`: `type ProjectRecord = { id: string; name: string; source: string; settings: Record<string, unknown>; imageDigest?: string; imageDigestAt?: number; approvedAddresses: string[]; refreshedAt?: number; refreshFailure?: string }`
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>`
  - `StoredWorkspaceState` in `src/shared/records/projects.ts`: `type StoredWorkspaceState = "creating" | "running" | "stopping" | "stopped" | "error" | "removing"`
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId`
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `ShortId` in `src/shared/records/identifiers.ts`: `const ShortId: z.ZodType<string> // 10 of 0-9a-f; the same form of constant: HostId (or "local"), DiscoveryId, LongId, OperationId` (M0-S3-T01)
  - `WorkspaceName` in `src/shared/records/identifiers.ts`: `const WorkspaceName: z.ZodType<string> // the same form of constant: TaskName, ProjectName, HostName, LibrarySkillName, PublicSkillName, HarnessId, ProviderId, BranchName` (M0-S3-T01)
  - `Timestamp` in `src/shared/records/common.ts`: `const Timestamp: z.ZodType<number> // milliseconds since 1970, an integer of 0 or more` (M0-S3-T02)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A project and a workspace can be stored and read with all fields and references.

**Steps**
1. In `projects.ts`, export `projectSchema`, `ProjectRecord` and `projectKind` with the name `project` and the key `[id]`. `settings` is `z.record(z.string(), z.unknown())`; M1-S5 narrows it.
2. Export `StoredWorkspaceState`, `workspaceSchema`, `WorkspaceRecord` and `workspaceKind` with the name `workspace` and the key `[id]`.
3. The workspace schema has `id`, `name`, `projectId`, `hostId`, `state: StoredWorkspaceState`, `role: "independent" | "orchestrator" | "task"`, `agentStartMark: "none" | "asked" | "started"`, `supervisorInstance?: string` and `explanation?: string`. All identifiers and names are strings.
4. The other fields are `branch: string`, `baseCommit: string`, `parentId?: string`, `startSettings: Record<string, unknown>`, `archived: boolean`, `pinned: boolean`, `snapshotRun?: { operationId: string; startedAt: number }` and `networkFault?: { cause: string; at: number }`.
5. `refs` of a workspace gives its project and its host, in this sequence. `parentId` is not a reference, because the parent workspace can be removed.
6. Use `DiscoveryId` for the identifiers of a project and a workspace (a short identifier has this form too), and `ProjectName`, `WorkspaceName` and `BranchName` for the names.
7. Add the two kinds to `ALL_RECORD_KINDS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: a project and a workspace keep their contents` | `src/controller/data-model/core-records.test.ts` | One record of each kind with all optional fields set. After a new open each equals its input. |
| `DAT-9: a workspace refers to its project and its host` | same | `refs` is `[{ kind: "project", parts: ["aaaaaaaaaa"] }, { kind: "host", parts: ["local"] }]`. |

**Acceptance**

```sh
bun test src/controller/data-model/core-records.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The six stored states are written in `projects.ts` only.
- [ ] Each optional field is absent in a record without it, not an empty text.

### M0-S3-T02c Refuse a workspace without a host and a host with a used name

- Size: medium
- Depends on: M0-S3-T02b
- Implements: DAT-10, DAT-40
- Read: docs/specs/interfaces/data-model.md section 5 "Relations and authority" and "Lifetime and form"
- Files: create `src/controller/data-model/create.ts`; create `src/controller/data-model/create.test.ts`
- Gives:
  - `createHostRecord` in `src/controller/data-model/create.ts`: `createHostRecord(store: Store, record: HostRecord): Promise<Outcome<HostRecord, StoreRefusal | "name_in_use">>`
  - `createWorkspaceRecord` in `src/controller/data-model/create.ts`: `createWorkspaceRecord(store: Store, record: unknown): Promise<Outcome<WorkspaceRecord, StoreRefusal | "host_absent" | "project_absent">>`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `StoreRefusal` in `src/controller/store/store.ts`: `type StoreRefusal = "invalid" | "not_writable" | "write_timeout" | "bad_record"` (M0-S2-T01b)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `HostRecord` in `src/shared/records/hosts.ts`: `type HostRecord = { id: string; name: string; ssh?: { target: string; port?: number; identityFile?: string }; engine?: "podman" | "docker"; logins: boolean; maxWorkspaces: number; mark?: string; lastGoodCheck?: number }` (M0-S3-T02)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId` (M0-S3-T02b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `ProjectRecord` in `src/shared/records/projects.ts`: `type ProjectRecord = { id: string; name: string; source: string; settings: Record<string, unknown>; imageDigest?: string; imageDigestAt?: number; approvedAddresses: string[]; refreshedAt?: number; refreshFailure?: string }` (M0-S3-T02b)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A new workspace record names exactly one host and one project that exist, and two host names differ in more than capital letters.

**Steps**
1. Export `createWorkspaceRecord`. The parameter is `unknown`, because it can come from a client. A value that fails the schema of `workspaceKind` gives `failure("invalid", <path and message of the first fault>)`.
2. In one `transact`, look for the project and the host. If one is absent, return `failure("project_absent", "there is no project <id>")` or `failure("host_absent", "there is no host <id>")`. Else put the record.
3. Export `createHostRecord`. In one `transact`, compare `name.toLowerCase()` with the names of all hosts. If one is equal, return `failure("name_in_use", "the host \"<name of the first host>\" has this name")`. Else put the record.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-10: a workspace without a host, without a project and with two hosts is refused` | `src/controller/data-model/create.test.ts` | Three calls with a correct record without `hostId`, without `projectId`, and with `hostId: ["local", "b"]` give `failure` with `invalid`. `list(workspaceKind)` is empty. |
| `DAT-10: a workspace of an absent host or project is refused` | same | A `hostId` and then a `projectId` without a record give `host_absent` and `project_absent`, and no record. |
| `DAT-10: a workspace with one host and one project is stored` | same | The outcome is `success`, and `list(workspaceKind)` has the record. |
| `DAT-40: a host name differs in more than capital letters` | same | After the host `Build`, the host `build` gives `failure` with `name_in_use` and the message `the host "Build" has this name`. |

**Acceptance**

```sh
bun test src/controller/data-model/create.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each function reads and writes in one `transact`.
- [ ] No function of the file makes an identifier (M0-S3-T03 does it).

### M0-S3-T03 Reserve new keys and never reuse identifiers

- Size: medium
- Depends on: M0-S3-T02c
- Implements: DAT-2, DAT-3, DAT-7
- Read: docs/specs/interfaces/data-model.md section 4 "Identity"
- Files: create `src/controller/data-model/reserve.ts`; create `src/controller/data-model/reserve.test.ts`; change `src/controller/data-model/create.ts`; change `src/controller/data-model/create.test.ts`
- Gives:
  - `isIdentifierUsed` in `src/controller/data-model/reserve.ts`: `isIdentifierUsed(tx: Transaction, kind: RecordKind<unknown>, id: string, kinds: readonly RecordKind<unknown>[]): boolean`
  - `reserveId` in `src/controller/data-model/reserve.ts`: `reserveId(tx: Transaction, ids: IdSource, kind: RecordKind<unknown>, kinds: readonly RecordKind<unknown>[]): Outcome<string, "no_free_identifier">`
  - `createProjectRecord` in `src/controller/data-model/create.ts`: `createProjectRecord(store: Store, ids: IdSource, record: Omit<ProjectRecord, "id">): Promise<Outcome<ProjectRecord, StoreRefusal | "no_free_identifier">>`
  - `createHostRecord` in `src/controller/data-model/create.ts`: `createHostRecord(store: Store, ids: IdSource, record: Omit<HostRecord, "id">): Promise<Outcome<HostRecord, StoreRefusal | "name_in_use" | "no_free_identifier">>`
  - `createWorkspaceRecord` in `src/controller/data-model/create.ts`: `createWorkspaceRecord(store: Store, ids: IdSource, record: unknown): Promise<Outcome<WorkspaceRecord, StoreRefusal | "host_absent" | "project_absent" | "no_free_identifier">>`
  - `renameWorkspace` in `src/controller/data-model/create.ts`: `renameWorkspace(store: Store, id: string, name: string): Promise<Outcome<Committed, StoreRefusal | "absent">>`
  - `renameHost` in `src/controller/data-model/create.ts`: `renameHost(store: Store, id: string, name: string): Promise<Outcome<Committed, StoreRefusal | "absent" | "name_in_use">>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `RecordKey` in `src/shared/records/record-kind.ts`: `type RecordKey = { readonly kind: string; readonly parts: readonly string[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `Transaction` in `src/controller/store/store.ts`: `interface Transaction { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): void; delete(key: RecordKey): void }` (M0-S2-T03)
  - `Committed` in `src/controller/store/store.ts`: `type Committed = { revision: number; changes: readonly { kind: string; parts: readonly string[]; revision: number; deleted: boolean }[] }` (M0-S2-T03)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `newShortId` in `src/shared/records/identifiers.ts`: `newShortId(ids: IdSource): string` (M0-S3-T01)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)

**Goal.** A new record gets a key that no record has and that no old reference names, inside the transaction that writes it.

**Steps**
1. In `reserve.ts`, export `isIdentifierUsed`. It is `true` if `tx.get(kind, [id])` finds a record. It is also `true` if `refs` of a record of one of `kinds` has the key `{ kind: kind.name, parts: [id] }`.
2. Look also at each record of `kinds` whose value has the text field `workspaceId`, `receiverId` or `senderId` with the value `id`, if `kind.name` is `workspace`. Thus the history of a task and a removal record keep the identifier of a removed workspace. A removal record has the field `id`: a record of the kind `removal` with this key counts.
3. Export `reserveId`. It tries at most 10 results of `newShortId` and gives the first one that is not used, else `failure("no_free_identifier", "10 random identifiers are in use")`.
4. In `create.ts`, give the create functions the parameter `ids`. They call `reserveId` with `ALL_RECORD_KINDS` in the `transact` that puts the record. The input has no `id`. `createWorkspaceRecord` refuses an input with an `id` with `invalid`.
5. Add `createProjectRecord`. The local host has the identifier `local` and does not use `createHostRecord`: M1-S2 puts its record.
6. Add `renameWorkspace` and `renameHost`. They change the field `name` only. `renameHost` compares the names as `createHostRecord` does, without the host itself.
7. Change the calls in `src/controller/data-model/create.test.ts` to the new signatures.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-2: two requests with the same random value get two identifiers` | `src/controller/data-model/reserve.test.ts` | An `IdSource` of the test gives the same 5 bytes for its first two calls and then different ones. Two `createProjectRecord` calls without `await` between them give two different identifiers, and the two records have their own names. |
| `DAT-3: a rename and a new open keep the identifiers` | same | After `renameWorkspace`, `renameHost` and a new open, `id`, `hostId` and `projectId` of the workspace and `id` of the host are the same, and the two names are new. |
| `DAT-7: the identifier of a removed workspace is not used again` | same | A kind of the test file with the field `workspaceId` has a record that names `aaaaaaaaaa`, and there is no workspace with this identifier. `isIdentifierUsed` is `true` for it, and `reserveId` with a source that gives it first returns the second value. |
| `DAT-2: ten used identifiers are a failure` | same | A source that always gives the identifier of a stored project gives `failure` with `no_free_identifier`, and the store has one project. |

**Acceptance**

```sh
bun test src/controller/data-model/reserve.test.ts src/controller/data-model/create.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No create function reads a key outside the transaction that writes it.
- [ ] No function changes the `id` of a record.

### M0-S3-T04 Make workspace and task names

- Size: small
- Depends on: M0-S3-T01
- Implements: DAT-4, DAT-5
- Read: docs/specs/interfaces/data-model.md section 4 "Identity"
- Files: create `src/controller/data-model/names.ts`; create `src/controller/data-model/names.test.ts`
- Gives:
  - `uniqueWorkspaceName` in `src/controller/data-model/names.ts`: `uniqueWorkspaceName(text: string, taken: ReadonlySet<string>): Outcome<string, "empty">`
  - `taskNameFrom` in `src/controller/data-model/names.ts`: `taskNameFrom(input: string): Outcome<string, "empty">`
- Uses:
  - `WorkspaceName` in `src/shared/records/identifiers.ts`: `const WorkspaceName: z.ZodType<string> // the same form of constant: TaskName, ProjectName, HostName, LibrarySkillName, PublicSkillName, HarnessId, ProviderId, BranchName` (M0-S3-T01)

**Goal.** A name comes from the first words of a task prompt and stays in the limits of table 1, also with a suffix.

**Steps**
1. Write one local function `convert(text)`: small letters, each group of other characters than `a-z` and `0-9` becomes one `-`, cut to 40 characters, then no `-` at an end.
2. Export `uniqueWorkspaceName`. An empty result of `convert` gives `failure("empty", "the text has no letter and no digit for a name")`. The caller decides on a different name.
3. If `taken` has the name, try the suffixes `-2`, `-3` and so on. Cut the base so that base and suffix have at most 40 characters, and remove a `-` at the end of the cut base.
4. Export `taskNameFrom` with `convert`. An empty result gives `failure("empty", "the task name has no letter and no digit")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-4: a suffix keeps the name at 40 characters` | `src/controller/data-model/names.test.ts` | With 40 times `a` in `taken`, the same text gives 38 times `a` and `-2`. It passes `WorkspaceName`. |
| `DAT-4: a cut before a suffix leaves no double hyphen` | same | A name of 37 times `a`, `-` and `bb` is taken. The result is 37 times `a` and `-2`. |
| `DAT-4: words become a name` | same | `Fix the  Timer: now!` gives `fix-the-timer-now`. With this name and `fix-the-timer-now-2` in `taken` it gives `fix-the-timer-now-3`. |
| `DAT-5: a task name that becomes empty is refused` | same | `taskNameFrom("!!!")` gives `failure` with `empty`. |

**Acceptance**

```sh
bun test src/controller/data-model/names.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The functions read and write no store.
- [ ] The conversion of characters is in one function.

### M0-S3-T05 Define the records of runs, removals and devices

- Size: medium
- Depends on: M0-S3-T02c
- Implements: none
- Secondary: DAT-9
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" table 3, the rows "Agent run" to "Removal record"
- Files: create `src/shared/records/runs.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/data-model/workspace-records.test.ts`
- Gives:
  - `AgentRunRecord` in `src/shared/records/runs.ts`: `type AgentRunRecord = { workspaceId: string; runId: string; harness: string; harnessVersion: string; model?: string; startedAt: number; endedAt?: number }`
  - `agentRunKind` in `src/shared/records/runs.ts`: `const agentRunKind: RecordKind<AgentRunRecord>`
  - `AuditResultRecord` in `src/shared/records/runs.ts`: `type AuditResultRecord = { workspaceId: string; at: number; checks: { name: string; result: "ok" | "fail" | "not_known"; cause?: string }[] }`
  - `auditResultKind` in `src/shared/records/runs.ts`: `const auditResultKind: RecordKind<AuditResultRecord>`
  - `FailedStartRecord` in `src/shared/records/runs.ts`: `type FailedStartRecord = { workspaceId: string; at: number; explanation: string }`
  - `failedStartKind` in `src/shared/records/runs.ts`: `const failedStartKind: RecordKind<FailedStartRecord>`
  - `RemovalRecord` in `src/shared/records/runs.ts`: `type RemovalRecord = { id: string; name: string; projectId: string; hostId: string; state: string; by: RecordActor; why?: string; at: number; taskId?: string; saved?: string; omitted: string[]; lossConfirmed: boolean; hostLost: boolean }`
  - `removalKind` in `src/shared/records/runs.ts`: `const removalKind: RecordKind<RemovalRecord>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `ShortId` in `src/shared/records/identifiers.ts`: `const ShortId: z.ZodType<string> // 10 of 0-9a-f; the same form of constant: HostId (or "local"), DiscoveryId, LongId, OperationId` (M0-S3-T01)
  - `Timestamp` in `src/shared/records/common.ts`: `const Timestamp: z.ZodType<number> // milliseconds since 1970, an integer of 0 or more` (M0-S3-T02)
  - `RecordActor` in `src/shared/records/common.ts`: `const RecordActor: z.ZodType<RecordActor>; type RecordActor = { kind: "person" | "agent" | "orchestrator" | "automatic"; workspaceId?: string; name?: string; via?: string }` (M0-S3-T02)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The records of agent runs, audits, failed starts and removals exist.

**Steps**
1. In `runs.ts`, export for each type of `Gives` a schema `<name>Schema` with `z.strictObject`, the type and the kind. The names of the kinds are `agentRun`, `auditResult`, `failedStart` and `removal`.
2. The keys are `[workspaceId, runId]`, `[workspaceId, at]`, `[workspaceId, at]` and `[id]`. The `id` of a removal is the identifier of the former workspace.
3. `agentRunKind` and `auditResultKind` refer to the workspace. A failed start and a removal have no references, because the two stay after the removal of the workspace.
4. `saved` of a removal is the prefix of the git references of the saved work, for example `refs/mindhead/<id>/`. `omitted` has one text for each omitted item.
5. Add the four kinds to `ALL_RECORD_KINDS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: the records of runs and removals keep their contents` | `src/controller/data-model/workspace-records.test.ts` | One record of each of the four kinds with all optional fields set. After a new open each equals its input. |
| `DAT-9: a removal record refers to nothing` | same | `refs` of the removal and of the failed start is `[]`, and `refs` of the agent run is `[{ kind: "workspace", parts: [<its workspaceId>] }]`. |

**Acceptance**

```sh
bun test src/controller/data-model/workspace-records.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The explanation of a failed start has no length limit in the schema.
- [ ] No key is one text that joins two values.

### M0-S3-T05b Define the records of connections and devices

- Size: medium
- Depends on: M0-S3-T05
- Implements: DAT-6
- Secondary: DAT-9
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" table 3, the rows "Forward" to "Device permission"
- Files: create `src/shared/records/connections.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/data-model/connection-records.test.ts`
- Gives:
  - `ForwardRecord` in `src/shared/records/connections.ts`: `type ForwardRecord = { workspaceId: string; port: number; localPort: number; closedByPerson: boolean }`
  - `forwardKind` in `src/shared/records/connections.ts`: `const forwardKind: RecordKind<ForwardRecord>`
  - `PreviewRecord` in `src/shared/records/connections.ts`: `type PreviewRecord = { workspaceId: string; port: number; address: string }`
  - `previewKind` in `src/shared/records/connections.ts`: `const previewKind: RecordKind<PreviewRecord>`
  - `PublishedBranchRecord` in `src/shared/records/connections.ts`: `type PublishedBranchRecord = { workspaceId: string; branch: string; commit: string }`
  - `publishedBranchKind` in `src/shared/records/connections.ts`: `const publishedBranchKind: RecordKind<PublishedBranchRecord>`
  - `PullRequestRecord` in `src/shared/records/connections.ts`: `type PullRequestRecord = { workspaceId: string; branch: string; number: number; address: string; state: string; stateAt: number }`
  - `pullRequestKind` in `src/shared/records/connections.ts`: `const pullRequestKind: RecordKind<PullRequestRecord>`
  - `DeviceRecord` in `src/shared/records/connections.ts`: `type DeviceRecord = { identity: string; name: string; devicePort: number; additionalIdentities: string[] }`
  - `deviceKind` in `src/shared/records/connections.ts`: `const deviceKind: RecordKind<DeviceRecord>`
  - `DevicePermissionRecord` in `src/shared/records/connections.ts`: `type DevicePermissionRecord = { device: string; scope: "project" | "workspace"; scopeId: string; decision: "allow" | "deny"; suspended: boolean }`
  - `devicePermissionKind` in `src/shared/records/connections.ts`: `const devicePermissionKind: RecordKind<DevicePermissionRecord>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `ShortId` in `src/shared/records/identifiers.ts`: `const ShortId: z.ZodType<string> // 10 of 0-9a-f; the same form of constant: HostId (or "local"), DiscoveryId, LongId, OperationId` (M0-S3-T01)
  - `WorkspaceName` in `src/shared/records/identifiers.ts`: `const WorkspaceName: z.ZodType<string> // the same form of constant: TaskName, ProjectName, HostName, LibrarySkillName, PublicSkillName, HarnessId, ProviderId, BranchName` (M0-S3-T01)
  - `Timestamp` in `src/shared/records/common.ts`: `const Timestamp: z.ZodType<number> // milliseconds since 1970, an integer of 0 or more` (M0-S3-T02)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The other records of table 3 exist, and composite keys stay separate.

**Steps**
1. In `connections.ts`, export for each type of `Gives` a schema `<name>Schema` with `z.strictObject`, the type and the kind. The name of a kind is its constant without `Kind`.
2. The keys are `[workspaceId, port]` for a forward and a preview, `[workspaceId, branch]` for a published branch and a pull request, `[identity]` for a device, and `[device, scope, scopeId]` for a device permission.
3. The first four kinds refer to the workspace. A device permission refers to the device and to the project or workspace that `scope` and `scopeId` give. A device has no references.
4. Each port is an integer from 1 to 65535.
5. Add the six kinds to `ALL_RECORD_KINDS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: the records of connections and devices keep their contents` | `src/controller/data-model/connection-records.test.ts` | One record of each of the six kinds. After a new open each equals its input. |
| `DAT-6: branches a/b and a-b give two pull request records` | same | Two pull requests of one workspace with the branches `a/b` and `a-b` and the numbers 1 and 2. After a new open, `list(pullRequestKind)` has two entries, and each branch has its number. |

**Acceptance**

```sh
bun test src/controller/data-model/connection-records.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No key is one text that joins two values.
- [ ] `state` of a pull request is a text: M3-S10 gives its values.

### M0-S3-T06 Define the task and message records

- Size: medium
- Depends on: M0-S3-T03
- Implements: DAT-11, DAT-12
- Secondary: DAT-9
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" table 4, the rows "Goal" to "Task history"
- Files: create `src/shared/records/tasks.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/data-model/task-records.test.ts`
- Gives:
  - `GoalRecord` in `src/shared/records/tasks.ts`: `type GoalRecord = { projectId: string; id: string; text: string; progress: string }`
  - `goalKind` in `src/shared/records/tasks.ts`: `const goalKind: RecordKind<GoalRecord>`
  - `TaskRecord` in `src/shared/records/tasks.ts`: `type TaskRecord = { projectId: string; id: string; name: string; prompt: string; status: string; position: number; dependencies: string[]; reasons: string[]; currentAttempt?: number }`
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>`
  - `AttemptRecord` in `src/shared/records/tasks.ts`: `type AttemptRecord = { projectId: string; taskId: string; number: number; hostId: string; harness: string; model?: string; skills: string[]; result?: string; workspaceId?: string }`
  - `attemptKind` in `src/shared/records/tasks.ts`: `const attemptKind: RecordKind<AttemptRecord>`
  - `TaskEventRecord` in `src/shared/records/tasks.ts`: `type TaskEventRecord = { projectId: string; taskId: string; number: number; at: number; by: RecordActor; type: string; evidence?: string }`
  - `taskEventKind` in `src/shared/records/tasks.ts`: `const taskEventKind: RecordKind<TaskEventRecord>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `ShortId` in `src/shared/records/identifiers.ts`: `const ShortId: z.ZodType<string> // 10 of 0-9a-f; the same form of constant: HostId (or "local"), DiscoveryId, LongId, OperationId` (M0-S3-T01)
  - `WorkspaceName` in `src/shared/records/identifiers.ts`: `const WorkspaceName: z.ZodType<string> // the same form of constant: TaskName, ProjectName, HostName, LibrarySkillName, PublicSkillName, HarnessId, ProviderId, BranchName` (M0-S3-T01)
  - `Timestamp` in `src/shared/records/common.ts`: `const Timestamp: z.ZodType<number> // milliseconds since 1970, an integer of 0 or more` (M0-S3-T02)
  - `RecordActor` in `src/shared/records/common.ts`: `const RecordActor: z.ZodType<RecordActor>; type RecordActor = { kind: "person" | "agent" | "orchestrator" | "automatic"; workspaceId?: string; name?: string; via?: string }` (M0-S3-T02)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `renameWorkspace` in `src/controller/data-model/create.ts`: `renameWorkspace(store: Store, id: string, name: string): Promise<Outcome<Committed, StoreRefusal | "absent">>` (M0-S3-T03)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)

**Goal.** The records of the plan exist, and a task refers to workspaces and tasks by identifier.

**Steps**
1. In `tasks.ts`, export for each type of `Gives` a schema `<name>Schema` with `z.strictObject`, the type and the kind. The names of the kinds are `goal`, `task`, `attempt` and `taskEvent`.
2. The keys are `[projectId, id]` for a goal and a task, and `[projectId, taskId, number]` for an attempt and a task event.
3. A goal and a task refer to the project. A task also refers to each task of `dependencies` and `reasons`. An attempt and a task event refer to the task only: the workspace of an attempt can be removed.
4. `dependencies` and `reasons` are two lists of task identifiers. `status` and `result` are texts: M5-S2 gives their values.
5. Add the four kinds to `ALL_RECORD_KINDS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: the records of the plan keep their contents` | `src/controller/data-model/task-records.test.ts` | One record of each of the four kinds with all optional fields set. After a new open each equals its input. |
| `DAT-11: two attempts name their workspaces by identifier` | same | Two workspaces and two attempts of one task that name them. After `renameWorkspace` of the first one, `get(workspaceKind, [attempt.workspaceId])` gives for attempt 1 the record with the new name and for attempt 2 the second workspace. |
| `DAT-12: a reason is not a dependency` | same | A task with `reasons: ["bbbbbbbbbb"]` and `dependencies: []` has the same two lists after a new open. |

**Acceptance**

```sh
bun test src/controller/data-model/task-records.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No record of this card has a field with the name of a workspace.
- [ ] The status texts are not listed here.

### M0-S3-T06b Define the queue and message records

- Size: medium
- Depends on: M0-S3-T06
- Implements: DAT-13
- Secondary: DAT-9
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" table 4, the rows "Queue entry" to "Publication request"
- Files: create `src/shared/records/messages.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/data-model/queue.ts`; create `src/controller/data-model/message-records.test.ts`
- Gives:
  - `QueueEntryRecord` in `src/shared/records/messages.ts`: `type QueueEntryRecord = { workspaceId: string; id: string; text: string; source: RecordActor; position: number; at: number; sendNow: boolean; deliveryId?: string; deliveryStatus: string }`
  - `queueEntryKind` in `src/shared/records/messages.ts`: `const queueEntryKind: RecordKind<QueueEntryRecord>`
  - `queueStatusKind` in `src/shared/records/messages.ts`: `const queueStatusKind: RecordKind<{ workspaceId: string; paused: boolean }>`
  - `AgentMessageRecord` in `src/shared/records/messages.ts`: `type AgentMessageRecord = { receiverId: string; id: string; text: string; source: RecordActor; at: number; group?: string }`
  - `agentMessageKind` in `src/shared/records/messages.ts`: `const agentMessageKind: RecordKind<AgentMessageRecord>`
  - `QuestionRecord` in `src/shared/records/messages.ts`: `type QuestionRecord = { senderId: string; id: string; text: string; receiverId: string; at: number; answer?: string; delivered: boolean }`
  - `questionKind` in `src/shared/records/messages.ts`: `const questionKind: RecordKind<QuestionRecord>`
  - `ReportRecord` in `src/shared/records/messages.ts`: `type ReportRecord = { senderId: string; number: number; text: string; receiverId: string; at: number; received: boolean }`
  - `reportKind` in `src/shared/records/messages.ts`: `const reportKind: RecordKind<ReportRecord>`
  - `PublicationRequestRecord` in `src/shared/records/messages.ts`: `type PublicationRequestRecord = { workspaceId: string; id: string; commit: string; branch: string; title: string; body: string; at: number; decision?: "approved" | "refused"; by?: RecordActor; reason?: string }`
  - `publicationRequestKind` in `src/shared/records/messages.ts`: `const publicationRequestKind: RecordKind<PublicationRequestRecord>`
  - `appendQueueEntry` in `src/controller/data-model/queue.ts`: `appendQueueEntry(store: Store, entry: Omit<QueueEntryRecord, "position">): Promise<Outcome<QueueEntryRecord, StoreRefusal>>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `ShortId` in `src/shared/records/identifiers.ts`: `const ShortId: z.ZodType<string> // 10 of 0-9a-f; the same form of constant: HostId (or "local"), DiscoveryId, LongId, OperationId` (M0-S3-T01)
  - `WorkspaceName` in `src/shared/records/identifiers.ts`: `const WorkspaceName: z.ZodType<string> // the same form of constant: TaskName, ProjectName, HostName, LibrarySkillName, PublicSkillName, HarnessId, ProviderId, BranchName` (M0-S3-T01)
  - `RecordActor` in `src/shared/records/common.ts`: `const RecordActor: z.ZodType<RecordActor>; type RecordActor = { kind: "person" | "agent" | "orchestrator" | "automatic"; workspaceId?: string; name?: string; via?: string }` (M0-S3-T02)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `StoreRefusal` in `src/controller/store/store.ts`: `type StoreRefusal = "invalid" | "not_writable" | "write_timeout" | "bad_record"` (M0-S2-T01b)
  - `moveToPosition` in `src/controller/store/changes.ts`: `moveToPosition<T extends { position: number }>(store: Store, kind: RecordKind<T>, group: (value: T) => boolean, parts: readonly string[], index: number): Promise<Outcome<Committed, StoreRefusal | "absent">>` (M0-S2-T07)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)

**Goal.** The records of messages exist, and the entries of one message queue have different positions.

**Steps**
1. In `messages.ts`, export for each type of `Gives` a schema `<name>Schema` with `z.strictObject`, the type and the kind. The name of a kind is its constant without `Kind`.
2. The keys are `[workspaceId, id]` for a queue entry and a publication request, `[workspaceId]` for the queue status, `[receiverId, id]` for an agent message, `[senderId, id]` for a question and `[senderId, number]` for a report. Each `id` is a `LongId`.
3. Each kind refers to the workspace of the first part of its key. The workspace in the other field (`receiverId` of a question or a report) is not a reference.
4. `deliveryStatus` is a text: M3-S5 gives its values.
5. Add the six kinds to `ALL_RECORD_KINDS`.
6. In `queue.ts`, export `appendQueueEntry`. In one `transact` it sets `position` to one more than the highest position of the workspace, or 0 for the first entry. A move uses `moveToPosition`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: the records of messages keep their contents` | `src/controller/data-model/message-records.test.ts` | One record of each of the six kinds with all optional fields set. After a new open each equals its input. |
| `DAT-13: new entries get different positions` | same | Three `appendQueueEntry` calls without `await` between them for the workspace A and one for B give the positions 0, 1 and 2, and 0. |
| `DAT-13: moves at the same time keep different positions` | same | Two `moveToPosition` calls without `await` between them move the first entry of A to index 2 and the third to index 0. The positions of A are 0, 1 and 2, and the entry of B is the same as before. |

**Acceptance**

```sh
bun test src/controller/data-model/message-records.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `queue.ts` has no second function that moves an entry.
- [ ] No record of this card refers to a workspace by its name.

### M0-S3-T06c Define the records of the search, the notes and the test runs

- Size: medium
- Depends on: M0-S3-T06b
- Implements: none
- Secondary: DAT-9
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" table 4, the rows "Kept text" to "Test run"
- Files: create `src/shared/records/kept.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/data-model/kept-records.test.ts`
- Gives:
  - `KeptTextRecord` in `src/shared/records/kept.ts`: `type KeptTextRecord = { workspaceId: string; number: number; author: string; type: string; at: number; text: string; olderAbsent: boolean } // const keptTextKind`
  - `keptTextKind` in `src/shared/records/kept.ts`: `const keptTextKind: RecordKind<KeptTextRecord>`
  - `OwnWordsRecord` in `src/shared/records/kept.ts`: `type OwnWordsRecord = { workspaceId: string; turn: number; text: string; at: number }`
  - `ownWordsKind` in `src/shared/records/kept.ts`: `const ownWordsKind: RecordKind<OwnWordsRecord>`
  - `ActivityEventRecord` in `src/shared/records/kept.ts`: `type ActivityEventRecord = { workspaceId: string; number: number; type: string; at: number; by: RecordActor; data: Record<string, unknown> }`
  - `activityEventKind` in `src/shared/records/kept.ts`: `const activityEventKind: RecordKind<ActivityEventRecord>`
  - `SeenMarkRecord` in `src/shared/records/kept.ts`: `type SeenMarkRecord = { workspaceId: string; turn: number; at: number }`
  - `seenMarkKind` in `src/shared/records/kept.ts`: `const seenMarkKind: RecordKind<SeenMarkRecord>`
  - `ReviewNoteRecord` in `src/shared/records/kept.ts`: `type ReviewNoteRecord = { workspaceId: string; id: string; file: string; line: number; version: string; lineText: string; text: string; deliveryStatus: string }`
  - `reviewNoteKind` in `src/shared/records/kept.ts`: `const reviewNoteKind: RecordKind<ReviewNoteRecord>`
  - `TestRunRecord` in `src/shared/records/kept.ts`: `type TestRunRecord = { workspaceId: string; id: string; command: string; commit: string; uncommitted: boolean; state: string; startedAt: number; endedAt?: number; failedTests: string[]; output: string }`
  - `testRunKind` in `src/shared/records/kept.ts`: `const testRunKind: RecordKind<TestRunRecord>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `ShortId` in `src/shared/records/identifiers.ts`: `const ShortId: z.ZodType<string> // 10 of 0-9a-f; the same form of constant: HostId (or "local"), DiscoveryId, LongId, OperationId` (M0-S3-T01)
  - `Timestamp` in `src/shared/records/common.ts`: `const Timestamp: z.ZodType<number> // milliseconds since 1970, an integer of 0 or more` (M0-S3-T02)
  - `RecordActor` in `src/shared/records/common.ts`: `const RecordActor: z.ZodType<RecordActor>; type RecordActor = { kind: "person" | "agent" | "orchestrator" | "automatic"; workspaceId?: string; name?: string; via?: string }` (M0-S3-T02)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The last six records of table 4 exist.

**Steps**
1. In `kept.ts`, export for each type of `Gives` a schema `<name>Schema` with `z.strictObject`, the type and the kind. The name of a kind is its constant without `Kind`.
2. The keys are `[workspaceId, number]` for a kept text and an activity event, `[workspaceId, turn]` for own words, `[workspaceId]` for a seen mark, and `[workspaceId, id]` for a review note and a test run.
3. The kept text and the own words have no references, because they stay after the removal of the workspace (table 8). The four other kinds refer to the workspace.
4. `number`, `turn` and `line` are integers of 0 or more. `type`, `state` and `deliveryStatus` are texts: later sprints give their values.
5. Add the six kinds to `ALL_RECORD_KINDS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: the records of the search, the notes and the test runs keep their contents` | `src/controller/data-model/kept-records.test.ts` | One record of each of the six kinds with all optional fields set. After a new open each equals its input. |
| `DAT-9: a kept text refers to nothing` | same | `refs` of the kept text and of the own words is `[]`. `refs` of the review note is `[{ kind: "workspace", parts: [<its workspaceId>] }]`. |

**Acceptance**

```sh
bun test src/controller/data-model/kept-records.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No key is one text that joins two values.
- [ ] Each of the 16 rows of table 4 has a kind in `ALL_RECORD_KINDS`.

### M0-S3-T07 Define the credential, skill and settings records

- Size: medium
- Depends on: M0-S3-T02c
- Implements: DAT-17
- Secondary: DAT-9
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" table 5, the rows "Login" to "Usage interface"
- Files: create `src/shared/records/credentials.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/data-model/credential-records.test.ts`
- Gives:
  - `ValueRef` in `src/shared/records/credentials.ts`: `type ValueRef = { file: "logins" | "keys"; key: string }`
  - `LoginRecord` in `src/shared/records/credentials.ts`: `type LoginRecord = { id: string; provider: string; name: string; projects: string[] | "all"; harnesses: string[]; expiresAt?: number; revision: number; valueRef: ValueRef }`
  - `loginKind` in `src/shared/records/credentials.ts`: `const loginKind: RecordKind<LoginRecord>`
  - `ProviderDefinitionRecord` in `src/shared/records/credentials.ts`: `type ProviderDefinitionRecord = { id: string; name: string; protocol: string; address: string; models: string[] } // const providerDefinitionKind`
  - `providerDefinitionKind` in `src/shared/records/credentials.ts`: `const providerDefinitionKind: RecordKind<ProviderDefinitionRecord>`
  - `SecretRecord` in `src/shared/records/credentials.ts`: `type SecretRecord = { range: string; name: string; changedAt: number; valueRef: ValueRef } // range: a project identifier or "all"`
  - `secretKind` in `src/shared/records/credentials.ts`: `const secretKind: RecordKind<SecretRecord>`
  - `CredentialCopyRecord` in `src/shared/records/credentials.ts`: `type CredentialCopyRecord = { credential: string; workspaceId: string; hostId: string; revision: number; at: number }`
  - `credentialCopyKind` in `src/shared/records/credentials.ts`: `const credentialCopyKind: RecordKind<CredentialCopyRecord>`
  - `UsageRecord` in `src/shared/records/credentials.ts`: `type UsageRecord = { provider: string; period: string; figure?: number; source: string; at: number; endsAt?: number; status: "limited" | "near" | "ok" | "unknown"; limitTries: number; lastTryAt?: number }`
  - `usageKind` in `src/shared/records/credentials.ts`: `const usageKind: RecordKind<UsageRecord>`
  - `usageInterfaceKind` in `src/shared/records/credentials.ts`: `const usageInterfaceKind: RecordKind<{ provider: string; permitted: boolean }>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `ShortId` in `src/shared/records/identifiers.ts`: `const ShortId: z.ZodType<string> // 10 of 0-9a-f; the same form of constant: HostId (or "local"), DiscoveryId, LongId, OperationId` (M0-S3-T01)
  - `WorkspaceName` in `src/shared/records/identifiers.ts`: `const WorkspaceName: z.ZodType<string> // the same form of constant: TaskName, ProjectName, HostName, LibrarySkillName, PublicSkillName, HarnessId, ProviderId, BranchName` (M0-S3-T01)
  - `Timestamp` in `src/shared/records/common.ts`: `const Timestamp: z.ZodType<number> // milliseconds since 1970, an integer of 0 or more` (M0-S3-T02)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The records of credentials and of usage exist. A credential record holds a reference and never a value.

**Steps**
1. In `credentials.ts`, export for each type of `Gives` a schema `<name>Schema` with `z.strictObject`, the type and the kind. The name of a kind is its constant without `Kind`.
2. The keys are `[id, provider]` for a login, `[id]` for a provider definition, `[range, name]` for a secret, `[credential, workspaceId]` for a credential copy, `[provider, period]` for the usage and `[provider]` for the usage interface.
3. A secret refers to the project of `range`, except for `all`. A credential copy refers to the workspace and the host. The other kinds have no references.
4. No record of this card has a field for a private value. `valueRef` names the file and the key in it: `logins` is the login file and `keys` the key file.
5. Add the six kinds to `ALL_RECORD_KINDS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: the records of credentials and usage keep their contents` | `src/controller/data-model/credential-records.test.ts` | One record of each of the six kinds with all optional fields set. After a new open each equals its input. |
| `DAT-17: a login and a secret record refuse a value field` | same | A `put` of a login with the extra field `token` and of a secret with the extra field `value` (each built with `JSON.parse`) gives `failure` with `invalid`. After the close, the bytes of `store.db` and its `-wal` file do not contain the random text of the two fields. |

**Acceptance**

```sh
bun test src/controller/data-model/credential-records.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `credentials.ts` does not import `src/shared/secret.ts`.
- [ ] The message of a refused record has the name of the extra field and not its value.

### M0-S3-T07b Define the skill records

- Size: medium
- Depends on: M0-S3-T07
- Implements: DAT-16
- Secondary: DAT-9
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" table 5, the rows "Library skill" to "Assessment"
- Files: create `src/shared/records/skills.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/data-model/skill-records.test.ts`
- Gives:
  - `SkillFile` in `src/shared/records/skills.ts`: `type SkillFile = { path: string; content: string; executable: boolean }`
  - `LibrarySkillRecord` in `src/shared/records/skills.ts`: `type LibrarySkillRecord = { name: string; source: string; revision: string; projects: string[] | "all"; files: SkillFile[] }`
  - `librarySkillKind` in `src/shared/records/skills.ts`: `const librarySkillKind: RecordKind<LibrarySkillRecord>`
  - `skillRepositoryKind` in `src/shared/records/skills.ts`: `const skillRepositoryKind: RecordKind<{ address: string; commit: string; projects: string[] | "all" }>`
  - `keptSkillKind` in `src/shared/records/skills.ts`: `const keptSkillKind: RecordKind<{ revision: string; files: SkillFile[] }>`
  - `SkillDecisionRecord` in `src/shared/records/skills.ts`: `type SkillDecisionRecord = { projectId: string; revision: string; approved: boolean; by: RecordActor; at: number; reason?: string }`
  - `skillDecisionKind` in `src/shared/records/skills.ts`: `const skillDecisionKind: RecordKind<SkillDecisionRecord>`
  - `givenSkillKind` in `src/shared/records/skills.ts`: `const givenSkillKind: RecordKind<{ workspaceId: string; name: string; revision: string; by: RecordActor }>`
  - `AssessmentRecord` in `src/shared/records/skills.ts`: `type AssessmentRecord = { revision: string; harness: string; model: string; at: number; result?: string; findings: string[]; progress?: string }`
  - `assessmentKind` in `src/shared/records/skills.ts`: `const assessmentKind: RecordKind<AssessmentRecord>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `ShortId` in `src/shared/records/identifiers.ts`: `const ShortId: z.ZodType<string> // 10 of 0-9a-f; the same form of constant: HostId (or "local"), DiscoveryId, LongId, OperationId` (M0-S3-T01)
  - `WorkspaceName` in `src/shared/records/identifiers.ts`: `const WorkspaceName: z.ZodType<string> // the same form of constant: TaskName, ProjectName, HostName, LibrarySkillName, PublicSkillName, HarnessId, ProviderId, BranchName` (M0-S3-T01)
  - `Timestamp` in `src/shared/records/common.ts`: `const Timestamp: z.ZodType<number> // milliseconds since 1970, an integer of 0 or more` (M0-S3-T02)
  - `RecordActor` in `src/shared/records/common.ts`: `const RecordActor: z.ZodType<RecordActor>; type RecordActor = { kind: "person" | "agent" | "orchestrator" | "automatic"; workspaceId?: string; name?: string; via?: string }` (M0-S3-T02)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The records of skills exist. An approval belongs to one project, and an assessment to one content revision.

**Steps**
1. In `skills.ts`, export for each kind of `Gives` a schema with `z.strictObject` and the kind, and the types. The name of a kind is its constant without `Kind`. `revision` is always the content revision.
2. The keys are `[name]`, `[address]`, `[revision]`, `[projectId, revision]`, `[workspaceId, name]` and `[revision]`, in the sequence of the kinds in `Gives`.
3. A skill decision refers to the project and a given skill to the workspace. The other kinds have no references.
4. Add the six kinds to `ALL_RECORD_KINDS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: the records of skills keep their contents` | `src/controller/data-model/skill-records.test.ts` | One record of each of the six kinds with all optional fields set. After a new open each equals its input. |
| `DAT-16: an approval belongs to one project` | same | After a decision with `approved: true` for the project A and the revision `r1`, `get(skillDecisionKind, ["B", "r1"])` gives `found: false` for the project B. |
| `DAT-16: an assessment belongs to one content revision` | same | After an assessment of `r1`, `get(assessmentKind, ["r2"])` gives `found: false`. |

**Acceptance**

```sh
bun test src/controller/data-model/skill-records.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No record of a decision or an assessment has the name of a skill as its key.
- [ ] `ALL_RECORD_KINDS` has the six kinds.

### M0-S3-T07c Define the records of texts, schedules and confirmations

- Size: medium
- Depends on: M0-S3-T07b
- Implements: DAT-9
- Read: docs/specs/interfaces/data-model.md section 4 "Controller records" table 6
- Files: create `src/shared/records/texts.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/data-model/text-records.test.ts`
- Gives:
  - `TemplateRecord` in `src/shared/records/texts.ts`: `type TemplateRecord = { id: string; name: string; projects: string[] | "all"; text: string }`
  - `templateKind` in `src/shared/records/texts.ts`: `const templateKind: RecordKind<TemplateRecord>`
  - `SavedCommandRecord` in `src/shared/records/texts.ts`: `type SavedCommandRecord = { id: string; name: string; projects: string[] | "all"; text: string; atStart: boolean }`
  - `savedCommandKind` in `src/shared/records/texts.ts`: `const savedCommandKind: RecordKind<SavedCommandRecord>`
  - `ScheduleRecord` in `src/shared/records/texts.ts`: `type ScheduleRecord = { id: string; projectId: string; cron?: string; at?: number; action: string; text: string; workspaceId?: string; on: boolean; offCause?: string }`
  - `scheduleKind` in `src/shared/records/texts.ts`: `const scheduleKind: RecordKind<ScheduleRecord>`
  - `ScheduleRunRecord` in `src/shared/records/texts.ts`: `type ScheduleRunRecord = { projectId: string; scheduleId: string; at: number; result: string; cause?: string; missed: number }`
  - `scheduleRunKind` in `src/shared/records/texts.ts`: `const scheduleRunKind: RecordKind<ScheduleRunRecord>`
  - `settingKind` in `src/shared/records/texts.ts`: `const settingKind: RecordKind<{ name: string; value: unknown }>`
  - `ConfirmationRequestRecord` in `src/shared/records/texts.ts`: `type ConfirmationRequestRecord = { id: string; method: string; parameters: unknown; effect: string; endsAt: number; decision?: "approved" | "refused"; by?: RecordActor; reason?: string }`
  - `confirmationRequestKind` in `src/shared/records/texts.ts`: `const confirmationRequestKind: RecordKind<ConfirmationRequestRecord>`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `defineKind` in `src/shared/records/record-kind.ts`: `defineKind<T>(definition: { name: string; schema: z.ZodType<T>; key: (value: T) => readonly string[]; refs?: (value: T) => readonly RecordKey[] }): RecordKind<T>` (M0-S2-T01)
  - `ShortId` in `src/shared/records/identifiers.ts`: `const ShortId: z.ZodType<string> // 10 of 0-9a-f; the same form of constant: HostId (or "local"), DiscoveryId, LongId, OperationId` (M0-S3-T01)
  - `Timestamp` in `src/shared/records/common.ts`: `const Timestamp: z.ZodType<number> // milliseconds since 1970, an integer of 0 or more` (M0-S3-T02)
  - `RecordActor` in `src/shared/records/common.ts`: `const RecordActor: z.ZodType<RecordActor>; type RecordActor = { kind: "person" | "agent" | "orchestrator" | "automatic"; workspaceId?: string; name?: string; via?: string }` (M0-S3-T02)
  - `OPERATION` in `src/shared/records/operation.ts`: `const OPERATION: RecordKind<StoredOperation>` (M0-S2-T11)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The records of table 6 exist, and the list of all kinds is complete.

**Steps**
1. In `texts.ts`, export for each kind of `Gives` a schema with `z.strictObject` and the kind, and the types. The name of a kind is its constant without `Kind`.
2. The keys are `[id]` for a template, a saved command and a confirmation request, `[projectId, id]` for a schedule, `[projectId, scheduleId, at]` for a schedule run and `[name]` for a setting.
3. A schedule refers to the project, and a schedule run to the schedule. `workspaceId` of a schedule is not a reference. The other kinds have no references.
4. A schedule has exactly one of `cron` and `at`. Add this rule to the schema with the message `a schedule has a cron expression or one time`.
5. Names are texts with at least one character: TPL-1, TPL-2 and PRJ-31 narrow them later.
6. Add the six kinds to `ALL_RECORD_KINDS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-9: the records of table 6 keep their contents` | `src/controller/data-model/text-records.test.ts` | One record of each of the six kinds with all optional fields set, and a schedule for each of `cron` and `at`. After a new open each equals its input. |
| `DAT-9: the list has a kind for each record of tables 2 to 6` | same | The names of `ALL_RECORD_KINDS` equal a list of 53 names in the test: 6 of table 2, 12 of table 3, 16 of table 4, 12 of table 5 and 7 of table 6 (with `operation`), each one time. |
| `DAT-9: a schedule with two times is refused` | same | A schedule with `cron` and `at` gives `failure` with `invalid`, and one without the two also. |

**Acceptance**

```sh
bun test src/controller/data-model/text-records.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ALL_RECORD_KINDS` is the only list of all kinds.
- [ ] Each schema of `src/shared/records/` is `z.strictObject`.

### M0-S3-T08 Keep revisions, sources and last values

- Size: medium
- Depends on: M0-S3-T05b, M0-S3-T06c, M0-S3-T07c
- Implements: DAT-14, DAT-15, DAT-18, DAT-32, DAT-33
- Read: docs/specs/interfaces/data-model.md section 4 "Values that the controller can read again" with table 7
- Files: create `src/shared/observed.ts`; create `src/shared/observed.test.ts`; change `src/shared/records/common.ts`; change `src/shared/records/messages.ts`; change `src/shared/records/skills.ts`; change `src/controller/data-model/message-records.test.ts`; change `src/controller/data-model/skill-records.test.ts`; create `src/controller/data-model/revisions.test.ts`
- Gives:
  - `SourcedText` in `src/shared/records/common.ts`: `const SourcedText: z.ZodType<SourcedText>; type SourcedText = { text: string; source: OutsideSource }`
  - `AgentMessageRecord` in `src/shared/records/messages.ts`: `type AgentMessageRecord = { receiverId: string; id: string; text: SourcedText; source: RecordActor; at: number; group?: string }`
  - `QuestionRecord` in `src/shared/records/messages.ts`: `type QuestionRecord = { senderId: string; id: string; text: SourcedText; receiverId: string; at: number; answer?: string; delivered: boolean }`
  - `ReportRecord` in `src/shared/records/messages.ts`: `type ReportRecord = { senderId: string; number: number; text: SourcedText; receiverId: string; at: number; received: boolean }`
  - `LibrarySkillRecord` in `src/shared/records/skills.ts`: `type LibrarySkillRecord = { name: string; description: SourcedText; source: string; revision: string; projects: string[] | "all"; files: SkillFile[] }`
  - `Observed` in `src/shared/observed.ts`: `type Observed<T> = { readonly known: true; readonly value: T; readonly readAt: number } | { readonly known: false; readonly last?: { readonly value: T; readonly readAt: number }; readonly cause: string }`
  - `NOT_READ` in `src/shared/observed.ts`: `const NOT_READ: Observed<never>`
  - `observe` in `src/shared/observed.ts`: `observe<T>(previous: Observed<T>, outcome: Outcome<T>, clock: Clock): Observed<T>`
- Uses:
  - `RecordActor` in `src/shared/records/common.ts`: `const RecordActor: z.ZodType<RecordActor>; type RecordActor = { kind: "person" | "agent" | "orchestrator" | "automatic"; workspaceId?: string; name?: string; via?: string }` (M0-S3-T02)
  - `reportKind` in `src/shared/records/messages.ts`: `const reportKind: RecordKind<ReportRecord>` (M0-S3-T06b)
  - `reviewNoteKind` in `src/shared/records/kept.ts`: `const reviewNoteKind: RecordKind<ReviewNoteRecord>` (M0-S3-T06c)
  - `librarySkillKind` in `src/shared/records/skills.ts`: `const librarySkillKind: RecordKind<LibrarySkillRecord>` (M0-S3-T07b)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `Committed` in `src/controller/store/store.ts`: `type Committed = { revision: number; changes: readonly { kind: string; parts: readonly string[]; revision: number; deleted: boolean }[] }` (M0-S2-T03)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)

**Goal.** Text from outside keeps its source, each change has a revision, and a read value has its time and can be not known.

**Steps**
1. In `common.ts`, export the schema and the type `SourcedText`. `source` has the five values of `OutsideSource`.
2. Use `SourcedText` for `text` of an agent message, a question and a report. Add `description: SourcedText` to the library skill. Change the test records of the two test files of `Files` to the new form.
3. In `observed.ts`, export `Observed` and `NOT_READ` with the cause `not read since the start of the controller` and no `last`. The values of table 7 are not records: code keeps them in memory as `Observed<T>` and starts with `NOT_READ`.
4. Export `observe`. A `success` gives a known value with `readAt: clock.now()`. A `failure` gives `known: false` with the message as the cause, an `unknown` with the text of `CAUSE_TEXT` as the cause. The two keep the last known value and its time in `last`.
5. The revision of a record is the one that the store gives in `Committed.changes`. Add no second counter to a record.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-14: a text from outside is stored with its source` | `src/controller/data-model/revisions.test.ts` | A report with `{ text: "$(touch /tmp/x)", source: "agent" }` and a library skill with a description of the source `skill` have the same text and source after a new open. |
| `DAT-15: each change and deletion gives a new revision to that record only` | same | Put two review notes. Change the first and then delete it with `transact`: the two values `changes[0].revision` rise, and `deleted` is `true` in the second. The revision of the other note in `list` is the same as before. |
| `DAT-18: a failed read keeps the earlier value with its time and a mark` | `src/shared/observed.test.ts` | `observe` of `success(5)` at 1000, then of `unknown("timeout", "m")` at 2000: `known` is `false`, `last` is `{ value: 5, readAt: 1000 }` and `cause` is `Time limit`. |
| `DAT-32: a read value has the time of its read` | same | With a `TestClock` at 1000, `observe(NOT_READ, success(5), clock)` is `{ known: true, value: 5, readAt: 1000 }`. |
| `DAT-33: a value that was not read is not known` | same | `NOT_READ.known` is `false`, and `"last" in NOT_READ` is `false`. |

**Acceptance**

```sh
bun test src/controller/data-model/revisions.test.ts src/shared/observed.test.ts
bun test src/controller/data-model/message-records.test.ts src/controller/data-model/skill-records.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No function makes `0`, `""` or `[]` from a value that is not known.
- [ ] No schema of a record has a field for its own revision number.

### M0-S3-T09 Remove the records of a removed object

- Size: medium
- Depends on: M0-S3-T05b, M0-S3-T08
- Implements: DAT-19, DAT-37
- Secondary: DAT-30
- Read: docs/specs/interfaces/data-model.md section 4 "The end of a record" with table 8, the row "Workspace"
- Files: create `src/controller/data-model/remove.ts`; create `src/controller/data-model/remove.test.ts`
- Gives:
  - `workspaceRecordKeys` in `src/controller/data-model/remove.ts`: `workspaceRecordKeys(store: Pick<Store, "list">, workspaceId: string): RecordKey[]`
  - `removeWorkspaceRecords` in `src/controller/data-model/remove.ts`: `removeWorkspaceRecords(store: Store, removal: RemovalRecord): Promise<Outcome<Committed, StoreRefusal | "absent">>`
- Uses:
  - `RecordKey` in `src/shared/records/record-kind.ts`: `type RecordKey = { readonly kind: string; readonly parts: readonly string[] }` (M0-S2-T01)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `StoreRefusal` in `src/controller/store/store.ts`: `type StoreRefusal = "invalid" | "not_writable" | "write_timeout" | "bad_record"` (M0-S2-T01b)
  - `Committed` in `src/controller/store/store.ts`: `type Committed = { revision: number; changes: readonly { kind: string; parts: readonly string[]; revision: number; deleted: boolean }[] }` (M0-S2-T03)
  - `removeWithRecord` in `src/controller/store/changes.ts`: `removeWithRecord<R>(store: Store, keys: readonly RecordKey[], removalKind: RecordKind<R>, removal: R): Promise<Outcome<Committed, StoreRefusal>>` (M0-S2-T07)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `RemovalRecord` in `src/shared/records/runs.ts`: `type RemovalRecord = { id: string; name: string; projectId: string; hostId: string; state: string; by: RecordActor; why?: string; at: number; taskId?: string; saved?: string; omitted: string[]; lossConfirmed: boolean; hostLost: boolean }` (M0-S3-T05)
  - `removalKind` in `src/shared/records/runs.ts`: `const removalKind: RecordKind<RemovalRecord>` (M0-S3-T05)
  - `attemptKind` in `src/shared/records/tasks.ts`: `const attemptKind: RecordKind<AttemptRecord>` (M0-S3-T06)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The removal of a workspace deletes and keeps the records of table 8 in one transaction.

**Steps**
1. Export `workspaceRecordKeys`. It gives the key of the workspace and the keys of its records that table 8 deletes: `queueEntry`, `agentMessage` (receiver), `question` (sender) without an answer, `publicationRequest` without a decision, `reviewNote`, `testRun`, `forward`, `preview`, `givenSkill` and `devicePermission` with the scope `workspace`.
2. It also gives the keys of the kinds `queueStatus`, `seenMark` and `credentialCopy`. They tell nothing after the removal. This is an addition to the specification: say so in a comment.
3. All other records that name the workspace stay, for example agent runs, reports, task events and kept texts. Their reference leads to the removal record.
4. Export `removeWorkspaceRecords`. If there is no workspace with `removal.id`, return `failure("absent", "there is no workspace <id>")`. Else call `removeWithRecord` with the keys, `removalKind` and `removal`.
5. No function of the file deletes a removal record because of its age.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-30: the removal of a workspace deletes and keeps its records` | `src/controller/data-model/remove.test.ts` | Make for the workspace A one record of each kind of the steps 1 and 2 and one of `attempt`, `taskEvent`, `failedStart`, `keptText`, `ownWords`, `agentRun` and `report`, and one review note for B. After the removal, A has no record of the first group, the seven others and the note of B are there. |
| `DAT-30: a refused write removes nothing` | same | With `faults.failAtWrite = 2`, the result is `failure` with `not_writable`, and all records of A are there. |
| `DAT-19: the history of a task leads to the removal record` | same | After the removal, `get(removalKind, [attempt.workspaceId])` for the attempt of the task gives the removal with `saved: "refs/mindhead/<id>/"`. |
| `DAT-37: a removal record stays for two years` | same | `advance(2 * 365 * 86400000)`, close and a new open with the same clock: `list(removalKind)` has the record. |

**Acceptance**

```sh
bun test src/controller/data-model/remove.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The kinds that a removal deletes are in one constant list.
- [ ] `removeWorkspaceRecords` writes in one `transact`.

**Out of scope.** The deletion of the objects on the host and of the saved work (M3-S11, M3-S12).

### M0-S3-T09b Remove the records of projects, hosts, logins and schedules

- Size: medium
- Depends on: M0-S3-T09
- Implements: DAT-30, DAT-38
- Secondary: DAT-37
- Read: docs/specs/interfaces/data-model.md section 4 "The end of a record" with table 8
- Files: create `src/controller/data-model/remove-others.ts`; create `src/controller/data-model/remove-others.test.ts`
- Gives:
  - `removeProjectRecords` in `src/controller/data-model/remove-others.ts`: `removeProjectRecords(store: Store, projectId: string): Promise<Outcome<Committed, StoreRefusal | "absent" | "in_use">>`
  - `removeHostRecords` in `src/controller/data-model/remove-others.ts`: `removeHostRecords(store: Store, hostId: string): Promise<Outcome<Committed, StoreRefusal | "absent" | "in_use">>`
  - `removeLostHostRecords` in `src/controller/data-model/remove-others.ts`: `removeLostHostRecords(store: Store, hostId: string, removalFor: (workspace: WorkspaceRecord) => RemovalRecord): Promise<Outcome<Committed, StoreRefusal | "absent">>`
  - `removeOneRecord` in `src/controller/data-model/remove-others.ts`: `removeOneRecord(store: Store, key: RecordKey): Promise<Outcome<Committed, StoreRefusal | "absent">>`
  - `deleteRemovalRecord` in `src/controller/data-model/remove-others.ts`: `deleteRemovalRecord(store: Store, id: string, options: { work: boolean; lossConfirmed: boolean }, deleteSavedWork: (saved: string) => Promise<Outcome<true>>): Promise<Outcome<Committed>>`
- Uses:
  - `RecordKey` in `src/shared/records/record-kind.ts`: `type RecordKey = { readonly kind: string; readonly parts: readonly string[] }` (M0-S2-T01)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `StoreRefusal` in `src/controller/store/store.ts`: `type StoreRefusal = "invalid" | "not_writable" | "write_timeout" | "bad_record"` (M0-S2-T01b)
  - `Committed` in `src/controller/store/store.ts`: `type Committed = { revision: number; changes: readonly { kind: string; parts: readonly string[]; revision: number; deleted: boolean }[] }` (M0-S2-T03)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId` (M0-S3-T02b)
  - `RemovalRecord` in `src/shared/records/runs.ts`: `type RemovalRecord = { id: string; name: string; projectId: string; hostId: string; state: string; by: RecordActor; why?: string; at: number; taskId?: string; saved?: string; omitted: string[]; lossConfirmed: boolean; hostLost: boolean }` (M0-S3-T05)
  - `removalKind` in `src/shared/records/runs.ts`: `const removalKind: RecordKind<RemovalRecord>` (M0-S3-T05)
  - `workspaceRecordKeys` in `src/controller/data-model/remove.ts`: `workspaceRecordKeys(store: Pick<Store, "list">, workspaceId: string): RecordKey[]` (M0-S3-T09)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** Each other row of table 8 is one function with one transaction, and saved work goes only after a loss confirmation.

**Steps**
1. Export `removeProjectRecords`. With a workspace of the project, return `failure("in_use", "the project has <n> workspaces")`. Else delete the project, its goals, tasks, attempts, task events, schedules, schedule runs, secrets, skill decisions and device permissions with the scope `project`. Keep removal records.
2. Export `removeHostRecords`. With a workspace on the host, return `failure("in_use", "the host has <n> workspaces")`. Else delete the host and its records of the kinds `harnessOnHost` and `hostCleanup`.
3. Export `removeLostHostRecords`. In one `transact`, for each workspace of the host, delete the keys of `workspaceRecordKeys` and put `removalFor(workspace)`, then delete the records of step 2.
4. Export `removeOneRecord` for the key of a login, a provider definition, a template, a saved command or a schedule. For a schedule it deletes its schedule runs too. The private value of a login is in a file: the caller deletes it.
5. Export `deleteRemovalRecord`. With `work: true` and `lossConfirmed: false`, return `failure("loss_not_confirmed", "the deletion of saved work needs a loss confirmation")`.
6. With the two at `true` and a value `saved`, call `deleteSavedWork(saved)` first. If its result is not `success`, return it and keep the record. Then, or with `work: false`, delete the record and, as an addition to the specification, each record whose `refs` has the key of this workspace, in one `transact`.
7. Each function returns `failure("absent", "there is no <kind> <id>")` for a key without a record.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-30: a project removal deletes and keeps its records` | `src/controller/data-model/remove-others.test.ts` | With one record of each kind of step 1 and one removal record of the project, only the removal record stays. With a workspace of the project, the result is `failure` with `in_use` and no record is deleted. |
| `DAT-30: a host removal deletes its records` | same | The host, a `harnessOnHost` and a `hostCleanup` record are absent, and a removal record with the `hostId` of the host stays. |
| `DAT-30: a lost host leaves a removal record for each workspace` | same | Two workspaces on the host: the store has two removal records with `hostLost: true`, no workspace and no host. |
| `DAT-30: a schedule goes with its runs, and a login alone` | same | `removeOneRecord` of the schedule deletes it and its two runs. The one of the login deletes it, and an agent run stays. |
| `DAT-38 DAT-37: saved work goes only after a loss confirmation` | same | With `work: false`, `deleteSavedWork` is called 0 times and the record is absent. With `work: true` and no confirmation, the result is `failure` with `loss_not_confirmed` and the record is there. With a confirmation, the function is called 1 time with the value `saved`, and the record is absent. |
| `DAT-38: a failed deletion of the work keeps the record` | same | `deleteSavedWork` gives `unknown("timeout", "m")`: the result is this outcome, and the record is there. |

**Acceptance**

```sh
bun test src/controller/data-model/remove-others.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each function that deletes records calls `transact` one time.
- [ ] No function asks a person: the caller gives `lossConfirmed`.

**Out of scope.** The git reference of the saved work in the mirror (M3-S16).

### M0-S3-T10 Cut a task history at its limit

- Size: medium
- Depends on: M0-S3-T06c
- Implements: DAT-42, DAT-43
- Read: docs/specs/interfaces/data-model.md section 5 "Relations and authority"
- Files: create `src/controller/data-model/task-history.ts`; create `src/controller/data-model/task-history.test.ts`; change `src/shared/records/tasks.ts`; change `src/controller/data-model/task-records.test.ts`
- Gives:
  - `TaskRecord` in `src/shared/records/tasks.ts`: `type TaskRecord = { projectId: string; id: string; name: string; prompt: string; status: string; position: number; dependencies: string[]; reasons: string[]; currentAttempt?: number; historyCut?: boolean }`
  - `TaskEventRecord` in `src/shared/records/tasks.ts`: `type TaskEventRecord = { projectId: string; taskId: string; number: number; at: number; by: RecordActor; type: string; evidence?: string; testException: boolean }`
  - `appendTaskEvent` in `src/controller/data-model/task-history.ts`: `appendTaskEvent(store: Store, event: Omit<TaskEventRecord, "number">): Promise<Outcome<number, StoreRefusal | "absent">>`
- Uses:
  - `RecordActor` in `src/shared/records/common.ts`: `const RecordActor: z.ZodType<RecordActor>; type RecordActor = { kind: "person" | "agent" | "orchestrator" | "automatic"; workspaceId?: string; name?: string; via?: string }` (M0-S3-T02)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `taskEventKind` in `src/shared/records/tasks.ts`: `const taskEventKind: RecordKind<TaskEventRecord>` (M0-S3-T06)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `StoreRefusal` in `src/controller/store/store.ts`: `type StoreRefusal = "invalid" | "not_writable" | "write_timeout" | "bad_record"` (M0-S2-T01b)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A task keeps at most 10000 events and marks a cut history.

**Steps**
1. In `tasks.ts`, add `historyCut?: boolean` to the task and `testException: boolean` to the task event. Add the two fields to the test records of `task-records.test.ts`.
2. In `task-history.ts`, export `TASK_HISTORY_MAXIMUM = 10000 // DAT-42`.
3. Export `appendTaskEvent`. In one `transact`, give the event the number after the highest number of the task (1 for the first event) and put it. The result is the number. Without the task, return `failure("absent", "there is no task <id>")`.
4. If the task then has more than the maximum, delete the event with the lowest number whose `testException` is `false`, and set `historyCut: true` on the task, in the same `transact`.
5. A number of a deleted event is not used again, because the number comes from the highest one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-42: 10000 events are all there` | `src/controller/data-model/task-history.test.ts` | Put 9999 events with one `transact`, the second with `testException: true`, then one with `appendTaskEvent`. The result is 10000, the store has 10000 events of the task, and `historyCut` is absent. |
| `DAT-43: one more deletes the oldest but not a test exception` | same | After `appendTaskEvent` number 10001, event 1 is absent, event 2 is there and `historyCut` is `true`. After number 10002, event 3 is absent and event 2 is there. |

**Acceptance**

```sh
bun test src/controller/data-model/task-history.test.ts src/controller/data-model/task-records.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number 10000 is written in one place.
- [ ] The list of the events is read one time in each call.

### M0-S3-T11 Report references to absent records

- Size: small
- Depends on: M0-S3-T05b, M0-S3-T06c, M0-S3-T07c
- Implements: DAT-31
- Read: docs/specs/interfaces/data-model.md section 4 "The end of a record"
- Files: create `src/controller/data-model/missing-references.ts`; create `src/controller/data-model/missing-references.test.ts`
- Gives:
  - `findMissingReferences` in `src/controller/data-model/missing-references.ts`: `findMissingReferences(store: Store, kinds: readonly RecordKind<unknown>[]): readonly BadRecord[]`
- Uses:
  - `RecordKind` in `src/shared/records/record-kind.ts`: `interface RecordKind<T> { readonly name: string; readonly schema: z.ZodType<T>; key(value: T): readonly string[]; refs(value: T): readonly RecordKey[] }` (M0-S2-T01)
  - `RecordKey` in `src/shared/records/record-kind.ts`: `type RecordKey = { readonly kind: string; readonly parts: readonly string[] }` (M0-S2-T01)
  - `BadRecord` in `src/controller/store/load-records.ts`: `type BadRecord = { kind: string; parts: readonly string[] | null; key: string; cause: string }` (M0-S2-T10)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Store.badRecords` in `src/controller/store/store.ts`: `badRecords(): readonly BadRecord[]` (M0-S2-T10)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `agentRunKind` in `src/shared/records/runs.ts`: `const agentRunKind: RecordKind<AgentRunRecord>` (M0-S3-T05)
  - `removalKind` in `src/shared/records/runs.ts`: `const removalKind: RecordKind<RemovalRecord>` (M0-S3-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** After each start the controller can list each record that refers to an absent record.

**Steps**
1. Export `findMissingReferences`. For each good record of `kinds`, call `refs`. For each key without a record, give one `BadRecord` with the kind, the parts and the key text of the record that refers.
2. The cause is `refers to absent <kind> <parts with a space between them>`, for example `refers to absent project aaaaaaaaaa`.
3. If the key belongs to an entry of `store.badRecords()`, the cause is `refers to bad <kind> <parts>`.
4. A key of the kind `workspace` with a record `removal` of the same identifier is not absent: a reference to a removal record is correct.
5. The records stay in `list`. The function writes nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-31: a workspace of a deleted project is a problem and stays` | `src/controller/data-model/missing-references.test.ts` | Two projects with one workspace each. After the close, delete the row of the project `aaaaaaaaaa` with `bun:sqlite` and open: the result has one entry with the kind `workspace` and the cause `refers to absent project aaaaaaaaaa`. `list(workspaceKind)` has two entries. |
| `DAT-31: a reference to a bad record has its own cause` | same | The value of the project row is replaced by `{`: the cause is `refers to bad project aaaaaaaaaa`. |
| `DAT-31: a reference to a removal record is not a fault` | same | An agent run whose `workspaceId` has only a removal record gives no entry. After the deletion of the removal record it gives one with the cause `refers to absent workspace <id>`. |

**Acceptance**

```sh
bun test src/controller/data-model/missing-references.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The tests use `ALL_RECORD_KINDS`.
- [ ] The function has no list of kinds of its own.

### M0-S3-T12 Give each controller file its path and mode

- Size: medium
- Depends on: M0-S3-T01
- Implements: DAT-34, DAT-35
- Read: docs/specs/interfaces/data-model.md section 4 "Files on the machine of the person" with table 9
- Files: create `src/controller/data-model/controller-files.ts`; create `src/controller/data-model/private-file.ts`; create `src/controller/data-model/controller-files.test.ts`; change `src/controller/store/store.ts`; change `src/controller/store/writer-worker.ts`
- Gives:
  - `ControllerFiles` in `src/controller/data-model/controller-files.ts`: `type ControllerFiles // store, controllerIdentity, serverContact, modelCatalogCopy, globalSettings, harnessDefinitions, loginFile, keyFile, controlSockets: string; logFile(name: string), mirror(projectId: string), gitExtras(projectId: string), skillRepository(id: string): string`
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles`
  - `writePrivateFile` in `src/controller/data-model/private-file.ts`: `writePrivateFile(path: string, data: string | Uint8Array): Promise<Outcome<true, "not_writable">>`
  - `readPrivateFile` in `src/controller/data-model/private-file.ts`: `readPrivateFile(path: string): Promise<Outcome<Found<string>, "not_readable">>`
  - `makePrivateDirectory` in `src/controller/data-model/private-file.ts`: `makePrivateDirectory(path: string): Promise<Outcome<true, "not_writable">>`
- Uses:
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `TEST_KIND` in `src/testing/test-kind.ts`: `const TEST_KIND: RecordKind<{ id: string; text: string; count: number }>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** One module gives the path of each file of table 9, and one function writes a private file.

**Steps**
1. Export `controllerFiles`. In the state directory: `store.db`, `controller-identity.json`, `server.json` (server contact file), `model-catalog.json`, and `logFile(name)` is `<state>/<name>`. In the configuration directory: `config.json`, `harnesses.json`, `logins.json`, `keys.json`.
2. In the data directory: `mirror(projectId)` is `mirrors/<projectId>.git`. Add to the type and the object two more functions: `gitExtras(projectId)` is `mirrors/<projectId>.extras`, and `skillRepository(id)` is `skills/<id>.git`. `controlSockets` is the directory of that name.
3. The backup file and the fault report have the path that a person gives: they are not in the type. The names of files that table 9 does not give are an addition to the specification: say so in a comment.
4. In `private-file.ts`, export `writePrivateFile`. It makes `<path>.<random>.tmp` with the mode `0600` in the same directory, sets the mode with `chmod`, writes, syncs, and renames it to `path`. An error deletes the temporary file and gives `failure("not_writable", <text>)`.
5. Export `readPrivateFile`: `success(ABSENT)` for `ENOENT`, the text for a readable file, `failure("not_readable", <text>)` for each other error. Export `makePrivateDirectory` with the mode `0700`, also for absent parents.
6. In `writer-worker.ts` and `store.ts`, set the mode `0600` with `chmod` on `store.db`, `store.db-wal` and `store.owner` after the open. The store copies have it from M0-S2-T08.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-34: each file of table 9 is in the directory of its row` | `src/controller/data-model/controller-files.test.ts` | With `MINDHEAD_HOME=/x`: `store` is `/x/state/store.db`, `keyFile` is `/x/config/keys.json`, `mirror("aaaaaaaaaa")` is `/x/data/mirrors/aaaaaaaaaa.git`. Each other path starts with the directory of its row. |
| `DAT-35: no other account can read a file with the file mask 000` | same | With `process.umask(0)`: a file of `writePrivateFile`, and `store.db`, `store.db-wal` and `store.owner` of an open store have the mode `0600`. |
| `DAT-35: a second write keeps the mode and replaces the contents` | same | After a second `writePrivateFile`, the file has the new contents and the mode `0600`, and the directory has no other file. |
| `DAT-34: an absent file and an unreadable one are different` | same | `readPrivateFile` of an absent path gives `success` with `found: false`, and of a directory `failure` with `not_readable`. |

**Acceptance**

```sh
bun test src/controller/data-model/controller-files.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test sets the file mask back in a `finally` block.
- [ ] No other file of `src/` writes `logins.json`, `keys.json` or `harnesses.json`.

**Out of scope.** The contents of the files: the login file (M3-S7), the settings file (M1-S5), the controller identity file (M2-S9) and the server contact file (M3-S1).

### M0-S3-T13 Read the harness definitions file

- Size: medium
- Depends on: M0-S3-T12
- Implements: DAT-36
- Read: docs/specs/interfaces/data-model.md section 4 "Files on the machine of the person" table 10
- Files: create `src/shared/harness-definition.ts`; create `src/controller/data-model/harness-file.ts`; create `src/controller/data-model/harness-file.test.ts`
- Gives:
  - `harnessDefinitionSchema` in `src/shared/harness-definition.ts`: `const harnessDefinitionSchema: z.ZodType<HarnessDefinition>`
  - `HarnessDefinition` in `src/shared/harness-definition.ts`: `type HarnessDefinition // z.infer of harnessDefinitionSchema: the names and types of table 10 of docs/specs/interfaces/data-model.md; only id is not optional`
  - `HarnessFile` in `src/controller/data-model/harness-file.ts`: `type HarnessFile = { definitions: HarnessDefinition[]; refused: { item: string; element: string; cause: string }[] }`
  - `readHarnessFile` in `src/controller/data-model/harness-file.ts`: `readHarnessFile(path: string): Promise<Outcome<HarnessFile, "not_readable" | "not_a_list">>`
- Uses:
  - `WorkspaceName` in `src/shared/records/identifiers.ts`: `const WorkspaceName: z.ZodType<string> // the same form of constant: TaskName, ProjectName, HostName, LibrarySkillName, PublicSkillName, HarnessId, ProviderId, BranchName` (M0-S3-T01)
  - `readPrivateFile` in `src/controller/data-model/private-file.ts`: `readPrivateFile(path: string): Promise<Outcome<Found<string>, "not_readable">>` (M0-S3-T12)
  - `writePrivateFile` in `src/controller/data-model/private-file.ts`: `writePrivateFile(path: string, data: string | Uint8Array): Promise<Outcome<true, "not_writable">>` (M0-S3-T12)

**Goal.** Each name of table 10 is read with its type, and one bad definition does not affect the others.

**Steps**
1. In `harness-definition.ts`, export `harnessDefinitionSchema` with `z.strictObject` and exactly the names of table 10. `id` uses `HarnessId`. All other names are optional.
2. The types that the table gives in words are these. `prompt` is `{ via: "arg" | "flag" | "type"; flag?: string }`, and `flag` is there only for `via: "flag"`; the objects "accounts", "login", "signIn" and "skillRefresh" are `z.record(z.string(), z.unknown())` (M3-S3, M3-S7 and M5-S8 narrow them). `env` and `seed` are records of texts.
3. `answer` is `{ args: string[]; hosts?: string[]; env?: Record<string, string> }`.
4. Export `readHarnessFile` with `readPrivateFile`. An absent file is `success` with two empty lists. An unreadable file is `failure("not_readable", <text>)`. A text that is not JSON or not a list is `failure("not_a_list", "harnesses.json does not contain a JSON list")`.
5. Check each item alone. A refused item has its `id` as `item`, or `item <position from 1>` if the `id` is not a text. `element` is the first name in the path of the fault, or the name that is not known. `cause` is the message of `zod`.
6. A second item with an `id` that an earlier item has is refused with the element `id` and the cause `a different definition has this identifier`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-36: a definition with each name of table 10 is accepted` | `src/controller/data-model/harness-file.test.ts` | An item with all 24 names comes back equal, and `refused` is empty. |
| `DAT-36: a value of a wrong type refuses only that definition` | same | Of two items, the second (`id: "b"`) has `args: "x"`. `definitions` has one entry, and `refused` has one with the item `b` and the element `args`. |
| `DAT-36: a name that table 10 does not have is refused` | same | An item with `binary: "x"` is refused with the element `binary`. |
| `DAT-36: an absent file is empty and an unreadable one is a failure` | same | An absent path gives two empty lists. A directory at the path gives `failure` with `not_readable`. The text `{}` gives `not_a_list`. |

**Acceptance**

```sh
bun test src/controller/data-model/harness-file.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The names of table 10 are in `harness-definition.ts` only.
- [ ] The function starts no program that the file names.

**Out of scope.** The built-in definitions, the merge and the effects (M3-S3, M3-S6, M5-S7).

### M0-S3-T14 Guard the writers and add the demonstration

- Size: medium
- Depends on: M0-S3-T12
- Implements: DAT-8, DAT-41
- Read: docs/specs/interfaces/data-model.md section 5 "Relations and authority" and "Lifetime and form"
- Files: create `src/controller/data-model/one-writer.test.ts`; create `src/shared/client-storage.ts`; create `src/shared/client-storage.test.ts`
- Gives:
  - `StorageBackend` in `src/shared/client-storage.ts`: `type StorageBackend = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void; key(index: number): string | null; readonly length: number }`
  - `ClientStorage` in `src/shared/client-storage.ts`: `interface ClientStorage { viewPreference(name: string): Found<string>; setViewPreference(name: string, value: string): void; unsentText(field: string): Found<string>; setUnsentText(field: string, text: string): void; clear(): void }`
  - `createClientStorage` in `src/shared/client-storage.ts`: `createClientStorage(backend: StorageBackend): ClientStorage`
- Uses: none

**Goal.** Only the controller can write records, and a client has one guarded way to the local storage of the browser.

**Steps**
1. In `client-storage.ts`, export `StorageBackend`. The `localStorage` of a browser has this form.
2. Export `createClientStorage`. A view preference has the key `view.<name>`, and a text that is not sent has the key `draft.<field>`. An empty text of `setUnsentText` removes the key.
3. `clear` removes each key that starts with `view.` or `draft.`, and no other key. The object has no function that writes a different key.
4. In `one-writer.test.ts`, read each `.ts` and `.tsx` file below `src/`, without test files and without `src/testing/`, and find the texts after `from "` and `import("`.
5. The test refuses `bun:sqlite` outside `src/controller/store/`, and a path with `controller/store` or `controller/data-model` in a file of `src/supervisor/`, `src/window/`, `src/agentcmd/` or `src/container/`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-8: only the controller store opens the database` | `src/controller/data-model/one-writer.test.ts` | The list of refused imports of the tree is `[]`. The same function on the text `import { Database } from "bun:sqlite"` for the path `src/server/a.ts` gives one entry. |
| `DAT-41: the client storage writes only preferences and unsent text` | `src/shared/client-storage.test.ts` | With a backend that is a `Map`, `setViewPreference("size", "2")` and `setUnsentText("prompt", "x")` give the keys `view.size` and `draft.prompt` and no other. The two readers give `found: true` with `2` and `x`. |
| `DAT-41: clear removes only the keys of Mindhead` | same | With a third key `other` in the backend, `clear()` leaves only `other`. |

**Acceptance**

```sh
bun test src/controller/data-model/one-writer.test.ts src/shared/client-storage.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `client-storage.ts` does not name `localStorage`: the caller gives the backend.
- [ ] The scan of the test reads the present tree, not a list of files.

### M0-S3-T14b Add the demonstration of the data model

- Size: small
- Depends on: M0-S3-T03, M0-S3-T09b, M0-S3-T11, M0-S3-T13, M0-S3-T14
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m0-s3.ts`
- Gives: none
- Uses:
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `createHostRecord` in `src/controller/data-model/create.ts`: `createHostRecord(store: Store, ids: IdSource, record: Omit<HostRecord, "id">): Promise<Outcome<HostRecord, StoreRefusal | "name_in_use" | "no_free_identifier">>` (M0-S3-T03)
  - `createProjectRecord` in `src/controller/data-model/create.ts`: `createProjectRecord(store: Store, ids: IdSource, record: Omit<ProjectRecord, "id">): Promise<Outcome<ProjectRecord, StoreRefusal | "no_free_identifier">>` (M0-S3-T03)
  - `createWorkspaceRecord` in `src/controller/data-model/create.ts`: `createWorkspaceRecord(store: Store, ids: IdSource, record: unknown): Promise<Outcome<WorkspaceRecord, StoreRefusal | "host_absent" | "project_absent" | "no_free_identifier">>` (M0-S3-T03)
  - `removeWorkspaceRecords` in `src/controller/data-model/remove.ts`: `removeWorkspaceRecords(store: Store, removal: RemovalRecord): Promise<Outcome<Committed, StoreRefusal | "absent">>` (M0-S3-T09)
  - `removalKind` in `src/shared/records/runs.ts`: `const removalKind: RecordKind<RemovalRecord>` (M0-S3-T05)
  - `findMissingReferences` in `src/controller/data-model/missing-references.ts`: `findMissingReferences(store: Store, kinds: readonly RecordKind<unknown>[]): readonly BadRecord[]` (M0-S3-T11)
  - `readHarnessFile` in `src/controller/data-model/harness-file.ts`: `readHarnessFile(path: string): Promise<Outcome<HarnessFile, "not_readable" | "not_a_list">>` (M0-S3-T13)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** One script shows the deliveries of the sprint.

**Steps**
1. Open a store in a temporary directory. Step 1 adds the host `Build`, a project and two workspaces with the create functions, and prints the four identifiers.
2. Step 2 calls `createHostRecord` with the name `build` and prints the message of the `failure`.
3. Step 3 removes the first workspace with `removeWorkspaceRecords` and prints its record of `removalKind` as JSON.
4. Step 4 closes the store, deletes the project row with `bun:sqlite`, opens the store and prints each cause of `findMissingReferences`.
5. Step 5 writes `harnesses.json` with a good item and an item with `args: "x"`, calls `readHarnessFile` and prints the two lists.
6. Print `STEP <n> OK: <text>` after each step and `M0-S3 DEMO PASSED` as the last line. Exit with 1 at the first step whose result is different. Remove the directory in a `finally` block.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m0-s3.ts
bun run check
```

Expected: five lines `STEP <n> OK` and the last line `M0-S3 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script makes no file outside its temporary directory.
- [ ] The script compares each result in code before it prints `OK`.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| DAT-41 | The window uses `createClientStorage` only, and a browser test reads the local storage after each view. | M4-S13 |
| DAT-11 | A retry of a task with a renamed workspace gives two correct attempts. | M5-S2 |
| DAT-16 | A start with a skill in a second project asks for a new approval. | M5-S12 |
| DAT-17 | A login, a key and a secret with known texts are absent from the store and its copies. | M3-S16 |
| DAT-31 | A client shows each missing reference as a problem. | M3-S15 |
| DAT-33 | A client shows load values after a restart as not known. | M3-S15 |
| DAT-34 | Each file, made by its usual operation, is in its directory and there is no other file. | M6-S8b |
| DAT-36 | An agent starts with a custom harness, and the client shows a refused definition. | M5-S7 |
| DAT-38 | The git reference of the saved work is deleted or kept in the mirror. | M3-S16 |
| DAT-43 | `mindhead show --history` tells that older events are absent. | M5-S2 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun test src/controller/data-model src/shared
bun run trace M0-S3
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m0-s3.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 names the first host. Step 4 shows `refers to absent project`. Step 5 shows one refused definition. The last line is `M0-S3 DEMO PASSED`.
