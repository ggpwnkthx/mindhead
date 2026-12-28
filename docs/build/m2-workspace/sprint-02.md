# M2-S2 Audit

Milestone: M2 workspace
Sprint: M2-S2
Depends on: M2-S1
Requirements: ISO 25-39, 41-42; TST 12
Specifications: docs/specs/isolation/containers.md, docs/specs/quality/testing.md
Tasks: 10
New dependencies: none

## Goal

The controller audits each container of a new workspace: what the engine reports, what the kernel applies, and which seccomp profile is in effect.
A container with one weaker setting does not pass, and an audit without data does not pass.
The supervisor does not exist before M2-S5. Until then, a stand-in reads the kernel status of process 1 through an engine command.

## Prerequisites

```sh
bun run check
bun test tests/e2e/startup-sequence.test.ts
bun scripts/dev/demo-m2-s1.ts
```

Expected: exit code 0; `0 fail`; the last line `M2-S1 DEMO PASSED`.

## Deliveries

- D1: The audit reads the engine report and refuses a container whose settings differ from the settings of its role (M2-S2-T01 to M2-S2-T05).
- D2: The kernel checks run on a new report from inside the main container, with the limit of 10 seconds (M2-S2-T06, M2-S2-T07).
- D3: An audit whose data is not known fails, and the startup sequence does not continue (M2-S2-T07, M2-S2-T08).
- D4: An end-to-end test shows that a workspace process has no capabilities and cannot write to system files (M2-S2-T09).
- D5: `bun scripts/dev/demo-m2-s2.ts` shows one accepted workspace and the refusal of each weaker container (M2-S2-T10).

## Tasks

### M2-S2-T01 Audit the user and the privileged mode

- Size: medium
- Depends on: none
- Implements: ISO-25, ISO-26
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence"
- Files: create `src/controller/containers/audit-report.ts`; create `src/controller/containers/audit-report.test.ts`; create `src/testing/engine-reports.ts`; create `tests/e2e/audit.test.ts`
- Gives:
  - `AuditCheck` in `src/controller/containers/audit-report.ts`: `type AuditCheck = { id: string; requirement: string; state: "ok" | "fail" | "not_known"; found: string }`
  - `EngineReport` in `src/controller/containers/audit-report.ts`: `type EngineReport = z.infer<typeof engineReportSchema>`
  - `parseReport` in `src/controller/containers/audit-report.ts`: `parseReport(raw: unknown): Outcome<EngineReport, "bad_report">`
  - `auditReport` in `src/controller/containers/audit-report.ts`: `auditReport(role: ContainerRole, report: EngineReport): AuditCheck[]`
  - `readAuditReport` in `src/controller/containers/audit-report.ts`: `readAuditReport(engine: HostEngine, name: string): Promise<Outcome<{ report: EngineReport; raw: unknown }, "absent" | "bad_report">>`
  - `goodReport` in `src/testing/engine-reports.ts`: `goodReport(role: ContainerRole, engine: "podman" | "docker"): Record<string, unknown>`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `ContainerRole` in `src/controller/containers/container-spec.ts`: `type ContainerRole = "workspace" | "egress" | "engine" | "helper" | "room"` (M2-S1-T02)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `TestChange` in `src/testing/workspace-target.ts`: `type TestChange = { remove?: string[]; add?: string[]; profile?: string; id?: string; projectId?: string; displayName?: string }` (M2-S1-T08)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** A function reads the engine report of a real container and gives a list of checks. The first two checks work.

**Steps**

1. In `audit-report.ts`, export `AuditCheck`. `requirement` is the identifier, for example `ISO-25`. `found` is the value that the report has, as text, for a person. An absent field gives `found` = `absent`.
2. Export `parseReport` with the `zod` schema `engineReportSchema`. It reads `Name`, `Config.User` and `HostConfig.Privileged`. Later cards add fields. An absent `HostConfig` or `Config` gives `failure("bad_report", ...)`. An absent single field stays `undefined`, and other fields have no effect.
3. Export `auditReport`. The check `privileged` (ISO-25) is `ok` only if `Privileged === false`. The check `user` (ISO-26) is `ok` only if `User === "59000:59000"`. Each other value and an absent field give `fail`.
4. Export `readAuditReport`. It calls `engine.inspect("container", name)`. Absent gives `failure("absent", "<name>: the engine has no such container")`. An `unknown` read stays `unknown`.
5. In `engine-reports.ts`, export `goodReport`. Record the Podman report of a real main container of M2-S1 and keep only the fields that a check reads; write the Docker form by hand with the same fields. Each later card adds its fields. Each call returns a new copy.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-25: only the value false for Privileged passes` | `src/controller/containers/audit-report.test.ts` | `goodReport` for the roles `workspace`, `egress`, `engine` and `helper` and for the two engines gives `ok` for `privileged`. The values `true` and `"false"` and an absent field give `fail`; for the absent field, `found` is `absent`. |
| `ISO-26: only the user 59000:59000 passes` | same | `0:0`, an empty text, `59000` and an absent field give `fail` for `user`. A report without `HostConfig` gives `failure` `bad_report`. |
| `ISO-25 ISO-26: the audit sees a weaker container on the engine` | `tests/e2e/audit.test.ts` | For the container of `makeTestWorkspace(target)`, `privileged` and `user` are `ok`. With `add: ["--privileged"]`, `privileged` is `fail`. With `remove: ["--user"]`, `user` is `fail`. |

**Acceptance**

```sh
bun test src/controller/containers/audit-report.test.ts
bun test tests/e2e/audit.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] Each check compares with the one good value. No check looks for a list of bad values.
- [ ] A report that the schema cannot read is a failure, not an empty list of checks.

**Common mistakes.** `!report.Privileged` also passes for an absent field. Compare with `=== false`.

### M2-S2-T02 Audit the capabilities

- Size: medium
- Depends on: M2-S2-T01
- Implements: ISO-27, ISO-28
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence"; docs/specs/isolation/nested-engine.md NST-20, NST-22
- Files: change `src/controller/containers/audit-report.ts`; change `src/controller/containers/audit-report.test.ts`; change `src/testing/engine-reports.ts`; change `tests/e2e/audit.test.ts`
- Gives: none
- Uses:
  - `auditReport` in `src/controller/containers/audit-report.ts`: `auditReport(role: ContainerRole, report: EngineReport): AuditCheck[]` (M2-S2-T01)
  - `parseReport` in `src/controller/containers/audit-report.ts`: `parseReport(raw: unknown): Outcome<EngineReport, "bad_report">` (M2-S2-T01)
  - `goodReport` in `src/testing/engine-reports.ts`: `goodReport(role: ContainerRole, engine: "podman" | "docker"): Record<string, unknown>` (M2-S2-T01)
  - `readAuditReport` in `src/controller/containers/audit-report.ts`: `readAuditReport(engine: HostEngine, name: string): Promise<Outcome<{ report: EngineReport; raw: unknown }, "absent" | "bad_report">>` (M2-S2-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)

**Goal.** A container with one capability that its role does not permit does not pass.

**Steps**

1. Add `HostConfig.CapAdd`, `HostConfig.CapDrop` and `BoundingCaps` to the schema. Keep the difference between an absent key and the value `null`: use `"BoundingCaps" in raw`.
2. Podman gives `BoundingCaps: null` for an empty bounding set. Its `CapDrop` then has the names of the default capabilities and not `ALL`. Thus a key that is there with `null` or `[]` means an empty set.
3. Write each name in capital letters and without the prefix `CAP_` before the comparison. The permitted names are `SETUID` and `SETGID` for the role `engine`, and none for each other role.
4. In `auditReport`, add the check `capabilities` (ISO-27). It is `ok` only if each name in `CapAdd` and `BoundingCaps` is permitted, and either the key `BoundingCaps` is there or `CapDrop` contains `ALL` (ISO-28).
5. A value of one of the three fields that is not a list of texts and not `null` gives `fail` for `capabilities`, not `bad_report`.
6. Add the three fields to `goodReport`: `BoundingCaps: null` for Podman; no `BoundingCaps` and `CapDrop: ["ALL"]` for Docker.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-27: an added capability is refused for each role` | `src/controller/containers/audit-report.test.ts` | `SYS_ADMIN` and `CAP_SYS_ADMIN` in `CapAdd` and then in `BoundingCaps` give `fail` for each role. `CAP_SETUID` in `CapAdd` gives `ok` for `engine` and `fail` for `workspace`. |
| `ISO-28: without BoundingCaps the report must have ALL in CapDrop` | same | Without the key `BoundingCaps`: `CapDrop: ["ALL"]` gives `ok`; `["CHOWN"]`, `null` and an absent `CapDrop` give `fail`. With `BoundingCaps: null` and `CapDrop: ["CAP_CHOWN"]` the check is `ok`. |
| `ISO-27 ISO-28: the audit sees capabilities on the engine` | `tests/e2e/audit.test.ts` | With `remove: ["--cap-drop"]`, and then with `add: ["--cap-add", "SYS_ADMIN"]`, `capabilities` is `fail`. Without a change it is `ok`. |

**Acceptance**

```sh
bun test src/controller/containers/audit-report.test.ts
bun test tests/e2e/audit.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] An absent key `BoundingCaps` and the value `null` have different results in the code.

**Common mistakes.** Do not require `ALL` in `CapDrop` on Podman. The report of a correct container does not have it.

### M2-S2-T03 Audit new privileges, the root and the devices

- Size: medium
- Depends on: M2-S2-T02
- Implements: ISO-29, ISO-33, ISO-34
- Read: docs/specs/isolation/nested-engine.md NST-23, NST-24
- Files: change `src/controller/containers/audit-report.ts`; change `src/controller/containers/audit-report.test.ts`; change `src/testing/engine-reports.ts`; change `tests/e2e/audit.test.ts`
- Gives: none
- Uses:
  - `auditReport` in `src/controller/containers/audit-report.ts`: `auditReport(role: ContainerRole, report: EngineReport): AuditCheck[]` (M2-S2-T01)
  - `parseReport` in `src/controller/containers/audit-report.ts`: `parseReport(raw: unknown): Outcome<EngineReport, "bad_report">` (M2-S2-T01)
  - `goodReport` in `src/testing/engine-reports.ts`: `goodReport(role: ContainerRole, engine: "podman" | "docker"): Record<string, unknown>` (M2-S2-T01)
  - `readAuditReport` in `src/controller/containers/audit-report.ts`: `readAuditReport(engine: HostEngine, name: string): Promise<Outcome<{ report: EngineReport; raw: unknown }, "absent" | "bad_report">>` (M2-S2-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)

**Goal.** Three more checks compare the report with the settings of the role.

**Steps**

1. Add `HostConfig.SecurityOpt`, `HostConfig.ReadonlyRootfs` and `HostConfig.Devices` to the schema of `parseReport` and to `goodReport`.
2. In `auditReport`, add the check `no-new-privileges` (ISO-29). It is `ok` if `SecurityOpt` has the exact text `no-new-privileges`, `no-new-privileges:true` or `no-new-privileges=true`. For the role `engine`, the list of checks does not have it.
3. Add the check `read-only-root` (ISO-33). It is `ok` only if `ReadonlyRootfs === true`.
4. Add the check `devices` (ISO-34). It is `ok` if `Devices` is `null` or `[]`. An absent field gives `fail`. For the role `engine`, it is `ok` if each `PathOnHost` is `/dev/net/tun` or `/dev/fuse`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-29: no-new-privileges is necessary for the main container and the gate` | `src/controller/containers/audit-report.test.ts` | Without the entry, with `no-new-privileges:false`, and with an absent list, `no-new-privileges` is `fail` for `workspace` and `egress`. For `engine`, no check has this `id`. |
| `ISO-33: only the value true for ReadonlyRootfs passes` | same | `false`, `null` and an absent field give `fail` for `read-only-root`. |
| `ISO-34: a device is refused for the main container and the gate` | same | One entry with `PathOnHost` `/dev/fuse` gives `fail` for `workspace` and `egress`. For `engine`, `/dev/net/tun` and `/dev/fuse` give `ok`, and `/dev/kvm` gives `fail`. |
| `ISO-29 ISO-33 ISO-34: the audit sees the three weaker containers on the engine` | `tests/e2e/audit.test.ts` | `remove: ["--security-opt no-new-privileges"]` gives `fail` for `no-new-privileges`, `remove: ["--read-only"]` for `read-only-root`, and `add: ["--device", "/dev/null:/dev/test"]` for `devices`. Without a change, the three are `ok`. |

**Acceptance**

```sh
bun test src/controller/containers/audit-report.test.ts
bun test tests/e2e/audit.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `no-new-privileges:false` does not pass.

### M2-S2-T04 Audit the mounts

- Size: medium
- Depends on: M2-S2-T03
- Implements: ISO-30, ISO-31
- Read: docs/specs/isolation/containers.md section 4 "Files and limits"
- Files: change `src/controller/containers/audit-report.ts`; change `src/controller/containers/audit-report.test.ts`; change `src/testing/engine-reports.ts`; change `tests/e2e/audit.test.ts`
- Gives: none
- Uses:
  - `auditReport` in `src/controller/containers/audit-report.ts`: `auditReport(role: ContainerRole, report: EngineReport): AuditCheck[]` (M2-S2-T01)
  - `parseReport` in `src/controller/containers/audit-report.ts`: `parseReport(raw: unknown): Outcome<EngineReport, "bad_report">` (M2-S2-T01)
  - `goodReport` in `src/testing/engine-reports.ts`: `goodReport(role: ContainerRole, engine: "podman" | "docker"): Record<string, unknown>` (M2-S2-T01)
  - `readAuditReport` in `src/controller/containers/audit-report.ts`: `readAuditReport(engine: HostEngine, name: string): Promise<Outcome<{ report: EngineReport; raw: unknown }, "absent" | "bad_report">>` (M2-S2-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)

**Goal.** A container that sees a path or a socket of the host does not pass.

**Steps**

1. Add `Mounts` (a list of `Type`, `Source`, `Destination`) to the schema of `parseReport`, and the mounts of the main container to `goodReport`.
2. In `auditReport`, add the check `mount-types` (ISO-30). It is `ok` only if each `Type` is `volume` or `tmpfs`. An absent `Mounts` and an absent `Type` give `fail`.
3. Export `const SOCKET_NAMES = ["docker.sock", "podman.sock", "containerd.sock", "crio.sock"] // ISO-31`. Add the check `sockets`. It is `ok` only if no `Source` and no `Destination` contains one of them, also in a mount of the type `volume`.
4. `found` of the two checks is `<Type> <Source> <Destination>` of the first refused mount, or `<n> mounts` if none is refused.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-30: each mount type other than volume and tmpfs is refused` | `src/controller/containers/audit-report.test.ts` | `bind`, `image`, `npipe`, an empty text and an absent `Mounts` give `fail` for `mount-types`. For `{ Type: "bind", Source: "/tmp", Destination: "/host" }`, `found` is `bind /tmp /host`. |
| `ISO-31: each socket name in a source or destination is refused` | same | Each of the four names, as `/run/<name>`, in the source and then in the destination of a mount with the type `volume`: `sockets` is `fail` and `mount-types` is `ok`. |
| `ISO-30: the audit sees a bind mount on the engine` | `tests/e2e/audit.test.ts` | With `add: ["--volume", "/tmp:/host"]`, `mount-types` is `fail` and `found` is `bind /tmp /host`. Without a change, `mount-types` and `sockets` are `ok`. |

**Acceptance**

```sh
bun test src/controller/containers/audit-report.test.ts
bun test tests/e2e/audit.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; `4 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The socket check does not depend on the mount type.

### M2-S2-T05 Audit the namespaces

- Size: medium
- Depends on: M2-S2-T04
- Implements: ISO-32
- Read: docs/specs/isolation/containers.md section 5 "Checks of the engine report", the namespace table
- Files: change `src/controller/containers/audit-report.ts`; change `src/controller/containers/audit-report.test.ts`; change `src/testing/engine-reports.ts`; change `tests/e2e/audit.test.ts`
- Gives: none
- Uses:
  - `auditReport` in `src/controller/containers/audit-report.ts`: `auditReport(role: ContainerRole, report: EngineReport): AuditCheck[]` (M2-S2-T01)
  - `parseReport` in `src/controller/containers/audit-report.ts`: `parseReport(raw: unknown): Outcome<EngineReport, "bad_report">` (M2-S2-T01)
  - `goodReport` in `src/testing/engine-reports.ts`: `goodReport(role: ContainerRole, engine: "podman" | "docker"): Record<string, unknown>` (M2-S2-T01)
  - `readAuditReport` in `src/controller/containers/audit-report.ts`: `readAuditReport(engine: HostEngine, name: string): Promise<Outcome<{ report: EngineReport; raw: unknown }, "absent" | "bad_report">>` (M2-S2-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)

**Goal.** A container that shares a namespace with the host does not pass.

**Steps**

1. Add `PidMode`, `IpcMode`, `UsernsMode`, `UTSMode` and `NetworkMode` of `HostConfig` to the schema of `parseReport` and to `goodReport`.
2. In `auditReport`, add one check for each field (ISO-32): `namespace-pid`, `namespace-ipc`, `namespace-user`, `namespace-uts` and `namespace-network`. The value `host` in capital or small letters, and a value that starts with `host:`, give `fail`.
3. An absent field gives `fail`. Each other text is `ok`, also an empty one: the engine writes it for its default, which is not `host`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-32: the mode host is refused in each namespace field` | `src/controller/containers/audit-report.test.ts` | Each of the five fields in turn with `host`, `HOST`, `host:x` and absent: only the check of this field is `fail`. `private`, `shareable`, `bridge` and an empty text give `ok`. |
| `ISO-32: the audit sees a namespace of the host on the engine` | `tests/e2e/audit.test.ts` | `add: ["--pid", "host"]`, `add: ["--ipc", "host"]`, `add: ["--uts", "host"]`, and `remove: ["--network none"]` with `add: ["--network", "host"]`, each in its own container: `namespace-pid`, `namespace-ipc`, `namespace-uts` and `namespace-network` are `fail`. |

**Acceptance**

```sh
bun test src/controller/containers/audit-report.test.ts
bun test tests/e2e/audit.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; `5 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] Five separate checks exist, so that a person sees which namespace is shared.

### M2-S2-T06 Check the kernel status of the main container

- Size: medium
- Depends on: M2-S2-T05
- Implements: ISO-35, ISO-37, ISO-38, ISO-39
- Read: docs/specs/isolation/containers.md section 5 "Kernel checks"
- Files: create `src/shared/kernel-status.ts`; create `src/shared/kernel-status.test.ts`; create `src/controller/containers/kernel-report.ts`; create `src/controller/containers/kernel-report.test.ts`; change `tests/e2e/audit.test.ts`
- Gives:
  - `KernelStatus` in `src/shared/kernel-status.ts`: `type KernelStatus = { capEff: string; capBnd: string; noNewPrivs: string; seccomp: string }`
  - `parseKernelStatus` in `src/shared/kernel-status.ts`: `parseKernelStatus(text: string): Outcome<KernelStatus, "bad_status">`
  - `KernelReportSource` in `src/controller/containers/kernel-report.ts`: `type KernelReportSource = (container: string) => Promise<Outcome<KernelStatus, string>>`
  - `execKernelReport` in `src/controller/containers/kernel-report.ts`: `execKernelReport(engine: HostEngine): KernelReportSource`
  - `auditKernel` in `src/controller/containers/kernel-report.ts`: `auditKernel(status: KernelStatus): AuditCheck[]`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { readonly facts: HostEngineFacts; read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string): ProgramReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply }` (M2-S1-T01)
  - `AuditCheck` in `src/controller/containers/audit-report.ts`: `type AuditCheck = { id: string; requirement: string; state: "ok" | "fail" | "not_known"; found: string }` (M2-S2-T01)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)

**Goal.** The controller gets the four fields that the kernel gives for a process and refuses each value that is not the limit.

**Steps**

1. In `src/shared/kernel-status.ts`, export `parseKernelStatus`. It reads the lines `CapEff:`, `CapBnd:`, `NoNewPrivs:` and `Seccomp:` and removes the white space around each value. An absent line and a line that is there two times give `failure("bad_status", ...)`. The supervisor uses this file in M2-S5.
2. In `kernel-report.ts`, export `execKernelReport`. It calls `engine.run(["exec", container, "cat", "/proc/1/status"])` and `parseKernelStatus`. An exit code that is not 0 gives `unknown("no_answer", <stderr>)`. `unknown` stays `unknown`.
3. Write the comment `// The stand-in for the supervisor report (ISO-35) until M2-S5.` above `execKernelReport`.
4. Export `auditKernel` with the checks `kernel-capabilities` (ISO-37: `capEff` and `capBnd` match `^0+$`), `kernel-no-new-privileges` (ISO-38: `=== "1"`) and `kernel-seccomp` (ISO-39: `=== "2"`). Each other value gives `fail`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-35: the status text of the kernel gives the four fields` | `src/shared/kernel-status.test.ts` | A recorded text of `/proc/1/status` gives `capEff` and `capBnd` `0000000000000000`, `noNewPrivs` `1` and `seccomp` `2`. The text without one of the four lines, with one of them two times, and an empty text give `bad_status`. |
| `ISO-37 ISO-38 ISO-39: each value outside the limits is refused` | `src/controller/containers/kernel-report.test.ts` | The values of the test before give `ok` for the three checks. `0000000000000001` in `capEff` and then in `capBnd`, an empty text, `noNewPrivs` `0`, `seccomp` `0` and `1`: only the check of the field is `fail`. |
| `ISO-35: a status that nobody can read is not known` | same | `run` gives `unknown`: the source gives `unknown`. Exit code 1 gives `unknown` `no_answer`. The output `x` with exit code 0 gives `failure` `bad_status`. |
| `ISO-35 ISO-37 ISO-38: the kernel shows a weaker container` | `tests/e2e/audit.test.ts` | For the normal container, the three checks are `ok`, and the four fields equal those of `exec(["cat", "/proc/1/status"])`. With `remove: ["--cap-drop"]`, `kernel-capabilities` is `fail`. With `remove: ["--security-opt no-new-privileges"]`, `kernel-no-new-privileges` is `fail`. |

**Acceptance**

```sh
bun test src/shared/kernel-status.test.ts
bun test src/controller/containers/kernel-report.test.ts
bun test tests/e2e/audit.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; `6 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] `src/shared/kernel-status.ts` opens no file.
- [ ] The word `stand-in` and the sprint `M2-S5` are in the comment of `execKernelReport`.

**Out of scope.** The report of the supervisor through the link (M2-S5).

**Common mistakes.** On a machine whose own processes have a seccomp filter, `Seccomp` is `2` also with `seccomp=unconfined`. Test ISO-39 with changed values in the unit test, not with a container.

### M2-S2-T07 Join the checks into one audit with a time limit

- Size: medium
- Depends on: M2-S2-T06
- Implements: ISO-36, ISO-41, ISO-42
- Read: docs/specs/isolation/containers.md section 4 "Audit sequence"; docs/specs/README.md "Design rules" 1 and 3
- Files: create `src/controller/containers/audit.ts`; create `src/controller/containers/audit.test.ts`; change `src/controller/containers/startup-sequence.ts`; change `src/controller/containers/startup-sequence.test.ts`; change `tests/e2e/startup-sequence.test.ts`
- Gives:
  - `AuditResult` in `src/controller/containers/audit.ts`: `type AuditResult = { time: number; passed: boolean; containers: { name: string; role: ContainerRole; checks: AuditCheck[] }[] }`
  - `AuditDeps` in `src/controller/containers/audit.ts`: `type AuditDeps = { engine: HostEngine; kernelReport: KernelReportSource; clock: Clock; record: (result: AuditResult) => Promise<Outcome<true, string>> }`
  - `createAudit` in `src/controller/containers/audit.ts`: `createAudit(deps: AuditDeps): Audit`
- Uses:
  - `AuditTarget` in `src/controller/containers/startup-sequence.ts`: `type AuditTarget = { name: string; role: ContainerRole }` (M2-S1-T14)
  - `Audit` in `src/controller/containers/startup-sequence.ts`: `type Audit = (targets: AuditTarget[]) => Promise<Outcome<true, "audit_failed">>` (M2-S1-T14)
  - `AuditCheck` in `src/controller/containers/audit-report.ts`: `type AuditCheck = { id: string; requirement: string; state: "ok" | "fail" | "not_known"; found: string }` (M2-S2-T01)
  - `readAuditReport` in `src/controller/containers/audit-report.ts`: `readAuditReport(engine: HostEngine, name: string): Promise<Outcome<{ report: EngineReport; raw: unknown }, "absent" | "bad_report">>` (M2-S2-T01)
  - `auditReport` in `src/controller/containers/audit-report.ts`: `auditReport(role: ContainerRole, report: EngineReport): AuditCheck[]` (M2-S2-T01)
  - `checkProfileIdentity` in `src/controller/containers/profile-identity.ts`: `checkProfileIdentity(engine: HostEngine, role: ContainerRole, report: unknown): Promise<Outcome<true, "no_evidence" | "different_profile">>` (M2-S1-T12)
  - `auditKernel` in `src/controller/containers/kernel-report.ts`: `auditKernel(status: KernelStatus): AuditCheck[]` (M2-S2-T06)
  - `KernelReportSource` in `src/controller/containers/kernel-report.ts`: `type KernelReportSource = (container: string) => Promise<Outcome<KernelStatus, string>>` (M2-S2-T06)
  - `goodReport` in `src/testing/engine-reports.ts`: `goodReport(role: ContainerRole, engine: "podman" | "docker"): Record<string, unknown>` (M2-S2-T01)
  - `makeRecordingEngine` in `src/testing/recording-engine.ts`: `makeRecordingEngine(answer: (call: RecordedCall) => Outcome<unknown, string>, facts?: Partial<HostEngineFacts>): RecordingEngine & { calls: RecordedCall[] }` (M2-S1-T01)
  - `execKernelReport` in `src/controller/containers/kernel-report.ts`: `execKernelReport(engine: HostEngine): KernelReportSource` (M2-S2-T06)
  - `basicAudit` in `src/controller/containers/startup-sequence.ts`: `basicAudit(engine: HostEngine): Audit` (M2-S1-T14)

**Goal.** One audit reads all its data new, joins all checks and passes only if each check of each container is ok.

**Steps**

1. In `audit.ts`, export `createAudit`. For each target it calls `readAuditReport`, then `auditReport(role, report)`, then `checkProfileIdentity(engine, role, raw)` as the check `seccomp-profile`. Keep no data between two audits.
2. For the role `workspace`, call `deps.kernelReport(name)` in each audit after its start, and add the checks of `auditKernel`.
3. Set `KERNEL_REPORT_LIMIT_MS = 10_000 // ISO-42` and wait with `deps.clock.after`. At the limit, the check `kernel-report` is `not_known` with `found` `no answer in 10 seconds`. A later answer has no effect.
4. Missing data gives one check with the message in `found`: `container` for an absent container, a bad report or an unknown read, and `seccomp-profile` and `kernel-report` for their sources. The state is `fail` for a `failure` and `not_known` for an `unknown`.
5. `passed` is `true` only if the list of targets has the role `workspace`, each container has a check, and each check is `ok`. Else give `failure("audit_failed", "<container>: <check>")` with one `<container>: <check>` for each check that is not `ok`, joined with `, `.
6. Call `deps.record` with the result, also after a failed audit. If `record` does not give `success`, give `failure("audit_failed", "the audit result is not saved")`.
7. Delete `basicAudit` from `startup-sequence.ts`. In its two test files, use `createAudit` with `goodReport`, or with `execKernelReport` in `tests/e2e/`, and a `record` that gives `success(true)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-36: one kernel value outside the limits fails the audit` | `src/controller/containers/audit.test.ts` | `makeRecordingEngine` answers with `goodReport("workspace", "podman")` and the text of the correct profile. `kernelReport` gives `capBnd` `0000000000000001`: `failure` `audit_failed` with the message `m: kernel-capabilities`. With zeros, the result is `success`. |
| `ISO-41: each audit asks for a new kernel report` | same | Two audits call `kernelReport` two times; at each call, the test finds that the audit was already called. The second report has `noNewPrivs` `0`: the second audit gives `audit_failed`. |
| `ISO-42: no kernel report in 10 seconds fails the audit` | same | `kernelReport` gives a promise that stays open. With a `TestClock`, the audit is open after `advance(9999)` and gives `audit_failed` with `m: kernel-report` after 1 ms more. A good report after that does not change the recorded result. The same holds for a second audit. |
| `ISO-36: missing data of each source fails the audit` | same | `inspect`, `readHostFile` and `kernelReport` in turn give `unknown("timeout", "x")` and `failure("refused", "x")`: `audit_failed` each time. The result that `record` gets has `passed: false` and a check with `x` in `found`. An empty list of targets also gives `audit_failed`. |

**Acceptance**

```sh
bun test src/controller/containers/audit.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] There is one place that decides `passed`, and it uses `every` on a list that is not empty.
- [ ] `basicAudit` does not exist in the build tree.

**Common mistakes.** `[].every(...)` is `true`. An audit without a container or without a check must fail.

### M2-S2-T08 Store the audit result and use the audit in the startup

- Size: medium
- Depends on: M2-S2-T07
- Implements: none
- Secondary: ISO-36, ISO-42
- Read: docs/specs/interfaces/data-model.md table 3 row "Audit result"; docs/build/conventions.md section 5.4
- Files: create `src/controller/containers/audit-record.ts`; create `src/controller/containers/audit-record.test.ts`; change `src/testing/workspace-target.ts`; change `tests/e2e/startup-sequence.test.ts`
- Gives:
  - `StoredAudit` in `src/controller/containers/audit-record.ts`: `type StoredAudit = { time: number; passed: boolean; checks: Record<string, "ok" | "fail" | "not_known"> }`
  - `auditRecorder` in `src/controller/containers/audit-record.ts`: `auditRecorder(store: Store, workspaceId: string): (result: AuditResult) => Promise<Outcome<true, string>>`
  - `readLastAudit` in `src/controller/containers/audit-record.ts`: `readLastAudit(store: Store, workspaceId: string): Found<StoredAudit>`
  - `StartedWorkspace` in `src/testing/workspace-target.ts`: `type StartedWorkspace = { result: Outcome<true, string>; stages: string[]; audits: AuditResult[]; workspace: TestWorkspace }`
  - `startTestWorkspace` in `src/testing/workspace-target.ts`: `startTestWorkspace(target: E2eTarget, change?: TestChange, afterCreate?: (workspace: TestWorkspace) => Promise<void>): Promise<StartedWorkspace>`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `auditResultKind` in `src/shared/records/runs.ts`: `const auditResultKind: RecordKind<AuditResultRecord>` (M0-S3-T05)
  - `AuditResult` in `src/controller/containers/audit.ts`: `type AuditResult = { time: number; passed: boolean; containers: { name: string; role: ContainerRole; checks: AuditCheck[] }[] }` (M2-S2-T07)
  - `createAudit` in `src/controller/containers/audit.ts`: `createAudit(deps: AuditDeps): Audit` (M2-S2-T07)
  - `execKernelReport` in `src/controller/containers/kernel-report.ts`: `execKernelReport(engine: HostEngine): KernelReportSource` (M2-S2-T06)
  - `runStartup` in `src/controller/containers/startup-sequence.ts`: `runStartup(stages: StartupStages): Promise<Outcome<true, string>>` (M2-S1-T14)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `TestWorkspace` in `src/testing/workspace-target.ts`: `type TestWorkspace = { engine: HostEngine; id: string; name: string; images: { workspace: string; helper: string }; volumes: { code: string; home: string }; exec(argv: string[], user?: string): Promise<ProgramResult>; replace(): Promise<void>; cleanup(): Promise<void> }` (M2-S1-T06)
  - `TestChange` in `src/testing/workspace-target.ts`: `type TestChange = { remove?: string[]; add?: string[]; profile?: string; id?: string; projectId?: string; displayName?: string }` (M2-S1-T08)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** The last audit of each workspace is in the store, and a real workspace starts only through the audit.

**Steps**

1. In `audit-record.ts`, export `auditRecorder`. In one `transact` it deletes each record of `auditResultKind` with this `workspaceId`, and puts one record with `workspaceId`, `at` (the `time` of the result) and `checks`, a list with `{ name: "<container>/<check>", result: <state> }` for each check. Leave `cause` out: no `found` text goes into the store.
2. Export `readLastAudit`. Of the records in `store.list(auditResultKind)` with this `workspaceId`, take the one with the highest `at`. `time` is this `at`, and `checks` gives the `result` below each `name`. `passed` is `true` if each check is `ok` and there is at least one.
3. In `workspace-target.ts`, export `startTestWorkspace`. It calls `runStartup`. The stage `create` calls `makeTestWorkspace(target, change)` and then `afterCreate`, and gives one target with the role `workspace`. `checkout` and `startAgent` only add `checkout` and `agent` to `stages`.
4. The audit of `startTestWorkspace` is `createAudit` with `execKernelReport`, `systemClock` and a `record` that adds the result to `audits`. The caller calls `workspace.cleanup()`.
5. In the end-to-end test, `afterCreate` runs `pause <name>` with `engine.change`, so that no program answers in the container. Run `unpause <name>` before the cleanup. Give this one test a limit of 60 seconds.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-36: the result with each check is in the store` | `src/controller/containers/audit-record.test.ts` | With `openStore({ stateDirectory, kinds: ALL_RECORD_KINDS, clock: systemClock })` in a temporary directory: after one audit result with 3 checks, a new open and `readLastAudit` give the 3 states. A second result replaces it, and the store has 1 record of the kind. On a closed store, `auditRecorder` does not give `success`. |
| `ISO-42: a container that does not answer starts no agent` | `tests/e2e/startup-sequence.test.ts` | With the paused main container: `result` is `failure` `audit_failed`, its message contains `kernel-report`, and `stages` is empty. The time from the start of the audit to the result is at most 15 seconds. |
| `ISO-36: a correct workspace starts through the audit` | same | `startTestWorkspace(target)` gives `success`, `stages` is `["checkout", "agent"]`, and `audits` has one result with `passed: true`. |

**Acceptance**

```sh
bun test src/controller/containers/audit-record.test.ts
bun test tests/e2e/startup-sequence.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The audit record contains no environment value of a container.

**Common mistakes.** Podman can refuse `exec` in a paused container immediately, or give no answer for 10 seconds. The audit must fail in both cases. Do not shorten `KERNEL_REPORT_LIMIT_MS`.

### M2-S2-T09 Show that each weaker workspace does not start

- Size: medium
- Depends on: M2-S2-T08
- Implements: TST-12
- Secondary: ISO-27, ISO-29, ISO-33, ISO-40
- Read: docs/specs/quality/testing.md section 4 "What the lifecycle tests prove"
- Files: create `tests/e2e/isolation.test.ts`
- Gives: none
- Uses:
  - `startTestWorkspace` in `src/testing/workspace-target.ts`: `startTestWorkspace(target: E2eTarget, change?: TestChange, afterCreate?: (workspace: TestWorkspace) => Promise<void>): Promise<StartedWorkspace>` (M2-S2-T08)
  - `makeTestWorkspace` in `src/testing/workspace-target.ts`: `makeTestWorkspace(target: E2eTarget, change?: TestChange): Promise<TestWorkspace>` (M2-S1-T02)
  - `StartedWorkspace` in `src/testing/workspace-target.ts`: `type StartedWorkspace = { result: Outcome<true, string>; stages: string[]; audits: AuditResult[]; workspace: TestWorkspace }` (M2-S2-T08)
  - `TestChange` in `src/testing/workspace-target.ts`: `type TestChange = { remove?: string[]; add?: string[]; profile?: string; id?: string; projectId?: string; displayName?: string }` (M2-S1-T08)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)

**Goal.** The test suite proves two things on a real engine: the limits hold, and the audit notices when one is absent.

**Steps**

1. In `tests/e2e/isolation.test.ts`, write the first four rows of one table with a `TestChange` and the check that must fail: `remove: ["--user"]` and `user`; `remove: ["--cap-drop"]` and `capabilities`; `remove: ["--security-opt no-new-privileges"]` and `no-new-privileges`; `remove: ["--read-only"]` and `read-only-root`.
2. Add four more rows: `remove: ["--security-opt seccomp=/dev/stdin"]` and `seccomp-profile`; `add: ["--privileged"]` and `privileged`; `add: ["--pid", "host"]` and `namespace-pid`; `add: ["--volume", "/tmp:/host"]` and `mount-types`.
3. For each row, call `startTestWorkspace(target, change)` and compare `result` and `stages`. Call `workspace.cleanup()` after each row.
4. Write the test of TST-12 with `exec` of `makeTestWorkspace` as user 59000. It reads `CapInh`, `CapPrm`, `CapEff` and `CapBnd` of `/proc/self/status`, and tries to write to `/etc/passwd`, `/usr/bin/x`, `/opt/mindhead/x` and `/proc/sys/kernel/hostname` with `sh -c "echo x >> <path>"`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-12: a workspace process has no capabilities and cannot write to system files` | `tests/e2e/isolation.test.ts` | The four sets are `0000000000000000`. Each of the four writes has an exit code that is not 0. The write to `/usr/bin/x` as user 0 also fails; with `remove: ["--read-only"]`, it has exit code 0. |
| `TST-12 ISO-27 ISO-29 ISO-33 ISO-40: each weaker container fails the audit` | same | For each of the eight rows: `result` is `failure` `audit_failed`, its message contains the check of the row, and `stages` is empty. The test compares the number of rows with 8. |

**Acceptance**

```sh
bun test tests/e2e/isolation.test.ts
bun run check
```

Expected: `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The table has eight rows, and a row that starts successfully fails the test.
- [ ] The commit changes no file below `src/`.

**Out of scope.** A hostile agent (M3-S3, M6-S7).

**Common mistakes.** If a row passes the audit, the fault is in a check of M2-S2-T01 to M2-S2-T07. Do not change the row: write a question.

### M2-S2-T10 Add the demonstration of the sprint

- Size: small
- Depends on: M2-S2-T09
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s2.ts`
- Gives: none
- Uses:
  - `startTestWorkspace` in `src/testing/workspace-target.ts`: `startTestWorkspace(target: E2eTarget, change?: TestChange, afterCreate?: (workspace: TestWorkspace) => Promise<void>): Promise<StartedWorkspace>` (M2-S2-T08)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `auditRecorder` in `src/controller/containers/audit-record.ts`: `auditRecorder(store: Store, workspaceId: string): (result: AuditResult) => Promise<Outcome<true, string>>` (M2-S2-T08)
  - `readLastAudit` in `src/controller/containers/audit-record.ts`: `readLastAudit(store: Store, workspaceId: string): Found<StoredAudit>` (M2-S2-T08)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** One script shows the audit of a correct workspace and the refusal of weaker ones.

**Steps**

1. Create the script. It makes an `E2eTarget` value in the same way as the script "scripts/dev/demo-m2-s1.ts", and a store with `openStore({ stateDirectory: <its home>, kinds: ALL_RECORD_KINDS, clock: systemClock })`. Remove all objects in a `finally` part.
2. Step 1: call `startTestWorkspace(target)`. Print one line `<container> <check> <state> <found>` for each check of `audits[0]`. Each state must be `ok`.
3. Step 2: call it with `remove: ["--cap-drop"]`, `remove: ["--read-only"]` and `remove: ["--security-opt seccomp=/dev/stdin"]`. Print each message and `the agent did not start`. The messages must contain `capabilities`, `read-only-root` and `seccomp-profile`, and `stages` must be empty.
4. Step 3: call it with an `afterCreate` that removes the main container with `rm --force`. Print the message, which must contain `container`.
5. Step 4: save `audits[0]` of step 1 with `auditRecorder`, read it with `readLastAudit`, and print its time and `passed: true`.
6. Print `STEP <n> OK: <text>` after each step and `M2-S2 DEMO PASSED` as the last line. Exit with 1 at the first step that does not give the expected result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s2.ts
bun run check
```

Expected: four lines `STEP 1 OK` to `STEP 4 OK`, the last line `M2-S2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script fails if a weaker container starts.
- [ ] No container of the script stays on the engine.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| ISO-35 | The supervisor reads `/proc/self/status` and gives the report on the link. M2-S2 uses `execKernelReport` as the stand-in. | M2-S5 |
| ISO-41 | The second audit after a real nested engine started. | M2-S10 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S2
```

Expected: Each of the three commands exits with 0. The trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s2.ts
```

Expected: `STEP 1 OK` to `STEP 4 OK`. Step 1 shows each check with `ok`. Step 2 shows three refused containers with the names of the checks `capabilities`, `read-only-root` and `seccomp-profile`. The last line is `M2-S2 DEMO PASSED`.
