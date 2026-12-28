# M2-S1 Workspace containers

Milestone: M2 workspace
Sprint: M2-S1
Depends on: M1-S5
Requirements: DAT 20-23, 25-29; ISO 1-24, 40, 43-44
Specifications: docs/specs/interfaces/data-model.md, docs/specs/isolation/containers.md
Tasks: 16
New dependencies: none

## Goal

The controller makes the main container, the helper container and the volumes of one workspace with the settings of Containers.
Each limit has a test on a real engine. The same test also shows that the action succeeds in a container without that limit.
The network of the workspace is `none` in this sprint. The network and the gate come in M2-S3.

## Prerequisites

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}} {{.Host.Security.SECCOMPEnabled}}'
ls /usr/share/containers/seccomp.json
grep -nE 'export (async )?function (readEngine|changeEngine|inspectObject)' src/controller/engine-results/engine.ts src/controller/engine-results/objects.ts
grep -c 'export function forEachTarget' src/testing/e2e-target.ts
```

Expected: exit code 0; `true true`; the path of the file; three lines, one for each function; `1`.
Only `host-engine.ts` (M2-S1-T01) and `workspace-target.ts` (M2-S1-T02) call the engine functions of M1 directly. All other files of this sprint use `HostEngine`.

## Deliveries

- D1: `createWorkspaceObjects` makes the main container with user and group 59000, a read-only root, no capabilities, `no-new-privileges` and the workspace profile, and starts it under `tini` (M2-S1-T02 to M2-S1-T05, M2-S1-T10, M2-S1-T10b).
- D2: The volumes, the mounts, the `tmpfs` mounts and the resource limits are those of ISO-10 to ISO-20 (M2-S1-T06, M2-S1-T07).
- D3: The start refuses a host without seccomp, does its stages in the sequence of ISO-21 to ISO-24, and the evidence of the profile identity comes from the engine (M2-S1-T12, M2-S1-T13, M2-S1-T14).
- D4: Each object has the labels and the name of tables 11 and 12, and the volumes have the contents of table 13. The volume of the ownership record is there (M2-S1-T06, M2-S1-T08, M2-S1-T09, M2-S1-T11).
- D5: `bun scripts/dev/demo-m2-s1.ts` shows one workspace container and its limits (M2-S1-T15).

## Tasks

### M2-S1-T01 Add the engine interface for workspace objects

- Size: medium
- Depends on: none
- Implements: none
- Read: docs/build/conventions.md sections 5.1 and 5.4; docs/specs/hosts/engine-results.md section 4 "The three results"
- Files: create `src/controller/containers/host-engine.ts`; create `src/testing/recording-engine.ts`; create `src/controller/containers/host-engine.test.ts`
- Gives:
  - `HostEngineFacts` in `src/controller/containers/host-engine.ts`: `type HostEngineFacts = { engine: "podman" | "docker"; version: string; architecture: "x86_64" | "arm64"; seccomp: "yes" | "no" | "not_known"; appArmor: "yes" | "no" | "not_known" }`
  - `hostEngineFacts` in `src/controller/containers/host-engine.ts`: `hostEngineFacts(engine: EngineFacts, system: SystemFacts): Outcome<HostEngineFacts, never>`
  - `EngineOutput` in `src/controller/containers/host-engine.ts`: `type EngineOutput = { stdout: string; stderr: string }`
  - `ProgramResult` in `src/controller/containers/host-engine.ts`: `type ProgramResult = { exitCode: number; stdout: string; stderr: string }`
  - `HostEngineRefusal` in `src/controller/containers/host-engine.ts`: `type HostEngineRefusal = EngineRefusal | "absent"`
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }`
  - `openHostEngine` in `src/controller/containers/host-engine.ts`: `openHostEngine(access: EngineAccess, facts: HostEngineFacts): HostEngine`
  - `RecordedCall` in `src/testing/recording-engine.ts`: `type RecordedCall = { method: "read" | "change" | "run" | "inspect" | "readHostFile"; args: string[]; stdin?: string }`
  - `RecordingEngine` in `src/testing/recording-engine.ts`: `class RecordingEngine implements HostEngine`
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }`
- Uses:
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `readHostProgram` in `src/controller/engine-results/engine.ts`: `readHostProgram(route: HostRoute, clock: Clock, argv: readonly string[], timeLimitMs: number): Promise<Outcome<CommandOutput, never>>` (M1-S1-T07)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `ObjectKind` in `src/controller/engine-results/classify.ts`: `type ObjectKind = "container" | "volume" | "network" | "image"` (M1-S1-T06)
  - `EngineFacts` in `src/controller/hosts/engine-facts.ts`: `type EngineFacts = { kind: "podman" | "docker"; version: Known<string>; rootless: Known<boolean>; userNamespace: Known<boolean>; seccomp: Known<boolean>; apparmor: Known<boolean>; selinux: Known<boolean>; volumeLocation: Known<string>; remoteClient: Known<boolean> }` (M1-S2-T02)
  - `SystemFacts` in `src/controller/hosts/system-facts.ts`: `type SystemFacts = { maxUserNamespaces: Known<number>; tunDevice: Known<DeviceMode>; fuseDevice: Known<DeviceMode>; kernelSeccomp: Known<boolean>; endsProcessesAtLogout: Known<boolean>; appArmorRestrictsUserNamespaces: Known<"yes" | "no" | "no_such_setting"> } // and five more` (M1-S2-T03)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** All code of this milestone uses one small interface for the engine of a host. A unit test can replace it.

**Steps**

1. In `host-engine.ts`, export the types and the interface of Gives. The reply types are `EngineReply = Promise<Outcome<EngineOutput, HostEngineRefusal>>`, `ProgramReply = Promise<Outcome<ProgramResult, never>>`, `InspectReply = Promise<Outcome<Found<unknown>, EngineRefusal>>` and `FileReply = Promise<Outcome<string, never>>`.
2. Export `hostEngineFacts`. A `version` that is not known gives the text `not known`. A `seccomp` or `apparmor` that is not known gives `not_known`, else `yes` or `no`. If `system.processor` is not known, give `unknown("no_answer", "the processor type of the host is not known")`.
3. Export `openHostEngine`. `read` calls `readEngine` and `change` calls `changeEngine` with the arguments and the input as UTF-8 bytes. `found: false` becomes `failure("absent", "the engine has no such object")`. Each other result stays the same.
4. `run` is for a command whose exit code can come from a program in a container, for example `exec`. It calls `runHostCommand` with `[access.program, ...args]` and 120000 ms, and gives the exit code and the two outputs of each command that ended.
5. `inspect` calls `inspectObject` and gives `found(data.raw)` or `ABSENT`. `readHostFile` calls `readHostProgram` with `["cat", "--", path]` and 60000 ms, and gives the text.
6. In `recording-engine.ts`, export `RecordingEngine` and `makeRecordingEngine`. Each method adds one entry to `calls` and returns `answer(entry)`. `args` of `inspect` is `[kind, name]`, that of `readHostFile` is `[path]`. The default facts are `{ engine: "podman", version: "5.7.0", architecture: "x86_64", seccomp: "yes", appArmor: "no" }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `inspect gives found, absent and not known` | `src/controller/containers/host-engine.test.ts` | With `makeFakeEngine("podman")` and a rule for `["volume", "inspect", "v"]`: stdout `[{"Name":"v"}]` gives `success` with `found: true`; stderr `Error: no such volume "v"` with exit code 125 gives `success` with `found: false`; stdout `[{` gives `unknown`. |
| `a refused change is a failure and a silent engine is not known` | same | `change(["volume", "create", "v"])`: exit code 125 with stderr `Error: volume with name v already exists: volume already exists` gives `failure` `name_in_use`. A rule with `hang: true` gives `unknown` `timeout` after `advance(120000)` of the `TestClock`. |
| `run gives the exit code of the program` | same | A rule for `["exec", "c", "false"]` with exit code 3, stdout `a` and stderr `Error: no such volume "v"` gives `success` with `{ exitCode: 3, stdout: "a", stderr: 'Error: no such volume "v"' }`. |
| `the facts come from the host examination` | same | `seccomp` known `true` gives `yes`, known `false` gives `no`, not known gives `not_known`. A `processor` that is not known gives `unknown`. |
| `the recording engine keeps the sequence and the input` | same | After `read(["ps"])` and `change(["create", "x"], "in")`, `calls` is `[{ method: "read", args: ["ps"] }, { method: "change", args: ["create", "x"], stdin: "in" }]`. |

**Acceptance**

```sh
bun test src/controller/containers/host-engine.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `host-engine.ts` in `src/controller/containers/` imports from `src/controller/engine-results/` and `src/controller/transport/`.
- [ ] `HostEngine` has no method that returns a plain value for a remote object.

**Common mistakes.** Do not return `found: false` for each exit code that is not 0. Only `inspectObject` can say "absent". Do not use `read` or `change` for `exec`: they read the error text of the program in the container as a text of the engine.

### M2-S1-T02 Start the thinnest main container

- Size: medium
- Depends on: M2-S1-T01
- Implements: ISO-1, ISO-2, ISO-3, ISO-4, ISO-8
- Read: docs/specs/isolation/containers.md section 4 "Process privileges"; docs/build/conventions.md section 6.4
- Files: create `src/controller/containers/container-spec.ts`; create `src/controller/containers/container-spec.test.ts`; create `src/testing/workspace-target.ts`; create `tests/e2e/containers.test.ts`
- Gives:
  - `ContainerRole` in `src/controller/containers/container-spec.ts`: `type ContainerRole = "workspace" | "egress" | "engine" | "helper" | "room"`
  - `ContainerSpec` in `src/controller/containers/container-spec.ts`: `type ContainerSpec = { name: string; role: ContainerRole; image: string; command: string[]; network: { kind: "none" } }`
  - `SpecReason` in `src/controller/containers/container-spec.ts`: `type SpecReason = "bad_name" | "role_not_ready" | "bad_volume" | "bad_path" | "bad_limit" | "bad_label" | "bad_network"`
  - `renderCreateArgs` in `src/controller/containers/container-spec.ts`: `renderCreateArgs(spec: ContainerSpec): Outcome<string[], SpecReason>`
  - `TestChange` in `src/testing/workspace-target.ts`: `type TestChange = { remove?: string[]; add?: string[]; profile?: string }`
  - `TestWorkspace` in `src/testing/workspace-target.ts`: `type TestWorkspace = { engine: HostEngine; id: string; name: string; images: { workspace: string; helper: string }; exec(argv: string[], user?: string): Promise<ProgramResult>; cleanup(): Promise<void> }`
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>`
  - `testImages` in `src/testing/workspace-target.ts`: `testImages(target: E2eTarget): Promise<{ workspace: string; helper: string }>`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `ProgramResult` in `src/controller/containers/host-engine.ts`: `type ProgramResult = { exitCode: number; stdout: string; stderr: string }` (M2-S1-T01)
  - `openHostEngine` in `src/controller/containers/host-engine.ts`: `openHostEngine(access: EngineAccess, facts: HostEngineFacts): HostEngine` (M2-S1-T01)
  - `hostEngineFacts` in `src/controller/containers/host-engine.ts`: `hostEngineFacts(engine: EngineFacts, system: SystemFacts): Outcome<HostEngineFacts, never>` (M2-S1-T01)
  - `readEngineFacts` in `src/controller/hosts/engine-facts.ts`: `readEngineFacts(engine: EngineAccess): Promise<Outcome<EngineFacts, EngineRefusal>>` (M1-S2-T02)
  - `readSystemFacts` in `src/controller/hosts/system-facts.ts`: `readSystemFacts(route: HostRoute, clock: Clock): Promise<Outcome<SystemFacts, never>>` (M1-S2-T03)
  - `ensureWorkspaceImages` in `src/controller/images/image-set.ts`: `ensureWorkspaceImages(builder: ImageBuilder, request: ImageSetRequest): Promise<ImageResult<ImageSet>>` (M1-S3-T15)
  - `createImageBuilder` in `src/controller/images/image-builder.ts`: `createImageBuilder(): ImageBuilder` (M1-S3-T04)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `targetBuildSettings` in `src/testing/target-images.ts`: `targetBuildSettings(target: E2eTarget): BuildSettings` (M1-S3-T11)
  - `productPrograms` in `src/controller/images/workspace-image.ts`: `productPrograms(): MindheadFiles` (M1-S3-T12b)

**Goal.** A main container starts on the real engine as user 59000 without capabilities, and one test helper can show each limit with and without its option.

**Steps**

1. In `container-spec.ts`, export the types of Gives. `ContainerSpec` has no field for privileged mode, a bind mount, a device or a capability. Later cards add fields to it.
2. Export `renderCreateArgs`. It gives `["create", "--name", name, "--user", "59000:59000", "--cap-drop", "ALL", "--read-only", "--network", "none", image, ...command]`. Keep the user in `const CONTAINER_USER = "59000:59000" // ISO-1`.
3. A name that does not match `^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$` gives `failure("bad_name", "<name> is not a container name")`. The role `engine` gives `failure("role_not_ready", "the engine container comes with M2-S10")`.
4. In `workspace-target.ts`, export `testImages`. It calls `ensureWorkspaceImages(createImageBuilder(), …)` with `hostId` `target.name`, `engine` `target.engine`, `settings` `targetBuildSettings(target)`, `programs` `productPrograms()` and an `onProgress` that does nothing. Give `workspace` and `helper` of the `success`. A different result throws with its message. Keep one result for each target.
5. Export `makeTestWorkspace`. It opens a `HostEngine` with the facts of `readEngineFacts` and `readSystemFacts`. It renders the arguments for the role `workspace`, the name `mindhead-<runId><4 digits of a counter>` and the command `tini -- sleep infinity`, applies `change`, and sends `create` and `start` with `engine.change`. A result other than `success` throws with its message.
6. `change.remove` has two forms. `--cap-drop` removes this option and, if the next word does not start with `--` and is not the image, that word. `--security-opt no-new-privileges` (with a space) removes only this pair. A text that is not in the arguments throws `option not found: <text>`. `change.add` puts its words immediately after `create`.
7. `exec` calls `engine.run(["exec", "--user", user ?? "59000:59000", name, ...argv])` and throws for `unknown`. `cleanup` runs `rm --force` for the container of this call only, and throws for a result other than `success` or `absent`.
8. In `tests/e2e/containers.test.ts`, use `forEachTarget("containers", ...)` and call `cleanup` in `afterEach`. Each test does the same action in a second container that `change` made without the option. The action must succeed there: this shows that the test can see a missing control.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-1 ISO-2 ISO-3 ISO-4 ISO-8: the arguments of a container have only the permitted settings` | `src/controller/containers/container-spec.test.ts` | For the roles `workspace`, `egress` and `helper`: `--user 59000:59000`, `--cap-drop ALL` and `--read-only` are there; `--privileged`, `--cap-add` and `--device` are not. |
| `ISO-1 ISO-2: a process of the main container is user 59000 without capabilities` | `tests/e2e/containers.test.ts` | `id -u` and `id -g` print `59000`. `CapEff` and `CapBnd` of `/proc/1/status` are `0000000000000000`. With `remove: ["--cap-drop"]`, `CapBnd` is a different value. |
| `ISO-3: the root file system refuses a write also for user 0 of the container` | same | `exec(["touch", "/usr/x"], "0")` has exit code 1 and stderr that contains `Read-only file system`. With `remove: ["--read-only"]`, the exit code is 0. |

**Acceptance**

```sh
bun test src/controller/containers/container-spec.test.ts
bun test tests/e2e/containers.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The type `ContainerSpec` has no field with which a caller can ask for more privileges.
- [ ] `makeTestWorkspace` throws for an option in `remove` that is absent.
- [ ] `podman ps -a --filter name=mindhead-` lists no container after the test.

**Out of scope.** `no-new-privileges` (M2-S1-T03), seccomp (M2-S1-T05), labels and names (M2-S1-T08).

**Common mistakes.** A write as user 59000 also fails because of the file permissions. Only the write as user 0 shows the read-only root.

### M2-S1-T03 Start the supervisor place under tini without new privileges

- Size: medium
- Depends on: M2-S1-T02
- Implements: ISO-5, ISO-9
- Read: docs/specs/isolation/containers.md section 4 "Process privileges"
- Files: change `src/controller/containers/container-spec.ts`; change `src/controller/containers/container-spec.test.ts`; create `src/controller/containers/main-container.ts`; change `src/testing/workspace-target.ts`; change `tests/e2e/containers.test.ts`
- Gives:
  - `MainContainerInput` in `src/controller/containers/main-container.ts`: `type MainContainerInput = { name: string; image: string }`
  - `mainContainerSpec` in `src/controller/containers/main-container.ts`: `mainContainerSpec(input: MainContainerInput): ContainerSpec`
  - `SUPERVISOR_COMMAND` in `src/controller/containers/main-container.ts`: `const SUPERVISOR_COMMAND: readonly string[]`
- Uses:
  - `renderCreateArgs` in `src/controller/containers/container-spec.ts`: `renderCreateArgs(spec: ContainerSpec): Outcome<string[], SpecReason>` (M2-S1-T02)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)

**Goal.** The main container has `tini` as process 1, and no program in it can get more privileges.

**Steps**

1. In `renderCreateArgs`, add `--security-opt no-new-privileges` for each role except `engine`.
2. Create `main-container.ts` with `SUPERVISOR_COMMAND` = `["tini", "--", "sleep", "infinity"]` and the comment `// ISO-9. M2-S5 replaces "sleep infinity" by the supervisor program.` `sleep infinity` is the stand-in for the supervisor.
3. Export `mainContainerSpec`: the role `workspace`, the network `none` and the command `SUPERVISOR_COMMAND`.
4. In `makeTestWorkspace`, take the container from `mainContainerSpec` and remove the command that is written there.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-5: the main container and the gate get no-new-privileges` | `src/controller/containers/container-spec.test.ts` | The arguments of the roles `workspace`, `egress` and `helper` have the two words `--security-opt` and `no-new-privileges` next to each other, one time. |
| `ISO-5: the kernel refuses new privileges in the main container` | `tests/e2e/containers.test.ts` | `NoNewPrivs` of `/proc/1/status` is `1`. With `remove: ["--security-opt no-new-privileges"]`, it is `0`. |
| `ISO-9: tini is the parent of the supervisor` | same | `cat /proc/1/comm` prints `tini`. `ps -o ppid= -C sleep` prints `1` without its spaces. |

**Acceptance**

```sh
bun test src/controller/containers/container-spec.test.ts
bun test tests/e2e/containers.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `4 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The command of the main container is in `main-container.ts` only.
- [ ] The test for `NoNewPrivs` has the container without the option as its second part.

**Common mistakes.** `--security-opt` occurs more than once after M2-S1-T05. Remove it in a test only as the pair with its value.

### M2-S1-T04 Write the workspace seccomp profile

- Size: medium
- Depends on: M2-S1-T02
- Implements: ISO-7
- Read: docs/specs/isolation/containers.md section 4 "System calls"; docs/specs/isolation/nested-engine.md section 4 "System calls"
- Files: create `scripts/dev/make-seccomp.ts`; create `images/seccomp/workspace.json`; create `src/controller/containers/seccomp-profile.ts`; create `src/controller/containers/seccomp-profile.test.ts`
- Gives:
  - `FlatProfile` in `src/controller/containers/seccomp-profile.ts`: `type FlatProfile = { defaultAction: string; defaultErrnoRet: number; architectures: string[]; syscalls: { names: string[]; action: string; errnoRet?: number; args?: { index: number; value: number; valueTwo?: number; op: string }[] }[] }`
  - `profileFor` in `src/controller/containers/seccomp-profile.ts`: `profileFor(role: ContainerRole, architecture: "x86_64" | "arm64"): Outcome<FlatProfile, "role_not_ready">`
  - `decideCall` in `src/controller/containers/seccomp-profile.ts`: `decideCall(profile: FlatProfile, name: string, args: number[]): { action: string; errnoRet: number }`
- Uses: none

**Goal.** The Mindhead workspace profile is a file in the build tree, and a pure function gives the exact rules for one processor type.

**Steps**

1. In `scripts/dev/make-seccomp.ts`, read `/usr/share/containers/seccomp.json` of the machine. Take the names of its rule with the action `SCMP_ACT_ALLOW` and without `args`, `includes` and `excludes`, and its `personality` rules.
2. Remove the 14 names of the table of NST-31, and `bpf`, `keyctl`, `perf_event_open`, `fsopen`, `fsconfig`, `fsmount`, `fspick`, `reboot`, `kexec_load`, `kexec_file_load`, `init_module`, `finit_module`, `delete_module`, `settimeofday`, `stime`, `clock_settime`, `clock_settime64`, `adjtimex`, `clock_adjtime`, `clock_adjtime64`, `syslog`, `pidfd_getfd`, `fanotify_init`, `userfaultfd` and `socket`.
3. Add `clone` with the argument 0, the operation `SCMP_CMP_MASKED_EQ`, `value` `2114060288` (the mask `0x7e020000`) and `valueTwo` `0`. Add `clone3` with `SCMP_ACT_ERRNO` and `errnoRet` `38`. Add `socket` with argument 0 equal to `1`, `2`, `10` and `16` (local, IPv4, IPv6, netlink), one rule each.
4. Add `arch_prctl` and `modify_ldt` with `"processors": ["x86_64"]`, and `cacheflush`, `set_tls`, `breakpoint`, `sync_file_range2`, `arm_fadvise64_64` and `arm_sync_file_range` with `"processors": ["arm64"]`.
5. Write `images/seccomp/workspace.json` with `defaultAction` `SCMP_ACT_ERRNO` and `defaultErrnoRet` `1`. Run the script one time and commit the file. A build does not run the script.
6. In `seccomp-profile.ts`, import the JSON file and export `profileFor`. It keeps the rules of the processor type and removes the key `processors`. `architectures` is `SCMP_ARCH_X86_64`, `SCMP_ARCH_X86`, `SCMP_ARCH_X32`, or `SCMP_ARCH_AARCH64`, `SCMP_ARCH_ARM`. The role `engine` gives `failure("role_not_ready", ...)` until M2-S10. Each other role gets the same profile.
7. Export `decideCall` for the tests: the first rule whose names have the call and whose arguments all agree, else the default. `SCMP_CMP_MASKED_EQ` agrees if `(argument & value) === valueTwo`, `SCMP_CMP_EQ` if they are equal. An absent `errnoRet` is `1`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-7: the profile refuses the calls that change the isolation` | `src/controller/containers/seccomp-profile.test.ts` | `decideCall` gives `SCMP_ACT_ERRNO` with `errnoRet` 1 for each name that step 2 removes, except `socket` and `clone`. The test has the names as its own list. |
| `ISO-7: clone is permitted only without namespace flags` | same | `clone` with argument 0 `0x11` gives `SCMP_ACT_ALLOW`. With `0x11` and each one of the bits of `0x7e020000`, it gives `SCMP_ACT_ERRNO`. `clone3` gives `SCMP_ACT_ERRNO` with `errnoRet` 38. |
| `ISO-7: ordinary programs keep their calls` | same | `read`, `openat`, `mmap`, `execve`, `futex`, `kill`, `pipe2`, `connect` and `ptrace` give `SCMP_ACT_ALLOW`, also `socket` with 1, 2 and 10. `socket` with 40 gives `SCMP_ACT_ERRNO`. |
| `ISO-7: each processor type has its own rules` | same | `arch_prctl` gives `SCMP_ACT_ALLOW` for `x86_64` and `SCMP_ACT_ERRNO` for `arm64`. No rule of the two results has the key `processors`. `profileFor("engine", "x86_64")` gives `failure` `role_not_ready`. |

**Acceptance**

```sh
bun test src/controller/containers/seccomp-profile.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `images/seccomp/workspace.json` is in the commit, and no test reads `/usr/share/containers/`.
- [ ] `FlatProfile` has no `includes`, `excludes` or `archMap`, so that the engine changes no rule.

**Common mistakes.** Do not take the profile of the machine unchanged. The default profile of Podman permits `unshare`, `mount` and `clone` with all flags.

### M2-S1-T05 Apply the seccomp profile through standard input

- Size: medium
- Depends on: M2-S1-T04, M2-S1-T03
- Implements: ISO-6
- Secondary: ISO-7
- Read: docs/specs/hosts/transport.md section 4 "The engine and its command line"
- Files: change `src/controller/containers/container-spec.ts`; create `src/controller/containers/create-container.ts`; create `src/controller/containers/create-container.test.ts`; change `src/testing/workspace-target.ts`; change `tests/e2e/containers.test.ts`
- Gives:
  - `CreateReason` in `src/controller/containers/create-container.ts`: `type CreateReason = SpecReason | HostEngineRefusal`
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>`
  - `startContainer` in `src/controller/containers/create-container.ts`: `startContainer(engine: HostEngine, name: string): Promise<Outcome<true, HostEngineRefusal>>`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `HostEngineRefusal` in `src/controller/containers/host-engine.ts`: `type HostEngineRefusal = EngineRefusal | "absent"` (M2-S1-T01)
  - `SpecReason` in `src/controller/containers/container-spec.ts`: `type SpecReason = "bad_name" | "role_not_ready" | "bad_volume" | "bad_path" | "bad_limit" | "bad_label" | "bad_network"` (M2-S1-T02)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `renderCreateArgs` in `src/controller/containers/container-spec.ts`: `renderCreateArgs(spec: ContainerSpec): Outcome<string[], SpecReason>` (M2-S1-T02)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `profileFor` in `src/controller/containers/seccomp-profile.ts`: `profileFor(role: ContainerRole, architecture: "x86_64" | "arm64"): Outcome<FlatProfile, "role_not_ready">` (M2-S1-T04)

**Goal.** Each container of Mindhead starts with the Mindhead profile, and the kernel refuses `unshare` for the agent.

**Steps**

1. In `renderCreateArgs`, add `--security-opt seccomp=/dev/stdin` for each role.
2. In `create-container.ts`, export `createContainer`. It renders the arguments, takes `profileFor(spec.role, engine.facts.architecture)` and calls `engine.change(args, JSON.stringify(profile))`. A `failure` of one of the three goes back unchanged.
3. If `change` gives `unknown`, call `engine.inspect("container", spec.name)` one time (ENG-19). A container that is there gives `success`. An absent one gives `failure("refused", "the engine did not make the container")`. A read that gives no answer returns `unknown`. Do not send a second `create`.
4. Export `startContainer`. It calls `engine.change(["start", name])`. After `unknown`, read the container: `State.Running` `true` gives `success`, `false` gives `failure("refused", "the container does not run")`, an absent one gives `failure("absent", ...)`, no answer gives `unknown`.
5. Let `makeTestWorkspace` use the two functions if it has no `change`. With `change`, it calls `engine.change` itself with the changed arguments and the same standard input. `change.profile` replaces that standard input.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-6: the profile goes to the engine through standard input` | `src/controller/containers/create-container.test.ts` | With `makeRecordingEngine`, for the roles `workspace` and `egress`: the first call is `change`, its arguments have `seccomp=/dev/stdin`, and its `stdin` equals `JSON.stringify` of the value of `profileFor(role, "x86_64")`. |
| `ISO-6: a lost answer to create leads to a read and no second create` | same | The answer to `create` is `unknown("timeout", "x")`. The second call is `inspect`. With `found({})`, `ABSENT` and `unknown` for it, the result is `success`, `failure` `refused` and `unknown`. `calls` has one `create` each time. |
| `ISO-7: the agent cannot make a namespace` | `tests/e2e/containers.test.ts` | `exec(["unshare", "-U", "true"])` has an exit code that is not 0 and stderr that contains `Operation not permitted`. With `remove: ["--security-opt seccomp=/dev/stdin"]`, the exit code is 0. |

**Acceptance**

```sh
bun test src/controller/containers/create-container.test.ts
bun test tests/e2e/containers.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `5 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] No file with a profile is written on the host.
- [ ] `createContainer` returns `unknown` when the engine does not answer the `create` and the read.

**Common mistakes.** `Seccomp: 2` in `/proc/1/status` is also there with the default profile of the engine. It does not show the Mindhead profile. Use `unshare`.

### M2-S1-T06 Mount the volumes of the workspace

- Size: medium
- Depends on: M2-S1-T05
- Implements: ISO-10, ISO-11, ISO-12, ISO-13
- Read: docs/specs/isolation/containers.md section 4 "Files and limits"; docs/specs/interfaces/data-model.md table 13
- Files: change `src/controller/containers/container-spec.ts`; change `src/controller/containers/container-spec.test.ts`; change `src/controller/containers/main-container.ts`; create `src/controller/containers/volumes.ts`; change `src/testing/workspace-target.ts`; create `tests/e2e/volumes.test.ts`
- Gives:
  - `VolumeMount` in `src/controller/containers/container-spec.ts`: `type VolumeMount = { name: string; at: string; readOnly: boolean }`
  - `ContainerSpec` in `src/controller/containers/container-spec.ts`: `type ContainerSpec = { name: string; role: ContainerRole; image: string; command: string[]; network: { kind: "none" }; volumes: VolumeMount[] }`
  - `MainContainerInput` in `src/controller/containers/main-container.ts`: `type MainContainerInput = { name: string; image: string; codeVolume: string; homeVolume: string }`
  - `VolumeReason` in `src/controller/containers/volumes.ts`: `type VolumeReason = "bad_volume" | "labels_differ" | HostEngineRefusal`
  - `ensureVolume` in `src/controller/containers/volumes.ts`: `ensureVolume(engine: HostEngine, name: string, labels: Record<string, string>): Promise<Outcome<true, VolumeReason>>`
  - `TestWorkspace` in `src/testing/workspace-target.ts`: `type TestWorkspace = { engine: HostEngine; id: string; name: string; images: { workspace: string; helper: string }; volumes: { code: string; home: string }; exec(argv: string[], user?: string): Promise<ProgramResult>; replace(): Promise<void>; cleanup(): Promise<void> }`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `HostEngineRefusal` in `src/controller/containers/host-engine.ts`: `type HostEngineRefusal = EngineRefusal | "absent"` (M2-S1-T01)
  - `renderCreateArgs` in `src/controller/containers/container-spec.ts`: `renderCreateArgs(spec: ContainerSpec): Outcome<string[], SpecReason>` (M2-S1-T02)
  - `mainContainerSpec` in `src/controller/containers/main-container.ts`: `mainContainerSpec(input: MainContainerInput): ContainerSpec` (M2-S1-T03)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>` (M2-S1-T05)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The main container has the code volume and the home volume at their paths, and no text can turn a volume into a host path.

**Steps**

1. In `container-spec.ts`, add the field `volumes`. Render each entry as `--volume <name>:<at>`, or `--volume <name>:<at>:ro` with `readOnly`.
2. In `renderCreateArgs`, a volume name that does not match `^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$` gives `failure("bad_volume", "<name> is not a volume name")` (ISO-10: no slash). A path that does not match `^/[A-Za-z0-9_./-]+$` (ISO-11: no colon) or has a part `..` gives `failure("bad_path", "<path> is not a mount path")`.
3. In `volumes.ts`, export `ensureVolume`. It checks the name with the same expression, then reads the volume with `inspect`. For an absent volume it sends `volume create --label <k>=<v> ... <name>`. For a volume that is there, each label of the argument must have the same value in `Labels`, else `failure("labels_differ", ...)`.
4. After an `unknown` of the first read, `ensureVolume` gives `unknown` and sends no `create`. After an `unknown` of the `create`, read one time: a volume that is there is a `success`, an absent one gives `failure("refused", ...)`.
5. Let `mainContainerSpec` mount `codeVolume` at `/workspace` and `homeVolume` at `/home/agent`, with `readOnly: false`.
6. Let `makeTestWorkspace` make the volumes `<name>-code` and `<name>-home` with `ensureVolume` and no labels, and remove them in `cleanup`. `replace()` removes the container and makes it again with the same volumes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-10: a volume name with a slash is refused before the engine` | `src/controller/containers/container-spec.test.ts` | `renderCreateArgs` gives `bad_volume` for the names `a/b` and `/etc`. `ensureVolume` with `a/b` gives `bad_volume`, and `calls` of the `makeRecordingEngine` engine is empty. |
| `ISO-11: a mount path with a colon is refused before the engine` | same | `renderCreateArgs` gives `bad_path` for `/a:b` and `/a/../b`. |
| `ISO-10: a volume read without an answer makes no volume` | same | `inspect` gives `unknown`. `ensureVolume` gives `unknown`, and `calls` has one entry. With `ABSENT`, the second entry is `volume create v`. |
| `ISO-12 ISO-13: the code and the home volume keep files when the container goes` | `tests/e2e/volumes.test.ts` | Write `/workspace/a` and `/home/agent/b` with the text `1`, call `replace()`, and read them: `1` each. `Mounts` of the engine report has `Type` `volume` for the two paths. |
| `ISO-10: the engine takes a path as a bind mount, thus the check is necessary` | same | With `add: ["--volume", "/etc:/x"]`, `Mounts` of the engine report has `Type` `bind` for `/x`. `createContainer` with the volume name `/etc` gives `bad_volume`, and `inspect` of its name is absent. |

**Acceptance**

```sh
bun test src/controller/containers/container-spec.test.ts
bun test tests/e2e/volumes.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The only place that writes `--volume` is `container-spec.ts`.
- [ ] `ensureVolume` sends no `create` after a read that is not known.

**Out of scope.** The volumes of the repository and of the ownership record (M2-S1-T09), and the labels of a volume (M2-S1-T08).

### M2-S1-T07 Limit the temporary file systems and the resources

- Size: medium
- Depends on: M2-S1-T06
- Implements: ISO-14, ISO-15, ISO-16, ISO-17, ISO-18, ISO-19, ISO-20
- Read: docs/specs/isolation/containers.md section 4 "Files and limits"
- Files: change `src/controller/containers/container-spec.ts`; change `src/controller/containers/container-spec.test.ts`; change `src/controller/containers/main-container.ts`; change `src/testing/workspace-target.ts`; create `tests/e2e/limits.test.ts`
- Gives:
  - `TmpfsMount` in `src/controller/containers/container-spec.ts`: `type TmpfsMount = { at: string; sizeMiB?: number }`
  - `ResourceLimits` in `src/controller/containers/container-spec.ts`: `type ResourceLimits = { processes: number; memoryMiB?: number; processors?: number }`
  - `ContainerSpec` in `src/controller/containers/container-spec.ts`: `type ContainerSpec = { name: string; role: ContainerRole; image: string; command: string[]; network: { kind: "none" }; volumes: VolumeMount[]; tmpfs: TmpfsMount[]; limits: ResourceLimits }`
  - `MainContainerInput` in `src/controller/containers/main-container.ts`: `type MainContainerInput = { name: string; image: string; codeVolume: string; homeVolume: string; limits: ResourceLimits }`
- Uses:
  - `renderCreateArgs` in `src/controller/containers/container-spec.ts`: `renderCreateArgs(spec: ContainerSpec): Outcome<string[], SpecReason>` (M2-S1-T02)
  - `mainContainerSpec` in `src/controller/containers/main-container.ts`: `mainContainerSpec(input: MainContainerInput): ContainerSpec` (M2-S1-T03)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The main container has its memory file systems with their options, and the limits of the workspace apply to it.

**Steps**

1. In `container-spec.ts`, add `tmpfs`. Render `--tmpfs <at>:rw,exec,nosuid,nodev,mode=1777`, and append `,size=<n>m` if there is a size. The path has the same check as a volume path.
2. Add `limits`. Render `--pids-limit <n>`. Render `--memory <n>m` and `--cpus <n>` only for a value above 0. The values 0 and absent render nothing.
3. `renderCreateArgs` gives `failure("bad_limit", "<field> is not a permitted limit")` for a value that is negative or not finite, and for `processes` that is not an integer of 1 or more.
4. In `main-container.ts`, set `/tmp` and `/var/tmp` without a size, and `/run` with `RUN_SIZE_MIB = 64 // ISO-15`. Take `limits` from the input.
5. Let `makeTestWorkspace` use the limits `{ processes: 512, memoryMiB: 1024, processors: 1.5 }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-14 ISO-15 ISO-16 ISO-17: each tmpfs has its options` | `src/controller/containers/container-spec.test.ts` | The values of `--tmpfs` for `mainContainerSpec` are `/tmp:rw,exec,nosuid,nodev,mode=1777`, `/var/tmp:rw,exec,nosuid,nodev,mode=1777` and `/run:rw,exec,nosuid,nodev,mode=1777,size=64m`. |
| `ISO-18 ISO-19 ISO-20: only positive limits go to the engine` | same | 512 processes, 1024 MiB and 1.5 units give `--pids-limit 512 --memory 1024m --cpus 1.5`. Without the two optional values, and with 0 for them, `--memory` and `--cpus` are absent. `-1` and `NaN` give `bad_limit` for each field. |
| `ISO-14 ISO-16 ISO-17: a program runs on each tmpfs` | `tests/e2e/limits.test.ts` | For `/tmp`, `/var/tmp` and `/run`: `cp /bin/true <path>/t && <path>/t` has exit code 0. The line of `/proc/mounts` for the path has the type `tmpfs` and the options `nosuid` and `nodev`, and not `noexec`. |
| `ISO-15: a write above 64 MiB to /run fails` | same | `dd if=/dev/zero of=/run/x bs=1M count=65` has exit code 1 and stderr with `No space left on device`. With `remove: ["--tmpfs /run:rw,exec,nosuid,nodev,mode=1777,size=64m"]` and `add: ["--tmpfs", "/run:rw,exec,nosuid,nodev,mode=1777,size=128m"]`, the exit code is 0. |
| `ISO-18 ISO-19 ISO-20: the engine and the kernel have the limits` | same | `HostConfig` of the engine report has `PidsLimit` 512, `Memory` 1073741824 and `NanoCpus` 1500000000. `cat /sys/fs/cgroup/pids.max` in the container prints `512`. |

**Acceptance**

```sh
bun test src/controller/containers/container-spec.test.ts
bun test tests/e2e/limits.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] A limit that is not a positive number cannot become "no limit" without a failure.
- [ ] `RUN_SIZE_MIB` has its requirement in a comment.

**Common mistakes.** Without `exec`, an engine mounts a `tmpfs` with `noexec`, and builds in the workspace fail.

### M2-S1-T08 Give each object its name and labels

- Size: medium
- Depends on: M2-S1-T07
- Implements: DAT-20, DAT-21, DAT-22
- Read: docs/specs/interfaces/data-model.md section 4 "Engine labels" and "Names of engine objects" (tables 11, 12 and 13)
- Files: create `src/controller/data-model/object-names.ts`; create `src/controller/data-model/object-labels.ts`; create `src/controller/data-model/object-names.test.ts`; change `src/controller/containers/container-spec.ts`; change `src/controller/containers/main-container.ts`; change `src/testing/workspace-target.ts`; create `tests/e2e/labels.test.ts`
- Gives:
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }`
  - `repositoryVolumeName` in `src/controller/data-model/object-names.ts`: `repositoryVolumeName(projectId: string): string`
  - `OUT_NETWORK` in `src/controller/data-model/object-names.ts`: `const OUT_NETWORK = "mindhead-out"`
  - `workspaceLabels` in `src/controller/data-model/object-labels.ts`: `workspaceLabels(input: { workspaceId: string; projectId: string; role?: "workspace" | "engine" | "egress" | "helper" }): Record<string, string>`
  - `repositoryLabels` in `src/controller/data-model/object-labels.ts`: `repositoryLabels(projectId: string): Record<string, string>`
  - `DiscoveryData` in `src/controller/data-model/object-labels.ts`: `type DiscoveryData = { workspaceId: string; workspaceName: string; branch: string; baseCommit: string; harness: string; projectId: string; projectName: string; source: string }`
  - `configLabel` in `src/controller/data-model/object-labels.ts`: `configLabel(data: DiscoveryData): Outcome<Record<string, string>, "bad_label">`
  - `ContainerSpec` in `src/controller/containers/container-spec.ts`: `type ContainerSpec = { name: string; role: ContainerRole; image: string; command: string[]; network: { kind: "none" }; volumes: VolumeMount[]; tmpfs: TmpfsMount[]; limits: ResourceLimits; labels: Record<string, string> }`
  - `MainContainerInput` in `src/controller/containers/main-container.ts`: `type MainContainerInput = { workspaceId: string; projectId: string; image: string; limits: ResourceLimits; configLabel: Record<string, string> }`
  - `TestChange` in `src/testing/workspace-target.ts`: `type TestChange = { remove?: string[]; add?: string[]; profile?: string; id?: string; projectId?: string; displayName?: string }`
- Uses:
  - `mainContainerSpec` in `src/controller/containers/main-container.ts`: `mainContainerSpec(input: MainContainerInput): ContainerSpec` (M2-S1-T03)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `renderCreateArgs` in `src/controller/containers/container-spec.ts`: `renderCreateArgs(spec: ContainerSpec): Outcome<string[], SpecReason>` (M2-S1-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** Each engine object has a name from its identifier and the labels that let a controller find it again.

**Steps**

1. In `object-names.ts`, export `workspaceNames`. `main` and `network` are `mindhead-<id>`. The others add a suffix to it: `gate` `-gate`, `newGate` `-gate-new`, `engine` `-engine`, `codeVolume` `-code`, `homeVolume` `-home`, `engineVolume` `-engine`, `ownerVolume` `-owner`.
2. Export `repositoryVolumeName` with `mindhead-repo-<projectId>`, `OUT_NETWORK`, and `HOST_MARK = "mindhead-host"`. An identifier that does not match `^[a-z0-9]{6,32}$` throws a `Bug` in each function.
3. In `object-labels.ts`, export `workspaceLabels`: `mindhead.managed` = `1`, `mindhead.workspace`, `mindhead.project`, and `mindhead.role` if there is a role. Export `repositoryLabels` with `mindhead.managed` and `mindhead.project`.
4. Export `configLabel`. It gives `{ "mindhead.config": JSON.stringify(data) }` after a check with a strict `zod` object. A field that `DiscoveryData` does not have, and a `source` that is a URL with a user or a password, give `failure("bad_label", ...)`.
5. In `container-spec.ts`, add `labels` and render `--label <k>=<v>`. A key that does not start with `mindhead.` gives `failure("bad_label", ...)`.
6. Let `mainContainerSpec` take the name and the volume names from `workspaceNames`, and the labels from `workspaceLabels` with the role `workspace` and from `configLabel` of the input.
7. Let `makeTestWorkspace` use `workspaceNames` and `workspaceLabels` for each object. The defaults are a new `id` of `<runId><4 digits>`, `projectId` `<runId>aaaa` and `displayName` `test-workspace`, which is `workspaceName` of the discovery data.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-20: the labels of table 11 are complete for each object` | `src/controller/data-model/object-names.test.ts` | For the identifiers `aaaaaa` and `bbbbbb`: `workspaceLabels` with the role `workspace` is exactly `{"mindhead.managed":"1","mindhead.workspace":"aaaaaa","mindhead.project":"bbbbbb","mindhead.role":"workspace"}`; without a role, the last key is absent; `repositoryLabels` has only the first and the third key. |
| `DAT-21: names come from identifiers only` | same | `workspaceNames("aaaaaa")` equals the nine texts of step 1 with `mindhead-aaaaaa`. `repositoryVolumeName("bbbbbb")` is `mindhead-repo-bbbbbb`. `workspaceNames("Shop Fix")` throws `Bug`. |
| `DAT-22: the discovery data refuses a field for a secret` | same | `configLabel` with the additional field `secret` or `taskPrompt` gives `bad_label`. The source `https://u:p@host/x` gives `bad_label`, and `https://host/x` gives `success`. |
| `DAT-20 DAT-21: the objects on the engine have the names and labels` | `tests/e2e/labels.test.ts` | With `displayName: "shop-fix"`: `Config.Labels` of the main container has the four labels of `workspaceLabels` and `mindhead.config`; `Labels` of each volume equals `workspaceLabels` without a role. No name of an object contains `shop-fix`. |
| `DAT-22: a known secret text is in no label` | same | With `add: ["--env", "TOKEN=<random text>"]`, `printenv TOKEN` prints the text, and no label value of the container and the volumes contains it. |

**Acceptance**

```sh
bun test src/controller/data-model/object-names.test.ts
bun test tests/e2e/labels.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The text `mindhead-` for a name is in `object-names.ts` only.
- [ ] The text `mindhead.` for a label is in `object-labels.ts` only.

**Out of scope.** The label `mindhead.subnet` (M2-S3-T01b). The use of the config label at discovery (M2-S8).

### M2-S1-T09 Add the helper container with the repository and owner volumes

- Size: medium
- Depends on: M2-S1-T08
- Implements: DAT-28
- Secondary: DAT-26
- Read: docs/specs/interfaces/data-model.md section 4 "Files on the host"; docs/specs/controller/store.md STO-32
- Files: create `src/controller/containers/helper-container.ts`; create `src/controller/containers/helper-container.test.ts`; change `src/controller/containers/container-spec.ts`; change `src/controller/containers/main-container.ts`; change `src/testing/workspace-target.ts`; create `tests/e2e/helper.test.ts`
- Gives:
  - `HelperJob` in `src/controller/containers/helper-container.ts`: `type HelperJob = { image: string; projectId: string; volumes: { name: string; at: string }[]; argv: string[]; stdin?: string }`
  - `runHelper` in `src/controller/containers/helper-container.ts`: `runHelper(engine: HostEngine, ids: IdSource, job: HelperJob): Promise<Outcome<ProgramResult, CreateReason>>`
  - `ContainerSpec` in `src/controller/containers/container-spec.ts`: `type ContainerSpec = { name: string; role: ContainerRole; image: string; command: string[]; network: { kind: "none" }; volumes: VolumeMount[]; tmpfs: TmpfsMount[]; limits: ResourceLimits; labels: Record<string, string>; interactive?: true }`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `ProgramResult` in `src/controller/containers/host-engine.ts`: `type ProgramResult = { exitCode: number; stdout: string; stderr: string }` (M2-S1-T01)
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>` (M2-S1-T05)
  - `CreateReason` in `src/controller/containers/create-container.ts`: `type CreateReason = SpecReason | HostEngineRefusal` (M2-S1-T05)
  - `mainContainerSpec` in `src/controller/containers/main-container.ts`: `mainContainerSpec(input: MainContainerInput): ContainerSpec` (M2-S1-T03)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `repositoryVolumeName` in `src/controller/data-model/object-names.ts`: `repositoryVolumeName(projectId: string): string` (M2-S1-T08)
  - `ensureVolume` in `src/controller/containers/volumes.ts`: `ensureVolume(engine: HostEngine, name: string, labels: Record<string, string>): Promise<Outcome<true, VolumeReason>>` (M2-S1-T06)
  - `repositoryLabels` in `src/controller/data-model/object-labels.ts`: `repositoryLabels(projectId: string): Record<string, string>` (M2-S1-T08)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)

**Goal.** A workspace reads the repository volume and the ownership record, and only a short helper container writes them.

**Steps**

1. In `container-spec.ts`, add `interactive`. It renders `--interactive`, so that a later `start --interactive` has an open standard input.
2. In `helper-container.ts`, export `runHelper`. The container has the role `helper`, the name `mindhead-helper-<ids.randomId(10)>` (addition to the specification), the labels `mindhead.managed` = `1`, `mindhead.project` and `mindhead.role` = `helper`, the network `none`, a `tmpfs` at `/tmp`, 256 processes, `interactive: true` and the volumes of the job with write access.
3. It calls `createContainer`, which uses the standard input for the profile. Then it calls `engine.run(["start", "--attach", "--interactive", name], job.stdin ?? "")`: the job gets its own standard input.
4. Then read the container with `inspect`. If `State.Status` is `exited`, take `State.ExitCode`, remove the container with `engine.change(["rm", name])` and give `success` with this exit code and the outputs of `run`. An exit code that is not 0 is also a `success`: the caller decides.
5. If `run` gives `unknown`, or the read shows no ended container, give `unknown("interrupted", "it is not known if the helper container ended")` and leave the container. The caller reads the volume before it repeats the job.
6. In `mainContainerSpec`, mount the volume `repositoryVolumeName(projectId)` at `/mindhead/repo`, and the volume `ownerVolume` of `workspaceNames` at `/mindhead/owner` (addition to the specification), each with `readOnly: true`.
7. Let `makeTestWorkspace` make the two volumes with `ensureVolume`: the repository volume with `repositoryLabels`. `cleanup` ignores the refusal `object_in_use` for the repository volume.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-28: the helper gets the job through its own standard input` | `src/controller/containers/helper-container.test.ts` | With `makeRecordingEngine` and `stdin: "job"`: the calls are `change create` with a `stdin` that starts with `{"defaultAction"`, `run start --attach --interactive <name>` with `stdin` `job`, `inspect container <name>` and `change rm <name>`. `State.ExitCode` 7 gives `success` with `exitCode` 7. |
| `DAT-28: a helper whose end is not known is not repeated` | same | `run` gives `unknown("timeout", "x")`. The result is `unknown`. `calls` has one `create` and no `rm`. |
| `DAT-26 DAT-28: the workspace reads the repository volume and cannot change it` | `tests/e2e/helper.test.ts` | `runHelper` with `["sh", "-c", "cat > /mindhead/repo/a"]` and stdin `1`. `cat /mindhead/repo/a` in the main container prints `1`. `touch /mindhead/repo/b` as user 59000 and as user 0 has stderr with `Read-only file system`. A second workspace whose `:ro` volume the test replaces by the same volume without `:ro` permits it for user 0. |
| `DAT-28: the workspace cannot change its ownership record` | same | A helper writes `/mindhead/owner/record`. `cat` in the main container prints it. `sh -c "echo x > /mindhead/owner/record"`, `rm -f /mindhead/owner/record` and `mv /mindhead/owner/record /mindhead/owner/r2` have exit codes that are not 0, and a second `cat` prints the same text. |
| `DAT-26: two projects on one host have two repository volumes` | same | Two workspaces with two values of `projectId`: helpers write `one` and `two` to `/mindhead/repo/a` of the two volumes. Each main container prints the text of its own project. |

**Acceptance**

```sh
bun test src/controller/containers/helper-container.test.ts
bun test tests/e2e/helper.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `/mindhead/repo` and `/mindhead/owner` are read-only in the container specification, not only in a test.
- [ ] No other function than `runHelper` mounts one of the two volumes with write access.

**Out of scope.** The contents of the ownership record (M2-S9). The transfer of commits into the repository volume (M2-S7).

**Common mistakes.** The helper needs its own seccomp profile. Do not leave it out because standard input is in use: `create` and `start` are two commands.

### M2-S1-T10 Create all objects of a workspace

- Size: medium
- Depends on: M2-S1-T09
- Implements: none
- Secondary: DAT-26, DAT-27
- Read: docs/build/conventions.md section 5.4; docs/specs/hosts/engine-results.md section 4 "Why not known is not absent"
- Files: create `src/controller/containers/workspace-objects.ts`; create `src/testing/object-model.ts`; create `src/controller/containers/workspace-objects.test.ts`
- Gives:
  - `ObjectReason` in `src/controller/containers/workspace-objects.ts`: `type ObjectReason = CreateReason | VolumeReason`
  - `WorkspaceObjectsInput` in `src/controller/containers/workspace-objects.ts`: `type WorkspaceObjectsInput = { workspaceId: string; projectId: string; images: { workspace: string; helper: string }; discovery: DiscoveryData; limits: ResourceLimits }`
  - `createWorkspaceObjects` in `src/controller/containers/workspace-objects.ts`: `createWorkspaceObjects(engine: HostEngine, input: WorkspaceObjectsInput): Promise<Outcome<{ main: string }, ObjectReason>>`
  - `ModelObject` in `src/testing/object-model.ts`: `type ModelObject = { kind: "container" | "volume" | "network"; name: string; id: string; labels: Record<string, string>; image?: string; running?: boolean; args: string[] }`
  - `ObjectModel` in `src/testing/object-model.ts`: `type ObjectModel = { objects: ModelObject[]; answer(call: RecordedCall): Outcome<unknown, string>; fault(match: string, result: Outcome<never, string>, times?: number): void }`
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `ensureVolume` in `src/controller/containers/volumes.ts`: `ensureVolume(engine: HostEngine, name: string, labels: Record<string, string>): Promise<Outcome<true, VolumeReason>>` (M2-S1-T06)
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>` (M2-S1-T05)
  - `startContainer` in `src/controller/containers/create-container.ts`: `startContainer(engine: HostEngine, name: string): Promise<Outcome<true, HostEngineRefusal>>` (M2-S1-T05)
  - `mainContainerSpec` in `src/controller/containers/main-container.ts`: `mainContainerSpec(input: MainContainerInput): ContainerSpec` (M2-S1-T03)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `workspaceLabels` in `src/controller/data-model/object-labels.ts`: `workspaceLabels(input: { workspaceId: string; projectId: string; role?: "workspace" | "engine" | "egress" | "helper" }): Record<string, string>` (M2-S1-T08)
  - `repositoryVolumeName` in `src/controller/data-model/object-names.ts`: `repositoryVolumeName(projectId: string): string` (M2-S1-T08)
  - `repositoryLabels` in `src/controller/data-model/object-labels.ts`: `repositoryLabels(projectId: string): Record<string, string>` (M2-S1-T08)
  - `configLabel` in `src/controller/data-model/object-labels.ts`: `configLabel(data: DiscoveryData): Outcome<Record<string, string>, "bad_label">` (M2-S1-T08)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `RecordedCall` in `src/testing/recording-engine.ts`: `type RecordedCall = { method: "read" | "change" | "run" | "inspect" | "readHostFile"; args: string[]; stdin?: string }` (M2-S1-T01)

**Goal.** One function makes the volumes and the main container of a workspace, and can run again after an interruption.

**Steps**

1. In `workspace-objects.ts`, export `createWorkspaceObjects`. First it calls `ensureVolume` for the code, home and owner volume of `workspaceNames` with `workspaceLabels` without a role, and for the repository volume `repositoryVolumeName(projectId)` with `repositoryLabels`.
2. Then it reads the main container. If it is absent, call `createContainer` with `mainContainerSpec` (with `configLabel(input.discovery)`) and `startContainer`. Stop at the first result that is not `success` and return it.
3. If the main container is there and `State.Running` is `true`: with the same `Config.Image` and the label `mindhead.workspace` of this workspace, return `success` without a change. Else return `failure("name_in_use", ...)`.
4. If the main container is there and does not run: with the label of this workspace, remove it with `rm` and make it again. With a different label, return `failure("name_in_use", ...)`.
5. In `object-model.ts`, export `makeObjectModel`: an engine without a process. `answer` handles `create`, `volume create`, `start`, `stop`, `rm`, `volume rm` and `inspect` on `objects`, with the refusals `name_in_use` and `absent`. `inspect` of a container has `Id`, `Name`, `State.Running`, `Config.Image` and `Config.Labels`; that of a volume has `Name` and `Labels`.
6. `fault` gives `result` for the next `times` (default 1) calls whose words, joined with spaces, contain `match`. For `inspect`, the text is `inspect <kind> <name>`. The object does not change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-27: a repeat of the creation makes nothing twice` | `src/controller/containers/workspace-objects.test.ts` | With `makeRecordingEngine(model.answer)`: the first call sends 4 `volume create`, 1 `create` and 1 `start`. A second call sends only `inspect` calls. For each of the 6 changes in turn, a fault `failure("refused", "x")` ends the first call, and the next call makes only the absent objects: the model has 5 objects. |
| `DAT-27: an unknown read stops the creation` | same | `fault("inspect container", unknown("timeout", "x"))`: the result is `unknown`, and `calls` has no `rm` and no `create` of a container. |
| `DAT-26: a container of a different workspace keeps its place` | same | The model has a container with the name of the main container and a different `mindhead.workspace`, one time running and one time not: `failure` `name_in_use`, and `calls` has no `rm`. |

**Acceptance**

```sh
bun test src/controller/containers/workspace-objects.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `createWorkspaceObjects` returns `unknown` when the engine does not answer.
- [ ] A container that runs with a different label is not removed.

**Out of scope.** The removal of the containers (M2-S1-T10b), the network (M2-S3), the state machine and the store (M2-S7).

### M2-S1-T10b Remove the containers and keep the volumes

- Size: medium
- Depends on: M2-S1-T10
- Implements: DAT-27
- Read: docs/specs/interfaces/data-model.md section 4 "Files on the host"; docs/build/conventions.md section 5.4
- Files: change `src/controller/containers/workspace-objects.ts`; change `src/controller/containers/workspace-objects.test.ts`; change `src/controller/containers/container-spec.ts`; change `src/testing/workspace-target.ts`; create `tests/e2e/workspace-objects.test.ts`
- Gives:
  - `removeWorkspaceContainers` in `src/controller/containers/workspace-objects.ts`: `removeWorkspaceContainers(engine: HostEngine, workspaceId: string): Promise<Outcome<true, HostEngineRefusal>>`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `HostEngineRefusal` in `src/controller/containers/host-engine.ts`: `type HostEngineRefusal = EngineRefusal | "absent"` (M2-S1-T01)
  - `createWorkspaceObjects` in `src/controller/containers/workspace-objects.ts`: `createWorkspaceObjects(engine: HostEngine, input: WorkspaceObjectsInput): Promise<Outcome<{ main: string }, ObjectReason>>` (M2-S1-T10)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `TestWorkspace` in `src/testing/workspace-target.ts`: `type TestWorkspace = { engine: HostEngine; id: string; name: string; images: { workspace: string; helper: string }; volumes: { code: string; home: string }; exec(argv: string[], user?: string): Promise<ProgramResult>; replace(): Promise<void>; cleanup(): Promise<void> }` (M2-S1-T06)
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel` (M2-S1-T10)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `renderCreateArgs` in `src/controller/containers/container-spec.ts`: `renderCreateArgs(spec: ContainerSpec): Outcome<string[], SpecReason>` (M2-S1-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The controller can replace the containers of a workspace, and the files in the volumes stay.

**Steps**

1. In `workspace-objects.ts`, export `removeWorkspaceContainers`. For `engine`, `main`, `newGate` and `gate` of `workspaceNames`, in this sequence, it sends `stop --time 10 <name>` and then `rm <name>`. It keeps the volumes.
2. The refusal `absent` is a success and goes to the next name. After an `unknown`, read the container one time: an absent container is a success; each other answer ends the function with the `unknown`. A different `failure` ends the function with this `failure`.
3. In `renderCreateArgs`, add `--restart unless-stopped` for the role `workspace`. The restart itself (CMP-27) has its test in M2-S6.
4. Let `makeTestWorkspace` call `createWorkspaceObjects` if it has no `remove`, `add` and `profile`. `replace()` of `TestWorkspace` calls `removeWorkspaceContainers` and then the same creation.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-27: a removal of the containers keeps the volumes` | `src/controller/containers/workspace-objects.test.ts` | With `makeRecordingEngine(model.answer)` after `createWorkspaceObjects`: `success`, the model has 0 containers and 4 volumes. The first `stop` is for `mindhead-<id>-engine`. A second call also gives `success`. |
| `DAT-27: an end that is not known stops the removal` | same | `fault("rm mindhead-", unknown("timeout", "x"))` for a main container that is there: the result is `unknown`, and `calls` has no command for `mindhead-<id>-gate`. |
| `DAT-27: files in the volumes stay when the containers are replaced` | `tests/e2e/workspace-objects.test.ts` | Write `/home/agent/record` and `/workspace/a` with the text `1`. After `replace()`, `Id` of the container is different, and the two files have the text `1`. |

**Acceptance**

```sh
bun test src/controller/containers/workspace-objects.test.ts
bun test tests/e2e/workspace-objects.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `1 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] No command of `removeWorkspaceContainers` names a volume.
- [ ] `removeWorkspaceContainers` gives `success` only if the engine said for each container that it is absent or removed.

**Out of scope.** The network (M2-S3), the state machine and the store (M2-S7), the engine container (M2-S10).

### M2-S1-T11 Refuse to remove an object of a different identity

- Size: medium
- Depends on: M2-S1-T10b
- Implements: DAT-23, DAT-25
- Read: docs/specs/interfaces/data-model.md section 4 "Engine labels"
- Files: create `src/controller/containers/remove-object.ts`; create `src/controller/containers/remove-object.test.ts`; change `src/controller/containers/workspace-objects.ts`; change `src/testing/object-model.ts`; create `tests/e2e/remove-object.test.ts`
- Gives:
  - `removeWorkspaceVolume` in `src/controller/containers/remove-object.ts`: `removeWorkspaceVolume(engine: HostEngine, name: string, expected: { workspaceId: string; projectId: string }): Promise<Outcome<"removed" | "absent", RemovalReason>>`
  - `removeRepositoryVolume` in `src/controller/containers/remove-object.ts`: `removeRepositoryVolume(engine: HostEngine, projectId: string): Promise<Outcome<"removed" | "absent", RemovalReason>>`
  - `RemovalReason` in `src/controller/containers/remove-object.ts`: `type RemovalReason = "labels_differ" | "in_use" | HostEngineRefusal`
  - `labelDifference` in `src/controller/containers/remove-object.ts`: `labelDifference(name: string, labels: Record<string, string>, expected: Record<string, string>): Found<string>`
  - `removeWorkspaceContainers` in `src/controller/containers/workspace-objects.ts`: `removeWorkspaceContainers(engine: HostEngine, workspaceId: string): Promise<Outcome<true, HostEngineRefusal | "labels_differ">>`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `HostEngineRefusal` in `src/controller/containers/host-engine.ts`: `type HostEngineRefusal = EngineRefusal | "absent"` (M2-S1-T01)
  - `workspaceLabels` in `src/controller/data-model/object-labels.ts`: `workspaceLabels(input: { workspaceId: string; projectId: string; role?: "workspace" | "engine" | "egress" | "helper" }): Record<string, string>` (M2-S1-T08)
  - `repositoryVolumeName` in `src/controller/data-model/object-names.ts`: `repositoryVolumeName(projectId: string): string` (M2-S1-T08)
  - `repositoryLabels` in `src/controller/data-model/object-labels.ts`: `repositoryLabels(projectId: string): Record<string, string>` (M2-S1-T08)
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel` (M2-S1-T10)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `ensureVolume` in `src/controller/containers/volumes.ts`: `ensureVolume(engine: HostEngine, name: string, labels: Record<string, string>): Promise<Outcome<true, VolumeReason>>` (M2-S1-T06)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The controller removes a volume only if its labels agree with the workspace, and a repository volume only if no workspace uses it.

**Steps**

1. In `remove-object.ts`, export `labelDifference`. It compares each key of `expected`. The first key that is absent or different gives `found("<name>: the label <key> is <value or 'absent'> and not <expected value>. Examine the object and remove it with the engine if you do not need it.")`. No difference gives `ABSENT`.
2. Export `removeWorkspaceVolume`. It reads the volume with `inspect`. Absent gives `success("absent")`. A difference to `workspaceLabels` without a role gives `failure("labels_differ", <text of labelDifference>)`. Then it sends `volume rm <name>` without a force option.
3. After an `unknown` of `volume rm`, read one time: absent gives `success("removed")`, all else gives the first result. The refusal `object_in_use` of the engine gives `failure("in_use", ...)`.
4. Export `removeRepositoryVolume`. It checks `repositoryLabels` in the same way. Then it reads `ps --all --filter volume=<name> --format {{.Names}}`. A line in the answer gives `failure("in_use", "<name> is in use by <names with commas>")`. A read that gives `failure` or `unknown` returns `unknown` and removes nothing.
5. In `removeWorkspaceContainers`, read each container before the `stop`, and compare the label `mindhead.workspace` with `labelDifference`. A difference gives `failure("labels_differ", ...)` and sends no change for it.
6. In `object-model.ts`, handle `ps --all --filter volume=<name>`: it gives the names of the containers whose `args` have a `--volume` with this name, one in each line.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-23: an object with a different label is not removed` | `src/controller/containers/remove-object.test.ts` | The volume `mindhead-aaaaaa-code` in `makeObjectModel` with one changed and one absent label in turn, for the three keys: `labels_differ`. For the changed project the message is `mindhead-aaaaaa-code: the label mindhead.project is cccccc and not bbbbbb. Examine the object and remove it with the engine if you do not need it.` `calls` has no `rm`. |
| `DAT-25: an unknown list of users keeps the volume` | same | `fault("ps --all", unknown("timeout", "x"))`: the result is `unknown`, and `calls` has no `volume rm`. |
| `DAT-23: a container with a different label is not stopped` | same | The main container of the model has a different `mindhead.workspace`: `removeWorkspaceContainers` gives `labels_differ`, and `calls` has no `stop` and no `rm`. |
| `DAT-23: a volume with the project label of a different project stays` | `tests/e2e/remove-object.test.ts` | The test makes `mindhead-<id>-code` with a different project label. The removal gives `labels_differ`, and `inspect` finds the volume. For a volume with the correct labels it gives `removed`, and `inspect` gives absent. |
| `DAT-25: a repository volume that a second workspace uses stays` | same | Two workspaces with one `projectId`. After `removeWorkspaceContainers` of the first: `removeRepositoryVolume` gives `in_use`, and `ls /mindhead/repo` in the second has exit code 0. After `removeWorkspaceContainers` of the second, it gives `removed`. |

**Acceptance**

```sh
bun test src/controller/containers/remove-object.test.ts
bun test tests/e2e/remove-object.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] No command in `remove-object.ts` has `-f` or `--force`.
- [ ] A result that is not known never leads to a removal.

**Out of scope.** The removal sequence of a workspace with its snapshot (M3-S11, M3-S12). The check of the ownership record, DAT-24 (M2-S9).

### M2-S1-T12 Get evidence of the profile identity

- Size: medium
- Depends on: M2-S1-T10b
- Implements: ISO-40
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence", last four paragraphs
- Files: create `src/controller/containers/profile-identity.ts`; create `src/controller/containers/profile-identity.test.ts`; create `tests/e2e/profile-identity.test.ts`
- Gives:
  - `checkProfileIdentity` in `src/controller/containers/profile-identity.ts`: `checkProfileIdentity(engine: HostEngine, role: ContainerRole, report: unknown): Promise<Outcome<true, "no_evidence" | "different_profile">>`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `FlatProfile` in `src/controller/containers/seccomp-profile.ts`: `type FlatProfile = { defaultAction: string; defaultErrnoRet: number; architectures: string[]; syscalls: { names: string[]; action: string; errnoRet?: number; args?: { index: number; value: number; valueTwo?: number; op: string }[] }[] }` (M2-S1-T04)
  - `profileFor` in `src/controller/containers/seccomp-profile.ts`: `profileFor(role: ContainerRole, architecture: "x86_64" | "arm64"): Outcome<FlatProfile, "role_not_ready">` (M2-S1-T04)
  - `ContainerRole` in `src/controller/containers/container-spec.ts`: `type ContainerRole = "workspace" | "egress" | "engine" | "helper" | "room"` (M2-S1-T02)
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>` (M2-S1-T05)
  - `startContainer` in `src/controller/containers/create-container.ts`: `startContainer(engine: HostEngine, name: string): Promise<Outcome<true, HostEngineRefusal>>` (M2-S1-T05)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The controller compares the rules that the engine really gave to the kernel with the Mindhead profile of the role.

**Steps**

1. In `profile-identity.ts`, export `readAppliedProfile(engine: HostEngine, report: unknown): Promise<Outcome<FlatProfile, "no_evidence">>`. `report` is the value of `engine.inspect("container", name)`. Select the engine by `engine.facts.engine`.
2. For `podman`: take `OCIConfigPath` of the report, read the file with `engine.readHostFile`, and parse `linux.seccomp` with a strict `zod` schema. `SecurityOpt` of Podman has only the path `/dev/stdin` and is no evidence. A read of the file without an answer stays `unknown`.
3. For `docker`: take the entry of `HostConfig.SecurityOpt` that starts with `seccomp=` and parse the JSON text after it with the same schema.
4. An absent `OCIConfigPath`, an absent `linux.seccomp`, an absent entry, the text `unconfined`, a text that is not JSON, and a key that the schema does not know (for example `listenerPath`) give `failure("no_evidence", <what is absent or not known>)`.
5. Export `sameProfile(applied: FlatProfile, expected: FlatProfile): boolean`. Make one entry for each name and rule: name, action, `errnoRet` (default 1 for `SCMP_ACT_ERRNO`) and `args` with `valueTwo` default 0. Compare the two sets, `defaultAction`, `defaultErrnoRet` (default 1) and the set of `architectures`. The sequence does not count.
6. Export `checkProfileIdentity`. It reads the applied profile and compares it with `profileFor(role, engine.facts.architecture)`. A difference gives `failure("different_profile", "the container has a different seccomp profile")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-40: the same rules in a different sequence are equal` | `src/controller/containers/profile-identity.test.ts` | `sameProfile` is `true` for the workspace profile and a copy with reversed `names`, reversed `syscalls` and an explicit `errnoRet: 1` and `valueTwo: 0`. |
| `ISO-40: one different rule is refused` | same | The recorded `config.json` text in turn without one name, with one changed action, with one changed argument value and with one more architecture: `checkProfileIdentity` gives `different_profile` each time. |
| `ISO-40: absent evidence is refused` | same | A report without `OCIConfigPath`, a file `{"linux":{}}` and a profile with the key `listenerPath` give `no_evidence`. `readHostFile` with `unknown` gives `unknown`. For `docker`, `SecurityOpt` `["seccomp=unconfined"]` gives `no_evidence`. |
| `ISO-40: a container of the controller has the exact profile` | `tests/e2e/profile-identity.test.ts` | `checkProfileIdentity` gives `success` for the main container of `makeTestWorkspace`, and for a container of the role `egress` that the test makes with `createContainer` and `startContainer`. |
| `ISO-40: a container with one more permitted call is refused` | same | `makeTestWorkspace` with `profile` = the JSON text of the workspace profile with the additional rule `{ names: ["unshare"], action: "SCMP_ACT_ALLOW" }` gives `different_profile`. With `remove: ["--security-opt seccomp=/dev/stdin"]`, the result is not `success`. |

**Acceptance**

```sh
bun test src/controller/containers/profile-identity.test.ts
bun test tests/e2e/profile-identity.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The comparison uses the rules that the engine applied, not a label, a name or a path.
- [ ] `unknown` is not `success` and not `different_profile`.

**Common mistakes.** Podman writes `config.json` when the container starts. Read the evidence only after the start.

### M2-S1-T13 Refuse a host without proof of seccomp

- Size: small
- Depends on: M2-S1-T10b
- Implements: ISO-43, ISO-44
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence"
- Files: create `src/controller/containers/seccomp-support.ts`; create `src/controller/containers/seccomp-support.test.ts`; change `src/controller/containers/workspace-objects.ts`
- Gives:
  - `checkSeccompSupport` in `src/controller/containers/seccomp-support.ts`: `checkSeccompSupport(facts: HostEngineFacts): Outcome<true, "seccomp-absent">`
  - `ObjectReason` in `src/controller/containers/workspace-objects.ts`: `type ObjectReason = CreateReason | VolumeReason | "seccomp-absent"`
- Uses:
  - `HostEngineFacts` in `src/controller/containers/host-engine.ts`: `type HostEngineFacts = { engine: "podman" | "docker"; version: string; architecture: "x86_64" | "arm64"; seccomp: "yes" | "no" | "not_known"; appArmor: "yes" | "no" | "not_known" }` (M2-S1-T01)
  - `createWorkspaceObjects` in `src/controller/containers/workspace-objects.ts`: `createWorkspaceObjects(engine: HostEngine, input: WorkspaceObjectsInput): Promise<Outcome<{ main: string }, ObjectReason>>` (M2-S1-T10)
  - `WorkspaceObjectsInput` in `src/controller/containers/workspace-objects.ts`: `type WorkspaceObjectsInput = { workspaceId: string; projectId: string; images: { workspace: string; helper: string }; discovery: DiscoveryData; limits: ResourceLimits }` (M2-S1-T10)
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel` (M2-S1-T10)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `CreateReason` in `src/controller/containers/create-container.ts`: `type CreateReason = SpecReason | HostEngineRefusal` (M2-S1-T05)
  - `VolumeReason` in `src/controller/containers/volumes.ts`: `type VolumeReason = "bad_volume" | "labels_differ" | HostEngineRefusal` (M2-S1-T06)

**Goal.** A start on a host without known seccomp support makes no object and tells the cause.

**Steps**

1. In `seccomp-support.ts`, export `checkSeccompSupport`. The value `yes` of `facts.seccomp` gives `success(true)`.
2. The value `no` gives `failure("seccomp-absent", "The host does not support seccomp. Use a kernel and an engine with seccomp, then examine the host again.")`.
3. The value `not_known` gives `unknown("no_answer", "It is not known if the host supports seccomp. Examine the host again.")`.
4. Call the function with `engine.facts` as the first step of `createWorkspaceObjects`, before each read and each change. Return each result other than `success`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-43 ISO-44: a host without seccomp makes no object` | `src/controller/containers/seccomp-support.test.ts` | With `makeRecordingEngine(model.answer, { seccomp: "no" })`: `createWorkspaceObjects` gives `failure` `seccomp-absent` with the exact message of step 2, and `calls` is empty. |
| `ISO-43 ISO-44: a host with an unknown value makes no object` | same | With `seccomp: "not_known"`: `unknown` with the exact message of step 3, and `calls` is empty. |
| `ISO-43: a host with seccomp continues` | same | With `seccomp: "yes"`: `success`, and the first call is `inspect` of the code volume. |

**Acceptance**

```sh
bun test src/controller/containers/seccomp-support.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two messages are different, and each one names a next step.
- [ ] No code path of `createWorkspaceObjects` comes before the check.

**Out of scope.** The message in the clients (table Carried).

### M2-S1-T14 Put the audits into the startup sequence

- Size: medium
- Depends on: M2-S1-T11, M2-S1-T12, M2-S1-T13
- Implements: ISO-21, ISO-22, ISO-23, ISO-24
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence"
- Files: create `src/controller/containers/startup-sequence.ts`; create `src/controller/containers/startup-sequence.test.ts`; create `tests/e2e/startup-sequence.test.ts`
- Gives:
  - `AuditTarget` in `src/controller/containers/startup-sequence.ts`: `type AuditTarget = { name: string; role: ContainerRole }`
  - `Audit` in `src/controller/containers/startup-sequence.ts`: `type Audit = (targets: AuditTarget[]) => Promise<Outcome<true, "audit_failed">>`
  - `StartupStages` in `src/controller/containers/startup-sequence.ts`: `type StartupStages = { create(): Promise<Outcome<AuditTarget[]>>; audit: Audit; checkout(): Promise<Outcome<true>>; startNestedEngine?: () => Promise<Outcome<AuditTarget[]>>; startAgent(): Promise<Outcome<true>> }`
  - `runStartup` in `src/controller/containers/startup-sequence.ts`: `runStartup(stages: StartupStages): Promise<Outcome<true, string>>`
  - `basicAudit` in `src/controller/containers/startup-sequence.ts`: `basicAudit(engine: HostEngine): Audit`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `ContainerRole` in `src/controller/containers/container-spec.ts`: `type ContainerRole = "workspace" | "egress" | "engine" | "helper" | "room"` (M2-S1-T02)
  - `checkProfileIdentity` in `src/controller/containers/profile-identity.ts`: `checkProfileIdentity(engine: HostEngine, role: ContainerRole, report: unknown): Promise<Outcome<true, "no_evidence" | "different_profile">>` (M2-S1-T12)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `removeWorkspaceContainers` in `src/controller/containers/workspace-objects.ts`: `removeWorkspaceContainers(engine: HostEngine, workspaceId: string): Promise<Outcome<true, HostEngineRefusal | "labels_differ">>` (M2-S1-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** One function fixes the sequence: containers, audit, checkout, nested engine, second audit, agent. No caller can go around it.

**Steps**

1. In `startup-sequence.ts`, export the types of Gives and `runStartup`. It runs `create`, `audit` with the targets of `create`, and `checkout`.
2. If `startNestedEngine` is there, `runStartup` then calls it and calls `audit` with the targets of `create` and the new ones together. The last call is `startAgent`. Each result other than `success` ends the function and goes back unchanged.
3. Before each `audit`, a list that is empty or has no target with the role `workspace` gives `failure("audit_failed", "the list of containers has no main container")`: an audit of nothing must not pass.
4. Export `basicAudit`, the stand-in for the audit of M2-S2. For each target it calls `engine.inspect("container", name)`. Absent gives `failure("audit_failed", "<name>: the engine has no such container")`. `unknown` stays `unknown`.
5. Then `basicAudit` calls `checkProfileIdentity`. A `failure` gives `failure("audit_failed", "<name>: <message>")`, and `unknown` stays `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-21 ISO-22: the audits are at their places` | `src/controller/containers/startup-sequence.test.ts` | Stages that add their name to a list, with the targets `m` (workspace) and `g` (egress), and the nested engine `e`: the list is `create`, `audit m g`, `checkout`, `engine`, `audit m g e`, `agent`. Without `startNestedEngine` it is `create`, `audit m g`, `checkout`, `agent`. |
| `ISO-23: a failed or unknown audit starts no agent` | same | The first and the second audit in turn give `failure("audit_failed", "x")` and `unknown("timeout", "x")`: the result is the same value, and the list has no `agent`. For the first audit it also has no `checkout`. |
| `ISO-24: an absent container fails the audit` | same | `basicAudit` with `makeRecordingEngine`, where `inspect` of each of two targets in turn gives `ABSENT`: `audit_failed`. `runStartup` with an empty list of targets gives `audit_failed` and does not call `audit`. |
| `ISO-24: a container that a person removed stops the start` | `tests/e2e/startup-sequence.test.ts` | `create` calls `makeTestWorkspace` and then `removeWorkspaceContainers`. `runStartup` with `basicAudit` gives `audit_failed`, and `startAgent` was not called. Without the removal it gives `success`, and `startAgent` was called one time. |

**Acceptance**

```sh
bun test src/controller/containers/startup-sequence.test.ts
bun test tests/e2e/startup-sequence.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `startAgent` has one call in the file, after the last audit.
- [ ] There is no option that switches an audit off.

**Out of scope.** The checks of the engine report and the kernel (M2-S2). The real checkout and the agent start (M2-S7, M3-S3). The nested engine (M2-S10).

### M2-S1-T15 Add the demonstration of the sprint

- Size: medium
- Depends on: M2-S1-T11, M2-S1-T14
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s1.ts`
- Gives: none
- Uses:
  - `createWorkspaceObjects` in `src/controller/containers/workspace-objects.ts`: `createWorkspaceObjects(engine: HostEngine, input: WorkspaceObjectsInput): Promise<Outcome<{ main: string }, ObjectReason>>` (M2-S1-T10)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `checkProfileIdentity` in `src/controller/containers/profile-identity.ts`: `checkProfileIdentity(engine: HostEngine, role: ContainerRole, report: unknown): Promise<Outcome<true, "no_evidence" | "different_profile">>` (M2-S1-T12)
  - `removeWorkspaceVolume` in `src/controller/containers/remove-object.ts`: `removeWorkspaceVolume(engine: HostEngine, name: string, expected: { workspaceId: string; projectId: string }): Promise<Outcome<"removed" | "absent", RemovalReason>>` (M2-S1-T11)
  - `ensureVolume` in `src/controller/containers/volumes.ts`: `ensureVolume(engine: HostEngine, name: string, labels: Record<string, string>): Promise<Outcome<true, VolumeReason>>` (M2-S1-T06)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)

**Goal.** One script shows a workspace container and its limits on the real engine.

**Steps**

1. Create the script. It makes an `E2eTarget` value itself: the name `podman@local`, the program `podman`, the local route, a new directory below `os.tmpdir()` as `home`, the settings `{}`, 10 random hexadecimal digits as `runId`. All steps use `makeTestWorkspace`. Remove all objects in a `finally` part.
2. Step 1: call `makeTestWorkspace`, which calls `createWorkspaceObjects`. Print the name and the labels of the main container and the four volumes.
3. Step 2: print the outputs of `id`, `touch /usr/x` and `unshare -U true` in the main container. They must contain `uid=59000`, `Read-only file system` or `Permission denied`, and `Operation not permitted`.
4. Step 3: print `Mounts`, `PidsLimit`, `Memory` and `NanoCpus` of the engine report. There must be 4 volume mounts and the limits 512, 1073741824 and 1500000000.
5. Step 4: print the result of `checkProfileIdentity`: `success`. Then print it for a second workspace whose `profile` also permits `unshare`: `different_profile`.
6. Step 5: make the volume `mindhead-<id>-code` of an identifier without a workspace with a different project label by `ensureVolume`. Call `removeWorkspaceVolume` and print its message. The reason must be `labels_differ`. Remove the volume with the engine.
7. Print `STEP <n> OK: <text>` after each step and `M2-S1 DEMO PASSED` as the last line. Exit with 1 at the first step that does not give the expected result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s1.ts
podman ps -aq --filter label=mindhead.managed=1 | wc -l
bun run check
```

Expected: five lines `STEP 1 OK` to `STEP 5 OK`, the last line `M2-S1 DEMO PASSED`; `0`; exit code 0.

**Done when**
- [ ] The script checks each result itself and does not only print it.
- [ ] `podman ps -a --filter label=mindhead.managed=1` is empty after the script, also after a failed step.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| DAT-20 | The labels of a room and of an assessment container. The network label is in M2-S3-T01b. | M5-S9 |
| DAT-22 | The procedure with a login and a secret of a project. | M3-S16 |
| DAT-23 | The message of a removal that a person requested, one time, with the cause and the next step. | M3-S16 |
| DAT-26 | The commits of the origin in the repository volume. | M2-S11 |
| DAT-27 | The files of table 14 that later sprints write: checkpoint, test run and message. | M4-S8 |
| DAT-28 | The refresh after a new commit in the origin writes through the helper container. | M2-S11 |
| DAT-29 | The record of the delivered skills with their content revision. No file is delivered before that sprint. | M5-S8 |
| ISO-22 | The second audit with a real engine container. | M2-S10 |
| ISO-44 | The command line shows which of the two causes applies. | M3-S15 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S1
```

Expected: Each of the three commands exits with 0. The trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s1.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows `uid=59000`, `Read-only file system` or `Permission denied`, and `Operation not permitted`. Step 4 shows one accepted and one refused profile. The last line is `M2-S1 DEMO PASSED`.
