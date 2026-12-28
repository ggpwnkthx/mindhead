# M1-S2 Local host

Milestone: M1 hosts
Sprint: M1-S2
Depends on: M1-S1
Requirements: ENG 24-31, 37; HST 1-22, 41-48, 51-53, 56-57; INS 11-13
Specifications: docs/specs/hosts/engine-results.md, docs/specs/hosts/hosts.md, docs/specs/product/installation.md
Tasks: 15
New dependencies: none

## Goal

The controller has the local host in its store, examines it, selects its engine and checks it every 45 seconds.
Each value of a host that the controller could not read is shown as not known with its cause.
A function decides from these values if a workspace can start on the host.

## Prerequisites

```sh
bun run check
bun run test:e2e
grep -rn "^export" src/controller/store src/shared/records | head -40
```

Expected: exit code 0 for the first two commands; the third command prints the functions of the store and the schemas of the records, among them the schema of the host record.

## Deliveries

- D1: A person can add the local host through the controller function, and the store keeps it (M1-S2-T01, M1-S2-T07, M1-S2-T08).
- D2: The examination reports the engine kind, version and mode, and refuses an engine below its minimum version, HST-10 to HST-15 (M1-S2-T02, M1-S2-T03, M1-S2-T04, M1-S2-T05, M1-S2-T12).
- D3: The host has the states of HST-45 to HST-48, and a failed read never changes a state to a fact, ENG-24 to ENG-28 and ENG-37 (M1-S2-T09, M1-S2-T10, M1-S2-T14).
- D4: The first start reports each engine program as found, absent or not known, INS-11 to INS-13 (M1-S2-T15).
- D5: The load values of the host are read and shown with their time, HST-41 to HST-44 (M1-S2-T11, M1-S2-T12, M1-S2-T13).
- D6: Two names for one engine are found through the host mark, HST-51 to HST-53 (M1-S2-T06, M1-S2-T12).

## Tasks

### M1-S2-T01 Keep the local host in the store

- Size: medium
- Depends on: none
- Implements: HST-1
- Read: docs/specs/hosts/hosts.md section 4.1; docs/specs/interfaces/data-model.md table 1 rows "Local host identifier" and "Host name", table 2 row "Host"
- Files: create `src/controller/hosts/host-records.ts`; create `src/controller/hosts/host-records.test.ts`

**Goal.** Each controller has the record of the local host from its first start, and one module gives all other code the host records.

**Steps**
1. Run `grep -rn "^export" src/controller/store src/shared/records`. Use the host schema and the functions that open the store, read a record, list the records of a kind and write in a transaction. This file is the only file of `src/controller/hosts/` that imports them.
2. Export `type HostRecord` as the type of that schema. The cards of this sprint use these field names: `id`, `name`, `ssh?: { target; port?; identityFile? }`, `engine?: "podman" | "docker"`, `logins: boolean`, `maxWorkspaces`, `mark?: string` and `lastGoodCheck?: number`. If the schema has a different name for one of them, map it in this file and nowhere else.
3. Export `openHostRecords(store): HostRecords` with `list(): HostRecord[]`, `get(id): Found<HostRecord>`, `add(record): Outcome<HostRecord, ...>`, `update(id, change: (old: HostRecord) => HostRecord): Outcome<HostRecord, ...>` and `remove(id): Outcome<true, "local_host" | ...>`. The other reasons are those of the store.
4. Export `LOCAL_HOST_ID = "local"` and `ensureLocalHost(records: HostRecords): Outcome<HostRecord, ...>`. If the record is absent, it adds it with the name `This machine`, `logins: true`, no `ssh` and no `engine`. If the record is there, it changes nothing.
5. `remove(LOCAL_HOST_ID)` gives `failure("local_host", ...)` and changes nothing.
6. Use the workspace maximum default of the schema. If the schema has none, use the constant `DEFAULT_MAX_WORKSPACES = 20` in this file with the comment `PRF-28, L-14 of Performance`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-1: an empty store gets the local host` | `src/controller/hosts/host-records.test.ts` | After `ensureLocalHost` on a new store, `list()` has one record with the identifier `local` and the name `This machine`. A second call adds nothing. |
| `HST-1: the local host cannot be removed` | same | `remove("local")` gives `failure` with `local_host`, and the record is there after the store is closed and opened again. |
| `HST-1: a new name of the local host stays` | same | After `update("local", ...)` with a new name, `ensureLocalHost` keeps the new name. |

**Acceptance**

```sh
bun test src/controller/hosts/host-records.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `HostRecords` has no function that returns `null` or `undefined`.
- [ ] Each write goes through the transaction function of the store.

**Out of scope.** The rules for a new host (M1-S2-T07).

### M1-S2-T02 Read the data of an engine

- Size: medium
- Depends on: M1-S2-T01
- Implements: HST-20
- Read: docs/specs/hosts/hosts.md section 4.3 with table 1
- Files: create `src/shared/known.ts`; create `src/shared/known.test.ts`; create `src/controller/hosts/engine-facts.ts`; create `src/controller/hosts/engine-facts.test.ts`; create `tests/e2e/hosts.test.ts`

**Goal.** The controller reads the version, the mode and the security functions of Podman and of Docker into one type, with "not known" for each value that is absent.

**Steps**
1. In `known.ts`, export `type Known<T> = { known: true; value: T; at: number } | { known: false; cause: string }` with the makers `known(value, at)` and `notKnown(cause)`. `at` is the time of the read from the `Clock`.
2. In `engine-facts.ts`, export `type EngineFacts = { kind: "podman" | "docker"; version: Known<string>; rootless: Known<boolean>; userNamespace: Known<boolean>; seccomp: Known<boolean>; apparmor: Known<boolean>; selinux: Known<boolean>; volumeLocation: Known<string>; remoteClient: Known<boolean> }`.
3. Export `ENGINE_EXAMINATION_LIMIT_MS = 30000 // HST-20` and `readEngineFacts(engine: EngineAccess): Promise<HostOutcome<EngineFacts, EngineRefusal>>`. It calls `readEngine` of `src/controller/engine-results/engine.ts` with `info --format json` and this limit. `EngineAccess`, `parseJsonOutput` and `EngineRefusal` are in the same directory.
4. For Podman: `version.Version`, `host.security.rootless`, `host.security.seccompEnabled`, `host.security.apparmorEnabled`, `host.security.selinuxEnabled`, `store.volumePath`, `host.serviceIsRemote`. The user namespace is on if `rootless` is `true`.
5. For Docker: `ServerVersion`, and `SecurityOptions`, a list of texts such as `name=seccomp,profile=builtin`. `rootless`, `seccomp`, `apparmor` and `selinux` are `true` if the list has the same name. `userNamespace` is `true` if the list has `userns` or `rootless`. The volume location is `DockerRootDir`.
6. A field that is absent or has the wrong type gives `notKnown("the engine did not give <field>")`. A list `SecurityOptions` that is absent makes each of its five facts not known, not `false`.
7. If the Docker answer has a list `ServerErrors` that is not empty, give `hostUnknown("no_connection_to_engine_service", <the texts>)`, also with exit code 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-20: the read of an engine ends after 30 seconds` | `src/controller/hosts/engine-facts.test.ts` | A fake engine that hangs gives `unknown` with `time_limit` at 30000 ms of the `TestClock`, and is open at 29999 ms. |
| `HST-16: Podman and Docker answers give the same facts` | same | One recorded JSON answer for each engine gives the version and `true` or `false` for each function. |
| `HST-17: a field that is absent is not known` | same | Without `seccompEnabled`, and without `SecurityOptions`, the facts are `known: false` with a cause that names the field. |
| `ENG-5: a Docker program without its service gives no facts` | same | Exit code 0 with `ServerErrors` gives `unknown` with `no_connection_to_engine_service`. |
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
- Read: docs/specs/hosts/hosts.md section 4.3 with table 1, section 4.5 with table 2, section 4.10
- Files: create `src/controller/hosts/system-facts.ts`; create `src/controller/hosts/system-facts.test.ts`; change `tests/e2e/hosts.test.ts`

**Goal.** One small shell command reads the facts of the machine, and an absent, empty or refused value is not known.

**Steps**
1. Export `SYSTEM_READ_LIMIT_MS = 25000 // HST-19` and `type SystemFacts` with these fields, each a `Known<...>` of `src/shared/known.ts`: `processor: "x86_64" | "arm64"`, `processors: number`, `memoryBytes: number`, `system: string`, `maxUserNamespaces: number`, `appArmorRestrictsUserNamespaces: "yes" | "no" | "no_such_setting"`, `podmanAppArmorProfile: boolean`, `tunDevice` and `fuseDevice: "open" | "closed" | "absent"`, `kernelSeccomp: boolean`, `endsProcessesAtLogout: boolean`.
2. Export the constant `SYSTEM_READ_SCRIPT`, a text for `sh -c` that prints one line `<name>=<value>` for each fact. An error of one read prints `<name>=` and the script continues. Send all error output to `/dev/null`.
3. Use these reads: `uname -m`; `getconf _NPROCESSORS_ONLN`; `MemTotal` of `/proc/meminfo`; `ID` and `VERSION_ID` of `/etc/os-release`; `/proc/sys/user/max_user_namespaces`; `/proc/sys/kernel/apparmor_restrict_unprivileged_userns`; `/etc/apparmor.d/podman`; `stat -L -c %a` of `/dev/net/tun` and `/dev/fuse`; `errno` in `/proc/sys/kernel/seccomp/actions_avail`.
4. For a file that can be absent, the script first examines its directory. If the directory is readable and the file is not in it, it prints `absent`. If the directory is not readable, it prints an empty value.
5. For the logout: without the directory `/run/systemd/system`, print `no`. With it, print `no` or `yes` from `loginctl show-user "$(id -un)" --property=Linger --value` (`yes` for linger means that processes stay). Each other answer prints an empty value.
6. Export `parseSystemFacts(text: string, at: number): SystemFacts`. It is pure. A device is `open` if its mode gives read and write to all accounts. An absent line, an empty value and a value of the wrong form give `notKnown("the host did not give <name>")`.
7. Export `readSystemFacts(route, clock): Promise<HostOutcome<SystemFacts, never>>`, which calls `readHostProgram(route, clock, ["sh", "-c", SYSTEM_READ_SCRIPT], SYSTEM_READ_LIMIT_MS)` of `src/controller/engine-results/engine.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-17: an error and an empty text give not known` | `src/controller/hosts/system-facts.test.ts` | A text without the line of `/dev/fuse` and with an empty `max_user_namespaces` gives `known: false` for these two facts and `known: true` for the others. |
| `HST-17: an absent device is a fact and an unreadable one is not` | same | `absent` gives `known: true` with the value `absent`. The mode `666` gives `open`, the mode `600` gives `closed`. |
| `HST-19: the read of the operating system ends after 25 seconds` | same | With the shell route and a prefix that hangs, the result is `unknown` with `time_limit` at 25000 ms of the `TestClock`. |
| `HST-16: the script reads each fact of this machine` | `tests/e2e/hosts.test.ts` | On a real host, each fact of `SystemFacts` is compared with a direct read of the test: `uname -m`, `nproc`, `/proc/meminfo`, the two device modes and the kernel values. |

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

**Goal.** Without a selection of a person, the controller takes the first engine that answers in a fixed sequence, and keeps the cause for each engine that does not.

**Steps**
1. Export `type EnginePrograms = { podman: EngineAccess; docker: EngineAccess }`, the two ways to call an engine on one host.
2. Export `type EngineAttempt = { kind: "podman" | "docker"; result: HostOutcome<EngineFacts, EngineRefusal> }` and `type Selection = { selected: Found<EngineFacts>; attempts: EngineAttempt[] }`.
3. Export `selectEngine(programs: EnginePrograms, stored: "podman" | "docker" | undefined): Promise<Selection>`. It uses `readEngineFacts` of `engine-facts.ts`.
4. If `stored` has a value, read only that engine. `selected` is absent if it does not answer. Send no command of the other engine.
5. Else read the two engines at the same time. Take Podman if it answers and `rootless` is known and `true`. Else take Docker if it answers. Else take Podman if it answers. If `rootless` of Podman is not known, treat it as Podman with root privileges in this sequence.
6. Export `engineCauses(attempts: EngineAttempt[]): { engine: "Podman" | "Docker"; cause: string }[]` for each attempt that is not `success`. The cause is the text of the host cause, then the external text if there is one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-11: the first engine of the sequence that answers is selected` | `src/controller/hosts/select-engine.test.ts` | A table of the eight combinations of rootless Podman, Docker and Podman with root privileges, with two fake engines. Each combination gives the engine of the sequence of HST-11, or none. |
| `HST-10: a selected engine is the only one that gets a command` | same | With `stored` as `docker` and two engines that answer, `calls()` of the fake Podman is empty. |
| `HST-14: each engine has its own cause` | same | Podman gives an unknown error text and Docker does not reach its service. `engineCauses` has two entries with two different causes. |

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
- Read: docs/specs/hosts/hosts.md sections 4.3 and 4.4; docs/specs/interfaces/data-model.md section 4 "Values that the controller can read again"
- Files: create `src/controller/hosts/examination.ts`; create `src/controller/hosts/examination.test.ts`

**Goal.** One function does the host examination with its two reads, stores the selected engine one time, and gives the facts with the time of their read.

**Steps**
1. Export `type HostFacts = { engine: EngineFacts; system: SystemFacts; at: number }` and `type HostAccess = { route: HostRoute; programs: EnginePrograms; clock: Clock }`.
2. Export `type ExaminationFailure = "no_engine_answers"` and `examineHost(access: HostAccess, records: HostRecords, hostId: string): Promise<HostOutcome<HostFacts, ExaminationFailure>>`.
3. Do the two reads at the same time: `readSystemFacts` of `system-facts.ts` and `selectEngine(programs, record.engine)` of `select-engine.ts`. Use no answer of an earlier examination.
4. If no engine answers, give `hostFailure("no_engine_answers", <the causes of engineCauses, one in each line>)` if each engine program is absent, else `hostUnknown` with the host cause of the stored engine or of Podman. Do not change the record.
5. If the system read is `unknown`, keep the engine facts and give each field of `SystemFacts` the value `notKnown(<cause>)`. The examination is then still a success, because the engine answered.
6. After the first success, store the kind of the selected engine in `engine` of the host record with `HostRecords.update`. If the record has an engine, do not change it.
7. Export `MINIMUM_ENGINE_VERSIONS = { podman: "4.9", docker: "27.1" }` with the comment `PRD-26, table 5 of Product definition` and `engineIsOldEnough(facts: EngineFacts): Known<boolean>`. Compare the two first numbers as numbers. A version that is not readable is not known.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-12: the first good examination stores the engine` | `src/controller/hosts/examination.test.ts` | With rootless Podman and Docker, the record gets `engine: "podman"`. A failed first examination stores no engine. |
| `HST-13: a stored engine is not replaced` | same | After a stored `podman`, only Docker answers. The result is not `success`, the record still has `podman`, and the fake Docker got no command. |
| `HST-17: an examination without system facts keeps the engine facts` | same | The system read hangs. The result is `success`, and each field of `system` is not known with the cause `time limit`. |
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

**Goal.** Each engine has one volume with a random value, so that the controller finds one engine behind two names.

**Steps**
1. Export `HOST_MARK_VOLUME = "mindhead-host"` and `HOST_MARK_LABEL = "mindhead.host"`.
2. Export `readOrMakeHostMark(engine: EngineAccess, ids: IdSource): Promise<HostOutcome<string, "mark_not_valid" | EngineRefusal>>`. It uses `ensureObject(engine, { object, args, isOurs })` of `src/controller/engine-results/make-object.ts` with `volume create --label mindhead.managed=1 --label mindhead.host=<value> mindhead-host`.
3. Make the value from `ids.randomBytes(16)` as 32 hexadecimal digits. Read the value from the label of the volume after the command, not from the value that the controller made: a second controller can be faster.
4. A volume whose label is absent or does not match `^[0-9a-f]{32}$` gives `failure` with `mark_not_valid`. Do not remove or replace it.
5. In `examineHost`, after a good engine read, call this function and add `mark: Known<string>` to `HostFacts`. A `failure` or `unknown` gives `notKnown(<cause>)`; the examination stays a success.
6. If the record has no `mark` and the value is known: look for a different host record with the same `mark`. If there is one, give `hostFailure("same_engine", <name of the stored host>)`. Else store the mark in the record. Add `"same_engine"` to `ExaminationFailure`.
7. If the record has a `mark` and the known value is different, keep the record, and give `notKnown("the engine has the mark of a different host")` as the fact.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-51: an examination makes the mark one time` | `src/controller/hosts/host-mark.test.ts` | The volume is absent for the fake engine. One `volume create` has a label value of 32 hexadecimal digits. A second examination sends no `volume create`. |
| `HST-51: the value of the engine wins` | same | `volume create` answers, but the next `inspect` gives a different value. The result has the value of the engine. |
| `HST-52: a second name for one engine is refused` | same | Two host records with fake engines that give the same mark. The second examination gives `failure` with `same_engine` and the name of the first host. |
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
- Read: docs/specs/hosts/hosts.md section 4.2 and section 4.12; docs/specs/interfaces/data-model.md table 1 row "Host name"
- Files: create `src/controller/hosts/host-values.ts`; create `src/controller/hosts/host-values.test.ts`

**Goal.** The controller refuses a host with a bad value before it writes a record, and names the value.

**Steps**
1. Export `type NewHost = { target: string; name?: string; port?: number; identityFile?: string; engine?: "podman" | "docker"; logins?: boolean }` and `type HostChange = { name?: string; engine?: "podman" | "docker"; logins?: boolean; maxWorkspaces?: number }`.
2. Export `type HostRefusal = "port_not_valid" | "identity_file_not_readable" | "name_not_valid" | "name_in_use" | "target_in_use" | "target_not_valid" | "host_in_use" | "maximum_not_valid"`.
3. Export `checkNewHost(input: NewHost, others: HostRecord[], canRead: (path: string) => boolean): Outcome<{ name: string; ssh: { target: string; port?: number; identityFile?: string } }, HostRefusal>`. The caller gives `canRead`, thus the function is pure.
4. The port is an integer from 1 to 65535. The target is not empty and does not start with `-`; M3-S13 adds the full pattern of TRN-8.
5. Without a name, make it from the target: the part after the last `@`, up to the first `.`, `:` or `%`. If a host has this name, add `-2`, `-3` and so on, in the limit of 100 characters.
6. A name has 1 to 100 characters without control characters. Compare names without a difference between capital and small letters. For `name_in_use` and `target_in_use`, the message names the other host.
7. A host with the same target and the same port gives `target_in_use`. An absent port counts as the port 22.
8. Export `checkHostChange(host: HostRecord, change: HostChange, others: HostRecord[], workspaceCount: number): Outcome<HostRecord, HostRefusal>`. A different `engine` with `workspaceCount` above 0 gives `host_in_use`. The maximum is an integer from 1 to 100.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-2 HST-3: a bad port and an absent key file are refused` | `src/controller/hosts/host-values.test.ts` | The ports 0, 65536 and 1.5 give `port_not_valid`. A path for which `canRead` is `false` gives `identity_file_not_readable`. |
| `HST-4: the name comes from the target` | same | `a@build.example` gives `build`. If `build` is in use, it gives `build-2`. |
| `HST-5: a name in use is refused` | same | `Build` and `build` are the same name. The message names the first host. |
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
- [ ] Each refusal names the setting and the value in its message.

### M1-S2-T08 Add a host, then examine it

- Size: medium
- Depends on: M1-S2-T06, M1-S2-T07
- Implements: HST-7, HST-8, HST-9
- Read: docs/specs/hosts/hosts.md sections 4.2, 4.7 and 4.10
- Files: create `src/controller/hosts/host-service.ts`; create `src/controller/hosts/host-service.test.ts`; create `src/controller/hosts/host-state.ts`

**Goal.** A new host is in the store before its first examination, and stays there with the cause if the examination fails.

**Steps**
1. In `host-state.ts`, export `type HostState = "connecting" | "online" | "offline"` and `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; mark?: Known<string> }`. The status is in memory, not in the store.
2. In `host-service.ts`, export `type HostServiceDeps = { records: HostRecords; clock: Clock; ids: IdSource; accessOf: (host: HostRecord) => Outcome<HostAccess, "not_supported">; countWorkspaces: (hostId: string) => number; canRead: (path: string) => boolean }` and `createHostService(deps): HostService`.
3. `HostService.add(input: NewHost): Promise<Outcome<{ host: HostRecord; status: HostStatus }, HostRefusal | "same_engine">>`: check the values with `checkNewHost`, write the record with a new identifier of 10 hexadecimal digits, set the state `connecting`, then call `examineHost`.
4. A successful examination gives the state `online` with the facts. A failed or unknown one gives `offline` with the cause, and the record stays. The result of `add` is `success` in the two cases.
5. If the examination gives `same_engine`, delete the new record and give `failure("same_engine", <message that names the two hosts>)`.
6. Export the function `sshHint(target: string, externalText: string): string | undefined`. If the text contains `Host key verification failed` or `authenticity of host`, it gives `ssh <target>`. Put the result into `hint` of the status.
7. The default `accessOf` of the product gives the route `local` with the programs `podman` and `docker` for a host without `ssh`, and `failure("not_supported", "remote hosts come with M3-S13")` for a host with `ssh`. The state is then `offline` with this cause.
8. `HostService.change(hostId, change: HostChange)` uses `checkHostChange` with `countWorkspaces`, and `HostService.status(hostId): HostStatus` gives the present status. A host without a status since the start of the controller is `connecting`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-7: the record is in the store before the first command` | `src/controller/hosts/host-service.test.ts` | In the first call of `observe`, `records.list()` already has the new host. |
| `HST-8: a host without a connection stays with its cause` | same | The route is a shell route whose prefix exits with 255. `add` gives `success`; the host is in the list, `offline`, with the cause `no connection to the host`. |
| `HST-9: an unknown host key gives the command that shows it` | same | The prefix writes `Host key verification failed.` and exits with 255. `hint` is `ssh a@build.example`. |
| `HST-52: a second name for one engine leaves one host` | same | The second `add` gives `failure` with `same_engine`, the message has the two names, and the store has only the first host. |
| `HST-15: a change of the engine is refused through the service` | same | With `countWorkspaces` 1, `change(id, { engine: "docker" })` gives `failure` and the record stays the same. |

**Acceptance**

```sh
bun test src/controller/hosts/host-service.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `add` writes no part of a refused host to the store.
- [ ] The status of a host has a cause each time that the state is `offline`.

**Common mistakes.** Do not delete the record after a failed examination. Only `same_engine` deletes it.

### M1-S2-T09 Do one host check

- Size: medium
- Depends on: M1-S2-T08
- Implements: ENG-24, ENG-26, ENG-37, HST-45, HST-48
- Read: docs/specs/hosts/engine-results.md section 4 "Host checks"; docs/specs/hosts/hosts.md section 4.10
- Files: create `src/controller/hosts/host-check.ts`; create `src/controller/hosts/host-check.test.ts`; change `src/controller/hosts/host-state.ts`

**Goal.** One host check asks the engine for its version and for the container list, and sets the state of the host from the answers only.

**Steps**
1. Add to `HostStatus`: `containers: Known<ContainerData[]>` and `lastGoodCheck?: number`. Before the first check, `containers` is `notKnown("no host check since the start")`.
2. Export `type ReconcileHost = (hostId: string, containers: readonly ContainerData[]) => Promise<void>`. M2-S8 gives the function that compares the list with the stored states. Until then the product gives a function that does nothing.
3. Export `checkHost(access: HostAccess, engine: EngineAccess, status: HostStatus, reconcile: ReconcileHost, hostId: string): Promise<HostStatus>`. `engine` is the access for the stored engine of the host.
4. First send `version --format json` with `readEngine` of `src/controller/engine-results/engine.ts`. If the result is not `success`, return the state `offline` with the cause, keep `lastGoodCheck`, and set `containers` to `notKnown(<cause>)`. Send no second command.
5. If `version` answers, the state is `online`. Set `lastGoodCheck` to `clock.now()` and store it in the host record.
6. Then call `listContainers(engine)`. `success` sets `containers` to `known(list, now)` and calls `reconcile` with the list. `failure` or `unknown` sets `containers` to `notKnown(<cause>)`, keeps the state `online` and does not call `reconcile`.
7. An answer of `version` that is not readable JSON is not an answer: the state is `offline` with the cause `answer not readable`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-24: an engine without an answer makes the host offline` | `src/controller/hosts/host-check.test.ts` | Each command hangs. The state is `offline` with the cause `time limit`. `lastGoodCheck` keeps its earlier value. |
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

**Goal.** Each host has its own loop of checks, and a host that comes back is examined before the controller uses it.

**Steps**
1. Export `CHECK_INTERVAL_MS = 45000 // ENG-25`.
2. Export `startCheckLoop(deps: { clock: Clock; check: () => Promise<HostStatus>; examine: () => Promise<HostStatus>; onStatus: (status: HostStatus) => void }): { stop(): void }` for one host. The loops of two hosts share nothing.
3. The interval is from the start of one check to the start of the next. If a check takes longer than the interval, the next one starts immediately after it, and never two at the same time for one host.
4. A check of a host in the state `online` calls `check`. For a host in the state `offline` or `connecting`, call `examine` first. If the examination is a success, the state stays `connecting` until `check` also ends, and then becomes the state that `check` gives.
5. Thus a host never goes from `offline` to `online` without new facts. The old facts are removed from the status when the host becomes `offline`.
6. A read that was not known is sent again at the next check, because each check sends the two reads again. Keep no list of failed reads.
7. In `host-service.ts`, add `startChecks(): void` and `stopChecks(): void`. A new host gets its loop at its addition, and a removed host loses it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-25: two checks are not more than 45 seconds apart` | `src/controller/hosts/check-loop.test.ts` | With a `TestClock`, record the start time of ten checks that take 0 to 10 seconds each. Each difference is 45000 ms or less. |
| `ENG-27: a value that was not known is read again` | same | The first `ps` hangs and the second answers. After two checks, `containers` is known. |
| `HST-21: a host that comes back is examined first` | same | A host becomes `offline`, its engine version changes, and it answers again. The first `online` status has the new version. No status with `online` has the old one. |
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

- Size: small
- Depends on: M1-S2-T09
- Implements: HST-41
- Read: docs/specs/hosts/hosts.md section 4.9 with table 4
- Files: create `src/controller/hosts/load.ts`; create `src/controller/hosts/load.test.ts`; change `src/controller/hosts/host-check.ts`; change `src/controller/hosts/host-state.ts`; change `tests/e2e/hosts.test.ts`

**Goal.** Each check of an online host also reads the processor load, the free memory and the free space for volumes.

**Steps**
1. Export `type HostLoad = { processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number>; startsInProgress: number; failedStarts: number }`.
2. Export `readLoad(route: HostRoute, clock: Clock, volumeLocation: Known<string>, starts: { inProgress: number; failedInLastHour: number }): Promise<HostLoad>`.
3. Send one command with `readHostProgram` of `src/controller/engine-results/engine.ts` and the time limit 25000 ms: `sh -c <script> sh <location>`. The script prints the first word of `/proc/loadavg`, the value `MemAvailable` of `/proc/meminfo`, and the available kibibytes of `df -P -k "$1"`, as lines `<name>=<value>`.
4. If the volume location is not known, leave out `df` and give `freeVolumeBytes` the value `notKnown("the location of the volumes is not known")`.
5. An empty value or a value that is not a number gives `notKnown("the host did not give <name>")`. If the command gives `unknown`, the three values are not known with its cause.
6. Add `load?: HostLoad` to `HostStatus`. `checkHost` calls `readLoad` after the container list, only for an `online` host. A failed read changes neither the state nor the list.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-41: each check of an online host reads the load again` | `src/controller/hosts/load.test.ts` | Two checks with different answers give two loads with two times. A check of an `offline` host sends no such command. |
| `HST-41: a value that is absent is not known and the others stay` | same | An output without `MemAvailable` gives `known: false` for the free memory only. |
| `ENG-30: a load that was not read is not zero` | same | A command that hangs gives three values with `known: false`, and no value 0. |
| `HST-41: the real host gives its load` | `tests/e2e/hosts.test.ts` | The free memory is above 0 and not above the total of `/proc/meminfo`. The free space agrees with `df` of the test in a limit of 1 gigabyte. |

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
- Read: docs/specs/hosts/hosts.md sections 4.4 and 4.9; docs/specs/interfaces/server-interface.md the row `seccomp-absent` of the table of error codes
- Files: create `src/controller/hosts/start-permission.ts`; create `src/controller/hosts/start-permission.test.ts`

**Goal.** One pure function gives the refusal or the warnings for a start on a host. The start of M2-S7 calls it before it makes an object.

**Steps**
1. Export `type StartRefusal = "host_not_online" | "engine_too_old" | "engine_version_not_known" | "seccomp_absent" | "seccomp_not_known" | "mark_not_known"` and `type StartWarning = { warning: "little_free_space"; message: string }`.
2. Export `LOW_VOLUME_SPACE_BYTES = 5_000_000_000 // HST-44`.
3. Export `mayStartOn(host: HostRecord, status: HostStatus): Outcome<StartWarning[], StartRefusal>`. Examine in this sequence: the state is `online`; `engineIsOldEnough` of `examination.ts`; seccomp; the host mark.
4. Seccomp is supported only if `facts.engine.seccomp` and `facts.system.kernelSeccomp` are both known and `true`. If one of them is known and `false`, give `seccomp_absent`. Else give `seccomp_not_known`.
5. A mark that is not known gives `mark_not_known`, also if the record has an earlier value.
6. Each message has three sentences: `No workspace can start on the host "<name>".`, `Cause: ...` and `Next step: ...`. The two seccomp messages have the word `seccomp`. The message for `engine_too_old` has the version of the engine and the minimum version.
7. If the free space is known and below the limit, add the warning with the free space in gigabytes. If a load value is not known, add no warning and no refusal.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-56 HST-57: a host without seccomp gets no workspace` | `src/controller/hosts/start-permission.test.ts` | `seccomp` `false` gives `seccomp_absent`. `seccomp` not known gives `seccomp_not_known`. The two messages name seccomp and the host. |
| `HST-53: a host whose mark is not known gets no workspace` | same | `mark` with `known: false` gives `mark_not_known`. |
| `HST-43: a load value that is not known does not refuse a start` | same | The three load values are not known. The result is `success` with no warning. |
| `HST-44: little free space gives a warning before the start` | same | 4000000000 bytes give one warning. 6000000000 bytes and 5000000000 bytes give none. |
| `PRD-26: an engine below its minimum version gets no workspace` | same | Podman 4.8 gives `engine_too_old` with `4.8` and `4.9` in the message. |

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
- Files: change `src/shared/known.ts`; change `src/shared/known.test.ts`; create `src/shared/host-view.ts`; create `src/shared/host-view.test.ts`; change `src/controller/hosts/host-service.ts`

**Goal.** One shared module makes the lines that each client shows for a host, so that the command line and the window use the same words.

**Steps**
1. In `known.ts`, export `showKnown<T>(value: Known<T>, format: (value: T) => string): string`. A known value gives `format(value)`. Each other value gives `not known: <cause>`.
2. In `host-view.ts`, export `type HostView = { id: string; name: string; state: string; cause?: string; hint?: string; lastGoodCheck?: number; engine: Known<string>; containerCount: Known<number>; load: { processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number>; startsInProgress: number; failedStarts: number }; warnings: string[] }`. It is plain data without a type of the controller.
3. Export `hostLines(view: HostView, now: number): string[]`. It gives one line for the state, one for the engine, one for the containers, and one for each load value.
4. Each load value that is known also has its age, as `(read 12 s ago)`. An `offline` host has the line `last good check: <time in UTC>`, or `no good check yet`.
5. For an `online` host whose containers are not known, the line is `containers: not known: <cause>`, and `warnings` has the same fact as one sentence.
6. In `host-service.ts`, add `view(hostId): Outcome<HostView, "not_found">`, made from the record and the status.
7. Add a warning to `warnings` if the engine is rootless and `facts.system.endsProcessesAtLogout` is known and `true`. It tells that the containers of the host end at the logout, and gives the command `loginctl enable-linger <account>`. Take the account from the user part of the SSH target, else from `os.userInfo()`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-29 ENG-31: a value that is not known shows the words and the cause` | `src/shared/known.test.ts` | `showKnown(notKnown("no connection to the host"), String)` is `not known: no connection to the host`. |
| `ENG-28: the containers of an online host can be not known` | `src/shared/host-view.test.ts` | A view with `online` and unknown containers gives the line `containers: not known: time limit` and one warning. |
| `ENG-30: a load that is not known shows no zero and no empty text` | same | The three lines contain `not known:` and no digit. The number 0 for the starts in progress is shown as `0`. |
| `HST-42: each load value has the time of its read` | same | A value that was read at 1000 and a `now` of 13000 give `(read 12 s ago)`. |
| `HST-22: a host that ends processes at logout has a warning with the repair` | same | A rootless engine with the fact `true` gives a warning with `loginctl enable-linger`. With `false`, not known, or an engine with root privileges, there is none. |

**Acceptance**

```sh
bun test src/shared/known.test.ts src/shared/host-view.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The words `not known` are made in `showKnown` only.
- [ ] `src/shared/host-view.ts` imports only from `src/shared/`.

### M1-S2-T14 Tell the person one time about an offline host

- Size: small
- Depends on: M1-S2-T10
- Implements: HST-47
- Read: docs/specs/quality/diagnostics.md section 4.5, the last two paragraphs; docs/specs/hosts/hosts.md section 4.10
- Files: create `src/controller/hosts/offline-notice.ts`; create `src/controller/hosts/offline-notice.test.ts`; change `src/controller/hosts/host-service.ts`

**Goal.** When a host with a running workspace goes offline, the person gets one message with the cause, and not one at each check.

**Steps**
1. Export `type Problem = { key: string; code: string; what: string; cause: string; nextStep: string }` and `type Problems = { report(problem: Problem): void; end(key: string): void }`.
2. Run `grep -rn "DGN-21" src/controller` to find the module of M0-S4 that keeps the problems of the person. Write in `offline-notice.ts` a function `problemsOf(module)` that gives it this interface. If the module already has these two functions with these fields, use it directly and export no second type.
3. Export `noticeStatusChange(problems: Problems, host: HostRecord, before: HostStatus, after: HostStatus, runningWorkspaces: number): void`.
4. If the state changes from `online` to `offline` and `runningWorkspaces` is above 0, report one problem with the key `host-offline:<host id>` and the code `host-no-answer`. The text has the name of the host, the cause and the number of workspaces. The next step names the host check that comes by itself, and what the person can examine.
5. If the state becomes `online`, end the key. A change between `offline` and `connecting` does nothing.
6. `HostService` gets `countRunning: (hostId: string) => number` in its dependencies and calls the function for each new status.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-47: a host that goes offline gives one message` | `src/controller/hosts/offline-notice.test.ts` | One `running` workspace and four bad checks give one `report` with the cause `time limit`. |
| `HST-47: a host that comes back and goes away again gives a second message` | same | After `online`, `end` is called with the key. The next `offline` gives a new `report`. |
| `HST-47: a host without a running workspace gives no message` | same | With 0 running workspaces, `report` is not called. |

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

- Size: medium
- Depends on: M1-S2-T13, M1-S2-T14
- Implements: INS-11, INS-12, INS-13
- Read: docs/specs/product/installation.md section 4.3
- Files: create `src/controller/installation/machine-programs.ts`; create `src/controller/installation/machine-programs.test.ts`; create `scripts/dev/demo-m1-s2.ts`; change the start function of the controller in `src/controller/`

**Goal.** The controller starts also without an engine, and tells the person which programs are there and what to do next.

**Steps**
1. Export `type ProgramReport = { program: "podman" | "docker"; result: "found" | "absent" | "not known"; detail: string }` and `examineEngines(programs: EnginePrograms): Promise<ProgramReport[]>`. It uses `readEngineFacts` of `src/controller/hosts/engine-facts.ts`. `success` gives `found` with the version; the host cause `no_engine_program` gives `absent`; all else gives `not known` with the cause.
2. Export `firstStartText(reports: ProgramReport[]): string[]`. It has one line for each program. If no report is `found`, the last line is `Next step: add a remote host with "mindhead host add <user@host>", or install Podman 4.9 or newer.`
3. Export `examineTools(find: (program: string) => boolean): { program: "git" | "ssh"; neededFor: string }[]`. It gives the absent programs. `git` is needed `to add projects and to publish work`; `ssh` is needed `to use a remote host`. The product uses `Bun.which` for `find`.
4. Find the start function of the controller (`grep -rn "export.*function start" src/controller`). After the store is open: call `ensureLocalHost`, create the host service with the production `accessOf`, call `startChecks`, and stop the checks when the controller ends.
5. If the store was new at this start, call `examineEngines` and write each line of `firstStartText` to the log as one event `machine.engines`. A start without an engine must not end the controller.
6. Create `scripts/dev/demo-m1-s2.ts` with a temporary `MINDHEAD_HOME`. Step 1 starts the controller and prints the reports. Step 2 prints `hostLines` of the local host. Step 3 prints `mayStartOn`. Step 4 does the check with an engine program that never answers and prints the lines again. Step 5 prints the host record before and after step 4.
7. The script prints `STEP <n> OK: <text>` after each step and `M1-S2 DEMO PASSED` as the last line. It exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-11: each engine program is found, absent or not known` | `src/controller/installation/machine-programs.test.ts` | A fake Podman that answers, an absent path for Docker, and a fake Docker without its service give `found`, `absent` and `not known`. |
| `INS-12: a machine without an engine still has a controller` | same | The controller starts with two absent programs. The local host is in the store, `offline`, and the text has `mindhead host add`. |
| `INS-13: an absent program is named with its use` | same | `find` that is `false` for `git` gives one entry with `git` and its use. The same for `ssh`. |

**Acceptance**

```sh
bun test src/controller/installation/machine-programs.test.ts
bun scripts/dev/demo-m1-s2.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M1-S2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The engine report is written only at the first start.
- [ ] The word `absent` never stands for an engine whose service does not answer.
- [ ] The demonstration leaves no process and no directory behind.

**Common mistakes.** `HOME` in a unit test is temporary, and `podman` in `PATH` is a stub that fails the test. Give the programs of the fake engine to the start function through its parameters.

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

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 1 names Podman as `found` with its version. Step 2 shows `online` and three load values with their age. Step 4 shows `offline` and `not known: time limit`. The last line is `M1-S2 DEMO PASSED`.

## Coverage

Each requirement of the sprint, with the cards that implement it. `carried` names the sprint that shows the rest.

| Requirement | Task | Carried to |
| --- | --- | --- |
| ENG-24 | M1-S2-T09 | none |
| ENG-25 | M1-S2-T10 | none |
| ENG-26 | M1-S2-T09 | none |
| ENG-27 | M1-S2-T10 | none |
| ENG-28 | M1-S2-T13 | M3-S2, M4-S3 |
| ENG-29 to ENG-31 | M1-S2-T13 | M4-S3 |
| ENG-37 | M1-S2-T09 | none |
| HST-1 | M1-S2-T01 | none |
| HST-2 to HST-5 | M1-S2-T07 | none |
| HST-6 | M1-S2-T07 | M3-S13 |
| HST-7 | M1-S2-T08 | none |
| HST-8 to HST-9 | M1-S2-T08 | M3-S13 |
| HST-10 to HST-11 | M1-S2-T04 | none |
| HST-12 to HST-13 | M1-S2-T05 | none |
| HST-14 | M1-S2-T04 | M3-S2 |
| HST-15 | M1-S2-T07 | none |
| HST-16 to HST-17 | M1-S2-T03 | none |
| HST-18 | M1-S2-T06 | none |
| HST-19 | M1-S2-T03 | none |
| HST-20 | M1-S2-T02 | none |
| HST-21 | M1-S2-T10 | none |
| HST-22 | M1-S2-T13 | M3-S2 |
| HST-41 | M1-S2-T11 | none |
| HST-42 | M1-S2-T13 | M3-S2, M4-S3 |
| HST-43 | M1-S2-T12 | M2-S7 |
| HST-44 | M1-S2-T12 | M3-S2 |
| HST-45 | M1-S2-T09 | M2-S8 |
| HST-46 | M1-S2-T10 | none |
| HST-47 | M1-S2-T14 | M2-S8 |
| HST-48 | M1-S2-T09 | M3-S2 |
| HST-51 to HST-52 | M1-S2-T06 | none |
| HST-53 | M1-S2-T12 | M2-S7 |
| HST-56 | M1-S2-T12 | M2-S7 |
| HST-57 | M1-S2-T12 | M3-S2 |
| INS-11 | M1-S2-T15 | none |
| INS-12 | M1-S2-T15 | M4-S3 |
| INS-13 | M1-S2-T15 | M3-S2 |
