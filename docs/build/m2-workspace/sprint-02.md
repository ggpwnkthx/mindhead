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

**Goal.** A function reads the engine report of a real container and gives a list of checks. The first two checks work.

**Steps**
1. Export `type AuditCheck = { id: string; requirement: string; ok: boolean; found: string }`. `found` is the value that the report has, for a person.
2. Export `parseReport(raw: unknown): Outcome<EngineReport, "bad_report">` with a `zod` schema. It reads `Name`, `Config.User`, `HostConfig.Privileged`. Later cards add fields. An absent `HostConfig` or `Config` gives `failure("bad_report", ...)`. An absent single field stays `undefined`.
3. Export `auditReport(role: ContainerRole, report: EngineReport): AuditCheck[]`. `ContainerRole` is in `src/controller/containers/container-spec.ts`.
4. The check `privileged` is ok only if `Privileged === false`. The check `user` is ok only if `User === "59000:59000"`. An absent field is not ok, and `found` is `absent`.
5. Export `readAuditReport(engine: HostEngine, name: string): Promise<Outcome<EngineReport, "absent" | "bad_report">>`. It uses `engine.inspect("container", name)` of `src/controller/containers/host-engine.ts`. An unknown read stays `unknown`.
6. In `engine-reports.ts`, export `goodReport(role, engine: "podman" | "docker"): Record<string, unknown>`. Record the Podman report from a real container of M2-S1 and keep only the fields that a check reads. Each later card adds its fields. Each call returns a new copy.
7. Show the failure first: let the two checks return `ok: true` at first. The end-to-end test must fail for the weaker containers. Then write the checks.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-25: only the value false for Privileged passes` | `src/controller/containers/audit-report.test.ts` | The good reports for all roles pass. `true`, an absent field and the text `"false"` do not pass. |
| `ISO-26: only the user 59000:59000 passes` | same | `0:0`, an empty text, `59000` and an absent field do not pass. |
| `ISO-25 ISO-26: the audit sees a weaker container on the engine` | `tests/e2e/audit.test.ts` | The test makes a real container with `makeTestWorkspace(target, change)` of `src/testing/workspace-target.ts`, where `change` is `{ remove?: string[]; add?: string[] }` for the options of `create`. The normal container passes. With `add: ["--privileged"]` the check `privileged` is not ok. With `remove: ["--user"]` the check `user` is not ok. |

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

**Goal.** A container with one capability that its role does not permit does not pass.

**Steps**
1. Add `HostConfig.CapAdd`, `HostConfig.CapDrop` and `BoundingCaps` to the schema. Keep the difference between an absent key and the value `null`: use `"BoundingCaps" in raw`.
2. Podman gives `BoundingCaps: null` for an empty bounding set. Its `CapDrop` then has the names of the default capabilities and not `ALL`. A key that is there with `null` or `[]` thus means an empty set.
3. Normalize each name: capital letters, without the prefix `CAP_`. The permitted names are `SETUID` and `SETGID` for the role `engine`, and none for each other role.
4. The check `capabilities` is ok only if each name in `CapAdd` and `BoundingCaps` is permitted, and either the key `BoundingCaps` is there or `CapDrop` contains `ALL` (ISO-28).
5. A value that is not a list and not `null` makes the check not ok.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-27: an added capability is refused for each role` | `src/controller/containers/audit-report.test.ts` | `SYS_ADMIN` and `CAP_SYS_ADMIN` in `CapAdd` and then in `BoundingCaps`: not ok. `SETUID` is ok for the role `engine` and not ok for the role `workspace`. |
| `ISO-28: without BoundingCaps the report must have ALL in CapDrop` | same | Without the key and with `CapDrop: ["ALL"]`: ok. Without the key and with a different list or no list: not ok. With `BoundingCaps: null`: ok. |
| `ISO-27 ISO-28: the audit sees capabilities on the engine` | `tests/e2e/audit.test.ts` | With `remove: ["--cap-drop"]`, and then with `add: ["--cap-add", "SYS_ADMIN"]`, the check `capabilities` is not ok. The normal container passes. |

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

**Goal.** Three more checks compare the report with the settings of the role.

**Steps**
1. Add `HostConfig.SecurityOpt`, `HostConfig.ReadonlyRootfs` and `HostConfig.Devices` to the schema.
2. The check `no-new-privileges` is ok if `SecurityOpt` has the exact text `no-new-privileges`, `no-new-privileges:true` or `no-new-privileges=true`. For the role `engine`, the list has no such check.
3. The check `read-only-root` is ok only if `ReadonlyRootfs === true`.
4. The check `devices` is ok if `Devices` is `null` or `[]`. An absent field is not ok. For the role `engine`, each `PathOnHost` must be `/dev/net/tun` or `/dev/fuse`.
5. Show the failure first: run the end-to-end test before steps 2 to 4. The three weaker containers pass the audit of the task before, thus the test must fail.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-29: no-new-privileges is necessary for the main container and the gate` | `src/controller/containers/audit-report.test.ts` | Without the entry, with `no-new-privileges:false`, and with an absent list: not ok for `workspace` and `egress`. |
| `ISO-33: only the value true for ReadonlyRootfs passes` | same | `false`, `null` and an absent field: not ok. |
| `ISO-34: a device is refused for the main container and the gate` | same | One entry in `Devices`: not ok for both roles. The role `engine` accepts the two devices of NST-23 and refuses `/dev/kvm`. |
| `ISO-29 ISO-33 ISO-34: the audit sees the three weaker containers on the engine` | `tests/e2e/audit.test.ts` | `remove: ["--security-opt no-new-privileges"]`, `remove: ["--read-only"]` and `add: ["--device", "/dev/null:/dev/test"]`, in turn: the check of that setting is not ok. |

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

**Goal.** A container that sees a path or a socket of the host does not pass.

**Steps**
1. Add `Mounts` (`Type`, `Source`, `Destination`) and `HostConfig.Tmpfs` to the schema.
2. The check `mount-types` is ok only if each `Type` is `volume` or `tmpfs`. An absent `Mounts` is not ok. An absent or unknown `Type` is not ok.
3. Export `const SOCKET_NAMES = ["docker.sock", "podman.sock", "containerd.sock", "crio.sock"] // ISO-31`. The check `sockets` is ok only if no `Source` and no `Destination` contains one of them, also in a mount of the type `volume`.
4. `found` names the first refused mount with its type, source and destination.
5. Show the failure first: run the end-to-end test before step 2. The container with the bind mount passes, thus the test must fail.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-30: each mount type other than volume and tmpfs is refused` | `src/controller/containers/audit-report.test.ts` | `bind`, `image`, `npipe`, an empty text and an absent `Mounts`: not ok. |
| `ISO-31: each socket name in a source or destination is refused` | same | Each of the four names in turn in the source and then in the destination of a mount with the type `volume`: not ok. |
| `ISO-30: the audit sees a bind mount on the engine` | `tests/e2e/audit.test.ts` | `add: ["--volume", "/tmp:/host"]`: the check `mount-types` is not ok. The normal container with its volumes and `tmpfs` mounts passes. |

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

**Goal.** A container that shares a namespace with the host does not pass.

**Steps**
1. Add `PidMode`, `IpcMode`, `UsernsMode`, `UTSMode` and `NetworkMode` of `HostConfig` to the schema.
2. Add one check for each field, with the identifiers `namespace-pid`, `namespace-ipc`, `namespace-user`, `namespace-uts` and `namespace-network`. The value `host` is not ok. An absent field is not ok. An empty text is ok: the engine writes it for the default, which is not `host`.
3. Compare without letter case and also refuse a value that starts with `host:`.
4. Show the failure first: run the end-to-end test before step 2. It must fail, because the containers with a host namespace pass.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-32: the mode host is refused in each namespace field` | `src/controller/containers/audit-report.test.ts` | Each of the five fields in turn with `host`, and then absent: only the check of this field is not ok. `private`, `shareable`, `bridge` and an empty text pass. |
| `ISO-32: the audit sees a namespace of the host on the engine` | `tests/e2e/audit.test.ts` | `add` with `--pid host`, `--ipc host` and `--uts host` in separate containers, and `--network host` in the place of the network option: the check of the field is not ok. |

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

**Goal.** The controller gets the four fields that the kernel gives for a process and refuses each value that is not the limit.

**Steps**
1. In `src/shared/kernel-status.ts`, export `type KernelStatus = { capEff: string; capBnd: string; noNewPrivs: string; seccomp: string }` and `parseKernelStatus(text: string): Outcome<KernelStatus, "bad_status">`. It reads the lines `CapEff:`, `CapBnd:`, `NoNewPrivs:` and `Seccomp:`. An absent or repeated line gives the failure. The supervisor uses this file in M2-S5.
2. In `kernel-report.ts`, export `type KernelReportSource = (container: string) => Promise<Outcome<KernelStatus>>`.
3. Export `execKernelReport(engine: HostEngine): KernelReportSource`. It runs `engine.read(["exec", container, "cat", "/proc/1/status"])` and parses the output. It is the stand-in for the supervisor report until M2-S5. Write this in a comment.
4. Export `auditKernel(status: KernelStatus): AuditCheck[]` with the checks `kernel-capabilities` (`capEff` and `capBnd` match `^0+$`), `kernel-no-new-privileges` (`=== "1"`) and `kernel-seccomp` (`=== "2"`).
5. Show the failure first: let `auditKernel` return checks with `ok: true`. The end-to-end test must fail for the weaker containers. Then write the checks.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-35: the status text of the kernel gives the four fields` | `src/shared/kernel-status.test.ts` | A recorded text gives the four values. A text without one line, with two equal lines, and an empty text give `bad_status`. |
| `ISO-37 ISO-38 ISO-39: each value outside the limits is refused` | `src/controller/containers/kernel-report.test.ts` | Zeros, `1` and `2` pass. One bit in `capEff` or in `capBnd`, an empty text, `noNewPrivs` `0`, `seccomp` `0` and `1`: the check of the field is not ok. |
| `ISO-35: a status that nobody can read is not known` | same | `exec` gives `unknown`: the source gives `unknown`. Damaged text gives `failure`. |
| `ISO-35 ISO-37 ISO-38: the kernel shows a weaker container` | `tests/e2e/audit.test.ts` | The report equals `cat /proc/1/status` of a second read. Without `--cap-drop`, `kernel-capabilities` is not ok. Without `no-new-privileges`, that check is not ok. |

**Acceptance**

```sh
bun test src/shared/kernel-status.test.ts src/controller/containers/kernel-report.test.ts
bun test tests/e2e/audit.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `6 pass`, `0 fail` on the target `podman@local`; exit code 0.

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
- Files: create `src/controller/containers/audit.ts`; create `src/controller/containers/audit.test.ts`; change `src/controller/containers/startup-sequence.ts`

**Goal.** One audit reads all its data new, joins all checks and passes only if each check of each container is ok.

**Steps**
1. Export `type AuditResult = { time: number; passed: boolean; containers: { name: string; role: ContainerRole; checks: AuditCheck[] }[] }`.
2. Export `createAudit(deps: { engine: HostEngine; kernelReport: KernelReportSource; clock: Clock; record: (r: AuditResult) => Promise<Outcome<true>> }): Audit`. `Audit` is `(targets: AuditTarget[]) => Promise<Outcome<true, "audit_failed">>` of `src/controller/containers/startup-sequence.ts`.
3. For each target: `readAuditReport`, `auditReport(role, report)` of `audit-report.ts`, and `checkProfileIdentity(engine, role, report)` of `profile-identity.ts` as the check `seccomp-profile`. For the role `workspace`, also call `kernelReport` after the start of this audit, and add `auditKernel(status)`.
4. `KERNEL_REPORT_LIMIT_MS = 10_000 // ISO-42`. Use `clock.after`. At the limit, the check `kernel-report` is not ok, and a later answer has no effect.
5. Absent container, bad report, unknown read, unknown profile and unknown kernel report: each one is a check that is not ok, with the cause in `found`. The audit then gives `failure("audit_failed", <names of the failed checks>)`. It never gives `success` for missing data.
6. Keep no report between two audits: each call of `Audit` reads all again. Call `record` with the result, also after a failure. If `record` does not give `success`, the audit fails.
7. Delete `basicAudit` from `startup-sequence.ts` and move its rule "an empty list or a list without the role `workspace` fails" into `createAudit`. Let the tests of `startup-sequence.test.ts` that used it use `createAudit`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-36: one kernel value outside the limits fails the audit` | `src/controller/containers/audit.test.ts` | The engine report is good. The kernel report has one bit in `CapBnd`: `audit_failed` with the check name. |
| `ISO-41: each audit asks for a new kernel report` | same | Two audits: two requests, each one after the start of its audit. The second report is bad: the second audit fails. |
| `ISO-42: no kernel report in 10 seconds fails the audit` | same | With the test clock: at 9999 ms the audit is open. At 10000 ms it fails. A good report after that has no effect. Repeat at the second audit. |
| `ISO-36: missing data of each source fails the audit` | same | Each read in turn gives `unknown`, and then `failure`. The audit fails each time, and the record has the cause. |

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
- Implements: ISO-36, ISO-42
- Read: docs/specs/interfaces/data-model.md table 3 row "Audit result"; docs/build/conventions.md section 5.4
- Files: create `src/controller/containers/audit-record.ts`; create `src/controller/containers/audit-record.test.ts`; change `src/testing/workspace-target.ts`; change `tests/e2e/startup-sequence.test.ts`

**Goal.** The last audit of each workspace is in the store, and a real workspace starts only through the audit.

**Steps**
1. Export `auditRecorder(store, workspaceId: string): (r: AuditResult) => Promise<Outcome<true>>`. It writes the record kind `Audit result` of M0-S3 in one transaction and replaces the earlier audit of the workspace. The key has the workspace identifier and the time.
2. Export `readLastAudit(store, workspaceId): Outcome<Found<AuditResult>>`.
3. In `workspace-target.ts`, export `startTestWorkspace(target): Promise<Outcome<...>>`. It calls `runStartup` with `createWorkspaceObjects`, `createAudit` with `execKernelReport`, a checkout stage and an agent stage that only record their call.
4. In the end-to-end test, stop process 1 of the container between `create` and `audit` with `podman pause`: the kernel report then does not come. The audit must fail after a maximum of 10 seconds, and the agent stage must not run. Use `podman unpause` in the cleanup.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-36: the result with each check is in the store` | `src/controller/containers/audit-record.test.ts` | After an audit, `readLastAudit` gives all checks after a restart of the store. A second audit replaces it. A write that fails makes the audit fail. |
| `ISO-42: a container that does not answer starts no agent` | `tests/e2e/startup-sequence.test.ts` | With a paused main container: `audit_failed`, the checkout stage and the agent stage did not run, and the record names `kernel-report`. |
| `ISO-36: a correct workspace starts through the audit` | same | `startTestWorkspace` gives `success`, the stages ran in sequence, and the stored result has `passed: true`. |

**Acceptance**

```sh
bun test src/controller/containers/audit-record.test.ts
bun test tests/e2e/startup-sequence.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The audit record contains no environment value of a container.

**Common mistakes.** Podman can refuse `exec` in a paused container immediately, or give no answer for 10 seconds. The audit must fail in both cases. Give this one test a limit of 60 seconds and do not shorten `KERNEL_REPORT_LIMIT_MS`.

### M2-S2-T09 Show that each weaker workspace does not start

- Size: medium
- Depends on: M2-S2-T08
- Implements: TST-12, ISO-27, ISO-29, ISO-33
- Read: docs/specs/quality/testing.md section 4 "What the lifecycle tests prove"
- Files: create `tests/e2e/isolation.test.ts`; change `src/testing/workspace-target.ts`

**Goal.** The test suite proves two things on a real engine: the limits hold, and the audit notices when one is absent.

**Steps**
1. Let `startTestWorkspace(target, change?)` accept the `change` of `makeTestWorkspace`, `{ remove?: string[]; add?: string[] }`, for the options of `create`.
2. Write one table in the test file with a row for each weaker container and the check that must fail: without `--user` (`user`), without `--cap-drop` (`capabilities`), without `no-new-privileges` (`no-new-privileges`), without `--read-only` (`read-only-root`), without `seccomp=/dev/stdin` (`seccomp-profile`), with `--privileged` (`privileged`), with `--pid host` (`namespace-pid`), with a bind mount (`mount-types`).
3. For each row, `startTestWorkspace` must give `audit_failed`, the name of the check must be in the message, and the agent stage must not run.
4. Write the test of TST-12 with processes of the user 59000: read the four capability sets `CapInh`, `CapPrm`, `CapEff`, `CapBnd`; write to `/etc/passwd`, `/usr/bin/x`, `/opt/mindhead/x` and `/proc/sys/kernel/hostname`.
5. Show the failure first: comment out the check `capabilities` in `audit-report.ts` and run the file. The row of `--cap-drop` must fail. Put the check back. Do the same with `--read-only` in `container-spec.ts`: the test of TST-12 that writes as user 0 must fail.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-12: a workspace process has no capabilities and cannot write to system files` | `tests/e2e/isolation.test.ts` | The sets have only zeros. Each write fails. The write to `/usr/bin/x` also fails with `exec --user 0`. In a container without `--read-only`, that write succeeds. |
| `TST-12 ISO-27 ISO-29 ISO-33: each weaker container fails the audit` | same | All rows of the table of step 2. |

**Acceptance**

```sh
bun test tests/e2e/isolation.test.ts
bun run check
```

Expected: `2 pass`, `0 fail` on the target `podman@local`; exit code 0.

**Done when**
- [ ] The table has eight rows, and a row that starts successfully fails the test.
- [ ] No check is commented out in the commit: `git diff` shows no change in `audit-report.ts`.

**Out of scope.** A hostile agent (M3-S3, M6-S7).

### M2-S2-T10 Add the demonstration of the sprint

- Size: small
- Depends on: M2-S2-T09
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s2.ts`

**Goal.** One script shows the audit of a correct workspace and the refusal of weaker ones.

**Steps**
1. Create the script with a temporary `MINDHEAD_HOME` and the local host. Remove all objects at the end, also after a failure.
2. Step 1: start a workspace through `runStartup` with the real audit. Print one line for each check: container, check, `ok`, found value.
3. Step 2: start it again without `--cap-drop`, without `--read-only` and with a different seccomp profile. Print the failed check of each one, and print that the agent stage did not run.
4. Step 3: remove the main container before the audit, and print the result.
5. Step 4: read the last audit of the first workspace from the store and print its time and result.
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

Expected: four lines `STEP <n> OK` and the last line `M2-S2 DEMO PASSED`; exit code 0.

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
