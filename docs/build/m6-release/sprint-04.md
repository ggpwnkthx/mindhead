# M6-S4 Diagnostics

Milestone: M6 release
Sprint: M6-S4
Depends on: M6-S3
Requirements: HST 27-33; CLI 40, 64-65; DGN 25, 27, 30-38, 49
Specifications: docs/specs/hosts/hosts.md, docs/specs/interfaces/command-line.md, docs/specs/quality/diagnostics.md
Tasks: 24
New dependencies: none

## Goal

A person examines a host, a workspace or a whole installation on request and gets one result with a cause for each check.
A person writes a fault report that has facts and no secrets, removes old images, and replaces the server token.

## Prerequisites

```sh
bun run check
bun run trace CLI-9
bun run trace IMG-34
bun run trace ISO-25
podman info --format '{{.Host.Security.Rootless}}'
grep -cE '^[0-9a-f]{32}$' /etc/machine-id
```

Expected: exit code 0; at least one test for each of the three requirements (the first `mindhead doctor` of M3-S2, the removal of images of M1-S4, the audit of M2-S2); `true`; `1`. In a container, `/etc/machine-id` can be empty. The variable `MINDHEAD_MACHINE_VALUE` with 32 hexadecimal digits then takes its place (M2-S9-T02b).

## Deliveries

- D1: `mindhead doctor` gives a check result with its cause for each check, and changes no workspace (M6-S4-T01, M6-S4-T02, M6-S4-T03, M6-S4-T03b, M6-S4-T03c, M6-S4-T03d, M6-S4-T04).
- D2: `mindhead doctor <host> --deep` does the seven steps with the container options of a workspace, and leaves nothing on the host (M6-S4-T05, M6-S4-T05b, M6-S4-T06, M6-S4-T06b, M6-S4-T13).
- D3: The fault report has the parts of table 5 of Diagnostics and no secret (M6-S4-T07, M6-S4-T07b, M6-S4-T08, M6-S4-T09).
- D4: `mindhead prune` removes only old Mindhead objects that no workspace uses (M6-S4-T10, M6-S4-T10b).
- D5: `mindhead logs` and `mindhead report-fault` work without a controller, and `mindhead token replace` prints a new sign-in link (M6-S4-T09, M6-S4-T09b, M6-S4-T12, M6-S4-T12b). `mindhead recover`, `mindhead downgrade` and `mindhead backup` come in M6-S5 with their part of CLI-63 and CLI-64.
- D6: A safe reader and a writer for backup archives are ready for M6-S5 (M6-S4-T11).
- D7: Each event of table 2 of Diagnostics comes into the log through its subsystem (M6-S4-T14), and one script shows the sprint (M6-S4-T15).

## Tasks

### M6-S4-T01 Give one result for each check of a host

- Size: medium
- Depends on: none
- Implements: DGN-25, DGN-49
- Read: docs/specs/quality/diagnostics.md section 4.6 with table 3; docs/specs/interfaces/server-interface.md table 16 row `Check`
- Files: create `src/controller/diagnostics/host-checks.ts`; create `src/controller/diagnostics/host-checks.test.ts`; create `src/controller/diagnostics/host-reads.ts`; change `src/controller/hosts/calls.ts`; change `src/controller/hosts/calls.test.ts`
- Gives:
  - `HOST_CHECKS` in `src/controller/diagnostics/host-checks.ts`: `const HOST_CHECKS: readonly { id: string; label: string }[] // nine entries`
  - `HostReads` in `src/controller/diagnostics/host-checks.ts`: `type HostReads = { facts: Outcome<HostFacts, string>; nested: NestedEngineAnswer; volumesFreeBytes: Known<number>; images: Outcome<{ missing: string[] }>; hostTime: Outcome<number>; controllerTime: number }`
  - `hostChecks` in `src/controller/diagnostics/host-checks.ts`: `hostChecks(reads: HostReads): Check[]`
  - `readHost` in `src/controller/diagnostics/host-reads.ts`: `readHost(controller: Controller, hostId: string): Promise<Outcome<HostReads, "not_found" | "not_supported">>`
- Uses:
  - `Check` in `src/shared/api/hosts.ts`: `type Check = { id: string; label: string; result: "ok" | "fail" | "not known"; cause?: string }` (M3-S2-T06)
  - `HostFacts` in `src/controller/hosts/examination.ts`: `type HostFacts = { engine: EngineFacts; system: SystemFacts; mark: Known<string>; at: number }` (M1-S2-T06)
  - `examineHost` in `src/controller/hosts/examination.ts`: `examineHost(access: HostAccess, records: HostRecords, hostId: string): Promise<Outcome<HostFacts, ExaminationFailure>>` (M1-S2-T05)
  - `engineIsOldEnough` in `src/controller/hosts/examination.ts`: `engineIsOldEnough(facts: EngineFacts): Known<boolean>` (M1-S2-T05)
  - `readHostProgram` in `src/controller/engine-results/engine.ts`: `readHostProgram(route: HostRoute, clock: Clock, argv: readonly string[], timeLimitMs: number): Promise<Outcome<CommandOutput, never>>` (M1-S1-T07)
  - `readLoad` in `src/controller/hosts/load.ts`: `readLoad(route: HostRoute, clock: Clock, volumeLocation: Known<string>, starts: { inProgress: number; failedInLastHour: number }): Promise<HostLoad>` (M1-S2-T11)
  - `decideNestedEngine` in `src/controller/nested-engine/host-conditions.ts`: `decideNestedEngine(facts: HostFacts | undefined): NestedEngineAnswer` (M2-S10-T10)
  - `listMindheadImages` in `src/controller/images/image-list.ts`: `listMindheadImages(engine: EngineAccess): Promise<Outcome<MindheadImage[], EngineRefusal>>` (M1-S4-T01)
  - `hostHandlers` in `src/controller/hosts/calls.ts`: `hostHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T06)
  - `HostService.access` in `src/controller/hosts/host-service.ts`: `access(hostId: string): Outcome<HostAccess, "not_found" | "not_supported">` (M1-S2-T08)
  - `makeKeepRules` in `src/controller/images/keep-rules.ts`: `makeKeepRules(controller: Controller, hostId: string): Outcome<KeepRules, "store_failed">` (M3-S16-T09)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)

**Goal.** `host.probe` gives nine check results for a host, and a check without an answer is `not known` and never `fail`.

**Steps**
1. In `host-checks.ts`, export `HOST_CHECKS` with these identifiers and labels in this sequence: `connection` `Connection`, `engine` `Engine`, `support-level` `Support level`, `seccomp` `Seccomp`, `user-ids` `User identifiers`, `nested-engine` `Nested engine`, `resources` `Resources`, `images` `Images`, `clock` `Clock`.
2. Export `HostReads` and the pure function `hostChecks`. If `facts` is not `success`, `connection` is `fail` for `failure` and `not known` for `unknown`, with the cause of the read. Each other check is then `not known` with the cause `The host gave no answer.`
3. Else `connection` is `ok` with `The host answered.` A value of `HostFacts` with `known: false` gives `not known` with its cause. Each result has a cause, also `ok`. `engine` is `fail` if `engineIsOldEnough` is known as `false`. Its text is `Podman 5.2.1, rootless` or `Docker 28.0.0, with root`.
4. `support-level`: `ok` with `supported` for `x86_64` with rootless Podman or with Docker as root, else `fail` with `experimental: <processor>, <engine>`. `seccomp`: `ok` if `engine.seccomp` and `system.kernelSeccomp` are known as `true`, `fail` if one is known as `false`.
5. `user-ids` is `ok` for a known `engine.userNamespace`: `false` gives `The user identifiers of a container are those of the host.` and `true` gives `The user identifiers of a container are different from those of the host.`
6. `nested-engine`: `possible` is `ok`, `not_possible` is `fail` with `<condition>: <repair>` for each condition, `not_known` is `not known`. `resources` is `ok` with `<n> processors, <n> MiB memory, <n> MiB free for volumes`. `images` is `fail` with `Absent: <names>` if `missing` has a name.
7. `clock`: `CLOCK_WARNING_MS = 60000 // DGN-49`. A known difference is `ok`. Its cause is `The difference is <n> s.` From 60000 ms, it is `Warning: the clock of the host is <n> s behind.` or `... <n> s ahead.` An `unknown` or a `failure` of `hostTime` or `images` gives `not known`.
8. In `host-reads.ts`, export `readHost`. It takes the access from `controller.hosts.access` and calls `examineHost`, `decideNestedEngine`, `readLoad`, `makeKeepRules` with `listMindheadImages` (`missing` has the names of `currentNames` that are not on the host), and `readHostProgram` with `["date", "+%s"]` and 10000 ms. `controllerTime` is the middle of the times before and after `date`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-25: each check passes, fails and is not known` | `src/controller/diagnostics/host-checks.test.ts` | A table has for each of the nine identifiers one set of reads for `ok`, for `fail` and for `not known`. `user-ids`, `resources` and `clock` have no set for `fail`. The 24 results have the expected `result`, and no `cause` is empty. |
| `DGN-25: a host without an answer gives not known for each other check` | same | `facts` is `unknown("no_answer", "x")`. There are nine results in the sequence of `HOST_CHECKS`, and each one has `not known`. |
| `DGN-49: 60 seconds give a warning and 59 do not` | same | A difference of 59000 ms gives `ok` with `The difference is 59 s.` The differences 60000 and -60000 ms give `ok` with a cause that starts with `Warning: the clock of the host is 60 s`. |
| `DGN-25: host.probe reads the host again` | same | `makeFakeEngine` has a rule for `info` with the version 5.2.1. After the first answer of `host.probe`, the rule gives 5.3.0. The cause of `engine` contains `5.2.1` in the first answer and `5.3.0` in the second one. |

**Acceptance**

```sh
bun test src/controller/diagnostics/host-checks.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `hostChecks` runs no command and reads no clock.
- [ ] In `calls.ts`, `host.probe` gives `hostChecks` of `readHost` as `checks` and the facts. It then calls `examine` of `controller.hosts` as before, so that the state of the host follows.
- [ ] The test of M3-S2-T06 for `host.probe` in `src/controller/hosts/calls.test.ts` expects the nine checks.
- [ ] The nine identifiers are in `HOST_CHECKS` only.

**Common mistakes.** A fact that is not known is not a bad value: `seccomp` with `known: false` is `not known`, and only `value: false` is `fail`.

### M6-S4-T02 Print the host examination with doctor

- Size: medium
- Depends on: M6-S4-T01
- Implements: DGN-27, HST-32
- Secondary: DGN-25, CLI-2
- Read: docs/specs/interfaces/command-line.md table 1 rows `doctor`; docs/specs/hosts/hosts.md section 4.6, the last three paragraphs
- Files: create `src/cli/commands/doctor.ts`; create `src/cli/commands/doctor.test.ts`; change `src/cli/commands/host.ts`; change `src/cli/commands/host.test.ts`; change `src/cli/command.ts`; create `tests/e2e/doctor.test.ts`
- Gives:
  - `DOCTOR_COMMANDS` in `src/cli/commands/doctor.ts`: `const DOCTOR_COMMANDS: CommandSpec[]`
  - `checkRows` in `src/cli/commands/doctor.ts`: `checkRows(checks: Check[]): string[][] // identifier, result and cause of each check`
  - `doctorCode` in `src/cli/commands/doctor.ts`: `doctorCode(checks: Check[], deciding: readonly string[]): 0 | 1 | 2`
- Uses:
  - `HOST_COMMANDS` in `src/cli/commands/host.ts`: `const HOST_COMMANDS: CommandSpec[]` (M3-S2-T06b)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `table` in `src/cli/output.ts`: `table(columns: string[], rows: string[][]): string` (M3-S2-T04)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `selectHost` in `src/cli/select.ts`: `selectHost(name: string, hosts: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `host.probe` in `src/shared/api/hosts.ts`: `host.probe({ id: string; deep?: boolean }): { checks: Check[]; facts?: HostFacts }` (M3-S2-T06)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)

**Goal.** `mindhead doctor` shows each check of each host, ends with a code that a script can use, and changes no workspace.

**Steps**
1. In `doctor.ts`, export `DOCTOR_COMMANDS` with `doctor`. Move the command out of `HOST_COMMANDS`, with its tests, and add `DOCTOR_COMMANDS` to `COMMANDS`.
2. Without a name, call `host.probe` for each host of `state` at the same time. With a name, look for it with `selectHost` and `selectWorkspace`. For each host, print the line `<host name>:` and then `table(["CHECK", "RESULT", "CAUSE"], checkRows(checks))`.
3. If a host and a workspace have the name, print `"<name>" is a host and a workspace. Next step: give the identifier.` with the two identifiers on standard error, call no method, and end with 1 (CLI-2). For a workspace name, end with 1 and the code `function-not-available` until T03d.
4. Export `doctorCode`. It gives 1 if a check of `deciding` is `fail`, else 2 if one is `not known` or absent, else 0. Without `--deep`, `deciding` is `["engine", "seccomp"]` (HST-32). For more than one host, 1 comes before 2 and 2 before 0. The other checks do not change the code.
5. If a call fails, print its error on standard error, continue with the other hosts, and count the host with the code 1 for the outcome `failure` and 2 for `not known`.
6. With `--json`, print `{ "hosts": [{ "id", "name", "checks", "facts" }] }`.
7. Each `runCli` of the end-to-end test has the option `{ home: target.home }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-32: the exit code follows the engine and seccomp` | `src/cli/commands/doctor.test.ts` | `makeCliBench` has a target that answers `state` and `host.probe`. `run(["doctor", "a"])` with all checks `ok` gives 0. `seccomp` with `fail` gives 1. `engine` with `not known` gives 2. `images` and `nested-engine` with `fail` give 0. |
| `DGN-25: each check is in the table with its cause` | same | `stdout` has one line for each of the nine identifiers. The line of `clock` has `not known` and `The host gave no answer.` |
| `CLI-2: a name of a host and a workspace stops the command` | same | A host and a workspace have the name `attic`. The exit code is 1, `stderr` has the two identifiers, and the target got no `host.probe`. |
| `DGN-27: doctor changes no workspace` | `tests/e2e/doctor.test.ts` | Two workspaces of `startScriptedWorkspace` run. After `runCli(["doctor"], { home: target.home })`, the identifiers, the start times and the states of all containers with the label `mindhead.managed=1` are equal to those before it, and `state` gives the same two workspace objects. |

**Acceptance**

```sh
bun test src/cli/commands/doctor.test.ts
bun test tests/e2e/doctor.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The words `ok`, `fail` and `not known` are the same in the table and in the JSON.
- [ ] Without `--deep`, the only write on a host is the host mark of HST-18.

### M6-S4-T03 Limit the examination of one workspace

- Size: small
- Depends on: M6-S4-T01
- Implements: DGN-30
- Secondary: DGN-31
- Read: docs/specs/quality/diagnostics.md section 4.6 table 4
- Files: create `src/controller/diagnostics/workspace-examination.ts`; create `src/controller/diagnostics/workspace-examination.test.ts`
- Gives:
  - `WORKSPACE_CHECKS` in `src/controller/diagnostics/workspace-examination.ts`: `const WORKSPACE_CHECKS: readonly { id: string; label: string }[] // eleven entries`
  - `ExaminationSources` in `src/controller/diagnostics/workspace-examination.ts`: `type ExaminationSources = Record<string, () => Promise<Outcome<string, "bad_value">>> // one source for each identifier of WORKSPACE_CHECKS`
  - `examineWorkspace` in `src/controller/diagnostics/workspace-examination.ts`: `examineWorkspace(sources: ExaminationSources, clock: Clock): Promise<Check[]>`
- Uses:
  - `Check` in `src/shared/api/hosts.ts`: `type Check = { id: string; label: string; result: "ok" | "fail" | "not known"; cause?: string }` (M3-S2-T06)

**Goal.** An examination of one workspace ends in at most 30 seconds, and a source without an answer gives `not known`.

**Steps**
1. Export `WORKSPACE_CHECKS` with these identifiers and labels: `stored-state` `Stored state`, `shown-state` `Shown state`, `containers` `Containers`, `link` `Link`, `supervisor-version` `Supervisor`, `agent` `Agent`, `nested-engine` `Nested engine`, `gate-route` `Connection through the gate`, `volumes` `Volumes`, `last-start` `Last failed start`, `last-audit` `Last audit`.
2. Export `ExaminationSources` and `examineWorkspace`. It calls all sources at the same time and gives the results in the sequence of `WORKSPACE_CHECKS`.
3. `success` gives `ok` with the value as the cause. `failure("bad_value", <text>)` gives `fail` with the text. `unknown` gives `not known` with its message. A source that throws gives `not known` with `The examination of this value ended with an error.`
4. `EXAMINATION_LIMIT_MS = 30000 // DGN-30`. Start one timer with `clock.after` for the whole examination. At its end, each source without an answer gives `not known` with `No answer in 30 seconds.` A later answer has no effect.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-31: each value of table 4 is there` | `src/controller/diagnostics/workspace-examination.test.ts` | Each source gives `success("<its identifier>")`. The result has the eleven identifiers in the sequence of `WORKSPACE_CHECKS`, each with `ok` and its identifier as the cause. |
| `DGN-30: a source without an answer gives not known` | same | The sources `containers` and `agent` never end. After `advance(30000)` the promise ends. These two are `not known` with `No answer in 30 seconds.`, and the other nine are `ok`. |
| `DGN-30: a late answer changes nothing` | same | The source `agent` ends after the result came. The returned list is equal to its copy from before. |
| `DGN-31: a known bad value is fail` | same | `failure("bad_value", "The main container does not run.")` of `containers` gives `fail` with this text. |

**Acceptance**

```sh
bun test src/controller/diagnostics/workspace-examination.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The time limit is for the whole examination and not for each source.

### M6-S4-T03b Connect through the gate to one destination

- Size: medium
- Depends on: M6-S4-T03
- Implements: none
- Secondary: DGN-31
- Read: docs/specs/quality/diagnostics.md section 4.6 table 4; docs/specs/isolation/network-access.md section 4, the parts about the gate
- Files: change `src/supervisor/gate/gate-check.ts`; change `src/supervisor/gate/gate-check.test.ts`; change `src/shared/link/schemas.ts`; change `src/supervisor/supervisor.ts`; change `src/supervisor/supervisor.test.ts`
- Gives:
  - `mindhead gate-check` in `src/supervisor/gate/gate-check.ts`: `mindhead gate-check <address> [--route <host> <port>] // with --route, one line of JSON { "result": "ok" | "refused" | "no_answer", "text": string } and the exit code 0 for each result`
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; access?: "owner"; version?: string } // also repository, terminals, supports, prompted, protocol, instance, revision of M2-S5-T02b, M2-S9-T04`
- Uses:
  - `runSupervisorProgram` in `src/supervisor/main.ts`: `runSupervisorProgram(argv: string[], env: Record<string, string | undefined>): Promise<number>` (M2-S3-T02)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)

**Goal.** The program of the container tells if a destination is reachable through the gate, and sends no data to it.

**Steps**
1. In `gate-check.ts`, give the word `gate-check` the option `--route <host> <port>`. Without the option, the word does the same as before. `runSupervisorProgram` gives all arguments after the word to this file already.
2. With the option, connect to `<address>:3128`, send `CONNECT <host>:<port> HTTP/1.1`, `Host: <host>:<port>` and an empty line, read the first line of the answer, and close the connection.
3. The status 200 gives `ok` with `Connected to <host>:<port>.` Each other status gives `refused` with `The gate refused <host>:<port>: <status>.` No connection, or no complete line in 10000 ms, gives `no_answer` with the cause. Take the time from a `Clock`.
4. A host or a port that is not correct (an empty host, a port outside 1 to 65535) prints `mindhead gate-check <address> [--route <host> <port>]` on standard error and exits with 1.
5. In `schemas.ts`, add the optional field `version` to the answer of `hello` (addition to the specification: table 4 of Diagnostics asks for the product version of the supervisor). In `supervisor.ts`, fill it with `PRODUCT_VERSION`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-31: a permitted destination gives ok` | `src/supervisor/gate/gate-check.test.ts` | A server of the test answers `HTTP/1.1 200 OK`. The result is `ok` with `Connected to example.org:443.`, and the server got no byte after the empty line. |
| `DGN-31: a refused destination has the status` | same | The answer `HTTP/1.1 403 Forbidden` gives `refused` with `The gate refused example.org:443: 403.` |
| `DGN-31: a gate without an answer gives no_answer` | same | The server accepts the connection and sends nothing. After `advance(10000)`, the result is `no_answer`. A closed port also gives `no_answer`. |
| `DGN-31: hello has the product version` | `src/supervisor/supervisor.test.ts` | A `LinkSession` on `control.sock` gets an answer to `hello` whose `version` is `PRODUCT_VERSION`. |

**Acceptance**

```sh
bun test src/supervisor/gate/gate-check.test.ts
bun test src/supervisor/supervisor.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The program sends only the request `CONNECT` and its empty line.

### M6-S4-T03c Read the values of a workspace examination

- Size: medium
- Depends on: M6-S4-T03b
- Implements: DGN-31
- Read: docs/specs/quality/diagnostics.md section 4.6 table 4; docs/specs/interfaces/server-interface.md row `workspace.examine`
- Files: create `src/controller/diagnostics/workspace-sources.ts`; create `src/controller/diagnostics/workspace-sources.test.ts`; change `src/shared/api/workspaces.ts`; change `src/controller/lifecycle/calls.ts`
- Gives:
  - `openExaminationSources` in `src/controller/diagnostics/workspace-sources.ts`: `openExaminationSources(controller: Controller, workspaceId: string): Outcome<ExaminationSources, "not_found">`
  - `workspace.examine` in `src/shared/api/workspaces.ts`: `workspace.examine({ id: string }): { checks: Check[] }`
- Uses:
  - `ExaminationSources` in `src/controller/diagnostics/workspace-examination.ts`: `type ExaminationSources = Record<string, () => Promise<Outcome<string, "bad_value">>> // one source for each identifier of WORKSPACE_CHECKS` (M6-S4-T03)
  - `examineWorkspace` in `src/controller/diagnostics/workspace-examination.ts`: `examineWorkspace(sources: ExaminationSources, clock: Clock): Promise<Check[]>` (M6-S4-T03)
  - `WORKSPACE_CHECKS` in `src/controller/diagnostics/workspace-examination.ts`: `const WORKSPACE_CHECKS: readonly { id: string; label: string }[] // eleven entries` (M6-S4-T03)
  - `Check` in `src/shared/api/hosts.ts`: `type Check = { id: string; label: string; result: "ok" | "fail" | "not known"; cause?: string }` (M3-S2-T06)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `lifecycleHandlers` in `src/controller/lifecycle/calls.ts`: `lifecycleHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T08)
  - `readLastAudit` in `src/controller/containers/audit-record.ts`: `readLastAudit(store: Store, workspaceId: string): Found<StoredAudit>` (M2-S2-T08)
  - `mindhead gate-check` in `src/supervisor/gate/gate-check.ts`: `mindhead gate-check <address> [--route <host> <port>] // with --route, one line of JSON { "result": "ok" | "refused" | "no_answer", "text": string } and the exit code 0 for each result` (M6-S4-T03b)
  - `viewsOf` in `src/controller/components/workspace-access.ts`: `viewsOf(controller: Controller): WorkspaceView[]` (M3-S1-T08b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `failedStartKind` in `src/shared/records/runs.ts`: `const failedStartKind: RecordKind<FailedStartRecord>` (M0-S3-T05)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)

**Goal.** The method `workspace.examine` gives each value of table 4 of Diagnostics and changes nothing.

**Steps**
1. In `workspace-sources.ts`, export `openExaminationSources`. `stored-state` and `shown-state` come from `viewsOf`, `last-start` from the newest record of the kind `failedStart`, and `last-audit` from `readLastAudit`: a failed audit is `failure("bad_value", <names of the failed checks>)`, and no record is `success("none")`. The engine is that of `controller.lifecycle.hostOf`.
2. `containers` reads `inspect` for each name of the workspace: `<name>: running` or `<name>: <state>`. A container that does not run, or is absent, in a `running` workspace is `failure("bad_value", ...)`. `volumes` gives `<name>: <n> MiB` from `system df --verbose --format json` of the engine; a size that is absent is `not known` in the text.
3. `link` reads the status of the link that `controller.lifecycle.links.get` gives: `open, last answer <n> s ago` with `lastAnswerAt` of the view, or `failure("bad_value", "<state>: <cause>")`. `supervisor-version` gives `Mindhead <version>, protocol <n>` of `hello` in this status, and `agent` its agent state and terminal. Without an open link, the two are `unknown`.
4. `nested-engine` requests `engine.wait` with `{ details: true }`: `ready: false` is a bad value with its cause. `gate-route` runs `mindhead gate-check <address of the gate> --route` with `exec` in the main container: `refused` is a bad value, `no_answer` is `unknown`. The destination is the first one of the allowlist without `*`, else the host of the harness provider, with the port 443.
5. A workspace without a nested engine, or without a gate, gives `success("This workspace has none.")` for its check.
6. Define the method `workspace.examine` with the class `read` and the parameters of table 20 of Server interface. Its handler gives the result of `examineWorkspace`. An absent workspace gives `object-not-known`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-31: the sources read the store, the engine and the supervisor` | `src/controller/diagnostics/workspace-sources.test.ts` | `startTestController` with the `programs` of `makeFakeEngine` has a `running` workspace with a gate, and `connect` gives it a test supervisor. The fake engine answers `gate-check` with `ok`. The eleven checks are `ok`, `stored-state` has `running`, and `last-start` has `none`. |
| `DGN-31: a stopped container and a refused destination are bad values` | same | `inspect` of the main container gives `exited`, and `gate-check` gives `refused`. `containers` and `gate-route` are `fail`, with `exited` and `The gate refused` in their causes. |
| `DGN-31: an absent workspace is refused` | same | The handler gives `failure` with `object-not-known`, and `calls()` of the fake engine is empty. |

**Acceptance**

```sh
bun test src/controller/diagnostics/workspace-sources.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No source sends a command that starts, stops or changes an object.

### M6-S4-T03d Print the examination of one workspace

- Size: small
- Depends on: M6-S4-T02, M6-S4-T03c
- Implements: none
- Secondary: DGN-27, DGN-31
- Read: docs/specs/interfaces/command-line.md table 1 row `doctor <workspace>`; docs/specs/quality/diagnostics.md requirements DGN-27 and DGN-31
- Files: change `src/cli/commands/doctor.ts`; change `src/cli/commands/doctor.test.ts`; change `tests/e2e/doctor.test.ts`
- Gives: none
- Uses:
  - `workspace.examine` in `src/shared/api/workspaces.ts`: `workspace.examine({ id: string }): { checks: Check[] }` (M6-S4-T03c)
  - `DOCTOR_COMMANDS` in `src/cli/commands/doctor.ts`: `const DOCTOR_COMMANDS: CommandSpec[]` (M6-S4-T02)
  - `checkRows` in `src/cli/commands/doctor.ts`: `checkRows(checks: Check[]): string[][] // identifier, result and cause of each check` (M6-S4-T02)
  - `doctorCode` in `src/cli/commands/doctor.ts`: `doctorCode(checks: Check[], deciding: readonly string[]): 0 | 1 | 2` (M6-S4-T02)
  - `WORKSPACE_CHECKS` in `src/controller/diagnostics/workspace-examination.ts`: `const WORKSPACE_CHECKS: readonly { id: string; label: string }[] // eleven entries` (M6-S4-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)

**Goal.** `mindhead doctor <workspace>` prints the real condition of one workspace and changes nothing.

**Steps**
1. In `doctor.ts`, call `workspace.examine` for the name of a workspace, in the place of the error `function-not-available`. Print the line `<workspace name>:` and the table with `checkRows`.
2. End with the code of `doctorCode` with all identifiers of the answer: 1 for a `fail`, else 2 for a `not known`, else 0. This code is an addition to the specification.
3. `--deep` with the name of a workspace ends with 1 and `--deep examines a host. Next step: give the name of a host.`
4. With `--json`, print `{ "workspace": { "id", "name", "checks" } }`.
5. Each `runCli` of the end-to-end test has the option `{ home: target.home }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-31: the table has each value with its cause` | `src/cli/commands/doctor.test.ts` | The target of `makeCliBench` answers `workspace.examine` with eleven checks, `agent` with `not known` and `No answer in 30 seconds.` `stdout` has eleven lines after the header, the line of `agent` has this cause, and the exit code is 2. |
| `DGN-31 DGN-27: a real workspace is examined without a change` | `tests/e2e/doctor.test.ts` | `runCli(["doctor", workspace.name], { home: target.home })` prints the eleven identifiers, and the line of `containers` has `running`. The identifiers and the start times of the containers of the workspace are equal before and after it. |

**Acceptance**

```sh
bun test src/cli/commands/doctor.test.ts
bun test tests/e2e/doctor.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `2 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The command sends only `state` and `workspace.examine`.

### M6-S4-T04 Do the audit again on request

- Size: medium
- Depends on: M6-S4-T03d
- Implements: DGN-32
- Read: docs/specs/quality/diagnostics.md requirement DGN-32; docs/specs/interfaces/server-interface.md row `workspace.audit`
- Files: create `src/controller/diagnostics/audit-again.ts`; create `src/controller/diagnostics/audit-again.test.ts`; change `src/controller/lifecycle/calls.ts`; change `src/cli/commands/workspaces.ts`; change `tests/e2e/doctor.test.ts`
- Gives:
  - `auditAgain` in `src/controller/diagnostics/audit-again.ts`: `auditAgain(controller: Controller, workspaceId: string): Promise<Outcome<{ at: number; containers: { name: string; role: string; checks: Check[] }[] }, "not_found" | "not_running">>`
- Uses:
  - `createAudit` in `src/controller/containers/audit.ts`: `createAudit(deps: AuditDeps): Audit` (M2-S2-T07)
  - `auditRecorder` in `src/controller/containers/audit-record.ts`: `auditRecorder(store: Store, workspaceId: string): (result: AuditResult) => Promise<Outcome<true, string>>` (M2-S2-T08)
  - `readLastAudit` in `src/controller/containers/audit-record.ts`: `readLastAudit(store: Store, workspaceId: string): Found<StoredAudit>` (M2-S2-T08)
  - `linkKernelReport` in `src/controller/containers/kernel-report.ts`: `linkKernelReport(link: WorkspaceLink): KernelReportSource` (M2-S5-T14)
  - `personNotices` in `src/controller/supervision/person-notices.ts`: `personNotices(controller: Controller): PersonNotices` (M5-S2-T05b)
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]` (M3-S2-T08b)
  - `checkRows` in `src/cli/commands/doctor.ts`: `checkRows(checks: Check[]): string[][] // identifier, result and cause of each check` (M6-S4-T02)
  - `openLink` in `src/controller/lifecycle/control.ts`: `openLink(controller: Pick<Controller, "lifecycle">, workspaceId: string): Found<WorkspaceLink>` (M2-S8-T10)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** `mindhead audit <workspace>` reads the containers at this moment and names each check that fails.

**Steps**
1. In `audit-again.ts`, export `auditAgain`. It calls the audit of `createAudit` for the main container, the gate and the engine container that the workspace has, with `linkKernelReport` of the link of `openLink`. Its `record` keeps the `AuditResult` for the answer and then calls `auditRecorder`. It takes no result from the store.
2. Without a `running` workspace, give `failure("not_running", "The workspace does not run. Next step: mindhead start <name>")`.
3. Convert each check of the kept result: the `state` `ok` gives `ok`, `fail` gives `fail` and `not_known` gives `not known`. The label is the identifier of the check, and the cause is `<requirement>: <found>`. A failed audit is thus a `success` of this function. Without a kept result, give the outcome of the audit.
4. For a `fail`, call `tell` of `personNotices` with the key `audit-<workspace identifier>`, what `The audit of "<name>" failed.`, the names of the failed checks as the cause and the next step `mindhead audit <name>`. A result without a `fail` calls `end` with this key. Stop no container and change no state of the workspace.
5. In `calls.ts`, let the handler of `workspace.audit` call `auditAgain`. `not_found` gives `object-not-known` and `not_running` gives `state-not-permitted`.
6. In `workspaces.ts`, `audit` prints for each container the line `<name> (<role>):` and the table of T02 with `checkRows`. The exit code is 1 for a `fail`, else 2 for a `not known`, else 0.
7. Each `runCli` of the end-to-end test has the option `{ home: target.home }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-32: the audit reads the containers again` | `src/controller/diagnostics/audit-again.test.ts` | On `startTestController` with a connected `running` workspace, the fake engine answers `inspect` with the good report of M2-S2-T01: each check is `ok`. Then the report has `ReadonlyRootfs: false`. The second call has `read-only-root` with `fail`, and `readLastAudit` has the time of the second call. |
| `DGN-32: an engine without an answer gives not known` | same | `inspect` hangs up to its time limit. No check is `ok` or `fail`, and the stored state is still `running`. |
| `DGN-32: a changed container is found` | `tests/e2e/doctor.test.ts` | The test runs `<engine> update --pids-limit 100 <main container>`. `runCli(["audit", workspace.name], { home: target.home })` ends with 1, and the line of the check `pids-limit` has `fail` and `100`. |

**Acceptance**

```sh
bun test src/controller/diagnostics/audit-again.test.ts
bun test tests/e2e/doctor.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The command and the start of a workspace use the audit of `createAudit`.

### M6-S4-T05 Do the steps of a deep examination in sequence

- Size: small
- Depends on: M6-S4-T01
- Implements: HST-27, HST-29
- Read: docs/specs/hosts/hosts.md section 4.6 with table 3
- Files: create `src/controller/hosts/deep-examination.ts`; create `src/controller/hosts/deep-examination.test.ts`
- Gives:
  - `DEEP_STEPS` in `src/controller/hosts/deep-examination.ts`: `const DEEP_STEPS: readonly { id: string; label: string }[] // step-1 to step-7`
  - `DeepStep` in `src/controller/hosts/deep-examination.ts`: `type DeepStep = () => Promise<Outcome<string, string>>`
  - `runDeepSteps` in `src/controller/hosts/deep-examination.ts`: `runDeepSteps(steps: readonly DeepStep[], onStep: (check: Check) => void): Promise<Check[]>`
- Uses:
  - `Check` in `src/shared/api/hosts.ts`: `type Check = { id: string; label: string; result: "ok" | "fail" | "not known"; cause?: string }` (M3-S2-T06)

**Goal.** A deep examination has seven steps in a fixed sequence, and each step has a result.

**Steps**
1. Export `DEEP_STEPS` with the identifiers `step-1` to `step-7` and these labels: `The host makes the images`, `The main container and the engine container start`, `The containers pass the audit`, `The nested engine answers`, `The nested engine makes an image`, `A nested container shares files at /workspace`, `Root in the nested container is not root in the engine container`.
2. Export `runDeepSteps`. It does the steps one after the other. `success` gives `ok`, `failure` gives `fail` and `unknown` gives `not known`, each with the text of the result as the cause. A step that throws gives `not known` with `The step ended with an error.`
3. After the first step that is not `ok`, start no other step. Each step after it is `not known` with `Not done, because step <n> did not succeed.`
4. Call `onStep` with each of the seven results, in the sequence of `DEEP_STEPS`, when the result is known.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-27 HST-29: seven results come in sequence` | `src/controller/hosts/deep-examination.test.ts` | Seven steps give `success`. `onStep` got `step-1` to `step-7`, all `ok`, and each step started after the end of the step before it. |
| `HST-29: a step without an answer is not known` | same | `unknown` in step 3 gives `ok`, `ok`, and then five times `not known`. The last four have `Not done, because step 3 did not succeed.`, and the steps 4 to 7 did not start. |
| `HST-29: a refused step is fail` | same | `failure("x", "The audit failed: user")` in step 3 gives `fail` with this text. |

**Acceptance**

```sh
bun test src/controller/hosts/deep-examination.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The result always has seven entries.

### M6-S4-T05b Start the containers of a deep examination

- Size: medium
- Depends on: M6-S4-T05
- Implements: HST-28
- Secondary: HST-27
- Read: docs/specs/hosts/hosts.md section 4.6 with table 3; docs/specs/controller/components.md requirement CMP-28
- Files: create `src/controller/hosts/deep-steps.ts`; create `src/controller/hosts/deep-steps.test.ts`; change `src/controller/lifecycle/adoption.ts`; change `src/controller/hosts/calls.ts`; change `src/shared/api/state.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `DeepRun` in `src/controller/hosts/deep-steps.ts`: `type DeepRun = { workspaceId: string; hostId: string; engine: HostEngine; context: StartContext; close(): Promise<void> }`
  - `makeDeepSteps` in `src/controller/hosts/deep-steps.ts`: `makeDeepSteps(run: DeepRun): DeepStep[]`
  - `deepExamination` in `src/controller/hosts/deep-steps.ts`: `deepExamination(deps: LifecycleDeps, hostId: string, onStep: (check: Check) => void): Promise<Check[]>`
  - `examinationOf` in `src/controller/hosts/deep-steps.ts`: `examinationOf(deps: LifecycleDeps, hostId: string): Check[] | undefined // the steps that ended, only during an examination`
  - `Host.examination` in `src/shared/api/state.ts`: `examination?: Check[] // a member of Host, the steps of a deep examination that ended`
- Uses:
  - `runDeepSteps` in `src/controller/hosts/deep-examination.ts`: `runDeepSteps(steps: readonly DeepStep[], onStep: (check: Check) => void): Promise<Check[]>` (M6-S4-T05)
  - `hostChecks` in `src/controller/diagnostics/host-checks.ts`: `hostChecks(reads: HostReads): Check[]` (M6-S4-T01)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; before: BeforeStart; keep: boolean; hello?: HelloAnswer; targets: AuditTarget[] }` (M2-S7-T12)
  - `adoptWorkspaces` in `src/controller/lifecycle/adoption.ts`: `adoptWorkspaces(deps: LifecycleDeps, hostId: string, containers: readonly ContainerData[]): Promise<void>` (M2-S8-T08)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `hostObject` in `src/controller/server-interface/state.ts`: `hostObject(controller: Controller, record: HostRecord): Host` (M3-S1-T10)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `createEngineContainer` in `src/controller/nested-engine/engine-container.ts`: `createEngineContainer(engine: HostEngine, input: Parameters<typeof engineContainerSpec>[0]): Promise<Outcome<AuditTarget, string>>` (M2-S10-T06b)
  - `createAudit` in `src/controller/containers/audit.ts`: `createAudit(deps: AuditDeps): Audit` (M2-S2-T07)
  - `linkKernelReport` in `src/controller/containers/kernel-report.ts`: `linkKernelReport(link: WorkspaceLink): KernelReportSource` (M2-S5-T14)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)

**Goal.** The first four steps of a deep examination use the functions of a workspace start, on temporary containers.

**Steps**
1. In `deep-steps.ts`, export the types and functions. The workspace identifier is `doctor-` and 8 characters of `ids.randomId`. A store of `openStore` in a new directory gets a project and a workspace record with the default settings, a nested engine and the network mode `public`. `context.deps` is `deps` with this store and its own `projects`. `close` closes the store and deletes the directory.
2. The steps use the items of `deps.steps` with their names. Step 1 runs `images`. Step 2 runs `containers` and then `createEngineContainer` with the engine image of the record. Write no container option in this file (HST-28). The texts of success are `The images are on the host.` and `The containers run.`
3. Step 3 calls `connect` of `deps.links` and runs the audit of `createAudit` with `linkKernelReport` for the `targets` of the context and the engine container, and with a `record` that stores nothing. Step 4 sends `engine.wait` with `{ details: true }` through `requestRead`: `ready: false` is `failure` with the cause.
4. Until T06, the steps 5 to 7 give `unknown("interrupted", "Not done yet.")`. At its end, `deepExamination` closes the link, removes the containers, the volumes and the networks of `workspaceNames(<identifier>)`, and calls `close`. T06b makes this safe.
5. In `adoption.ts`, ignore each container whose workspace identifier starts with `doctor-`, and log nothing for it. Thus no controller takes a test container as a workspace.
6. In `calls.ts`, `host.probe` with `deep: true` gives the nine checks of `hostChecks` and then the seven of `deepExamination`. If `connection` or `engine` is not `ok`, the seven steps are `not known` with `Not done, because the host examination did not succeed.`
7. Add the optional field `examination` to the schema `Host` (an addition to the specification). `hostObject` takes it from `examinationOf`, which has the steps that ended during a deep examination (API-41). At the end of the call, the field is absent. A second call for the same host during it gives `state-not-permitted`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-27: the state shows each step when it ends` | `src/controller/hosts/deep-steps.test.ts` | `deepExamination` runs with `deps` of `makeLifecycleBench`, whose engine answers each command with success and whose test supervisor holds `engine.wait`. `examinationOf` has `step-1`, `step-2` and `step-3`. After the end of the call, it is `undefined`. |
| `HST-28: the options are those of a workspace` | same | The bench records the `create` commands of a deep examination and of a workspace start with the same settings. After the replacement of the identifiers by `ID` and without the option `--label mindhead.config=...`, the two lists are equal. |
| `HST-27: the adoption ignores a deep examination` | same | `adoptWorkspaces` gets a container with the label `mindhead.workspace=doctor-0a1b2c3d`. The store has no new record, and the log has no new entry. |

**Acceptance**

```sh
bun test src/controller/hosts/deep-steps.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `deep-steps.ts` contains no engine option such as `--cap-drop`.

### M6-S4-T06 Run a nested container in the deep examination

- Size: medium
- Depends on: M6-S4-T05b
- Implements: none
- Secondary: HST-27
- Read: docs/specs/hosts/hosts.md section 4.6 table 3 rows 5 to 7; docs/specs/isolation/nested-engine.md section 4, the parts about user identifiers
- Files: change `src/controller/hosts/deep-steps.ts`; change `src/controller/hosts/deep-steps.test.ts`; create `src/controller/hosts/nested-trial.ts`; create `tests/e2e/doctor-deep.test.ts`
- Gives:
  - `nestedTrial` in `src/controller/hosts/nested-trial.ts`: `nestedTrial(run: DeepRun): { makeImage: DeepStep; shareFiles: DeepStep; readRootUser: DeepStep }`
- Uses:
  - `DeepRun` in `src/controller/hosts/deep-steps.ts`: `type DeepRun = { workspaceId: string; hostId: string; engine: HostEngine; context: StartContext; close(): Promise<void> }` (M6-S4-T05b)
  - `DeepStep` in `src/controller/hosts/deep-examination.ts`: `type DeepStep = () => Promise<Outcome<string, string>>` (M6-S4-T05)
  - `makeDeepSteps` in `src/controller/hosts/deep-steps.ts`: `makeDeepSteps(run: DeepRun): DeepStep[]` (M6-S4-T05b)
  - `deepExamination` in `src/controller/hosts/deep-steps.ts`: `deepExamination(deps: LifecycleDeps, hostId: string, onStep: (check: Check) => void): Promise<Check[]>` (M6-S4-T05b)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; run(args: string[], stdin?: string, options?: { limitMs?: number; signal?: AbortSignal }): ProgramReply } // also facts, inspect, readHostFile, openStream of M2-S5-T06b` (M5-S9-T03)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `targetController` in `src/testing/e2e-target.ts`: `targetController(target: E2eTarget, options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[]; env?: Record<string, string> }): Promise<Controller>` (M6-S2-T06b)
  - `listContainers` in `src/controller/engine-results/container-list.ts`: `listContainers(engine: EngineAccess): Promise<Outcome<ContainerData[], never>>` (M1-S1-T09)
  - `RecordingEngine` in `src/testing/recording-engine.ts`: `class RecordingEngine implements HostEngine` (M2-S1-T01)

**Goal.** The steps 5 to 7 show that a nested container runs, shares files, and has a root without rights outside.

**Steps**
1. In `nested-trial.ts`, export `nestedTrial`. Each command runs with `run` of the `HostEngine` and `["exec", <main container>, ...]`, thus as the user of the agent.
2. `makeImage` (step 5) copies `/opt/mindhead/bin/bun` and `/opt/mindhead/lib` to `/workspace/.mindhead-doctor`, writes there a `Containerfile` with `FROM scratch`, `COPY . /` and `ENTRYPOINT ["/bun"]`, and runs `docker build --tag mindhead-doctor /workspace/.mindhead-doctor`. It downloads nothing.
3. `shareFiles` (step 6) writes `/workspace/.mindhead-doctor/from-main` with the text `main`. A nested container with `--volume /workspace:/workspace` reads this file and writes `/workspace/.mindhead-doctor/from-nested` with the text `nested`. The step succeeds if the nested container printed `main` and the main container reads `nested`.
4. `readRootUser` (step 7) starts a nested container with `--user 0` and `--name mindhead-doctor-root` that waits for 60 seconds. `docker inspect --format {{.State.Pid}}` gives its process. `exec` in the engine container reads the line `Uid:` of `/proc/<pid>/status`. The first number 0 is `failure("root", "Root in the nested container is root in the engine container.")`.
5. An exit code that is not 0 is `failure` with the last 40 lines of the output. No answer of the engine is `unknown`. The texts of success are `The image has <n> bytes.`, `The two containers read the file of the other one.` and `The user identifier is <n>.`
6. In `makeDeepSteps`, use the three steps in the place of `Not done yet.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-27: root in the engine container is a failure` | `src/controller/hosts/deep-steps.test.ts` | A `RecordingEngine` gives `Uid:	0	0	0	0`. Step 7 is `fail` with `Root in the nested container is root in the engine container.` With `100000`, it is `ok` with `The user identifier is 100000.` |
| `HST-27: a lost connection in step 5 is not known` | same | The `RecordingEngine` gives `unknown("no_answer", "x")` for `docker build`. Step 5 is `not known`, and the steps 6 and 7 are `not known` with `Not done, because step 5 did not succeed.` |
| `HST-27: a good host passes the seven steps` | `tests/e2e/doctor-deep.test.ts` | `deepExamination((await targetController(target)).lifecycle, <host identifier>, ...)` gives seven `ok`. `listContainers` has no container whose name contains `doctor-`. |

**Acceptance**

```sh
bun test src/controller/hosts/deep-steps.test.ts
bun test tests/e2e/doctor-deep.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The nested image comes from files of the main container and not from a registry.

### M6-S4-T06b Leave no object of a deep examination on the host

- Size: medium
- Depends on: M6-S4-T06, M6-S4-T02
- Implements: HST-30, HST-31, HST-33
- Secondary: CLI-9
- Read: docs/specs/hosts/hosts.md requirements HST-30, HST-31 and HST-33; docs/specs/controller/components.md requirement CMP-39
- Files: create `src/controller/hosts/deep-cleanup.ts`; create `src/controller/hosts/deep-cleanup.test.ts`; change `src/controller/hosts/deep-steps.ts`; change `src/controller/lifecycle/host-events.ts`; change `src/cli/commands/doctor.ts`; change `src/cli/commands/doctor.test.ts`; change `tests/e2e/doctor-deep.test.ts`
- Gives:
  - `cleanDeepObjects` in `src/controller/hosts/deep-cleanup.ts`: `cleanDeepObjects(deps: LifecycleDeps, hostId: string, skip?: string): Promise<Outcome<{ removed: string[]; stay: { kind: string; name: string; cause: string }[] }, "store_failed">>`
- Uses:
  - `deepExamination` in `src/controller/hosts/deep-steps.ts`: `deepExamination(deps: LifecycleDeps, hostId: string, onStep: (check: Check) => void): Promise<Check[]>` (M6-S4-T05b)
  - `hostCleanupKind` in `src/shared/records/hosts.ts`: `const hostCleanupKind: RecordKind<{ hostId: string; object: "container" | "volume" | "network" | "image"; name: string; projectId?: string }> // key [hostId, object, name]` (M0-S3-T02)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `onHostOnline` in `src/controller/lifecycle/host-events.ts`: `onHostOnline(deps: LifecycleDeps, hostId: string): Promise<void>` (M2-S8-T06b)
  - `RecordingEngine` in `src/testing/recording-engine.ts`: `class RecordingEngine implements HostEngine` (M2-S1-T01)
  - `DOCTOR_COMMANDS` in `src/cli/commands/doctor.ts`: `const DOCTOR_COMMANDS: CommandSpec[]` (M6-S4-T02)
  - `doctorCode` in `src/cli/commands/doctor.ts`: `doctorCode(checks: Check[], deciding: readonly string[]): 0 | 1 | 2` (M6-S4-T02)
  - `DEEP_STEPS` in `src/controller/hosts/deep-examination.ts`: `const DEEP_STEPS: readonly { id: string; label: string }[] // step-1 to step-7` (M6-S4-T05)
  - `Host.examination` in `src/shared/api/state.ts`: `examination?: Check[] // a member of Host, the steps of a deep examination that ended` (M6-S4-T05b)
  - `listContainers` in `src/controller/engine-results/container-list.ts`: `listContainers(engine: EngineAccess): Promise<Outcome<ContainerData[], never>>` (M1-S1-T09)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)

**Goal.** A deep examination leaves no object on the host, also after a failure or an interruption, and an object that stays is named.

**Steps**
1. Before step 2, `deepExamination` writes one record of `hostCleanupKind` with `hostId`, `object` and `name` for each object name of `workspaceNames`, in one transaction of the real store. A failed write ends the examination before a create command.
2. In `deep-cleanup.ts`, export `cleanDeepObjects`. It takes the records of the host whose name contains `mindhead-doctor-`, and removes containers, then volumes, then networks, each by its exact name. An absent object is a success. After each success, it deletes the record.
3. A `failure` or an `unknown` keeps the record, goes into `stay` with its cause, and the next removal continues (CMP-39).
4. Call it at the end of `deepExamination`, also after a failure and an exception, and in `onHostOnline` for the objects of an examination that did not end. Give the workspace identifier of an examination in progress as `skip`: its objects stay.
5. For each entry of `stay`, `deepExamination` adds a check with the identifier `stays-<name>`, the label `Removal`, the result `fail` and the cause `This object stays on <host name>: <kind> <name>. Remove it with: <engine> <kind> rm <name>` (HST-31).
6. In `doctor.ts`, `doctor <host> --deep` calls `host.probe` with `deep: true` and `timeoutMs: 3600000`. During the call, it reads `state` each 2000 ms and prints each new entry of `examination` as `<label>: <result>` on standard error. It prints the tables at the end. `--deep` without a host name ends with 1.
7. With `--deep`, `deciding` of `doctorCode` is `step-1` to `step-7` (HST-33). A check `stays-<name>` also gives 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-30: a failure in step 5 leaves no object` | `src/controller/hosts/deep-cleanup.test.ts` | Step 5 gives `failure`. The `RecordingEngine` got one removal for each name of `workspaceNames`, containers before volumes and volumes before networks, and the store has no record of `hostCleanupKind`. |
| `HST-31: an object that stays is named` | same | The engine refuses one `volume rm`. The other removals occur, and the result has `stays-<name>` with a cause that ends with `podman volume rm <name>`. |
| `HST-30: an interrupted examination is cleaned at the next start` | same | The store has the records of `doctor-0a1b2c3d`, and the engine has these objects and those of `doctor-99999999`. After `onHostOnline`, the first ones were removed, and no command has `doctor-99999999`. |
| `HST-33: the exit code is 0 only for seven successes` | `src/cli/commands/doctor.test.ts` | The target of `makeCliBench` answers `host.probe`. Seven `ok` give 0, a `fail` in step 5 gives 1, and `not known` in step 5 gives 2. |
| `CLI-9 HST-30: doctor --deep starts a test container and leaves nothing` | `tests/e2e/doctor-deep.test.ts` | `runCli(["doctor", <host>, "--deep"], { home: target.home })` exits with 0. `listContainers`, read each 500 ms during it, had a container whose name contains `doctor-`. The lists of containers, volumes and networks are equal before and after it. |
| `HST-30: an interruption in step 2 leaves nothing` | same | `startServe(target.home)` runs the controller. The test ends it with `SIGKILL` when the first container is there, and calls `startServe` again. After 60 seconds or less, the three lists are equal to those from before. |

**Acceptance**

```sh
bun test src/controller/hosts/deep-cleanup.test.ts src/cli/commands/doctor.test.ts
bun test tests/e2e/doctor-deep.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; `3 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] Each removal has an exact name of a record. No removal uses a label or a pattern.

### M6-S4-T07 Write the parts of a fault report

- Size: medium
- Depends on: none
- Implements: DGN-34, DGN-37, DGN-38
- Read: docs/specs/quality/diagnostics.md section 4.7 with table 5
- Files: change `src/shared/tar.ts`; change `src/shared/tar.test.ts`; create `src/controller/diagnostics/fault-report.ts`; create `src/controller/diagnostics/fault-report.test.ts`
- Gives:
  - `tarHeader` in `src/shared/tar.ts`: `tarHeader(entry: { name: string; size: number; mode: number; type?: string }): Uint8Array // one block of 512 bytes, type "0" if absent`
  - `TarEntry` in `src/shared/tar.ts`: `type TarEntry = { name: string; size: number; type: string }`
  - `parseTarHeader` in `src/shared/tar.ts`: `parseTarHeader(block: Uint8Array): Outcome<Found<TarEntry>, "bad_header"> // ABSENT for a block of zeros`
  - `LogChoice` in `src/controller/diagnostics/fault-report.ts`: `type LogChoice = { workspaceId?: string; since: number }`
  - `FaultSources` in `src/controller/diagnostics/fault-report.ts`: `interface FaultSources { versions(): Outcome<string>; hosts(): Outcome<object[]>; counts(): Outcome<object>; log(choice: LogChoice): Outcome<LogEntry[]>; explanations(choice: LogChoice): Outcome<object[]>; badRecords(): Outcome<object[]>; settings(): Outcome<string[]> }`
  - `makeFaultReport` in `src/controller/diagnostics/fault-report.ts`: `makeFaultReport(sources: FaultSources, options: { choice: LogChoice; time: number }): Uint8Array`
- Uses:
  - `makeTar` in `src/shared/tar.ts`: `makeTar(files: readonly { path: string; mode: number; contents: Uint8Array }[]): Uint8Array` (M1-S1-T13)
  - `LogEntry` in `src/shared/log/log-entry.ts`: `type LogEntry = LogInput & { time: string; component: "controller" | "server" | "supervisor" | "gate" }` (M0-S4-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** One function makes an archive of text files with the eight parts of table 5, and names each part that it could not read.

**Steps**
1. In `tar.ts`, export `tarHeader` and let `makeTar` use it. It has the form `ustar`, owner, group and time 0, and names up to 100 bytes. From 8 GiB, it writes the size in the base-256 form.
2. Export `parseTarHeader`. It checks the checksum and the word `ustar`, reads the size in the two forms, and puts the prefix and `/` before the name if there is a prefix. A fault gives `failure("bad_header", <the field>)`.
3. In `fault-report.ts`, export `LogChoice`, `FaultSources` and `makeFaultReport`. The files are, in this sequence: `description.txt`, `versions.txt`, `hosts.json`, `counts.json`, `log.jsonl`, `explanations.json`, `store.json`, `settings.txt`, each with the mode `0600`.
4. If a source does not give `success`, leave its file out. `description.txt` has one line for each part: `<file>: <n> entries. <contents>`, or `<file>: absent. Cause: <cause>` (DGN-38). `<contents>` is the text of table 5.
5. Write each file as UTF-8 and put U+FFFD in the place of U+0000 (DGN-37). A JSON file has two spaces of indentation.
6. `LOG_PART_LIMIT_BYTES = 5242880`. If the log is larger, keep the newest entries, and add the line `log.jsonl: <n> older entries were left out.` to the description. This limit is an addition to the specification.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-37: a tar header is read back` | `src/shared/tar.test.ts` | `parseTarHeader(tarHeader(e))` gives the name and the size of `e` for 0 bytes, 1 byte and 9663676416 bytes. One changed byte gives `bad_header`, and 512 zeros give `found: false`. |
| `DGN-34: the archive has the eight files` | `src/controller/diagnostics/fault-report.test.ts` | Sources with one entry each. `tar -tf -` of `runProgram`, with the archive in a file, prints the eight names in the sequence of step 3, and `store.json` has the kind, the identifier and the cause of the bad record. |
| `DGN-38: a part that is not available is named` | same | `counts`, `explanations` and `badRecords` give `failure("not_readable", "x")`. The archive has the other five files, and `description.txt` has `store.json: absent. Cause: x` and the same line for the other two. |
| `DGN-37: each file is text` | same | A log entry has U+0000 in its cause. Each file decodes with `new TextDecoder("utf-8", { fatal: true })` and has no byte 0. |
| `DGN-34: a large log is cut` | same | A log of 6 MiB gives a part of at most 5242880 bytes that has the newest entry, and the description has the number of the entries that were left out. |

**Acceptance**

```sh
bun test src/shared/tar.test.ts src/controller/diagnostics/fault-report.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A part that cannot be read is never an empty list.
- [ ] `src/shared/tar.ts` is the one place that knows the form of an archive.

**Out of scope.** The sources (T07b), the placeholders and the search for secrets (T08), the command (T09).

**Common mistakes.** Do not write a second tar writer: `makeTar` of the image build is in the same file.

### M6-S4-T07b Read the parts of a fault report without a controller

- Size: medium
- Depends on: M6-S4-T07
- Implements: none
- Secondary: DGN-34, DGN-38
- Read: docs/specs/quality/diagnostics.md section 4.7 with table 5; docs/specs/interfaces/data-model.md table 9
- Files: create `src/controller/store/read-only-store.ts`; create `src/controller/diagnostics/fault-report-sources.ts`; create `src/controller/diagnostics/fault-report-sources.test.ts`
- Gives:
  - `readStoreRows` in `src/controller/store/read-only-store.ts`: `readStoreRows(stateDirectory: string): Outcome<{ schema: number; good: Map<string, StoredRecord<unknown>[]>; bad: BadRecord[] }, "absent" | "not_readable"> // opens the store read-only, never writes`
  - `openFaultSources` in `src/controller/diagnostics/fault-report-sources.ts`: `openFaultSources(directories: MindheadDirectories): FaultSources`
  - `readNames` in `src/controller/diagnostics/fault-report-sources.ts`: `readNames(directories: MindheadDirectories): Outcome<{ projects: string[]; workspaces: string[]; hosts: string[]; branches: string[] }, "not_readable">`
- Uses:
  - `FaultSources` in `src/controller/diagnostics/fault-report.ts`: `interface FaultSources { versions(): Outcome<string>; hosts(): Outcome<object[]>; counts(): Outcome<object>; log(choice: LogChoice): Outcome<LogEntry[]>; explanations(choice: LogChoice): Outcome<object[]>; badRecords(): Outcome<object[]>; settings(): Outcome<string[]> }` (M6-S4-T07)
  - `LogChoice` in `src/controller/diagnostics/fault-report.ts`: `type LogChoice = { workspaceId?: string; since: number }` (M6-S4-T07)
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `readLogEntries` in `src/controller/diagnostics/read-log.ts`: `readLogEntries(stateDirectory: string, selection: { workspace?: string; host?: string; request?: string }): { entries: LogEntry[]; unreadable: number }` (M0-S4-T04)
  - `failedStartKind` in `src/shared/records/runs.ts`: `const failedStartKind: RecordKind<FailedStartRecord>` (M0-S3-T05)
  - `CONTROLLER_SCHEMA_VERSION` in `src/controller/store/store.ts`: `const CONTROLLER_SCHEMA_VERSION = 1` (M0-S2-T01b)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `DEFAULT_GLOBAL_SETTINGS` in `src/shared/global-settings.ts`: `const DEFAULT_GLOBAL_SETTINGS: GlobalSettings` (M1-S5-T11)
  - `splitRows` in `src/controller/store/load-records.ts`: `splitRows(rows: readonly { kind: string; key: string; value: string; revision: number }[], kinds: readonly RecordKind<unknown>[]): { good: Map<string, StoredRecord<unknown>[]>; bad: BadRecord[] }` (M0-S2-T10)
  - `StoredRecord` in `src/controller/store/store.ts`: `type StoredRecord<T> = { readonly parts: readonly string[]; readonly value: T; readonly revision: number }` (M0-S2-T01b)

**Goal.** The parts of a fault report come from the files of the Mindhead directories, also when a controller runs or the store is damaged.

**Steps**
1. In `read-only-store.ts`, export `readStoreRows`. It opens `store.db` with `bun:sqlite` and `readonly: true`, reads the schema version and all rows, closes the database, and splits the rows with `splitRows`. Only files of `src/controller/store/` can import `bun:sqlite`.
2. A controller has the store in the exclusive mode, thus the open fails with `SQLITE_BUSY`. Then copy `store.db` and `store.db-wal` to a temporary directory with the mode `0700`, open the copy, and delete the directory at the end. If the copy fails its read, copy one more time, because a write can come between the two copies.
3. In `fault-report-sources.ts`, export `openFaultSources` and `readNames`. They call `readStoreRows` one time. Its failure is the result of the parts of the store only.
4. `versions` gives `Mindhead <product version>`, `schema <n>`, `protocol <n>` and `<platform> <processor>`, one in each line. `hosts` gives for each host its record without the SSH target, the port and the identity file, but with `ssh: true` or `false`. `counts` gives the number of hosts and projects, and of workspaces and tasks for each state.
5. `log` keeps the entries of `readLogEntries` with the component `controller` or `server` from `since` on. If `unreadable` is above 0, add one line with this number to `versions`. `explanations` gives the records of `failedStartKind` of the choice.
6. `settings` compares the files `config.json` and the records of the kind `setting` with `DEFAULT_GLOBAL_SETTINGS` and gives only the names that differ. A settings file that is not JSON gives `failure`.
7. `readNames` gives the names of the store and, for a host, also its SSH target.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-34: each part comes from a real installation` | `src/controller/diagnostics/fault-report-sources.test.ts` | `openStore` wrote a host with the SSH target `ann@attic`, a project, a failed start and one row with a bad value, and was closed. The seven sources give `success`. `hosts` contains `"ssh":true` and not `ann@attic`, and `badRecords` has one entry. |
| `DGN-34: a store in use is still read` | same | The store of the test is open during the call. `counts` gives `success` with one project, and the temporary directory has no copy after it. |
| `DGN-38: a damaged store leaves the other parts` | same | `store.db` has 4096 random bytes. `counts`, `explanations` and `badRecords` are `failure`. `versions` and `log` are `success`. |

**Acceptance**

```sh
bun test src/controller/diagnostics/fault-report-sources.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No function of this file writes to a Mindhead directory.
- [ ] The value of a setting is in no result.

### M6-S4-T08 Remove names and secrets from a fault report

- Size: medium
- Depends on: M6-S4-T07b
- Implements: DGN-33, DGN-35
- Read: docs/specs/quality/diagnostics.md sections 4.3 and 4.7
- Files: create `src/controller/diagnostics/placeholders.ts`; create `src/controller/diagnostics/placeholders.test.ts`; change `src/controller/diagnostics/fault-report.ts`; create `src/controller/diagnostics/fault-report-private.test.ts`
- Gives:
  - `makePlaceholders` in `src/controller/diagnostics/placeholders.ts`: `makePlaceholders(names: { projects: string[]; workspaces: string[]; hosts: string[]; branches: string[] }): (text: string) => string`
  - `readSecrets` in `src/controller/diagnostics/placeholders.ts`: `readSecrets(directories: MindheadDirectories): Promise<Outcome<Secret[], "unreadable">>`
  - `ReportOptions` in `src/controller/diagnostics/fault-report.ts`: `type ReportOptions = { choice: LogChoice; time: number; names: "placeholders" | "real"; known: ReturnType<typeof readNames>; secrets: Outcome<Secret[], "unreadable"> }`
  - `makeFaultReport` in `src/controller/diagnostics/fault-report.ts`: `makeFaultReport(sources: FaultSources, options: ReportOptions): Outcome<Uint8Array, "secret_found">`
- Uses:
  - `makeFaultReport` in `src/controller/diagnostics/fault-report.ts`: `makeFaultReport(sources: FaultSources, options: { choice: LogChoice; time: number }): Uint8Array` (M6-S4-T07)
  - `FaultSources` in `src/controller/diagnostics/fault-report.ts`: `interface FaultSources { versions(): Outcome<string>; hosts(): Outcome<object[]>; counts(): Outcome<object>; log(choice: LogChoice): Outcome<LogEntry[]>; explanations(choice: LogChoice): Outcome<object[]>; badRecords(): Outcome<object[]>; settings(): Outcome<string[]> }` (M6-S4-T07)
  - `LogChoice` in `src/controller/diagnostics/fault-report.ts`: `type LogChoice = { workspaceId?: string; since: number }` (M6-S4-T07)
  - `openFaultSources` in `src/controller/diagnostics/fault-report-sources.ts`: `openFaultSources(directories: MindheadDirectories): FaultSources` (M6-S4-T07b)
  - `readNames` in `src/controller/diagnostics/fault-report-sources.ts`: `readNames(directories: MindheadDirectories): Outcome<{ projects: string[]; workspaces: string[]; hosts: string[]; branches: string[] }, "not_readable">` (M6-S4-T07b)
  - `createSecretRegistry` in `src/controller/diagnostics/redact.ts`: `createSecretRegistry(): SecretRegistry` (M0-S4-T03)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `failedStartKind` in `src/shared/records/runs.ts`: `const failedStartKind: RecordKind<FailedStartRecord>` (M0-S3-T05)
  - `readPrivateFile` in `src/controller/data-model/private-file.ts`: `readPrivateFile(path: string): Promise<Outcome<Found<string>, "not_readable">>` (M0-S3-T12)
  - `readServerContact` in `src/controller/data-model/server-contact.ts`: `readServerContact(path: string): Promise<Outcome<Found<ServerContact>, "not_readable" | "not_correct">>` (M3-S1-T02)
  - `LoginValues` in `src/controller/logins/credential-store.ts`: `type LoginValues = { files: Record<string, Secret>; accessToken?: Secret; refreshToken?: Secret }` (M3-S7-T02)

**Goal.** A fault report has no secret value and no work of the person, and it has placeholders in the place of names.

**Steps**
1. In `placeholders.ts`, export `makePlaceholders`. Each name gets `project-<n>`, `workspace-<n>`, `host-<n>` or `branch-<n>` with `n` from 1 in the sequence of its list. The function replaces the longest names first, and only where the character before and after the name is not a letter, a digit, `_` or `-`.
2. It also replaces the form of a name in a JSON text and the form of `encodeURIComponent`. The same name gets the same placeholder in all files.
3. Export `readSecrets`. It reads `loginFile` and `keyFile` of `controllerFiles` with `readPrivateFile`: each value of the key file, and the `files`, `accessToken` and `refreshToken` in the JSON text of each value of the login file. It adds the token of `readServerContact`. A file that is not readable or not JSON gives `unreadable`, and an absent file gives no value.
4. In `fault-report.ts`, give `makeFaultReport` the new options. If `secrets` is a failure, leave out `log.jsonl` and `explanations.json` with the cause `The secret values could not be read.`, because they can contain a text of an external program.
5. If `known` is a failure, take the names from the fields `workspace`, `host` and `project` of the log entries, and add the line `Some names can be in this report, because the store was not readable.` to the description.
6. For each file, first replace the secret values with `redact` of `createSecretRegistry`, then the names if `names` is `placeholders`. `failedStartKind` keeps an explanation as one text: write its lines before `Last output:`, and in the place of the output only its size in bytes (DGN-33).
7. At the end, search the bytes of the archive for each secret value. If one is there, give `failure("secret_found", "The report was not written, because a secret value was in it.")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-35: a name is replaced by the same placeholder in each file` | `src/controller/diagnostics/placeholders.test.ts` | The project `lark`, the workspace `lark-fix` and the host `attic` give for `lark, lark-fix, attic, larkspur, "lark"` the text `project-1, workspace-1, host-1, larkspur, "project-1"`. |
| `DGN-35: the report has no name` | `src/controller/diagnostics/fault-report-private.test.ts` | The names `qproj`, `qwork`, `qhost` and `qbranch` are in the store and in a log entry. The bytes of the archive contain none of them. `workspace-1` is in `log.jsonl` and in `explanations.json`. With `names: "real"`, `qwork` is there. |
| `DGN-33: the report has no secret and no work of the person` | same | With `names: "real"`, a login value, a key, the server token, a word of a task prompt and a word of terminal output in an explanation are absent from the archive. |
| `DGN-33: unreadable secret values leave out the external texts` | same | A key file with the text `{` gives an archive without `log.jsonl` and `explanations.json`. `description.txt` has `log.jsonl: absent. Cause: The secret values could not be read.` |
| `DGN-33: a secret that is left stops the report` | same | A source gives a key inside of a Base64 text whose bytes contain the key as they are. The result is `secret_found`. |

**Acceptance**

```sh
bun test src/controller/diagnostics/placeholders.test.ts src/controller/diagnostics/fault-report-private.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The mapping of names to placeholders is not in the archive.
- [ ] The last search examines the bytes that go to the disk.

### M6-S4-T09 Write a fault report without a controller

- Size: small
- Depends on: M6-S4-T08
- Implements: DGN-36
- Secondary: CLI-64, DGN-38
- Read: docs/specs/interfaces/command-line.md table 9 row `report-fault` and requirement CLI-64; docs/specs/quality/diagnostics.md section 4.7
- Files: create `src/cli/commands/report-fault.ts`; create `src/cli/commands/report-fault.test.ts`; change `src/cli/command.ts`
- Gives:
  - `REPORT_COMMANDS` in `src/cli/commands/report-fault.ts`: `const REPORT_COMMANDS: CommandSpec[]`
- Uses:
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `openFaultSources` in `src/controller/diagnostics/fault-report-sources.ts`: `openFaultSources(directories: MindheadDirectories): FaultSources` (M6-S4-T07b)
  - `makeFaultReport` in `src/controller/diagnostics/fault-report.ts`: `makeFaultReport(sources: FaultSources, options: ReportOptions): Outcome<Uint8Array, "secret_found">` (M6-S4-T08)
  - `readNames` in `src/controller/diagnostics/fault-report-sources.ts`: `readNames(directories: MindheadDirectories): Outcome<{ projects: string[]; workspaces: string[]; hosts: string[]; branches: string[] }, "not_readable">` (M6-S4-T07b)
  - `readSecrets` in `src/controller/diagnostics/placeholders.ts`: `readSecrets(directories: MindheadDirectories): Promise<Outcome<Secret[], "unreadable">>` (M6-S4-T08)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)

**Goal.** A person writes a fault report also when no controller runs, and nothing leaves the machine.

**Steps**
1. In `report-fault.ts`, export `REPORT_COMMANDS` with `report-fault <file> [--names] [--workspace name]`, and add them to `COMMANDS`. The command calls `openFaultSources`, `readNames`, `readSecrets` and `makeFaultReport` in its own process, with the entries of the last 24 hours. It starts no server and sends no call.
2. Without `--workspace`, take all entries. With it, find the workspace with `selectWorkspace` in the store. If the store is not readable, accept only an identifier. `--names` keeps the real names.
3. An existing `<file>` ends with 1 and `The file exists. Next step: give a different name.`
4. Write `<file>.part` with the mode `0600` and sync it. Then call `link` to `<file>` and `unlink` for the part, because `rename` would replace a file that exists. A failure deletes the part and ends with 1.
5. Print the full path, the lines of `description.txt`, and `Mindhead sent this file to no one. Read it before you send it.` End with 0, also with absent parts (DGN-38).
6. The tests give `runCli` the option `home` with the `MINDHEAD_HOME` of the test.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-64: report-fault works without a controller and with one` | `src/cli/commands/report-fault.test.ts` | The directories have a store and a log. `runCli(["report-fault", <file>], { home })` exits with 0, and `tar -tf` gives eight names. With `startController` and `serveController` in the test process, a second file has the same eight names. |
| `CLI-64 DGN-38: report-fault works with a damaged store` | same | `store.db` has 4096 random bytes. The exit code is 0, and `stdout` has a line that starts with `store.json: absent. Cause: `. |
| `DGN-36: the command writes only the given file and needs no network` | same | The file has the mode `0600`. `runProgram` runs the command below `unshare --user --map-current-user --net` with a different file name: it exits with 0 too. The hash of each file of the Mindhead directories is equal before and after it. |
| `DGN-36: a file that exists is not replaced` | same | The exit code is 1, `stderr` has `The file exists.`, the bytes of the file are equal, and there is no `.part` file. |

**Acceptance**

```sh
bun test src/cli/commands/report-fault.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The command has no import of `src/server/`.
- [ ] It makes no Mindhead directory if none is there.

**Out of scope.** `backup` without a controller, the third command of CLI-64 (M6-S5).

### M6-S4-T09b Print the log without a controller

- Size: small
- Depends on: M6-S4-T09
- Implements: CLI-64
- Secondary: DGN-12
- Read: docs/specs/interfaces/command-line.md table 9 rows `logs` and requirement CLI-64; docs/specs/quality/diagnostics.md requirements DGN-12 and DGN-13
- Files: create `src/cli/commands/offline-logs.ts`; create `src/cli/commands/offline-logs.test.ts`; change `src/cli/command.ts`
- Gives:
  - `answeringServer` in `src/cli/commands/offline-logs.ts`: `answeringServer(context: CliContext): Promise<ApiClient | undefined> // undefined if no server answers, starts none`
  - `withOfflineLogs` in `src/cli/commands/offline-logs.ts`: `withOfflineLogs(spec: CommandSpec): CommandSpec`
- Uses:
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `CliContext` in `src/cli/command.ts`: `type CliContext = { env: Record<string, string | undefined>; stdin: NodeJS.ReadStream; stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream; cwd: string; clock: Clock; ids: IdSource; connect(): Promise<Outcome<ApiClient, string>> }` (M3-S2-T01)
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }>; demo?: boolean } // demo: the answer of /api/hello, absent before the first call` (M6-S3-T15b)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `readConnection` in `src/cli/server-connection.ts`: `readConnection(directories: MindheadDirectories): Promise<Outcome<Found<ServerConnection>, "contact-file-not-readable">>` (M3-S2-T02)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `readLogEntries` in `src/controller/diagnostics/read-log.ts`: `readLogEntries(stateDirectory: string, selection: { workspace?: string; host?: string; request?: string }): { entries: LogEntry[]; unreadable: number }` (M0-S4-T04)
  - `readNames` in `src/controller/diagnostics/fault-report-sources.ts`: `readNames(directories: MindheadDirectories): Outcome<{ projects: string[]; workspaces: string[]; hosts: string[]; branches: string[] }, "not_readable">` (M6-S4-T07b)
  - `quoteOutside` in `src/cli/quote.ts`: `quoteOutside(text: string, source: string): string` (M3-S2-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)

**Goal.** `mindhead logs` prints the entries of the log files when no controller runs.

**Steps**
1. In `offline-logs.ts`, export `answeringServer`. It reads `readConnection` and calls `state` with `createApiClient` and `timeoutMs: 5000`. A server that does not answer, and an absent file, give `undefined`. It starts no server.
2. Export `withOfflineLogs`. If a server answers, `run` calls the `run` of the given entry. Else it reads the entries with `readLogEntries` for `[workspace]`, `--host` and `--request`. In `COMMANDS`, wrap the entry whose `path` is `["logs"]` with it.
3. Print the newest 200 entries, the oldest one first, each as `<time> <level> <event> <message>`, and with `cause` as a second line. If `unreadable` is above 0, print `<n> lines were not readable.` on standard error.
4. Print the message of an entry with the component `supervisor` with `quoteOutside` and the source `workspace <name or identifier>` (DGN-12).
5. Take the names from `readNames`. If the store is not readable, accept an identifier in the place of a name, and print `The names are not known, because the store is not readable.` on standard error.
6. Without a server, `logs --level <level>` ends with 1 and `No controller runs. Next step: start Mindhead with "mindhead serve", then set the level.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-64: logs prints the entries without a controller` | `src/cli/commands/offline-logs.test.ts` | A log file has 3 entries, 2 of them with the request `r1`. `runCli(["logs", "--request", "r1"], { home })`, with the `MINDHEAD_HOME` of the test, prints 2 entries and exits with 0. After it, there is no server contact file. |
| `CLI-64: logs works with a controller too` | same | With `startController` and `serveController` in the test process, the same command exits with 0, and its output has the same two `event` names. |
| `DGN-12: an entry of a supervisor has its source` | same | A supervisor entry of the workspace `w1` has the message `hello`. The output has a line with `workspace w1` and a line that starts with `> ` and has `hello`. |
| `CLI-64: the level needs a controller` | same | `runCli(["logs", "--level", "debug"], { home })` ends with 1, and `stderr` has `No controller runs.` |

**Acceptance**

```sh
bun test src/cli/commands/offline-logs.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Without a server, the command reads only files.

**Out of scope.** `backup` without a controller, the third command of CLI-64 (M6-S5-T07).

### M6-S4-T10 Remove old images on request

- Size: medium
- Depends on: M6-S4-T06b
- Implements: none
- Secondary: IMG-34
- Read: docs/specs/hosts/images.md requirements IMG-34 to IMG-38; docs/specs/interfaces/server-interface.md row `host.prune`
- Files: change `src/controller/images/keep-rules.test.ts`; change `src/shared/api/hosts.ts`; change `src/controller/hosts/calls.ts`
- Gives:
  - `host.prune` in `src/shared/api/hosts.ts`: `host.prune({ id: string }): { removed: string[]; failed: { name: string; cause: string }[] }`
- Uses:
  - `KeepRules` in `src/controller/images/prune.ts`: `type KeepRules = { currentNames: ReadonlySet<string>; lastGood: ReadonlyMap<string, string>; keptVersions: ReadonlyMap<string, readonly string[]> }` (M1-S4-T02)
  - `listMindheadImages` in `src/controller/images/image-list.ts`: `listMindheadImages(engine: EngineAccess): Promise<Outcome<MindheadImage[], EngineRefusal>>` (M1-S4-T01)
  - `selectOldImages` in `src/controller/images/prune.ts`: `selectOldImages(images: readonly MindheadImage[], keep: KeepRules): MindheadImage[]` (M1-S4-T02)
  - `pruneImages` in `src/controller/images/prune.ts`: `pruneImages(engine: EngineAccess, keep: KeepRules): Promise<Outcome<PruneResult, EngineRefusal>>` (M1-S4-T02)
  - `PruneResult` in `src/shared/prune-view.ts`: `type PruneResult = { removed: { name: string; type: ImageType }[]; failed: { name: string; type: ImageType; known: boolean; cause: string }[] }` (M1-S4-T02)
  - `cleanDeepObjects` in `src/controller/hosts/deep-cleanup.ts`: `cleanDeepObjects(deps: LifecycleDeps, hostId: string, skip?: string): Promise<Outcome<{ removed: string[]; stay: { kind: string; name: string; cause: string }[] }, "store_failed">>` (M6-S4-T06b)
  - `Effects` in `src/controller/server-interface/effects.ts`: `class Effects { register(method: string, read: (params: unknown) => Promise<Outcome<EffectContent, ErrorCode>>): void; get(method: string, params: unknown): Promise<Outcome<Effect, ErrorCode>>; check(method: string, params: unknown, effect: string): Promise<Outcome<true, ErrorCode>> }` (M3-S2-T09)
  - `Controller.effects` in `src/controller/components/start-controller.ts`: `controller.effects: Effects` (M3-S2-T09)
  - `hostHandlers` in `src/controller/hosts/calls.ts`: `hostHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T06)
  - `LifecycleHost` in `src/controller/lifecycle/start.ts`: `type LifecycleHost = { host: HostRecord; access: EngineAccess; engine: HostEngine; status(): HostStatus }` (M2-S7-T01)
  - `makeKeepRules` in `src/controller/images/keep-rules.ts`: `makeKeepRules(controller: Controller, hostId: string): Outcome<KeepRules, "store_failed">` (M3-S16-T09)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)

**Goal.** The method `host.prune` removes the images that no workspace and no rule needs, and gives each result.

**Steps**
1. In `hosts.ts`, define `host.prune` with the class `host` and the parameters and results of table 18 of Server interface.
2. Its handler calls `makeKeepRules`. On success, it calls `pruneImages` with these rules and the `access` of `controller.lifecycle.hostOf(id)`, then `cleanDeepObjects`. `removed` has `<type> <name>` for each image and `<kind> <name>` for each object. `failed` gives the corresponding names and causes, with `not known: ` before the cause of an entry with `known: false`.
3. A host without an answer gives `host-no-answer` with the outcome of the read. Nothing is removed if the list or a rule is not known.
4. Register the effect of `host.prune` with `Effects.register`. It calls `makeKeepRules` first and passes on each result other than a success. Its items are the images of `selectOldImages`, each with the kind `image` and the action `delete`. Its losses are empty.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-34: the current, the last good and the kept images stay` | `src/controller/images/keep-rules.test.ts` | The fake engine has six images: a current one, one that a stopped container uses, a last good one, one of a kept version, and two old ones. `host.prune` gives the two old ones in `removed`, and `calls()` has two `rmi` commands. |
| `IMG-34: a rule that is not known removes nothing` | same | The engine gives no answer to `images`. The method gives the outcome `not known`, and `calls()` has no `rmi`. |
| `IMG-34: the effect has the same names as the removal` | same | `effect.get` for `host.prune` gives two items whose names are equal to those of `removed`. |

**Acceptance**

```sh
bun test src/controller/images/keep-rules.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No engine command of this card has a force option.

**Common mistakes.** Do not call the prune command of the engine. It removes objects of other programs.

### M6-S4-T10b Remove old objects with the command prune

- Size: medium
- Depends on: M6-S4-T10
- Implements: CLI-40
- Secondary: IMG-34, IMG-38
- Read: docs/specs/interfaces/command-line.md table 1 row `prune` and requirements CLI-40 and CLI-47; docs/specs/hosts/images.md requirement IMG-38
- Files: create `src/cli/commands/prune.ts`; create `src/cli/commands/prune.test.ts`; change `src/cli/command.ts`; change `src/shared/prune-view.ts`; create `tests/e2e/prune.test.ts`
- Gives:
  - `PRUNE_COMMANDS` in `src/cli/commands/prune.ts`: `const PRUNE_COMMANDS: CommandSpec[]`
  - `pruneLines` in `src/shared/prune-view.ts`: `pruneLines(hostName: string, result: { removed: { name: string; type: string }[]; failed: { name: string; type: string; known: boolean; cause: string }[] }): string[]`
- Uses:
  - `host.prune` in `src/shared/api/hosts.ts`: `host.prune({ id: string }): { removed: string[]; failed: { name: string; cause: string }[] }` (M6-S4-T10)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `confirmEffect` in `src/cli/confirm.ts`: `confirmEffect(client: ApiClient, method: string, params: object, context: CliContext): Promise<Outcome<string, "refused" | "waits" | ErrorCode>>` (M3-S2-T09b)
  - `confirmResult` in `src/cli/confirm.ts`: `confirmResult(outcome: Outcome<string, "refused" | "waits" | ErrorCode>): CommandResult` (M3-S2-T09b)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `selectHost` in `src/cli/select.ts`: `selectHost(name: string, hosts: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `pruneLines` in `src/shared/prune-view.ts`: `pruneLines(hostName: string, result: PruneResult): string[]` (M1-S4-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)

**Goal.** A person removes the old images and left objects of Mindhead on a host, and sees what went away and what stayed.

**Steps**
1. In `prune.ts`, export `PRUNE_COMMANDS` with `prune [host]`, and add them to `COMMANDS`. Without a host, do the next steps for each host of `state` with the state `online`, and print `<host name>: not examined, <state>` for each other host.
2. Read the effect with `effect.get`. Without items, print `No old objects on <host name>.` and continue with the next host. A read that is not known prints `<host name>: not known. Cause: <cause>` and never the text for no objects.
3. Call `confirmEffect` for `host.prune`. It prints the names and asks (CLI-47). Only then call `host.prune`.
4. In `prune-view.ts`, let `pruneLines` take each text as a type. Split each name of the result at its first space into type and name, set `known: true`, and print the lines of `pruneLines`: the first line has the two numbers, and each removed and each refused object has its line, a refused one with its cause (IMG-38).
5. End with 1 if `failed` has an entry or a call failed, else with 2 if a host is not known, else with 0. A refusal of the question ends with 1 and removes nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-40: prune shows the objects and asks first` | `src/cli/commands/prune.test.ts` | The target of `makeCliBench` gives an effect with `workspace mindhead/workspace:old`. With `terminal: true` and the answer `n`, `stderr` has this name before `Continue? [y/N]`, the exit code is 1, and the target got no `host.prune`. |
| `IMG-38: prune prints each removed image and each failure` | same | The result has one entry in `removed` and one in `failed` with the cause `image is in use`. `stdout` has `attic: 1 images removed, 1 not removed` and a line that ends with `: image is in use`, and the exit code is 1. |
| `CLI-40: a list that is not known is not empty` | same | `effect.get` gives the outcome `not known`. `stdout` has `attic: not known.` and not `No old objects`, and the exit code is 2. |
| `CLI-40 IMG-34: only the unused old image goes away` | `tests/e2e/prune.test.ts` | The host has an old image with the label `mindhead.image=workspace` without a container, a second one with a stopped container, and an image without a label. After `runCli(["prune", <host>], { stdin: "y\n", home: target.home })`, only the first one is absent. |

**Acceptance**

```sh
bun test src/cli/commands/prune.test.ts
bun test tests/e2e/prune.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The command names no object without the label `mindhead.managed` or `mindhead.image`.

### M6-S4-T11 Read a backup archive safely

- Size: medium
- Depends on: M6-S4-T07
- Implements: none
- Secondary: INS-26, INS-30
- Read: docs/specs/product/installation.md requirements INS-26 and INS-30
- Files: create `src/controller/installation/backup-archive.ts`; create `src/controller/installation/backup-archive.test.ts`
- Gives:
  - `BackupDescription` in `src/controller/installation/backup-archive.ts`: `type BackupDescription = { form: 1; productVersion: string; schemaVersion: number; at: number; machineId: string; controllerId: string; parts: { name: string; size: number; sha256: string }[]; lfsOf: Record<string, string[]>; absentLfs: string[] }`
  - `BackupMember` in `src/controller/installation/backup-archive.ts`: `type BackupMember = { name: string; offset: number; size: number }`
  - `writeBackupArchive` in `src/controller/installation/backup-archive.ts`: `writeBackupArchive(path: string, about: Omit<BackupDescription, "parts">, parts: { name: string; source: string }[]): Promise<Outcome<BackupDescription, "write_failed" | "too_large">>`
  - `readBackupArchive` in `src/controller/installation/backup-archive.ts`: `readBackupArchive(path: string): Promise<Outcome<{ description: BackupDescription; members: BackupMember[] }, "not_a_backup" | "member_refused" | "part_damaged">>`
- Uses:
  - `tarHeader` in `src/shared/tar.ts`: `tarHeader(entry: { name: string; size: number; mode: number; type?: string }): Uint8Array // one block of 512 bytes, type "0" if absent` (M6-S4-T07)
  - `parseTarHeader` in `src/shared/tar.ts`: `parseTarHeader(block: Uint8Array): Outcome<Found<TarEntry>, "bad_header"> // ABSENT for a block of zeros` (M6-S4-T07)
  - `TarEntry` in `src/shared/tar.ts`: `type TarEntry = { name: string; size: number; type: string }` (M6-S4-T07)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** One module writes backup archives, and its reader refuses each member that could write outside its place or that the description does not name.

**Steps**
1. Export `BackupDescription` with its `zod` schema, and `BackupMember`.
2. Export `writeBackupArchive`. It calculates the size and the SHA-256 of each source file, writes `description.json` as the first member and then the parts in their sequence, each with `tarHeader`, in pieces of 1 MiB, and two empty blocks at the end. The file has the mode `0600`.
3. Export `readBackupArchive`. It writes no file. It gives `success` only after all checks of all members. A first member that is not a correct `description.json`, and a header with `bad_header`, give `not_a_backup`.
4. Refuse with `member_refused` and the message `The member "<name>" is refused: <reason>.` a name that is empty, starts with `/`, or has a part `..`, a part `.`, an empty part, a backslash or a control character. In the message, write the name with `JSON.stringify`.
5. Also refuse a type other than `0`, thus each link, device, directory and extended header; a name that comes two times; and a name that is not in `parts` of the description.
6. `DESCRIPTION_LIMIT_BYTES = 16777216` and `MEMBER_LIMIT_BYTES = 68719476736`. Compare the size of the header before a read of the contents: above the limit, the reader gives `member_refused` and the writer gives `too_large`.
7. Then compare the size and the SHA-256 of each member with the description. A difference, a file that ends too early, and a part of the description without a member give `failure("part_damaged", "The part <name> is damaged.")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-30: a member with an absolute path is refused` | `src/controller/installation/backup-archive.test.ts` | `/etc/x`, also when the description has it in `parts`, gives `member_refused` with `The member "/etc/x" is refused: `. |
| `INS-30: a member with a parent part is refused` | same | `config/../../x` and `..` give `member_refused`, also when the description has them in `parts`. |
| `INS-30: a link and a device are refused` | same | The types `1`, `2`, `3`, `4`, `5`, `6` and `x`, each with a permitted name, give `member_refused`. |
| `INS-30: a member above the size limit is refused` | same | A header with 68719476737 bytes and a description header with 16777217 bytes give `member_refused`. The test file has only 1536 bytes, thus the reader read no contents. |
| `INS-30: a member that the description does not name is refused` | same | An additional member at the end, and a second member with a known name, give `member_refused`. |
| `INS-26 INS-30: an archive comes back and one changed byte is found` | same | `readBackupArchive` gives the description of `writeBackupArchive`, and `tar -tf` gives the same names. One changed byte in each part gives `part_damaged` with the name of this part. |

**Acceptance**

```sh
bun test src/controller/installation/backup-archive.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The reader creates no file and no directory.
- [ ] The tests make bad archives with `tarHeader`, not with a program.

### M6-S4-T12 Replace the server token

- Size: medium
- Depends on: none
- Implements: none
- Secondary: CLI-65
- Read: docs/specs/interfaces/server-interface.md row `token.replace`; docs/specs/isolation/threat-model.md requirement THR-7
- Files: create `src/server/replace-token.ts`; create `src/server/replace-token.test.ts`; change `src/server/token.ts`; change `src/server/sign-in.ts`; change `src/server/server.ts`; change `src/server/serve.ts`
- Gives:
  - `replaceToken` in `src/server/replace-token.ts`: `replaceToken(deps: { ids: IdSource; write(token: Secret): Promise<Outcome<true, "not_writable">>; set(token: Secret): void; forgetCodes(): void; closeConnections(): void }): Promise<Outcome<Secret, "file-not-writable">>`
  - `token.replace` in `src/server/token.ts`: `token.replace({}): { token: string }`
  - `SignInCodes.forgetAll` in `src/server/sign-in.ts`: `forgetAll(): void // a member of SignInCodes`
- Uses:
  - `loadServerToken` in `src/server/token.ts`: `loadServerToken(path: string, ids: IdSource): Promise<TokenState>` (M3-S1-T02)
  - `TokenState` in `src/server/token.ts`: `type TokenState = { kind: "ready"; token: Secret } | { kind: "closed"; cause: string }` (M3-S1-T02)
  - `SignInCodes` in `src/server/sign-in.ts`: `class SignInCodes { constructor(clock: Clock, ids: IdSource); issue(): string; exchange(code: string, sourceAddress: string): Outcome<true, "code-not-valid" | "rate-limit"> }` (M3-S1-T06)
  - `RunningServer.closeSockets` in `src/server/server.ts`: `closeSockets(): void // a member of RunningServer, closes each open WebSocket with the code 1012` (M6-S3-T15)
  - `startServer` in `src/server/server.ts`: `startServer(options: ServerOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted">>` (M3-S1-T01)
  - `ServerOptions` in `src/server/server.ts`: `type ServerOptions = { address?: string; port?: number; encryptedRoute?: boolean; clock: Clock; ids: IdSource; logger: Logger; token?: TokenState; target?: CallTarget; addresses?: AddressList; sockets?: SocketRoutes; versions?: readonly number[] }` (M4-S1-T03)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `writeServerContact` in `src/controller/data-model/server-contact.ts`: `writeServerContact(path: string, contact: ServerContact): Promise<Outcome<true, "not_writable">>` (M3-S1-T02)

**Goal.** A person replaces the server token, and each old client loses its access.

**Steps**
1. In `replace-token.ts`, export `replaceToken`. It makes the token from `ids.randomBytes(32)` as `base64url` without `=`, as `loadServerToken` does.
2. Call `write` first. In `serve.ts`, it is `writeServerContact` with the present address and the new token. If it does not give `success`, give `failure("file-not-writable", ...)` and keep the old token. Then call `set`, `forgetCodes` and `closeConnections`, in that order, before returning the token.
3. In `sign-in.ts`, add `forgetAll` to `SignInCodes`. It deletes each code that is not used.
4. In `token.ts`, define `token.replace` with `defineMethod`, the class `record` and the result of table 27. In `server.ts`, the server answers this method itself, as it does for `login.code`, and reads the present token for each request, so that `set` has an effect at once.
5. Pass `closeSockets` as `closeConnections` to close the old event feeds and terminal WebSockets before sending the HTTP answer. Without an option for the contact file (demo mode), the method gives `not-available-in-demo`.
6. Log the event `permission.granted` with the name `server token replaced` and without a value.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-65: the old token has no access after the change` | `src/server/replace-token.test.ts` | After `token.replace`, a call with the old token gets 401 and one with the new token gets 200. A state connection and a terminal WebSocket that were open before are closed with code 1012 before the method returns. The server contact file has the new token and the mode `0600`. |
| `CLI-65: a contact file that cannot be written keeps the old token` | same | `write` gives `failure("not_writable", "x")`. The method gives `file-not-writable`, a call with the old token gets 200, and the connection stays open. |
| `CLI-65: an old sign-in code gives no access` | same | A code of `login.code` from before the change gives 401 at `POST /login`. |
| `CLI-65: the token is not in the log` | same | The log files contain neither the old token nor the new one. |

**Acceptance**

```sh
bun test src/server/replace-token.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] At no moment does the server accept an empty token.
- [ ] Only the caller gets the new token.

### M6-S4-T12b Print a new sign-in link after token replace

- Size: small
- Depends on: M6-S4-T12
- Implements: CLI-65
- Read: docs/specs/interfaces/command-line.md table 9 row `token replace` and requirement CLI-65
- Files: create `src/cli/commands/token.ts`; create `src/cli/commands/token.test.ts`; change `src/cli/command.ts`; create `tests/browser/token-replace.test.ts`
- Gives:
  - `TOKEN_COMMANDS` in `src/cli/commands/token.ts`: `const TOKEN_COMMANDS: CommandSpec[]`
- Uses:
  - `token.replace` in `src/server/token.ts`: `token.replace({}): { token: string }` (M6-S4-T12)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `ServerConnection` in `src/cli/api-client.ts`: `type ServerConnection = { address: string; token: Secret }` (M3-S1-T09)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `SignInScreen` in `src/window/navigation/sign-in.tsx`: `SignInScreen(props: { env: WindowEnvironment; code: string | null; onSignedIn(): void }): ReactElement` (M4-S2-T03)

**Goal.** `mindhead token replace` gives the person a new link, and each open window asks for a sign-in.

**Steps**
1. In `token.ts`, export `TOKEN_COMMANDS` with `token replace`, and add them to `COMMANDS`.
2. Print `Each open window must sign in again.` and `Continue? [y/N]` on standard error. Only `y` and `yes` continue. Each other answer, and the end of the input, end with 1 and change nothing. This terminal question is the only confirmation for a token replacement.
3. Call `token.replace`. Make a new client with `createApiClient` and the new token, call `login.code`, and print `<address>/#code=<code>` as the only line of standard output.
4. If `login.code` fails, print its error and `Next step: run "mindhead" to get a sign-in link.`, and end with the code of the error. Never print the token.
5. The tests run `runCli` with the option `home`: the parent directory of `controller.directories.state` of the test server.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-65: the command prints a link that gives access` | `src/cli/commands/token.test.ts` | `startTestServer` runs. `runCli(["token", "replace"], { home, stdin: "y\n" })` exits with 0. `stdout` is one line of the form `http://127.0.0.1:<port>/#code=<24 characters>`, and `POST /login` with this code gives 200. |
| `CLI-65: the token is not printed` | same | `stdout` and `stderr` do not contain the new token of the server contact file. With `stdin: "n\n"`, the exit code is 1 and the token is the old one. |
| `CLI-65: the window shows the sign-in screen and the new link works` | `tests/browser/token-replace.test.ts` | A page of `BrowserTarget` shows the shell. After the command, it shows the sign-in screen in 5 seconds or less. `page.goto(<the printed link>)` shows the shell again. |

**Acceptance**

```sh
bun test src/cli/commands/token.test.ts
bun test tests/browser/token-replace.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The token is not in the output of the command.

### M6-S4-T13 Keep the result of a deep examination for the nested engine

- Size: medium
- Depends on: M6-S4-T06b
- Implements: none
- Secondary: HST-26
- Read: docs/specs/hosts/hosts.md section 4.5, the part about an engine in a virtual machine, and requirement HST-26
- Files: change `src/shared/records/hosts.ts`; change `src/controller/hosts/deep-steps.ts`; change `src/controller/diagnostics/host-reads.ts`; change `src/controller/nested-engine/host-conditions.ts`; change `src/controller/nested-engine/host-conditions.test.ts`
- Gives:
  - `decideNestedEngine` in `src/controller/nested-engine/host-conditions.ts`: `decideNestedEngine(facts: HostFacts | undefined, trial?: { engineVersion: string }): NestedEngineAnswer`
  - `HostRecord.engineTrial` in `src/shared/records/hosts.ts`: `engineTrial?: { at: number; engineVersion: string } // a member of HostRecord`
- Uses:
  - `decideNestedEngine` in `src/controller/nested-engine/host-conditions.ts`: `decideNestedEngine(facts: HostFacts | undefined): NestedEngineAnswer` (M2-S10-T10)
  - `NestedEngineAnswer` in `src/controller/nested-engine/host-conditions.ts`: `type NestedEngineAnswer = { value: "possible" } | { value: "not_possible"; failed: { condition: "user_namespaces" | "apparmor" | "tun" | "fuse"; repair: string }[] } | { value: "not_known"; cause: string }` (M2-S10-T10)
  - `HostFacts` in `src/controller/hosts/examination.ts`: `type HostFacts = { engine: EngineFacts; system: SystemFacts; mark: Known<string>; at: number }` (M1-S2-T06)
  - `openHostRecords` in `src/controller/hosts/host-records.ts`: `openHostRecords(store: Store, ids: IdSource): HostRecords` (M1-S2-T01)
  - `deepExamination` in `src/controller/hosts/deep-steps.ts`: `deepExamination(deps: LifecycleDeps, hostId: string, onStep: (check: Check) => void): Promise<Check[]>` (M6-S4-T05b)
  - `readHost` in `src/controller/diagnostics/host-reads.ts`: `readHost(controller: Controller, hostId: string): Promise<Outcome<HostReads, "not_found" | "not_supported">>` (M6-S4-T01)

**Goal.** After a deep examination that succeeds, a host with an engine in a virtual machine has the value possible for a nested engine.

**Steps**
1. In `hosts.ts`, add the optional field `engineTrial` to the host record. This field is an addition to the specification. An old record without it stays correct, thus no migration is necessary.
2. In `deep-steps.ts`, write the field with `openHostRecords` when the seven steps are `ok`, with the time and the version of the engine. When a step is `fail`, delete the field. A `not known` changes nothing.
3. Give `decideNestedEngine` the parameter `trial`. For an engine in a virtual machine, a `trial` with the present engine version gives `possible`. Without it, or with a different version, the answer stays `not_known` with `only a deep examination can tell`.
4. A host without a virtual machine uses only its facts: a `trial` never changes `not_possible`.
5. Give the field of the record to `decideNestedEngine` in `host-reads.ts` and in each other call of the function (`grep -rn "decideNestedEngine(" src`).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-26: a deep examination that succeeds makes the value possible` | `src/controller/nested-engine/host-conditions.test.ts` | Facts of Docker in a virtual machine give `not_known` without a trial. After a `deepExamination` with seven `ok`, the record has `engineTrial`, and `decideNestedEngine` gives `possible`, also after a restart of the controller. |
| `HST-26: a new engine version needs a new examination` | same | A trial with 28.0.0 and facts with 28.1.0 give `not_known`. |
| `HST-26: a failed examination takes the value back` | same | `step-6` is `fail`. The record has no `engineTrial`. |

**Acceptance**

```sh
bun test src/controller/nested-engine/host-conditions.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only seven `ok` write the field.

### M6-S4-T14 Cause each log event through its subsystem

- Size: medium
- Depends on: M6-S4-T12
- Implements: none
- Secondary: DGN-3
- Read: docs/specs/quality/diagnostics.md table 2 and requirement DGN-3
- Files: create `src/controller/diagnostics/table-2.test.ts`
- Gives: none
- Uses:
  - `readLogEntries` in `src/controller/diagnostics/read-log.ts`: `readLogEntries(stateDirectory: string, selection: { workspace?: string; host?: string; request?: string }): { entries: LogEntry[]; unreadable: number }` (M0-S4-T04)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `goodReport` in `src/testing/engine-reports.ts`: `goodReport(role: ContainerRole, engine: "podman" | "docker"): Record<string, unknown>` (M2-S2-T01)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `logEvents` in `src/controller/diagnostics/events.ts`: `const logEvents // one function per row of table 2 returning LogInput; hostState(host: string, from: string, to: string): LogInput; workspaceState has its own member signature` (M0-S4-T04)

**Goal.** Each event of table 2 of Diagnostics gets into the log when the subsystem does its work, and not only when a test calls the maker.

**Steps**
1. Create `table-2.test.ts`. Each test causes its events through the product functions, then reads them with `readLogEntries`. No test calls a function of `logEvents`.
2. Group 1 (controller and store): start and stop a controller; open a store of schema 1 with a migration to 2; put a row with a bad value into the store; let `openStore` fail one write with `faults`; throw in a background task. The events are `controller.start`, `controller.end`, `store.migration`, `store.bad_record`, `store.write_failed`, `error.outside_request`.
3. Group 2 (host and workspace): with `makeLifecycleBench`, start and stop a workspace, let one engine command fail, let the engine give no answer to a host check, and let the audit of a second workspace fail with a changed `goodReport`. The events are `workspace.state`, `host.state`, `link.open`, `link.close`, `engine.failure`, `audit.failed`.
4. Group 3 (requests): send a call with a false token to `startTestServer`, and an agent request that is not permitted to `startAgentBench`. The events are `server.refused` and `agent.refused`.
5. Group 4 (work of the person): publish a branch to a local origin, send a key to a workspace, and give a reserved permission. The events are `publication`, `secret.transfer` and `permission.granted`.
6. Compare the set of the events of the four groups with the functions of `logEvents`, so that a new row of table 2 without a cause fails the test.
7. If an event does not come, a card before this one left out its call. Write a question with the name of the event and the subsystem, and do not add the call in this card.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-3: the controller and the store log their events` | `src/controller/diagnostics/table-2.test.ts` | Each of the six events of group 1 is there one time or more, with the level of table 2. `store.migration` has the versions 1 and 2. |
| `DGN-3: a workspace and its host log their events` | same | Each of the six events of group 2 is there. The entries of `workspace.state` have, in this sequence, the new states `creating`, `running`, `stopping` and `stopped`. `engine.failure` and `audit.failed` have a `cause`. |
| `DGN-3: a refused request is logged without its token` | same | `server.refused` and `agent.refused` are there with the level `warn`, and the log does not contain the false token. |
| `DGN-3: a publication, a transfer and a permission are logged` | same | `publication` has the branch and the commit. `secret.transfer` has the name of the key, and the log does not contain its value. `permission.granted` has the name of the permission. |
| `DGN-3: no event of table 2 is without a cause` | same | The 17 event names of the four groups are equal to the event names that the functions of `logEvents` give. |

**Acceptance**

```sh
bun test src/controller/diagnostics/table-2.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test calls a function of `logEvents` to make an entry.

### M6-S4-T15 Add the demonstration of the sprint

- Size: small
- Depends on: M6-S4-T04, M6-S4-T06b, M6-S4-T09b, M6-S4-T10b, M6-S4-T11, M6-S4-T12b, M6-S4-T13, M6-S4-T14
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m6-s4.ts`
- Gives: none
- Uses:
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)

**Goal.** One script shows the deliveries of the sprint with the real command line.

**Steps**
1. Create `scripts/dev/demo-m6-s4.ts` with a temporary `MINDHEAD_HOME`, its server of `startServe`, the local host and one workspace of `startScriptedWorkspace`. All commands run with `runCli` and the option `home`.
2. STEP 1 prints `mindhead doctor` with nine checks. STEP 2 prints `mindhead doctor <host> --deep` with the seven steps.
3. STEP 3 prints `mindhead doctor <workspace>` and `mindhead audit <workspace>`. STEP 4 prints the effect of `mindhead prune <host>` and answers `n`.
4. STEP 5 ends the controller, runs `mindhead logs` and `mindhead report-fault`, and prints the eight file names of the archive.
5. STEP 6 starts the server again, runs `mindhead token replace` with the answer `y`, and prints the status 401 for a call with the old token.
6. The script prints `STEP <n> OK: <text>` after each step and `M6-S4 DEMO PASSED` as its last line. It removes its objects and its directory, also after a failure, and exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m6-s4.ts
bun run check
```

Expected: six lines `STEP 1 OK` to `STEP 6 OK` and `M6-S4 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script leaves no container, no volume and no directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| CLI-64 | The command `backup` works without a controller and with one. `logs` and `report-fault` are complete in this sprint. | M6-S5 |
| CLI-65 | `token replace` closes each connection with the old token (THR-7) before it prints the new sign-in link. | M6-S7 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| DGN-33 | A person reads each file of one fault report of a real installation before the first release. The test searches only for known values and words. |

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/token-replace.test.ts
bun run trace M6-S4
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun run build
bun scripts/dev/demo-m6-s4.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 1 shows nine checks. Step 2 shows seven steps with `ok`. Step 5 shows eight file names. Step 6 shows a new sign-in link and 401 for the old token. The last line is `M6-S4 DEMO PASSED`.
