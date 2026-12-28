# M2-S1 Workspace containers

Milestone: M2 workspace
Sprint: M2-S1
Depends on: M1-S5
Requirements: DAT 20-29; ISO 1-24, 40, 43-44
Specifications: docs/specs/interfaces/data-model.md, docs/specs/isolation/containers.md
Tasks: 15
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
grep -rnE 'export (async )?(function|const) (runHostCommand|runEngineCommand)' src/controller
grep -rn 'forEachTarget' src/testing/e2e-target.ts
```

Expected: exit code 0; `true true`; the path of the file; one line for each of the two functions; at least one line.
M2-S1-T01 and M2-S1-T02 are the only cards that call the functions of M1 directly. If a function of M1 has a different name, adapt only the files of these two cards.

## Deliveries

- D1: `createWorkspaceObjects` makes the main container with user and group 59000, a read-only root, no capabilities, `no-new-privileges` and the workspace profile, and starts it under `tini` (M2-S1-T02 to M2-S1-T05, M2-S1-T10).
- D2: The volumes, the mounts, the `tmpfs` mounts and the resource limits are those of ISO-10 to ISO-20 (M2-S1-T06, M2-S1-T07).
- D3: The start refuses a host without seccomp, does its stages in the sequence of ISO-21 to ISO-24, and the evidence of the profile identity comes from the engine (M2-S1-T12, M2-S1-T13, M2-S1-T14).
- D4: Each object has the labels and the name of tables 11 and 12, and the volumes have the contents of table 13. The volume of the ownership record is there (M2-S1-T06, M2-S1-T08, M2-S1-T09, M2-S1-T11).
- D5: `bun scripts/dev/demo-m2-s1.ts` shows one workspace container and its limits (M2-S1-T15).

## Tasks

### M2-S1-T01 Add the engine interface for workspace objects

- Size: small
- Depends on: none
- Implements: none
- Read: docs/build/conventions.md sections 5.1 and 5.4; docs/specs/hosts/engine-results.md section 4 "The three results"
- Files: create `src/controller/containers/host-engine.ts`; create `src/testing/recording-engine.ts`; create `src/controller/containers/host-engine.test.ts`

**Goal.** All code of this milestone uses one small interface for the engine of a host. A unit test can replace it.

**Steps**
1. In `host-engine.ts`, export `type EngineFacts = { engine: "podman" | "docker"; version: string; architecture: "x86_64" | "arm64"; seccomp: "yes" | "no" | "not_known"; appArmor: "yes" | "no" | "not_known" }`.
2. Export `type ObjectKind = "container" | "volume" | "network"` and `type EngineOutput = { stdout: string; stderr: string }`.
3. Export `interface HostEngine` with `facts: EngineFacts`, `read(args: string[]): Promise<Outcome<EngineOutput>>`, `change(args: string[], stdin?: string | Uint8Array): Promise<Outcome<EngineOutput>>`, `inspect(kind: ObjectKind, name: string): Promise<Outcome<Found<unknown>>>` and `readHostFile(path: string): Promise<Outcome<string>>`.
4. Export `openHostEngine(host, facts: EngineFacts): HostEngine`. `host` is the host record of M0-S3. Its methods call `runEngineCommand` and `runHostCommand` of M1-S1. `read` uses the time limit for a read and `change` the one for a change (ENG-2). `readHostFile` runs `cat -- <path>` on the host.
5. `inspect` runs `<kind> inspect <name>`, parses the JSON list and gives `found(<first element>)`. It gives `ABSENT` only if M1 says that the engine answered "absent". JSON that is not readable gives `unknown("bad_answer", ...)`.
6. In `recording-engine.ts`, export `class RecordingEngine implements HostEngine`. Its constructor takes `EngineFacts` and `answer: (call: { method: string; args: string[] }) => Outcome<unknown>`. `calls` has each call with its standard input.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `inspect gives found, absent and not known` | `src/controller/containers/host-engine.test.ts` | With `fake-engine` as the engine program: a JSON list gives `found: true`; the text for an absent container gives `success` with `found: false`; damaged JSON gives `unknown`. |
| `a refused change is a failure and a silent engine is not known` | same | `change` gives `failure` for a name in use, and `unknown` for an engine that does not answer in the time limit of the test clock. |
| `the recording engine keeps the sequence and the input` | same | Two calls are in `calls` in sequence, the second one with its standard input. |

**Acceptance**

```sh
bun test src/controller/containers/host-engine.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other file of `src/controller/containers/` will need an import from M1. All go through `HostEngine`.
- [ ] `HostEngine` has no method that returns a plain value for a remote object.

**Common mistakes.** Do not return `found: false` for each exit code that is not 0. Only the classification of M1-S1 can say "absent".

### M2-S1-T02 Start the thinnest main container

- Size: medium
- Depends on: M2-S1-T01
- Implements: ISO-1, ISO-2, ISO-3, ISO-4, ISO-8
- Read: docs/specs/isolation/containers.md section 4 "Process privileges"; docs/build/conventions.md section 6.4
- Files: create `src/controller/containers/container-spec.ts`; create `src/controller/containers/container-spec.test.ts`; create `src/testing/workspace-target.ts`; create `tests/e2e/containers.test.ts`

**Goal.** A main container starts on the real engine as user 59000 without capabilities, and one test helper can show each limit with and without its option.

**Steps**
1. In `container-spec.ts`, export `type ContainerRole = "workspace" | "egress" | "engine" | "helper" | "room"` and `type ContainerSpec = { name: string; role: ContainerRole; image: string; command: string[]; network: { kind: "none" } }`. Later cards add fields. The type has no field for privileged mode, a bind mount, a device or a capability.
2. Export `const CONTAINER_USER = "59000:59000" // ISO-1` and `renderCreateArgs(spec: ContainerSpec): Outcome<string[], "bad_name" | "role_not_ready">`. It gives `["create", "--name", name, "--user", CONTAINER_USER, "--cap-drop", "ALL", "--read-only", "--network", "none", image, ...command]`. A name must match `^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$`. The role `engine` gives `failure("role_not_ready")` until M2-S10.
3. In `workspace-target.ts`, export `makeTestWorkspace(target, change?: { remove?: string[]; add?: string[] })`. It opens a `HostEngine` of `src/controller/containers/host-engine.ts` for the target, gets the names of the workspace image and the helper image from the build of M1-S3 (one build for each target), renders the arguments for the command `tini -- sleep infinity`, applies `change`, creates and starts the container.
4. `change.remove` removes each named option together with its value. If an option is not in the arguments, the helper throws, so that a wrong name cannot pass. `change.add` puts words immediately after `create`.
5. The helper returns `{ engine, name, exec(argv: string[], user?: string): Promise<{ exitCode: number; stdout: string; stderr: string }>, cleanup() }`. `cleanup` removes only the objects that this call made. Call it in `afterEach`.
6. Show the failure first: write the end-to-end tests, and render only `create --name <name> <image>` at first. The two tests must fail, because the bounding set is not empty and the root is writable. Then add the options of step 2.
7. In each end-to-end test, do the same action in a second container that `change` made without the option. The action must succeed there. This part stays in the test: it shows that the test can see a missing control.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-1 ISO-2 ISO-3 ISO-4 ISO-8: the arguments of a container have only the permitted settings` | `src/controller/containers/container-spec.test.ts` | For the roles `workspace`, `egress` and `helper`: `--user 59000:59000`, `--cap-drop ALL` and `--read-only` are there; `--privileged`, `--cap-add` and `--device` are not. |
| `ISO-1 ISO-2: a process of the main container is user 59000 without capabilities` | `tests/e2e/containers.test.ts` | `id -u` and `id -g` print `59000`. `CapEff` and `CapBnd` of `/proc/1/status` have only zeros. In a container without `--cap-drop`, `CapBnd` is not zero. |
| `ISO-3: the root file system refuses a write also for user 0 of the container` | same | `touch /usr/x` with `exec --user 0` ends with `Read-only file system`. In a container without `--read-only`, the same command succeeds. |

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

**Goal.** The main container has `tini` as process 1, and no program in it can get more privileges.

**Steps**
1. In `renderCreateArgs(spec)` of `container-spec.ts`, add `--security-opt no-new-privileges` for each role except `engine`.
2. Create `main-container.ts` with `const SUPERVISOR_COMMAND: readonly string[] = ["tini", "--", "sleep", "infinity"]`. Write the comment `// ISO-9. M2-S5 replaces "sleep infinity" by the supervisor program.` `sleep infinity` is the stand-in for the supervisor.
3. Export `mainContainerSpec(input: { name: string; image: string }): ContainerSpec` with the role `workspace` and the command `SUPERVISOR_COMMAND`.
4. Let `makeTestWorkspace` use `mainContainerSpec`.
5. Show the failure first: run the test of ISO-5 before step 1. It must fail, because `NoNewPrivs` is `0`. Then do step 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-5: the main container and the gate get no-new-privileges` | `src/controller/containers/container-spec.test.ts` | The arguments of the roles `workspace`, `egress` and `helper` have `--security-opt no-new-privileges`. |
| `ISO-5: the kernel refuses new privileges in the main container` | `tests/e2e/containers.test.ts` | `NoNewPrivs` of `/proc/1/status` is `1`. In a container that the test makes without the option, it is `0`. |
| `ISO-9: tini is the parent of the supervisor` | same | `/proc/1/comm` is `tini`, and the process with the command of the supervisor has the parent 1. |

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

**Common mistakes.** `--security-opt` occurs more than once after M2-S1-T05. Let `change.remove` accept `--security-opt no-new-privileges` as one text, and remove only that pair.

### M2-S1-T04 Write the workspace seccomp profile

- Size: medium
- Depends on: M2-S1-T01
- Implements: ISO-7
- Read: docs/specs/isolation/containers.md section 4 "System calls"; docs/specs/isolation/nested-engine.md section 4 "System calls"
- Files: create `scripts/dev/make-seccomp.ts`; create `images/seccomp/workspace.json`; create `src/controller/containers/seccomp-profile.ts`; create `src/controller/containers/seccomp-profile.test.ts`

**Goal.** The Mindhead workspace profile is a file in the build tree, and a pure function gives the exact rules for one processor type.

**Steps**
1. In `scripts/dev/make-seccomp.ts`, read `/usr/share/containers/seccomp.json` of the machine. Take the names of its rule with the action `SCMP_ACT_ALLOW` and without `args`, `includes` and `excludes`, and its `personality` rules.
2. Remove these names: the 14 names of the table of NST-31, and `bpf`, `keyctl`, `perf_event_open`, `fsopen`, `fsconfig`, `fsmount`, `fspick`, `reboot`, `kexec_load`, `kexec_file_load`, `init_module`, `finit_module`, `delete_module`, `settimeofday`, `stime`, `clock_settime`, `clock_settime64`, `adjtimex`, `clock_adjtime`, `clock_adjtime64`, `syslog`, `pidfd_getfd`, `fanotify_init`, `userfaultfd`, `socket`.
3. Add `clone` with the argument 0, the operation `SCMP_CMP_MASKED_EQ`, `value` `2114060288` (the mask `0x7e020000`) and `valueTwo` `0`. Add `clone3` with `SCMP_ACT_ERRNO` and `errnoRet` `38`. Add `socket` with argument 0 equal to `1`, `2`, `10` and `16` (local, IPv4, IPv6, netlink), one rule each.
4. Add `arch_prctl` and `modify_ldt` with `"processors": ["x86_64"]`, and `cacheflush`, `set_tls`, `breakpoint`, `sync_file_range2`, `arm_fadvise64_64` and `arm_sync_file_range` with `"processors": ["arm64"]`. Write `images/seccomp/workspace.json` with `defaultAction` `SCMP_ACT_ERRNO` and `defaultErrnoRet` `1`. Run the script one time and commit the file. A build does not run the script.
5. In `seccomp-profile.ts`, import the JSON file and export `type FlatProfile = { defaultAction: string; defaultErrnoRet: number; architectures: string[]; syscalls: { names: string[]; action: string; errnoRet?: number; args?: { index: number; value: number; valueTwo?: number; op: string }[] }[] }`.
6. Export `profileFor(role: ContainerRole, architecture: "x86_64" | "arm64"): Outcome<FlatProfile, "role_not_ready">`. It keeps the rules of the processor type and removes the key `processors`. `architectures` is `SCMP_ARCH_X86_64`, `SCMP_ARCH_X86`, `SCMP_ARCH_X32` or `SCMP_ARCH_AARCH64`, `SCMP_ARCH_ARM`. The role `engine` gives the failure until M2-S10.
7. Export `decide(profile: FlatProfile, name: string, args: number[]): { action: string; errnoRet: number }` for the tests: the first rule whose name and arguments agree, else the default.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-7: the profile refuses the calls that change the isolation` | `src/controller/containers/seccomp-profile.test.ts` | `decide` gives `SCMP_ACT_ERRNO` for each name that step 2 removes, except `socket`. |
| `ISO-7: clone is permitted only without namespace flags` | same | `clone` with the argument `0x11` is permitted. With each single bit of `0x7e020000` it is refused. `clone3` gives error 38. |
| `ISO-7: ordinary programs keep their calls` | same | `read`, `openat`, `mmap`, `execve`, `futex`, `kill`, `pipe2`, `connect` and `ptrace` are permitted, also `socket` with 1, 2 and 10. `socket` with 40 is refused. |
| `ISO-7: each processor type has its own rules` | same | `arch_prctl` is permitted for `x86_64` only. No rule has the key `processors`. An unknown role does not compile. |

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
- Implements: ISO-6, ISO-7
- Read: docs/specs/hosts/transport.md section 4 "The engine and its command line"
- Files: change `src/controller/containers/container-spec.ts`; create `src/controller/containers/create-container.ts`; create `src/controller/containers/create-container.test.ts`; change `src/testing/workspace-target.ts`; change `tests/e2e/containers.test.ts`

**Goal.** Each container of Mindhead starts with the Mindhead profile, and the kernel refuses `unshare` for the agent.

**Steps**
1. In `renderCreateArgs` of `container-spec.ts`, add `--security-opt seccomp=/dev/stdin` for each role.
2. In `create-container.ts`, export `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, "bad_name" | "role_not_ready" | "refused">>`. It takes `profileFor(spec.role, engine.facts.architecture)` of `src/controller/containers/seccomp-profile.ts` and calls `engine.change(args, JSON.stringify(profile))`.
3. If `change` gives `unknown`, call `engine.inspect("container", spec.name)` one time (ENG-19). A container that is there gives `success`. An absent one gives `failure("refused", ...)`. An unknown read stays `unknown`. Do not send a second `create`.
4. Export `startContainer(engine: HostEngine, name: string): Promise<Outcome<true, "refused">>`. After `unknown`, read `State.Running` of the container and decide from it in the same way.
5. Let `makeTestWorkspace` use the two functions. For `change`, let the helper call the engine itself with the changed arguments and the same standard input.
6. Show the failure first: run the end-to-end test before step 1. `unshare -U true` must succeed, because the default profile of Podman permits it. Thus the test fails. Then do step 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-6: the profile goes to the engine through standard input` | `src/controller/containers/create-container.test.ts` | With `RecordingEngine` of `src/testing/recording-engine.ts`: the arguments have `seccomp=/dev/stdin`, and the standard input is the JSON text of `profileFor("workspace", ...)`, also for the role `egress`. |
| `ISO-6: a lost answer to create leads to a read and no second create` | same | `change` gives `unknown`. The next call is `inspect`. For found, absent and unknown the result is success, failure and unknown. There is one `create`. |
| `ISO-7: the agent cannot make a namespace` | `tests/e2e/containers.test.ts` | As user 59000, `unshare -U true` ends with `Operation not permitted`. In a container without the option `seccomp=/dev/stdin`, it ends with 0. |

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

**Goal.** The main container has the code volume and the home volume at their paths, and no text can turn a volume into a host path.

**Steps**
1. In `container-spec.ts`, add the field `volumes: { name: string; at: string; readOnly: boolean }[]`. Render each one as `--volume <name>:<at>` or `--volume <name>:<at>:ro`.
2. `renderCreateArgs` gives `failure("bad_volume", ...)` if the name does not match `^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$` (no slash, ISO-10). It gives `failure("bad_path", ...)` if the path does not match `^/[A-Za-z0-9_./-]+$` (no colon, ISO-11) or has a part `..`.
3. In `volumes.ts`, export `ensureVolume(engine: HostEngine, name: string, labels: Record<string, string>): Promise<Outcome<true, "bad_volume" | "refused">>`. It checks the name, reads the volume with `inspect`, and runs `volume create --label <k>=<v> ... <name>` only for an absent volume. An unknown read gives `unknown` and no `create`.
4. Let `mainContainerSpec` take `codeVolume` and `homeVolume` and mount them at `/workspace` and `/home/agent`, not read-only.
5. Let `makeTestWorkspace` make two volumes with names from its own random identifier, and remove them in `cleanup`.
6. Show the failure first: write the end-to-end test before step 4. The file must be absent after the second start, and the test must fail.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-10: a volume name with a slash is refused before the engine` | `src/controller/containers/container-spec.test.ts` | `a/b` and `/etc` give `bad_volume`. A `RecordingEngine` has no call after `ensureVolume` with `a/b`. |
| `ISO-11: a mount path with a colon is refused before the engine` | same | `/a:b` and `/a/../b` give `bad_path`. |
| `ISO-12 ISO-13: the code and the home volume keep files when the container goes` | `tests/e2e/volumes.test.ts` | Write a file in `/workspace` and in `/home/agent`. Remove the container and make a new one with the same volumes. The two files are there. `Mounts` of the engine report has type `volume` for the two paths. |
| `ISO-10: the engine takes a path as a bind mount, thus the check is necessary` | same | The test gives `--volume /etc:/x` directly to the engine and sees the type `bind`. The same name through `createContainer` is refused and makes no container. |

**Acceptance**

```sh
bun test src/controller/containers/container-spec.test.ts
bun test tests/e2e/volumes.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The only place that writes `--volume` is `container-spec.ts`.
- [ ] `ensureVolume` sends no `create` after a read that is not known.

**Out of scope.** The volumes of the repository and of the ownership record (M2-S1-T09), and the labels of a volume (M2-S1-T08).

### M2-S1-T07 Limit the temporary file systems and the resources

- Size: medium
- Depends on: M2-S1-T06
- Implements: ISO-14, ISO-15, ISO-16, ISO-17, ISO-18, ISO-19, ISO-20
- Read: docs/specs/isolation/containers.md section 4 "Files and limits"
- Files: change `src/controller/containers/container-spec.ts`; change `src/controller/containers/container-spec.test.ts`; change `src/controller/containers/main-container.ts`; create `tests/e2e/limits.test.ts`

**Goal.** The main container has its memory file systems with their options, and the limits of the workspace apply to it.

**Steps**
1. In `container-spec.ts`, add `tmpfs: { at: string; sizeMiB?: number }[]`. Render `--tmpfs <at>:rw,exec,nosuid,nodev,mode=1777` and append `,size=<n>m` if there is a size. The path has the same check as a volume path.
2. Add `limits: { processes: number; memoryMiB?: number; processors?: number }`. Render `--pids-limit <n>`. Render `--memory <n>m` and `--cpus <n>` only for a value above 0. A value that is `NaN`, negative or not finite gives `failure("bad_limit", ...)`.
3. In `main-container.ts`, set `/tmp` and `/var/tmp` without a size, and `/run` with `RUN_SIZE_MIB = 64 // ISO-15`. Let `mainContainerSpec` take `limits`.
4. Show the failure first: run the end-to-end tests before step 3. The write to `/tmp` must fail with `Read-only file system`, and the program start test must fail.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-14 ISO-15 ISO-16 ISO-17: each tmpfs has its options` | `src/controller/containers/container-spec.test.ts` | The arguments have `/tmp`, `/var/tmp` and `/run` with `exec,nosuid,nodev`, and only `/run` has `size=64m`. |
| `ISO-18 ISO-19 ISO-20: only positive limits go to the engine` | same | 512 processes, 1024 MiB and 1.5 units give `--pids-limit 512 --memory 1024m --cpus 1.5`. Without a memory limit and a processor limit, the two options are absent. `-1` and `NaN` give `bad_limit`. |
| `ISO-14 ISO-16 ISO-17: a program runs on each tmpfs` | `tests/e2e/limits.test.ts` | Copy `/bin/true` to `/tmp`, `/var/tmp` and `/run` and run it: exit code 0. `/proc/mounts` has `tmpfs`, `nosuid` and `nodev`, and not `noexec`, for each path. |
| `ISO-15: a write above 64 MiB to /run fails` | same | `dd` of 65 MiB to `/run/x` fails with `No space left`. In a container with `size=128m` in the place of `size=64m`, it succeeds. |
| `ISO-18 ISO-19 ISO-20: the engine and the kernel have the limits` | same | The engine report has `PidsLimit` 512, `Memory` 1073741824 and `NanoCpus` 1500000000. `/sys/fs/cgroup/pids.max` in the container is `512`. |

**Acceptance**

```sh
bun test src/controller/containers/container-spec.test.ts
bun test tests/e2e/limits.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] A limit that is not a positive number cannot become "no limit" without a failure.
- [ ] `RUN_SIZE_MIB` has its requirement in a comment.

**Common mistakes.** Without `exec`, an engine mounts a `tmpfs` with `noexec`, and builds in the workspace fail.

### M2-S1-T08 Give each object its name and labels

- Size: medium
- Depends on: M2-S1-T07
- Implements: DAT-20, DAT-21, DAT-22
- Read: docs/specs/interfaces/data-model.md section 4 "Engine labels" and "Names of engine objects" (tables 11, 12 and 13)
- Files: create `src/controller/data-model/object-names.ts`; create `src/controller/data-model/object-labels.ts`; create `src/controller/data-model/object-names.test.ts`; change `src/controller/containers/container-spec.ts`; change `src/controller/containers/main-container.ts`; create `tests/e2e/labels.test.ts`

**Goal.** Each engine object has a name from its identifier and the labels that let a controller find it again.

**Steps**
1. In `object-names.ts`, export `workspaceNames(id: string)` that returns `{ main, network, gate, newGate, engine, codeVolume, homeVolume, engineVolume, ownerVolume }`. The values are `mindhead-<id>`, the same again, then the suffixes `-gate`, `-gate-new`, `-engine`, `-code`, `-home`, `-engine` and `-owner`.
2. Export `repositoryVolumeName(projectId: string)` with `mindhead-repo-<projectId>`, and the constants `OUT_NETWORK = "mindhead-out"` and `HOST_MARK = "mindhead-host"`. An identifier that does not match `^[a-z0-9]{6,32}$` is a `Bug`.
3. In `object-labels.ts`, export `workspaceLabels(input: { workspaceId: string; projectId: string; role?: "workspace" | "engine" | "egress" }): Record<string, string>`. It gives `mindhead.managed` = `1`, `mindhead.workspace`, `mindhead.project`, and `mindhead.role` if there is a role.
4. Export `repositoryLabels(projectId)` with `mindhead.managed` and `mindhead.project`, and `configLabel(data: DiscoveryData): { "mindhead.config": string }`. `DiscoveryData` is a strict `zod` object: `workspaceId`, `workspaceName`, `branch`, `baseCommit`, `harness`, `projectId`, `projectName`, `source`. A strict object refuses each other field, for example a task prompt or a secret.
5. Add `labels: Record<string, string>` to `ContainerSpec` and render `--label <k>=<v>`. A key must start with `mindhead.`. `mainContainerSpec` sets the labels of the role `workspace` and the config label.
6. Let `makeTestWorkspace` use `workspaceNames` and `workspaceLabels` for each object. Remove its own names.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-20: the labels of table 11 are complete for each object` | `src/controller/data-model/object-names.test.ts` | For the main container, a volume of the workspace, the volume of the ownership record and the repository volume, the keys and values are those of table 11. |
| `DAT-21: names come from identifiers only` | same | Each name agrees with tables 12 and 13. The functions have no parameter for a display name. A bad identifier throws `Bug`. |
| `DAT-22: the discovery data refuses a field for a secret` | same | `configLabel` with the additional field `secret` or `taskPrompt` is refused. A source with `https://u:p@host/x` is refused. |
| `DAT-20 DAT-21: the objects on the engine have the names and labels` | `tests/e2e/labels.test.ts` | Make a workspace with the display name `shop-fix`. Read all labels with `inspect`. They are those of table 11. No object name contains `shop-fix`. |
| `DAT-22: a known secret text is in no label` | same | Give the container an environment value with a random text. No label of an object contains this text. |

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

**Out of scope.** The label `mindhead.subnet` (M2-S3-T01). The use of the config label at discovery (M2-S8).

### M2-S1-T09 Add the helper container with the repository and owner volumes

- Size: medium
- Depends on: M2-S1-T08
- Implements: DAT-26, DAT-28
- Read: docs/specs/interfaces/data-model.md section 4 "Files on the host"; docs/specs/controller/store.md STO-32
- Files: create `src/controller/containers/helper-container.ts`; create `src/controller/containers/helper-container.test.ts`; change `src/controller/containers/main-container.ts`; change `src/testing/workspace-target.ts`; create `tests/e2e/helper.test.ts`

**Goal.** A workspace reads the repository volume and the ownership record, and only a short helper container writes them.

**Steps**
1. In `helper-container.ts`, export `runHelper(engine: HostEngine, ids: IdSource, job: { image: string; projectId: string; volumes: { name: string; at: string }[]; argv: string[]; stdin?: string | Uint8Array }): Promise<Outcome<{ exitCode: number; stdout: string }, "refused">>`.
2. The container has the role `helper`, the name `mindhead-helper-<10 random characters>`, the labels `mindhead.managed`, `mindhead.project` and `mindhead.role=helper`, the network `none`, a `tmpfs` at `/tmp`, 256 processes, and the image of the parameter.
3. Create it with `createContainer(engine, spec)` of `src/controller/containers/create-container.ts` (the profile uses this standard input). Then run `engine.change(["start", "--attach", "--interactive", name], stdin)`: the job gets its own standard input. Read `State.ExitCode` with `inspect`, then remove the container with `rm`.
4. If the start gives `unknown`, return `unknown` and leave the container. The caller must read the volume before it repeats the job. An exit code that is not 0 is `success` with that code: the caller decides.
5. In `mainContainerSpec`, mount the repository volume at `/mindhead/repo` and the volume `ownerVolume` (`mindhead-<workspace id>-owner`) at `/mindhead/owner`, each one read-only.
6. Show the failure first: mount the two volumes without `readOnly` at first. The end-to-end test must fail because the write from the workspace succeeds. Then set `readOnly: true`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-28: the helper gets the job through its own standard input` | `src/controller/containers/helper-container.test.ts` | With `RecordingEngine` of `src/testing/recording-engine.ts`: `create` has the profile as its input, `start --attach --interactive` has the job input, and then `inspect` and `rm` follow. |
| `DAT-28: a helper whose end is not known is not repeated` | same | `start` gives `unknown`. The result is `unknown`. There is one `create` and no `rm`. |
| `DAT-26 DAT-28: the workspace reads the repository volume and cannot change it` | `tests/e2e/helper.test.ts` | A helper writes `/mindhead/repo/a`. The main container reads it. `touch /mindhead/repo/b` fails with `Read-only file system`, also with `exec --user 0`. In a container without `:ro`, the same command with user 0 succeeds. |
| `DAT-28: the workspace cannot change its ownership record` | same | A helper writes `/mindhead/owner/record`. The main container reads it and cannot write, delete or rename it. |
| `DAT-26: two projects on one host have two repository volumes` | same | Two workspaces of two projects read different files at `/mindhead/repo`. |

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
- Implements: DAT-27
- Read: docs/build/conventions.md section 5.4; docs/specs/hosts/engine-results.md section 4 "Why not known is not absent"
- Files: create `src/controller/containers/workspace-objects.ts`; create `src/controller/containers/workspace-objects.test.ts`; change `src/controller/containers/main-container.ts`; change `src/testing/workspace-target.ts`; create `tests/e2e/workspace-objects.test.ts`

**Goal.** One function makes the volumes and the main container of a workspace and can run again after an interruption.

**Steps**
1. Export `type WorkspaceObjectsInput = { workspaceId: string; projectId: string; images: { workspace: string; helper: string }; discovery: DiscoveryData; limits: ContainerSpec["limits"] }`.
2. Export `createWorkspaceObjects(engine: HostEngine, input: WorkspaceObjectsInput): Promise<Outcome<{ main: string }, ObjectReason>>`. `ObjectReason` is the union of the reasons of the functions that it calls.
3. Sequence: `ensureVolume` of `src/controller/containers/volumes.ts` for the code, home, owner and repository volume; then `createContainer` and `startContainer` of `src/controller/containers/create-container.ts` for the main container. Stop at the first result that is not `success` and return it.
4. If a main container with the name is there: with the same image, the label `mindhead.workspace` of this workspace and `State.Running` true, return `success`. If it does not run, remove it with `rm` and make it again. If it runs with a different image or label, return `failure("name_in_use", ...)`.
5. Export `removeWorkspaceContainers(engine, workspaceId)`: `stop --time 10`, then `rm`, for each container name of `workspaceNames`. It keeps the volumes. An absent container is a success. An unknown result ends the function with `unknown`.
6. Add `--restart unless-stopped` for the role `workspace` (CMP-27 has its test in M2-S6).
7. Let `makeTestWorkspace` call `createWorkspaceObjects`, except when it has `change`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-27: a repeat of the creation makes nothing twice` | `src/controller/containers/workspace-objects.test.ts` | A `RecordingEngine` keeps the objects in a map. A second call sends no `create`. A call after an interruption at each step makes only the absent objects. |
| `DAT-27: an unknown read stops the creation` | same | `inspect` gives `unknown` for the main container. The result is `unknown`. There is no `rm` and no `create`. |
| `DAT-27: files in the volumes stay when the containers are replaced` | `tests/e2e/workspace-objects.test.ts` | Write `/home/agent/record` and `/workspace/a`. Call `removeWorkspaceContainers` and `createWorkspaceObjects`. The container identifier is new and the two files have the same contents. |

**Acceptance**

```sh
bun test src/controller/containers/workspace-objects.test.ts
bun test tests/e2e/workspace-objects.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `createWorkspaceObjects` returns `unknown` when the engine does not answer.
- [ ] A container that runs with a different label is not removed.

**Out of scope.** The network (M2-S3), the state machine and the store (M2-S7), the engine container (M2-S10).

### M2-S1-T11 Refuse to remove an object of a different identity

- Size: medium
- Depends on: M2-S1-T10
- Implements: DAT-23, DAT-25
- Read: docs/specs/interfaces/data-model.md section 4 "Engine labels"
- Files: create `src/controller/containers/remove-object.ts`; create `src/controller/containers/remove-object.test.ts`; change `src/controller/containers/workspace-objects.ts`; create `tests/e2e/remove-object.test.ts`

**Goal.** The controller removes a volume only if its labels agree with the workspace, and a repository volume only if no workspace uses it.

**Steps**
1. Export `removeWorkspaceVolume(engine: HostEngine, name: string, expected: { workspaceId: string; projectId: string }): Promise<Outcome<"removed" | "absent", "labels_differ" | "in_use">>`.
2. It reads the volume with `inspect`. Absent gives `success("absent")`. A difference or an absent label in `mindhead.managed`, `mindhead.workspace` or `mindhead.project` gives `failure("labels_differ", <message with the name, the label and the next step>)`. Then it runs `volume rm <name>` without a force option.
3. Export `removeRepositoryVolume(engine, projectId)`. It checks the project label in the same way. Then it runs `ps --all --filter volume=<name> --format {{.Names}}`. A name in the list gives `failure("in_use", ...)`. An unknown list gives `unknown` and no removal.
4. Use the label check of the first function also before each `rm` in `removeWorkspaceContainers` of `workspace-objects.ts`.
5. Show the failure first: write the end-to-end tests before step 2 with a function that only runs `volume rm`. The volume with the changed label goes away and the test must fail.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-23: an object with a different label is not removed` | `src/controller/containers/remove-object.test.ts` | One changed and one absent label in turn: `labels_differ`, the message names the object, the label and a next step, and no `rm` was sent. |
| `DAT-25: an unknown list of users keeps the volume` | same | `ps` gives `unknown`. The result is `unknown`, and no `volume rm` was sent. |
| `DAT-23: a volume with the project label of a different project stays` | `tests/e2e/remove-object.test.ts` | The test makes a volume with the name of a workspace volume and a different project label. The removal gives `labels_differ`, and the volume is there. With the correct label, it is removed. |
| `DAT-25: a repository volume that a second workspace uses stays` | same | Two workspaces of one project. Remove the containers of the first, then request the repository volume: `in_use`. The second still reads a file at `/mindhead/repo`. After the second is gone, the removal succeeds. |

**Acceptance**

```sh
bun test src/controller/containers/remove-object.test.ts
bun test tests/e2e/remove-object.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] No command in this file has `-f` or `--force`.
- [ ] A result that is not known never leads to a removal.

**Out of scope.** The removal sequence of a workspace with its snapshot (M3-S11, M3-S12). The check of the ownership record, DAT-24 (M2-S9).

### M2-S1-T12 Get evidence of the profile identity

- Size: medium
- Depends on: M2-S1-T10
- Implements: ISO-40
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence", last four paragraphs
- Files: create `src/controller/containers/profile-identity.ts`; create `src/controller/containers/profile-identity.test.ts`; create `tests/e2e/profile-identity.test.ts`

**Goal.** The controller compares the rules that the engine really gave to the kernel with the Mindhead profile of the role.

**Steps**
1. Export `readAppliedProfile(engine: HostEngine, report: unknown): Promise<Outcome<FlatProfile, "no_evidence">>`. `report` is the engine report of `inspect`. `FlatProfile` is the type of `seccomp-profile.ts`.
2. Podman: take `OCIConfigPath` of the report. Read the file with `engine.readHostFile`. Parse `linux.seccomp` with a `zod` schema. The field `SecurityOpt` of Podman has only the path `/dev/stdin` and is no evidence.
3. Docker: take the entry of `HostConfig.SecurityOpt` that starts with `seccomp=` and parse the JSON after it. The text `unconfined` or an absent entry gives `failure("no_evidence", ...)`.
4. Export `sameProfile(applied: FlatProfile, expected: FlatProfile): boolean`. Make one entry for each name and rule: name, action, `errnoRet` (default 1 for `SCMP_ACT_ERRNO`), and `args` with `valueTwo` default 0. Compare the two sets, `defaultAction`, `defaultErrnoRet` (default 1) and the set of `architectures`. The sequence does not count.
5. A key in the applied profile that the schema does not know, for example `listenerPath` or a flag, gives `failure("no_evidence", ...)`. The schema is strict.
6. Export `checkProfileIdentity(engine, role: ContainerRole, report): Promise<Outcome<true, "no_evidence" | "different_profile">>`. An unknown read stays `unknown`. The caller fails the audit for each result other than `success`.
7. Show the failure first: let `checkProfileIdentity` return `success(true)`. The two refusal tests must fail. Then do the comparison.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-40: the same rules in a different sequence are equal` | `src/controller/containers/profile-identity.test.ts` | Shuffled names and rules with explicit defaults are equal to the profile. |
| `ISO-40: one different rule is refused` | same | Remove one name, change one action, change one argument value, and add one architecture, in turn. Each one gives `different_profile`. |
| `ISO-40: absent evidence is refused` | same | No `OCIConfigPath`, a file without `linux.seccomp`, an unknown key: `no_evidence`. A read of the file that gives no answer: `unknown`. |
| `ISO-40: a container of the controller has the exact profile` | `tests/e2e/profile-identity.test.ts` | `checkProfileIdentity` gives `success` for a main container and for a container of the role `egress`. |
| `ISO-40: a container with one more permitted call is refused` | same | The test creates a container with the same option `seccomp=/dev/stdin` and a profile that also permits `unshare`. The result is `different_profile`. A container without the option gives `different_profile` or `no_evidence`. |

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
- Depends on: M2-S1-T10
- Implements: ISO-43, ISO-44
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence"
- Files: create `src/controller/containers/seccomp-support.ts`; create `src/controller/containers/seccomp-support.test.ts`; change `src/controller/containers/workspace-objects.ts`

**Goal.** A start on a host without known seccomp support makes no object and tells the cause.

**Steps**
1. Export `checkSeccompSupport(facts: EngineFacts): Outcome<true, "seccomp-absent">` with `EngineFacts` of `host-engine.ts`.
2. The value `yes` gives `success`. The value `no` gives `failure("seccomp-absent", ...)` with a message that says that the host does not support seccomp and that the kernel or the engine needs it.
3. The value `not_known` gives `unknown("no_answer", ...)` with a message that says that the support is not known and that the person must examine the host again.
4. Call the function as the first step of `createWorkspaceObjects(engine, input)` in `workspace-objects.ts`, before each read and each change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-43 ISO-44: a host without seccomp makes no object` | `src/controller/containers/seccomp-support.test.ts` | With `no`: `createWorkspaceObjects` gives `failure` `seccomp-absent`, the message says that the support is absent, and the `RecordingEngine` has no call. |
| `ISO-43 ISO-44: a host with an unknown value makes no object` | same | With `not_known`: `unknown`, the message says that the support is not known, and there is no call. |
| `ISO-43: a host with seccomp continues` | same | With `yes`, the first call to the engine occurs. |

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
- Depends on: M2-S1-T12, M2-S1-T13
- Implements: ISO-21, ISO-22, ISO-23, ISO-24
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence"
- Files: create `src/controller/containers/startup-sequence.ts`; create `src/controller/containers/startup-sequence.test.ts`; create `tests/e2e/startup-sequence.test.ts`

**Goal.** One function fixes the sequence: containers, audit, checkout, nested engine, second audit, agent. No caller can go around it.

**Steps**
1. Export `type AuditTarget = { name: string; role: ContainerRole }` and `type Audit = (targets: AuditTarget[]) => Promise<Outcome<true, "audit_failed">>`.
2. Export `type StartupStages = { create(): Promise<Outcome<AuditTarget[]>>; audit: Audit; checkout(): Promise<Outcome<true>>; startNestedEngine?: () => Promise<Outcome<AuditTarget[]>>; startAgent(): Promise<Outcome<true>> }`.
3. Export `runStartup(stages: StartupStages): Promise<Outcome<true, StartupReason>>`. It runs `create`, `audit` of the targets, `checkout`, then with a nested engine `startNestedEngine` and `audit` of all targets together, then `startAgent`. Each result other than `success` ends the function with that result.
4. Export `basicAudit(engine: HostEngine): Audit`, the stand-in for the audit of M2-S2. For each target, it calls `engine.inspect("container", name)`. Absent gives `failure("audit_failed", ...)`. Unknown stays `unknown`. Then it calls `checkProfileIdentity` of `src/controller/containers/profile-identity.ts`; each result other than `success` ends the audit.
5. An empty list of targets, or a list without the role `workspace`, gives `failure("audit_failed", ...)`: an audit of nothing must not pass.
6. Show the failure first: call `checkout` before `audit` at first. The sequence test must fail. Then correct the sequence.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-21 ISO-22: the audits are at their places` | `src/controller/containers/startup-sequence.test.ts` | Recorded calls with a nested engine: create, audit of main container and gate, checkout, nested engine, audit of three containers, agent. Without a nested engine there is one audit. |
| `ISO-23: a failed or unknown audit starts no agent` | same | For each audit in turn, `failure` and `unknown`: `startAgent` was not called. For the first audit, `checkout` was also not called. |
| `ISO-24: an absent container fails the audit` | same | For each target in turn, `inspect` gives absent: `audit_failed`. An empty list of targets also gives `audit_failed`. |
| `ISO-24: a container that a person removed stops the start` | `tests/e2e/startup-sequence.test.ts` | The stage `create` makes a real workspace and then removes the main container with the engine. `runStartup` gives `audit_failed` and the agent stage did not run. With the container in place, it runs. |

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

- Size: small
- Depends on: M2-S1-T11, M2-S1-T14
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s1.ts`

**Goal.** One script shows a workspace container and its limits on the real engine.

**Steps**
1. Create the script with a temporary `MINDHEAD_HOME`, the local host and the images of M1-S3. Remove all objects at the end, also after a failure.
2. Step 1: call `createWorkspaceObjects` and print the names of the objects with their labels.
3. Step 2: print the output of `id`, of `touch /usr/x` and of `unshare -U true` in the main container.
4. Step 3: print the mounts and the limits from the engine report.
5. Step 4: call `checkProfileIdentity` and print its result. Create a container with a profile that also permits `unshare`, and print that the check refuses it.
6. Step 5: change a label of a volume by a new volume with the same name, request its removal, and print the refusal.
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

Expected: five lines `STEP <n> OK` and the last line `M2-S1 DEMO PASSED`; `0`; exit code 0.

**Done when**
- [ ] The script checks each result itself and does not only print it.
- [ ] `podman ps -a --filter label=mindhead.managed=1` is empty after the script, also after a failed step.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| DAT-20 | The labels of a room and of an assessment container. The network label is in M2-S3-T01. | M5-S9 |
| DAT-22 | The procedure with a login and a secret of a project. | M3-S8 |
| DAT-23 | The message of a removal that a person requested, one time, with the cause and the next step. | M3-S12 |
| DAT-24 | The refusal of a stop and a removal without an ownership record. The record does not exist before M2-S9. | M2-S9 |
| DAT-26 | The commits of the origin in the repository volume. | M2-S7 |
| DAT-27 | The files of table 14 that later sprints write: checkpoint, test run and message. | M4-S8 |
| DAT-28 | The refresh after a new commit in the origin writes through the helper container. | M2-S7 |
| DAT-29 | The record of the delivered skills with their content revision. No file is delivered before that sprint. | M5-S8 |
| ISO-22 | The second audit with a real engine container. | M2-S10 |
| ISO-44 | The command line shows which of the two causes applies. | M3-S2 |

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
