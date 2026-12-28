# M2-S3 Network gate

Milestone: M2 workspace
Sprint: M2-S3
Depends on: M2-S2
Requirements: EGR 1-32, 45-48
Specifications: docs/specs/isolation/network-access.md
Tasks: 16
New dependencies: none

## Goal

A workspace has its own network. In the modes `public` and `allowlist`, the only way out is the gate.
The gate runs a proxy that examines the name, the port and each address, and refuses all other destinations.
The proxy accepts only `CONNECT` in this sprint. M2-S4 adds the other HTTP requests and the replacement of a gate.

## Prerequisites

```sh
bun run check
bun test tests/e2e/isolation.test.ts
podman network ls --format '{{.Name}}'
ls images/helper/Containerfile images/workspace/Containerfile
```

Expected: exit code 0; `0 fail`; a list without a name that starts with `mindhead-`; the two paths.

## Deliveries

- D1: A workspace has its own network and a gate container, and no route goes around the gate (M2-S3-T01 to M2-S3-T03, M2-S3-T10 to M2-S3-T10c).
- D2: Each network mode gives its destination rules, and `open` needs the selection of a person (M2-S3-T04, M2-S3-T05, M2-S3-T09, M2-S3-T10c, M2-S3-T11).
- D3: The gate refuses private addresses, the metadata address and each other excluded address, also after a name resolves to one (M2-S3-T06, M2-S3-T07, M2-S3-T08).
- D4: `bun scripts/dev/demo-m2-s3.ts` shows a permitted and a refused destination in each mode (M2-S3-T12).

## Tasks

### M2-S3-T01 Make a test destination on the engine

- Size: medium
- Depends on: none
- Implements: none
- Read: docs/build/conventions.md sections 6.4 and 6.5
- Files: create `src/testing/test-destination.ts`; create `tests/e2e/test-destination.test.ts`
- Gives:
  - `TestDestination` in `src/testing/test-destination.ts`: `type TestDestination = { address: string; network: string; attach(container: string): Promise<void>; log(): Promise<string[]>; cleanup(): Promise<void> }`
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget): Promise<TestDestination>`
- Uses:
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `testImages` in `src/testing/workspace-target.ts`: `testImages(target: E2eTarget): Promise<{ workspace: string; helper: string }>` (M2-S1-T02)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)

**Goal.** Tests have a server on this machine whose address looks public, so that they can show a permitted and a refused route.

**Steps**

1. In `test-destination.ts`, export `startTestDestination`. It makes a bridge network with `network create --subnet <subnet>` and a random `/28` in `11.213.0.0/16`, and the container `mindhead-destination-<runId>` of the helper image of `testImages` in it, at offset 3. It has the network aliases `listed.test` and `unlisted.test`.
2. The container runs with `--sysctl net.ipv4.ip_unprivileged_port_start=0`, because user 59000 listens on ports below 1024.
3. Its command is `python3 -c <script>`. The script listens on 80, 443, 8443 and 25. It reads up to the first empty line, prints `<port> <first line>` to standard output, and answers `HTTP/1.1 200 OK` with the body `destination <port>` and the request head after it. If the first line is `ECHO`, it sends all later bytes back.
4. `attach` runs `network connect <network> <container>`. `log` gives the lines of `logs <container>`. `cleanup` removes the container and then the network.
5. This range passes the address checks of a public address, but the bridge is on this machine. Before it returns, the helper runs `curl http://<address>/` in a container of its network with a limit of 20 seconds. Without the answer `destination 80`, it throws, so that no packet of a test goes to the internet.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the destination answers on each port and keeps a log` | `tests/e2e/test-destination.test.ts` | After `attach` of a container of `makeTestWorkspace` that has `remove: ["--network none"]`: `curl http://listed.test:<port>/` in it prints a first line `destination <port>` for 80, 443, 8443 and 25. `log()` has `443 GET / HTTP/1.1`. |
| `the destination leaves nothing on the engine` | same | After `cleanup()`, `container inspect` and `network inspect` of its two names have exit codes that are not 0. |

**Acceptance**

```sh
bun test tests/e2e/test-destination.test.ts
bun run check
```

Expected: `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `startTestDestination` throws if its container does not answer.
- [ ] Its range is `11.213.0.0/16`, and no route of it leaves this machine.

**Common mistakes.** Do not use a documentation range such as `192.0.2.0/24` for the test destination. The gate refuses it (EGR-27).

### M2-S3-T01b Make the network of a workspace

- Size: medium
- Depends on: M2-S3-T01
- Implements: EGR-1, EGR-3, EGR-4, EGR-5
- Read: docs/specs/isolation/network-access.md section 4 "Networks and routes"
- Files: create `src/controller/network-access/workspace-network.ts`; create `src/controller/network-access/workspace-network.test.ts`; change `src/controller/data-model/object-labels.ts`; change `src/testing/object-model.ts`; create `tests/e2e/network.test.ts`
- Gives:
  - `randomSubnet` in `src/controller/network-access/workspace-network.ts`: `randomSubnet(ids: IdSource): string`
  - `addressAt` in `src/controller/network-access/workspace-network.ts`: `addressAt(subnet: string, offset: number): string`
  - `networkCreateArgs` in `src/controller/network-access/workspace-network.ts`: `networkCreateArgs(facts: HostEngineFacts, input: { name: string; subnet: string; internal: boolean; labels: Record<string, string> }): Outcome<string[], "bad_version">`
  - `NetworkReason` in `src/controller/network-access/workspace-network.ts`: `type NetworkReason = "no_free_subnet" | "bad_version" | HostEngineRefusal`
  - `createNetwork` in `src/controller/network-access/workspace-network.ts`: `createNetwork(engine: HostEngine, ids: IdSource, input: { name: string; internal: boolean; labels: (subnet: string) => Record<string, string> }): Promise<Outcome<{ name: string; subnet: string }, NetworkReason>>`
  - `ModelObject` in `src/testing/object-model.ts`: `type ModelObject = { kind: "container" | "volume" | "network"; name: string; id: string; labels: Record<string, string>; image?: string; running?: boolean; args: string[]; networks?: Record<string, string> }`
  - `networkLabels` in `src/controller/data-model/object-labels.ts`: `networkLabels(input: { workspaceId: string; projectId: string; subnet: string }): Record<string, string>`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `HostEngineFacts` in `src/controller/containers/host-engine.ts`: `type HostEngineFacts = { engine: "podman" | "docker"; version: string; architecture: "x86_64" | "arm64"; seccomp: "yes" | "no" | "not_known"; appArmor: "yes" | "no" | "not_known" }` (M2-S1-T01)
  - `HostEngineRefusal` in `src/controller/containers/host-engine.ts`: `type HostEngineRefusal = EngineRefusal | "absent"` (M2-S1-T01)
  - `workspaceLabels` in `src/controller/data-model/object-labels.ts`: `workspaceLabels(input: { workspaceId: string; projectId: string; role?: "workspace" | "engine" | "egress" | "helper" }): Record<string, string>` (M2-S1-T08)
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel` (M2-S1-T10)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget): Promise<TestDestination>` (M2-S3-T01)
  - `TestDestination` in `src/testing/test-destination.ts`: `type TestDestination = { address: string; network: string; attach(container: string): Promise<void>; log(): Promise<string[]>; cleanup(): Promise<void> }` (M2-S3-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)

**Goal.** The controller makes a bridge network with a free `/28` subnet, and a container on an internal network has no direct route out.

**Steps**

1. In `workspace-network.ts`, export `randomSubnet`. It takes 12 random bits of `ids.randomBytes(2)` and gives a `/28` in `10.213.0.0/16`, for example `10.213.7.16/28`. Export `addressAt`: `addressAt("10.213.7.16/28", 3)` is `10.213.7.19`.
2. Export `networkCreateArgs`. It gives `network create --driver bridge --subnet <subnet>`, one `--label <k>=<v>` for each label, the options of step 3, and the name as the last word.
3. With `internal`, add `--internal`. On Podman also add `--disable-dns`. On Docker from version 27.1 also add `--opt com.docker.network.bridge.gateway_mode_ipv4=isolated`. Compare the two first parts of the version as numbers. A Docker version without two numbers gives `failure("bad_version", ...)`, not a network without the option.
4. Export `createNetwork`. First read the names with `network ls --format {{.Name}}`, then each network with `inspect`. Take the subnets from `subnets[].subnet` (Podman) or `IPAM.Config[].Subnet` (Docker). A `failure` or `unknown` of one read gives `unknown` and makes no network. A network that is absent at its `inspect` has no subnet.
5. Then take a `randomSubnet` that overlaps none of them. After 8 tries, take the first free `/28` of the range. Without a free one, give `failure("no_free_subnet", ...)`.
6. Send the arguments with `engine.change`. After `unknown`, read the network one time: a network with this name and subnet is a `success`, all else gives the `unknown`.
7. In `object-labels.ts`, export `networkLabels`: `workspaceLabels` without a role, and `mindhead.subnet` with the subnet and its prefix length.
8. In `object-model.ts`, handle `network create`, `network ls`, `network rm`, `network connect` and `inspect` of a network. That `inspect` has the fields of Podman from the arguments: `name`, `id`, `driver`, `subnets`, `internal`, `dns_enabled` and `labels`. `networks` of a container has its address for each network name.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-1: a workspace network is a /28 bridge in 10.213.0.0/16` | `src/controller/network-access/workspace-network.test.ts` | 1000 results of `randomSubnet(systemIdSource)` match `^10\.213\.\d+\.\d+/28$`, and the last part is a multiple of 16. The arguments have `--driver bridge`. |
| `EGR-1: a subnet in use is not selected` | same | The model has a network with the first subnet that `SequenceIdSource` gives: `createNetwork` gives a different one. With `fault("network ls", unknown("timeout", "x"))`, the result is `unknown`, and `calls` has no `network create`. |
| `EGR-4 EGR-5: each engine gets its options for an internal network` | same | Podman 5.7.0: `--internal` and `--disable-dns`. Docker 27.1.0, 27.10.0 and 28.0.0: `--internal` and `gateway_mode_ipv4=isolated`. Docker 27.0.3: `--internal` only. Docker with an empty version: `bad_version`. With `internal: false`, none of the three options. |
| `EGR-1 EGR-3: an internal network has no direct route out` | `tests/e2e/network.test.ts` | `curl --noproxy '*' --connect-timeout 5 http://<address>/` and the same with `169.254.169.254` run in a container of `makeTestWorkspace` with `remove: ["--network none"]` and `add: ["--network", <name>]`. On a network of `createNetwork` with `internal: true`, they have the exit code 7. With `internal: false`, the first one prints `destination 80`. `network inspect` has the subnet and the label `mindhead.subnet`. |
| `EGR-4: the internal network has no name server` | same | `getent hosts listed.test` has exit code 2, and `network inspect` has `dns_enabled` `false`. |

**Acceptance**

```sh
bun test src/controller/network-access/workspace-network.test.ts
bun test tests/e2e/network.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] No test uses an address outside the test network, the workspace network and `169.254.169.254`.
- [ ] `networkCreateArgs` has no path that leaves out the option of EGR-5 for a version that it cannot read.

### M2-S3-T02 Make the program for containers with a gate that refuses

- Size: medium
- Depends on: M2-S3-T01b
- Implements: none
- Read: docs/build/conventions.md sections 3 and 10.3; docs/specs/isolation/network-access.md section 4 "Networks and routes"
- Files: create `src/container/main.ts`; create `src/supervisor/main.ts`; create `src/supervisor/gate/gate-main.ts`; create `src/supervisor/gate/gate-main.test.ts`; change `scripts/check-rules.ts`; change `scripts/check-rules.test.ts`
- Gives:
  - `SUPERVISOR_WORDS` in `src/container/main.ts`: `const SUPERVISOR_WORDS: readonly string[]`
  - `runSupervisorProgram` in `src/supervisor/main.ts`: `runSupervisorProgram(argv: string[], env: Record<string, string | undefined>): Promise<number>`
  - `GateDeps` in `src/supervisor/gate/gate-main.ts`: `type GateDeps = { clock: Clock; addresses: () => string[]; signal: AbortSignal }`
  - `runGate` in `src/supervisor/gate/gate-main.ts`: `runGate(env: Record<string, string | undefined>, deps: GateDeps): Promise<number>`
- Uses:
  - `checkSource` in `scripts/check-rules.ts`: `checkSource(path: string, text: string): Finding[]` (M0-S1-T10)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** One program for containers has the word `gate`, which starts a proxy that refuses each request.

**Steps**

1. Create `src/container/main.ts`. It has `SUPERVISOR_WORDS` = `["gate"]`. If the first argument is in it, call `runSupervisorProgram(process.argv.slice(2), process.env)` and exit with its number. Else write `mindhead: unknown command` to standard error and exit with 2. M3-S3-T06 sends the other words to the agent command.
2. Create `src/supervisor/main.ts` with `runSupervisorProgram`. It selects by the first word with a `switch`. This card adds `gate`, which calls `runGate` with `systemClock`, the IPv4 addresses of `os.networkInterfaces()` and a signal that aborts on `SIGTERM`. Each other word returns 2.
3. In `gate-main.ts`, export `runGate`. It reads `MINDHEAD_GATE_SUBNET` and `MINDHEAD_GATE_RULES`. The rules are JSON text with the form `{"mode":"public"}` or `{"mode":"allowlist","allow":["..."]}`. An absent, empty or damaged value writes `mindhead gate: <name of the variable> is not valid` to standard error and returns 1. There is no default rule set.
4. The gate listens on `GATE_PORT = 3128 // EGR-8`, only at the address of `deps.addresses()` that is in the subnet. Read the addresses each 200 ms with `deps.clock.after`. When the address changes, close the listener and listen at the new one. Without such an address, listen nowhere.
5. For now, answer each request with `HTTP/1.1 403 Forbidden`, `Connection: close`, `Content-Length: 0` and an empty body. This is the safe start: M2-S3-T08 adds what is permitted. When `deps.signal` aborts, close the listener and return 0.
6. In `scripts/check-rules.ts`, add the row of `src/container/` to the import table of rule R4: it can import from `src/shared/`, `src/supervisor/` and `src/agentcmd/`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the gate refuses a start without rules` | `src/supervisor/gate/gate-main.test.ts` | `MINDHEAD_GATE_RULES` absent, `""`, `{` and `{"mode":"open"}`: `runGate` returns 1, and a connection to port 3128 at `127.0.0.1` is refused. The same for an absent `MINDHEAD_GATE_SUBNET`. |
| `the gate listens only at its address in the subnet` | same | With the subnet `127.0.0.0/30` and `addresses` `["127.0.0.2", "127.0.1.1"]`, a connection to `127.0.0.2:3128` succeeds and one to `127.0.1.1:3128` is refused. After a change of the list to `["127.0.0.1"]` and `advance(200)`, only `127.0.0.1:3128` accepts. |
| `the first gate refuses each request` | same | `CONNECT example.org:443 HTTP/1.1` and `GET http://example.org/ HTTP/1.1` get a first line `HTTP/1.1 403 Forbidden`. |
| `an unknown word ends the program with 2` | same | `bun src/container/main.ts nothing` exits with 2 and prints `mindhead: unknown command` to standard error. |
| `R4 knows the program for containers` | `scripts/check-rules.test.ts` | `checkSource` for "src/container/a.ts" gives no finding for an import of `../supervisor/b`, and one R4 finding for an import of `../controller/b`. |

**Acceptance**

```sh
bun test src/supervisor/gate/gate-main.test.ts
bun test scripts/check-rules.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `11 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/supervisor/` imports only from `src/shared/`.
- [ ] `src/container/main.ts` only selects by the first argument.

**Out of scope.** The program file in the images (M2-S3-T02b). The words `supervisor` and `connect` (M2-S5).

### M2-S3-T02b Put the program for containers into the images

- Size: medium
- Depends on: M2-S3-T02
- Implements: none
- Read: docs/specs/hosts/images.md section 4.1 table 1 and section 4.2; docs/build/conventions.md section 10.3
- Files: change `scripts/build.ts`; change `scripts/build.test.ts`; create `src/controller/images/container-programs.ts`; create `src/controller/images/container-programs.test.ts`; change `src/testing/workspace-target.ts`; create `tests/e2e/container-program.test.ts`
- Gives:
  - `buildContainerProgram` in `scripts/build.ts`: `buildContainerProgram(processor: "x64" | "arm64"): Promise<number>`
  - `containerPrograms` in `src/controller/images/container-programs.ts`: `containerPrograms(programFile: string): Promise<Outcome<MindheadFiles, "not_built">>`
  - `CONTAINER_PROGRAM_FILE` in `src/controller/images/container-programs.ts`: `const CONTAINER_PROGRAM_FILE = "mindhead-container"`
- Uses:
  - `MindheadFiles` in `src/controller/images/workspace-image.ts`: `type MindheadFiles = readonly { path: string; mode: number; contents: Uint8Array }[]` (M1-S3-T12b)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `testImages` in `src/testing/workspace-target.ts`: `testImages(target: E2eTarget): Promise<{ workspace: string; helper: string }>` (M2-S1-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** The helper image and the workspace image have the program at `/opt/mindhead/bin/mindhead`.

**Steps**

1. In `scripts/build.ts`, export `buildContainerProgram`. It runs `bun build --compile --target=bun-linux-<processor> src/container/main.ts --outfile dist/mindhead-container` and returns the exit code. The main part calls it with `process.arch` after the build of `dist/mindhead`, and exits with the first code that is not 0.
2. In `container-programs.ts`, export `containerPrograms`. It reads `programFile` and gives two files: "/opt/mindhead/bin/mindhead" with the mode `0o755`, and "/opt/mindhead/version" with the mode `0o644`, `PRODUCT_VERSION` and a line end. A file that is absent gives `failure("not_built", "<path> is absent: run bun run build")`.
3. Export `CONTAINER_PROGRAM_FILE`. The caller joins it with the directory of the program file of the product. A later sprint starts the controller from there; the tests use the directory `dist`.
4. In `workspace-target.ts`, let `testImages` call `buildContainerProgram(process.arch)` one time for each test process, and give the result of `containerPrograms("dist/mindhead-container")` as `programs`. The program is a build input, thus a changed program gives a new image name (IMG-20).
5. In `tests/e2e/container-program.test.ts`, run each image with `run --rm --entrypoint /opt/mindhead/bin/mindhead <image> nothing` with `runProgram` and the program of `target.engine`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the build makes the program for containers` | `scripts/build.test.ts` | After `bun scripts/build.ts`, `dist/mindhead-container nothing` exits with 2 and prints `mindhead: unknown command`. |
| `the program files have their paths and modes` | `src/controller/images/container-programs.test.ts` | For a temporary file with the text `x`: the paths are "/opt/mindhead/bin/mindhead" with `0o755` and the contents `x`, and "/opt/mindhead/version". A path that is absent gives `not_built`. |
| `the two images have the program` | `tests/e2e/container-program.test.ts` | The helper image and the workspace image of `testImages` give the exit code 2 and `mindhead: unknown command` on standard error. |

**Acceptance**

```sh
bun test scripts/build.test.ts
bun test src/controller/images/container-programs.test.ts
bun test tests/e2e/container-program.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `1 pass`, `0 fail`; `1 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `dist/mindhead-container` exists after `bun run build`.
- [ ] No image build runs `bun build`.

### M2-S3-T03 Start the gate between the two networks

- Size: medium
- Depends on: M2-S3-T02b
- Implements: EGR-6, EGR-7, EGR-8
- Read: docs/specs/isolation/network-access.md section 4 "Networks and routes"
- Files: create `src/controller/network-access/gate-container.ts`; create `src/controller/network-access/gate-container.test.ts`; create `src/shared/gate-rules.ts`; change `src/controller/containers/container-spec.ts`; change `src/controller/containers/container-spec.test.ts`; change `tests/e2e/network.test.ts`
- Gives:
  - `GateRules` in `src/shared/gate-rules.ts`: `type GateRules = { mode: "public" } | { mode: "allowlist"; allow: string[] }`
  - `ContainerNetwork` in `src/controller/containers/container-spec.ts`: `type ContainerNetwork = { kind: "none" } | { kind: "network"; name: string; address: string }`
  - `ContainerSpec` in `src/controller/containers/container-spec.ts`: `type ContainerSpec = { name: string; role: ContainerRole; image: string; command: string[]; network: ContainerNetwork; volumes: VolumeMount[]; tmpfs: TmpfsMount[]; limits: ResourceLimits; labels: Record<string, string>; env: Record<string, string>; interactive?: true }`
  - `GateReason` in `src/controller/network-access/gate-container.ts`: `type GateReason = CreateReason | NetworkReason`
  - `GateInput` in `src/controller/network-access/gate-container.ts`: `type GateInput = { name: string; network: string; subnet: string; offset: number; image: string; rules: GateRules; labels: Record<string, string> }`
  - `createGate` in `src/controller/network-access/gate-container.ts`: `createGate(engine: HostEngine, input: GateInput): Promise<Outcome<true, GateReason>>`
  - `ensureOutNetwork` in `src/controller/network-access/gate-container.ts`: `ensureOutNetwork(engine: HostEngine, ids: IdSource): Promise<Outcome<true, NetworkReason>>`
  - `GATE_OFFSET` in `src/controller/network-access/gate-container.ts`: `const GATE_OFFSET = 2`
  - `MAIN_OFFSET` in `src/controller/network-access/gate-container.ts`: `const MAIN_OFFSET = 3`
  - `NEW_GATE_OFFSET` in `src/controller/network-access/gate-container.ts`: `const NEW_GATE_OFFSET = 4`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>` (M2-S1-T05)
  - `startContainer` in `src/controller/containers/create-container.ts`: `startContainer(engine: HostEngine, name: string): Promise<Outcome<true, HostEngineRefusal>>` (M2-S1-T05)
  - `CreateReason` in `src/controller/containers/create-container.ts`: `type CreateReason = SpecReason | HostEngineRefusal` (M2-S1-T05)
  - `createNetwork` in `src/controller/network-access/workspace-network.ts`: `createNetwork(engine: HostEngine, ids: IdSource, input: { name: string; internal: boolean; labels: (subnet: string) => Record<string, string> }): Promise<Outcome<{ name: string; subnet: string }, NetworkReason>>` (M2-S3-T01b)
  - `addressAt` in `src/controller/network-access/workspace-network.ts`: `addressAt(subnet: string, offset: number): string` (M2-S3-T01b)
  - `OUT_NETWORK` in `src/controller/data-model/object-names.ts`: `const OUT_NETWORK = "mindhead-out"` (M2-S1-T08)
  - `workspaceLabels` in `src/controller/data-model/object-labels.ts`: `workspaceLabels(input: { workspaceId: string; projectId: string; role?: "workspace" | "engine" | "egress" | "helper" }): Record<string, string>` (M2-S1-T08)
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel` (M2-S1-T10)
  - `auditReport` in `src/controller/containers/audit-report.ts`: `auditReport(role: ContainerRole, report: EngineReport): AuditCheck[]` (M2-S2-T01)
  - `readAuditReport` in `src/controller/containers/audit-report.ts`: `readAuditReport(engine: HostEngine, name: string): Promise<Outcome<{ report: EngineReport; raw: unknown }, "absent" | "bad_report">>` (M2-S2-T01)

**Goal.** The gate has offset 2 on the workspace network and a second connection to `mindhead-out` before it starts.

**Steps**

1. In `container-spec.ts`, extend `network` and render `--network <name> --ip <address>` for the kind `network`. An address that is not an IPv4 address, or a name that is not a container name, gives `failure("bad_network", ...)`. Add `env` and render `--env <k>=<v>`. All earlier callers give `env: {}`.
2. In `gate-container.ts`, export the three offsets with the comments `// EGR-6`, `// EGR-6` and `// EGR-49`. Create `src/shared/gate-rules.ts` with `GateRules`.
3. Export `ensureOutNetwork`. If `OUT_NETWORK` is absent, make it with `createNetwork`, `internal: false` and the labels `mindhead.managed` = `1`, `mindhead.role` = `egress` and `mindhead.subnet`. After `name_in_use`, read it again: a second controller can make it at the same time, and a network that is there is a `success`.
4. Export `createGate`. Its sequence is `createContainer` with the role `egress` at `addressAt(subnet, offset)`, `network connect mindhead-out <name>` with `engine.change`, and `startContainer`. If a step does not succeed, return its result and do not start the gate.
5. The command is `tini -- /opt/mindhead/bin/mindhead gate`. `env` has `MINDHEAD_GATE_SUBNET` = the subnet and `MINDHEAD_GATE_RULES` = the rules as JSON text.
6. The gate has the limits of 128 processes and 256 MiB, one `tmpfs` at `/tmp`, no volume, and the labels of the input.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-7: the gate has its two networks before it starts` | `src/controller/network-access/gate-container.test.ts` | With `makeObjectModel`, the `change` calls start with `create`, `network connect mindhead-out g` and `start g`. With `fault("network connect", ...)` of a `failure` and of an `unknown`, the result has the same kind, and `calls` has no `start`. |
| `EGR-6: the gate and the main container have their offsets` | same | `addressAt("10.213.7.16/28", ...)` for the three constants gives `10.213.7.18`, `10.213.7.19` and `10.213.7.20`. `create` of `createGate` with `GATE_OFFSET` has `--ip 10.213.7.18`. |
| `EGR-6: a network address that is not valid makes no container` | `src/controller/containers/container-spec.test.ts` | `10.213.7`, `10.213.7.300` and `::1` give `bad_network`. `10.213.7.19` gives `--network n --ip 10.213.7.19`. |
| `EGR-6 EGR-7 EGR-8: a container reaches the proxy and nothing else` | `tests/e2e/network.test.ts` | From a container at offset 3 of the network, with `<address>` for the gate at offset 2: `curl --proxytunnel --proxy http://<address>:3128 http://example.org/` prints an error with `403`. `curl` to port 3128 at the address of the gate on `mindhead-out` has exit code 7. `NetworkSettings.Networks` of the gate has the two names, and each check of `auditReport("egress", report)` is `ok`. |

**Acceptance**

```sh
bun test src/controller/network-access/gate-container.test.ts
bun test src/controller/containers/container-spec.test.ts
bun test tests/e2e/network.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `8 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `createGate` has no path that starts a gate with only one network.
- [ ] The gate passes `auditReport("egress", report)`.

**Common mistakes.** `src/shared/gate-rules.ts` is a new file of this card. The supervisor cannot import from `src/controller/`.

### M2-S3-T04 Match names and ports against the allowlist

- Size: medium
- Depends on: M2-S3-T03
- Implements: EGR-15, EGR-16, EGR-17, EGR-18, EGR-19, EGR-20
- Read: docs/specs/isolation/network-access.md section 4 "Name and port checks", section 6 the table "Rules"
- Files: change `src/shared/gate-rules.ts`; create `src/shared/gate-rules.test.ts`
- Gives:
  - `AllowRule` in `src/shared/gate-rules.ts`: `type AllowRule = { name: string; wildcard: boolean; port: number | undefined }`
  - `parseRule` in `src/shared/gate-rules.ts`: `parseRule(text: string): Outcome<AllowRule, "bad_rule">`
  - `normalizeName` in `src/shared/gate-rules.ts`: `normalizeName(name: string): string`
  - `permitsAllowlist` in `src/shared/gate-rules.ts`: `permitsAllowlist(allow: string[], name: string, port: number): boolean`
- Uses: none

**Goal.** A pure function decides if one rule permits a name and a port.

**Steps**

1. In `gate-rules.ts`, export `parseRule`. The form is `<name>` or `*.<name>`, with `:<port>` or without it. An empty name, `*` alone, `*` at a different place, a port outside 1 to 65535, a white space and a second colon give `failure("bad_rule", ...)`.
2. Export `normalizeName`: small letters, and without one final dot. `example.org..` keeps one dot and thus matches nothing. `parseRule` uses it for the name of the rule.
3. Export `matchesRule(rule: AllowRule, name: string, port: number): boolean`. Without a wildcard, the full name must be equal. With `*.example.org`, the name must end with `.example.org` and have at least one character before it.
4. Without a port in the rule, only 80 and 443 match. With a port, only that port matches.
5. Export `permitsAllowlist`. It is `true` if one rule matches. A rule that does not parse permits nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-15 EGR-16 EGR-17 EGR-18 EGR-19 EGR-20: the table of the specification` | `src/shared/gate-rules.test.ts` | With the rules `example.org`, `*.example.org` and `api.example.org:8443`, the test has one row for each row of the table "Rules" in section 6 of the specification, and `permitsAllowlist` gives the decision of the row. `EXAMPLE.org.` with port 443 is permitted. |
| `EGR-17 EGR-18: one rule alone` | same | Only `example.org`: `a.example.org:80` is refused. Only `*.example.org`: `example.org:80` is refused, `badexample.org:80` is refused. |
| `EGR-20: a rule with a port permits only that port` | same | Only `api.example.org:8443`: ports 443 and 8444, and `a.api.example.org:8443`, are refused. |
| `EGR-15: a damaged rule permits nothing` | same | `*`, `*.`, `a b`, `x:0`, `x:70000`, `x:1:2` and an empty text give `bad_rule`. A list with each one alone, and an empty list, permit neither `x:80` nor `a.x:443`. |

**Acceptance**

```sh
bun test src/shared/gate-rules.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The matching has no regular expression from the text of a rule.

### M2-S3-T05 Permit the public ports

- Size: small
- Depends on: M2-S3-T04
- Implements: EGR-12, EGR-13
- Read: docs/specs/isolation/network-access.md section 5 "Destination rules", the public port table
- Files: change `src/shared/gate-rules.ts`; change `src/shared/gate-rules.test.ts`
- Gives:
  - `decideDestination` in `src/shared/gate-rules.ts`: `decideDestination(rules: GateRules, name: string, port: number): { permitted: true } | { permitted: false; reason: "port" | "no_rule" }`
- Uses:
  - `GateRules` in `src/shared/gate-rules.ts`: `type GateRules = { mode: "public" } | { mode: "allowlist"; allow: string[] }` (M2-S3-T03)
  - `permitsAllowlist` in `src/shared/gate-rules.ts`: `permitsAllowlist(allow: string[], name: string, port: number): boolean` (M2-S3-T04)

**Goal.** One function gives the decision of the name and port check for each mode.

**Steps**

1. In `gate-rules.ts`, export `isPublicPort(port: number): boolean`. It is `true` only for the integers 22, 80, 443 and 1024 to 65535.
2. Export `decideDestination`. The mode `public` uses `isPublicPort` and gives the reason `port`. The mode `allowlist` uses `permitsAllowlist` and gives the reason `no_rule`.
3. In the two modes, a port that is not an integer from 1 to 65535 gives the reason `port`.
4. Use `switch (rules.mode)` with `default: return assertNever(rules)`. There is no mode `open`: a workspace in that mode has no gate.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-12 EGR-13: each port from 1 to 65535 for two names` | `src/shared/gate-rules.test.ts` | In the mode `public`, only the ports of the table are permitted, for `example.org` and for `a.test`. |
| `EGR-13: a port that is not a number in the range is refused` | same | 0, 65536, -1, 1.5 and `NaN` give `{ permitted: false, reason: "port" }` in the two modes. |

**Acceptance**

```sh
bun test src/shared/gate-rules.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `GateRules` has exactly two modes.

### M2-S3-T06 Check IPv4 addresses

- Size: medium
- Depends on: M2-S3-T05
- Implements: EGR-27, EGR-28, EGR-32
- Read: docs/specs/isolation/network-access.md section 4 "Address checks", section 5 "Address rules" with the IPv4 exclusion table
- Files: create `src/supervisor/gate/addresses.ts`; create `src/supervisor/gate/addresses.test.ts`
- Gives:
  - `isPublicIpv4` in `src/supervisor/gate/addresses.ts`: `isPublicIpv4(address: number): boolean`
  - `checkAddress` in `src/supervisor/gate/addresses.ts`: `checkAddress(text: string): { ok: true } | { ok: false; reason: "private" | "invalid" }`
- Uses: none

**Goal.** A pure function decides if the proxy can connect to an IPv4 address.

**Steps**

1. In `addresses.ts`, export `parseIpv4(text: string): number | undefined`. It accepts only four decimal parts from 0 to 255 without a leading zero. `010.0.0.1`, `10.1`, `0x7f.0.0.1` and `999.0.0.1` give `undefined`.
2. Write the constant `IPV4_EXCLUSION` with the 13 ranges of the IPv4 exclusion table of section 5 and the comment `// EGR-27`.
3. Export `isPublicIpv4`: `false` for each address in an excluded range. Compare unsigned numbers (`>>> 0`).
4. Export `checkAddress`. An IPv4 address that is not public gives the reason `private`. A text that is not an address gives `invalid`. IPv6 gives `invalid` until M2-S3-T07.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-27: the first and the last address of each range are refused` | `src/supervisor/gate/addresses.test.ts` | The test has its own list of the 13 ranges. The two boundaries of each one, and `169.254.169.254`, give `{ ok: false, reason: "private" }`. |
| `EGR-28: the addresses adjacent to a range are accepted` | same | `9.255.255.255`, `11.0.0.0`, `172.15.255.255`, `172.32.0.0`, `192.167.255.255`, `192.169.0.0` and the next address outside all ranges for each other boundary give `{ ok: true }`. |
| `EGR-32: an invalid address is refused` | same | `999.0.0.1`, an empty text, `10.1`, `0x7f.0.0.1` and `010.0.0.1` give `invalid`. |

**Acceptance**

```sh
bun test src/supervisor/gate/addresses.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The code has no library for address ranges and no text comparison of an address.

**Common mistakes.** JavaScript bit operations give negative numbers. Without `>>> 0`, `224.0.0.0/3` does not match.

### M2-S3-T07 Check IPv6 addresses

- Size: medium
- Depends on: M2-S3-T06
- Implements: EGR-29, EGR-30, EGR-31, EGR-47, EGR-48
- Read: docs/specs/isolation/network-access.md section 4 "Address checks"
- Files: change `src/supervisor/gate/addresses.ts`; change `src/supervisor/gate/addresses.test.ts`
- Gives: none
- Uses:
  - `checkAddress` in `src/supervisor/gate/addresses.ts`: `checkAddress(text: string): { ok: true } | { ok: false; reason: "private" | "invalid" }` (M2-S3-T06)
  - `isPublicIpv4` in `src/supervisor/gate/addresses.ts`: `isPublicIpv4(address: number): boolean` (M2-S3-T06)

**Goal.** Each text form of an IPv6 address becomes one number, and the check uses only this number.

**Steps**

1. In `addresses.ts`, export `parseIpv6(text: string): bigint | undefined`. It accepts 1 to 4 hexadecimal digits for each group, one `::`, and an IPv4 address in the last 32 bits. It refuses a second `::`, nine groups, an empty group and a zone such as `%eth0`.
2. In `checkAddress`, for an IPv6 number: if the upper 96 bits are those of `::ffff:0:0/96`, apply `isPublicIpv4` to the last 32 bits.
3. Else refuse each number that is not in `2000::/3`. Then refuse the ranges of the constant `IPV6_EXCLUSION` (`2001::/23`, `2001:db8::/32`, `2002::/16`, `3fff::/20`) with the comment `// EGR-31`.
4. Accept the other numbers. Return the reason `private` for each refused range and `invalid` for a text that does not parse.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-47: equal addresses in different forms have one number` | `src/supervisor/gate/addresses.test.ts` | `parseIpv6` gives one equal number for `2001:db8::1`, `2001:0DB8:0:0::1` and `2001:0db8:0000:0000:0000:0000:0000:0001`, and `checkAddress` gives `private` for each. `1::2::3`, `1:2:3:4:5:6:7:8:9` and `fe80::1%eth0` give `invalid`. |
| `EGR-29: mapped addresses get the IPv4 decision` | same | `::ffff:10.0.0.1` and `::ffff:a00:1` give `private`. `::ffff:11.0.0.1` and `::ffff:b00:1` give `{ ok: true }`. The boundaries of the 13 IPv4 ranges give the same decision with and without the prefix `::ffff:`. |
| `EGR-30: ranges outside 2000::/3 are refused` | same | `::`, `::1`, `2::1`, `fc00::1`, `fe80::1`, `ff02::1`, `64:ff9b::a00:1` and `4000::1` give `private`. |
| `EGR-31 EGR-48: the boundaries of each excluded range` | same | The two boundaries of the four ranges are refused. `2001:200::1`, `2001:db80::1`, `2001:db9::1`, `2003::1` and `3fff:1000::1` are accepted. |

**Acceptance**

```sh
bun test src/supervisor/gate/addresses.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `checkAddress` compares no text after the parse.

### M2-S3-T08 Resolve one time and connect to a checked address

- Size: medium
- Depends on: M2-S3-T07
- Implements: EGR-21, EGR-22, EGR-23, EGR-24, EGR-25, EGR-26
- Read: docs/specs/isolation/network-access.md section 4 "Address checks" and "HTTP and tunnels"
- Files: create `src/supervisor/gate/proxy.ts`; create `src/supervisor/gate/proxy.test.ts`; change `src/supervisor/gate/gate-main.ts`; change `src/supervisor/gate/gate-main.test.ts`
- Gives:
  - `GateLogLine` in `src/supervisor/gate/proxy.ts`: `type GateLogLine = { time: number; destination: string; reason: "port" | "no_rule" | "private" | "invalid" }`
  - `ProxyServer` in `src/supervisor/gate/proxy.ts`: `type ProxyServer = { listen(address: string, port: number): Promise<Outcome<{ port: number }, "address_in_use">>; close(): Promise<void> }`
  - `startProxy` in `src/supervisor/gate/proxy.ts`: `startProxy(deps: { rules: GateRules; resolve: (name: string) => Promise<Outcome<string[]>>; connect: (address: string, port: number) => Promise<Outcome<Socket>>; log: (line: GateLogLine) => void; clock: Clock }): ProxyServer`
- Uses:
  - `GateRules` in `src/shared/gate-rules.ts`: `type GateRules = { mode: "public" } | { mode: "allowlist"; allow: string[] }` (M2-S3-T03)
  - `decideDestination` in `src/shared/gate-rules.ts`: `decideDestination(rules: GateRules, name: string, port: number): { permitted: true } | { permitted: false; reason: "port" | "no_rule" }` (M2-S3-T05)
  - `checkAddress` in `src/supervisor/gate/addresses.ts`: `checkAddress(text: string): { ok: true } | { ok: false; reason: "private" | "invalid" }` (M2-S3-T06)
  - `runGate` in `src/supervisor/gate/gate-main.ts`: `runGate(env: Record<string, string | undefined>, deps: GateDeps): Promise<number>` (M2-S3-T02)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)

**Goal.** The proxy connects only to an address that it checked, and a change in DNS cannot redirect it.

**Steps**

1. In `proxy.ts`, export `startProxy`. `Socket` is the type of `node:net`. The tests give their own `resolve` and `connect`. It reads a request head up to `HEAD_LIMIT_BYTES = 65536` and for at most `HEAD_LIMIT_MS = 30_000` (additions to the specification). Above a limit, answer `400` and close.
2. For `CONNECT <host>:<port>`, first call `decideDestination(rules, host, port)`. A refusal gives `403` without a call of `resolve`. Each other method gets `501` until M2-S4.
3. If the host is a numeric address, also in square brackets, call `checkAddress` without a call of `resolve`. Else call `resolve` one time.
4. Take the first address of the answer for which `checkAddress` is ok, and call `connect` with this address and not with the name. Do not call `resolve` again. If no address passes, answer `403` with the reason of the first address, or `private` for an empty answer.
5. If `resolve` or `connect` does not give `success` in `CONNECT_LIMIT_MS = 10_000` (addition to the specification), answer `502`. After a connection, answer `HTTP/1.1 200 Connection Established` and copy the bytes in both directions.
6. For each `403`, call `log` with `<host>:<port>` and the reason. Remove the control characters from the host with `stripControlCharacters(outsideText(host, "agent"))`.
7. In `gate-main.ts`, use `startProxy` in the place of the fixed `403`. `resolve` is `dns.promises.lookup(name, { all: true })`, `connect` is `net.connect`, and `log` writes one JSON line to standard output. A rule set that `GateRules` does not permit still returns 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-21: a refused destination causes no name resolution` | `src/supervisor/gate/proxy.test.ts` | Rules `{ mode: "allowlist", allow: ["example.org"] }`: `CONNECT other.org:443` and `example.org:25` get `403`, and `resolve` has no call. `example.org:443` gives one call. |
| `EGR-22 EGR-24: one lookup, and the connection goes to the first public address` | same | `resolve` gives `10.0.0.1`, `11.0.0.1`, `11.0.0.2` at the first call and `10.0.0.1` at a second one. There is one call, and `connect` gets `("11.0.0.1", 443)`. The client gets `200`, and bytes go in both directions. |
| `EGR-23: a numeric destination needs no lookup` | same | In the mode `public`: `127.0.0.1:80` and `[::1]:443` get `403`. `11.0.0.1:80` gives `connect("11.0.0.1", 80)`. `resolve` has no call. |
| `EGR-25: a name with only private addresses is refused` | same | The answers `["10.0.0.1", "fd00::1"]` and `[]` give `403`. A lookup with `failure` or `unknown` gives `502`. `connect` has no call. A `connect` that stays open gives `502` after `advance(10000)`. |
| `EGR-26: each refusal is in the log` | same | `CONNECT other.org:443` gives one entry `{ time, destination: "other.org:443", reason: "no_rule" }`, port 25 gives `port`, `127.0.0.1:80` gives `private`. The host `a<U+001B>b` has `ab` in `destination`. |
| `EGR-26: the gate program writes the refusal as one line` | `src/supervisor/gate/gate-main.test.ts` | `runGate` in a child process with the mode `public` and the subnet `127.0.0.0/8`: `CONNECT 127.0.0.1:80` gets `403`, and standard output has one JSON line with `destination` `127.0.0.1:80` and `reason` `private`. |

**Acceptance**

```sh
bun test src/supervisor/gate/proxy.test.ts
bun test src/supervisor/gate/gate-main.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `connect` gets only an address that `checkAddress` accepted.
- [ ] A failed lookup is not `403` and not a permitted connection.

**Out of scope.** `GET` and other methods, and the rules of the tunnel (M2-S4).

### M2-S3-T09 Collect the rules of a workspace from four sources

- Size: small
- Depends on: M2-S3-T05
- Implements: EGR-14
- Read: docs/specs/isolation/network-access.md section 5 "Destination rules", the list of four sources
- Files: create `src/controller/network-access/rule-sources.ts`; create `src/controller/network-access/rule-sources.test.ts`
- Gives:
  - `RuleSources` in `src/controller/network-access/rule-sources.ts`: `type RuleSources = { workspace: string[]; harness: string[]; logins: string[]; configuration: string[] }`
  - `gateRules` in `src/controller/network-access/rule-sources.ts`: `gateRules(mode: "public" | "allowlist", sources: RuleSources): Outcome<GateRules, "bad_rule">`
- Uses:
  - `GateRules` in `src/shared/gate-rules.ts`: `type GateRules = { mode: "public" } | { mode: "allowlist"; allow: string[] }` (M2-S3-T03)
  - `parseRule` in `src/shared/gate-rules.ts`: `parseRule(text: string): Outcome<AllowRule, "bad_rule">` (M2-S3-T04)
  - `normalizeName` in `src/shared/gate-rules.ts`: `normalizeName(name: string): string` (M2-S3-T04)

**Goal.** The gate of a workspace in the mode `allowlist` gets one list from the four sources.

**Steps**

1. In `rule-sources.ts`, export `RuleSources`. `configuration` is the value `allow` of the global settings. `harness` and `logins` are empty lists until M3-S6 and M3-S7: the caller gives them.
2. Export `gateRules`. For `public`, give `{ mode: "public" }`.
3. For `allowlist`, write each rule with `normalizeName` for its name, keep the port, and remove duplicates. The sequence is `workspace`, `harness`, `logins`, `configuration`.
4. If `parseRule` refuses one rule, return `failure("bad_rule", "<source>: <rule> is not a rule")`. The start then stops, and the person sees the rule.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-14: four sources give one list without duplicates` | `src/controller/network-access/rule-sources.test.ts` | `workspace: ["a.org", "x.org"]`, `harness: ["b.org", "X.org."]`, `logins: ["c.org:8443"]`, `configuration: ["*.d.org", "x.org"]` give `allow` `["a.org", "x.org", "b.org", "c.org:8443", "*.d.org"]`. `x.org` and `x.org:443` stay two rules. |
| `EGR-14: a damaged rule stops the start` | same | `*foo` in each source in turn gives `failure` `bad_rule`, for example with the message `harness: *foo is not a rule`. |

**Acceptance**

```sh
bun test src/controller/network-access/rule-sources.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `example.org` and `example.org:443` stay two rules: they do not permit the same ports.
- [ ] No rule goes away without a failure.

### M2-S3-T10 Make the network and the gate of a selected mode

- Size: medium
- Depends on: M2-S3-T08, M2-S3-T09
- Implements: EGR-10
- Secondary: EGR-7, EGR-11
- Read: docs/specs/isolation/network-access.md section 4 "Networks and routes"
- Files: create `src/controller/network-access/workspace-access.ts`; create `src/controller/network-access/workspace-access.test.ts`
- Gives:
  - `WorkspaceNetworkInput` in `src/controller/network-access/workspace-access.ts`: `type WorkspaceNetworkInput = { mode: "open" } | { mode: "public" | "allowlist"; rules: GateRules }`
  - `WorkspaceAccess` in `src/controller/network-access/workspace-access.ts`: `type WorkspaceAccess = { subnet: string; network: ContainerNetwork; variables: Record<string, string>; gate: AuditTarget | undefined }`
  - `ensureWorkspaceAccess` in `src/controller/network-access/workspace-access.ts`: `ensureWorkspaceAccess(engine: HostEngine, ids: IdSource, input: { workspaceId: string; projectId: string; helperImage: string; network: WorkspaceNetworkInput }): Promise<Outcome<WorkspaceAccess, GateReason>>`
  - `proxyVariables` in `src/controller/network-access/workspace-access.ts`: `proxyVariables(gateAddress: string | undefined): Record<string, string>`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `createNetwork` in `src/controller/network-access/workspace-network.ts`: `createNetwork(engine: HostEngine, ids: IdSource, input: { name: string; internal: boolean; labels: (subnet: string) => Record<string, string> }): Promise<Outcome<{ name: string; subnet: string }, NetworkReason>>` (M2-S3-T01b)
  - `networkLabels` in `src/controller/data-model/object-labels.ts`: `networkLabels(input: { workspaceId: string; projectId: string; subnet: string }): Record<string, string>` (M2-S3-T01b)
  - `ensureOutNetwork` in `src/controller/network-access/gate-container.ts`: `ensureOutNetwork(engine: HostEngine, ids: IdSource): Promise<Outcome<true, NetworkReason>>` (M2-S3-T03)
  - `createGate` in `src/controller/network-access/gate-container.ts`: `createGate(engine: HostEngine, input: GateInput): Promise<Outcome<true, GateReason>>` (M2-S3-T03)
  - `GATE_OFFSET` in `src/controller/network-access/gate-container.ts`: `const GATE_OFFSET = 2` (M2-S3-T03)
  - `MAIN_OFFSET` in `src/controller/network-access/gate-container.ts`: `const MAIN_OFFSET = 3` (M2-S3-T03)
  - `addressAt` in `src/controller/network-access/workspace-network.ts`: `addressAt(subnet: string, offset: number): string` (M2-S3-T01b)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `workspaceLabels` in `src/controller/data-model/object-labels.ts`: `workspaceLabels(input: { workspaceId: string; projectId: string; role?: "workspace" | "engine" | "egress" | "helper" }): Record<string, string>` (M2-S1-T08)
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel` (M2-S1-T10)

**Goal.** One function makes the network and the gate of the selected mode, and gives the address and the variables of the main container.

**Steps**

1. In `workspace-access.ts`, export `proxyVariables`. With an address, `HTTP_PROXY`, `HTTPS_PROXY`, `http_proxy` and `https_proxy` are `http://<address>:3128`, and `NO_PROXY` and `no_proxy` are `localhost,127.0.0.1,::1`. Without an address, it gives `{}`.
2. Export `ensureWorkspaceAccess`. It reads the network and the gate of `workspaceNames`. A gate or a network of an earlier start that is there, with the label of this workspace, goes away first: `stop` and `rm` of the gate, then `network rm`. M2-S4-T04 replaces this by the comparison and the reuse of the network. A different label gives `failure("name_in_use", ...)`.
3. Then make the network with `createNetwork` and `networkLabels`, `internal: true` for `public` and `allowlist`, `false` for `open`. For the two first modes, call `ensureOutNetwork` and `createGate` at `GATE_OFFSET` with the helper image and the labels of the role `egress`.
4. The result has the address at `MAIN_OFFSET` in `network`, and `proxyVariables` of the address at `GATE_OFFSET`. In the mode `open`, `gate` is `undefined` and `variables` is `{}`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-10 EGR-11: the variables name the gate or are absent` | `src/controller/network-access/workspace-access.test.ts` | `proxyVariables("10.213.7.18")` equals the six values with `http://10.213.7.18:3128` and `localhost,127.0.0.1,::1`. `proxyVariables(undefined)` equals `{}`. |
| `EGR-7 EGR-11: each mode makes its objects` | same | With `makeObjectModel`: `public` and `allowlist` give the changes `network create` (workspace, `--internal`), `network create` (`mindhead-out`), `create` (gate), `network connect` and `start`; `network` has the address at offset 3, and `gate.role` is `egress`. `open` gives one `network create` without `--internal`, no gate and no variables. |
| `EGR-7: a step without success ends the function` | same | A fault at each of the five changes in turn, as `failure` and as `unknown`: the result has the same kind, and no later change is in `calls`. A gate with a different `mindhead.workspace` gives `name_in_use` and no `rm`. |

**Acceptance**

```sh
bun test src/controller/network-access/workspace-access.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ensureWorkspaceAccess` gives no address for a main container if the gate did not start.
- [ ] No code sets `open` as a default value.

**Out of scope.** The call from the workspace start (M2-S3-T10b). The variables in the engine container (M2-S10).

### M2-S3-T10b Join the network to the workspace start

- Size: medium
- Depends on: M2-S3-T10
- Implements: EGR-11
- Secondary: EGR-6, EGR-7
- Read: docs/specs/isolation/network-access.md section 4 "Networks and routes"
- Files: change `src/controller/containers/workspace-objects.ts`; change `src/controller/containers/workspace-objects.test.ts`; change `src/controller/containers/main-container.ts`; change `src/controller/containers/seccomp-support.test.ts`; change `src/testing/workspace-target.ts`
- Gives:
  - `WorkspaceObjectsInput` in `src/controller/containers/workspace-objects.ts`: `type WorkspaceObjectsInput = { workspaceId: string; projectId: string; images: { workspace: string; helper: string }; discovery: DiscoveryData; limits: ResourceLimits; network: WorkspaceNetworkInput }`
  - `ObjectReason` in `src/controller/containers/workspace-objects.ts`: `type ObjectReason = CreateReason | VolumeReason | GateReason | "seccomp-absent"`
  - `createWorkspaceObjects` in `src/controller/containers/workspace-objects.ts`: `createWorkspaceObjects(engine: HostEngine, ids: IdSource, input: WorkspaceObjectsInput): Promise<Outcome<{ targets: AuditTarget[] }, ObjectReason>>`
  - `MainContainerInput` in `src/controller/containers/main-container.ts`: `type MainContainerInput = { workspaceId: string; projectId: string; image: string; limits: ResourceLimits; configLabel: Record<string, string>; network: ContainerNetwork; env: Record<string, string> }`
  - `TestChange` in `src/testing/workspace-target.ts`: `type TestChange = { remove?: string[]; add?: string[]; profile?: string; id?: string; projectId?: string; displayName?: string; network?: WorkspaceNetworkInput }`
  - `TestWorkspace` in `src/testing/workspace-target.ts`: `type TestWorkspace = { engine: HostEngine; id: string; name: string; images: { workspace: string; helper: string }; targets: AuditTarget[]; exec(argv: string[], user?: string): Promise<ProgramResult>; replace(): Promise<void>; cleanup(): Promise<void> }`
- Uses:
  - `ensureWorkspaceAccess` in `src/controller/network-access/workspace-access.ts`: `ensureWorkspaceAccess(engine: HostEngine, ids: IdSource, input: { workspaceId: string; projectId: string; helperImage: string; network: WorkspaceNetworkInput }): Promise<Outcome<WorkspaceAccess, GateReason>>` (M2-S3-T10)
  - `WorkspaceNetworkInput` in `src/controller/network-access/workspace-access.ts`: `type WorkspaceNetworkInput = { mode: "open" } | { mode: "public" | "allowlist"; rules: GateRules }` (M2-S3-T10)
  - `ContainerNetwork` in `src/controller/containers/container-spec.ts`: `type ContainerNetwork = { kind: "none" } | { kind: "network"; name: string; address: string }` (M2-S3-T03)
  - `AuditTarget` in `src/controller/containers/startup-sequence.ts`: `type AuditTarget = { name: string; role: ContainerRole }` (M2-S1-T14)
  - `mainContainerSpec` in `src/controller/containers/main-container.ts`: `mainContainerSpec(input: MainContainerInput): ContainerSpec` (M2-S1-T03)
  - `makeObjectModel` in `src/testing/object-model.ts`: `makeObjectModel(): ObjectModel` (M2-S1-T10)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>` (M2-S1-T05)

**Goal.** `createWorkspaceObjects` makes the network and the gate of the selected mode before the main container.

**Steps**

1. In `createWorkspaceObjects`, call `ensureWorkspaceAccess` after the volumes and before `createContainer`. A main container and a gate that run already, with the labels of this workspace, are still a `success` without a change. `targets` has the main container, and the gate if there is one.
2. Let `mainContainerSpec` take `network` and `env` from its input. `WorkspaceObjectsInput.network` has no default: an absent mode is a compile error.
3. In `makeTestWorkspace`, the default mode is `public`. With `remove`, `add` or `profile`, it makes no network and gives `{ kind: "none" }`, thus the earlier tests stay the same. `replace()` and `cleanup()` also remove the gate and the network.
4. In `workspace-objects.test.ts` and `seccomp-support.test.ts`, give the new arguments with the mode `public`. In the first file, correct the counts of the earlier tests: 4 `volume create`, 2 `network create`, 2 `create`, 1 `network connect`, 2 `start`, and 8 objects.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-6 EGR-7 EGR-11: the network and the gate come before the main container` | `src/controller/containers/workspace-objects.test.ts` | With `makeObjectModel` and the mode `public`: the `create` of the gate and `network connect` are before the `create` of the main container, which has `--ip` at offset 3 and the six `--env`. `targets` has the roles `workspace` and `egress`. With `open`: one `create`, no `--internal`, no `--env`, and one target. |
| `EGR-7: a network without a gate starts no main container` | same | A fault at `network create`, at `create --name mindhead-<id>-gate` and at `start mindhead-<id>-gate`, each as `failure` and as `unknown`: the result has the same kind, and there is no `create` of the main container. |

**Acceptance**

```sh
bun test src/controller/containers/workspace-objects.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `WorkspaceObjectsInput` has no default for `network`.
- [ ] The main container has the network `none` only in a test.

**Out of scope.** The end-to-end tests of the modes (M2-S3-T10c).

### M2-S3-T10c Show the routes of each network mode

- Size: medium
- Depends on: M2-S3-T10b
- Implements: EGR-2, EGR-9
- Secondary: EGR-10, EGR-11
- Read: docs/specs/isolation/network-access.md section 4 "Networks and routes"; docs/build/conventions.md section 6.4
- Files: change `src/testing/workspace-target.ts`; change `tests/e2e/startup-sequence.test.ts`; create `tests/e2e/network-modes.test.ts`
- Gives: none
- Uses:
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `TestWorkspace` in `src/testing/workspace-target.ts`: `type TestWorkspace = { engine: HostEngine; id: string; name: string; images: { workspace: string; helper: string }; targets: AuditTarget[]; exec(argv: string[], user?: string): Promise<ProgramResult>; replace(): Promise<void>; cleanup(): Promise<void> }` (M2-S3-T10b)
  - `startTestWorkspace` in `src/testing/workspace-target.ts`: `startTestWorkspace(target: E2eTarget, change?: TestChange, afterCreate?: (workspace: TestWorkspace) => Promise<void>): Promise<StartedWorkspace>` (M2-S2-T08)
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget): Promise<TestDestination>` (M2-S3-T01)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `addressAt` in `src/controller/network-access/workspace-network.ts`: `addressAt(subnet: string, offset: number): string` (M2-S3-T01b)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runStartup` in `src/controller/containers/startup-sequence.ts`: `runStartup(stages: StartupStages): Promise<Outcome<true, string>>` (M2-S1-T14)

**Goal.** On a real engine, programs of a workspace reach a destination only through the gate, and in the mode `open` directly.

**Steps**

1. In `startTestWorkspace`, the stage `create` gives `workspace.targets`. Thus the audit examines the main container and the gate.
2. In `tests/e2e/network-modes.test.ts`, start one `startTestDestination` in `beforeAll`. For a workspace with a gate, call its `attach(workspaceNames(id).gate)`, so that the gate has a route to the destination and its names.
3. The request through the gate is `curl --silent --show-error --max-time 20 --proxytunnel http://listed.test:443/`. The direct request is `curl --silent --show-error --noproxy '*' --connect-timeout 5 http://<address of the destination>/`.
4. For the refusals, use `curl --silent --show-error --proxytunnel --output /dev/null --write-out '%{http_connect}'`. Read the log of the gate with `logs <gate>` through `engine.read`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-9 EGR-10: programs of the workspace use the gate` | `tests/e2e/network-modes.test.ts` | In the mode `public`: `printenv` of the main container has the six values with the address at offset 2. The request through the gate prints `destination 443`, and `log()` of the destination has `443 GET / HTTP/1.1`. The direct request has the exit code 7. |
| `EGR-2 EGR-11: the mode open has a direct route and no gate` | same | In the mode `open`: `inspect` of `workspaceNames(id).gate` is absent, `printenv HTTP_PROXY` has exit code 1, and the direct request prints `destination 80`. |
| `EGR-9: the gate refuses the metadata address and the local network` | same | In the mode `public`, the requests to `169.254.169.254:80`, to the address at offset 1 of the workspace network with port 80, and to the main container of a second workspace with port 8080 print `403`. The log of the gate has three lines with the `reason` `private`. |
| `EGR-9: the audit examines the main container and the gate` | `tests/e2e/startup-sequence.test.ts` | `startTestWorkspace(target)` gives `success`, and `audits[0].containers` has the roles `workspace` and `egress`, each with `seccomp-profile` `ok`. |

**Acceptance**

```sh
bun test tests/e2e/network-modes.test.ts
bun test tests/e2e/startup-sequence.test.ts
bun run check
```

Expected: `3 pass`, `0 fail` on the target `podman@local`; `4 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] Each request that must fail has a second request that succeeds in the same test file.
- [ ] No test contacts a server outside this machine.

### M2-S3-T11 Accept the mode open only from a person

- Size: small
- Depends on: M2-S3-T10c
- Implements: EGR-45, EGR-46
- Read: docs/specs/controller/projects.md PRJ-51, PRJ-52 and table 3; docs/specs/isolation/network-access.md section 5 "Workspace network"
- Files: create `src/controller/network-access/network-mode.ts`; create `src/controller/network-access/network-mode.test.ts`
- Gives:
  - `NetworkMode` in `src/controller/network-access/network-mode.ts`: `type NetworkMode = "open" | "public" | "allowlist"`
  - `ModeChoice` in `src/controller/network-access/network-mode.ts`: `type ModeChoice = { mode: NetworkMode; selectedBy: "person" | "agent" | "default" }`
  - `selectNetworkMode` in `src/controller/network-access/network-mode.ts`: `selectNetworkMode(input: { workspace?: ModeChoice; project?: ModeChoice }): Outcome<NetworkMode, "open_not_selected">`
  - `offerAllowlist` in `src/controller/network-access/network-mode.ts`: `offerAllowlist(input: { harnessDomains: string[]; registry: string | undefined }): { mode: "allowlist"; destinations: string[] }`
- Uses:
  - `DEFAULT_GLOBAL_SETTINGS` in `src/shared/global-settings.ts`: `const DEFAULT_GLOBAL_SETTINGS: GlobalSettings` (M1-S5-T11)
  - `networkOffer` in `src/shared/project-view.ts`: `networkOffer(allowlist: readonly string[]): NetworkOffer[]` (M1-S5-T14)

**Goal.** No project and no agent gets open network access without the selection of a person, and each client gets the same offer.

**Steps**

1. In `network-mode.ts`, export `selectNetworkMode`. The value of the workspace comes before that of the project. Without a value, the mode is `public`.
2. `open` with a `selectedBy` other than `person` gives `failure("open_not_selected", "a person must select the network mode open")`. It does not become `public` silently.
3. Export `offerAllowlist`. `destinations` has the names of the harness, then the list `allow` of `DEFAULT_GLOBAL_SETTINGS` (table 3 of Projects), without duplicates. Do not write a second list.
4. If `registry` has a value, its host name takes the place of `registry.npmjs.org`. Add its port if it is not 80 or 443.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-45: open needs the selection of a person` | `src/controller/network-access/network-mode.test.ts` | No choice gives `public`. `open` from `agent` and from `default` gives `open_not_selected`. `open` from `person` for the project gives `open`; with `public` for the workspace as well, it gives `public`. |
| `EGR-46: the offer has the harness and the registry destinations` | same | With `harnessDomains: ["api.h.example", "pypi.org"]`: `destinations` has `api.h.example` first, each name of `allow` one time, and no other name. With the registry `https://npm.shop.example:8443/x`, it has `npm.shop.example:8443` and not `registry.npmjs.org`. The entry of `networkOffer(destinations)` with the mode `allowlist` has these `destinations`. |

**Acceptance**

```sh
bun test src/controller/network-access/network-mode.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `network-mode.ts` has no name of a registry except `registry.npmjs.org`.
- [ ] `open` never comes from an absent value.

**Out of scope.** The question in the command line and in the window (table Carried).

### M2-S3-T12 Add the demonstration of the sprint

- Size: medium
- Depends on: M2-S3-T11
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s3.ts`
- Gives: none
- Uses:
  - `startTestWorkspace` in `src/testing/workspace-target.ts`: `startTestWorkspace(target: E2eTarget, change?: TestChange, afterCreate?: (workspace: TestWorkspace) => Promise<void>): Promise<StartedWorkspace>` (M2-S2-T08)
  - `startTestDestination` in `src/testing/test-destination.ts`: `startTestDestination(target: E2eTarget): Promise<TestDestination>` (M2-S3-T01)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `selectNetworkMode` in `src/controller/network-access/network-mode.ts`: `selectNetworkMode(input: { workspace?: ModeChoice; project?: ModeChoice }): Outcome<NetworkMode, "open_not_selected">` (M2-S3-T11)

**Goal.** One script shows what a workspace can and cannot reach in each mode.

**Steps**

1. Create the script. It makes an `E2eTarget` value in the same way as the script "scripts/dev/demo-m2-s1.ts", and one `startTestDestination`. Remove all objects in a `finally` part.
2. Step 1: call `startTestWorkspace` with the mode `public`. Print its subnet, the address of the gate, and one line for each of the two audited containers. Attach the gate to the destination.
3. Step 2: print the results of `curl --proxytunnel` to `listed.test:443`, `listed.test:25` and `169.254.169.254:80`. They must be `destination 443`, `403` and `403`.
4. Step 3: print the exit code of `curl --noproxy '*' --connect-timeout 5` to the address of the destination. It must be 7.
5. Step 4: start a workspace with the mode `allowlist` and `allow: ["listed.test"]`, and attach its gate. Print the results for `listed.test:443` (`destination 443`) and `unlisted.test:443` (`403`).
6. Step 5: start a workspace with the mode `open`. The direct request must print `destination 80`. Then print the message of `selectNetworkMode` for `open` from `agent`.
7. Step 6: print the log lines of the two gates. There must be 3 lines with a `reason`.
8. Print `STEP <n> OK: <text>` after each step and `M2-S3 DEMO PASSED` as the last line. Exit with 1 at the first step with a different result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s3.ts
podman network ls --filter label=mindhead.workspace -q | wc -l
bun run check
```

Expected: six lines `STEP 1 OK` to `STEP 6 OK`, the last line `M2-S3 DEMO PASSED`; `0`; exit code 0.

**Done when**
- [ ] The script contacts no server outside this machine.
- [ ] No network with the label `mindhead.workspace` stays after the script.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| EGR-5 | The network of a real Docker engine has the mode `isolated`. The unit test shows the option. | M3-S14 |
| EGR-9 | The proxy variables in the engine container. | M2-S10 |
| EGR-10 | The exclusions in the engine container. | M2-S10 |
| EGR-14 | The domains of a real harness and the hosts of a real login in the list. | M3-S7 |
| EGR-46 | The command line offers the mode `allowlist` when a person makes a project. | M3-S15 |
| EGR-46 | The window offers the mode `allowlist` when a person makes a project. | M4-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S3
```

Expected: Each of the three commands exits with 0. The trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s3.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. In step 2, only the port 443 succeeds. Step 3 fails to connect. In step 4, only `listed.test` succeeds. The last line is `M2-S3 DEMO PASSED`.
