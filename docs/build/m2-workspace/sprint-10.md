# M2-S10 Nested engine

Milestone: M2 workspace
Sprint: M2-S10
Depends on: M2-S9
Requirements: HST 23-26; NST 1-32; TST 13
Specifications: docs/specs/hosts/hosts.md, docs/specs/isolation/nested-engine.md, docs/specs/quality/testing.md
Tasks: 16
New dependencies: none

## Goal

A workspace whose setting is on has its own rootless engine, and its agent builds and runs containers with it.
Each limit of the engine container has a check, and a host that cannot run a nested engine tells why.
This sprint ends the milestone: the exit demonstration shows a workspace from its start to its end.

## Prerequisites

The earlier sprints of the milestone are complete, and the kernel permits a nested engine.

```sh
bun run check
bun run trace M2-S9
sysctl -n user.max_user_namespaces
test -w /dev/fuse && test -w /dev/net/tun && echo devices
```

Expected: exit code 0; `0 requirements without a test`; a number above 0; `devices`.

## Deliveries

- D1: The nested engine service runs in the workspace and the agent can run a nested container (NST-1 to NST-12) (M2-S10-T01, M2-S10-T04, M2-S10-T06b, M2-S10-T08, M2-S10-T08b, M2-S10-T09, M2-S10-T09b, M2-S10-T11)
- D2: The user, group, device, path and system call limits of NST-13 to NST-32 hold (M2-S10-T02, M2-S10-T03, M2-S10-T05, M2-S10-T06, M2-S10-T06b, M2-S10-T07, M2-S10-T11)
- D3: The host examination reports if a host can run the nested engine (HST-23 to HST-26) (M2-S10-T10, M2-S10-T12b)
- D4: An end-to-end test shows that root in a nested container is an unprivileged user on the host (TST-13) (M2-S10-T11)
- D5: `bun scripts/demo/m2.ts` passes (M2-S10-T12)

## Tasks

### M2-S10-T01 Run the nested engine service from its image

- Size: medium
- Depends on: none
- Implements: NST-3, NST-4, NST-11
- Secondary: IMG-17, TST-51
- Read: docs/specs/isolation/nested-engine.md section 4 "Service boundary"; docs/specs/hosts/images.md table 1 row "Engine image"
- Files: create `images/engine/Containerfile`; create `images/engine/start.sh`; create `src/controller/images/engine-image.ts`; change `src/controller/images/image-files.ts`; change `src/controller/images/definitions.test.ts`; create `tests/e2e/nested-engine-image.test.ts`
- Gives:
  - `engineImageDefinition` in `src/controller/images/engine-image.ts`: `engineImageDefinition(settings: BuildSettings): ImageDefinition`
- Uses:
  - `ImageDefinition` in `src/controller/images/build.ts`: `type ImageDefinition = { type: ImageType; files: readonly { path: string; mode: number; contents: Uint8Array }[]; args: Readonly<Record<string, string>>; labels: Readonly<Record<string, string>>; network?: string }` (M1-S3-T01)
  - `BuildSettings` in `src/controller/images/base-image.ts`: `type BuildSettings = { osImage: string; network?: string; registry: string; certificates: readonly string[]; processor: "x86_64" | "arm64" }` (M1-S3-T08)
  - `createImageBuilder` in `src/controller/images/image-builder.ts`: `createImageBuilder(): ImageBuilder` (M1-S3-T04)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `targetBuildSettings` in `src/testing/target-images.ts`: `targetBuildSettings(target: E2eTarget): BuildSettings` (M1-S3-T11)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `baseImageDefinition` in `src/controller/images/base-image.ts`: `baseImageDefinition(settings: BuildSettings, pins: Pins): ImageDefinition` (M1-S3-T08)

**Goal.** The engine image starts a rootless Podman service that answers on the loopback address only.

**Steps**
1. In `images/engine/Containerfile`, start with `ARG OS_IMAGE` and `FROM ${OS_IMAGE}`. Copy `certificates/` and run `update-ca-certificates` as the `Containerfile` in `images/base/` does (IMG-17). Install `podman fuse-overlayfs uidmap netavark aardvark-dns passt crun tini libcap2-bin ca-certificates` with one call of `install-packages.sh`, in the form of the base image.
2. Make the user and the group `engine` with the number 59000 and the home directory `/storage/home`. Make `/storage` and `/workspace` with the owner `59000:59000`.
3. Write `/etc/containers/storage.conf` with the driver `overlay`, the mount program `/usr/bin/fuse-overlayfs`, `graphroot = "/storage/containers"` and `runroot = "/run/engine/containers"`. Write `/etc/containers/containers.conf` with `cgroups = "disabled"` and `events_logger = "file"`.
4. `start.sh` makes `/storage/home`, `/storage/tmp` and `/run/engine`, and sets `HOME=/storage/home`, `TMPDIR=/storage/tmp` and `XDG_RUNTIME_DIR=/run/engine`. Then it runs `exec podman system service --time=0 tcp://127.0.0.1:2375`.
5. Copy it to `/opt/mindhead/engine/start.sh`. Set the entry point `["/usr/bin/tini", "--", "/opt/mindhead/engine/start.sh"]` and the user `59000:59000`.
6. In `engine-image.ts`, export `engineImageDefinition` with the type `engine` and the argument `OS_IMAGE`. It adds the certificates in the same way as `baseImageDefinition`. Add the two files to `image-files.ts`.
7. In the end-to-end test, start the image with the constant `TRIAL_OPTIONS` of the test file: user 59000, `--cap-drop=ALL`, `--cap-add=SETUID,SETGID`, the devices `/dev/fuse` and `/dev/net/tun`, `--security-opt` with `seccomp=unconfined`, `label=disable` and `unmask=ALL`, `--read-only`, a volume at `/storage`, and `tmpfs` at `/run` and `/tmp`. M2-S10-T06 replaces `seccomp=unconfined`.
8. Build it with `ensure({ hostId: target.name, engine: target.engine, definition })`, where the definition is `engineImageDefinition(targetBuildSettings(target))`. Start and read the container with `changeEngine`. Each of the two has the name `engine-<runId>`. Ask `/_ping` each 500 ms until it gives `OK`, at most 30000 ms. The service is the process whose `cmdline` contains `system` and `service`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-3: the service listens only on the loopback address` | `tests/e2e/nested-engine-image.test.ts` | `/proc/net/tcp` and `/proc/net/tcp6` of the container have one listener: `0100007F:0947`. `GET /_ping HTTP/1.0`, sent in the container with `bash` through `/dev/tcp/127.0.0.1/2375`, gives `OK`. |
| `NST-4: the service has no idle timeout` | same | `/proc/<pid>/cmdline` of the service has the word `--time=0`. |
| `NST-11: the home directory of the service is in the storage volume` | same | `/proc/<pid>/environ` of the service has `HOME=/storage/home`. |
| `IMG-17: the engine image trusts the certificates` | same | With a certificate in `settings.certificates`, `/etc/ssl/certs/ca-certificates.crt` in the image contains its text. |
| `TST-51: the engine image downloads only through the checked scripts` | `src/controller/images/definitions.test.ts` | `images/engine/Containerfile` has one line with `install-packages.sh`, and no line with `curl`, `wget`, `npm` or `ADD http`. |

**Acceptance**

```sh
bun test src/controller/images/definitions.test.ts
bun test tests/e2e/nested-engine-image.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The image has no program of the main container and no socket of the host.
- [ ] The word `unconfined` for seccomp is only in the test file.

**Out of scope.** The options that the controller uses (M2-S10-T04 to M2-S10-T07).

**Common mistakes.** Do not start the service with a Unix socket in addition. Do not listen on `0.0.0.0` to make a test reach it: use an engine `exec`.

### M2-S10-T02 Remove privilege bits from the engine image

- Size: small
- Depends on: M2-S10-T01
- Implements: NST-17, NST-18, NST-19
- Read: docs/specs/isolation/nested-engine.md section 4 "User namespaces and file capabilities"
- Files: change `images/engine/Containerfile`; change `tests/e2e/nested-engine-image.test.ts`
- Gives: none
- Uses:
  - `engineImageDefinition` in `src/controller/images/engine-image.ts`: `engineImageDefinition(settings: BuildSettings): ImageDefinition` (M2-S10-T01)

**Goal.** No file of the engine image gives more privileges than the two map programs need.

**Steps**
1. At the end of the `RUN` step that installs packages, run `find / -xdev -type f -perm /6000 -exec chmod ug-s {} +`.
2. After that, remove the file capabilities of each other file: list them with `getcap -r /` and call `setcap -r` for each file other than `newuidmap` and `newgidmap`.
3. Then run `setcap cap_setuid+ep /usr/bin/newuidmap` and `setcap cap_setgid+ep /usr/bin/newgidmap`. The sequence is important: `chmod` can remove file capabilities.
4. Let the build stop if `getcap -r /` then prints other than two lines, if one of them is not for these two programs, or if `find` still finds a file with one of the two bits. No later step of the `Containerfile` installs a package.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-17: no regular file has a setuid or setgid bit` | `tests/e2e/nested-engine-image.test.ts` | `find / -xdev -type f -perm /6000` in the container prints nothing. |
| `NST-18: newuidmap has only cap_setuid` | same | `getcap /usr/bin/newuidmap` prints `cap_setuid=ep` after the path. |
| `NST-19: newgidmap has only cap_setgid` | same | `getcap /usr/bin/newgidmap` prints `cap_setgid=ep` after the path, and `getcap -r /` prints 2 lines. |

**Acceptance**

```sh
bun test tests/e2e/nested-engine-image.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The checks of the last step are in the image build and not only in the test.

**Common mistakes.** `getcap` prints `=ep` in newer versions and `+ep` in older ones. Accept the two forms.

### M2-S10-T03 Select the subordinate identifiers

- Size: medium
- Depends on: M2-S10-T01
- Implements: NST-14, NST-15, NST-16
- Read: docs/specs/isolation/nested-engine.md section 4 "User namespaces and file capabilities"
- Files: create `src/controller/nested-engine/subordinate-ids.ts`; create `src/controller/nested-engine/subordinate-ids.test.ts`; change `src/controller/images/engine-image.ts`; change `images/engine/Containerfile`; change `tests/e2e/nested-engine-image.test.ts`
- Gives:
  - `SubordinateRange` in `src/controller/nested-engine/subordinate-ids.ts`: `type SubordinateRange = { first: number; count: number }`
  - `subordinateRanges` in `src/controller/nested-engine/subordinate-ids.ts`: `subordinateRanges(facts: HostFacts): Outcome<SubordinateRange[], "not_known">`
  - `engineImageDefinition` in `src/controller/images/engine-image.ts`: `engineImageDefinition(settings: BuildSettings, ranges: readonly SubordinateRange[]): ImageDefinition`
- Uses:
  - `engineImageDefinition` in `src/controller/images/engine-image.ts`: `engineImageDefinition(settings: BuildSettings): ImageDefinition` (M2-S10-T01)
  - `HostFacts` in `src/controller/hosts/examination.ts`: `type HostFacts = { engine: EngineFacts; system: SystemFacts; mark: Known<string>; at: number }` (M1-S2-T06)
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)

**Goal.** The engine image has the number ranges that agree with the user namespace of the host engine.

**Steps**
1. In `subordinate-ids.ts`, export `SubordinateRange` and `subordinateRanges`. The host engine has a user namespace if `facts.engine.rootless` or `facts.engine.userNamespace` is known and `true`. It has none only if the two are known and `false`.
2. With a user namespace, the ranges are `{ first: 1, count: 58999 }` and `{ first: 59001, count: 6535 }`. Without one, the range is `{ first: 2000000000, count: 65536 }`. Each other case gives `failure("not_known", "The user namespace of the engine is not known.")`, and no image is built.
3. In `engine-image.ts`, add the parameter `ranges`. It gives the argument `SUBORDINATE_IDS` with one text `engine:<first>:<count>` for each range, joined by a space. An empty list throws a `Bug`. The argument is a build input, thus `imageName` differs for the two cases.
4. In the `Containerfile`, write each word of `SUBORDINATE_IDS` as one line to `/etc/subuid` and to `/etc/subgid`. Stop the build if the argument is empty.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-15: a host with a user namespace gets two ranges` | `src/controller/nested-engine/subordinate-ids.test.ts` | The last numbers are 58999 and 65535. The numbers 0 and 59000 are in no range. |
| `NST-16: a host without a user namespace gets the high range` | same | The range is 2000000000 to 2000065535. |
| `NST-16: a fact that is not known gives no range` | same | `rootless` `false` and `userNamespace` not known gives `failure` with `not_known`. |
| `NST-14: users and groups have the same ranges` | `tests/e2e/nested-engine-image.test.ts` | `/etc/subuid` and `/etc/subgid` in the image have the same bytes, `engine:1:58999\nengine:59001:6535\n`. `imageName` of a definition with the high range is different. |

**Acceptance**

```sh
bun test src/controller/nested-engine/subordinate-ids.test.ts
bun test tests/e2e/nested-engine-image.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two files come from one argument.

### M2-S10-T04 Create the engine container of a workspace

- Size: medium
- Depends on: M2-S10-T01
- Implements: NST-1, NST-2, NST-7, NST-8, NST-9, NST-10, NST-12
- Secondary: EGR-9, EGR-10
- Read: docs/specs/isolation/nested-engine.md section 4 "Service boundary"; docs/specs/interfaces/data-model.md tables 11 to 13
- Files: create `src/controller/nested-engine/engine-container.ts`; create `src/controller/nested-engine/engine-container.test.ts`; change `src/controller/containers/container-spec.ts`; change `src/controller/containers/container-spec.test.ts`
- Gives:
  - `engineContainerSpec` in `src/controller/nested-engine/engine-container.ts`: `engineContainerSpec(input: { workspaceId: string; projectId: string; image: string; processLimit: number; gateAddress: string | undefined }): ContainerSpec`
  - `MINIMUM_ENGINE_PROCESSES` in `src/controller/nested-engine/engine-container.ts`: `const MINIMUM_ENGINE_PROCESSES = 2048`
- Uses:
  - `ContainerSpec` in `src/controller/containers/container-spec.ts`: `type ContainerSpec = { name: string; role: ContainerRole; image: string; command: string[]; network: ContainerNetwork; volumes: VolumeMount[]; tmpfs: TmpfsMount[]; limits: ResourceLimits; labels: Record<string, string>; env: Record<string, string>; interactive?: true }` (M2-S3-T03)
  - `ContainerRole` in `src/controller/containers/container-spec.ts`: `type ContainerRole = "workspace" | "egress" | "engine" | "helper" | "room"` (M2-S1-T02)
  - `renderCreateArgs` in `src/controller/containers/container-spec.ts`: `renderCreateArgs(spec: ContainerSpec): Outcome<string[], SpecReason>` (M2-S1-T02)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `workspaceLabels` in `src/controller/data-model/object-labels.ts`: `workspaceLabels(input: { workspaceId: string; projectId: string; role?: "workspace" | "engine" | "egress" | "helper" }): Record<string, string>` (M2-S1-T08)
  - `proxyVariables` in `src/controller/network-access/workspace-access.ts`: `proxyVariables(gateAddress: string | undefined): Record<string, string>` (M2-S3-T10)

**Goal.** The description of the engine container shares the network and the code of the main container, and nothing else of it.

**Steps**
1. In `container-spec.ts`, add the network `{ kind: "container"; name: string }`. It renders `--network container:<name>`, only for the role `engine`: for each other role, `renderCreateArgs` gives `failure("bad_name", ...)`. The role `engine` still gives `role_not_ready` until M2-S10-T05.
2. In `engine-container.ts`, export the pure function `engineContainerSpec`. The role is `engine`, the name `workspaceNames(id).engine`, the labels those of `workspaceLabels` with the role `engine`, and the network that of the main container. The command is empty: the image has its entry point.
3. The volumes are `codeVolume` at `/workspace` and `engineVolume` at `/storage`, the two with write access. `tmpfs` has `/run` and `/tmp` without a size. There is no other mount.
4. The process limit is the larger of `MINIMUM_ENGINE_PROCESSES` (with the comment `// NST-12`) and `processLimit`. It has no memory limit and no processor limit of its own (addition to the specification).
5. `env` is `proxyVariables(gateAddress)`. Without a gate it is empty.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-7 NST-8 NST-9 NST-10: the engine container has only its mounts` | `src/controller/nested-engine/engine-container.test.ts` | `volumes` is equal to the code volume at `/workspace` and the engine volume at `/storage`. The text of the whole specification contains neither `homeVolume`, `ownerVolume` of `workspaceNames(id)`, nor `.sock`. Two workspaces have different engine volumes. |
| `NST-12: the process limit is at least 2048` | same | The workspace limits 512 and 4096 give 2048 and 4096. |
| `NST-1 NST-2: the engine container shares only the network` | same | `network` is `{ kind: "container", name: workspaceNames(id).main }`, and `name` is different from `workspaceNames(id).main`. |
| `EGR-9 EGR-10: the engine container has the proxy variables` | same | With the address `10.213.0.2`, `env.HTTPS_PROXY` is `http://10.213.0.2:3128` and `env.NO_PROXY` is `localhost,127.0.0.1,::1`. Without an address, `env` is `{}`. |
| `NST-2: only the engine container can join a container` | `src/controller/containers/container-spec.test.ts` | The network `container` with the role `workspace` gives `failure` with `bad_name`. |

**Acceptance**

```sh
bun test src/controller/nested-engine/engine-container.test.ts src/controller/containers/container-spec.test.ts
bun run check
```

Expected: `13 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `engineContainerSpec` is the one place that describes this container, also for the deep examination later.

**Out of scope.** The security options (M2-S10-T05), the filter (M2-S10-T06) and the creation on an engine (M2-S10-T06b).

### M2-S10-T05 Limit the privileges of the engine container

- Size: medium
- Depends on: M2-S10-T04
- Implements: NST-20, NST-21, NST-23, NST-25, NST-26, NST-27, NST-28
- Read: docs/specs/isolation/nested-engine.md section 4 "Devices and access controls"
- Files: change `src/controller/containers/container-spec.ts`; change `src/controller/containers/container-spec.test.ts`
- Gives:
  - `ENGINE_CAPABILITIES` in `src/controller/containers/container-spec.ts`: `const ENGINE_CAPABILITIES: readonly ["SETUID", "SETGID"]`
  - `ENGINE_DEVICES` in `src/controller/containers/container-spec.ts`: `const ENGINE_DEVICES: readonly ["/dev/net/tun", "/dev/fuse"]`
  - `renderCreateArgs` in `src/controller/containers/container-spec.ts`: `renderCreateArgs(spec: ContainerSpec, facts: HostEngineFacts): Outcome<string[], SpecReason | "fact_not_known">`
- Uses:
  - `renderCreateArgs` in `src/controller/containers/container-spec.ts`: `renderCreateArgs(spec: ContainerSpec): Outcome<string[], SpecReason>` (M2-S1-T02)
  - `engineContainerSpec` in `src/controller/nested-engine/engine-container.ts`: `engineContainerSpec(input: { workspaceId: string; projectId: string; image: string; processLimit: number; gateAddress: string | undefined }): ContainerSpec` (M2-S10-T04)
  - `ContainerSpec` in `src/controller/containers/container-spec.ts`: `type ContainerSpec = { name: string; role: ContainerRole; image: string; command: string[]; network: ContainerNetwork; volumes: VolumeMount[]; tmpfs: TmpfsMount[]; limits: ResourceLimits; labels: Record<string, string>; env: Record<string, string>; interactive?: true }` (M2-S3-T03)
  - `HostEngineFacts` in `src/controller/containers/host-engine.ts`: `type HostEngineFacts = { engine: "podman" | "docker"; version: string; architecture: "x86_64" | "arm64"; seccomp: "yes" | "no" | "not_known"; appArmor: "yes" | "no" | "not_known" }` (M2-S1-T01)
  - `SpecReason` in `src/controller/containers/container-spec.ts`: `type SpecReason = "bad_name" | "role_not_ready" | "bad_volume" | "bad_path" | "bad_limit" | "bad_label" | "bad_network"` (M2-S1-T02)

**Goal.** The engine container has exactly the two capabilities, the two devices and the path options that a rootless engine needs.

**Steps**
1. In `renderCreateArgs`, accept the role `engine`. It has `--cap-drop ALL`, and `--cap-add` for each name of `ENGINE_CAPABILITIES`. It has no `no-new-privileges`; a comment names NST-21 and the reason: the two map programs need their file capabilities.
2. Add `--device` for each path of `ENGINE_DEVICES`, only for this role.
3. For `facts.engine` `podman`, add `--security-opt unmask=ALL`. For `docker`, add `--security-opt systempaths=unconfined`. A `switch` selects one of the two.
4. Add `--security-opt label=disable` for each host. Add `--security-opt apparmor=unconfined` if `facts.appArmor` is `yes`. If it is `not_known`, give `failure("fact_not_known", "It is not known if the host uses AppArmor.")`.
5. All these options depend only on the role. `ContainerSpec` gets no field for a capability, a device or a security option.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-20 NST-21: the two capabilities and no other` | `src/controller/containers/container-spec.test.ts` | The arguments for `engineContainerSpec(...)` have `--cap-drop ALL`, the two values `SETUID` and `SETGID` of `--cap-add`, and no word with `no-new-privileges`. |
| `NST-23: the two devices and no other` | same | The values of `--device` are `/dev/net/tun` and `/dev/fuse`. |
| `NST-25 NST-26: each engine gets its path option` | same | `podman` has `unmask=ALL` and no `systempaths`. `docker` has `systempaths=unconfined` and no `unmask`. |
| `NST-27 NST-28: the access control options` | same | `yes` gives `apparmor=unconfined`, `no` does not, and `not_known` gives `failure` with `fact_not_known`. `label=disable` is there for `yes` and `no`. |
| `NST-20: the other roles did not change` | same | The arguments of the roles `workspace`, `egress` and `helper` have no `--cap-add`, no `--device` and no `unconfined`. |

**Acceptance**

```sh
bun test src/controller/containers/container-spec.test.ts
bun run check
```

Expected: `14 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ContainerSpec` has no new field.

**Out of scope.** The proof on a real engine (M2-S10-T06b).

### M2-S10-T06 Apply the engine profile

- Size: medium
- Depends on: M2-S10-T02, M2-S10-T03, M2-S10-T05
- Implements: NST-29, NST-30, NST-31, NST-32
- Read: docs/specs/isolation/nested-engine.md section 4 "System calls" and the table below NST-32
- Files: change `src/controller/containers/seccomp-profile.ts`; change `src/controller/containers/seccomp-profile.test.ts`; change `tests/e2e/nested-engine-image.test.ts`
- Gives:
  - `ENGINE_CALLS` in `src/controller/containers/seccomp-profile.ts`: `const ENGINE_CALLS: readonly string[]`
- Uses:
  - `profileFor` in `src/controller/containers/seccomp-profile.ts`: `profileFor(role: ContainerRole, architecture: "x86_64" | "arm64"): Outcome<FlatProfile, "role_not_ready">` (M2-S1-T04)
  - `FlatProfile` in `src/controller/containers/seccomp-profile.ts`: `type FlatProfile = { defaultAction: string; defaultErrnoRet: number; architectures: string[]; syscalls: { names: string[]; action: string; errnoRet?: number; args?: { index: number; value: number; valueTwo?: number; op: string }[] }[] }` (M2-S1-T04)
  - `engineImageDefinition` in `src/controller/images/engine-image.ts`: `engineImageDefinition(settings: BuildSettings, ranges: readonly SubordinateRange[]): ImageDefinition` (M2-S10-T03)
  - `decideCall` in `src/controller/containers/seccomp-profile.ts`: `decideCall(profile: FlatProfile, name: string, args: number[]): { action: string; errnoRet: number }` (M2-S1-T04)
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>` (M2-S1-T05)

**Goal.** The system call filter of the engine container is the workspace profile with 14 more calls, and nothing else.

**Steps**
1. In `seccomp-profile.ts`, export `ENGINE_CALLS` with the 14 names of the table of NST-31, in its sequence.
2. For the role `engine`, `profileFor` takes a copy of the workspace profile. It removes each name of `ENGINE_CALLS` from each rule, also the rule for `clone` with a mask and the rule for `clone3` with the error 38. A rule without a name goes away; a rule with other names keeps them.
3. Then it adds one rule with the 14 names, the action `SCMP_ACT_ALLOW` and no `args`. The default action stays `SCMP_ACT_ERRNO`. Remove the failure `role_not_ready` of this role. The type of the result stays, thus no caller changes.
4. `createContainer` already gives `profileFor(spec.role, ...)` to the engine through the standard input. Change nothing there.
5. In `tests/e2e/nested-engine-image.test.ts`, replace `seccomp=unconfined` of `TRIAL_OPTIONS` by `seccomp=/dev/stdin` with this profile on the standard input.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-30: the default action is an error` | `src/controller/containers/seccomp-profile.test.ts` | `defaultAction` of the engine profile is `SCMP_ACT_ERRNO` for `x86_64` and `arm64`. |
| `NST-31: the profile adds exactly 14 calls` | same | The names that `decideCall` permits with the arguments 0 and with `0x7e020000` in the engine profile, minus those of the workspace profile, are equal to `ENGINE_CALLS` as a set. No name of the workspace profile is absent. |
| `NST-32: bpf and keyctl are refused` | same | `decideCall` gives `SCMP_ACT_ERRNO` for `bpf`, `keyctl`, `fsopen`, `init_module` and `perf_event_open`. |
| `NST-29: the service starts with the engine profile` | `tests/e2e/nested-engine-image.test.ts` | `Seccomp` in `/proc/1/status` of the container is `2`, and `/_ping` gives `OK`. |

**Acceptance**

```sh
bun test src/controller/containers/seccomp-profile.test.ts
bun test tests/e2e/nested-engine-image.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The repository has no second profile file: the engine profile comes from the workspace profile.
- [ ] `grep -rn 'seccomp=unconfined' src tests images` prints nothing.

### M2-S10-T06b Make the engine container on a real engine

- Size: medium
- Depends on: M2-S10-T06
- Implements: none
- Secondary: NST-1, NST-2, NST-9, NST-20, NST-21, NST-23, NST-29
- Read: docs/specs/isolation/nested-engine.md requirements NST-1 to NST-12
- Files: change `src/controller/nested-engine/engine-container.ts`; create `src/controller/images/engine-image-set.ts`; create `tests/e2e/nested-engine.test.ts`
- Gives:
  - `createEngineContainer` in `src/controller/nested-engine/engine-container.ts`: `createEngineContainer(engine: HostEngine, input: Parameters<typeof engineContainerSpec>[0]): Promise<Outcome<AuditTarget, string>>`
  - `ensureEngineImage` in `src/controller/images/engine-image-set.ts`: `ensureEngineImage(builder: ImageBuilder, request: { hostId: string; engine: EngineAccess; settings: BuildSettings; facts: HostFacts; signal?: AbortSignal }): Promise<Outcome<string, BuildRefusal | "not_known">>`
- Uses:
  - `engineContainerSpec` in `src/controller/nested-engine/engine-container.ts`: `engineContainerSpec(input: { workspaceId: string; projectId: string; image: string; processLimit: number; gateAddress: string | undefined }): ContainerSpec` (M2-S10-T04)
  - `engineImageDefinition` in `src/controller/images/engine-image.ts`: `engineImageDefinition(settings: BuildSettings, ranges: readonly SubordinateRange[]): ImageDefinition` (M2-S10-T03)
  - `subordinateRanges` in `src/controller/nested-engine/subordinate-ids.ts`: `subordinateRanges(facts: HostFacts): Outcome<SubordinateRange[], "not_known">` (M2-S10-T03)
  - `ensureVolume` in `src/controller/containers/volumes.ts`: `ensureVolume(engine: HostEngine, name: string, labels: Record<string, string>): Promise<Outcome<true, VolumeReason>>` (M2-S1-T06)
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>` (M2-S1-T05)
  - `startContainer` in `src/controller/containers/create-container.ts`: `startContainer(engine: HostEngine, name: string): Promise<Outcome<true, HostEngineRefusal>>` (M2-S1-T05)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `workspaceLabels` in `src/controller/data-model/object-labels.ts`: `workspaceLabels(input: { workspaceId: string; projectId: string; role?: "workspace" | "engine" | "egress" | "helper" }): Record<string, string>` (M2-S1-T08)
  - `makeLinkedWorkspace` in `src/testing/linked-workspace.ts`: `makeLinkedWorkspace(target: E2eTarget): Promise<LinkedWorkspace>` (M2-S6-T02)
  - `LinkedWorkspace` in `src/testing/linked-workspace.ts`: `type LinkedWorkspace = { workspaceId: string; main: string; engine: HostEngine; link: WorkspaceLink; exec(argv: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }>; cleanup(): Promise<void> }` (M2-S6-T02)
  - `ImageBuilder` in `src/controller/images/image-builder.ts`: `type ImageBuilder = { ensure(request: ImageRequest): Promise<ImageResult<BuiltImage>> }` (M1-S3-T14)

**Goal.** A workspace on a real engine has a second container with the limits of the nested engine.

**Steps**
1. In `engine-image-set.ts`, export `ensureEngineImage`. It gets the ranges from `subordinateRanges(facts)`, makes the definition, and gives the image name of `builder.ensure`. A `failure` of the ranges ends it without a build.
2. In `engine-container.ts`, export `createEngineContainer`. It calls `ensureVolume` for `engineVolume`, removes an old engine container of this workspace with `rm --force`, and calls `createContainer` and `startContainer`. Each result other than `success` ends it. The result is `{ name, role: "engine" }`.
3. An absent old container is no failure. The volume always stays. After an `unknown` answer to `create`, `createContainer` reads the container (ENG-19): send no second `create` here.
4. In the end-to-end test, make a `makeLinkedWorkspace` and then its engine container. Remove the container and its volume in `cleanup`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-1 NST-2: the two containers share only the network` | `tests/e2e/nested-engine.test.ts` | `readlink /proc/self/ns/net` is equal in the two containers. `readlink` of `/proc/self/ns/pid` and `/proc/self/ns/mnt` is different. |
| `NST-9: a file of the workspace is in the engine container` | same | The main container writes `abc` to `/workspace/a`. `cat /workspace/a` in the engine container prints `abc`. |
| `NST-20 NST-21: the kernel shows the two capabilities` | same | In `/proc/1/status` of the engine container, `CapBnd` is `00000000000000c0` and `NoNewPrivs` is `0`. |
| `NST-23: the engine report has the two devices` | same | The set of `PathOnHost` in `HostConfig.Devices` is `/dev/net/tun` and `/dev/fuse`. |
| `NST-29: the engine container has the filter` | same | `Seccomp` in `/proc/1/status` is `2`. `unshare -U true` exits with 0 in the engine container and with another code in the main container. |

**Acceptance**

```sh
bun test tests/e2e/nested-engine.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No option of the main container or the gate changed.

**Common mistakes.** SETGID is bit 6 and SETUID is bit 7, thus the mask is `0xc0`.

### M2-S10-T07 Audit the engine container

- Size: small
- Depends on: M2-S10-T06b
- Implements: NST-22, NST-24
- Read: docs/specs/isolation/nested-engine.md requirements NST-20 to NST-24
- Files: change `src/controller/containers/audit-report.ts`; change `src/controller/containers/audit-report.test.ts`; change `src/controller/containers/audit.ts`; change `src/testing/engine-reports.ts`; change `tests/e2e/nested-engine.test.ts`
- Gives:
  - `auditReport` in `src/controller/containers/audit-report.ts`: `auditReport(role: ContainerRole, report: EngineReport, mainContainer?: { id: string; name: string }): AuditCheck[]`
- Uses:
  - `auditReport` in `src/controller/containers/audit-report.ts`: `auditReport(role: ContainerRole, report: EngineReport): AuditCheck[]` (M2-S2-T01)
  - `goodReport` in `src/testing/engine-reports.ts`: `goodReport(role: ContainerRole, engine: "podman" | "docker"): Record<string, unknown>` (M2-S2-T01)
  - `ENGINE_CAPABILITIES` in `src/controller/containers/container-spec.ts`: `const ENGINE_CAPABILITIES: readonly ["SETUID", "SETGID"]` (M2-S10-T05)
  - `ENGINE_DEVICES` in `src/controller/containers/container-spec.ts`: `const ENGINE_DEVICES: readonly ["/dev/net/tun", "/dev/fuse"]` (M2-S10-T05)
  - `createAudit` in `src/controller/containers/audit.ts`: `createAudit(deps: AuditDeps): Audit` (M2-S2-T07)
  - `createEngineContainer` in `src/controller/nested-engine/engine-container.ts`: `createEngineContainer(engine: HostEngine, input: Parameters<typeof engineContainerSpec>[0]): Promise<Outcome<AuditTarget, string>>` (M2-S10-T06b)
  - `checkProfileIdentity` in `src/controller/containers/profile-identity.ts`: `checkProfileIdentity(engine: HostEngine, role: ContainerRole, report: unknown): Promise<Outcome<true, "no_evidence" | "different_profile">>` (M2-S1-T12)

**Goal.** The audit accepts the engine container with its exceptions and refuses each other one.

**Steps**
1. `audit-report.ts` already has the exceptions of the role `engine` for the capabilities, the devices and `no-new-privileges` (M2-S2). Replace its own lists by `ENGINE_CAPABILITIES` and `ENGINE_DEVICES`. Join the exceptions into one table by role, `ROLE_LIMITS`.
2. Add the check `engine-network` for this role: `HostConfig.NetworkMode` must be `container:` and then the identifier or the name of `mainContainer`. An absent `mainContainer` or field gives the state `not_known`. The check `namespace-network` stays for each role.
3. In `audit.ts`, `createAudit` gives `mainContainer` from the engine report of the target with the role `workspace` in the same audit: its `Id` and its name.
4. `goodReport("engine", ...)` gives the report of a real engine container of M2-S10-T06b, with only the fields that a check reads.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-22: an added capability is refused` | `src/controller/containers/audit-report.test.ts` | `goodReport("engine", "podman")` has only checks with the state `ok`. With `SYS_ADMIN` in `CapAdd`, and then in `BoundingCaps`, the check `capabilities` has the state `fail`, and `found` contains `SYS_ADMIN`. |
| `NST-24: a third device is refused` | same | With `/dev/kvm` in `Devices`, the check `devices` has the state `fail`, and `found` contains `/dev/kvm`. |
| `NST-22: the main container still permits no capability` | same | `SETUID` in `CapAdd` of `goodReport("workspace", "podman")` gives the state `fail` for `capabilities`. |
| `NST-24: the network of a different container is refused` | same | `NetworkMode` `container:mindhead-other1` gives the state `fail` for `engine-network`. |
| `NST-22 NST-24: a real engine container passes the audit` | `tests/e2e/nested-engine.test.ts` | The audit of the main container and the engine container gives `success`, and the check `seccomp-profile` of the two has the state `ok`. |

**Acceptance**

```sh
bun test src/controller/containers/audit-report.test.ts
bun test tests/e2e/nested-engine.test.ts
bun run check
```

Expected: `14 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No check is switched off for a role by an `if` in its code: the table decides.

### M2-S10-T08 Let the supervisor confirm the nested engine

- Size: medium
- Depends on: none
- Implements: NST-6
- Secondary: LNK-14
- Read: docs/specs/isolation/nested-engine.md section 4 "Service boundary"; docs/specs/interfaces/link-messages.md row `engine.wait` and requirement LNK-14
- Files: create `src/shared/nested-engine.ts`; change `src/shared/link/catalog.ts`; create `src/supervisor/engine-wait.ts`; create `src/supervisor/engine-wait.test.ts`; change `src/supervisor/supervisor.ts`
- Gives:
  - `NESTED_ENGINE_ADDRESS` in `src/shared/nested-engine.ts`: `const NESTED_ENGINE_ADDRESS = "127.0.0.1:2375"`
  - `waitForEngine` in `src/supervisor/engine-wait.ts`: `waitForEngine(clock: Clock, address: string): Promise<{ ready: true } | { ready: false; cause: string }>`
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `engineWaitAnswer` in `src/shared/link/functions.ts`: `engineWaitAnswer(supportsDetails: boolean, value: unknown): Outcome<{ ready: boolean; cause?: string }, never>` (M2-S5-T09)
  - `LinkHandlers` in `src/shared/link/session.ts`: `type LinkHandlers = Record<string, (params: unknown) => Promise<Outcome<unknown, string>>>` (M2-S5-T03)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number; owner?: OwnershipRecord }): Promise<LinkPair & { ownerFile: string; connectAs(controllerId: string): Promise<Outcome<WorkspaceLink>> }>` (M2-S9-T04)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `SUPERVISOR_FUNCTIONS` in `src/supervisor/supervisor.ts`: `const SUPERVISOR_FUNCTIONS: { supports: readonly string[]; needs: readonly string[] }` (M2-S5-T09b)

**Goal.** The supervisor tells when the nested engine answers, and why it does not.

**Steps**
1. In `src/shared/nested-engine.ts`, export the address. It is the one constant for the variables of the main container and for the supervisor.
2. In `engine-wait.ts`, export `waitForEngine`. It sends a GET for `http://<address>/_ping` each 500 ms of the `Clock`, with a limit of 2000 ms for each one. The status 200 with the body `OK` gives `ready: true`.
3. After 45000 ms (addition to the specification: the link has the limit of 60 seconds, and the answer must still arrive), give `ready: false` with the last cause: `no connection`, `status <n>`, `no answer` or `body not known`.
4. In `catalog.ts`, `engine.wait` has the parameter `{ details?: true }` and the answer `true`, `false` or `{ ready: boolean; cause?: string }`. In `supervisor.ts`, register the handler with `NESTED_ENGINE_ADDRESS`. Without `details`, it answers only `true` or `false`. Add `"engine.details"` to `supports` of `SUPERVISOR_FUNCTIONS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-6: the supervisor confirms only an engine that answers` | `src/supervisor/engine-wait.test.ts` | A server that starts after 3 tries gives `{ ready: true }`. Without a server, `clock.advance(45000)` gives `{ ready: false, cause: "no connection" }`. A server with the status 500 gives `ready: false` and `status 500`. |
| `LNK-14: a request without details gets true or false` | same | Over `makeLinkPair()`, `engine.wait` with `{}` gives `true`, and with `{ details: true }` gives `{ ready: true }`. `engineWaitAnswer(false, ...)` accepts the first answer and gives `unknown` for the second. |

**Acceptance**

```sh
bun test src/supervisor/engine-wait.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The type `LinkFunction` did not change: the name `engine.details` is there already.

**Out of scope.** The variables (M2-S10-T08b) and the step of the start (M2-S10-T09).

### M2-S10-T08b Give the main container the address of its engine

- Size: medium
- Depends on: M2-S10-T07, M2-S10-T08
- Implements: NST-5
- Secondary: LNK-14
- Read: docs/specs/isolation/nested-engine.md requirement NST-5
- Files: change `src/controller/containers/main-container.ts`; change `src/controller/containers/workspace-objects.ts`; change `src/controller/lifecycle/start-steps.ts`; change `src/testing/linked-workspace.ts`; change `tests/e2e/nested-engine.test.ts`
- Gives:
  - `WorkspaceObjectsInput` in `src/controller/containers/workspace-objects.ts`: `type WorkspaceObjectsInput = { workspaceId: string; projectId: string; images: { workspace: string; helper: string }; discovery: DiscoveryData; limits: ResourceLimits; network: WorkspaceNetworkInput; nestedEngine: boolean }`
  - `makeLinkedWorkspace` in `src/testing/linked-workspace.ts`: `makeLinkedWorkspace(target: E2eTarget, options?: { nestedEngine?: boolean }): Promise<LinkedWorkspace>`
- Uses:
  - `WorkspaceObjectsInput` in `src/controller/containers/workspace-objects.ts`: `type WorkspaceObjectsInput = { workspaceId: string; projectId: string; images: { workspace: string; helper: string }; discovery: DiscoveryData; limits: ResourceLimits; network: WorkspaceNetworkInput }` (M2-S3-T10b)
  - `createWorkspaceObjects` in `src/controller/containers/workspace-objects.ts`: `createWorkspaceObjects(engine: HostEngine, ids: IdSource, input: WorkspaceObjectsInput): Promise<Outcome<{ targets: AuditTarget[] }, ObjectReason>>` (M2-S3-T10b)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages, agent: AgentCommands): StartStep[]` (M2-S7-T11)
  - `mainContainerSpec` in `src/controller/containers/main-container.ts`: `mainContainerSpec(input: MainContainerInput): ContainerSpec` (M2-S1-T03)
  - `makeLinkedWorkspace` in `src/testing/linked-workspace.ts`: `makeLinkedWorkspace(target: E2eTarget): Promise<LinkedWorkspace>` (M2-S6-T02)
  - `NESTED_ENGINE_ADDRESS` in `src/shared/nested-engine.ts`: `const NESTED_ENGINE_ADDRESS = "127.0.0.1:2375"` (M2-S10-T08)
  - `createEngineContainer` in `src/controller/nested-engine/engine-container.ts`: `createEngineContainer(engine: HostEngine, input: Parameters<typeof engineContainerSpec>[0]): Promise<Outcome<AuditTarget, string>>` (M2-S10-T06b)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `engineWaitAnswer` in `src/shared/link/functions.ts`: `engineWaitAnswer(supportsDetails: boolean, value: unknown): Outcome<{ ready: boolean; cause?: string }, never>` (M2-S5-T09)

**Goal.** The programs of the main container find the nested engine, and a workspace without one has no address.

**Steps**
1. In `workspace-objects.ts`, add `nestedEngine` to `WorkspaceObjectsInput` without a default. In `start-steps.ts`, the step `containers` gives it from `startSettings.nested` of the record. Each other caller gives `false`.
2. In `main-container.ts`, with a nested engine, add `DOCKER_HOST` and `CONTAINER_HOST` to `env`, the two with `tcp://` and `NESTED_ENGINE_ADDRESS`. Without one, the two are absent.
3. Give `makeLinkedWorkspace` the option `nestedEngine`. It sets only this value: the test makes the engine container with `createEngineContainer`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-5: the clients in the main container reach the nested engine` | `tests/e2e/nested-engine.test.ts` | `DOCKER_HOST` and `CONTAINER_HOST` in the main container are `tcp://127.0.0.1:2375`. After `engine.wait`, `docker info` and `podman info` exit with 0. |
| `NST-5: a workspace without a nested engine has no variables` | same | `env` in the main container prints no line that starts with `DOCKER_HOST=` or `CONTAINER_HOST=`. |
| `LNK-14: a real supervisor answers for its nested engine` | same | `engine.wait` with `{}` gives `true`, and with `{ details: true }` gives `{ ready: true }`. |

**Acceptance**

```sh
bun test tests/e2e/nested-engine.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `grep -rn '127.0.0.1:2375' src` shows only `src/shared/nested-engine.ts`.

### M2-S10-T09 Start the nested engine before the agent

- Size: medium
- Depends on: M2-S10-T08b
- Implements: none
- Secondary: NST-6, ISO-22, ISO-41
- Read: docs/specs/isolation/nested-engine.md section 4 "Service boundary"; docs/specs/workspaces/lifecycle.md section 4.5 item 6
- Files: change `src/shared/records/lifecycle-data.ts`; change `src/controller/lifecycle/start-images.ts`; create `src/controller/nested-engine/start-engine.ts`; create `src/controller/nested-engine/start-engine.test.ts`; change `src/controller/lifecycle/start-steps.ts`; change `src/testing/lifecycle-bench.ts`
- Gives:
  - `StartedImages` in `src/shared/records/lifecycle-data.ts`: `type StartedImages = { workspace: string; helper: string; engine?: string }`
  - `LifecycleData` in `src/shared/records/lifecycle-data.ts`: `type LifecycleData = { taskPrompt: string; attempt: number; adopted: boolean; made?: true; promptTyped: boolean; stopCause?: StopCause; pendingExplanation?: string; setup?: SetupMark; setupNotice?: string; agentOp?: string; images?: StartedImages; mainEnd?: MainEnd }`
  - `startNestedEngine` in `src/controller/nested-engine/start-engine.ts`: `startNestedEngine(context: StartContext, audit: Audit): Promise<Outcome<true, string>>`
- Uses:
  - `LifecycleData` in `src/shared/records/lifecycle-data.ts`: `type LifecycleData = { taskPrompt: string; attempt: number; adopted: boolean; made?: true; promptTyped: boolean; stopCause?: StopCause; pendingExplanation?: string; setup?: SetupMark; setupNotice?: string; agentOp?: string; images?: { workspace: string; helper: string }; mainEnd?: MainEnd }` (M2-S9-T10)
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; before: BeforeStart; keep: boolean; hello?: HelloAnswer; targets: AuditTarget[] }` (M2-S7-T12)
  - `StartImages` in `src/controller/lifecycle/start-images.ts`: `type StartImages = (context: StartContext) => Promise<Outcome<{ workspace: string; helper: string }>>` (M2-S7-T01c)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages, agent: AgentCommands): StartStep[]` (M2-S7-T11)
  - `ensureEngineImage` in `src/controller/images/engine-image-set.ts`: `ensureEngineImage(builder: ImageBuilder, request: { hostId: string; engine: EngineAccess; settings: BuildSettings; facts: HostFacts; signal?: AbortSignal }): Promise<Outcome<string, BuildRefusal | "not_known">>` (M2-S10-T06b)
  - `createEngineContainer` in `src/controller/nested-engine/engine-container.ts`: `createEngineContainer(engine: HostEngine, input: Parameters<typeof engineContainerSpec>[0]): Promise<Outcome<AuditTarget, string>>` (M2-S10-T06b)
  - `engineWaitAnswer` in `src/shared/link/functions.ts`: `engineWaitAnswer(supportsDetails: boolean, value: unknown): Outcome<{ ready: boolean; cause?: string }, never>` (M2-S5-T09)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { connect(workspaceId: string): Promise<Outcome<HelloAnswer, "not_owner">>; get(workspaceId: string): Found<WorkspaceLink>; close(workspaceId: string): void; refusal(workspaceId: string): Found<HelloRefused> } // also onStateEvent, onStatus, onEnd of M2-S7-T01b, M2-S8-T10` (M2-S9-T04b)
  - `Audit` in `src/controller/containers/startup-sequence.ts`: `type Audit = (targets: AuditTarget[]) => Promise<Outcome<true, "audit_failed">>` (M2-S1-T14)
  - `stopContainers` in `src/controller/lifecycle/stop-containers.ts`: `stopContainers(engine: HostEngine, workspaceId: string): Promise<Outcome<{ allStopped: true }, "still_running">>` (M2-S7-T04)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** The agent starts only after the nested engine answered and the second audit passed.

**Steps**
1. In `lifecycle-data.ts`, add `engine` to the images. In `start-images.ts`, call `ensureEngineImage` if `startSettings.nested` is `true`, with the facts of `context.host.status()` (absent facts give `unknown`), and store its name with the two others. The rules for an image of the last start apply to the three names together.
2. In `start-engine.ts`, export `startNestedEngine`. The gate address is that of `HTTPS_PROXY` in `Config.Env` of `container inspect` for the main container; it is absent in the mode `open`. A read without an answer gives `unknown`.
3. The sequence is: `createEngineContainer` with this address and the process limit of the record; `engine.wait` with `{ details: true }` through `requestRead`, one try; and only after `ready: true`, `audit` of the targets of the context and the engine container together.
4. `ready: false` gives `failure("not_ready", "The nested engine does not answer: <cause>")`. No answer, and an `unknown` of `engineWaitAnswer`, give `unknown`. The result of the audit goes back unchanged. Each of them ends the start as a failed start.
5. The audit asks for a new supervisor report after its start (ISO-41), as the first audit does. Keep no report of the first one.
6. In `makeStartSteps`, add the step `nested_engine` between `checkout` and `setup`. It gives `success(true)` without a nested engine. With `context.keep`, an engine container that runs stays, and the other parts of the sequence run again.
7. `stopContainers` already stops the engine container first, and the removal of the containers removes it with the others. In the bench, let `makeStartSteps` use an `audit` that a test can set.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-6: no second audit before the engine answers` | `src/controller/nested-engine/start-engine.test.ts` | The test supervisor holds the answer to `engine.wait`: `audit` ran 0 times. After the answer, it ran 1 time. |
| `NST-6: an engine that does not answer starts no agent` | same | `{ ready: false, cause: "no connection" }`, and then `{ silent: true }`. Each start ends with a result other than `success`, and `received()` has no `term.open`. |
| `ISO-22: a second audit that fails starts no agent` | same | `audit` gives `failure("audit_failed", "devices")` for a list with the role `engine`. The state becomes `error`, and `received()` has no `term.open`. |
| `ISO-22 ISO-41: the second audit has all containers and a new report` | same | The workspace has the network mode `public`. The second call of `audit` has the roles `workspace`, `egress` and `engine`, and it comes after the answer to `engine.wait`. |

**Acceptance**

```sh
bun test src/controller/nested-engine/start-engine.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The step has no path from `unknown` to the agent start.

### M2-S10-T09b Start a workspace with a nested engine

- Size: small
- Depends on: M2-S10-T09
- Implements: none
- Secondary: NST-6, ISO-22, ISO-41, EGR-9
- Read: docs/specs/isolation/nested-engine.md requirement NST-6
- Files: create `tests/e2e/nested-start.test.ts`
- Gives: none
- Uses:
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `stopWorkspace` in `src/controller/lifecycle/stop.ts`: `stopWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "stopped" }, string>>` (M2-S8-T01)
  - `readLastAudit` in `src/controller/containers/audit-record.ts`: `readLastAudit(store: Store, workspaceId: string): Found<StoredAudit>` (M2-S2-T08)
  - `startNestedEngine` in `src/controller/nested-engine/start-engine.ts`: `startNestedEngine(context: StartContext, audit: Audit): Promise<Outcome<true, string>>` (M2-S10-T09)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `openLifecycle` in `src/controller/lifecycle/open-lifecycle.ts`: `openLifecycle(controller: Controller, parts: LifecycleParts): LifecycleDeps` (M2-S7-T02c)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)

**Goal.** A workspace with a nested engine reaches `running` on a real engine and keeps the data of this engine.

**Steps**
1. Create `nested-start.test.ts`. Make a workspace with `createWorkspace`, the values `nested: true` and `networkMode: "public"`, and `test-agent.sh` as the agent. Remove all its objects after the test.
2. Read the environment of the service with `/proc/1/environ` in the engine container.
3. If an assert fails because of a product file, do not change the assert. This card does not permit a change of that file: write a question with its path and the output. Do not make a limit weaker.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-6 ISO-22 ISO-41: the second audit covers three containers` | `tests/e2e/nested-start.test.ts` | The state is `running`. `readLastAudit` has `passed: true`. Its `checks` have entries for the main container, the gate and the engine container of `workspaceNames`, and the entry of the main container for `kernel-capabilities` is `ok`. |
| `EGR-9: the engine container uses the gate` | same | `HTTPS_PROXY` in the engine container is equal to `HTTPS_PROXY` in the main container and is not empty. |
| `NST-6: a stop and a start keep the data of the nested engine` | same | The file `/storage/tmp/keep` with `abc` is there after `stopWorkspace` and `startWorkspace`, and the state is `running`. |

**Acceptance**

```sh
bun test tests/e2e/nested-start.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test leaves no container, volume or network of its workspace.

### M2-S10-T10 Report if a host can run a nested engine

- Size: medium
- Depends on: M2-S10-T09
- Implements: HST-23, HST-24, HST-25, HST-26
- Read: docs/specs/hosts/hosts.md section 4.5 with table 2
- Files: create `src/controller/nested-engine/host-conditions.ts`; create `src/controller/nested-engine/host-conditions.test.ts`; change `src/controller/lifecycle/create-workspace.ts`; change `src/controller/lifecycle/start.ts`
- Gives:
  - `NestedEngineAnswer` in `src/controller/nested-engine/host-conditions.ts`: `type NestedEngineAnswer = { value: "possible" } | { value: "not_possible"; failed: { condition: "user_namespaces" | "apparmor" | "tun" | "fuse"; repair: string }[] } | { value: "not_known"; cause: string }`
  - `decideNestedEngine` in `src/controller/nested-engine/host-conditions.ts`: `decideNestedEngine(facts: HostFacts | undefined): NestedEngineAnswer`
- Uses:
  - `HostFacts` in `src/controller/hosts/examination.ts`: `type HostFacts = { engine: EngineFacts; system: SystemFacts; mark: Known<string>; at: number }` (M1-S2-T06)
  - `SystemFacts` in `src/controller/hosts/system-facts.ts`: `type SystemFacts = { maxUserNamespaces: Known<number>; tunDevice: Known<DeviceMode>; fuseDevice: Known<DeviceMode>; kernelSeccomp: Known<boolean>; endsProcessesAtLogout: Known<boolean>; appArmorRestrictsUserNamespaces: Known<"yes" | "no" | "no_such_setting"> } // and five more` (M1-S2-T03)
  - `LifecycleHost` in `src/controller/lifecycle/start.ts`: `type LifecycleHost = { host: HostRecord; access: EngineAccess; engine: HostEngine; status(): HostStatus }` (M2-S7-T01)
  - `makeWorkspaceRecord` in `src/controller/lifecycle/create-workspace.ts`: `makeWorkspaceRecord(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<CreatedStart, string>>` (M2-S7-T02b)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `readBeforeStart` in `src/controller/lifecycle/read-before-start.ts`: `readBeforeStart(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<BeforeStart>>` (M2-S7-T03)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** A person learns before a start if a host can run a nested engine, and what to repair.

**Steps**
1. In `host-conditions.ts`, export the type and the pure function `decideNestedEngine`. The host examination already reads the facts of `SystemFacts`. The four conditions are those of table 2, and their repair texts are in one table in the words of table 2.
2. `maxUserNamespaces` 0 is bad. `appArmorRestrictsUserNamespaces` `yes` is bad if `podmanAppArmorProfile` is known and `false`; `no` and `no_such_setting` are good. `tunDevice` and `fuseDevice` are good only for `open`.
3. One condition that is known as bad gives `not_possible` with all bad conditions. Else one fact that is not known gives `not_known` with the name of the condition and its cause. Else `possible`. Absent facts give `not_known` with `The host was not examined.`
4. If `facts.engine.remoteClient` is known and `true` (the engine runs in a virtual machine), the answer is `not_known` with `Only a deep examination can tell this.`, before a look at the other facts (HST-26). If this value is not known, the answer is `not_known` too.
5. In `makeWorkspaceRecord` and `startWorkspace`, for a workspace with a nested engine, `not_possible` gives `failure("nested_engine_not_possible", <the repair texts>)` before a record or an object is made (HST-25). `startWorkspace` does this check only if no agent runs. With `not_known`, continue, and log the cause with the level `warn`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-23 HST-24: each bad condition gives not possible and its repair` | `src/controller/nested-engine/host-conditions.test.ts` | One bad value at a time for the four conditions. `failed` has one entry with this condition and the repair text of table 2. Two bad values give two entries. |
| `HST-23: a fact that is not readable gives not known` | same | Each of the facts in turn is not known, and the others are good. `value` is `not_known`, and `cause` contains the name of the condition. |
| `HST-26: an engine in a virtual machine gives not known` | same | All facts are good, and `remoteClient` is `true`. `value` is `not_known`. |
| `HST-25: a workspace is refused before an object is made` | same | The host has `fuseDevice` `absent`. `createWorkspace` with `nested: true` gives a `failure` whose message contains `Load the kernel module`. `engine.calls()` has no `create`, and the store has 0 workspaces. |

**Acceptance**

```sh
bun test src/controller/nested-engine/host-conditions.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The four repair texts are in one table in the code.

**Out of scope.** The deep examination (M6-S4). The texts of the clients (M3-S2 and M4-S3).

### M2-S10-T11 Run a nested container without root on the host

- Size: medium
- Depends on: M2-S10-T09b
- Implements: NST-13, TST-13
- Read: docs/specs/isolation/nested-engine.md section 4 "User namespaces and file capabilities"; docs/specs/quality/testing.md section 4 "Real components and stand-ins"
- Files: create `src/testing/nested-rootfs.sh`; create `tests/e2e/nested-container.test.ts`
- Gives:
  - `src/testing/nested-rootfs.sh`: `sh src/testing/nested-rootfs.sh <directory>`
- Uses:
  - `makeLinkedWorkspace` in `src/testing/linked-workspace.ts`: `makeLinkedWorkspace(target: E2eTarget, options?: { nestedEngine?: boolean }): Promise<LinkedWorkspace>` (M2-S10-T08b)
  - `LinkedWorkspace` in `src/testing/linked-workspace.ts`: `type LinkedWorkspace = { workspaceId: string; main: string; engine: HostEngine; link: WorkspaceLink; exec(argv: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }>; cleanup(): Promise<void> }` (M2-S6-T02)
  - `createEngineContainer` in `src/controller/nested-engine/engine-container.ts`: `createEngineContainer(engine: HostEngine, input: Parameters<typeof engineContainerSpec>[0]): Promise<Outcome<AuditTarget, string>>` (M2-S10-T06b)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** An end-to-end test shows that an agent can build and run a nested container and that its root has no privileges outside.

**Steps**
1. `nested-rootfs.sh <directory>` makes a small root file system from the programs of the main container: `sh`, `id`, `cat`, `touch`, `sleep` and `stat`, with the libraries that `ldd` prints. Thus the test needs no image registry.
2. In the test, make a `makeLinkedWorkspace` with `nestedEngine: true` and its engine container, and send `engine.wait` with `requestRead`. Copy the script into `/workspace` and run it with `exec`. Import the result with `tar -C <directory> -c . | docker import - mindhead-test/root`.
3. Run `docker run -d --name probe -v /workspace:/workspace mindhead-test/root sleep 4242`. Then run `docker exec probe` with `id -u`, `cat /proc/self/uid_map` and `touch /workspace/from-nested`. Read the owner of this file with `stat -c %u` in the engine container.
4. Find the process `sleep 4242` on the host with `ps -e -o pid=,ppid=,args=`, and read the line `Uid:` of `/proc/<pid>/status` there. Follow `ppid` up to `State.Pid` of the engine container, so that a different `sleep` cannot give the answer.
5. Build an image with `docker build` from the two lines `FROM mindhead-test/root` and `RUN ["touch", "/made"]`, and run it with `podman run`.
6. If a nested command fails, print the last 40 lines of the log of the engine container. Do not make a limit of an earlier card weaker: the limits are requirements. If the test cannot pass with them, ask.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-13: nested root writes files as user 59000` | `tests/e2e/nested-container.test.ts` | `id -u` in the nested container prints `0`. The owner of `/workspace/from-nested` in the engine container is `59000`. |
| `TST-13: nested root is an unprivileged user on the host` | same | The first number of `Uid:` on the host is not `0`. The first line of `uid_map` in the nested container starts with `0`, and its second number is not `0`. |
| `NST-13: the agent builds and runs an image` | same | `docker build` and `podman run` exit with 0, and `stat /made` in the container exits with 0. |

**Acceptance**

```sh
bun test tests/e2e/nested-container.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test uses no public image.
- [ ] The nested container and its images are only in the storage volume of the workspace.

**Common mistakes.** The user map in a container shows numbers of the outer namespace of the reader. The proof for the host is the line `Uid:` that the host shows.

### M2-S10-T12 Add the exit demonstration of the milestone

- Size: small
- Depends on: M2-S10-T10, M2-S10-T11
- Implements: none
- Read: docs/build/conventions.md section 8; docs/build/roadmap.md section "M2 workspace", the exit demonstration only
- Files: create `scripts/demo/m2.ts`
- Gives: none
- Uses:
  - `openDemoController` in `scripts/dev/demo-controller.ts`: `openDemoController(options: { home: string; agent: AgentCommands }): Promise<Controller & { lifecycle: LifecycleDeps }>` (M2-S7-T15b)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `stopWorkspace` in `src/controller/lifecycle/stop.ts`: `stopWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "stopped" }, string>>` (M2-S8-T01)
  - `restartWorkspace` in `src/controller/lifecycle/restart.ts`: `restartWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "running" }, string>>` (M2-S8-T02)
  - `continueInterruptedStarts` in `src/controller/lifecycle/interrupted-start.ts`: `continueInterruptedStarts(deps: LifecycleDeps, hostId: string): Promise<void>` (M2-S7-T12)
  - `readLastAudit` in `src/controller/containers/audit-record.ts`: `readLastAudit(store: Store, workspaceId: string): Found<StoredAudit>` (M2-S2-T08)
  - `readWorkspaceViews` in `src/controller/lifecycle/workspace-view.ts`: `readWorkspaceViews(deps: LifecycleDeps, lists: ReadonlyMap<string, { containers: Known<ContainerData[]>; lastAnswerAt: number | null }>, owners: OwnerReadings): WorkspaceView[]` (M2-S9-T11)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)

**Goal.** One script shows the complete milestone on rootless Podman.

**Steps**
1. Create `scripts/demo/m2.ts` with a temporary `MINDHEAD_HOME`. Step 1 makes a project from a local git repository with two branches, starts a workspace with a nested engine and `test-agent.sh`, and prints each change of the stored state up to `running`.
2. Step 2 prints the last audit and the supervisor report. Step 3 runs four commands in a terminal through the link: `id`, `touch /usr/x`, and `curl` to `MINDHEAD_DEMO_URL` and to `http://169.254.169.254/`. The first address is `https://registry.npmjs.org/` without the variable. The step passes only for `uid=59000`, a failure, a success and a failure.
3. Step 4 runs a nested container with the script `nested-rootfs.sh` of M2-S10-T11, and prints its user identifier `0` and the user identifier of its process on the host. It fails if the second one is 0.
4. Step 5 starts a second workspace in `demo-controller.ts`, ends this process with `SIGKILL` in the step `checkout`, opens a new controller, and prints `running` and the number of failed starts, `0`.
5. Step 6 stops and restarts the first workspace, and prints a file that was there before. Then it removes all objects of its two workspaces and its project by their labels, and prints the empty list of `ps -a` for these labels.
6. A managed container of a different controller is not removed: step 6 prints its name and passes only if it did not change. Print `STEP <n> OK: <text>` for each step and `M2 DEMO PASSED` at the end. Exit with 1 at the first step that fails, after the removal of its objects.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/demo/m2.ts
bun run check
```

Expected: six lines that start with `STEP 1 OK` to `STEP 6 OK` and the last line `M2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script runs without a dialog and with only a temporary `MINDHEAD_HOME`.
- [ ] Step 6 removes only objects of this controller.

**Out of scope.** The removal of a workspace as an operation of the product (M3-S12).

### M2-S10-T12b Add the demonstration of the nested engine

- Size: small
- Depends on: M2-S10-T12
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s10.ts`
- Gives: none
- Uses:
  - `openDemoController` in `scripts/dev/demo-controller.ts`: `openDemoController(options: { home: string; agent: AgentCommands }): Promise<Controller & { lifecycle: LifecycleDeps }>` (M2-S7-T15b)
  - `decideNestedEngine` in `src/controller/nested-engine/host-conditions.ts`: `decideNestedEngine(facts: HostFacts | undefined): NestedEngineAnswer` (M2-S10-T10)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `readLastAudit` in `src/controller/containers/audit-record.ts`: `readLastAudit(store: Store, workspaceId: string): Found<StoredAudit>` (M2-S2-T08)
  - `profileFor` in `src/controller/containers/seccomp-profile.ts`: `profileFor(role: ContainerRole, architecture: "x86_64" | "arm64"): Outcome<FlatProfile, "role_not_ready">` (M2-S1-T04)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)
  - `decideCall` in `src/controller/containers/seccomp-profile.ts`: `decideCall(profile: FlatProfile, name: string, args: number[]): { action: string; errnoRet: number }` (M2-S1-T04)

**Goal.** One script shows the deliveries of the sprint.

**Steps**
1. Create `demo-m2-s10.ts` with a temporary `MINDHEAD_HOME`. Step 1 prints the answer of `decideNestedEngine` for the local host. Step 2 starts a workspace with a nested engine and prints the audit of its three containers.
2. Step 3 prints the output of `docker info --format '{{.ServerVersion}}'` in the main container. Step 4 prints the actions of `decideCall` for `bpf` and `keyctl` with the engine profile, `SCMP_ACT_ERRNO` for each.
3. Print `STEP <n> OK: <text>` for each step and `M2-S10 DEMO PASSED` at the end. Exit with 1 at the first step that fails. Remove all engine objects in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s10.ts
bun run trace M2-S10
bun run check
```

Expected: four lines that start with `STEP 1 OK` to `STEP 4 OK` and the last line `M2-S10 DEMO PASSED`; `0 requirements without a test`; exit code 0.

**Done when**
- [ ] The script leaves no container, volume or network that it made.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| HST-24 | `mindhead host` shows the condition and its repair. | M3-S15 |
| HST-24 | The window shows the condition and its repair. | M4-S12 |
| HST-26 | After a deep examination that succeeds, the value is possible. | M6-S4 |
| NST-16 | A nested container runs on an engine without a user namespace. | M3-S14 |
| NST-25 | An engine container with `systempaths=unconfined` runs on Docker. | M3-S14 |
| NST-27 | An engine container runs on a host whose engine applies AppArmor. | M3-S14 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S10
```

Expected: each command exits with 0; the end-to-end suite reports `0 fail`; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s10.ts
bun scripts/demo/m2.ts
```

Expected: each script prints `STEP <n> OK` for each step. The last lines are `M2-S10 DEMO PASSED` and `M2 DEMO PASSED`. `podman ps -a --filter label=mindhead.managed=1` then lists no container of the scripts.
