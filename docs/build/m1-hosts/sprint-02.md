# M1-S2 Local host

Milestone: M1 hosts
Sprint: M1-S2
Depends on: M1-S1
Requirements: ENG 24-31, 37; HST 1-22, 41-48, 51-53, 56-57; INS 11-13
Specifications: docs/specs/hosts/engine-results.md, docs/specs/hosts/hosts.md, docs/specs/product/installation.md
Tasks: 17
New dependencies: none

## Goal

The controller has the local host in its store, examines it, selects its engine and checks it every 45 seconds.
Each value of a host that the controller could not read is shown as not known with its cause.
A function decides from these values if a workspace can start on the host.

## Prerequisites

M1-S1 is done.

```sh
bun run check
bun run test:e2e
```

Expected: exit code 0 for each command.

## Deliveries

- D1: A person can add the local host through the controller function, and the store keeps it (M1-S2-T01, M1-S2-T07, M1-S2-T08).
- D2: The examination reports the engine kind, version and mode, and refuses an engine below its minimum version, HST-10 to HST-15 (M1-S2-T02, M1-S2-T03, M1-S2-T04, M1-S2-T05, M1-S2-T12).
- D3: The host has the states of HST-45 to HST-48, and a failed read never changes a state to a fact, ENG-24 to ENG-28 and ENG-37 (M1-S2-T09, M1-S2-T10, M1-S2-T14).
- D4: The first start reports each engine program as found, absent or not known, INS-11 to INS-13 (M1-S2-T15, M1-S2-T15b).
- D5: The load values of the host are read and shown with their time, HST-41 to HST-44 (M1-S2-T11, M1-S2-T12, M1-S2-T13).
- D6: Two names for one engine are found through the host mark, HST-51 to HST-53 (M1-S2-T06, M1-S2-T12).

## Tasks

### M1-S2-T01 Keep the local host in the store

- Size: medium
- Depends on: none
- Implements: HST-1
- Read: docs/specs/hosts/hosts.md section 4.1
- Files: create `src/controller/hosts/host-records.ts`; create `src/controller/hosts/host-records.test.ts`
- Gives:
  - `HostRecords` in `src/controller/hosts/host-records.ts`: `interface HostRecords { list(): HostRecord[]; get(id: string): Found<HostRecord>; add(record: Omit<HostRecord, "id">): HostResult<HostRecord>; update(id: string, change: (old: HostRecord) => HostRecord, options?: { requested: boolean }): HostResult<HostRecord>; remove(id: string): HostResult<true> }`
  - `HostResult` in `src/controller/hosts/host-records.ts`: `type HostResult<T> = Promise<Outcome<T, HostStoreRefusal>>`
  - `HostStoreRefusal` in `src/controller/hosts/host-records.ts`: `type HostStoreRefusal = StoreRefusal | "local_host" | "absent" | "in_use" | "name_in_use" | "no_free_identifier"`
  - `openHostRecords` in `src/controller/hosts/host-records.ts`: `openHostRecords(store: Store, ids: IdSource): HostRecords`
  - `LOCAL_HOST_ID` in `src/controller/hosts/host-records.ts`: `const LOCAL_HOST_ID = "local"`
  - `ensureLocalHost` in `src/controller/hosts/host-records.ts`: `ensureLocalHost(store: Store): Promise<Outcome<HostRecord, StoreRefusal>>`
  - `DEFAULT_MAX_WORKSPACES` in `src/controller/hosts/host-records.ts`: `const DEFAULT_MAX_WORKSPACES = 20`
- Uses:
  - `HostRecord` in `src/shared/records/hosts.ts`: `type HostRecord = { id: string; name: string; ssh?: { target: string; port?: number; identityFile?: string }; engine?: "podman" | "docker"; logins: boolean; maxWorkspaces: number; mark?: string; lastGoodCheck?: number }` (M0-S3-T02)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `createHostRecord` in `src/controller/data-model/create.ts`: `createHostRecord(store: Store, ids: IdSource, record: Omit<HostRecord, "id">): Promise<Outcome<HostRecord, StoreRefusal | "name_in_use" | "no_free_identifier">>` (M0-S3-T03)
  - `removeHostRecords` in `src/controller/data-model/remove-others.ts`: `removeHostRecords(store: Store, hostId: string): Promise<Outcome<Committed, StoreRefusal | "absent" | "in_use">>` (M0-S3-T09b)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `StoreRefusal` in `src/controller/store/store.ts`: `type StoreRefusal = "invalid" | "not_writable" | "write_timeout" | "bad_record"` (M0-S2-T01b)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** Each controller has the record of the local host from its first start, and one module gives all other code the host records.

**Steps**
1. Export `LOCAL_HOST_ID = "local"` and `DEFAULT_MAX_WORKSPACES = 20 // PRF-28, L-14`.
2. Export `HostRecords` and `openHostRecords`. `list` and `get` read the store with `hostKind`. This file is the only file of `src/controller/hosts/` that uses `hostKind`.
3. `add` calls `createHostRecord`, which makes the identifier and compares the name.
4. `update` reads the record, calls `change` and puts the result, all in one `transact` with the given `options`. The change must keep `id`: a different one is a `Bug`. An absent host gives `failure("absent", "there is no host <id>")`.
5. `remove` calls `removeHostRecords`. `remove(LOCAL_HOST_ID)` gives `failure("local_host", "this machine cannot be removed")` and changes nothing.
6. Export `ensureLocalHost`. In one `transact`, it adds the host `local` with the name `This machine`, `logins: true`, the default maximum, no `ssh` and no `engine`, if the record is absent. If the record is there, it changes nothing. If a different host has the name `This machine`, use `This machine-2`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-1: an empty store gets the local host` | `src/controller/hosts/host-records.test.ts` | After `ensureLocalHost` on a new store, `list()` has one record with the identifier `local` and the name `This machine`. A second call adds nothing. |
| `HST-1: the local host cannot be removed` | same | `remove("local")` gives `failure` with `local_host`, and the record is there after the store is closed and opened again. |
| `HST-1: a new name of the local host stays` | same | After `update("local", (old) => ({ ...old, name: "desk" }))`, `ensureLocalHost` gives the record with the name `desk`. |

**Acceptance**

```sh
bun test src/controller/hosts/host-records.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `HostRecords` has no function that returns `null` or `undefined`.
- [ ] Each write goes through the `transact` of the store.

**Out of scope.** The rules for a new host (M1-S2-T07).

### M1-S2-T02 Read the data of an engine

- Size: medium
- Depends on: M1-S2-T01
- Implements: HST-20
- Secondary: HST-16, HST-17, ENG-5, DAT-32
- Read: docs/specs/hosts/hosts.md section 4.3 with table 1
- Files: create `src/shared/known.ts`; create `src/shared/known.test.ts`; create `src/controller/hosts/engine-facts.ts`; create `src/controller/hosts/engine-facts.test.ts`; create `tests/e2e/hosts.test.ts`
- Gives:
  - `Known` in `src/shared/known.ts`: `type Known<T> = { known: true; value: T; at: number } | { known: false; cause: string }`
  - `known` in `src/shared/known.ts`: `known<T>(value: T, at: number): Known<T>`
  - `notKnown` in `src/shared/known.ts`: `notKnown(cause: string): Known<never>`
  - `EngineFacts` in `src/controller/hosts/engine-facts.ts`: `type EngineFacts = { kind: "podman" | "docker"; version: Known<string>; rootless: Known<boolean>; userNamespace: Known<boolean>; seccomp: Known<boolean>; apparmor: Known<boolean>; selinux: Known<boolean>; volumeLocation: Known<string>; remoteClient: Known<boolean> }`
  - `readEngineFacts` in `src/controller/hosts/engine-facts.ts`: `readEngineFacts(engine: EngineAccess): Promise<Outcome<EngineFacts, EngineRefusal>>`
- Uses:
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `parseJsonOutput` in `src/controller/engine-results/engine.ts`: `parseJsonOutput<T>(output: CommandOutput, schema: z.ZodType<T>): Outcome<T, never>` (M1-S1-T07)
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The controller reads the version, the mode and the security functions of Podman and of Docker into one type, with "not known" for each value that is absent.

**Steps**
1. In `known.ts`, export `Known` and the makers `known` and `notKnown`. `at` is the time of the read from the `Clock`.
2. In `engine-facts.ts`, export `ENGINE_EXAMINATION_LIMIT_MS = 30000 // HST-20` and `EngineFacts`.
3. Export `readEngineFacts`. It calls `readEngine` with `info --format json` and this limit, and parses the answer with `parseJsonOutput`. A `failure` or an `unknown` goes back unchanged. The answer absent is `unknown("bad_answer", CAUSE_TEXT.bad_answer)`.
4. For Podman: `version.Version`, `host.security.rootless`, `host.security.seccompEnabled`, `host.security.apparmorEnabled`, `host.security.selinuxEnabled`, `store.volumePath`, `host.serviceIsRemote`. The user namespace is on if `rootless` is `true`.
5. For Docker: `ServerVersion`, and `SecurityOptions`, a list of texts such as `name=seccomp,profile=builtin`. `rootless`, `seccomp`, `apparmor` and `selinux` are `true` if the list has the same name. `userNamespace` is `true` if the list has `userns` or `rootless`. The volume location is `DockerRootDir`.
6. A field that is absent or has the wrong type gives `notKnown("the engine did not give <field>")`. A list `SecurityOptions` that is absent makes each of its five facts not known, not `false`.
7. If the Docker answer has a list `ServerErrors` that is not empty, give `unknown("no_engine_service", CAUSE_TEXT.no_engine_service, <the texts>)`, also with exit code 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-20: the read of an engine ends after 30 seconds` | `src/controller/hosts/engine-facts.test.ts` | A fake engine that hangs gives `unknown` with `timeout` at 30000 ms of the `TestClock`, and is open at 29999 ms. |
| `HST-16: Podman and Docker answers give the same facts` | same | An answer in the form of step 4 with Podman `5.4.0` and one in the form of step 5 with Docker `28.0.1` give these versions, `rootless` and `seccomp` `true`, `apparmor` `false`, and the volume location of the answer. |
| `HST-17: a field that is absent is not known` | same | Without `seccompEnabled`, and without `SecurityOptions`, the facts are `known: false` with the cause `the engine did not give host.security.seccompEnabled`, or `the engine did not give SecurityOptions` for its five facts. |
| `ENG-5: a Docker program without its service gives no facts` | same | Exit code 0 with `ServerErrors` gives `unknown` with `no_engine_service`. |
| `HST-16: the real engine gives its facts` | `tests/e2e/hosts.test.ts` | On the test target, `version` equals the output of `podman version --format '{{.Client.Version}}'`, `rootless` and `seccomp` are `true`, and `volumeLocation` is a directory that exists. |
| `DAT-32: a value has the time of its read` | `src/shared/known.test.ts` | `known(5, 1000)` has `value` 5 and `at` 1000. `notKnown("x")` has no field `value`. |

**Acceptance**

```sh
bun test src/controller/hosts/engine-facts.test.ts src/shared/known.test.ts
bun test tests/e2e/hosts.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `Known<T>` has no maker that takes a default value.
- [ ] The schema of each engine answer is a `zod` schema whose fields can all be absent.

**Common mistakes.** Do not write `?? false` for an absent field. This is the fault that HST-17 forbids.

### M1-S2-T03 Read the facts of the operating system

- Size: medium
- Depends on: M1-S2-T02
- Implements: HST-16, HST-17, HST-19
- Read: docs/specs/hosts/hosts.md section 4.3 with table 1
- Files: create `src/controller/hosts/system-facts.ts`; create `src/controller/hosts/system-facts.test.ts`; change `tests/e2e/hosts.test.ts`
- Gives:
  - `DeviceMode` in `src/controller/hosts/system-facts.ts`: `type DeviceMode = "open" | "closed" | "absent"`
  - `SystemFacts` in `src/controller/hosts/system-facts.ts`: `type SystemFacts = { maxUserNamespaces: Known<number>; tunDevice: Known<DeviceMode>; fuseDevice: Known<DeviceMode>; kernelSeccomp: Known<boolean>; endsProcessesAtLogout: Known<boolean>; appArmorRestrictsUserNamespaces: Known<"yes" | "no" | "no_such_setting"> } // and five more`
  - `parseSystemFacts` in `src/controller/hosts/system-facts.ts`: `parseSystemFacts(text: string, at: number): SystemFacts`
  - `readSystemFacts` in `src/controller/hosts/system-facts.ts`: `readSystemFacts(route: HostRoute, clock: Clock): Promise<Outcome<SystemFacts, never>>`
- Uses:
  - `Known` in `src/shared/known.ts`: `type Known<T> = { known: true; value: T; at: number } | { known: false; cause: string }` (M1-S2-T02)
  - `known` in `src/shared/known.ts`: `known<T>(value: T, at: number): Known<T>` (M1-S2-T02)
  - `notKnown` in `src/shared/known.ts`: `notKnown(cause: string): Known<never>` (M1-S2-T02)
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = { kind: "local"; env?: Readonly<Record<string, string>> } | { kind: "shell"; prefix: readonly string[]; env?: Readonly<Record<string, string>> }` (M1-S1-T04)
  - `readHostProgram` in `src/controller/engine-results/engine.ts`: `readHostProgram(route: HostRoute, clock: Clock, argv: readonly string[], timeLimitMs: number): Promise<Outcome<CommandOutput, never>>` (M1-S1-T07)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** One small shell command reads the facts of the machine, and an absent, empty or refused value is not known.

**Steps**
1. Export `SYSTEM_READ_LIMIT_MS = 25000 // HST-19`, `DeviceMode` and `SystemFacts`. The five facts that `Gives` does not show are `processor` (`"x86_64" | "arm64"`), `processors` (a number), `memoryBytes` (a number), `system` (a text) and `podmanAppArmorProfile` (a Boolean), each as a `Known` value.
2. Export the constant `SYSTEM_READ_SCRIPT`, a text for `sh -c` that prints one line `<name>=<value>` for each fact. An error of one read prints `<name>=` and the script continues. Send all error output to `/dev/null`.
3. Use these reads: `uname -m`; `getconf _NPROCESSORS_ONLN`; `MemTotal` of `/proc/meminfo`; `ID` and `VERSION_ID` of `/etc/os-release`; `/proc/sys/user/max_user_namespaces`; `/proc/sys/kernel/apparmor_restrict_unprivileged_userns`; `/etc/apparmor.d/podman`; `stat -L -c %a` of `/dev/net/tun` and `/dev/fuse`; `errno` in `/proc/sys/kernel/seccomp/actions_avail`.
4. For a file that can be absent, the script first examines its directory. If the directory is readable and the file is not in it, it prints `absent`. If the directory is not readable, it prints an empty value.
5. For the logout: without the directory `/run/systemd/system`, print `no`. With it, print `no` or `yes` from `loginctl show-user "$(id -un)" --property=Linger --value` (`yes` for linger means that processes stay). Each other answer prints an empty value.
6. Export the pure function `parseSystemFacts`. A device is `open` if its mode gives read and write to all accounts. An absent line, an empty value and a value of the wrong form give `notKnown("the host did not give <name>")`.
7. Export `readSystemFacts`. It calls `readHostProgram(route, clock, ["sh", "-c", SYSTEM_READ_SCRIPT], SYSTEM_READ_LIMIT_MS)` and gives its output to `parseSystemFacts`. An `unknown` goes back unchanged.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-17: an error and an empty text give not known` | `src/controller/hosts/system-facts.test.ts` | A text without the line of `/dev/fuse` and with an empty `max_user_namespaces` gives `known: false` for these two facts and `known: true` for the others. |
| `HST-17: an absent device is a fact and an unreadable one is not` | same | `absent` gives `known: true` with the value `absent`. The mode `666` gives `open`, the mode `600` gives `closed`. |
| `HST-19: the read of the operating system ends after 25 seconds` | same | With the shell route and a prefix that hangs, the result is `unknown` with `timeout` at 25000 ms of the `TestClock`. |
| `HST-16: the script reads each fact of this machine` | `tests/e2e/hosts.test.ts` | On the test target, `processors` equals the output of `nproc`, `memoryBytes` is `MemTotal` of `/proc/meminfo` times 1024, `kernelSeccomp` is `true`, and the two devices agree with `fs.statSync` of the test. |

**Acceptance**

```sh
bun test src/controller/hosts/system-facts.test.ts
bun test tests/e2e/hosts.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The script changes no file, and it is one constant.
- [ ] `SystemFacts` and `EngineFacts` together have each row of table 1, except the host mark (M1-S2-T06).

**Out of scope.** The value possible or not possible for a nested engine (HST-23 to HST-26, M2-S10) uses these facts.

### M1-S2-T04 Select the engine of a host

- Size: medium
- Depends on: M1-S2-T02
- Implements: HST-10, HST-11, HST-14
- Read: docs/specs/hosts/hosts.md section 4.4
- Files: create `src/controller/hosts/select-engine.ts`; create `src/controller/hosts/select-engine.test.ts`
- Gives:
  - `EnginePrograms` in `src/controller/hosts/select-engine.ts`: `type EnginePrograms = { podman: EngineAccess; docker: EngineAccess }`
  - `enginePrograms` in `src/controller/hosts/select-engine.ts`: `enginePrograms(route: HostRoute, clock: Clock): EnginePrograms`
  - `EngineAttempt` in `src/controller/hosts/select-engine.ts`: `type EngineAttempt = { kind: "podman" | "docker"; result: Outcome<EngineFacts, EngineRefusal> }`
  - `Selection` in `src/controller/hosts/select-engine.ts`: `type Selection = { selected: Found<EngineFacts>; attempts: EngineAttempt[] }`
  - `selectEngine` in `src/controller/hosts/select-engine.ts`: `selectEngine(programs: EnginePrograms, stored: "podman" | "docker" | undefined): Promise<Selection>`
  - `engineCauses` in `src/controller/hosts/select-engine.ts`: `engineCauses(attempts: readonly EngineAttempt[]): { engine: "Podman" | "Docker"; cause: string }[]`
- Uses:
  - `EngineFacts` in `src/controller/hosts/engine-facts.ts`: `type EngineFacts = { kind: "podman" | "docker"; version: Known<string>; rootless: Known<boolean>; userNamespace: Known<boolean>; seccomp: Known<boolean>; apparmor: Known<boolean>; selinux: Known<boolean>; volumeLocation: Known<string>; remoteClient: Known<boolean> }` (M1-S2-T02)
  - `readEngineFacts` in `src/controller/hosts/engine-facts.ts`: `readEngineFacts(engine: EngineAccess): Promise<Outcome<EngineFacts, EngineRefusal>>` (M1-S2-T02)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = { kind: "local"; env?: Readonly<Record<string, string>> } | { kind: "shell"; prefix: readonly string[]; env?: Readonly<Record<string, string>> }` (M1-S1-T04)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `ENGINE_TEXTS` in `src/testing/fake-engine/texts.ts`: `const ENGINE_TEXTS: { podman: Record<"container" | "volume" | "network" | "image" | "object", string>; docker: Record<"container" | "volume" | "network" | "image" | "object", string>; noService: string }` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** Without a selection of a person, the controller takes the first engine that answers in a fixed sequence, and keeps the cause for each engine that does not.

**Steps**
1. Export `EnginePrograms`, the two ways to call an engine on one host, and `enginePrograms`. It gives the programs `podman` and `docker` on `route`.
2. Export `EngineAttempt` and `Selection`.
3. Export `selectEngine`. It uses `readEngineFacts`. An engine answers if the result is `success`.
4. If `stored` has a value, read only that engine. `selected` is absent if it does not answer. Send no command of the other engine.
5. Else read the two engines at the same time. Take Podman if it answers and `rootless` is known and `true`. Else take Docker if it answers. Else take Podman if it answers. If `rootless` of Podman is not known, treat it as Podman with root privileges in this sequence.
6. Export `engineCauses`. It has one entry for each attempt that is not `success`. The cause is the message of the result, then `: ` and the external text if there is one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-11: the first engine of the sequence that answers is selected` | `src/controller/hosts/select-engine.test.ts` | A table of the eight combinations of rootless Podman, Docker and Podman with root privileges, with two fake engines. Each combination gives the engine of the sequence of HST-11, or none. |
| `HST-10: a selected engine is the only one that gets a command` | same | With `stored` as `docker` and two engines that answer, `calls()` of the fake Podman is empty. |
| `HST-14: each engine has its own cause` | same | Podman gives an unknown error text and Docker does not reach its service. `engineCauses` gives `Error text not known: xyz` for Podman and a text that starts with `No connection to the engine service: ` for Docker. |

**Acceptance**

```sh
bun test src/controller/hosts/select-engine.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `selectEngine` writes nothing to the store.
- [ ] A stored engine that does not answer never leads to the other engine.

### M1-S2-T05 Examine a host and store its engine

- Size: medium
- Depends on: M1-S2-T03, M1-S2-T04
- Implements: HST-12, HST-13
- Secondary: HST-17, PRD-26
- Read: docs/specs/hosts/hosts.md sections 4.3 and 4.4; docs/specs/interfaces/data-model.md section 4 "Values that the controller can read again"
- Files: create `src/controller/hosts/examination.ts`; create `src/controller/hosts/examination.test.ts`
- Gives:
  - `HostFacts` in `src/controller/hosts/examination.ts`: `type HostFacts = { engine: EngineFacts; system: SystemFacts; at: number }`
  - `HostAccess` in `src/controller/hosts/examination.ts`: `type HostAccess = { route: HostRoute; programs: EnginePrograms; clock: Clock }`
  - `ExaminationFailure` in `src/controller/hosts/examination.ts`: `type ExaminationFailure = "no_engine_answers" | "absent"`
  - `examineHost` in `src/controller/hosts/examination.ts`: `examineHost(access: HostAccess, records: HostRecords, hostId: string): Promise<Outcome<HostFacts, ExaminationFailure>>`
  - `MINIMUM_ENGINE_VERSIONS` in `src/controller/hosts/examination.ts`: `const MINIMUM_ENGINE_VERSIONS = { podman: "4.9", docker: "27.1" }`
  - `engineIsOldEnough` in `src/controller/hosts/examination.ts`: `engineIsOldEnough(facts: EngineFacts): Known<boolean>`
- Uses:
  - `EngineFacts` in `src/controller/hosts/engine-facts.ts`: `type EngineFacts = { kind: "podman" | "docker"; version: Known<string>; rootless: Known<boolean>; userNamespace: Known<boolean>; seccomp: Known<boolean>; apparmor: Known<boolean>; selinux: Known<boolean>; volumeLocation: Known<string>; remoteClient: Known<boolean> }` (M1-S2-T02)
  - `SystemFacts` in `src/controller/hosts/system-facts.ts`: `type SystemFacts = { maxUserNamespaces: Known<number>; tunDevice: Known<DeviceMode>; fuseDevice: Known<DeviceMode>; kernelSeccomp: Known<boolean>; endsProcessesAtLogout: Known<boolean>; appArmorRestrictsUserNamespaces: Known<"yes" | "no" | "no_such_setting"> } // and five more` (M1-S2-T03)
  - `readSystemFacts` in `src/controller/hosts/system-facts.ts`: `readSystemFacts(route: HostRoute, clock: Clock): Promise<Outcome<SystemFacts, never>>` (M1-S2-T03)
  - `EnginePrograms` in `src/controller/hosts/select-engine.ts`: `type EnginePrograms = { podman: EngineAccess; docker: EngineAccess }` (M1-S2-T04)
  - `selectEngine` in `src/controller/hosts/select-engine.ts`: `selectEngine(programs: EnginePrograms, stored: "podman" | "docker" | undefined): Promise<Selection>` (M1-S2-T04)
  - `engineCauses` in `src/controller/hosts/select-engine.ts`: `engineCauses(attempts: readonly EngineAttempt[]): { engine: "Podman" | "Docker"; cause: string }[]` (M1-S2-T04)
  - `HostRecords` in `src/controller/hosts/host-records.ts`: `interface HostRecords { list(): HostRecord[]; get(id: string): Found<HostRecord>; add(record: Omit<HostRecord, "id">): HostResult<HostRecord>; update(id: string, change: (old: HostRecord) => HostRecord, options?: { requested: boolean }): HostResult<HostRecord>; remove(id: string): HostResult<true> }` (M1-S2-T01)
  - `openHostRecords` in `src/controller/hosts/host-records.ts`: `openHostRecords(store: Store, ids: IdSource): HostRecords` (M1-S2-T01)
  - `Known` in `src/shared/known.ts`: `type Known<T> = { known: true; value: T; at: number } | { known: false; cause: string }` (M1-S2-T02)
  - `notKnown` in `src/shared/known.ts`: `notKnown(cause: string): Known<never>` (M1-S2-T02)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** One function does the host examination with its two reads, stores the selected engine one time, and gives the facts with the time of their read.

**Steps**
1. Export `HostFacts`, `HostAccess` and `ExaminationFailure`.
2. Export `examineHost`. An absent host record gives `failure("absent", "There is no host <hostId>.")`.
3. Do the two reads at the same time: `readSystemFacts(access.route, access.clock)` and `selectEngine(access.programs, record.engine)`. Use no answer of an earlier examination.
4. If no engine answers, do not change the record. If each attempt has the cause `no_engine_program`, give `failure("no_engine_answers", "no engine program answers on this host", <one line "<engine>: <cause>" for each entry of engineCauses>)`.
5. Else give the `unknown` of the stored engine, or of Podman. For a `failure` of this engine, give `unknown("error_text_not_known", <its message>, <its externalText>)`.
6. If the system read is `unknown`, keep the engine facts and give each field of `SystemFacts` the value `notKnown(<message of the result>)`. The examination is then still a success, because the engine answered.
7. After the first success, store the kind of the selected engine in `engine` of the host record with `records.update`. If the record has an engine, do not change it.
8. Export `MINIMUM_ENGINE_VERSIONS = { podman: "4.9", docker: "27.1" }` with the comment `PRD-26, table 5 of Product definition` and `engineIsOldEnough`. Compare the two first numbers as numbers. A version that is not readable is not known.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-12: the first good examination stores the engine` | `src/controller/hosts/examination.test.ts` | With rootless Podman and Docker, the record gets `engine: "podman"`. A failed first examination stores no engine. |
| `HST-13: a stored engine is not replaced` | same | After a stored `podman`, only Docker answers. The result is `unknown` with the cause of Podman, the record still has `podman`, and the fake Docker got no command. |
| `HST-17: an examination without system facts keeps the engine facts` | same | The system read hangs. The result is `success`, and each field of `system` is not known with the cause `Time limit`. |
| `PRD-26: an engine below its minimum version is found` | same | `4.9.3` and `5.0.0` give `true`; `4.8.9` and Docker `27.0.4` give `false`; an unreadable version is not known. |

**Acceptance**

```sh
bun test src/controller/hosts/examination.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The facts are not written to the store: table 7 of Data model lists them as values without a record.
- [ ] `examineHost` returns `unknown` when the stored engine does not answer.

### M1-S2-T06 Make and read the host mark

- Size: medium
- Depends on: M1-S2-T05
- Implements: HST-18, HST-51, HST-52
- Read: docs/specs/hosts/hosts.md section 4.2
- Files: create `src/controller/hosts/host-mark.ts`; create `src/controller/hosts/host-mark.test.ts`; change `src/controller/hosts/examination.ts`; change `tests/e2e/hosts.test.ts`
- Gives:
  - `HOST_MARK_VOLUME` in `src/controller/hosts/host-mark.ts`: `const HOST_MARK_VOLUME = "mindhead-host"`
  - `readOrMakeHostMark` in `src/controller/hosts/host-mark.ts`: `readOrMakeHostMark(engine: EngineAccess, ids: IdSource): Promise<Outcome<string, "mark_not_valid" | EngineRefusal>>`
  - `HostFacts` in `src/controller/hosts/examination.ts`: `type HostFacts = { engine: EngineFacts; system: SystemFacts; mark: Known<string>; at: number }`
  - `HostAccess` in `src/controller/hosts/examination.ts`: `type HostAccess = { route: HostRoute; programs: EnginePrograms; clock: Clock; ids: IdSource }`
  - `ExaminationFailure` in `src/controller/hosts/examination.ts`: `type ExaminationFailure = "no_engine_answers" | "absent" | "same_engine"`
- Uses:
  - `ensureObject` in `src/controller/engine-results/make-object.ts`: `ensureObject(engine: EngineAccess, make: MakeObject): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S1-T10)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `examineHost` in `src/controller/hosts/examination.ts`: `examineHost(access: HostAccess, records: HostRecords, hostId: string): Promise<Outcome<HostFacts, ExaminationFailure>>` (M1-S2-T05)
  - `HostRecords` in `src/controller/hosts/host-records.ts`: `interface HostRecords { list(): HostRecord[]; get(id: string): Found<HostRecord>; add(record: Omit<HostRecord, "id">): HostResult<HostRecord>; update(id: string, change: (old: HostRecord) => HostRecord, options?: { requested: boolean }): HostResult<HostRecord>; remove(id: string): HostResult<true> }` (M1-S2-T01)
  - `openHostRecords` in `src/controller/hosts/host-records.ts`: `openHostRecords(store: Store, ids: IdSource): HostRecords` (M1-S2-T01)
  - `known` in `src/shared/known.ts`: `known<T>(value: T, at: number): Known<T>` (M1-S2-T02)
  - `notKnown` in `src/shared/known.ts`: `notKnown(cause: string): Known<never>` (M1-S2-T02)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** Each engine has one volume with a random value, so that the controller finds one engine behind two names.

**Steps**
1. Export `HOST_MARK_VOLUME = "mindhead-host"` and `HOST_MARK_LABEL = "mindhead.host"`.
2. Export `readOrMakeHostMark`. It uses `ensureObject` for the volume with the arguments `volume create --label mindhead.managed=1 --label mindhead.host=<value> mindhead-host`.
3. Make the value from `ids.randomBytes(16)` as 32 hexadecimal digits. Read the value from the label of the volume after the command, not from the value that the controller made: a second controller can be faster.
4. A volume whose label is absent or does not match `^[0-9a-f]{32}$` gives `failure` with `mark_not_valid`: `isOurs` tests the label, and `not_ours` becomes `mark_not_valid`. Do not remove or replace it.
5. In `examineHost`, after a good engine read, call this function with the selected engine and add `mark` to `HostFacts`. A `failure` or `unknown` gives `notKnown(<its message>)`, and the examination stays a success. `HostAccess` gets `ids`.
6. If the record has no `mark` and the value is known, look for a different host record with the same `mark`. If there is one, give `failure("same_engine", "the host "<name>" has the same engine")` with the name of that host. Else store the mark in the record. Add `"same_engine"` to `ExaminationFailure`.
7. If the record has a `mark` and the known value is different, keep the record, and give `notKnown("the engine has the mark of a different host")` as the fact.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-51: an examination makes the mark one time` | `src/controller/hosts/host-mark.test.ts` | The volume is absent for the fake engine. One `volume create` has a label value of 32 hexadecimal digits. A second examination sends no `volume create`. |
| `HST-51: the value of the engine wins` | same | `volume create` answers, but the next `inspect` gives a different value. The result has the value of the engine. |
| `HST-52: a second name for one engine is refused` | same | Two host records with fake engines that give the same mark. The second examination gives `failure` with `same_engine`, with the text `the host "<name of the first host>" has the same engine`. |
| `HST-18: a failed read of the mark makes no volume` | same | `volume inspect` hangs. The fact is not known, and no `volume create` is in `calls()`. |
| `HST-18: two examinations change nothing but the mark` | `tests/e2e/hosts.test.ts` | The lists of containers, volumes, networks and images of the engine and the files of `target.home` before and after are equal, except for the volume `mindhead-host`. |

**Acceptance**

```sh
bun test src/controller/hosts/host-mark.test.ts
bun test tests/e2e/hosts.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code removes the volume `mindhead-host`.
- [ ] The mark of a host record changes only from absent to a value.

### M1-S2-T07 Check the values of a new or changed host

- Size: medium
- Depends on: M1-S2-T01
- Implements: HST-2, HST-3, HST-4, HST-5, HST-6, HST-15
- Read: docs/specs/hosts/hosts.md section 4.2 and section 4.12
- Files: create `src/controller/hosts/host-values.ts`; create `src/controller/hosts/host-values.test.ts`
- Gives:
  - `NewHost` in `src/controller/hosts/host-values.ts`: `type NewHost = { target: string; name?: string; port?: number; identityFile?: string; engine?: "podman" | "docker"; logins?: boolean }`
  - `HostChange` in `src/controller/hosts/host-values.ts`: `type HostChange = { name?: string; engine?: "podman" | "docker"; logins?: boolean; maxWorkspaces?: number }`
  - `HostRefusal` in `src/controller/hosts/host-values.ts`: `type HostRefusal = "port_not_valid" | "identity_file_not_readable" | "name_not_valid" | "name_in_use" | "target_in_use" | "target_not_valid" | "host_in_use" | "maximum_not_valid"`
  - `checkNewHost` in `src/controller/hosts/host-values.ts`: `checkNewHost(input: NewHost, others: readonly HostRecord[], canRead: (path: string) => boolean): Outcome<{ name: string; ssh: { target: string; port?: number; identityFile?: string } }, HostRefusal>`
  - `checkHostChange` in `src/controller/hosts/host-values.ts`: `checkHostChange(host: HostRecord, change: HostChange, others: readonly HostRecord[], workspaceCount: number): Outcome<HostRecord, HostRefusal>`
- Uses:
  - `HostRecord` in `src/shared/records/hosts.ts`: `type HostRecord = { id: string; name: string; ssh?: { target: string; port?: number; identityFile?: string }; engine?: "podman" | "docker"; logins: boolean; maxWorkspaces: number; mark?: string; lastGoodCheck?: number }` (M0-S3-T02)
  - `WorkspaceName` in `src/shared/records/identifiers.ts`: `const WorkspaceName: z.ZodType<string> // also z.ZodType<string>: TaskName, ProjectName, HostName, LibrarySkillName, PublicSkillName, HarnessId, ProviderId, BranchName` (M0-S3-T01)

**Goal.** The controller refuses a host with a bad value before it writes a record, and names the value.

**Steps**
1. Export `NewHost`, `HostChange` and `HostRefusal`.
2. Export `checkNewHost`. The caller gives `canRead`, thus the function is pure. A path for which `canRead` gives `false` is refused with `identity_file_not_readable`.
3. The port is an integer from 1 to 65535. The target is not empty and does not start with `-`; M3-S13 adds the full pattern of TRN-8.
4. Without a name, make it from the target: the part after the last `@`, up to the first `.`, `:` or `%`. If a host has this name, add `-2`, `-3` and so on, in the limit of 100 characters.
5. A name must pass `HostName`. Compare names without a difference between capital and small letters. For `name_in_use` and `target_in_use`, the message contains the name of the other host in quotes.
6. A host with the same target and the same port gives `target_in_use`. An absent port counts as the port 22.
7. Export `checkHostChange`. A different `engine` with `workspaceCount` above 0 gives `host_in_use`. Else the new record has the new engine and no `mark`.
8. The maximum is an integer from 1 to 100. A name goes through the rules of step 5.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-2 HST-3: a bad port and an absent key file are refused` | `src/controller/hosts/host-values.test.ts` | The ports 0, 65536 and 1.5 give `port_not_valid`. A path for which `canRead` is `false` gives `identity_file_not_readable`. |
| `HST-4: the name comes from the target` | same | `a@build.example` gives `build`. If `build` is in use, it gives `build-2`. |
| `HST-5: a name in use is refused` | same | `Build` and `build` are the same name. The message contains `"Build"`. |
| `HST-6: the same target and port are refused` | same | `a@b` two times, and `a@b` with and without the port 22, give `target_in_use`. `a@b` with the port 2222 is accepted. |
| `HST-15: the engine of a host with a workspace stays` | same | A change of the engine with one workspace gives `host_in_use`. With 0 workspaces, the new record has the new engine and no `mark`. |

**Acceptance**

```sh
bun test src/controller/hosts/host-values.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The functions write no record and start no program.
- [ ] Each message has the name of the setting and its value, for example `the port 0 is not an integer from 1 to 65535`.

### M1-S2-T08 Add a host, then examine it

- Size: medium
- Depends on: M1-S2-T06, M1-S2-T07
- Implements: HST-7, HST-8, HST-9
- Secondary: HST-15, HST-52
- Read: docs/specs/hosts/hosts.md sections 4.2, 4.7 and 4.10
- Files: create `src/controller/hosts/host-service.ts`; create `src/controller/hosts/host-service.test.ts`; create `src/controller/hosts/host-state.ts`
- Gives:
  - `HostState` in `src/controller/hosts/host-state.ts`: `type HostState = "connecting" | "online" | "offline"`
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts }`
  - `HostServiceDeps` in `src/controller/hosts/host-service.ts`: `type HostServiceDeps = { records: HostRecords; clock: Clock; ids: IdSource; accessOf: (host: HostRecord) => Outcome<HostAccess, "not_supported">; countWorkspaces: (hostId: string) => number; canRead: (path: string) => boolean }`
  - `HostService` in `src/controller/hosts/host-service.ts`: `interface HostService // add, change, status and access have their own member signatures`
  - `createHostService` in `src/controller/hosts/host-service.ts`: `createHostService(deps: HostServiceDeps): HostService`
  - `localAccess` in `src/controller/hosts/host-service.ts`: `localAccess(programs: EnginePrograms, clock: Clock, ids: IdSource): HostServiceDeps["accessOf"]`
  - `sshHint` in `src/controller/hosts/host-service.ts`: `sshHint(target: string, externalText: string): string | undefined`
  - `HostService.access` in `src/controller/hosts/host-service.ts`: `access(hostId: string): Outcome<HostAccess, "not_found" | "not_supported">`
  - `HostService.add` in `src/controller/hosts/host-service.ts`: `add(input: NewHost): Promise<Outcome<{ host: HostRecord; status: HostStatus }, HostRefusal | HostStoreRefusal | "same_engine">>`
  - `HostService.change` in `src/controller/hosts/host-service.ts`: `change(hostId: string, change: HostChange): Promise<Outcome<HostRecord, HostRefusal | HostStoreRefusal>>`
  - `HostService.status` in `src/controller/hosts/host-service.ts`: `status(hostId: string): HostStatus`
- Uses:
  - `DEFAULT_MAX_WORKSPACES` in `src/controller/hosts/host-records.ts`: `const DEFAULT_MAX_WORKSPACES = 20` (M1-S2-T01)
  - `HostRecords` in `src/controller/hosts/host-records.ts`: `interface HostRecords { list(): HostRecord[]; get(id: string): Found<HostRecord>; add(record: Omit<HostRecord, "id">): HostResult<HostRecord>; update(id: string, change: (old: HostRecord) => HostRecord, options?: { requested: boolean }): HostResult<HostRecord>; remove(id: string): HostResult<true> }` (M1-S2-T01)
  - `openHostRecords` in `src/controller/hosts/host-records.ts`: `openHostRecords(store: Store, ids: IdSource): HostRecords` (M1-S2-T01)
  - `HostAccess` in `src/controller/hosts/examination.ts`: `type HostAccess = { route: HostRoute; programs: EnginePrograms; clock: Clock; ids: IdSource }` (M1-S2-T06)
  - `HostFacts` in `src/controller/hosts/examination.ts`: `type HostFacts = { engine: EngineFacts; system: SystemFacts; mark: Known<string>; at: number }` (M1-S2-T06)
  - `examineHost` in `src/controller/hosts/examination.ts`: `examineHost(access: HostAccess, records: HostRecords, hostId: string): Promise<Outcome<HostFacts, ExaminationFailure>>` (M1-S2-T05)
  - `EnginePrograms` in `src/controller/hosts/select-engine.ts`: `type EnginePrograms = { podman: EngineAccess; docker: EngineAccess }` (M1-S2-T04)
  - `NewHost` in `src/controller/hosts/host-values.ts`: `type NewHost = { target: string; name?: string; port?: number; identityFile?: string; engine?: "podman" | "docker"; logins?: boolean }` (M1-S2-T07)
  - `HostChange` in `src/controller/hosts/host-values.ts`: `type HostChange = { name?: string; engine?: "podman" | "docker"; logins?: boolean; maxWorkspaces?: number }` (M1-S2-T07)
  - `checkNewHost` in `src/controller/hosts/host-values.ts`: `checkNewHost(input: NewHost, others: readonly HostRecord[], canRead: (path: string) => boolean): Outcome<{ name: string; ssh: { target: string; port?: number; identityFile?: string } }, HostRefusal>` (M1-S2-T07)
  - `checkHostChange` in `src/controller/hosts/host-values.ts`: `checkHostChange(host: HostRecord, change: HostChange, others: readonly HostRecord[], workspaceCount: number): Outcome<HostRecord, HostRefusal>` (M1-S2-T07)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)

**Goal.** A new host is in the store before its first examination, and stays there with the cause if the examination fails.

**Steps**
1. In `host-state.ts`, export `HostState` and `HostStatus`. The status is in memory, not in the store.
2. In `host-service.ts`, export `HostServiceDeps`, `HostService`, `createHostService` and `localAccess`.
3. `add` checks the values with `checkNewHost`, adds the record with `records.add`, sets the state `connecting`, then calls `examineHost`. `logins` is `false` if the input has none, and the maximum is `DEFAULT_MAX_WORKSPACES`.
4. A successful examination gives the state `online` with the facts. A failed or unknown one gives `offline` with its message as the cause, and the record stays. The result of `add` is `success` in the two cases.
5. If the examination gives `same_engine`, delete the new record and give `failure("same_engine", "the hosts \"<first>\" and \"<new>\" have the same engine")`.
6. Export `sshHint`. If the text contains `Host key verification failed` or `authenticity of host`, it gives `ssh <target>`. Put the result into `hint` of the status.
7. `localAccess` is the `accessOf` of the product. For a host without `ssh` it gives the route `local` and the given programs. For a host with `ssh` it gives `failure("not_supported", "remote hosts come with M3-S13")`. The state is then `offline` with this cause.
8. `change` uses `checkHostChange` with `countWorkspaces` and saves the record with `records.update`. `status` gives the present status. A host without a status is `connecting`. Add `access`: return `accessOf` of the stored host, or `failure("not_found", "The host is not in the store.")` if it is absent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-7: the record is in the store before the first command` | `src/controller/hosts/host-service.test.ts` | In the first call of `observe` of the Podman program, `records.list()` already has the new host. |
| `HST-8: a host without a connection stays with its cause` | same | The route is a shell route whose prefix exits with 255. `add` gives `success`; the host is in the list, `offline`, with the cause `No connection to the host`. |
| `HST-9: an unknown host key gives the command that shows it` | same | The prefix writes `Host key verification failed.` and exits with 255. `hint` is `ssh a@build.example`. |
| `HST-52: a second name for one engine leaves one host` | same | The second `add` gives `failure` with `same_engine` and the text of step 5 with the two names, and the store has only the first host. |
| `HST-15: a change of the engine is refused through the service` | same | With `countWorkspaces` 1, `change(id, { engine: "docker" })` gives `failure` with `host_in_use`, and the record is the same as before. |
| `HST-7: host access uses a stored host` | `src/controller/hosts/host-service.test.ts` | With a stored host `local`, `access("local")` calls `accessOf` with that record and returns its result. `access("absent")` gives reason `not_found` with no call to `accessOf`. |

**Acceptance**

```sh
bun test src/controller/hosts/host-service.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `add` writes no part of a refused host to the store.
- [ ] The status of a host has a cause each time that the state is `offline`.

**Common mistakes.** Do not delete the record after a failed examination. Only `same_engine` deletes it.

### M1-S2-T09 Do one host check

- Size: medium
- Depends on: M1-S2-T08
- Implements: ENG-24, ENG-26, ENG-37, HST-45, HST-48
- Read: docs/specs/hosts/engine-results.md section 4 "Host checks"; docs/specs/hosts/hosts.md section 4.10
- Files: create `src/controller/hosts/host-check.ts`; create `src/controller/hosts/host-check.test.ts`; change `src/controller/hosts/host-state.ts`; change `src/controller/hosts/host-service.ts`
- Gives:
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number }`
  - `ReconcileHost` in `src/controller/hosts/host-check.ts`: `type ReconcileHost = (hostId: string, containers: readonly ContainerData[]) => Promise<void>`
  - `CheckDeps` in `src/controller/hosts/host-check.ts`: `type CheckDeps = { records: HostRecords; clock: Clock; reconcile: ReconcileHost }`
  - `checkHost` in `src/controller/hosts/host-check.ts`: `checkHost(deps: CheckDeps, hostId: string, engine: EngineAccess, status: HostStatus): Promise<HostStatus>`
- Uses:
  - `HostState` in `src/controller/hosts/host-state.ts`: `type HostState = "connecting" | "online" | "offline"` (M1-S2-T08)
  - `HostFacts` in `src/controller/hosts/examination.ts`: `type HostFacts = { engine: EngineFacts; system: SystemFacts; mark: Known<string>; at: number }` (M1-S2-T06)
  - `HostRecords` in `src/controller/hosts/host-records.ts`: `interface HostRecords { list(): HostRecord[]; get(id: string): Found<HostRecord>; add(record: Omit<HostRecord, "id">): HostResult<HostRecord>; update(id: string, change: (old: HostRecord) => HostRecord, options?: { requested: boolean }): HostResult<HostRecord>; remove(id: string): HostResult<true> }` (M1-S2-T01)
  - `openHostRecords` in `src/controller/hosts/host-records.ts`: `openHostRecords(store: Store, ids: IdSource): HostRecords` (M1-S2-T01)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `parseJsonOutput` in `src/controller/engine-results/engine.ts`: `parseJsonOutput<T>(output: CommandOutput, schema: z.ZodType<T>): Outcome<T, never>` (M1-S1-T07)
  - `ContainerData` in `src/controller/engine-results/container-list.ts`: `type ContainerData = ObjectData & { running: boolean; image: string; state: string; mounts: { volume?: string; target: string }[]; addresses: string[] }` (M1-S1-T09)
  - `listContainers` in `src/controller/engine-results/container-list.ts`: `listContainers(engine: EngineAccess): Promise<Outcome<ContainerData[], never>>` (M1-S1-T09)
  - `Known` in `src/shared/known.ts`: `type Known<T> = { known: true; value: T; at: number } | { known: false; cause: string }` (M1-S2-T02)
  - `notKnown` in `src/shared/known.ts`: `notKnown(cause: string): Known<never>` (M1-S2-T02)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)

**Goal.** One host check asks the engine for its version and for the container list, and sets the state of the host from the answers only.

**Steps**
1. Add `containers` and `lastGoodCheck` to `HostStatus`. `containers` starts with `notKnown("no host check since the start")`. Change `host-service.ts` for this field.
2. Export `ReconcileHost`. M2-S8 gives the function that compares the list with the stored states. Until then the product gives a function that does nothing.
3. Export `CheckDeps` and `checkHost`. `engine` is the access for the stored engine of the host. The function gives the new status and does not change `status`.
4. First send `version --format json` with `readEngine` and parse it with `parseJsonOutput`. If the result is not `success`, return the state `offline` with the message as the cause, without `facts`, keep `lastGoodCheck`, and set `containers` to `notKnown(<cause>)`. Send no second command.
5. If `version` answers, the state is `online`. Set `lastGoodCheck` to `clock.now()` and store it in the host record with `records.update` and `{ requested: false }`. A refused write does not change the state.
6. Then call `listContainers(engine)`. `success` sets `containers` to `known(list, now)` and calls `reconcile` with the list. `failure` or `unknown` sets `containers` to `notKnown(<cause>)`, keeps the state `online` and does not call `reconcile`.
7. An answer of `version` that is not readable JSON is not an answer: the state is `offline` with the cause `Answer not readable`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-24: an engine without an answer makes the host offline` | `src/controller/hosts/host-check.test.ts` | Each command hangs. The state is `offline` with the cause `Time limit`. `lastGoodCheck` keeps its earlier value. |
| `ENG-26: a check of an online host reads the containers` | same | `calls()` has `version` and then `ps`. |
| `ENG-37: a host that gives no list stays online` | same | `version` answers and `ps` hangs. The state is `online`, `containers` is not known with the cause, and `reconcile` has no call. |
| `HST-45: a list starts the reconciliation` | same | `reconcile` gets the host identifier and the two containers of the list. An empty list from the engine also calls it, with `[]`. |
| `HST-48: the time of the last good check stays for an offline host` | same | A good check at 1000, then a bad one at 46000. `lastGoodCheck` is 1000 in the status and in the store after the store is opened again. |

**Acceptance**

```sh
bun test src/controller/hosts/host-check.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `reconcile` has one call place, after a `success` of `listContainers`.
- [ ] No path sets `containers` to an empty list after a `failure` or `unknown`.

### M1-S2-T10 Check each host every 45 seconds

- Size: medium
- Depends on: M1-S2-T09
- Implements: ENG-25, ENG-27, HST-21, HST-46
- Read: docs/specs/hosts/engine-results.md section 4 "Host checks"; docs/specs/hosts/hosts.md section 4.10
- Files: create `src/controller/hosts/check-loop.ts`; create `src/controller/hosts/check-loop.test.ts`; change `src/controller/hosts/host-service.ts`
- Gives:
  - `CHECK_INTERVAL_MS` in `src/controller/hosts/check-loop.ts`: `const CHECK_INTERVAL_MS = 45000`
  - `startCheckLoop` in `src/controller/hosts/check-loop.ts`: `startCheckLoop(deps: { clock: Clock; check: () => Promise<HostStatus>; examine: () => Promise<HostStatus>; onStatus: (status: HostStatus) => void }): { stop(): void }`
  - `HostService.startChecks` in `src/controller/hosts/host-service.ts`: `startChecks(): void`
  - `HostService.stopChecks` in `src/controller/hosts/host-service.ts`: `stopChecks(): void`
  - `createHostService` in `src/controller/hosts/host-service.ts`: `createHostService(deps: HostServiceDeps & { reconcile: ReconcileHost }): HostService`
  - `HostService` in `src/controller/hosts/host-service.ts`: `interface HostService // add(NewHost), change(hostId, HostChange), status(hostId), access(hostId), startChecks(), stopChecks()`
- Uses:
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number }` (M1-S2-T09)
  - `HostService` in `src/controller/hosts/host-service.ts`: `interface HostService // add, change, status and access have their own member signatures` (M1-S2-T08)
  - `HostServiceDeps` in `src/controller/hosts/host-service.ts`: `type HostServiceDeps = { records: HostRecords; clock: Clock; ids: IdSource; accessOf: (host: HostRecord) => Outcome<HostAccess, "not_supported">; countWorkspaces: (hostId: string) => number; canRead: (path: string) => boolean }` (M1-S2-T08)
  - `notKnown` in `src/shared/known.ts`: `notKnown(cause: string): Known<never>` (M1-S2-T02)
  - `examineHost` in `src/controller/hosts/examination.ts`: `examineHost(access: HostAccess, records: HostRecords, hostId: string): Promise<Outcome<HostFacts, ExaminationFailure>>` (M1-S2-T05)
  - `checkHost` in `src/controller/hosts/host-check.ts`: `checkHost(deps: CheckDeps, hostId: string, engine: EngineAccess, status: HostStatus): Promise<HostStatus>` (M1-S2-T09)
  - `ReconcileHost` in `src/controller/hosts/host-check.ts`: `type ReconcileHost = (hostId: string, containers: readonly ContainerData[]) => Promise<void>` (M1-S2-T09)
  - `openHostRecords` in `src/controller/hosts/host-records.ts`: `openHostRecords(store: Store, ids: IdSource): HostRecords` (M1-S2-T01)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** Each host has its own loop of checks, and a host that comes back is examined before the controller uses it.

**Steps**
1. Export `CHECK_INTERVAL_MS = 45000 // ENG-25`.
2. Export `startCheckLoop` for one host. The first check starts immediately. The loops of two hosts share nothing.
3. The interval is from the start of one check to the start of the next. If a check takes longer than the interval, the next one starts immediately after it, and never two at the same time for one host.
4. A check of a host in the state `online` calls `check`. For a host in the state `offline` or `connecting`, call `examine` first. If the examination is a success, the state stays `connecting` until `check` also ends, and then becomes the state that `check` gives.
5. Thus a host never goes from `offline` to `online` without new facts. The old facts are removed from the status when the host becomes `offline`.
6. A read that was not known is sent again at the next check, because each check sends the two reads again. Keep no list of failed reads.
7. In `host-service.ts`, add `startChecks` and `stopChecks`. After `startChecks`, each stored host has a loop, a new host gets one at its addition, and a deleted host loses it. `check` is `checkHost`, and `examine` is `examineHost` with the rules of `add` for the state, the cause and the hint. A failed examination sets `containers` to `notKnown(<cause>)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-25: two checks are not more than 45 seconds apart` | `src/controller/hosts/check-loop.test.ts` | With a `TestClock`, record the start time of ten checks that take 0 to 10 seconds each. Each difference is 45000 ms or less. |
| `ENG-27: a value that was not known is read again` | same | The first `ps` hangs and the second answers. After the first check, `containers` is not known with the cause `Time limit`. After the second one it is known. |
| `HST-21: a host that comes back is examined first` | same | A host becomes `offline`, its engine version changes from `5.0.0` to `5.1.0`, and it answers again. The first status with `online` after the return has `5.1.0`. |
| `HST-46: a host without an answer does not delay another host` | same | Host A hangs for each command. The checks of host B start every 45 seconds, 5 times. |

**Acceptance**

```sh
bun test src/controller/hosts/check-loop.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `stopChecks` cancels each timer, and a check that ends later changes no status.
- [ ] One host has at most one check at the same time.

### M1-S2-T11 Read the load of a host

- Size: medium
- Depends on: M1-S2-T10
- Implements: HST-41
- Secondary: ENG-30
- Read: docs/specs/hosts/hosts.md section 4.9 with table 4
- Files: create `src/controller/hosts/load.ts`; create `src/controller/hosts/load.test.ts`; change `src/controller/hosts/host-check.ts`; change `src/controller/hosts/host-state.ts`; change `src/controller/hosts/host-service.ts`; change `tests/e2e/hosts.test.ts`
- Gives:
  - `HostLoad` in `src/controller/hosts/load.ts`: `type HostLoad = { processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number>; startsInProgress: number; failedStarts: number }`
  - `readLoad` in `src/controller/hosts/load.ts`: `readLoad(route: HostRoute, clock: Clock, volumeLocation: Known<string>, starts: { inProgress: number; failedInLastHour: number }): Promise<HostLoad>`
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number; load?: HostLoad }`
  - `CheckDeps` in `src/controller/hosts/host-check.ts`: `type CheckDeps = { records: HostRecords; clock: Clock; reconcile: ReconcileHost; starts: (hostId: string) => { inProgress: number; failedInLastHour: number } }`
- Uses:
  - `HostFacts` in `src/controller/hosts/examination.ts`: `type HostFacts = { engine: EngineFacts; system: SystemFacts; mark: Known<string>; at: number }` (M1-S2-T06)
  - `checkHost` in `src/controller/hosts/host-check.ts`: `checkHost(deps: CheckDeps, hostId: string, engine: EngineAccess, status: HostStatus): Promise<HostStatus>` (M1-S2-T09)
  - `createHostService` in `src/controller/hosts/host-service.ts`: `createHostService(deps: HostServiceDeps & { reconcile: ReconcileHost }): HostService` (M1-S2-T10)
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = { kind: "local"; env?: Readonly<Record<string, string>> } | { kind: "shell"; prefix: readonly string[]; env?: Readonly<Record<string, string>> }` (M1-S1-T04)
  - `readHostProgram` in `src/controller/engine-results/engine.ts`: `readHostProgram(route: HostRoute, clock: Clock, argv: readonly string[], timeLimitMs: number): Promise<Outcome<CommandOutput, never>>` (M1-S1-T07)
  - `Known` in `src/shared/known.ts`: `type Known<T> = { known: true; value: T; at: number } | { known: false; cause: string }` (M1-S2-T02)
  - `known` in `src/shared/known.ts`: `known<T>(value: T, at: number): Known<T>` (M1-S2-T02)
  - `notKnown` in `src/shared/known.ts`: `notKnown(cause: string): Known<never>` (M1-S2-T02)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** Each check of an online host also reads the processor load, the free memory and the free space for volumes.

**Steps**
1. Export `HostLoad` and `readLoad`.
2. `startsInProgress` and `failedStarts` are the values of `starts`. `CheckDeps` gets `starts: (hostId: string) => { inProgress: number; failedInLastHour: number }`. Until M2-S7 the host service gives 0 for the two, because no start exists.
3. Send one command with `readHostProgram` and the time limit 25000 ms: `sh -c <script> sh <location>`. The script prints the first word of `/proc/loadavg`, the value `MemAvailable` of `/proc/meminfo`, and the available kibibytes of `df -P -k "$1"` (times 1024 in the result), as lines `<name>=<value>`.
4. If the volume location is not known, leave out `df` and give `freeVolumeBytes` the value `notKnown("the location of the volumes is not known")`.
5. An empty value or a value that is not a number gives `notKnown("the host did not give <name>")`. If the command gives `unknown`, the three values are not known with its cause.
6. Add `load` to `HostStatus`. `checkHost` calls `readLoad` after the container list, only for an `online` host, with `engine.route` and `facts.engine.volumeLocation`. A status without facts has a location that is not known. A failed read changes neither the state nor the list.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-41: each check of an online host reads the load again` | `src/controller/hosts/load.test.ts` | Two checks with different answers give two loads whose `at` is 45000 ms apart. A check of an `offline` host sends no such command. |
| `HST-41: a value that is absent is not known and the others stay` | same | An output without `MemAvailable` gives `known: false` for the free memory only. |
| `ENG-30: a load that was not read is not zero` | same | A command that hangs gives three values with `known: false`, and no value 0. |
| `HST-41: the real host gives its load` | `tests/e2e/hosts.test.ts` | The free memory is above 0 and not above the total of `/proc/meminfo`. The free space differs from the value of `df -P -k` in the test by less than 1000000000 bytes. |

**Acceptance**

```sh
bun test src/controller/hosts/load.test.ts
bun test tests/e2e/hosts.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The volume location is an argument of the script, not a part of its text.
- [ ] The two values of the controller have no `Known`, because the controller always has them.

### M1-S2-T12 Decide if a workspace can start on a host

- Size: medium
- Depends on: M1-S2-T11
- Implements: HST-43, HST-44, HST-53, HST-56, HST-57
- Secondary: PRD-26
- Read: docs/specs/hosts/hosts.md sections 4.4 and 4.9
- Files: create `src/controller/hosts/start-permission.ts`; create `src/controller/hosts/start-permission.test.ts`
- Gives:
  - `StartRefusal` in `src/controller/hosts/start-permission.ts`: `type StartRefusal = "host_not_online" | "engine_too_old" | "engine_version_not_known" | "seccomp_absent" | "seccomp_not_known" | "mark_not_known"`
  - `StartWarning` in `src/controller/hosts/start-permission.ts`: `type StartWarning = { warning: "little_free_space"; message: string }`
  - `mayStartOn` in `src/controller/hosts/start-permission.ts`: `mayStartOn(host: HostRecord, status: HostStatus): Outcome<StartWarning[], StartRefusal>`
- Uses:
  - `HostRecord` in `src/shared/records/hosts.ts`: `type HostRecord = { id: string; name: string; ssh?: { target: string; port?: number; identityFile?: string }; engine?: "podman" | "docker"; logins: boolean; maxWorkspaces: number; mark?: string; lastGoodCheck?: number }` (M0-S3-T02)
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number; load?: HostLoad }` (M1-S2-T11)
  - `HostFacts` in `src/controller/hosts/examination.ts`: `type HostFacts = { engine: EngineFacts; system: SystemFacts; mark: Known<string>; at: number }` (M1-S2-T06)
  - `HostLoad` in `src/controller/hosts/load.ts`: `type HostLoad = { processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number>; startsInProgress: number; failedStarts: number }` (M1-S2-T11)
  - `engineIsOldEnough` in `src/controller/hosts/examination.ts`: `engineIsOldEnough(facts: EngineFacts): Known<boolean>` (M1-S2-T05)
  - `MINIMUM_ENGINE_VERSIONS` in `src/controller/hosts/examination.ts`: `const MINIMUM_ENGINE_VERSIONS = { podman: "4.9", docker: "27.1" }` (M1-S2-T05)
  - `known` in `src/shared/known.ts`: `known<T>(value: T, at: number): Known<T>` (M1-S2-T02)
  - `notKnown` in `src/shared/known.ts`: `notKnown(cause: string): Known<never>` (M1-S2-T02)

**Goal.** One pure function gives the refusal or the warnings for a start on a host. The start of M2-S7 calls it before it makes an object.

**Steps**
1. Export `StartRefusal` and `StartWarning`.
2. Export `LOW_VOLUME_SPACE_BYTES = 5_000_000_000 // HST-44`.
3. Export `mayStartOn`. Examine in this sequence: the state is `online` and `facts` is there, else `host_not_online`; `engineIsOldEnough`, else `engine_too_old` or `engine_version_not_known`; seccomp; the host mark `facts.mark`.
4. Seccomp is supported only if `facts.engine.seccomp` and `facts.system.kernelSeccomp` are both known and `true`. If one of them is known and `false`, give `seccomp_absent`. Else give `seccomp_not_known`.
5. A mark that is not known gives `mark_not_known`, also if the record has an earlier value.
6. Each message is `No workspace can start on the host "<name>". Cause: <cause> Next step: <next step>`. `host_not_online`: `The host is not online.` and `Run "mindhead status" to see why.` `engine_too_old`: `Podman 4.8 is older than 4.9.` (or `Docker`, with the two versions) and `Install a newer engine on the host.`
7. The next step of the others is `Run "mindhead host probe <name>" and correct the host.` Their causes: `The version of the engine is not known.`, `The host has no seccomp.`, `It is not known if the host has seccomp.` and `The mark of the engine is not known.` (addition to the specification: these texts).
8. If `load.freeVolumeBytes` is known and below the limit, add the warning with the free space in gigabytes, for example `The host "build" has 4.0 GB of free space for volumes.` If a load value is not known, add no warning and no refusal.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-56 HST-57: a host without seccomp gets no workspace` | `src/controller/hosts/start-permission.test.ts` | `seccomp` `false` gives `seccomp_absent`. `seccomp` not known gives `seccomp_not_known`. The two messages contain `seccomp` and the name of the host in quotes. |
| `HST-53: a host whose mark is not known gets no workspace` | same | `facts.mark` with `known: false` gives `mark_not_known`. |
| `HST-43: a load value that is not known does not refuse a start` | same | The three load values are not known. The result is `success` with no warning. |
| `HST-44: little free space gives a warning before the start` | same | 4000000000 bytes give one warning. 6000000000 bytes and 5000000000 bytes give none. |
| `PRD-26: an engine below its minimum version gets no workspace` | same | Podman 4.8 on the host `build` gives `engine_too_old` with the text `No workspace can start on the host "build". Cause: Podman 4.8 is older than 4.9. Next step: Install a newer engine on the host.` |

**Acceptance**

```sh
bun test src/controller/hosts/start-permission.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each fact that is not known and that a security check needs gives a `failure`.
- [ ] The function reads nothing by itself and is called with a record and a status.

**Out of scope.** The refusal for a nested engine (HST-25, M2-S10) and the workspace maximum (PRF-29, M6-S6).

### M1-S2-T13 Write the texts for a value that is not known

- Size: medium
- Depends on: M1-S2-T11
- Implements: ENG-28, ENG-29, ENG-30, ENG-31, HST-22, HST-42
- Read: docs/specs/hosts/engine-results.md section 4 "Values that a person sees"; docs/specs/hosts/hosts.md sections 4.9 and 4.10
- Files: change `src/shared/known.ts`; change `src/shared/known.test.ts`; create `src/shared/host-view.ts`; create `src/shared/host-view.test.ts`; change `src/controller/hosts/host-service.ts`; change `src/controller/hosts/host-service.test.ts`
- Gives:
  - `showKnown` in `src/shared/known.ts`: `showKnown<T>(value: Known<T>, format: (value: T) => string): string`
  - `HostView` in `src/shared/host-view.ts`: `type HostView = { id: string; name: string; state: string; cause?: string; hint?: string; lastGoodCheck?: number; engine: Known<string>; containerCount: Known<number>; load?: HostViewLoad; warnings: string[] }`
  - `HostViewLoad` in `src/shared/host-view.ts`: `type HostViewLoad = { processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number>; startsInProgress: number; failedStarts: number }`
  - `hostLines` in `src/shared/host-view.ts`: `hostLines(view: HostView, now: number): string[]`
  - `HostService.view` in `src/controller/hosts/host-service.ts`: `view(hostId: string): Outcome<HostView, "not_found">`
  - `HostService` in `src/controller/hosts/host-service.ts`: `interface HostService // add, change, status, access, startChecks, stopChecks and view have their own member signatures`
- Uses:
  - `Known` in `src/shared/known.ts`: `type Known<T> = { known: true; value: T; at: number } | { known: false; cause: string }` (M1-S2-T02)
  - `known` in `src/shared/known.ts`: `known<T>(value: T, at: number): Known<T>` (M1-S2-T02)
  - `notKnown` in `src/shared/known.ts`: `notKnown(cause: string): Known<never>` (M1-S2-T02)
  - `HostService` in `src/controller/hosts/host-service.ts`: `interface HostService // add(NewHost), change(hostId, HostChange), status(hostId), access(hostId), startChecks(), stopChecks()` (M1-S2-T10)
  - `createHostService` in `src/controller/hosts/host-service.ts`: `createHostService(deps: HostServiceDeps & { reconcile: ReconcileHost }): HostService` (M1-S2-T10)
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number; load?: HostLoad }` (M1-S2-T11)
  - `HostFacts` in `src/controller/hosts/examination.ts`: `type HostFacts = { engine: EngineFacts; system: SystemFacts; mark: Known<string>; at: number }` (M1-S2-T06)
  - `HostLoad` in `src/controller/hosts/load.ts`: `type HostLoad = { processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number>; startsInProgress: number; failedStarts: number }` (M1-S2-T11)
  - `HostRecord` in `src/shared/records/hosts.ts`: `type HostRecord = { id: string; name: string; ssh?: { target: string; port?: number; identityFile?: string }; engine?: "podman" | "docker"; logins: boolean; maxWorkspaces: number; mark?: string; lastGoodCheck?: number }` (M0-S3-T02)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)

**Goal.** One shared module makes the lines that each client shows for a host, so that the command line and the window use the same words.

**Steps**
1. In `known.ts`, export `showKnown`. A known value gives `format(value)`. Each other value gives `not known: <cause>`.
2. In `host-view.ts`, export `HostView`. It is plain data without a type of the controller. `engine` is the kind and the version, for example `podman 5.4.0`.
3. Export `hostLines`. It gives one line for the state, one for the engine, one for the containers, and one for each load value.
4. Each load value that is known also has its age, as `(read 12 s ago)`. An `offline` host has the line `last good check: <time in UTC>`, or `no good check yet`.
5. For an `online` host whose containers are not known, the line is `containers: not known: <cause>`, and `warnings` has the same fact as one sentence.
6. In `host-service.ts`, add `view`, made from the record and the status. The last good check comes from the record.
7. Add a warning to `warnings` if the engine is rootless and `facts.system.endsProcessesAtLogout` is known and `true`. It tells that the containers of the host end at the logout, and gives the command `loginctl enable-linger <account>`. Take the account from the user part of the SSH target, else from `os.userInfo()`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-29 ENG-31: a value that is not known shows the words and the cause` | `src/shared/known.test.ts` | `showKnown(notKnown("No connection to the host"), String)` is `not known: No connection to the host`. |
| `ENG-28: the containers of an online host can be not known` | `src/shared/host-view.test.ts` | A view with `online` and unknown containers gives the line `containers: not known: Time limit` and one warning. |
| `ENG-30: a load that is not known shows no zero and no empty text` | same | The three lines contain `not known:` and no digit. The number 0 for the starts in progress is shown as `0`. |
| `HST-42: each load value has the time of its read` | same | A value that was read at 1000 and a `now` of 13000 give `(read 12 s ago)`. |
| `HST-22: a host that ends processes at logout has a warning with the repair` | `src/controller/hosts/host-service.test.ts` | `warnings` of `view` for a rootless engine with the fact `true` has a warning with `loginctl enable-linger`. With `false`, not known, or an engine with root privileges, there is none. |

**Acceptance**

```sh
bun test src/shared/known.test.ts src/shared/host-view.test.ts src/controller/hosts/host-service.test.ts
bun run check
```

Expected: `12 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The words `not known` are made in `showKnown` only.
- [ ] `src/shared/host-view.ts` imports only from `src/shared/`.

### M1-S2-T14 Tell the person one time about an offline host

- Size: small
- Depends on: M1-S2-T13
- Implements: HST-47
- Read: docs/specs/hosts/hosts.md section 4.10
- Files: create `src/controller/hosts/offline-notice.ts`; create `src/controller/hosts/offline-notice.test.ts`; change `src/controller/hosts/host-service.ts`
- Gives:
  - `noticeStatusChange` in `src/controller/hosts/offline-notice.ts`: `noticeStatusChange(context: { problems: Problems; ids: IdSource }, host: HostRecord, before: HostStatus, after: HostStatus, runningWorkspaces: number): void`
  - `createHostService` in `src/controller/hosts/host-service.ts`: `createHostService(deps: HostServiceDeps & { reconcile: ReconcileHost; problems: Problems; countRunning: (hostId: string) => number }): HostService`
- Uses:
  - `Problems` in `src/controller/diagnostics/problems.ts`: `interface Problems { raise(key: string, error: ErrorBody): void; end(key: string): void; present(): readonly Problem[]; onChange(listener: (event: { kind: "raised" | "changed" | "ended"; problem: Problem }) => void): () => void }` (M0-S4-T08)
  - `createProblems` in `src/controller/diagnostics/problems.ts`: `createProblems(clock: Clock): Problems` (M0-S4-T08)
  - `makeError` in `src/shared/errors/error-message.ts`: `makeError(input: Omit<ErrorBody, "cause"> & { cause: ErrorCause }): ErrorBody` (M0-S4-T06)
  - `newRequestId` in `src/controller/diagnostics/request-errors.ts`: `newRequestId(ids: IdSource): string` (M0-S4-T07)
  - `HostRecord` in `src/shared/records/hosts.ts`: `type HostRecord = { id: string; name: string; ssh?: { target: string; port?: number; identityFile?: string }; engine?: "podman" | "docker"; logins: boolean; maxWorkspaces: number; mark?: string; lastGoodCheck?: number }` (M0-S3-T02)
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number; load?: HostLoad }` (M1-S2-T11)
  - `HostServiceDeps` in `src/controller/hosts/host-service.ts`: `type HostServiceDeps = { records: HostRecords; clock: Clock; ids: IdSource; accessOf: (host: HostRecord) => Outcome<HostAccess, "not_supported">; countWorkspaces: (hostId: string) => number; canRead: (path: string) => boolean }` (M1-S2-T08)
  - `ReconcileHost` in `src/controller/hosts/host-check.ts`: `type ReconcileHost = (hostId: string, containers: readonly ContainerData[]) => Promise<void>` (M1-S2-T09)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** When a host with a running workspace goes offline, the person gets one message with the cause, and not one at each check.

**Steps**
1. Export `noticeStatusChange`. It calls `raise` and `end` of `Problems`, the module that keeps the problems of the person.
2. If the state changes from `online` to `offline` and `runningWorkspaces` is above 0, raise the problem `host-offline:<host id>` with the code `host-no-answer` and the outcome `failure`.
3. `what` is `The host "<name>" is offline. <n> workspaces were running on it.` The cause is the cause of the status. `next` is `Make sure that the host is on and has a network connection. Mindhead checks the host again every 45 seconds.`
4. If the state becomes `online`, end the key. A change between `offline` and `connecting` does nothing.
5. `createHostService` gets `problems` and `countRunning`, and calls the function for each new status of a host.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-47: a host that goes offline gives one message` | `src/controller/hosts/offline-notice.test.ts` | One `running` workspace and four bad checks give one event `raised` of `onChange` with the cause `Time limit` and `"build"` in `what`. |
| `HST-47: a host that comes back and goes away again gives a second message` | same | The events are `raised`, `ended` and `raised`, each with the key `host-offline:<host id>`. |
| `HST-47: a host without a running workspace gives no message` | same | With `countRunning` 0, `present()` is `[]` after the check. |

**Acceptance**

```sh
bun test src/controller/hosts/offline-notice.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The message has the name of the host, not its identifier.
- [ ] Only one module of the tree keeps the list of problems.

### M1-S2-T15 Report the programs of the machine at the first start

- Size: small
- Depends on: M1-S2-T14
- Implements: INS-11, INS-13
- Read: docs/specs/product/installation.md section 4.3
- Files: create `src/controller/installation/machine-programs.ts`; create `src/controller/installation/machine-programs.test.ts`
- Gives:
  - `ProgramReport` in `src/controller/installation/machine-programs.ts`: `type ProgramReport = { program: "podman" | "docker"; result: "found" | "absent" | "not known"; detail: string }`
  - `examineEngines` in `src/controller/installation/machine-programs.ts`: `examineEngines(programs: EnginePrograms): Promise<ProgramReport[]>`
  - `firstStartText` in `src/controller/installation/machine-programs.ts`: `firstStartText(reports: readonly ProgramReport[]): string[]`
  - `examineTools` in `src/controller/installation/machine-programs.ts`: `examineTools(find: (program: string) => boolean): { program: "git" | "ssh"; neededFor: string }[]`
- Uses:
  - `EnginePrograms` in `src/controller/hosts/select-engine.ts`: `type EnginePrograms = { podman: EngineAccess; docker: EngineAccess }` (M1-S2-T04)
  - `readEngineFacts` in `src/controller/hosts/engine-facts.ts`: `readEngineFacts(engine: EngineAccess): Promise<Outcome<EngineFacts, EngineRefusal>>` (M1-S2-T02)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `ENGINE_TEXTS` in `src/testing/fake-engine/texts.ts`: `const ENGINE_TEXTS: { podman: Record<"container" | "volume" | "network" | "image" | "object", string>; docker: Record<"container" | "volume" | "network" | "image" | "object", string>; noService: string }` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** One module tells which programs are on the machine and what the person does next.

**Steps**
1. Export `ProgramReport` and `examineEngines`. It calls `readEngineFacts` for the two programs. A `success` gives `found` with the version as `detail`. The cause `no_engine_program` gives `absent`. All else gives `not known`. `detail` is then the message of the result.
2. Export `firstStartText`. It has one line `<program>: <result> (<detail>)` for each program.
3. If no report is `found`, the last line is `Next step: add a remote host with "mindhead host add <user@host>", or install Podman 4.9 or newer.`
4. Export `examineTools`. It gives the absent programs. `git` is needed `to add projects and to publish work`, and `ssh` is needed `to use a remote host`. The product uses `Bun.which` for `find`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-11: each engine program is found, absent or not known` | `src/controller/installation/machine-programs.test.ts` | A fake Podman that answers, an absent path for Docker, and a fake Docker without its service give `found`, `absent` and `not known`. |
| `INS-11: without an engine the text has the next step` | same | Two reports with `absent` and `not known` give three lines. The last one is the text of step 3. With one `found` there are two lines. |
| `INS-13: an absent program is named with its use` | same | `find` that is `false` for `git` gives `[{ program: "git", neededFor: "to add projects and to publish work" }]`. The same for `ssh` with its use. |

**Acceptance**

```sh
bun test src/controller/installation/machine-programs.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The result `absent` never stands for an engine whose service does not answer.
- [ ] The module writes no log and no record.

### M1-S2-T15b Start the host checks with the controller

- Size: medium
- Depends on: M1-S2-T15
- Implements: INS-12
- Read: docs/specs/product/installation.md section 4.3
- Files: change `src/controller/components/start-controller.ts`; change `src/controller/components/start-controller.test.ts`; change `src/controller/diagnostics/events.ts`; change `scripts/dev/controller.ts`
- Gives:
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; clock: Clock; ids: IdSource; registry: SecretRegistry; problems: Problems; hosts: HostService; stop(): Promise<void> }`
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms }): Promise<Outcome<Controller, "start_failed">>`
  - `scripts/dev/controller.ts`: `bun scripts/dev/controller.ts [--seed] [--fatal] [--hosts] (prints READY <pid>, stops at SIGTERM)`
  - `Controller.hosts` in `src/controller/components/start-controller.ts`: `hosts: HostService`
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource }): Promise<Outcome<Controller, "start_failed">>` (M0-S4-T01)
  - `logEvents` in `src/controller/diagnostics/events.ts`: `const logEvents // one function per row of table 2 returning LogInput; hostState(host: string, from: string, to: string): LogInput; workspaceState has its own member signature` (M0-S4-T04)
  - `ensureLocalHost` in `src/controller/hosts/host-records.ts`: `ensureLocalHost(store: Store): Promise<Outcome<HostRecord, StoreRefusal>>` (M1-S2-T01)
  - `openHostRecords` in `src/controller/hosts/host-records.ts`: `openHostRecords(store: Store, ids: IdSource): HostRecords` (M1-S2-T01)
  - `createHostService` in `src/controller/hosts/host-service.ts`: `createHostService(deps: HostServiceDeps & { reconcile: ReconcileHost; problems: Problems; countRunning: (hostId: string) => number }): HostService` (M1-S2-T14)
  - `localAccess` in `src/controller/hosts/host-service.ts`: `localAccess(programs: EnginePrograms, clock: Clock, ids: IdSource): HostServiceDeps["accessOf"]` (M1-S2-T08)
  - `HostService` in `src/controller/hosts/host-service.ts`: `interface HostService // add, change, status, access, startChecks, stopChecks and view have their own member signatures` (M1-S2-T13)
  - `enginePrograms` in `src/controller/hosts/select-engine.ts`: `enginePrograms(route: HostRoute, clock: Clock): EnginePrograms` (M1-S2-T04)
  - `examineEngines` in `src/controller/installation/machine-programs.ts`: `examineEngines(programs: EnginePrograms): Promise<ProgramReport[]>` (M1-S2-T15)
  - `firstStartText` in `src/controller/installation/machine-programs.ts`: `firstStartText(reports: readonly ProgramReport[]): string[]` (M1-S2-T15)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** The controller has its local host from the first start, checks it, and starts also without an engine.

**Steps**
1. Give `startController` the option `programs`. Without it, the controller makes the local host and starts no check: the tests of other subsystems use this form.
2. After the store is open, call `ensureLocalHost`. Make the host service with `openHostRecords`, `localAccess`, a `reconcile` that does nothing and the problems of the controller. Without `programs`, `localAccess` gets `enginePrograms({ kind: "local" }, clock)`.
3. `countWorkspaces` counts the records of `workspaceKind` with the host. `countRunning` counts those with the state `running`.
4. With `programs`, call `startChecks`. `stop` calls `stopChecks` before it closes the store.
5. If the host `local` was absent before `ensureLocalHost`, this is the first start. With `programs`, call `examineEngines` and log each line of `firstStartText` with the new maker `machineEngines(line)` of `logEvents` (event `machine.engines`, level `info`). Do not wait for it before the controller is ready.
6. In `scripts/dev/controller.ts`, the option `--hosts` gives `enginePrograms({ kind: "local" }, systemClock)` as `programs`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-12: a machine without an engine still has a controller` | `src/controller/components/start-controller.test.ts` | `startController` with two absent programs gives `success`. The host `local` is in the store. After the first check, `hosts.status("local").state` is `offline`, and an entry `machine.engines` contains `mindhead host add`. |
| `INS-12: the engine report comes only at the first start` | same | After `stop` and a second start on the same home, the number of entries `machine.engines` is the same as before. |
| `INS-12: a controller without programs starts no engine command` | same | Without `programs`, the host `local` is in the store and its state is `connecting`. |

**Acceptance**

```sh
bun test src/controller/components/start-controller.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The controller has one object of the type `HostService`.
- [ ] No unit test calls the program `podman` of `PATH`.

**Common mistakes.** In a unit test, `podman` in `PATH` is a stub that fails the test. Give the programs of the fake engine, or paths that do not exist, through `programs`.

### M1-S2-T15c Add the demonstration of the local host

- Size: small
- Depends on: M1-S2-T12, M1-S2-T15b
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m1-s2.ts`
- Gives: none
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms }): Promise<Outcome<Controller, "start_failed">>` (M1-S2-T15b)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; clock: Clock; ids: IdSource; registry: SecretRegistry; problems: Problems; hosts: HostService; stop(): Promise<void> }` (M1-S2-T15b)
  - `EnginePrograms` in `src/controller/hosts/select-engine.ts`: `type EnginePrograms = { podman: EngineAccess; docker: EngineAccess }` (M1-S2-T04)
  - `enginePrograms` in `src/controller/hosts/select-engine.ts`: `enginePrograms(route: HostRoute, clock: Clock): EnginePrograms` (M1-S2-T04)
  - `examineEngines` in `src/controller/installation/machine-programs.ts`: `examineEngines(programs: EnginePrograms): Promise<ProgramReport[]>` (M1-S2-T15)
  - `firstStartText` in `src/controller/installation/machine-programs.ts`: `firstStartText(reports: readonly ProgramReport[]): string[]` (M1-S2-T15)
  - `HostService.view` in `src/controller/hosts/host-service.ts`: `view(hostId: string): Outcome<HostView, "not_found">` (M1-S2-T13)
  - `hostLines` in `src/shared/host-view.ts`: `hostLines(view: HostView, now: number): string[]` (M1-S2-T13)
  - `mayStartOn` in `src/controller/hosts/start-permission.ts`: `mayStartOn(host: HostRecord, status: HostStatus): Outcome<StartWarning[], StartRefusal>` (M1-S2-T12)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** One script shows the deliveries of the sprint on this machine.

**Steps**
1. Make a temporary `MINDHEAD_HOME`. Step 1 calls `examineEngines(enginePrograms({ kind: "local" }, systemClock))` and prints the lines of `firstStartText`.
2. Step 2 calls `startController` with these programs, waits until `hosts.status("local")` has the state `online`, and prints `hostLines` of `hosts.view("local")`.
3. Step 3 prints the result of `mayStartOn` for the record and the status of the host.
4. Step 4 stops the controller and starts it again with the program `/absent/podman` for the two engines. It waits for the state `offline` and prints `hostLines` again. The line of the containers is `containers: not known: no engine program answers on this host`.
5. Step 5 prints the host record as it was after the first `stop`, and as it is now. `engine`, `mark` and `lastGoodCheck` are equal.
6. Print `STEP <n> OK: <text>` after each step and `M1-S2 DEMO PASSED` as the last line. Exit with 1 at the first step whose result is different. In a `finally` block, stop the controller and remove the directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m1-s2.ts
bun run check
```

Expected: `STEP 1 OK` to `STEP 5 OK` and the last line `M1-S2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script leaves no process and no directory.
- [ ] The volume `mindhead-host` stays: no code removes it.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| ENG-28 | `mindhead status` prints the lines of `src/shared/host-view.ts`. | M3-S2 |
| ENG-28 | The window shows that the containers of a host are not known. | M4-S12 |
| ENG-29 | The usage values and the blocked connections of a workspace use `showKnown` in each client. | M4-S12 |
| ENG-30 | The window shows no zero and no empty list for a workspace value that is not known. | M4-S12 |
| ENG-31 | The cause comes after the words in the window. | M4-S12 |
| HST-6 | Two real SSH targets with the same port. | M3-S16 |
| HST-8 | A real remote host without a connection. | M3-S16 |
| HST-9 | The client shows `ssh <target>` for a real unknown SSH host key. | M3-S13 |
| HST-14 | `mindhead host` prints the cause for each engine. | M3-S15 |
| HST-22 | The clients print the warning of `HostView`. | M3-S15 |
| HST-42 | `mindhead host` prints each load value with its time. | M3-S15 |
| HST-42 | The window shows each load value with its time. | M4-S12 |
| HST-43 | A start of a workspace continues without a load value. | M2-S11 |
| HST-44 | The client shows the warning before a start. | M3-S15 |
| HST-45 | A main container that ended outside Mindhead gets the shown state `stopped` after one host check. | M2-S8 |
| HST-47 | The test with a real workspace in the state `running`. | M2-S8 |
| HST-48 | `mindhead host` prints the time of the last good check. | M3-S15 |
| HST-53 | A request for a workspace on such a host makes no object. | M2-S11 |
| HST-56 | A request for a workspace on such a host makes no container. | M2-S11 |
| HST-57 | The client shows the cause with the code `seccomp-absent`. | M3-S15 |
| INS-12 | The window opens without an engine and shows the step that adds a remote host. | M4-S12 |
| INS-13 | The CLI prints the absent program and its use at its start. | M3-S15 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M1-S2
podman volume inspect mindhead-host --format '{{index .Labels "mindhead.host"}}'
```

Expected: the first three commands exit with 0; `bun run trace` prints `0 requirements without a test`; the last command prints 32 hexadecimal digits.

## Demonstration

```sh
bun scripts/dev/demo-m1-s2.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 1 names Podman as `found` with its version. Step 2 shows `online` and three load values with their age. Step 4 shows `offline` and `not known: no engine program answers on this host`. The last line is `M1-S2 DEMO PASSED`.
