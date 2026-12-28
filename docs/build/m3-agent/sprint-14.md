# M3-S14 Second engine: rootful Docker

Milestone: M3 agent
Sprint: M3-S14
Depends on: M3-S13
Requirements: none
Specifications: none
Tasks: 12
New dependencies: none

## Goal

Each end-to-end test passes on rootful Docker 27.1 or newer, with the same limits for an agent as on rootless Podman.
Each difference between the two engines has a test that names its requirement.
The exit demonstration of M3 passes on the three test targets.

## Prerequisites

A person installed Docker 27.1 or newer, and the build user can run `docker` without `sudo`.
Membership in the group `docker` is equal to root privileges on this machine. Use a machine for tests.

```sh
bun run check
docker version --format '{{.Server.Version}}'
docker info --format '{{json .SecurityOptions}}'
bun run test:e2e
```

Expected: exit code 0; a version of 27.1 or newer; a list with `name=seccomp` and without `name=rootless` and `name=userns`; `0 fail` on `podman@local`.

## Deliveries

- D1: `MINDHEAD_E2E_HOSTS=docker@local bun run test:e2e` passes (M3-S14-T02 to M3-S14-T10).
- D2: The audit, the gate and the nested engine hold their limits on rootful Docker; each difference to Podman has a test that names its requirement (M3-S14-T03, M3-S14-T04, M3-S14-T05, M3-S14-T05b, M3-S14-T07).
- D3: The host examination reports Docker with its version and mode, and refuses a version below 27.1 (M3-S14-T01).
- D4: `sh scripts/demo/m3.sh` passes with each of the three test targets (M3-S14-T11).

## Tasks

### M3-S14-T01 Examine a Docker host

- Size: small
- Depends on: none
- Implements: none
- Secondary: HST-10, HST-16, HST-17, ENG-5, PRD-26
- Read: docs/specs/hosts/hosts.md section 4.3 with table 1 and section 4.4; docs/specs/product/definition.md table 5, row Engine
- Files: change `src/controller/hosts/engine-facts.ts`; create `src/testing/fixtures/docker-info-rootful.json`; create `src/controller/hosts/docker-facts.test.ts`; create `tests/e2e/docker-host.test.ts`
- Gives: none
- Uses:
  - `readEngineFacts` in `src/controller/hosts/engine-facts.ts`: `readEngineFacts(engine: EngineAccess): Promise<Outcome<EngineFacts, EngineRefusal>>` (M1-S2-T02)
  - `mayStartOn` in `src/controller/hosts/start-permission.ts`: `mayStartOn(host: HostRecord, status: HostStatus): Outcome<StartWarning[], StartRefusal>` (M1-S2-T12)
  - `engineIsOldEnough` in `src/controller/hosts/examination.ts`: `engineIsOldEnough(facts: EngineFacts): Known<boolean>` (M1-S2-T05)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** The host examination gives the correct facts for rootful Docker, and no workspace starts on a Docker version below 27.1.

**Steps**
1. Write the output of `docker info --format json` of this machine to `docker-info-rootful.json`. Replace the values of `ID`, `Name`, `Labels`, `RegistryConfig` and `Swarm` by `"removed"`, so that no value identifies the machine.
2. Give this file as the answer of the fake engine to `readEngineFacts`, and compare each field with the value in the file. If a field of a real Docker has a different name or type than `engine-facts.ts` expects, correct the `zod` schema for Docker there.
3. The volume location is `DockerRootDir` with `/volumes` after it. The mode has root privileges if `SecurityOptions` has no `name=rootless`, and the user namespace is on only with `name=userns` or `name=rootless`.
4. In the end-to-end test, add a program `podman` first into `PATH` of the controller that writes its arguments to a file and starts the real one. Set the engine with `mindhead host set local --engine <engine of the target>` before the first read.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-16: the facts of a rootful Docker are read` | `src/controller/hosts/docker-facts.test.ts` | The recorded answer gives its `ServerVersion`, `rootless` `false`, `userNamespace` `false`, `seccomp` `true`, and `volumeLocation` equal to `DockerRootDir` with `/volumes`. |
| `HST-17: an absent security list gives not known` | same | The answer without `SecurityOptions` gives `known: false` for `rootless`, `userNamespace`, `seccomp`, `apparmor` and `selinux`. |
| `ENG-5: an answer without the engine service is unknown` | same | The answer with `ServerErrors: ["Cannot connect"]` and exit code 0 gives `unknown` with the cause `no_engine_service`. |
| `PRD-26: Docker 27.0 gets no workspace` | same | `mayStartOn` with `27.0.3` and with `26.1.0` gives `engine_too_old` with `Cause: Docker 27.0.3 is older than 27.1.` and `Cause: Docker 26.1.0 is older than 27.1.` `27.1.0`, `27.10.0` and `28.0.0` give `success`. |
| `HST-10 HST-16: the status shows the selected engine and its version` | `tests/e2e/docker-host.test.ts` | On each target, `mindhead status --json` has the engine of the target, its version and the state `online`. On `docker@local`, the file of the `podman` program has 0 lines. |

**Acceptance**

```sh
bun test src/controller/hosts/docker-facts.test.ts
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e/docker-host.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The recorded answer has no host name and no identifier of a real machine.

**Common mistakes.** Do not compare versions as texts: `27.10` is newer than `27.9`.

### M3-S14-T02 Build and find the images with Docker

- Size: small
- Depends on: M3-S14-T01
- Implements: none
- Secondary: IMG-20, IMG-21, ENG-10, ENG-11
- Read: docs/specs/hosts/images.md sections 4.4 and 4.5; docs/build/conventions.md section 6.4
- Files: change `src/controller/images/build.ts`; change `src/controller/images/workspace-image.ts`; change `src/controller/engine-results/classify.ts`; create `src/controller/images/docker-build.test.ts`
- Gives: none
- Uses:
  - `buildImage` in `src/controller/images/build.ts`: `buildImage(engine: EngineAccess, name: string, definition: ImageDefinition, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S3-T01)
  - `classifyAnswer` in `src/controller/engine-results/classify.ts`: `classifyAnswer(output: { exitCode: number; stderr: string }): EngineAnswer` (M1-S1-T06)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)

**Goal.** The end-to-end tests of the images pass on Docker, with the same names and labels as on Podman.

**Steps**
1. Run the first acceptance command one time. The steps below name the causes that a failed test can have.
2. In `buildImage`, for the engine kind `docker`, set `DOCKER_BUILDKIT=1` in the environment of the command. The build context stays a tar stream on standard input. BuildKit writes its progress to standard error also for a success: only the exit code tells the result.
3. `docker image inspect` gives the labels in `Config.Labels`. An image without labels has `null` there: read it as an empty list.
4. If a failed test shows an error text of Docker that `classify.ts` does not know, add its regular expression to the list of this file and the text to a test of this card.
5. Correct only the files of `Files`. If the cause is in a different file, write a question into `docs/build/questions.md` with the name of the test, its output and the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-20 IMG-21: Docker reuses an image with the calculated name` | `src/controller/images/docker-build.test.ts` | The fake engine answers `image inspect` with an image of the correct label. `buildImage` gives `made: false`, and `calls()` has no `build`. With `Error: No such image`, `calls()` has one `build`. |
| `ENG-10 ENG-11: another error of Docker is not absent` | same | `Cannot connect to the Docker daemon at unix:///var/run/docker.sock.` gives `unknown`, and `calls()` has no `build`. |
| `IMG-21: an image without labels is not ours` | same | `Config.Labels: null` gives `failure` with the reason `not_ours`. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(IMG|TST-3|TST-47|TST-51|TST-59|TST-60)"
bun test src/controller/images/docker-build.test.ts
bun run check
```

Expected: `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `docker images --filter label=mindhead.managed=1` lists images with the labels `mindhead.image=base`, `workspace`, `helper` and `engine`.
- [ ] No code compares an error text of an engine outside `classify.ts`.

**Out of scope.** The subordinate identifiers of the engine image (T07).

### M3-S14-T03 Create the workspace containers on Docker

- Size: medium
- Depends on: M3-S14-T02
- Implements: none
- Secondary: ISO-1, ISO-12, ISO-13, ISO-16, ISO-17, DAT-20
- Read: docs/specs/isolation/containers.md section 4 "Process privileges" and "Files and limits"; docs/specs/interfaces/data-model.md section 5, DAT-20 to DAT-29
- Files: change `src/controller/containers/container-spec.ts`; change `src/controller/containers/main-container.ts`; change `src/controller/containers/volumes.ts`; change `images/workspace/Containerfile`; create `src/controller/containers/docker-options.test.ts`; create `tests/e2e/docker-containers.test.ts`
- Gives: none
- Uses:
  - `renderCreateArgs` in `src/controller/containers/container-spec.ts`: `renderCreateArgs(spec: ContainerSpec, facts: HostEngineFacts): Outcome<string[], SpecReason | "fact_not_known">` (M2-S10-T05)
  - `mainContainerSpec` in `src/controller/containers/main-container.ts`: `mainContainerSpec(input: MainContainerInput): ContainerSpec` (M2-S1-T03)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The containers and volumes of a workspace on Docker have the settings of ISO-1 to ISO-20.

**Steps**
1. Run the first acceptance command one time. The steps below name the causes that a failed test can have.
2. `HostEngineFacts` of the target decide the form of each option. Give `--pull=never` in `renderCreateArgs`, so that no engine contacts a registry by itself.
3. The seccomp profile goes through standard input with `--security-opt seccomp=/dev/stdin`: the `docker` program reads the file on its own side and sends the contents. Do not write a file.
4. A new named volume of Docker gets the owner and the mode of its mount directory in the image. Let `images/workspace/Containerfile` make `/workspace` and `/home/agent` with the owner `59000:59000` and the mode `0755`. Do not start a container as root to change an owner.
5. Docker sets `noexec` by default on a `tmpfs` mount. Thus `exec` stays explicit in the option (ISO-16).
6. Correct only the files of `Files`. If the cause is in a different file, write a question into `docs/build/questions.md` with the name of the test, its output and the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-16 ISO-17: the tmpfs mounts of Docker permit execution` | `src/controller/containers/docker-options.test.ts` | `renderCreateArgs(mainContainerSpec(...), facts)` with `engine: "docker"` in `facts` has `rw,exec,nosuid,nodev,mode=1777` for `/tmp`, `/var/tmp` and `/run`, and the word `--pull=never`. |
| `ISO-1 ISO-12 ISO-13: the agent can write to its volumes on each engine` | `tests/e2e/docker-containers.test.ts` | On each target, `id -u` prints `59000`. `touch` exits with 0 for a file in `/workspace` and in `/home/agent`, and with 1 for `/usr/x`. |
| `DAT-20: a label with a comma and a quote comes back unchanged` | same | On each target, a container with the label `mindhead.test` of the value `a,b="c"` gives the same text in `container inspect`. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(ISO-([1-9]|1[0-9]|20)|DAT-2[0-9])\b"
bun test src/controller/containers/docker-options.test.ts
bun run check
```

Expected: `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No container of the tests runs as user 0.
- [ ] No text of `docker ps` is divided at commas in `src/controller/`: labels come from `inspect`.

**Common mistakes.** Do not make a volume writable with the mode `0777`. The owner must be correct.

### M3-S14-T04 Pass the audit on Docker

- Size: medium
- Depends on: M3-S14-T03
- Implements: none
- Secondary: ISO-25, ISO-27, ISO-28, ISO-29, ISO-30, ISO-33, ISO-34
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence" and section 5 "Checks of the engine report"
- Files: change `src/controller/containers/audit-report.ts`; change `src/controller/containers/profile-identity.ts`; change `src/testing/engine-reports.ts`; create `src/controller/containers/docker-report.test.ts`; change `tests/e2e/docker-containers.test.ts`
- Gives: none
- Uses:
  - `auditReport` in `src/controller/containers/audit-report.ts`: `auditReport(role: ContainerRole, report: EngineReport, mainContainer?: { id: string; name: string }): AuditCheck[]` (M2-S10-T07)
  - `parseReport` in `src/controller/containers/audit-report.ts`: `parseReport(raw: unknown): Outcome<EngineReport, "bad_report">` (M2-S2-T01)
  - `readAuditReport` in `src/controller/containers/audit-report.ts`: `readAuditReport(engine: HostEngine, name: string): Promise<Outcome<{ report: EngineReport; raw: unknown }, "absent" | "bad_report">>` (M2-S2-T01)
  - `checkProfileIdentity` in `src/controller/containers/profile-identity.ts`: `checkProfileIdentity(engine: HostEngine, role: ContainerRole, report: unknown): Promise<Outcome<true, "no_evidence" | "different_profile">>` (M2-S1-T12)
  - `goodReport` in `src/testing/engine-reports.ts`: `goodReport(role: ContainerRole, engine: "podman" | "docker"): Record<string, unknown>` (M2-S2-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The audit reads the report of a real Docker into the same facts as the report of Podman, and refuses each setting that differs from the request.

**Steps**
1. Let `goodReport(role, "docker")` have the fields of a real `docker container inspect` of a workspace of T03. Keep only the fields that a check reads.
2. `BoundingCaps` is absent on Docker. `parseReport` keeps this as absent, and the check uses `CapDrop` with `ALL` and an empty or `null` `CapAdd` (ISO-28). An absent or `null` `CapDrop` fails the check.
3. In `checkProfileIdentity`, `SecurityOpt` of Docker has `seccomp=<the full JSON text>`. Parse it and compare it with the profile of the role, not as a text. An absent entry means the default profile of Docker and fails the check.
4. `no-new-privileges` passes only in the forms `no-new-privileges`, `no-new-privileges:true` and `no-new-privileges=true` (ISO-29).
5. An absent field that a check needs gives a failed check with `found: "absent"`. Do not permit a value because Docker does not show it: find the field that shows it.
6. The kernel checks do not change. Correct only the files of `Files`. If the cause of a failed end-to-end test is in a different file, write a question into `docs/build/questions.md`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-25 ISO-28: a correct Docker report passes` | `src/controller/containers/docker-report.test.ts` | `auditReport("workspace", report)`, where `report` is the value of `parseReport(goodReport("workspace", "docker"))`, has `ok: true` in each check. |
| `ISO-25 ISO-27 ISO-28 ISO-29 ISO-30 ISO-33 ISO-34: each changed setting fails the audit` | same | Seven changes, one at a time: `Privileged: true`, `CapAdd: ["NET_RAW"]`, `CapDrop: null`, no `no-new-privileges`, a mount with the type `bind`, `ReadonlyRootfs: false`, one entry in `Devices`. Each gives exactly one check with `ok: false`. |
| `ISO-29: an absent field fails closed` | same | The report without `HostConfig.SecurityOpt` gives `ok: false` with `found: "absent"` for the check of `no-new-privileges`. |
| `ISO-25: the audit refuses a privileged container on a real engine` | `tests/e2e/docker-containers.test.ts` | On each target, `makeTestWorkspace(target, { add: ["--privileged"] })` gives a report whose check `privileged` has `ok: false`. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(ISO-(2[1-9]|3[0-9]|4[0-4])|TST-12)\b"
bun test src/controller/containers/docker-report.test.ts
bun run check
```

Expected: `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The checks of the audit are the same code for the two engines. Only `parseReport` and the parse of the profile know the engine.

### M3-S14-T05 Hold the network limits on Docker

- Size: medium
- Depends on: M3-S14-T04
- Implements: none
- Secondary: EGR-4, EGR-5, EGR-7, TST-14
- Read: docs/specs/isolation/network-access.md section 4 "Networks and routes" and section 5 "Workspace network"
- Files: change `src/controller/network-access/workspace-network.ts`; change `src/controller/network-access/gate-container.ts`; create `src/controller/network-access/docker-network.test.ts`; create `tests/e2e/docker-network.test.ts`
- Gives: none
- Uses:
  - `networkCreateArgs` in `src/controller/network-access/workspace-network.ts`: `networkCreateArgs(facts: HostEngineFacts, input: { name: string; subnet: string; internal: boolean; labels: Record<string, string> }): Outcome<string[], "bad_version">` (M2-S3-T01b)
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget): Promise<TestDestination>` (M2-S3-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** A workspace on Docker has no route and no name resolution around the gate.

**Steps**
1. Run the first acceptance command one time. The steps below name the causes that a failed test can have.
2. The internal network of Docker needs `--opt com.docker.network.bridge.gateway_mode_ipv4=isolated` (EGR-5): the bridge then has no address of the host. `--disable-dns` is an option of Podman only (EGR-4).
3. Connect the gate to `mindhead-out` before its start (EGR-7), with the fixed address at offset 2 on the workspace network.
4. In the end-to-end test, start a TCP server on `0.0.0.0` with a free port in the test process, and a workspace with `startScriptedWorkspace`. In its main container, run `curl --noproxy '*' --max-time 5` with `exec` of the engine program of the target, as the user 59000.
5. Correct only the files of `Files`. If the cause is in a different file, write a question into `docs/build/questions.md` with the name of the test, its output and the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-4 EGR-5: Docker gets the isolated gateway mode and no --disable-dns` | `src/controller/network-access/docker-network.test.ts` | `networkCreateArgs` for Docker `27.1.0` with `internal: true` has the option of step 2 and no `--disable-dns`. For Podman, it has `--disable-dns` and no `--opt`. |
| `EGR-5: a network that is not internal has no gateway mode` | same | With `internal: false`, the arguments for Docker have no `--opt` and no `--internal`. |
| `EGR-5 TST-14: the workspace does not reach the host around the gate` | `tests/e2e/docker-network.test.ts` | On each target, a connection to the first address of the subnet, to the port of step 4 on each address of the machine, and to the address of `startTestDestination` exits with a code other than 0. The server of step 4 got 0 connections. |
| `EGR-7: the gate has its two networks` | same | On each target, `container inspect` of the gate has `mindhead-out` and the workspace network, with the address at offset 2 of the subnet. |
| `EGR-4 TST-14: the workspace gets no answer of a name server` | same | On each target, `getent hosts example.com` exits with 2 in the main container. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(EGR-[0-9]+|TST-14)\b"
bun test src/controller/network-access/docker-network.test.ts
bun run check
```

Expected: `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `tests/e2e/network-limits.test.ts` passes on `docker@local` for the three network modes, without a change of the file (TST-14).
- [ ] `MINDHEAD_E2E_HOSTS=podman@local bun test tests/e2e/docker-network.test.ts` prints `0 fail`.

**Common mistakes.** Containers on a Docker network can always ask the address `127.0.0.11`. Test the answer for a public name, not the absence of this address.

### M3-S14-T05b Refuse a prepared network on a real Docker

- Size: small
- Depends on: M3-S14-T05
- Implements: none
- Secondary: EGR-41, EGR-42
- Read: docs/specs/isolation/network-access.md section 5 "Network reuse and gate replacement"
- Files: change `src/controller/network-access/network-reuse.ts`; change `src/controller/network-access/network-reuse.test.ts`; change `tests/e2e/docker-network.test.ts`
- Gives: none
- Uses:
  - `checkNetwork` in `src/controller/network-access/network-reuse.ts`: `checkNetwork(facts: HostEngineFacts, report: unknown, expected: { name: string; labels: Record<string, string>; internal: boolean }): Outcome<{ subnet: string }, "property_differs">` (M2-S4-T04)
  - `networkCreateArgs` in `src/controller/network-access/workspace-network.ts`: `networkCreateArgs(facts: HostEngineFacts, input: { name: string; subnet: string; internal: boolean; labels: Record<string, string> }): Outcome<string[], "bad_version">` (M2-S3-T01b)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `createNetwork` in `src/controller/network-access/workspace-network.ts`: `createNetwork(engine: HostEngine, ids: IdSource, input: { name: string; internal: boolean; labels: (subnet: string) => Record<string, string> }): Promise<Outcome<{ name: string; subnet: string }, NetworkReason>>` (M2-S3-T01b)

**Goal.** A Docker network with the correct name and labels but without the option `isolated` is not used again.

**Steps**
1. In the end-to-end test, make a network with `networkCreateArgs` and take the option away: `--opt com.docker.network.bridge.gateway_mode_ipv4=isolated` on Docker, and `--disable-dns` on Podman.
2. Read the network with `inspect("network", name)` of the `HostEngine` of the target, and give the report to `checkNetwork` with the expected labels and `internal: true`.
3. Do the same with a network of `createNetwork`, which has all options. Its `labels` is a function that gets the subnet; give its result to `checkNetwork` as the expected labels.
4. If the report of a real Docker has the option in a different place than `Options`, correct the schema for Docker in `network-reuse.ts`, and add this report to the good reports of `network-reuse.test.ts`.
5. Remove the networks of the test also after a failure.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-42: a real network without its isolation option is refused` | `tests/e2e/docker-network.test.ts` | On `docker@local`, `checkNetwork` gives `property_differs` with the text `<name of the network>: the property gateway mode is absent and not isolated`. On `podman@local`, the text is `<name of the network>: the property dns is true and not false`. |
| `EGR-41: a real network with all options is used again` | same | `checkNetwork` gives `success` with the subnet of the network. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e/docker-network.test.ts
bun test src/controller/network-access/network-reuse.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test runs `docker network inspect` on a real engine and uses no recorded report.

### M3-S14-T06 Run the link and the lifecycle on Docker

- Size: medium
- Depends on: M3-S14-T05b
- Implements: none
- Secondary: ENG-5, ENG-9, ENG-10, ENG-12, LFC-31
- Read: docs/specs/hosts/engine-results.md section 4 "Four places where an answer can stop" and "Why not known is not absent"; docs/specs/workspaces/lifecycle.md section 4.8
- Files: change `src/controller/engine-results/classify.ts`; change `src/controller/engine-results/container-list.ts`; change `src/controller/containers/host-engine.ts`; change `src/controller/lifecycle/reconcile.ts`; create `src/controller/engine-results/docker-answers.test.ts`; create `src/controller/lifecycle/docker-lifecycle.test.ts`
- Gives: none
- Uses:
  - `classifyAnswer` in `src/controller/engine-results/classify.ts`: `classifyAnswer(output: { exitCode: number; stderr: string }): EngineAnswer` (M1-S1-T06)
  - `listContainers` in `src/controller/engine-results/container-list.ts`: `listContainers(engine: EngineAccess): Promise<Outcome<ContainerData[], never>>` (M1-S1-T09)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId projectId deps clock engine directory addWorkspace read stop` (M2-S7-T01b)
  - `reconcileHost` in `src/controller/lifecycle/reconcile.ts`: `reconcileHost(deps: LifecycleDeps, hostId: string, containers: readonly ContainerData[], continueRemoval: ContinueRemoval): Promise<void>` (M2-S8-T05)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)

**Goal.** A workspace on Docker starts, stops, restarts and is found again, and a Docker service that stops is never "no containers".

**Steps**
1. Run the first acceptance command one time. The steps below name the causes that a failed test can have.
2. If a failed test shows a text of Docker that `classify.ts` does not know, add its regular expression to the list "absent" or "no connection to the engine service", and the text to the first or second test of this card.
3. In `host-engine.ts`, an end of `docker exec -i` with the exit code 126, 127 or 137 closes only the stream. It does not mean that the container stopped: only `inspect` tells this.
4. Docker has the words `created` and `exited` in `State.Status`, Podman has more words. Read only `State.Running`, `State.ExitCode`, `State.OOMKilled` and `State.FinishedAt`, which the two have.
5. Correct only the files of `Files`. If the cause is in a different file, write a question into `docs/build/questions.md` with the name of the test, its output and the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-9 ENG-10: the absent texts of Docker` | `src/controller/engine-results/docker-answers.test.ts` | `Error response from daemon: No such container: x`, `Error: No such object: x`, `Error response from daemon: get x: no such volume` and `Error response from daemon: network x not found` give `absent`. `Error response from daemon: conflict` gives `no_answer`. |
| `ENG-5 ENG-12: a Docker service that stopped gives an unknown list` | same | `Cannot connect to the Docker daemon` and `error during connect` in the answer to `ps`, and then in the answer to `container inspect`, give `unknown` for `listContainers`. |
| `ENG-12: a Docker service that stops during a start gives no stopped state` | `src/controller/lifecycle/docker-lifecycle.test.ts` | During `startWorkspace` with `first_start`, `engine.answer` of the bench gives `unknown` with the text `Cannot connect to the Docker daemon` for each command after the first `create`. The stored state is `stopping`, not `stopped` and not `error`. |
| `LFC-31: the exit code and the memory fault come from Docker` | same | `reconcileHost` with a container that has `Running: false`, `ExitCode: 137` and `OOMKilled: true`. The state is `stopped`, and the record has the exit code 137 and `outOfMemory: true`. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(ENG|TRN|LNK|LFC|CMP|STO|HST|GIT-(17|18|21|22))-?[0-9]*\b"
bun test src/controller/engine-results/docker-answers.test.ts src/controller/lifecycle/docker-lifecycle.test.ts
bun run check
```

Expected: `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two engines use the same lists of `classify.ts` and the same function `listContainers`.

### M3-S14-T07 Run the nested engine on rootful Docker

- Size: medium
- Depends on: M3-S14-T06
- Implements: none
- Secondary: NST-13, NST-16, NST-25, NST-26, NST-27
- Read: docs/specs/isolation/nested-engine.md section 4 "User namespaces and file capabilities" and "Devices and access controls"
- Files: change `src/controller/nested-engine/engine-container.ts`; change `src/controller/nested-engine/subordinate-ids.ts`; create `src/controller/nested-engine/docker-engine.test.ts`; create `tests/e2e/docker-nested.test.ts`
- Gives: none
- Uses:
  - `subordinateRanges` in `src/controller/nested-engine/subordinate-ids.ts`: `subordinateRanges(facts: HostFacts): Outcome<SubordinateRange[], "not_known">` (M2-S10-T03)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `engineContainerSpec` in `src/controller/nested-engine/engine-container.ts`: `engineContainerSpec(input: { workspaceId: string; projectId: string; image: string; processLimit: number; gateAddress: string | undefined }): ContainerSpec` (M2-S10-T04)
  - `renderCreateArgs` in `src/controller/containers/container-spec.ts`: `renderCreateArgs(spec: ContainerSpec, facts: HostEngineFacts): Outcome<string[], SpecReason | "fact_not_known">` (M2-S10-T05)
  - `engineImageDefinition` in `src/controller/images/engine-image.ts`: `engineImageDefinition(settings: BuildSettings, ranges: readonly SubordinateRange[]): ImageDefinition` (M2-S10-T03)

**Goal.** The nested engine operates on rootful Docker, and root of a nested container is an unprivileged user on the host.

**Steps**
1. Run the first acceptance command one time. The steps below name the causes that a failed test can have.
2. Rootful Docker has no user namespace. The engine image thus gets 65536 subordinate identifiers from `2000000000` (NST-16). The argument `SUBORDINATE_IDS` of the image has them. It is a build input: the image has a different name than the one for rootless Podman.
3. The engine container on Docker has `--security-opt systempaths=unconfined` (NST-25), and `--security-opt apparmor=unconfined` if the host uses AppArmor (NST-27). It has no `unmask` option, which is for Podman (NST-26).
4. The end-to-end test runs `sleep 300` in a nested container of a workspace. It finds the process on the host by its command in `/proc/*/cmdline` and reads the first number of the line `Uid:` in `/proc/<pid>/status`.
5. Correct only the files of `Files`. If the nested engine does not start, do not use `--privileged` and do not add a capability. Write a question into `docs/build/questions.md` with the output and the host conditions of table 2 of Hosts.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NST-25 NST-26 NST-27: the options of each engine` | `src/controller/nested-engine/docker-engine.test.ts` | `renderCreateArgs(engineContainerSpec(...), facts)` for `docker` with `appArmor: "yes"` has `systempaths=unconfined` and `apparmor=unconfined` and no `unmask`. For `podman`, it has `unmask=ALL` and no `systempaths`. |
| `NST-16: a host without a user namespace gets the high identifiers` | same | For the `HostFacts` of a rootful Docker without `userns-remap`, `subordinateRanges` gives `[{ first: 2000000000, count: 65536 }]`. `engineImageDefinition` with it has the argument `SUBORDINATE_IDS` with `engine:2000000000:65536`. |
| `NST-13 NST-16: nested root is not root on the host` | `tests/e2e/docker-nested.test.ts` | On each target, the number of step 4 is not 0 for `sleep` as the nested user 0. On `docker@local`, it is `59000` for the nested user 0 and `2000000000` or above for the nested user 1. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(NST-[0-9]+|TST-13|HST-2[3-6])\b"
bun test src/controller/nested-engine/docker-engine.test.ts
bun run check
```

Expected: `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `docker inspect` of the engine container shows `Privileged` `false` and only mounts of the types `volume` and `tmpfs`.

### M3-S14-T08 Run agents and their tools on Docker

- Size: small
- Depends on: M3-S14-T07
- Implements: none
- Read: docs/build/conventions.md sections 6.4 and 7
- Files: change `src/testing/e2e-target.ts`; change `src/testing/scripted-workspace.ts`; change `src/controller/lifecycle/agent-start.ts`
- Gives: none
- Uses:
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)

**Goal.** The end-to-end tests of the agent start, status, delivery, harness versions and logins pass on Docker.

**Steps**
1. Run the first acceptance command one time. The steps below name the causes that a failed test can have.
2. For each failed test, find the cause in this sequence: an engine option that Podman has and Docker does not; an answer in a different format; the owner of a file in a volume; a stand-in server that the container cannot reach.
3. A stand-in server of a test runs on the local machine. A container reaches it only through an address of the machine. If this fails on Docker, correct the function of `e2e-target.ts` or `scripted-workspace.ts` that gives the address, not the tests.
4. If a file that comes from the controller has a wrong owner, correct `agent-start.ts`: files go through the link. `docker cp` is not permitted, because it writes files as root.
5. Correct only the files of `Files`. If the cause is in a different file, write a question into `docs/build/questions.md` with the name of the test, its output and the cause. Do not add a condition for the engine to a test, and do not raise a time limit.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(AST|DLV|HRN|LGN|PRJ-(3[1-9]|40|6[0-6])|TST-(11|48|63|64))"
MINDHEAD_E2E_HOSTS=podman@local bun test tests/e2e -t "(AST|DLV|HRN|LGN|PRJ-(3[1-9]|40|6[0-6])|TST-(11|48|63|64))"
bun run check
```

Expected: `0 fail`; `0 fail` and the same number of `pass` as the first command; exit code 0.

**Done when**
- [ ] No test of `tests/e2e/` has a branch on the text `docker`, except in the files `docker-*.test.ts`.
- [ ] `git diff` shows no changed time limit.

### M3-S14-T09 Save, publish and remove on Docker

- Size: medium
- Depends on: M3-S14-T08
- Implements: none
- Secondary: TST-17, HST-59
- Read: docs/specs/workspaces/snapshot.md section 4.6; docs/specs/workspaces/lifecycle.md section 5, table 3
- Files: change `src/controller/lifecycle/removal/delete-objects.ts`; change `src/controller/snapshot/snapshot-run.ts`; change `src/controller/projects/repository-volumes.ts`; create `tests/e2e/docker-removal.test.ts`
- Gives: none
- Uses:
  - `deleteWorkspaceObjects` in `src/controller/lifecycle/removal/delete-objects.ts`: `deleteWorkspaceObjects(deps: LifecycleDeps, workspaceId: string, saved: SavedWork | null): Promise<Outcome<true, "objects_stay">>` (M3-S12-T01)
  - `runForSnapshot` in `src/controller/snapshot/snapshot-run.ts`: `runForSnapshot(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed">>` (M3-S11-T09)
  - `runHostCleanups` in `src/controller/projects/repository-volumes.ts`: `runHostCleanups(deps: LifecycleDeps, hostId: string): Promise<{ removed: string[]; stay: { name: string; cause: string }[] }>` (M3-S12-T12)
  - `mindhead rm` in `src/cli/commands/remove.ts`: `mindhead rm <workspace> [--force]` (M3-S2-T11)
  - `mindhead project rm` in `src/cli/commands/project.ts`: `mindhead project rm <project> [--agents]` (M3-S12-T09c)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The end-to-end tests of the git flow, the checkpoints, the snapshot and the removal pass on Docker, and no object stays.

**Steps**
1. Run the first acceptance command one time. The steps below name the causes that a failed test can have.
2. `docker volume rm` fails with `volume is in use` while a container has the volume, also one that does not run. `docker network rm` fails while a container is connected. The sequence stays: all containers, then the volumes, then the network.
3. Do not use `docker rm -v`: only `deleteWorkspaceObjects` deletes volumes, by their names.
4. For a snapshot run, `docker start` applies the restart rule of the container. The stop after the run must be the stop command of the engine, because it ends this rule.
5. In the new test, first make a volume, a stopped container and a network with the labels `mindhead.managed=1`, `mindhead.workspace` and `mindhead.project`, whose random identifiers are not in the store. They stand for the objects of a second controller. Remove them at the end of the test.
6. Correct only the files of `Files`. If the cause is in a different file, write a question into `docs/build/questions.md` with the name of the test, its output and the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-17 HST-59: a removal leaves only the objects of a different controller` | `tests/e2e/docker-removal.test.ts` | On each target, run `mindhead rm` for a workspace and `mindhead project rm` for its project. `ps --all`, `volume ls` and `network ls` with the labels of this workspace and this project print nothing. The three objects of step 5 are still there. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e -t "(GIT|SNP|PRJ|LFC|TST-(15|16|17))"
MINDHEAD_E2E_HOSTS=docker@local bun test tests/e2e/docker-removal.test.ts
bun run check
```

Expected: `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] After the run, `docker ps -a`, `docker volume ls` and `docker network ls` with the filter `label=mindhead.managed=1` list no object of the tests, other than `mindhead-out` and `mindhead-host`.
- [ ] No product code has the word `prune` in an engine command.

### M3-S14-T10 Pass the full suite on the three targets

- Size: small
- Depends on: M3-S14-T09
- Implements: none
- Secondary: TST-10, TST-39, TST-52
- Read: docs/build/conventions.md sections 6.4 and 9
- Files: change `.github/workflows/e2e.yml`; change `scripts/workflows.test.ts`; change `src/testing/e2e-target.ts`
- Gives: none
- Uses:
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)
  - `scripts/e2e/sshd-stop.sh`: `sh scripts/e2e/sshd-stop.sh // ends the server of the same directory and deletes the directory` (M3-S13-T01)

**Goal.** One command runs each end-to-end test on rootless Podman, on the SSH target and on rootful Docker, and the build service runs the same command.

**Steps**
1. Run the first acceptance command. Then run it one time with the three entries in the opposite sequence (TST-39).
2. If two targets disturb each other, for example with a fixed port or the same object name, correct `src/testing/e2e-target.ts`. If the cause is in a different file, write a question into `docs/build/questions.md` with the name of the test, its output and the cause.
3. In `.github/workflows/e2e.yml`, print the version with `docker version --format '{{.Server.Version}}'` before the suite. The job fails if it is older than 27.1.
4. Set `MINDHEAD_E2E_HOSTS` in the workflow to `podman@local`, the output of `sh scripts/e2e/sshd-start.sh` and `docker@local`, with commas.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-52 TST-10 TST-39: the end-to-end workflow has the three test targets` | `scripts/workflows.test.ts` | The text of the workflow has one line with `MINDHEAD_E2E_HOSTS=`, `podman@local`, `sshd-start.sh` and `docker@local`, and one step `bun run test:e2e`. |

**Acceptance**

```sh
MINDHEAD_E2E_HOSTS="podman@local,$(sh scripts/e2e/sshd-start.sh),docker@local" bun run test:e2e; echo "exit $?"
sh scripts/e2e/sshd-stop.sh
bun test scripts/workflows.test.ts
bun run check
```

Expected: `0 fail` and `exit 0`; exit code 0; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number of passed tests on `docker@local` is the same as on `podman@local`.
- [ ] `git diff` of `tests/e2e/` for the commits of this sprint shows only new files.

### M3-S14-T11 Complete the exit demonstration of M3

- Size: medium
- Depends on: M3-S14-T10
- Implements: none
- Read: docs/build/conventions.md section 8; docs/build/roadmap.md section "M3 agent", the exit demonstration
- Files: create `scripts/dev/demo-m3-s14.ts`; change `scripts/demo/m3.sh`
- Gives:
  - `scripts/dev/demo-m3-s14.ts`: `bun scripts/dev/demo-m3-s14.ts`
- Uses:
  - `scripts/demo/m3.sh`: `sh scripts/demo/m3.sh [<test target>]` (M3-S12-T13)
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)
  - `mayStartOn` in `src/controller/hosts/start-permission.ts`: `mayStartOn(host: HostRecord, status: HostStatus): Outcome<StartWarning[], StartRefusal>` (M1-S2-T12)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `parseTestTargets` in `src/testing/e2e-target.ts`: `parseTestTargets(text: string | undefined): Outcome<TestTarget[], "not_valid">` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `mindhead rm` in `src/cli/commands/remove.ts`: `mindhead rm <workspace> [--force]` (M3-S2-T11)
  - `mindhead status` in `src/cli/commands/status.ts`: `mindhead status [--json]` (M3-S2-T02)

**Goal.** `sh scripts/demo/m3.sh` passes with each of the three test targets, and one script shows the limits of a workspace on Docker.

**Steps**
1. In `scripts/demo/m3.sh`, accept `docker@local`. The local host gets its engine with `mindhead host set local --engine docker` before its first workspace. Use the engine program of the target for each read of the script.
2. Remove the text `target not supported before M3-S14`. A target of a different form prints `bad test target` and exits with 2.
3. Print the target and the engine version in the text of step 1 of the demonstration. Print the manual step 7 one time, after the automatic steps.
4. Create `demo-m3-s14.ts` for `docker@local`. Step 1 prints the engine, its version and its mode from `mindhead status --json`. Step 2 starts a workspace and prints its state. Step 3 lets the agent run `id`, `touch /usr/x` and `curl --max-time 5 http://169.254.169.254/`, and prints that the last two fail.
5. Step 4 of the script runs a nested container and prints the user identifier of its process on the host. Step 5 prints the message of `mayStartOn` for the fake Docker 27.0. Step 6 removes the workspace and prints the empty lists of the engine.
6. The two scripts remove their engine objects also after a failure, by the identifiers of their workspaces.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s14.ts
sh scripts/demo/m3.sh podman@local; echo "exit $?"
sh scripts/demo/m3.sh docker@local; echo "exit $?"
sh scripts/demo/m3.sh "$(sh scripts/e2e/sshd-start.sh)"; echo "exit $?"; sh scripts/e2e/sshd-stop.sh
bun run check
```

Expected: the last line `M3-S14 DEMO PASSED`; `M3 DEMO PASSED` and `exit 0`; `M3 DEMO PASSED` and `exit 0`; `M3 DEMO PASSED` and `exit 0`; exit code 0.

**Done when**
- [ ] The three runs of `m3.sh` print the same step lines, with only the target and the version different.
- [ ] No container, volume or network of the demonstration stays on an engine.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
MINDHEAD_E2E_HOSTS="podman@local,$(sh scripts/e2e/sshd-start.sh),docker@local" bun run test:e2e
sh scripts/e2e/sshd-stop.sh
bun run trace M3-S14
```

Expected: each command exits with 0; the end-to-end suite has `0 fail` for the three targets; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s14.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 1 shows `docker` with a version of 27.1 or newer and root privileges. Step 4 shows a user identifier that is not 0. Step 5 shows `27.0` and `27.1`. The last line is `M3-S14 DEMO PASSED`. Then a person runs the exit demonstration of M3 in `docs/build/roadmap.md`, with its manual step 7.
