# M2-S9 Ownership and takeover

Milestone: M2 workspace
Sprint: M2-S9
Depends on: M2-S8
Requirements: STO 30-41, 43-54, 56; DAT 24
Specifications: docs/specs/controller/store.md, docs/specs/interfaces/data-model.md
Tasks: 18
New dependencies: none

## Goal

Each workspace has an ownership record on its host, and only the controller that this record names can control the workspace.
A person can do a takeover of one workspace or of all workspaces of an owner, and gets the workspace and project data back from the host.
A controller that lost its store keeps its identifier.

## Prerequisites

M2-S8 adopts a workspace that the host shows.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
bun run trace M2-S8
```

Expected: exit code 0; `true`; `0 requirements without a test`.

## Deliveries

- D1: The ownership record is on the host outside the data of the agent, and the supervisor refuses a command from a controller that is not the owner (STO-30 to STO-36, STO-44 to STO-47, STO-56) (M2-S9-T01, M2-S9-T02, M2-S9-T02b, M2-S9-T02c, M2-S9-T03, M2-S9-T04, M2-S9-T04b, M2-S9-T05, M2-S9-T11)
- D2: A takeover assigns the workspace to a new owner and recovers the workspace and project data (STO-37 to STO-41, STO-43, STO-48 to STO-54) (M2-S9-T06, M2-S9-T07, M2-S9-T08, M2-S9-T08b, M2-S9-T08c, M2-S9-T09, M2-S9-T10, M2-S9-T12)
- D3: A controller without its store keeps its identifier from the controller identity file, and one command does the takeover of all its workspaces (M2-S9-T02, M2-S9-T12, M2-S9-T13)

## Tasks

### M2-S9-T01 Write the ownership record with a workspace

- Size: medium
- Depends on: none
- Implements: STO-31, STO-32
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"; docs/specs/interfaces/data-model.md table 14 row "Ownership record"
- Files: create `src/shared/ownership.ts`; create `src/controller/store/ownership-record.ts`; create `src/controller/store/ownership-record.test.ts`; create `src/testing/owner-directory.ts`; create `tests/e2e/ownership.test.ts`
- Gives:
  - `OWNER_FILE` in `src/shared/ownership.ts`: `const OWNER_FILE = "/mindhead/owner/owner.json"`
  - `OwnershipRecord` in `src/shared/ownership.ts`: `type OwnershipRecord = { version: 1; controllerId: string; controllerName: string; revision: number; changedAt: number }`
  - `OwnerPlace` in `src/controller/store/ownership-record.ts`: `type OwnerPlace = { engine: HostEngine; ids: IdSource; helperImage: string; workspaceId: string; projectId: string }`
  - `readOwnership` in `src/controller/store/ownership-record.ts`: `readOwnership(place: OwnerPlace): Promise<Outcome<Found<OwnershipRecord>>>`
  - `writeOwnership` in `src/controller/store/ownership-record.ts`: `writeOwnership(place: OwnerPlace, owner: { controllerId: string; controllerName: string; changedAt: number }, expected: number | "absent"): Promise<Outcome<{ revision: number }, "changed">>`
  - `makeOwnerDirectory` in `src/testing/owner-directory.ts`: `makeOwnerDirectory(directory?: string): Promise<{ engine: HostEngine; directory: string; lose(when: "before" | "after"): void; remove(): Promise<void> }>`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)
  - `runHelper` in `src/controller/containers/helper-container.ts`: `runHelper(engine: HostEngine, ids: IdSource, job: HelperJob): Promise<Outcome<ProgramResult, CreateReason>>` (M2-S1-T09)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `makeLinkedWorkspace` in `src/testing/linked-workspace.ts`: `makeLinkedWorkspace(target: E2eTarget): Promise<LinkedWorkspace>` (M2-S6-T02)
  - `LinkedWorkspace` in `src/testing/linked-workspace.ts`: `type LinkedWorkspace = { workspaceId: string; main: string; engine: HostEngine; link: WorkspaceLink; exec(argv: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }>; cleanup(): Promise<void> }` (M2-S6-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** A workspace can have a record on its host that names its owner, in a place that its agent can only read.

**Steps**
1. In `src/shared/ownership.ts`, export `OWNER_FILE`, and the type `OwnershipRecord` with a strict `zod` schema `ownershipSchema`. The volume `ownerVolume` and its mount, read-only at `/mindhead/owner`, are there already (M2-S1): make no second one.
2. In `ownership-record.ts`, export `OwnerPlace`, `readOwnership` and `writeOwnership`. Each one calls `runHelper` with the volume `ownerVolume` at `/mindhead/owner`. Its `argv` is `["sh", "-c", <script>]` with a constant script. All values come through `stdin`, one for each line, and never in the text of the script.
3. The read script prints `absent` or the contents of the file. The write script takes `flock` on `/mindhead/owner/lock`, reads the present revision, and ends with the exit code 3 if it is not the expected one. Else it writes a temporary file, syncs it, and renames it. The new revision is the expected one plus 1, or 1 for `absent`.
4. The exit code 3 gives `failure("changed", "The ownership record changed.")`. Contents that do not agree with the schema give `unknown("bad_answer", "ownership record")`, never `found: false`. Each other exit code gives `unknown`.
5. `makeOwnerDirectory` is a stand-in engine. For a helper command, it runs the words after the image name on this machine, with its directory in the place of `/mindhead/owner`. Its other commands succeed. `lose` ends the next command without an answer, before or after its work.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-31: a write with an old revision is refused` | `src/controller/store/ownership-record.test.ts` | With `makeOwnerDirectory()`, the first write with `absent` gives the revision 1. A second write with `absent` gives `failure` with `changed`, and the file has the same bytes. |
| `STO-31: a damaged record is not known` | same | The file has the text `{`. `readOwnership` gives `unknown`. For an empty directory it gives `success` with `found: false`. |
| `STO-31: a value with shell characters stays data` | same | The controller name `a'; touch x; $(id)` is in the record after a write and a read, and no file `x` is there. |
| `STO-32: the agent cannot change the ownership record` | `tests/e2e/ownership.test.ts` | After a write for a `makeLinkedWorkspace`, `cat /mindhead/owner/owner.json` in the main container prints the record. `touch /mindhead/owner/x`, `rm` of the file and a write to it each have an exit code other than 0, and `readOwnership` gives the same record. |

**Acceptance**

```sh
bun test src/controller/store/ownership-record.test.ts
bun test tests/e2e/ownership.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No text of the record goes into a shell command.

**Out of scope.** The record of a new workspace in the start sequence (M2-S9-T02c).

### M2-S9-T02 Keep the controller identifier in two places

- Size: small
- Depends on: none
- Implements: STO-30, STO-44, STO-45
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"; docs/specs/interfaces/data-model.md table 9 row "Controller identity file"
- Files: create `src/controller/store/controller-identity.ts`; create `src/controller/store/controller-identity.test.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `IdentityFile` in `src/controller/store/controller-identity.ts`: `type IdentityFile = { controllerId: string; machine: string; stateDirectory: string }`
  - `decideIdentity` in `src/controller/store/controller-identity.ts`: `decideIdentity(store: Found<string>, file: Outcome<Found<IdentityFile>>, newId: () => string): IdentityDecision`
  - `IdentityDecision` in `src/controller/store/controller-identity.ts`: `type IdentityDecision = { use: string; writeStore: boolean; writeFile: boolean } | { stop: "file_not_readable"; cause: string }`
  - `ownIdentity` in `src/controller/store/controller-identity.ts`: `ownIdentity(store: Store): { controllerId: string; controllerName: string }`
  - `readIdentityFile` in `src/controller/store/controller-identity.ts`: `readIdentityFile(dirs: MindheadDirectories): Promise<Outcome<Found<IdentityFile>, "not_readable">>`
  - `writeIdentityFile` in `src/controller/store/controller-identity.ts`: `writeIdentityFile(dirs: MindheadDirectories, identity: IdentityFile): Promise<Outcome<true, "not_writable">>`
- Uses:
  - `newLongId` in `src/shared/records/identifiers.ts`: `newLongId(ids: IdSource): string` (M0-S3-T01)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `writePrivateFile` in `src/controller/data-model/private-file.ts`: `writePrivateFile(path: string, data: string | Uint8Array): Promise<Outcome<true, "not_writable">>` (M0-S3-T12)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands }): Promise<Outcome<Controller, string>>` (M2-S7-T11)
  - `ControllerIdentity` in `src/shared/records/hosts.ts`: `type ControllerIdentity = { controllerId: string; schemaVersion: number } // const controllerIdentityKind, key ["controller"]` (M0-S3-T02)

**Goal.** The controller has one identifier that stays the same after a restart and after the loss of the store.

**Steps**
1. In `controller-identity.ts`, export `IdentityFile` with a strict `zod` schema, `readIdentityFile` and `writeIdentityFile`. The path is `controllerFiles(dirs).controllerIdentity`. An absent file is `found: false`; a file that is not readable or not correct gives `not_readable`. The write uses `writePrivateFile`.
2. Export the pure function `decideIdentity`. Only the store has a value: write the file. Only the file has one: write the store. The two agree: write nothing. None has one: `use` is `newId()`, and write the two. A `failure` of the file gives `stop`, never a new identifier. Two different values throw a `Bug` until M2-S9-T03.
3. In `startController`, call it after `openStore` and before all other parts. `newId` is `newLongId(ids)` of `src/shared/records/identifiers.ts`. Write the store first, with `controllerIdentityKind`, and then the file with `writeIdentityFile`. `stateDirectory` is the real path. `machine` is the text `not_known` until M2-S9-T02b.
4. A decision `stop` ends the start with `failure("identity", <message>)`. The message has the path of the file and the cause.
5. Export `ownIdentity`. It reads the identifier from the store; an absent one is a `Bug`. The name is the host name of the machine from `node:os`, at most 100 characters (addition to the specification). The rest of the controller gets the identifier only from this function.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-30: the identifier stays the same after a restart` | `src/controller/store/controller-identity.test.ts` | Two controllers with different directories have different identifiers of 32 digits. After a `stop` and a new `startController`, `ownIdentity` gives the same value for each. |
| `STO-44: the file has the identifier of the store` | same | `controllerId` of the file is equal to that of the store, and the mode of the file is `0600`. |
| `STO-45: a controller without its store keeps its identifier` | same | The test deletes `store.db` and its companions, and starts the controller. The new store has the old identifier. |
| `STO-45: a file that is not readable stops the controller` | same | The file has the text `{`, and the store is absent. The start gives a `failure` whose message contains the path, and the file has the same bytes. |
| `STO-44: a written identity file gives the same values` | same | `readIdentityFile` gives `found: false` for an absent file. After `writeIdentityFile`, it gives an equal `IdentityFile`. A file with one more field gives `not_readable`. |

**Acceptance**

```sh
bun test src/controller/store/controller-identity.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `decideIdentity` has a test case for each of the four combinations and for the file that is not readable.

**Out of scope.** The comparison of the machine and the directory (M2-S9-T03).

### M2-S9-T02b Make the machine identifier

- Size: medium
- Depends on: M2-S9-T02
- Implements: none
- Secondary: STO-46
- Read: docs/specs/product/installation.md section 4.7; docs/specs/controller/store.md requirements STO-44 to STO-47 and STO-56
- Files: create `src/controller/installation/machine-id.ts`; create `src/controller/installation/machine-id.test.ts`; change `src/controller/store/controller-identity.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `readMachineValue` in `src/controller/installation/machine-id.ts`: `readMachineValue(env: Record<string, string | undefined>, path?: string): Promise<Outcome<Secret, "no_machine_value">>`
  - `machineIdentifier` in `src/controller/installation/machine-id.ts`: `machineIdentifier(deps: { stateDir: string; ids: IdSource; readValue: () => Promise<Outcome<Secret, "no_machine_value">> }): Promise<Outcome<string, "no_machine_value" | "random_not_usable">>`
- Uses:
  - `IdentityFile` in `src/controller/store/controller-identity.ts`: `type IdentityFile = { controllerId: string; machine: string; stateDirectory: string }` (M2-S9-T02)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands }): Promise<Outcome<Controller, string>>` (M2-S7-T11)
  - `writePrivateFile` in `src/controller/data-model/private-file.ts`: `writePrivateFile(path: string, data: string | Uint8Array): Promise<Outcome<true, "not_writable">>` (M0-S3-T12)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)

**Goal.** The machine identifier is the same after each start on one machine, and different after a copy of the directories to a second machine.

**Steps**
1. In `machine-id.ts`, export `readMachineValue`. Read the file `path`, by default `/etc/machine-id`, and remove the line end. If the file is absent or empty, take the environment variable `MINDHEAD_MACHINE_VALUE`, for a controller in a container. The value must be 32 hexadecimal digits. With neither source, and for each other text, give `failure("no_machine_value", <cause>)`.
2. Export `machineIdentifier`. Its random value has 128 bits of the `IdSource`, as 32 hexadecimal digits, in the file `machine-random` of `stateDir`. If the file is absent, write it with `writePrivateFile`, after the machine value was read. If it has a different form, give `failure("random_not_usable", <path>)` and do not replace it.
3. The identifier is the SHA-256, as 64 hexadecimal digits, of the 32 characters of the machine value and then the 32 characters of the random value, with `Bun.CryptoHasher`.
4. In `startController`, calculate it after `openStore` and before the identity file is written. Use it as `machine` of the `IdentityFile`. No release has the value `not_known`, thus write no conversion.
5. A `failure` ends the start with the message `Mindhead cannot read the machine value in /etc/machine-id. Next step: give this machine a value, for example with "systemd-machine-id-setup", or set MINDHEAD_MACHINE_VALUE to 32 hexadecimal digits.` For `random_not_usable`, the message has the path of the file.
6. Never store, print, log or send the machine value. The log can have the identifier. Set `MINDHEAD_MACHINE_VALUE` in the isolation of the tests (`src/testing/`) only if `/etc/machine-id` is absent there.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-46: the same machine gives the same identifier` | `src/controller/installation/machine-id.test.ts` | Two calls with one state directory and one machine value give the same 64 digits. The file `machine-random` has the mode `0600`. |
| `STO-46: a copied state directory on a different machine gives a different identifier` | same | The test copies the state directory and gives a second machine value. The two identifiers differ. |
| `STO-46: an unreadable machine value stops the start` | same | An absent, an unreadable, an empty and a short file, without the variable, each give `no_machine_value`, and no file `machine-random` is there. |
| `STO-46: the machine value is not in a file or a message` | same | After `startController` with a value in `MINDHEAD_MACHINE_VALUE` or in the file, no file of the Mindhead directories contains this value. |

**Acceptance**

```sh
bun test src/controller/installation/machine-id.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `/etc/machine-id` is named in `machine-id.ts` only, except for the message.
- [ ] There is no third source and no default value.

**Common mistakes.** Do not add a default for a container without a machine value.

### M2-S9-T02c Give each new workspace its owner

- Size: medium
- Depends on: M2-S9-T01, M2-S9-T02
- Implements: none
- Secondary: STO-31, STO-32
- Read: docs/specs/controller/store.md requirements STO-31 to STO-33
- Files: create `src/controller/lifecycle/owner-place.ts`; change `src/controller/lifecycle/start-steps.ts`; change `src/testing/lifecycle-bench.ts`; create `src/controller/lifecycle/owner-place.test.ts`; change `tests/e2e/ownership.test.ts`
- Gives:
  - `ownerPlace` in `src/controller/lifecycle/owner-place.ts`: `ownerPlace(deps: LifecycleDeps, workspaceId: string): Outcome<OwnerPlace, string>`
  - `giveOwner` in `src/controller/lifecycle/owner-place.ts`: `giveOwner(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<true, "other_owner">>`
  - `setBenchOwner` in `src/testing/lifecycle-bench.ts`: `setBenchOwner(bench: LifecycleBench, workspaceId: string, owner: { controllerId: string; controllerName: string } | "absent" | "no_answer"): Promise<void>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `OwnerPlace` in `src/controller/store/ownership-record.ts`: `type OwnerPlace = { engine: HostEngine; ids: IdSource; helperImage: string; workspaceId: string; projectId: string }` (M2-S9-T01)
  - `readOwnership` in `src/controller/store/ownership-record.ts`: `readOwnership(place: OwnerPlace): Promise<Outcome<Found<OwnershipRecord>>>` (M2-S9-T01)
  - `writeOwnership` in `src/controller/store/ownership-record.ts`: `writeOwnership(place: OwnerPlace, owner: { controllerId: string; controllerName: string; changedAt: number }, expected: number | "absent"): Promise<Outcome<{ revision: number }, "changed">>` (M2-S9-T01)
  - `ownIdentity` in `src/controller/store/controller-identity.ts`: `ownIdentity(store: Store): { controllerId: string; controllerName: string }` (M2-S9-T02)
  - `makeOwnerDirectory` in `src/testing/owner-directory.ts`: `makeOwnerDirectory(directory?: string): Promise<{ engine: HostEngine; directory: string; lose(when: "before" | "after"): void; remove(): Promise<void> }>` (M2-S9-T01)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages, agent: AgentCommands): StartStep[]` (M2-S7-T11)
  - `ensureVolume` in `src/controller/containers/volumes.ts`: `ensureVolume(engine: HostEngine, name: string, labels: Record<string, string>): Promise<Outcome<true, VolumeReason>>` (M2-S1-T06)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId, projectId, deps, clock, engine, directory, addWorkspace, read, stop` (M2-S7-T01b)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `createWorkspaceObjects` in `src/controller/containers/workspace-objects.ts`: `createWorkspaceObjects(engine: HostEngine, ids: IdSource, input: WorkspaceObjectsInput): Promise<Outcome<{ targets: AuditTarget[] }, ObjectReason>>` (M2-S3-T10b)

**Goal.** The record of the owner is on the host before the main container of a new workspace is made.

**Steps**
1. In `owner-place.ts`, export `ownerPlace`. It gets the engine from `hostOf`, the helper image from `lifecycle.images`, and the project from the record. A host that is not online gives its failure.
2. Export `giveOwner`. Write with `expected: "absent"` and `ownIdentity`. After `changed` or `unknown`, call `readOwnership`: the own identifier is a `success`. A different one gives `failure("other_owner", <name of the owner>)`. A read with `found: false` or without an answer gives `unknown`.
3. In the step `containers`, for the mark `none`, make the volume `ownerVolume` with `ensureVolume` and call `giveOwner` before `createWorkspaceObjects`. A result other than `success` ends the step. For the other marks, write nothing.
4. In the bench, `BenchEngine` gives each helper command for an owner volume to a `makeOwnerDirectory` below the bench directory. `addWorkspace` writes the own identity there, except for the mark `none`. `setBenchOwner` writes a different record, deletes it, or lets each read give no answer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-31: no answer to the write is examined` | `src/controller/lifecycle/owner-place.test.ts` | The write is lost after its work: `giveOwner` gives `success`. With `no_answer`, the start gives `unknown`, and `engine.calls()` has no `create` for the main container. |
| `STO-31: a record of a different owner ends a first start` | same | `setBenchOwner` gives a second identity to a workspace with the mark `none`. The start fails with the name of this owner, and the record on the host is the same. |
| `STO-31 STO-32: a new workspace names its controller as owner` | `tests/e2e/ownership.test.ts` | After `createWorkspace`, `readOwnership` gives the identifier of `ownIdentity` and the revision 1. `touch /mindhead/owner/x` in the main container has an exit code other than 0. |

**Acceptance**

```sh
bun test src/controller/lifecycle/owner-place.test.ts
bun test tests/e2e/ownership.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The tests of M2-S7 and M2-S8 pass without a change of their asserts.

**Out of scope.** The removal of the volume with its workspace (M3-S12).

### M2-S9-T03 Stop a copied controller

- Size: small
- Depends on: M2-S9-T02b
- Implements: STO-46, STO-47, STO-56
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: change `src/controller/store/controller-identity.ts`; change `src/controller/store/controller-identity.test.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `IdentityDecision` in `src/controller/store/controller-identity.ts`: `type IdentityDecision = { use: string; writeStore: boolean; writeFile: boolean } | { stop: "file_not_readable" | "identifiers_differ" | "copied"; cause: string }`
  - `decideIdentity` in `src/controller/store/controller-identity.ts`: `decideIdentity(store: Found<string>, file: Outcome<Found<IdentityFile>>, newId: () => string, present: { machine: string; stateDirectory: string }): IdentityDecision`
- Uses:
  - `decideIdentity` in `src/controller/store/controller-identity.ts`: `decideIdentity(store: Found<string>, file: Outcome<Found<IdentityFile>>, newId: () => string): IdentityDecision` (M2-S9-T02)
  - `IdentityDecision` in `src/controller/store/controller-identity.ts`: `type IdentityDecision = { use: string; writeStore: boolean; writeFile: boolean } | { stop: "file_not_readable"; cause: string }` (M2-S9-T02)
  - `IdentityFile` in `src/controller/store/controller-identity.ts`: `type IdentityFile = { controllerId: string; machine: string; stateDirectory: string }` (M2-S9-T02)
  - `machineIdentifier` in `src/controller/installation/machine-id.ts`: `machineIdentifier(deps: { stateDir: string; ids: IdSource; readValue: () => Promise<Outcome<Secret, "no_machine_value">> }): Promise<Outcome<string, "no_machine_value" | "random_not_usable">>` (M2-S9-T02b)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands }): Promise<Outcome<Controller, string>>` (M2-S7-T11)

**Goal.** A copy of the Mindhead directories on a different machine or path cannot act with the identity of the original.

**Steps**
1. Add `present` to `decideIdentity`. Its `machine` comes from `machineIdentifier`, and its `stateDirectory` is the real path, so that a symbolic link gives no false stop.
2. If the store and the file have different identifiers, the decision is `identifiers_differ`, and `cause` has the two values (STO-47). This check comes first.
3. If the file names a different machine or a different state directory, the decision is `copied`. `cause` tells which of the two differs, with the two directories, but not the machine identifiers. If the store has no value, this check applies too.
4. The message for `copied` is: `These Mindhead directories are a copy: <cause>. Two controllers with one identifier give contrary commands to one workspace. Next step: do a machine move, or request a new controller identifier for this copy.` (STO-56).
5. The start ends before a host check, an engine command or the server. A stop changes neither the store nor the file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-46 STO-56: a copy in a different directory stops` | `src/controller/store/controller-identity.test.ts` | The test copies the directories to a second path and starts a controller there. The result is a `failure`. Its message contains `machine move` and `new controller identifier`, and `engine-calls.log` of the test isolation is absent. |
| `STO-46: a copy on a different machine stops` | same | The second start has a different machine value. The result is a `failure` with `different machine` in its message. |
| `STO-47: two different identifiers stop the controller` | same | The message contains the two identifiers. The store and the file have the same bytes as before. |
| `STO-46: a machine identifier that is not readable stops the controller` | same | `machine-random` has the text `x`. The start gives a `failure` with the path, and `engine-calls.log` is absent. |

**Acceptance**

```sh
bun test src/controller/store/controller-identity.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The check runs at each start, not only for a new store.

**Out of scope.** The commands of the two repairs (M6-S5).

### M2-S9-T04 Refuse a controller that is not the owner

- Size: medium
- Depends on: M2-S9-T01
- Implements: STO-35, STO-36
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"; docs/specs/interfaces/link-messages.md section 4 "The start of a session"
- Files: change `src/shared/link/catalog.ts`; change `src/shared/link/schemas.ts`; create `src/supervisor/owner-gate.ts`; create `src/supervisor/owner-gate.test.ts`; change `src/supervisor/supervisor.ts`; change `src/testing/link-pair.ts`
- Gives:
  - `OwnerGate` in `src/supervisor/owner-gate.ts`: `class OwnerGate { constructor(readRecord: () => Promise<Outcome<Found<OwnershipRecord>>>); check(controllerId: string | undefined): Promise<Outcome<true, "not_owner" | "no_record">>; owner(): Promise<Outcome<Found<OwnershipRecord>>> }`
  - `readOwnerFile` in `src/supervisor/owner-gate.ts`: `readOwnerFile(path: string): Promise<Outcome<Found<OwnershipRecord>>>`
  - `HelloRefused` in `src/shared/link/catalog.ts`: `type HelloRefused = { access: "none"; protocol: number; owner: { controllerId: string; controllerName: string } | null; ownerConnected: boolean }`
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { protocol: unknown; instance: string; revision: number; needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; access?: "owner" } // also repository, terminals, supports, prompted of M2-S5-T02b`
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number; owner?: OwnershipRecord }): Promise<LinkPair & { ownerFile: string; connectAs(controllerId: string): Promise<Outcome<WorkspaceLink>> }>`
  - `SupervisorDeps` in `src/supervisor/supervisor.ts`: `type SupervisorDeps = { runDirectory: string; clock: Clock; ids: IdSource; parts: SupervisorPart[]; catalog?: Record<string, LinkCatalogEntry>; functions?: { supports: readonly string[]; needs: readonly string[] }; recordPath?: string; ownerFile?: string }`
- Uses:
  - `OwnershipRecord` in `src/shared/ownership.ts`: `type OwnershipRecord = { version: 1; controllerId: string; controllerName: string; revision: number; changedAt: number }` (M2-S9-T01)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { protocol: unknown; instance: string; revision: number; supports: string[]; needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; terminals?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; repository?: unknown; prompted?: unknown }` (M2-S5-T02b)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `requestController` in `src/supervisor/supervisor.ts`: `requestController(supervisor: Supervisor, method: string, params: unknown): Promise<Outcome<unknown, RequestReason>>` (M2-S5-T05)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number }): Promise<LinkPair>` (M2-S6-T01b)
  - `LinkPair` in `src/testing/link-pair.ts`: `type LinkPair = { link: WorkspaceLink; supervisor: Supervisor; clock: TestClock; runDirectory: string; filter(change: (frame: Frame, to: "controller" | "supervisor") => Frame | undefined): void; breakLink(): void; stop(): Promise<void> }` (M2-S6-T01b)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `SupervisorDeps` in `src/supervisor/supervisor.ts`: `type SupervisorDeps = { runDirectory: string; clock: Clock; ids: IdSource; parts: SupervisorPart[]; catalog?: Record<string, LinkCatalogEntry>; functions?: { supports: readonly string[]; needs: readonly string[] }; recordPath?: string }` (M2-S6-T05b)

**Goal.** The supervisor does work only for the owner and sends agent requests only to the owner.

**Steps**
1. In `schemas.ts`, add the optional `access` to `HelloAnswer`. In `catalog.ts`, add the optional parameter `controllerId` to `hello`; its answer is `HelloAnswer` or `HelloRefused` (addition to the specification: the fields). An answer without `access` counts as `owner`, because the test supervisor has no gate.
2. In `owner-gate.ts`, export `OwnerGate` and `readOwnerFile`, which reads the file with `ownershipSchema`. `check` reads the record at each call. An absent record gives `no_record`. A read with `failure` or `unknown`, and an absent `controllerId`, refuse too.
3. In `supervisor.ts`, add `ownerFile` to `SupervisorDeps`, and use the gate if it is there. The product gives it in M2-S9-T04b. For a controller that is not the owner, `hello` gives `HelloRefused`. `ownerConnected` tells if a link of the owner is open.
4. Put `check` into the one function that gives a request to its handler, before the search for the handler. A refusal is the error text `not_owner: <controller identifier of the owner>`, or `not_owner: not known`. `hello` and `ping` have no check. A link without access gets no event and no terminal data.
5. `requestController` uses the newest link whose controller is the owner at that moment. Without one, it gives the same result as without a link.
6. In `makeLinkPair`, `owner` writes the file and gives `ownerFile` to the supervisor. `connectAs` opens one more link with this identifier. Without `owner`, the pair stays as it is.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-35: each request of a different controller is refused` | `src/supervisor/owner-gate.test.ts` | For each name of `LINK_CATALOG` with the sender `controller`, except `hello` and `ping`, a link of `connectAs("b")` gets an error that starts with `not_owner: `. The operation record has no new entry. |
| `STO-35: a record that is absent or not readable refuses all` | same | The file is absent, has the text `{`, and has the mode `0000` in turn. A request of the owner gets `not_owner: not known` each time. |
| `STO-36: an agent request goes only to the owner` | same | The link of `b` opened after that of the owner. A call of `requestController(supervisor, "agent.status", {})` arrives at the link of the owner, and 0 requests arrive at the other one. |
| `STO-35: hello gives a different controller no status` | same | The answer is equal to `{ access: "none", protocol, owner: { controllerId, controllerName }, ownerConnected: true }` and has no other field. |

**Acceptance**

```sh
bun test src/supervisor/owner-gate.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No handler checks the owner by itself. A new request is refused for others without additional code.

**Common mistakes.** The identifier in `hello` is a statement of a program that can use the engine. The gate protects against a second honest controller, not against a person with engine access. Do not add a password.

### M2-S9-T04b Name the controller on each link

- Size: medium
- Depends on: M2-S9-T02c, M2-S9-T04
- Implements: none
- Secondary: STO-35
- Read: nothing more
- Files: change `src/controller/transport/workspace-link.ts`; change `src/controller/lifecycle/workspace-links.ts`; change `src/controller/lifecycle/open-lifecycle.ts`; change `src/supervisor/main.ts`; change `src/testing/linked-workspace.ts`; create `src/controller/transport/not-owner.test.ts`
- Gives:
  - `LinkStatus` in `src/controller/transport/workspace-link.ts`: `type LinkStatus = { state: "opening" | "open" | "down" | "closed" | "refused"; cause?: string; hello?: HelloAnswer; refused?: HelloRefused }`
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { connect(workspaceId: string): Promise<Outcome<HelloAnswer, "not_owner">>; get(workspaceId: string): Found<WorkspaceLink>; close(workspaceId: string): void; refusal(workspaceId: string): Found<HelloRefused> } // also onStateEvent, onStatus, onEnd of M2-S7-T01b, M2-S8-T10`
- Uses:
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { close(workspaceId: string): void; onStatus(run: (workspaceId: string, status: LinkStatus) => void): () => void; onStateEvent(run: (workspaceId: string, name: string, changes: StateChanges) => void): () => void } // also onEnd, connect, get of M2-S7-T01b` (M2-S8-T10)
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { protocol: unknown; instance: string; revision: number; needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; access?: "owner" } // also repository, terminals, supports, prompted of M2-S5-T02b` (M2-S9-T04)
  - `HelloRefused` in `src/shared/link/catalog.ts`: `type HelloRefused = { access: "none"; protocol: number; owner: { controllerId: string; controllerName: string } | null; ownerConnected: boolean }` (M2-S9-T04)
  - `LinkStatus` in `src/controller/transport/workspace-link.ts`: `type LinkStatus = { state: "opening" | "open" | "down" | "closed" | "refused"; cause?: string; hello?: HelloAnswer }` (M2-S5-T07)
  - `OWNER_FILE` in `src/shared/ownership.ts`: `const OWNER_FILE = "/mindhead/owner/owner.json"` (M2-S9-T01)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `ownIdentity` in `src/controller/store/controller-identity.ts`: `ownIdentity(store: Store): { controllerId: string; controllerName: string }` (M2-S9-T02)
  - `openLifecycle` in `src/controller/lifecycle/open-lifecycle.ts`: `openLifecycle(controller: Controller, parts: LifecycleParts): LifecycleDeps` (M2-S7-T02c)
  - `writeOwnership` in `src/controller/store/ownership-record.ts`: `writeOwnership(place: OwnerPlace, owner: { controllerId: string; controllerName: string; changedAt: number }, expected: number | "absent"): Promise<Outcome<{ revision: number }, "changed">>` (M2-S9-T01)
  - `makeLinkedWorkspace` in `src/testing/linked-workspace.ts`: `makeLinkedWorkspace(target: E2eTarget): Promise<LinkedWorkspace>` (M2-S6-T02)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number; owner?: OwnershipRecord }): Promise<LinkPair & { ownerFile: string; connectAs(controllerId: string): Promise<Outcome<WorkspaceLink>> }>` (M2-S9-T04)

**Goal.** Each link of the controller tells who it is, and a refused link does not try again.

**Steps**
1. Add the optional `controllerId` to the dependencies of `WorkspaceLink`, and send it in `hello`. An answer with `access: "none"` sets the state `refused` with the cause `not_owner` and the answer in `refused`. A link in this state does not connect again by itself.
2. In `workspace-links.ts`, the constructor gets the optional `controllerId`. `connect` gives `failure("not_owner", <name of the owner>)` for this state. `refusal` gives the last `HelloRefused` of a workspace, also after the link closed. A later answer with access removes it.
3. In `open-lifecycle.ts`, give `ownIdentity(store).controllerId` to `WorkspaceLinks`.
4. In `src/supervisor/main.ts`, give `ownerFile: OWNER_FILE` to `startSupervisor`. From now on, a real supervisor refuses each controller without an ownership record.
5. Let `makeLinkedWorkspace` write an ownership record for its own identifier before the main container starts, and use this identifier on its link.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-35: a refused link does not connect again` | `src/controller/transport/not-owner.test.ts` | A link of `makeLinkPair({ owner })` with a different identifier has the state `refused` and the cause `not_owner`. After `clock.advance(600000)`, the supervisor got one `hello` of it. |
| `STO-35: the caller gets the owner` | same | `refused.owner` is equal to `{ controllerId, controllerName }` of the record, and `refused.ownerConnected` is a Boolean. |

**Acceptance**

```sh
bun test src/controller/transport/not-owner.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `bun test tests/e2e/start.test.ts` passes with the new supervisor.

### M2-S9-T05 Control only the own workspaces

- Size: medium
- Depends on: M2-S9-T02c, M2-S9-T04b
- Implements: STO-33
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: change `src/controller/lifecycle/control.ts`; change `src/controller/lifecycle/control.test.ts`; change `src/controller/lifecycle/reconcile.ts`; change `src/controller/lifecycle/start.ts`; change `src/controller/lifecycle/stop.ts`; change `src/controller/lifecycle/restart.ts`
- Gives:
  - `checkControl` in `src/controller/lifecycle/control.ts`: `checkControl(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<true, "adopted" | "not_owner" | "no_record">>`
  - `runControlled` in `src/controller/lifecycle/control.ts`: `runControlled<T>(deps: LifecycleDeps, workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<Outcome<T, string>>): Promise<Outcome<T, string>>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `changeState` in `src/controller/lifecycle/transitions.ts`: `changeState(deps: LifecycleDeps, workspaceId: string, transition: TransitionId, more?: StateChange): Promise<Outcome<true, "adopted" | "not_permitted" | "not_saved">>` (M2-S8-T09)
  - `WorkspaceLocks` in `src/controller/lifecycle/workspace-lock.ts`: `class WorkspaceLocks { run<T>(workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<T>): Promise<T>; busy(workspaceId: string): Found<string>; abort(workspaceId: string, cause: string): Promise<void> }` (M2-S7-T02)
  - `isControlled` in `src/controller/lifecycle/control.ts`: `isControlled(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<boolean>>` (M2-S8-T10)
  - `ownerPlace` in `src/controller/lifecycle/owner-place.ts`: `ownerPlace(deps: LifecycleDeps, workspaceId: string): Outcome<OwnerPlace, string>` (M2-S9-T02c)
  - `readOwnership` in `src/controller/store/ownership-record.ts`: `readOwnership(place: OwnerPlace): Promise<Outcome<Found<OwnershipRecord>>>` (M2-S9-T01)
  - `ownIdentity` in `src/controller/store/controller-identity.ts`: `ownIdentity(store: Store): { controllerId: string; controllerName: string }` (M2-S9-T02)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `stopWorkspace` in `src/controller/lifecycle/stop.ts`: `stopWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "stopped" }, string>>` (M2-S8-T01)
  - `restartWorkspace` in `src/controller/lifecycle/restart.ts`: `restartWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "running" }, string>>` (M2-S8-T02)
  - `setBenchOwner` in `src/testing/lifecycle-bench.ts`: `setBenchOwner(bench: LifecycleBench, workspaceId: string, owner: { controllerId: string; controllerName: string } | "absent" | "no_answer"): Promise<void>` (M2-S9-T02c)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** The controller sends no command that changes a workspace of a different owner.

**Steps**
1. In `control.ts`, export `checkControl`. An adopted record gives `failure("adopted", ...)` with the text of `changeState`. Then `readOwnership` must give the own identifier. A different one gives `failure("not_owner", "The controller <name> controls this workspace.")`, and `found: false` gives `no_record`. An `unknown` stays `unknown`.
2. `isControlled` uses `checkControl`: `success` gives `true`, a `failure` gives `false`, and `unknown` stays. Thus one function decides.
3. Export `runControlled`. It takes the lock with `locks.run`, calls `checkControl`, and then does the work. A result other than `success` ends the sequence before the work. For a record in `creating` with the mark `none`, `no_record` permits the work, because the step `containers` writes the record later.
4. Use `runControlled` in the place of `locks.run` in `start.ts`, `stop.ts` and `restart.ts`, and in `reconcile.ts` for each action other than `main_ended` and `main_runs`.
5. The archive gets its stop from `stopWorkspace` and needs no check of its own. Only the mark in the local store changes without control.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-33: a different controller changes nothing` | `src/controller/lifecycle/control.test.ts` | `setBenchOwner` gives a second identity to a `running` workspace. A start, a stop and a restart give `failure` with `not_owner`, and `archiveWorkspace` gives this in `stopped`. `engine.calls()` has only reads and helper commands. |
| `STO-33: a reconciliation leaves the workspace of a different owner` | same | The state is `error`, the container runs, and the owner is a different one. After `reconcile` and `settled()`, no call starts with `stop`. |
| `STO-33: an owner that is not known refuses` | same | With `no_answer`, `stopWorkspace` gives `unknown`, and the state is `running`. |
| `STO-33: a first start works without a record and not with a different owner` | same | A record in `creating` with the mark `none` reaches `running` without an ownership record at first. The same with the record of a different controller gives a `failure`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/control.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `grep -rn 'locks.run' src/controller/lifecycle` shows only `control.ts`, `marks.ts`, `route-check.ts`, `reconcile.ts` and `start.ts` for `continueStart`, or fewer.

**Out of scope.** The removal (M3-S12), which also uses `runControlled`.

### M2-S9-T06 Take over one workspace

- Size: medium
- Depends on: M2-S9-T05
- Implements: STO-37, STO-38, STO-43
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: create `src/controller/store/takeover.ts`; create `src/controller/store/takeover.test.ts`; change `tests/e2e/ownership.test.ts`
- Gives:
  - `TakeoverCommand` in `src/controller/store/takeover.ts`: `type TakeoverCommand = { operationId: string; workspaceId: string; by: "person"; expected: { controllerId: string; revision: number } | "absent" }`
  - `takeOver` in `src/controller/store/takeover.ts`: `takeOver(deps: LifecycleDeps, command: TakeoverCommand): Promise<Outcome<{ earlierOwner: string | null }, "owner_changed" | "not_adopted" | "no_workspace">>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `WorkspaceLocks` in `src/controller/lifecycle/workspace-lock.ts`: `class WorkspaceLocks { run<T>(workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<T>): Promise<T>; busy(workspaceId: string): Found<string>; abort(workspaceId: string, cause: string): Promise<void> }` (M2-S7-T02)
  - `ownerPlace` in `src/controller/lifecycle/owner-place.ts`: `ownerPlace(deps: LifecycleDeps, workspaceId: string): Outcome<OwnerPlace, string>` (M2-S9-T02c)
  - `readOwnership` in `src/controller/store/ownership-record.ts`: `readOwnership(place: OwnerPlace): Promise<Outcome<Found<OwnershipRecord>>>` (M2-S9-T01)
  - `writeOwnership` in `src/controller/store/ownership-record.ts`: `writeOwnership(place: OwnerPlace, owner: { controllerId: string; controllerName: string; changedAt: number }, expected: number | "absent"): Promise<Outcome<{ revision: number }, "changed">>` (M2-S9-T01)
  - `ownIdentity` in `src/controller/store/controller-identity.ts`: `ownIdentity(store: Store): { controllerId: string; controllerName: string }` (M2-S9-T02)
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>` (M0-S2-T11)
  - `firstContact` in `src/controller/lifecycle/after-takeover.ts`: `firstContact(deps: LifecycleDeps, workspaceId: string, hello: HelloAnswer, name?: string): Promise<Outcome<{ agent: "running" | "none" }, string>>` (M2-S8-T09)
  - `updateWorkspace` in `src/controller/lifecycle/transitions.ts`: `updateWorkspace(store: Store, workspaceId: string, change: (old: WorkspaceRecord) => Omit<WorkspaceRecord, "state">): Promise<Outcome<true, "absent" | "not_saved">>` (M2-S7-T02)
  - `makeOwnerDirectory` in `src/testing/owner-directory.ts`: `makeOwnerDirectory(directory?: string): Promise<{ engine: HostEngine; directory: string; lose(when: "before" | "after"): void; remove(): Promise<void> }>` (M2-S9-T01)
  - `setBenchOwner` in `src/testing/lifecycle-bench.ts`: `setBenchOwner(bench: LifecycleBench, workspaceId: string, owner: { controllerId: string; controllerName: string } | "absent" | "no_answer"): Promise<void>` (M2-S9-T02c)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** A command of a person makes this controller the owner, and of two controllers at the same time only one succeeds.

**Steps**
1. In `takeover.ts`, export `TakeoverCommand` and `takeOver`. An absent record gives `no_workspace`, and one that is not adopted gives `not_adopted`. It works in the lock with the sequence name `takeover`, inside `runOperation(deps.store, deps.clock, ...)` with `operationId` as `id`, the method `workspace.takeover`, the workspace as the object, and the SHA-256 of the command as JSON text.
2. First read the record. An owner or a revision that differs from `expected` gives `failure("owner_changed", <name of the present owner>)`. Then call `writeOwnership` with the revision of `expected`. `changed` gives `owner_changed` too.
3. After an `unknown` write, read the record again. The own identifier with a revision above the expected one is a `success`. A different owner is `owner_changed`. A read without an answer stays `unknown`, and the workspace stays adopted.
4. After the `success`, call `links.connect` and then `firstContact` with its `hello` and `hello.name`. If the main container does not run, or gives no `hello`, call `updateWorkspace` with `adopted: false` and no `supervisorInstance`. This is no failure of the takeover.
5. If the controller ends between the write and the change of its record, the workspace stays adopted. A second `takeOver` with the own identifier as `expected` then completes it (STO-43). No timer, no host check and no request of an agent calls `takeOver`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-38: two takeovers at the same time give one owner` | `src/controller/store/takeover.test.ts` | 100 trials, 10 at a time, each with two benches whose owner directory is the same. Each pair gives one `success` and one `owner_changed`, and `controllerId` of the record is that of the `success`. |
| `STO-37: discovery changes no owner` | same | A bench without records adopts the workspace and does three calls of `reconcile`. The file of the record has the same bytes. After `takeOver`, its `controllerId` is that of the bench. |
| `STO-38: a lost answer of the write is examined` | same | The write is lost after its work: the result is `success`. With reads without an answer, it is `unknown`, and `adopted` is `true`. |
| `STO-43: an adopted workspace of the own identifier needs a takeover` | same | The owner file has the own identifier, and the local record is adopted. `stopWorkspace` gives `adopted`. After `takeOver`, it gives `success`. |
| `STO-37: a takeover keeps the agent` | `tests/e2e/ownership.test.ts` | A second controller takes over a workspace that runs. The process identifier of the test agent is the same before and after, and `hello` of the second controller has the terminal `agent`. |

**Acceptance**

```sh
bun test src/controller/store/takeover.test.ts
bun test tests/e2e/ownership.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The write on the host is the one moment at which the owner changes.

**Out of scope.** The confirmation (M2-S9-T07), the message to the earlier owner (M2-S9-T08b) and the recovery of the records (M2-S9-T09).

### M2-S9-T07 Show the link of the owner before a takeover

- Size: small
- Depends on: M2-S9-T06
- Implements: STO-48, STO-49
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: change `src/controller/store/takeover.ts`; change `src/controller/store/takeover.test.ts`
- Gives:
  - `TakeoverPlan` in `src/controller/store/takeover.ts`: `type TakeoverPlan = { workspaceId: string; owner: { controllerId: string; controllerName: string } | null; expected: TakeoverCommand["expected"]; ownerConnected: Outcome<boolean>; effect: string }`
  - `planTakeover` in `src/controller/store/takeover.ts`: `planTakeover(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<TakeoverPlan, string>>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `takeOver` in `src/controller/store/takeover.ts`: `takeOver(deps: LifecycleDeps, command: TakeoverCommand): Promise<Outcome<{ earlierOwner: string | null }, "owner_changed" | "not_adopted" | "no_workspace">>` (M2-S9-T06)
  - `TakeoverCommand` in `src/controller/store/takeover.ts`: `type TakeoverCommand = { operationId: string; workspaceId: string; by: "person"; expected: { controllerId: string; revision: number } | "absent" }` (M2-S9-T06)
  - `ownerPlace` in `src/controller/lifecycle/owner-place.ts`: `ownerPlace(deps: LifecycleDeps, workspaceId: string): Outcome<OwnerPlace, string>` (M2-S9-T02c)
  - `readOwnership` in `src/controller/store/ownership-record.ts`: `readOwnership(place: OwnerPlace): Promise<Outcome<Found<OwnershipRecord>>>` (M2-S9-T01)
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { connect(workspaceId: string): Promise<Outcome<HelloAnswer, "not_owner">>; get(workspaceId: string): Found<WorkspaceLink>; close(workspaceId: string): void; refusal(workspaceId: string): Found<HelloRefused> } // also onStateEvent, onStatus, onEnd of M2-S7-T01b, M2-S8-T10` (M2-S9-T04b)
  - `readMain` in `src/controller/lifecycle/read-before-start.ts`: `readMain(engine: HostEngine, workspaceId: string): Promise<Outcome<{ state: "running" | "stopped" | "absent"; end?: MainEnd }>>` (M2-S7-T03)
  - `setBenchOwner` in `src/testing/lifecycle-bench.ts`: `setBenchOwner(bench: LifecycleBench, workspaceId: string, owner: { controllerId: string; controllerName: string } | "absent" | "no_answer"): Promise<void>` (M2-S9-T02c)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** A person learns before the confirmation that the owner is connected, and a confirmed takeover then goes on.

**Steps**
1. In `takeover.ts`, export `TakeoverPlan` and `planTakeover`. It reads the record for `owner` and `expected`. A record that is not known gives its `unknown`, and no plan.
2. If the main container runs, call `links.connect` and then `links.close`. `not_owner` gives `ownerConnected` of `links.refusal`. An answer with access gives `success(false)`. No answer gives `unknown`. A main container that does not run gives `success(false)`.
3. `effect` is `The controller <name> loses the workspace <workspace name>.` and then one of these texts: `This controller has a link to it now.`, `This controller has no link to it now.` or `It is not known if this controller has a link.` For an absent owner, it is `The workspace <workspace name> has no owner.`
4. `takeOver` does not check `ownerConnected`: a confirmed takeover goes on although the owner has a link (STO-49). It gets the `expected` of the plan.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-48: the plan shows the link of the owner` | `src/controller/store/takeover.test.ts` | `hello` gives `ownerConnected: true`. The plan has `success(true)`, and `effect` contains the name of the owner and `has a link to it now`. The store and the owner file have the same bytes. Without an answer, `effect` contains `It is not known`. |
| `STO-49: a confirmed takeover works with a link of the owner` | same | With `ownerConnected: true`, `takeOver` with `expected` of the plan gives `success`, and `controllerId` of the owner file is that of the second controller. |
| `STO-48: a plan that is old is refused` | same | The owner changes after the plan. `takeOver` gives `owner_changed` with the name of the present owner. |

**Acceptance**

```sh
bun test src/controller/store/takeover.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `planTakeover` changes nothing on the host and nothing in the store.

**Out of scope.** The confirmation of a client (M4-S3 and M5-S3).

### M2-S9-T08 Tell the earlier owner about the loss

- Size: medium
- Depends on: M2-S9-T04b
- Implements: STO-50
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: change `src/shared/link/catalog.ts`; change `src/supervisor/owner-gate.ts`; change `src/supervisor/supervisor.ts`; create `src/supervisor/ownership-event.test.ts`
- Gives:
  - `OwnershipEvent` in `src/shared/link/catalog.ts`: `type OwnershipEvent = { owner: { controllerId: string; controllerName: string } | null }`
- Uses:
  - `OwnerGate` in `src/supervisor/owner-gate.ts`: `class OwnerGate { constructor(readRecord: () => Promise<Outcome<Found<OwnershipRecord>>>); check(controllerId: string | undefined): Promise<Outcome<true, "not_owner" | "no_record">>; owner(): Promise<Outcome<Found<OwnershipRecord>>> }` (M2-S9-T04)
  - `readOwnerFile` in `src/supervisor/owner-gate.ts`: `readOwnerFile(path: string): Promise<Outcome<Found<OwnershipRecord>>>` (M2-S9-T04)
  - `HelloRefused` in `src/shared/link/catalog.ts`: `type HelloRefused = { access: "none"; protocol: number; owner: { controllerId: string; controllerName: string } | null; ownerConnected: boolean }` (M2-S9-T04)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number; owner?: OwnershipRecord }): Promise<LinkPair & { ownerFile: string; connectAs(controllerId: string): Promise<Outcome<WorkspaceLink>> }>` (M2-S9-T04)
  - `OwnershipRecord` in `src/shared/ownership.ts`: `type OwnershipRecord = { version: 1; controllerId: string; controllerName: string; revision: number; changedAt: number }` (M2-S9-T01)

**Goal.** The link of the earlier owner closes after a takeover.

**Steps**
1. In `catalog.ts`, add the event `ownership` of the supervisor with `OwnershipEvent` (addition to the specification: the name and the field). It is not a state event and has no revision.
2. In `supervisor.ts`, after a `hello` with access, send the event on each open link of a different controller, and then close this link (STO-50).
3. Compare the record with the controllers of the open links each 10000 ms of the `Clock` (addition to the specification). Thus the links close when the new owner does not connect. A read that is not known closes no link: each request is refused in this time.
4. A link that `hello` answered with `HelloRefused` stays open until its controller closes it. It gets no event.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-50: the link of the earlier owner closes` | `src/supervisor/ownership-event.test.ts` | The test writes the new owner `b` into `ownerFile` and calls `connectAs("b")`. The first link gets the event `ownership` with `b`, and then its end. A request on it after the write and before the end gets `not_owner: b`. |
| `STO-50: the link closes also when the new owner does not connect` | same | The record changes, and no link opens. After `clock.advance(10000)`, the old link got the event and is closed. |

**Acceptance**

```sh
bun test src/supervisor/ownership-event.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ownership` is an event of the supervisor and not an agent request.

### M2-S9-T08b Record the loss of a workspace

- Size: medium
- Depends on: M2-S9-T05, M2-S9-T07, M2-S9-T08
- Implements: STO-51
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: create `src/controller/lifecycle/lost-ownership.ts`; create `src/controller/lifecycle/lost-ownership.test.ts`; change `src/controller/lifecycle/workspace-links.ts`; change `src/controller/lifecycle/host-events.ts`; change `src/controller/lifecycle/control.ts`
- Gives:
  - `ownershipLost` in `src/controller/lifecycle/lost-ownership.ts`: `ownershipLost(deps: LifecycleDeps, workspaceId: string, owner: { controllerId: string; controllerName: string } | null): Promise<void>`
  - `WorkspaceLinks.onRefusal` in `src/controller/lifecycle/workspace-links.ts`: `onRefusal(run: (workspaceId: string, owner: { controllerId: string; controllerName: string } | null) => void): () => void`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { connect(workspaceId: string): Promise<Outcome<HelloAnswer, "not_owner">>; get(workspaceId: string): Found<WorkspaceLink>; close(workspaceId: string): void; refusal(workspaceId: string): Found<HelloRefused> } // also onStateEvent, onStatus, onEnd of M2-S7-T01b, M2-S8-T10` (M2-S9-T04b)
  - `OwnershipEvent` in `src/shared/link/catalog.ts`: `type OwnershipEvent = { owner: { controllerId: string; controllerName: string } | null }` (M2-S9-T08)
  - `updateWorkspace` in `src/controller/lifecycle/transitions.ts`: `updateWorkspace(store: Store, workspaceId: string, change: (old: WorkspaceRecord) => Omit<WorkspaceRecord, "state">): Promise<Outcome<true, "absent" | "not_saved">>` (M2-S7-T02)
  - `checkControl` in `src/controller/lifecycle/control.ts`: `checkControl(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<true, "adopted" | "not_owner" | "no_record">>` (M2-S9-T05)
  - `runControlled` in `src/controller/lifecycle/control.ts`: `runControlled<T>(deps: LifecycleDeps, workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<Outcome<T, string>>): Promise<Outcome<T, string>>` (M2-S9-T05)
  - `isControlled` in `src/controller/lifecycle/control.ts`: `isControlled(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<boolean>>` (M2-S8-T10)
  - `connectLifecycle` in `src/controller/lifecycle/host-events.ts`: `connectLifecycle(deps: LifecycleDeps, continueRemoval?: ContinueRemoval): { reconcile: ReconcileHost; settled(): Promise<void>; stop(): void }` (M2-S8-T05)
  - `stopWorkspace` in `src/controller/lifecycle/stop.ts`: `stopWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "stopped" }, string>>` (M2-S8-T01)
  - `makeError` in `src/shared/errors/error-message.ts`: `makeError(input: Omit<ErrorBody, "cause"> & { cause: ErrorCause }): ErrorBody` (M0-S4-T06)
  - `setBenchOwner` in `src/testing/lifecycle-bench.ts`: `setBenchOwner(bench: LifecycleBench, workspaceId: string, owner: { controllerId: string; controllerName: string } | "absent" | "no_answer"): Promise<void>` (M2-S9-T02c)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** The person of the earlier owner learns one time that the workspace is lost for this controller.

**Steps**
1. In `workspace-links.ts`, add `onRefusal`. It runs for the event `ownership` of a link and for a `hello` with `access: "none"`. `connectLifecycle` calls `ownershipLost` for it.
2. In `lost-ownership.ts`, export `ownershipLost`. If the record is already adopted, or the owner is `null` or has the own identifier, do nothing (STO-51). Else set `adopted: true` with `updateWorkspace`, and close the link. It stops no container.
3. After the change was stored, raise the problem `ownership:<workspaceId>` with `makeError`, the code `not-owner`, the outcome `failure`, and as `what` the text `The controller <name> took over the workspace <workspace name>.` The cause is `A person gave this command there.` The next step is `Take over the workspace again, or remove it from the list of your work.`
4. In `runControlled` and `isControlled`, call it for the result `not_owner` of `checkControl`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-51: the person gets one message` | `src/controller/lifecycle/lost-ownership.test.ts` | The event `ownership`, a new `hello` with `access: "none"` and a `reconcile` all tell the loss. A listener of `problems.onChange` saw the key `ownership:<id>` begin one time, and its text contains the names of the workspace and the owner. A new bench on the same directory raises none. |
| `STO-51: the earlier owner sends no command` | same | After the event, `stopWorkspace` gives `failure` with `adopted`, and `engine.calls()` has no call that changes an object. |

**Acceptance**

```sh
bun test src/controller/lifecycle/lost-ownership.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The container of the workspace continues to run.

### M2-S9-T08c Keep the name in the supervisor

- Size: small
- Depends on: M2-S9-T04
- Implements: none
- Secondary: CMP-35
- Read: docs/specs/interfaces/link-messages.md section 4 row `rename`
- Files: create `src/supervisor/workspace-name.ts`; create `src/supervisor/workspace-name.test.ts`; change `src/supervisor/supervisor.ts`
- Gives:
  - `nameHandlers` in `src/supervisor/workspace-name.ts`: `nameHandlers(file: string, record: OperationRecord): { handlers: LinkHandlers; name(): string | undefined }`
- Uses:
  - `WorkspaceName` in `src/shared/records/identifiers.ts`: `const WorkspaceName: z.ZodType<string> // also z.ZodType<string>: TaskName, ProjectName, HostName, LibrarySkillName, PublicSkillName, HarnessId, ProviderId, BranchName` (M0-S3-T01)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `LinkHandlers` in `src/shared/link/session.ts`: `type LinkHandlers = Record<string, (params: unknown) => Promise<Outcome<unknown, string>>>` (M2-S5-T03)
  - `OperationRecord` in `src/supervisor/operation-record.ts`: `type OperationRecord = { begin(id: string, method: string, params: unknown): Outcome<Seen, "different_data" | "bad_identifier" | "not_saved">; end(id: string, ended: Ended): Outcome<true, "not_saved">; close(): void }` (M2-S6-T04)
  - `runRecordedChange` in `src/supervisor/run-recorded-change.ts`: `runRecordedChange(record: OperationRecord, request: { op: string; method: string; params: unknown }, examine: () => Promise<Outcome<Found<unknown>>>, act: () => Promise<Outcome<unknown>>): Promise<Outcome<ChangeAnswer>>` (M2-S6-T05)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number; owner?: OwnershipRecord }): Promise<LinkPair & { ownerFile: string; connectAs(controllerId: string): Promise<Outcome<WorkspaceLink>> }>` (M2-S9-T04)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { protocol: unknown; instance: string; revision: number; needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; access?: "owner" } // also repository, terminals, supports, prompted of M2-S5-T02b` (M2-S9-T04)

**Goal.** A controller without its records can read the present name of a workspace from the supervisor.

**Steps**
1. In `workspace-name.ts`, export `nameHandlers`. The handler `rename` gets `{ op, name }` with the schema `WorkspaceName` of `src/shared/records/identifiers.ts`, and goes through `runRecordedChange`. It writes the name to `file` with a temporary file and a rename. `examine` compares the contents of the file.
2. `file` is `workspace-name` in the directory of `recordPath`. Thus the name is in a volume and stays after a restart (addition to the specification).
3. In `supervisor.ts`, register the handler, and put `name()` into the answer to `hello` if the file has a correct name. Else omit the field.
4. The row `rename` of `LINK_CATALOG` is there already. If its parameters are still a stand-in, write them in this form there.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-35: hello gives the name of the last rename` | `src/supervisor/workspace-name.test.ts` | After `rename` with `shop-fix` over `makeLinkPair()`, a new link gets `name: "shop-fix"`. After a new start of the supervisor with the same `recordPath`, it is the same. |
| `CMP-35: a name that is not correct is refused` | same | `rename` with `a--b` gives an error, and `hello` has no `name`. A file with the text `a--b` gives no `name` too. |

**Acceptance**

```sh
bun test src/supervisor/workspace-name.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The name is in no command and in no path.

**Out of scope.** The command of a person that renames a workspace and sends `rename` (M3-S2).

### M2-S9-T09 Recover the records from the host

- Size: medium
- Depends on: M2-S9-T06, M2-S9-T08c
- Implements: STO-39, STO-41, STO-54
- Secondary: LFC-41, LFC-50, CMP-35
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"; docs/specs/workspaces/lifecycle.md section 4.9
- Files: create `src/controller/store/recovery.ts`; create `src/controller/store/recovery.test.ts`; change `src/controller/store/takeover.ts`; change `src/controller/lifecycle/adoption.ts`; change `tests/e2e/ownership.test.ts`
- Gives:
  - `recoverRecords` in `src/controller/store/recovery.ts`: `recoverRecords(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<true, "label_data" | "origin_not_available">>`
  - `publicationAfterRecovery` in `src/controller/store/recovery.ts`: `publicationAfterRecovery(value: unknown): "ask" | "deny"`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `readLabelData` in `src/controller/data-model/label-data.ts`: `readLabelData(labels: Readonly<Record<string, string>>, harnesses: ReadonlySet<string>): Outcome<DiscoveryData, LabelFault>` (M2-S8-T07)
  - `HARNESS_NAMES` in `src/controller/lifecycle/adoption.ts`: `const HARNESS_NAMES: ReadonlySet<string>` (M2-S8-T08)
  - `limitedProject` in `src/controller/lifecycle/adoption.ts`: `limitedProject(data: DiscoveryData, hostId: string): ProjectRecord` (M2-S8-T08)
  - `updateWorkspace` in `src/controller/lifecycle/transitions.ts`: `updateWorkspace(store: Store, workspaceId: string, change: (old: WorkspaceRecord) => Omit<WorkspaceRecord, "state">): Promise<Outcome<true, "absent" | "not_saved">>` (M2-S7-T02)
  - `makeMirror` in `src/controller/git-flow/mirror.ts`: `makeMirror(clock: Clock, mirror: string, source: string, signal?: AbortSignal): Promise<Outcome<true, GitRefusal>>` (M1-S5-T02)
  - `keepBase` in `src/controller/git-flow/workspace-refs.ts`: `keepBase(clock: Clock, mirror: string, workspaceId: string, commit: string): Promise<Outcome<true, GitRefusal | "base_is_different">>` (M1-S5-T10)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `takeOver` in `src/controller/store/takeover.ts`: `takeOver(deps: LifecycleDeps, command: TakeoverCommand): Promise<Outcome<{ earlierOwner: string | null }, "owner_changed" | "not_adopted" | "no_workspace">>` (M2-S9-T06)
  - `firstContact` in `src/controller/lifecycle/after-takeover.ts`: `firstContact(deps: LifecycleDeps, workspaceId: string, hello: HelloAnswer, name?: string): Promise<Outcome<{ agent: "running" | "none" }, string>>` (M2-S8-T09)
  - `makeError` in `src/shared/errors/error-message.ts`: `makeError(input: Omit<ErrorBody, "cause"> & { cause: ErrorCause }): ErrorBody` (M0-S4-T06)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** A controller without its records gets a usable workspace and project after the takeover, with no permission that the host data gives.

**Steps**
1. In `recovery.ts`, export the pure function `publicationAfterRecovery`. Only `deny` gives `deny`; each other value gives `ask` (STO-54). Use it in `limitedProject` of `adoption.ts`, in the place of its own rule.
2. Export `recoverRecords`. `takeOver` calls it after the write of the ownership record and before `firstContact`. Read the labels of the main container with `inspect`, and check them with `readLabelData`. Write the branch, the base commit, the harness and the role into the workspace record. An absent container or a fault keeps the record and gives `label_data`.
3. The project has its record from the adoption. If the directory `controllerFiles(deps.dirs).mirror(projectId)` is absent, make it with `makeMirror(deps.clock, mirror, source)`, else call `refresher.refresh(projectId)`. Then call `keepBase(deps.clock, mirror, workspaceId, baseCommit)`.
4. If the origin gives no answer, keep the ownership and the records, and raise the problem `project:<projectId>` with `makeError`, the code `origin-no-answer` and the cause. The next refresh tries again. `takeOver` gives `success` with each result of `recoverRecords`.
5. A project record that was there before the adoption stays without a change, also its publication setting.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-39: the records come back from the host` | `src/controller/store/recovery.test.ts` | A bench without a store adopts and takes over a workspace of a first bench. The name, the branch, the base commit, the harness, the source address and the main branch are equal to those of the first store. |
| `STO-54: the publication setting after a recovery` | same | `allow`, `ask`, `deny`, `undefined` and `x` give `ask`, `ask`, `deny`, `ask` and `ask`. |
| `STO-41: an adoption changes no ownership` | same | After an adoption without a takeover, the owner file has the same bytes, and `received()` is empty. |
| `STO-39: an origin without an answer keeps the workspace` | same | The directory of the origin is absent. `takeOver` gives `success`, the owner is the new controller, and `problems.present()` has the key `project:<id>`. |
| `STO-39 LFC-41 LFC-50: a real workspace continues after a lost store` | `tests/e2e/ownership.test.ts` | The test deletes the store. After adoption and takeover, the test agent has the same process identifier. In a second workspace without an agent terminal, no process `test-agent.sh` runs before `startWorkspace`, and one runs after it. |
| `STO-39 CMP-35: the name of the supervisor is used` | same | The test sent `rename` with `shop-fix` before the loss. After the takeover, the record has the name `shop-fix`. |

**Acceptance**

```sh
bun test src/controller/store/recovery.test.ts
bun test tests/e2e/ownership.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `publicationAfterRecovery` is the only code that reads the publication setting of label data.

### M2-S9-T10 Take a legacy workspace with a record

- Size: medium
- Depends on: M2-S9-T08b
- Implements: STO-40, DAT-24
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery", last paragraph
- Files: change `src/shared/records/lifecycle-data.ts`; change `src/controller/lifecycle/create-workspace.ts`; create `src/controller/lifecycle/legacy-owner.ts`; create `src/controller/lifecycle/legacy-owner.test.ts`; change `src/controller/lifecycle/host-events.ts`
- Gives:
  - `LifecycleData` in `src/shared/records/lifecycle-data.ts`: `type LifecycleData = { taskPrompt: string; attempt: number; adopted: boolean; made?: true; promptTyped: boolean; stopCause?: StopCause; pendingExplanation?: string; setup?: SetupMark; setupNotice?: string; agentOp?: string; images?: { workspace: string; helper: string }; mainEnd?: MainEnd }`
  - `claimLegacyWorkspace` in `src/controller/lifecycle/legacy-owner.ts`: `claimLegacyWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ claimed: boolean }>>`
- Uses:
  - `LifecycleData` in `src/shared/records/lifecycle-data.ts`: `type LifecycleData = { taskPrompt: string; attempt: number; adopted: boolean; promptTyped: boolean; stopCause?: StopCause; pendingExplanation?: string; setup?: SetupMark; setupNotice?: string; agentOp?: string; images?: { workspace: string; helper: string }; mainEnd?: MainEnd }` (M2-S7-T10)
  - `makeWorkspaceRecord` in `src/controller/lifecycle/create-workspace.ts`: `makeWorkspaceRecord(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<CreatedStart, string>>` (M2-S7-T02b)
  - `ownerPlace` in `src/controller/lifecycle/owner-place.ts`: `ownerPlace(deps: LifecycleDeps, workspaceId: string): Outcome<OwnerPlace, string>` (M2-S9-T02c)
  - `readOwnership` in `src/controller/store/ownership-record.ts`: `readOwnership(place: OwnerPlace): Promise<Outcome<Found<OwnershipRecord>>>` (M2-S9-T01)
  - `writeOwnership` in `src/controller/store/ownership-record.ts`: `writeOwnership(place: OwnerPlace, owner: { controllerId: string; controllerName: string; changedAt: number }, expected: number | "absent"): Promise<Outcome<{ revision: number }, "changed">>` (M2-S9-T01)
  - `ownIdentity` in `src/controller/store/controller-identity.ts`: `ownIdentity(store: Store): { controllerId: string; controllerName: string }` (M2-S9-T02)
  - `ownershipLost` in `src/controller/lifecycle/lost-ownership.ts`: `ownershipLost(deps: LifecycleDeps, workspaceId: string, owner: { controllerId: string; controllerName: string } | null): Promise<void>` (M2-S9-T08b)
  - `connectLifecycle` in `src/controller/lifecycle/host-events.ts`: `connectLifecycle(deps: LifecycleDeps, continueRemoval?: ContinueRemoval): { reconcile: ReconcileHost; settled(): Promise<void>; stop(): void }` (M2-S8-T05)
  - `reconcileHost` in `src/controller/lifecycle/reconcile.ts`: `reconcileHost(deps: LifecycleDeps, hostId: string, containers: readonly ContainerData[], continueRemoval: ContinueRemoval): Promise<void>` (M2-S8-T05)
  - `stopWorkspace` in `src/controller/lifecycle/stop.ts`: `stopWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "stopped" }, string>>` (M2-S8-T01)
  - `setBenchOwner` in `src/testing/lifecycle-bench.ts`: `setBenchOwner(bench: LifecycleBench, workspaceId: string, owner: { controllerId: string; controllerName: string } | "absent" | "no_answer"): Promise<void>` (M2-S9-T02c)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** A workspace without an ownership record gets this controller as its owner only if the controller made the record itself.

**Steps**
1. Add `made` to `LifecycleData`. `makeWorkspaceRecord` writes `made: true`, and the adoption does not write it. The value never changes, also not after a takeover. A record without it counts as adopted at some time.
2. In `legacy-owner.ts`, export `claimLegacyWorkspace`. It claims only if `readOwnership` gave `success` with `found: false`, `made` is `true`, `adopted` is `false`, and the mark is not `none`. It writes the record with `expected: "absent"`. In each other case, it gives `claimed: false` and writes nothing.
3. A `failure` and an `unknown` of the read give this result and no write. `changed` of the write means that a different controller was faster: read the record and call `ownershipLost` with its owner.
4. `reconcile` of `connectLifecycle` calls it before `reconcileHost`, for each workspace of the host with `made: true`, one time for each time the host becomes `online`.
5. If the main container has no mount at `/mindhead/owner`, it keeps running, and its supervisor refuses each request. Raise the problem `owner-mount:<workspaceId>` with an error value in the form of `ownershipLost`: the code `not-owner`, the outcome `failure` and the next step `Start the workspace again.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-40: a record that the controller made gives the ownership` | `src/controller/lifecycle/legacy-owner.test.ts` | `setBenchOwner(..., "absent")`. After `reconcile`, `readOwnership` gives the own identifier and the revision 1. |
| `STO-40: an adopted record gives no ownership` | same | The store has no record at first. After the adoption, two calls of `reconcile` and a new bench on the same directory, `readOwnership` gives `found: false`. |
| `STO-40: a read without an answer gives no ownership` | same | With `no_answer`, the result is `unknown`, and `engine.calls()` has no write script. |
| `STO-40 DAT-24: a container with labels made by hand is not controlled` | same | A managed container with correct labels and no ownership record. After its adoption, `stopWorkspace` gives `failure` with `adopted`, and the container runs. |
| `DAT-24: a claim needs more than a label` | same | The local record has no `made`, `adopted` is `false`, and the owner is absent. `claimed` is `false`, and `stopWorkspace` gives `failure` with `no_record`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/legacy-owner.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The conditions of step 2 are in one `if`, with `// STO-40`.

**Common mistakes.** Do not take `found: false` from a read that failed.

### M2-S9-T11 Show the owner of a workspace

- Size: small
- Depends on: M2-S9-T05
- Implements: STO-34
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery"
- Files: change `src/controller/lifecycle/workspace-view.ts`; change `src/controller/lifecycle/workspace-view.test.ts`; change `src/controller/lifecycle/host-events.ts`
- Gives:
  - `WorkspaceView` in `src/controller/lifecycle/workspace-view.ts`: `type WorkspaceView = { workspaceId: string; name: string; hostId: string; projectId: string; shown: ShownState; explanation: string | null; mainEnd: MainEnd | null; owner: Outcome<{ controllerId: string; controllerName: string } | null>; own: boolean }`
  - `OwnerReadings` in `src/controller/lifecycle/workspace-view.ts`: `class OwnerReadings { read(deps: LifecycleDeps, workspaceId: string): Promise<void>; get(workspaceId: string): Outcome<{ controllerId: string; controllerName: string } | null> }`
  - `readWorkspaceViews` in `src/controller/lifecycle/workspace-view.ts`: `readWorkspaceViews(deps: LifecycleDeps, lists: ReadonlyMap<string, { containers: Known<ContainerData[]>; lastAnswerAt: number | null }>, owners: OwnerReadings): WorkspaceView[]`
  - `ownerReadingsOf` in `src/controller/lifecycle/workspace-view.ts`: `ownerReadingsOf(deps: LifecycleDeps): OwnerReadings`
- Uses:
  - `WorkspaceView` in `src/controller/lifecycle/workspace-view.ts`: `type WorkspaceView = { workspaceId: string; name: string; hostId: string; projectId: string; shown: ShownState; explanation: string | null; mainEnd: MainEnd | null }` (M2-S7-T14)
  - `readWorkspaceViews` in `src/controller/lifecycle/workspace-view.ts`: `readWorkspaceViews(deps: LifecycleDeps, lists: ReadonlyMap<string, { containers: Known<ContainerData[]>; lastAnswerAt: number | null }>): WorkspaceView[]` (M2-S7-T14)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `ownerPlace` in `src/controller/lifecycle/owner-place.ts`: `ownerPlace(deps: LifecycleDeps, workspaceId: string): Outcome<OwnerPlace, string>` (M2-S9-T02c)
  - `readOwnership` in `src/controller/store/ownership-record.ts`: `readOwnership(place: OwnerPlace): Promise<Outcome<Found<OwnershipRecord>>>` (M2-S9-T01)
  - `ownIdentity` in `src/controller/store/controller-identity.ts`: `ownIdentity(store: Store): { controllerId: string; controllerName: string }` (M2-S9-T02)
  - `connectLifecycle` in `src/controller/lifecycle/host-events.ts`: `connectLifecycle(deps: LifecycleDeps, continueRemoval?: ContinueRemoval): { reconcile: ReconcileHost; settled(): Promise<void>; stop(): void }` (M2-S8-T05)
  - `adoptWorkspaces` in `src/controller/lifecycle/adoption.ts`: `adoptWorkspaces(deps: LifecycleDeps, hostId: string, containers: readonly ContainerData[]): Promise<void>` (M2-S8-T08)
  - `setBenchOwner` in `src/testing/lifecycle-bench.ts`: `setBenchOwner(bench: LifecycleBench, workspaceId: string, owner: { controllerId: string; controllerName: string } | "absent" | "no_answer"): Promise<void>` (M2-S9-T02c)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** The data for each client has the name, the host and the owner of each workspace that this controller does not own.

**Steps**
1. In `workspace-view.ts`, export `OwnerReadings`. `read` calls `readOwnership` and keeps the answer in memory. `found: false` is kept as `success(null)`. `get` without a reading gives `unknown("no_answer", "The owner was not read since the start.")`.
2. Export `ownerReadingsOf`. It gives the one `OwnerReadings` of this `LifecycleDeps` and makes it at the first call. `reconcile` of `connectLifecycle` calls its `read` for each adopted workspace of the host, after `adoptWorkspaces`. A caller of `readWorkspaceViews` gets the third argument from this function.
3. Add `owner` and `own` to `WorkspaceView`. For an adopted workspace, `owner` is that of `OwnerReadings`. For another one, it is the own identity. `own` is `true` only if `owner` names the own identifier. An adopted workspace with `own: true` still needs a takeover.
4. A `failure` or an `unknown` stays so in the view, with its cause. It never becomes `null` and never the own identifier.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-34: a workspace of a different owner has its name, host and owner` | `src/controller/lifecycle/workspace-view.test.ts` | A bench without records adopts a workspace of a second identity. The view has the name, the host identifier and `owner` with the two values of this identity, and `own` is `false`. |
| `STO-34: an owner that is not known is shown as not known` | same | With `no_answer`, `owner` has the kind `unknown` and a cause that is not empty. |
| `STO-34: no ownership record is a fact` | same | With `absent`, `owner` is `success(null)`. |
| `STO-34: the views use the readings of the reconciliation` | same | After `reconcile` and `settled()` with an adopted workspace, `ownerReadingsOf(deps).get(id)` gives the owner without a further engine command. Two calls with one `deps` give the same object, and a second bench gets its own one, whose `get` gives `unknown`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/workspace-view.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The view has no default for the owner.

**Out of scope.** The texts of the clients (M3-S2 and M4-S3).

### M2-S9-T12 Take over all workspaces of one owner

- Size: small
- Depends on: M2-S9-T07, M2-S9-T09, M2-S9-T11
- Implements: STO-52, STO-53
- Read: docs/specs/controller/store.md section 4 "Ownership and recovery", paragraph "A takeover is a separate operation"
- Files: create `src/controller/store/takeover-all.ts`; create `src/controller/store/takeover-all.test.ts`
- Gives:
  - `planTakeoverAll` in `src/controller/store/takeover-all.ts`: `planTakeoverAll(deps: LifecycleDeps, views: readonly WorkspaceView[], controllerId: string): Promise<{ plans: TakeoverPlan[]; notKnown: { workspaceId?: string; hostId: string; cause: string }[] }>`
  - `takeOverAll` in `src/controller/store/takeover-all.ts`: `takeOverAll(deps: LifecycleDeps, plans: readonly TakeoverPlan[]): Promise<{ workspaceId: string; result: Outcome<{ earlierOwner: string | null }, string> }[]>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `WorkspaceView` in `src/controller/lifecycle/workspace-view.ts`: `type WorkspaceView = { workspaceId: string; name: string; hostId: string; projectId: string; shown: ShownState; explanation: string | null; mainEnd: MainEnd | null; owner: Outcome<{ controllerId: string; controllerName: string } | null>; own: boolean }` (M2-S9-T11)
  - `TakeoverPlan` in `src/controller/store/takeover.ts`: `type TakeoverPlan = { workspaceId: string; owner: { controllerId: string; controllerName: string } | null; expected: TakeoverCommand["expected"]; ownerConnected: Outcome<boolean>; effect: string }` (M2-S9-T07)
  - `planTakeover` in `src/controller/store/takeover.ts`: `planTakeover(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<TakeoverPlan, string>>` (M2-S9-T07)
  - `takeOver` in `src/controller/store/takeover.ts`: `takeOver(deps: LifecycleDeps, command: TakeoverCommand): Promise<Outcome<{ earlierOwner: string | null }, "owner_changed" | "not_adopted" | "no_workspace">>` (M2-S9-T06)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `setBenchOwner` in `src/testing/lifecycle-bench.ts`: `setBenchOwner(bench: LifecycleBench, workspaceId: string, owner: { controllerId: string; controllerName: string } | "absent" | "no_answer"): Promise<void>` (M2-S9-T02c)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** One command of a person takes over each workspace of an owner on all hosts, with one result for each of them.

**Steps**
1. In `takeover-all.ts`, export `planTakeoverAll`. It takes each adopted workspace of `views` whose `owner` is `controllerId`, also the own identifier, and calls `planTakeover` for it.
2. The second list of the result has one entry for each host of the store that is not online, one for each workspace whose `owner` is `unknown`, and one for each plan that is not a `success`. The answer never says that such a host has no workspace.
3. Export `takeOverAll`. It has one entry for each plan, in the same sequence, and calls `takeOver` with a new operation identifier and `expected` of the plan. Run at most 4 takeovers at the same time (addition to the specification). A `failure` or an `unknown` of one does not stop the others (STO-53).
4. A repeat of the command after an interruption makes new plans. A workspace that this controller already controls is not in them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-52: one command takes all workspaces of an owner` | `src/controller/store/takeover-all.test.ts` | Three workspaces of the owner `b` on two hosts, and one of `c`. After the command, the owner files of the three name the own identifier, and that of the fourth has the same bytes. |
| `STO-53: one failure does not stop the others` | same | The owner of the second workspace changes after the plan. The results are `success`, `failure` with `owner_changed`, and `success`. |
| `STO-52: a host without an answer is named` | same | `hostOf` gives `host_not_online` for one host. `notKnown` has its identifier and a cause that is not empty. |
| `STO-52: the own identifier after a lost store` | same | The controller has only adopted records whose owner is its own identifier. After the command, `adopted` is `false` for all of them. |

**Acceptance**

```sh
bun test src/controller/store/takeover-all.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `takeOverAll` calls `takeOver` and has no write of its own.

**Out of scope.** The commands `mindhead takeover` and `mindhead takeover --owner` (M5-S3).

### M2-S9-T13 Add the demonstration of the takeover

- Size: small
- Depends on: M2-S9-T03, M2-S9-T10, M2-S9-T12
- Implements: none
- Secondary: CMP-36
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s9.ts`; change `src/controller/lifecycle/host-events.test.ts`
- Gives: none
- Uses:
  - `openDemoController` in `scripts/dev/demo-controller.ts`: `openDemoController(options: { home: string; agent: AgentCommands }): Promise<Controller & { lifecycle: LifecycleDeps }>` (M2-S7-T15b)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `stopWorkspace` in `src/controller/lifecycle/stop.ts`: `stopWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "stopped" }, string>>` (M2-S8-T01)
  - `connectLifecycle` in `src/controller/lifecycle/host-events.ts`: `connectLifecycle(deps: LifecycleDeps, continueRemoval?: ContinueRemoval): { reconcile: ReconcileHost; settled(): Promise<void>; stop(): void }` (M2-S8-T05)
  - `planTakeover` in `src/controller/store/takeover.ts`: `planTakeover(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<TakeoverPlan, string>>` (M2-S9-T07)
  - `planTakeoverAll` in `src/controller/store/takeover-all.ts`: `planTakeoverAll(deps: LifecycleDeps, views: readonly WorkspaceView[], controllerId: string): Promise<{ plans: TakeoverPlan[]; notKnown: { workspaceId?: string; hostId: string; cause: string }[] }>` (M2-S9-T12)
  - `takeOverAll` in `src/controller/store/takeover-all.ts`: `takeOverAll(deps: LifecycleDeps, plans: readonly TakeoverPlan[]): Promise<{ workspaceId: string; result: Outcome<{ earlierOwner: string | null }, string> }[]>` (M2-S9-T12)
  - `readWorkspaceViews` in `src/controller/lifecycle/workspace-view.ts`: `readWorkspaceViews(deps: LifecycleDeps, lists: ReadonlyMap<string, { containers: Known<ContainerData[]>; lastAnswerAt: number | null }>, owners: OwnerReadings): WorkspaceView[]` (M2-S9-T11)
  - `setBenchOwner` in `src/testing/lifecycle-bench.ts`: `setBenchOwner(bench: LifecycleBench, workspaceId: string, owner: { controllerId: string; controllerName: string } | "absent" | "no_answer"): Promise<void>` (M2-S9-T02c)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `takeOver` in `src/controller/store/takeover.ts`: `takeOver(deps: LifecycleDeps, command: TakeoverCommand): Promise<Outcome<{ earlierOwner: string | null }, "owner_changed" | "not_adopted" | "no_workspace">>` (M2-S9-T06)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)

**Goal.** One script shows the deliveries of the sprint with two controllers on one engine.

**Steps**
1. In `host-events.test.ts`, add the test for two owners on one host.
2. Create `demo-m2-s9.ts` with two controllers A and B, each with a temporary `MINDHEAD_HOME`, on one engine. Step 1 makes two workspaces with A and prints their ownership records. Step 2 tries to change a record from the main container and prints the error.
3. Step 3 lets B adopt the two workspaces, requests a stop from B, and prints the refusal. Step 4 prints the plan of B for the first workspace with `has a link to it now`, does the takeover, and prints the new owner and the unchanged process identifier of the agent.
4. Step 5 prints the one problem of A about the lost workspace, and that the link of A is closed. After it, B takes over the second workspace.
5. Step 6 deletes the store of B, starts B again, prints the same controller identifier, and takes over all workspaces of this identifier with `takeOverAll`. It prints two results.
6. Print `STEP <n> OK: <text>` for each step and `M2-S9 DEMO PASSED` at the end. Exit with 1 at the first step that fails. Remove all engine objects in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-36: the controller connects only to its own workspaces on a shared host` | `src/controller/lifecycle/host-events.test.ts` | The host has a `running`, an archived and a `stopped` workspace of the own identifier, and the same three of a different one. After `reconcile` and `settled()`, `received()` has one `hello`, that of the own `running` workspace. |

**Acceptance**

```sh
bun test src/controller/lifecycle/host-events.test.ts
bun scripts/dev/demo-m2-s9.ts
bun run trace M2-S9
bun run check
```

Expected: `4 pass`, `0 fail`; six lines that start with `STEP 1 OK` to `STEP 6 OK` and the last line `M2-S9 DEMO PASSED`; `0 requirements without a test`; exit code 0.

**Done when**
- [ ] The script leaves no container, volume or network of A and B.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| STO-33 | A removal from a controller that is not the owner changes nothing. | M3-S16 |
| STO-34 | `mindhead ls` shows the name, the host and the owner. | M3-S15 |
| STO-34 | The window shows the name, the host and the owner. | M4-S12 |
| STO-35 | Each method that a later sprint adds is refused for a controller that is not the owner. | M6-S8b |
| STO-36 | A real agent command goes only to the owner. | M5-S12 |
| STO-48 | The window shows the link of the owner before the confirmation of a takeover. | M4-S12 |
| STO-51 | The person sees the message in the needs list one time. | M4-S13 |
| STO-56 | The two repairs that the message names exist as commands. | M6-S8b |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S9
```

Expected: each command exits with 0; the end-to-end suite reports `0 fail`; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s9.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 3 shows a refusal with the owner. Step 6 shows two results of one command. The last line is `M2-S9 DEMO PASSED`.
