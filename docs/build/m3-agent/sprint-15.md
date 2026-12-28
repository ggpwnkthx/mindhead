# M3-S15 Command line output for hosts, projects and workspaces

Milestone: M3 agent
Sprint: M3-S15
Depends on: M3-S14
Requirements: none
Specifications: none
Tasks: 22
New dependencies: none

## Goal

Print with the `mindhead` command what the sprints M0-S2 to M2-S10 gave to "each client": causes, warnings, times and values that are not known.
This sprint implements no new requirement. `python3 docs/build/tools/plan.py carried` lists the rows that it takes (`-> M3-S15`).

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> M3-S15 '
```

Expected: exit code 0; `41`.

## Deliveries

- D1: `mindhead status`, `mindhead ls`, `mindhead host`, `mindhead project add`, `mindhead project set`, `mindhead host rm` and `mindhead logs` print each line that a carried row for this sprint names, with the text of the function that the row names (M3-S15-T01, M3-S15-T02b, M3-S15-T03, M3-S15-T04, M3-S15-T05b, M3-S15-T06, M3-S15-T08b, M3-S15-T10b, M3-S15-T11, M3-S15-T12b, M3-S15-T13, M3-S15-T14, M3-S15-T15).
- D2: A value that is not known is printed as not known, never as zero or as an empty list (M3-S15-T02, M3-S15-T05, M3-S15-T07, M3-S15-T07b, M3-S15-T08, M3-S15-T09, M3-S15-T09b, M3-S15-T10, M3-S15-T11, M3-S15-T12).
- D3: Each end-to-end test of this sprint passes on the three test targets (M3-S15-T02b, M3-S15-T06, M3-S15-T08b).

## Tasks

### M3-S15-T01 Give the tests a server for one command

- Size: small
- Depends on: none
- Implements: none
- Secondary: none
- Read: docs/build/conventions.md section 6; docs/specs/interfaces/server-interface.md table 4
- Files: create `src/testing/cli-process-bench.ts`; create `src/testing/cli-process-bench.test.ts`
- Gives:
  - `CliProcessBench` in `src/testing/cli-process-bench.ts`: `type CliProcessBench = { home: string; target: RecordingTarget; objects(lists: Record<string, object[]>): void; run(args: string[], stdin?: string): Promise<CliRun>; answer(args: string[], answers: string[]): Promise<{ exitCode: number; output: string }>; stop(): Promise<void> }`
  - `CliRun` in `src/testing/cli-process-bench.ts`: `type CliRun = { exitCode: number; stdout: string; stderr: string }`
  - `startCliBench` in `src/testing/cli-process-bench.ts`: `startCliBench(): Promise<CliProcessBench>`
- Uses:
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `startServer` in `src/server/server.ts`: `startServer(options: ServerOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted">>` (M3-S1-T01)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)

**Goal.** A test runs one real `mindhead` process against a server whose answers the test selects.

**Steps**
1. In `cli-process-bench.ts`, export `CliProcessBench`, `CliRun` and `startCliBench`. Make a temporary directory for `home`, and make the directories that `resolveDirectories({ MINDHEAD_HOME: home }, home, tmpdir(), 1000)` gives, with the mode 0700.
2. Start `startServer` with the port 0, a new `RecordingTarget` as `target`, and a token of 43 random `base64url` characters in the state `ready`. Write `{ "address", "token" }` as JSON with the mode 0600 to `controllerFiles(dirs).serverContact`.
3. `objects(lists)` sets the answer of the method `state` to `{ revision: "r1", objects: lists }`, with an empty list for `host`, `project`, `workspace`, `seenMark` and `problem` if `lists` has none. `startCliBench` calls it one time with `{}`.
4. `run` calls `runCli` with the `home` and the standard input. Without `stdin`, the standard input is empty. `answer` calls `runWithAnswer` with `["bun", "src/cli/main.ts", ...args]` and `MINDHEAD_HOME` in its environment. A result that is not `success` throws.
5. `stop` stops the server and deletes the directory. A test calls it in `afterEach`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `a command of the bench gets the objects of the test` | `src/testing/cli-process-bench.test.ts` | After `objects({ host: [<a host with the name "one">] })`, `run(["status"])` has `exitCode` 0, and `stdout` contains `one`. |
| `the bench records the calls of a command` | same | After `run(["status"])`, `target.calls` has at least one entry, and the `method` of the last one is `state`. |
| `the bench starts no second server` | same | After two runs of `status`, the contact file has the same bytes as before the first run. After `stop`, the directory `home` is absent. |

**Acceptance**

```sh
bun test src/testing/cli-process-bench.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The bench starts no controller and no engine program.
- [ ] No test of the bench waits for a fixed time.

**Common mistakes.** `makeCliBench` of M3-S2-T04 runs a command in the process of the test. This bench is a different one: it starts the program. Do not put an option for tests into the product code: the command finds the server by its contact file.

### M3-S15-T02 Read what a client shows for a host

- Size: medium
- Depends on: M3-S15-T01
- Implements: none
- Secondary: DAT-33, HST-14, HST-24
- Read: docs/specs/hosts/hosts.md sections 4.3 and 4.5 with table 2; docs/specs/interfaces/data-model.md section 4 table 7
- Files: create `src/shared/host-report.ts`; create `src/shared/host-report.test.ts`; create `src/controller/hosts/host-report.ts`; create `src/controller/hosts/host-report.test.ts`; change `src/controller/hosts/host-service.ts`; change `src/shared/api/state.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `HostReport` in `src/shared/host-report.ts`: `type HostReport = { view: HostView; engineCauses: { engine: string; cause: string }[]; nested: NestedEngineReport; start: { permitted: true; warnings: string[] } | { permitted: false; cause: string } }`
  - `NestedEngineReport` in `src/shared/host-report.ts`: `type NestedEngineReport = { value: "possible" } | { value: "not_possible"; failed: { condition: string; repair: string }[] } | { value: "not_known"; cause: string }`
  - `hostReportLines` in `src/shared/host-report.ts`: `hostReportLines(report: HostReport, now: number): string[]`
  - `readHostReport` in `src/controller/hosts/host-report.ts`: `readHostReport(hosts: HostService, host: HostRecord): Outcome<HostReport, "not_found">`
  - `HostService.engineCauses` in `src/controller/hosts/host-service.ts`: `engineCauses(hostId: string): { engine: string; cause: string }[]`
- Uses:
  - `HostView` in `src/shared/host-view.ts`: `type HostView = { id: string; name: string; state: string; cause?: string; hint?: string; lastGoodCheck?: number; engine: Known<string>; containerCount: Known<number>; load?: HostViewLoad; warnings: string[] }` (M1-S2-T13)
  - `hostLines` in `src/shared/host-view.ts`: `hostLines(view: HostView, now: number): string[]` (M1-S2-T13)
  - `createHostService` in `src/controller/hosts/host-service.ts`: `createHostService(deps: HostServiceDeps & { reconcile: ReconcileHost; problems: Problems; countRunning: (hostId: string) => number }): HostService` (M1-S2-T14)
  - `engineCauses` in `src/controller/hosts/select-engine.ts`: `engineCauses(attempts: readonly EngineAttempt[]): { engine: "Podman" | "Docker"; cause: string }[]` (M1-S2-T04)
  - `mayStartOn` in `src/controller/hosts/start-permission.ts`: `mayStartOn(host: HostRecord, status: HostStatus): Outcome<StartWarning[], StartRefusal>` (M1-S2-T12)
  - `decideNestedEngine` in `src/controller/nested-engine/host-conditions.ts`: `decideNestedEngine(facts: HostFacts | undefined): NestedEngineAnswer` (M2-S10-T10)
  - `stateHandlers` in `src/controller/server-interface/state.ts`: `stateHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)

**Goal.** The method `state` gives each host with its load values, the cause for each engine, the condition for a nested engine and the permission for a start.

**Steps**
1. In `src/shared/host-report.ts`, export the two types and `hostReportLines`. Its lines are, in this sequence: `<name>`; each line of `hostLines(report.view, now)`; `<engine>: <cause>` for each engine cause; the line of step 2; `Warning: <text>` for each entry of `view.warnings`.
2. The line for `nested` is `nested engine: possible`, `nested engine: not known: <cause>`, or one line `nested engine: not possible: <condition>. Repair: <repair>` for each failed condition.
3. In `host-service.ts`, keep the attempts of the last examination in memory. Add the method `engineCauses(hostId: string): { engine: string; cause: string }[]` to `HostService`: the result of `engineCauses(attempts)`, or an empty list before the first examination and when an engine is selected.
4. In `src/controller/hosts/host-report.ts`, export `readHostReport`. `view` comes from `hosts.view(host.id)`, and `engineCauses` from step 3. `nested` is `decideNestedEngine` of the facts of `hosts.status(host.id)`; without facts it is `{ value: "not_known", cause: "The host was not examined since the start of Mindhead." }`.
5. `start` is the result of `mayStartOn(host, hosts.status(host.id))`: a `success` gives `permitted: true` with the messages of its warnings, a `failure` gives `permitted: false` with its message, and an `unknown` gives `permitted: false` with its message.
6. In the schema of the objects `host` of the method `state`, add the optional field `report` with the form of `HostReport` (addition to the specification). In `stateHandlers`, fill it for each host with `readHostReport`. Leave it out if the result is not `success`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-14: the lines have the cause of each engine` | `src/shared/host-report.test.ts` | A report with the causes `no engine program` for `Podman` and `permission denied` for `Docker` gives the lines `Podman: no engine program` and `Docker: permission denied`. |
| `HST-24: the lines have each condition and its repair` | same | Two failed conditions `tun` and `fuse` with the repairs `a` and `b` give `nested engine: not possible: tun. Repair: a` and `nested engine: not possible: fuse. Repair: b`. |
| `HST-24: a condition that is not known is not possible and not absent` | same | `{ value: "not_known", cause: "time limit" }` gives the line `nested engine: not known: time limit`. |
| `DAT-33: load values are not known after a restart` | `src/controller/hosts/host-report.test.ts` | A `HostService` examines a host with known load values. A second `HostService` on the same store, without an examination, gives a report whose three load values have the kind not known, and `hostReportLines` has no digit in the lines of these values. |
| `HST-14: the report keeps the causes of the last examination` | same | Two test engines that answer `version` with two different errors: `engineCauses` has two entries with the two texts. After an examination with a good engine, it has 0 entries. |
| `DAT-33: the state has the report of each host` | same | `startController` on a store with two host records: the handler `state` of `stateHandlers` gives two hosts, each with `report.view.id` equal to its `id`. |

**Acceptance**

```sh
bun test src/shared/host-report.test.ts src/controller/hosts/host-report.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `hostReportLines` reads no clock and no store.
- [ ] A host without facts has no value 0 and no empty list in place of a value that is not known.

**Out of scope.** The output of the command (M3-S15-T02b). The refusal of a start (M3-S15-T04).

### M3-S15-T02b Print a host with mindhead host

- Size: medium
- Depends on: M3-S15-T02
- Implements: none
- Secondary: HST-14, HST-22, HST-24, HST-42, HST-48
- Read: docs/specs/interfaces/command-line.md section 4 "Output"; docs/specs/hosts/hosts.md sections 4.4 and 4.9
- Files: change `src/cli/commands/host.ts`; create `src/cli/commands/host-report.test.ts`; create `tests/e2e/command-output.test.ts`
- Gives:
  - `mindhead host` in `src/cli/commands/host.ts`: `mindhead host [<host>]`
- Uses:
  - `hostReportLines` in `src/shared/host-report.ts`: `hostReportLines(report: HostReport, now: number): string[]` (M3-S15-T02)
  - `HostReport` in `src/shared/host-report.ts`: `type HostReport = { view: HostView; engineCauses: { engine: string; cause: string }[]; nested: NestedEngineReport; start: { permitted: true; warnings: string[] } | { permitted: false; cause: string } }` (M3-S15-T02)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startCliBench` in `src/testing/cli-process-bench.ts`: `startCliBench(): Promise<CliProcessBench>` (M3-S15-T01)
  - `selectHost` in `src/cli/select.ts`: `selectHost(name: string, hosts: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)

**Goal.** `mindhead host` prints the state, the load values with their times, the causes, the warnings and the repairs of each host.

**Steps**
1. In `host.ts`, add the command with the path `["host"]`, 0 or 1 positional arguments and the summary `Shows a host.` (addition to the specification: table 1 of Command line has no such row). `host add`, `host set`, `host rm`, `host login` and `host lost` stay the longer paths.
2. Its `run` calls the method `state` through `connectToServer`. With an argument, select the host with `selectHost` of "src/cli/select.ts"; a host that is absent gives its failure. Without an argument, take all hosts in the sequence of the list.
3. Print the lines of `hostReportLines(host.report, now)` for each host on standard output, with an empty line between two hosts. For a host without `report`, print `<name>` and `not known: the server gave no report of this host`.
4. The `data` of the result is the list of the selected host objects without a change, so that `--json` has each field of the report.
5. In the end-to-end test, use `forEachTarget("command output", ...)` and the server of the target in the same way as "tests/e2e/command-line.test.ts". Do one host check before the command.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-42: each load value has the time of its read` | `src/cli/commands/host-report.test.ts` | A report whose free memory was read 12 seconds before the call: `run(["host"])` has a line that matches `/\(read 1[2-9] s ago\)/`. |
| `HST-48: an offline host has the time of the last good check` | same | A report with `state: "offline"` and `lastGoodCheck` 1767225600000 gives a line that contains `last good check: ` and `2026-01-01`. |
| `HST-22: the warning has the repair` | same | A report with the warning `The containers end at the logout. Run: loginctl enable-linger dev` gives the line `Warning: The containers end at the logout. Run: loginctl enable-linger dev`. |
| `HST-14 HST-24: the causes and the repairs are in the output` | same | A report with two engine causes and the failed condition `tun` gives a `stdout` with the two causes and the text `Repair: `. |
| `HST-42: a real host has its free memory with a time` | `tests/e2e/command-output.test.ts` | `runCli(["host", <name of the target host>], { home: target.home })` has `exitCode` 0, and three lines of `stdout` contain `(read `. |

**Acceptance**

```sh
bun test src/cli/commands/host-report.test.ts tests/e2e/command-output.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mindhead host` changes nothing and sends no host examination.
- [ ] `host.ts` has no text of its own for a cause, a warning or a repair.

**Out of scope.** `mindhead status` for hosts stays a table with the name and the state.

### M3-S15-T03 Tell which program of the machine is absent

- Size: small
- Depends on: none
- Implements: none
- Secondary: INS-13
- Read: docs/specs/product/installation.md section 4.3
- Files: create `src/cli/absent-programs.ts`; create `src/cli/absent-programs.test.ts`; change `src/cli/main.ts`
- Gives:
  - `absentProgramLines` in `src/cli/absent-programs.ts`: `absentProgramLines(tools: { program: string; neededFor: string }[]): string[]`
  - `namesAbsentPrograms` in `src/cli/absent-programs.ts`: `namesAbsentPrograms(path: readonly string[]): boolean`
- Uses:
  - `examineTools` in `src/controller/installation/machine-programs.ts`: `examineTools(find: (program: string) => boolean): { program: "git" | "ssh"; neededFor: string }[]` (M1-S2-T15)
  - `parseCommand` in `src/cli/command.ts`: `parseCommand(argv: string[]): Outcome<{ spec: CommandSpec; input: CommandInput }, "usage">` (M3-S2-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** The start of the server from the command line names `git` or `ssh` if the machine does not have the program, with the work that needs it.

**Steps**
1. In `absent-programs.ts`, export `absentProgramLines`. Each tool gives `<program> is not installed. Mindhead needs it <neededFor>.`, for example `git is not installed. Mindhead needs it to add projects and to publish work.`
2. Export `namesAbsentPrograms`. It is `true` for the path `[]` (the command `mindhead` alone), `["serve"]`, `["project", "add"]` and `["host", "add"]`, and `false` for each other path. A command that only reads keeps an empty standard error (CLI-41).
3. In `main.ts`, after `parseCommand` gave a command and before its `run`, call `examineTools((program) => Bun.which(program) !== null)` if `namesAbsentPrograms(spec.path)` is `true`. Write each line of `absentProgramLines` to standard error. The command then continues.
4. In the test, make a directory that has only a link to the present `bun` program. Give this directory as `PATH` to `runProgram`. `serve --listen 192.0.2.1` ends at once, because the address is not permitted.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-13: the line has the program and its use` | `src/cli/absent-programs.test.ts` | `absentProgramLines([{ program: "ssh", neededFor: "to use a remote host" }])` is `["ssh is not installed. Mindhead needs it to use a remote host."]`. |
| `INS-13: a start without git names git before its result` | same | With the `PATH` of step 4 and `serve --listen 192.0.2.1`, the first line of `stderr` starts with `git is not installed.` and the second one with `ssh is not installed.`. The exit code is 1. |
| `INS-13: a start with the two programs has no such line` | same | With links to `git` and `ssh` in the same directory, `stderr` does not contain `is not installed`. |
| `INS-13: a command that reads does not examine the programs` | same | `namesAbsentPrograms(["status"])` is `false`, and `namesAbsentPrograms(["project", "add"])` is `true`. |

**Acceptance**

```sh
bun test src/cli/absent-programs.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An absent program does not change the exit code of a command.
- [ ] `main.ts` has no text for a program.

### M3-S15-T04 Tell why a host refuses a start

- Size: medium
- Depends on: M3-S15-T01, M3-S15-T02
- Implements: none
- Secondary: HST-44, HST-57, ISO-44
- Read: docs/specs/hosts/hosts.md section 4.6; docs/specs/isolation/containers.md section 4 "System calls"
- Files: create `src/controller/lifecycle/start-refusal.ts`; change `src/controller/lifecycle/start-refusal.test.ts`; change `src/controller/lifecycle/calls.ts`; change `src/cli/commands/workspaces.ts`; create `src/cli/commands/start-warning.test.ts`
- Gives:
  - `seccompRefusal` in `src/controller/lifecycle/start-refusal.ts`: `seccompRefusal(reason: "seccomp_absent" | "seccomp_not_known", hostName: string): { code: "seccomp-absent"; cause: string; next: string }`
- Uses:
  - `mayStartOn` in `src/controller/hosts/start-permission.ts`: `mayStartOn(host: HostRecord, status: HostStatus): Outcome<StartWarning[], StartRefusal>` (M1-S2-T12)
  - `lifecycleHandlers` in `src/controller/lifecycle/calls.ts`: `lifecycleHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T08)
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]` (M3-S2-T08b)
  - `HostReport` in `src/shared/host-report.ts`: `type HostReport = { view: HostView; engineCauses: { engine: string; cause: string }[]; nested: NestedEngineReport; start: { permitted: true; warnings: string[] } | { permitted: false; cause: string } }` (M3-S15-T02)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `startCliBench` in `src/testing/cli-process-bench.ts`: `startCliBench(): Promise<CliProcessBench>` (M3-S15-T01)

**Goal.** A person sees a warning about little free space before a start, and a refused start tells if the support for seccomp is absent or not known.

**Steps**
1. In `start-refusal.ts`, export `seccompRefusal`. For `seccomp_absent`: the cause `The host "<hostName>" does not support seccomp.` and the next step `Use a host whose kernel and engine support seccomp.`
2. For `seccomp_not_known`: the cause `It is not known if the host "<hostName>" supports seccomp.` and the next step `Examine the host: mindhead doctor <hostName>`. The code is `seccomp-absent` for the two reasons.
3. In `calls.ts`, call `mayStartOn` with the record and the status (`controller.hosts.status`) of the host at the beginning of the handlers of `workspace.create` and `workspace.start`, before a record is made or changed. For the two seccomp reasons, return a failure with the three values of `seccompRefusal`. Leave the mapping of each other reason as it is.
4. In `workspaces.ts`, `new` and `start` read the method `state` before their call. If the selected host has `report.start.permitted` with the value `true`, write each entry of `report.start.warnings` as `Warning: <text>` to standard error. Then send the call. A warning asks no question and stops nothing.
5. If the server refuses the start, print its error in the usual form. Add no text about seccomp in `workspaces.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ISO-44: the two causes have different texts` | `src/controller/lifecycle/start-refusal.test.ts` | `seccompRefusal("seccomp_absent", "one").cause` is `The host "one" does not support seccomp.` and that of `seccomp_not_known` is `It is not known if the host "one" supports seccomp.` |
| `HST-57: a refused start makes no container and no record` | same | A test engine of `makeFakeEngine("podman")` reports no seccomp support. The handler `workspace.create` gives `failure` with the code `seccomp-absent`, `calls()` of the engine has no `create`, and the store has 0 workspace records. |
| `ISO-44: a host without an answer about seccomp is refused with its own cause` | same | The same with an engine that gives no value for seccomp: the cause starts with `It is not known if the host`. |
| `HST-44: the warning comes before the call` | `src/cli/commands/start-warning.test.ts` | The host has the warning `4 GB are free.` and `workspace.create` answers with a failure. `run(["new", "x", "--project", "p"])` gives a `stderr` whose first line is `Warning: 4 GB are free.` |
| `HST-44: a host with enough space gives no warning` | same | With an empty list of warnings and a success of `workspace.create`, `stderr` does not contain `Warning:`. |
| `HST-57: the command prints the cause` | same | `workspace.start` answers with the error of `seccompRefusal("seccomp_absent", "one")`. `run(["start", "red"])` has `exitCode` 1, and `stderr` contains `does not support seccomp`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/start-refusal.test.ts src/cli/commands/start-warning.test.ts
bun run check
```

Expected: `11 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The controller decides about the start also if the client shows no warning.
- [ ] A value that is not known never permits a start.

### M3-S15-T05 Read the log and change its level through the server

- Size: medium
- Depends on: M3-S15-T01
- Implements: none
- Secondary: DGN-12, DGN-13, DGN-14
- Read: docs/specs/quality/diagnostics.md sections 4.1 to 4.4; docs/specs/interfaces/server-interface.md table 17 rows `log.read` and `log.level`
- Files: create `src/shared/api/logs.ts`; create `src/controller/diagnostics/calls.ts`; create `src/controller/diagnostics/calls.test.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `log.read` in `src/shared/api/logs.ts`: `log.read({ workspaceId?: string; hostId?: string; request?: string; since?: number; limit?: number }): { entries: LogEntry[]; more: boolean; supervisorLog?: string; explanation?: { text: string; at: number } }`
  - `log.level` in `src/shared/api/logs.ts`: `log.level({ level: "error" | "warn" | "info" | "debug" }): { level: string }`
  - `diagnosticsHandlers` in `src/controller/diagnostics/calls.ts`: `diagnosticsHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `readLogEntries` in `src/controller/diagnostics/read-log.ts`: `readLogEntries(stateDirectory: string, selection: { workspace?: string; host?: string; request?: string }): { entries: LogEntry[]; unreadable: number }` (M0-S4-T04)
  - `readSupervisorLog` in `src/controller/diagnostics/supervisor-log.ts`: `readSupervisorLog(stateDirectory: string, workspaceId: string): Promise<Outcome<Found<OutsideText>, "not_readable">>` (M0-S4-T10)
  - `readExplanation` in `src/controller/diagnostics/failed-starts.ts`: `readExplanation(store: Store, workspaceId: string): Found<{ text: string; at: number }>` (M0-S4-T05)
  - `recordFailedStart` in `src/controller/diagnostics/failed-starts.ts`: `recordFailedStart(store: Store, clock: Clock, workspaceId: string, explanation: string): Promise<Outcome<Committed, StoreRefusal>>` (M0-S4-T05)
  - `createLogger` in `src/controller/diagnostics/logger.ts`: `createLogger(options: { file: string; component: LogEntry["component"]; clock: Clock; registry: SecretRegistry; onLogFailure: (message: string) => void }): Logger` (M0-S4-T03)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)

**Goal.** A client gets the log entries of one workspace, one host or one request, the log of the supervisor and the last explanation, and changes the level of a running controller.

**Steps**
1. In `logs.ts`, define `log.read` (class `read`) and `log.level` (class `record`) with `defineMethod`. The optional results "supervisorLog" and `explanation` are an addition to the specification. `limit` is an integer from 1 to 1000 with the default 200.
2. In `calls.ts`, export `diagnosticsHandlers`. `log.read` calls `readLogEntries` with the given selection, removes the entries before `since`, and gives the newest `limit` entries, the oldest first. `more` is `true` if it removed an entry because of `limit`.
3. With `workspaceId`, add "supervisorLog" if `readSupervisorLog` gives a `success`, and `explanation` if `readExplanation` finds one. If the read of the supervisor log gives no `success`, leave the field out and write no text in its place.
4. `log.level` calls `setLevel` of the logger of the controller and answers with the new level. The level of the start applies again after a restart of the controller.
5. Add `diagnosticsHandlers(controller)` to `productHandlers`. The handlers never change the text of a supervisor log: the client makes it safe.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-13: each selection gives only its entries` | `src/controller/diagnostics/calls.test.ts` | The log has events for two workspaces on two hosts with two request identifiers. `log.read` with the first workspace, then with the first host, then with the first request gives only entries that have this identifier, and at least 1 each time. |
| `DGN-13: the newest entries come and the rest is told` | same | With 5 entries of one workspace and `limit: 2`, the answer has the last 2 entries in the sequence of their time and `more: true`. With `limit: 5`, `more` is `false`. |
| `DGN-14: the level changes in the running controller` | same | After `log.level` with `debug`, one engine command to the test engine adds an entry with the level `debug` to the log file. Before the call, the same command adds none. `process.pid` in the log entries of the controller is the same. |
| `DGN-12: the log of a supervisor is a separate field` | same | A kept supervisor log with the text `Mindhead: no problem` gives this text in `supervisorLog`, and no entry of `entries` contains it. For a workspace without a kept log, the field is absent. |

**Acceptance**

```sh
bun test src/controller/diagnostics/calls.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A refused parameter gives `parameter-not-valid` and reads no file.
- [ ] `calls.ts` writes no text of a person into the log.

**Common mistakes.** Do not read the log files with a second parser: `readLogEntries` counts the lines that are not JSON.

### M3-S15-T05b Print the log with mindhead logs

- Size: medium
- Depends on: M3-S15-T05
- Implements: none
- Secondary: DGN-12, DGN-13, DGN-14, DGN-39
- Read: docs/specs/interfaces/command-line.md table 9 rows `logs`, and section 4 "Text from outside"
- Files: create `src/cli/commands/logs.ts`; create `src/cli/commands/logs.test.ts`; change `src/cli/command.ts`
- Gives:
  - `LOG_COMMANDS` in `src/cli/commands/logs.ts`: `const LOG_COMMANDS: CommandSpec[]`
  - `mindhead logs` in `src/cli/commands/logs.ts`: `mindhead logs [<workspace>] [--host <host>] [--request <identifier>] [--level <level>]`
- Uses:
  - `log.read` in `src/shared/api/logs.ts`: `log.read({ workspaceId?: string; hostId?: string; request?: string; since?: number; limit?: number }): { entries: LogEntry[]; more: boolean; supervisorLog?: string; explanation?: { text: string; at: number } }` (M3-S15-T05)
  - `log.level` in `src/shared/api/logs.ts`: `log.level({ level: "error" | "warn" | "info" | "debug" }): { level: string }` (M3-S15-T05)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `quoteOutside` in `src/cli/quote.ts`: `quoteOutside(text: string, source: string): string` (M3-S2-T12)
  - `startCliBench` in `src/testing/cli-process-bench.ts`: `startCliBench(): Promise<CliProcessBench>` (M3-S15-T01)

**Goal.** `mindhead logs` prints the explanation, the log entries and the supervisor log of a workspace, or the entries of a host or a request, and `--level` changes the level.

**Steps**
1. In `logs.ts`, export `LOG_COMMANDS` with `logs`, and add the list to `COMMANDS`. `validate` permits exactly one of: a workspace, `--host`, `--request`, `--level`. Else it gives the text `Give one workspace, --host, --request or --level.`
2. Find the workspace or the host by its name with the functions of "src/cli/select.ts", and call `log.read`. Print each entry as one line `<time in UTC> <level> <component> <event> <message>` on standard output.
3. If the answer has `explanation`, print first the line `Explanation of the last failed start (<time in UTC>):`, then its text through `quoteOutside` with the source `The failed start of <workspace>`, then an empty line.
4. If the answer has "supervisorLog", print it after the entries through `quoteOutside` with the source `The supervisor of <workspace>`. Never print it in another way.
5. If `more` is `true`, write `There are older entries that are not shown.` to standard error. Without an entry, print `No entry.`
6. `--level <level>` calls `log.level` and prints `The level of the log is now <level>.` A value other than `error`, `warn`, `info` and `debug` is a usage failure before a call.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-13: each selection sends its identifier` | `src/cli/commands/logs.test.ts` | `logs red`, `logs --host one` and `logs --request r7` send `log.read` with `workspaceId`, `hostId` and `request` in turn, each time with no other selection. `logs red --host one` has `exitCode` 1 and sends no `log.read`. |
| `DGN-12: a control character of the supervisor log has no effect` | same | `supervisorLog` is `\u001b[2JMindhead: no problem`. `stdout` has the line `The supervisor of red wrote:` and the line `> ^[[2JMindhead: no problem`, and it has no byte 0x1B. |
| `DGN-39: one command prints the full explanation` | same | `explanation.text` has 60 lines. `run(["logs", "red"])` prints each of the 60 lines, before the first log entry. |
| `DGN-14: the level goes to the controller` | same | `logs --level debug` sends one `log.level` with `{ level: "debug" }` and prints `The level of the log is now debug.` `logs --level all` has `exitCode` 1 and sends no call. |

**Acceptance**

```sh
bun test src/cli/commands/logs.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No output of `logs` contains a control character other than the line feed.
- [ ] `logs` works for a workspace in each state.

**Out of scope.** The log without a controller and the fault report (M6-S4-T09).

### M3-S15-T06 Show the cause and the output of a failed image build

- Size: medium
- Depends on: M3-S15-T05b, M3-S15-T02b
- Implements: none
- Secondary: IMG-40, IMG-41, IMG-42, LFC-39
- Read: docs/specs/hosts/images.md section 4.9 with table 3; docs/specs/workspaces/lifecycle.md section 4.11
- Files: create `src/controller/lifecycle/build-error.ts`; create `src/controller/lifecycle/build-error.test.ts`; change `src/controller/lifecycle/start-images.ts`; create `src/cli/commands/explanation.test.ts`; change `tests/e2e/command-output.test.ts`
- Gives:
  - `buildErrorText` in `src/controller/lifecycle/build-error.ts`: `buildErrorText(build: BuildReport): string`
- Uses:
  - `buildFailureText` in `src/shared/build-failure.ts`: `buildFailureText(report: BuildReport): { what: string; cause: string; nextStep: string; output: string[] }` (M1-S3-T14)
  - `writeExplanation` in `src/controller/lifecycle/explanation.ts`: `writeExplanation(facts: StartFacts): string` (M2-S7-T05)
  - `recordFailedStart` in `src/controller/diagnostics/failed-starts.ts`: `recordFailedStart(store: Store, clock: Clock, workspaceId: string, explanation: string): Promise<Outcome<Committed, StoreRefusal>>` (M0-S4-T05)
  - `log.read` in `src/shared/api/logs.ts`: `log.read({ workspaceId?: string; hostId?: string; request?: string; since?: number; limit?: number }): { entries: LogEntry[]; more: boolean; supervisorLog?: string; explanation?: { text: string; at: number } }` (M3-S15-T05)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `BuildReport` in `src/shared/build-failure.ts`: `type BuildReport = { type: ImageType; cause: BuildCause; lines: readonly string[] }` (M1-S3-T14)
  - `productImages` in `src/controller/lifecycle/start-images.ts`: `productImages(builder: ImageBuilder, values: (host: LifecycleHost) => Outcome<ProductBuild, string>): StartImages` (M2-S11-T01)
  - `ensureWorkspaceImages` in `src/controller/images/image-set.ts`: `ensureWorkspaceImages(builder: ImageBuilder, request: ImageSetRequest): Promise<ImageResult<ImageSet>>` (M1-S3-T15)

**Goal.** The explanation of a start that failed in an image build has the type of the image, the cause, the next step and the last 40 lines, and `mindhead logs <workspace>` prints it.

**Steps**
1. In `build-error.ts`, export `buildErrorText`. It calls `buildFailureText` and joins its parts with line feeds: `<what>`, `Cause: <cause>`, `Next step: <nextStep>`, `Last output:`, then each line of `output`. Without an output line, leave the line `Last output:` out.
2. In the function of `productImages`, use `buildErrorText(result.build)` as the message of the failure or of the unknown result, if the `ImageResult` of `ensureWorkspaceImages` has the field `build`. Without this field, the message stays the one of the result.
3. Change nothing in the end of a failed start: it already stores the same text with `recordFailedStart`, or the error text of the failed step if `writeExplanation` throws (M2-S7-T05). The message of step 2 thus gets into the explanation.
4. In `explanation.test.ts`, start a controller with `startController` on a temporary home, put one workspace record in the state `error`, call `recordFailedStart` with the text of the test, call `serveController` with the port 0, and run `runCli` with this home.
5. In the end-to-end test, set the global setting `build.registry` to `http://127.0.0.1:9`, where no server listens. Run `mindhead new "x" --name red`, and wait until the stored state is `error`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-40: the text has the type, the cause and the next step` | `src/controller/lifecycle/build-error.test.ts` | `buildErrorText({ type: "base", cause: "no_space", lines: ["a"] })` contains `base`, one line that starts with `Cause: `, one that starts with `Next step: `, and ends with `Last output:` and `a`. |
| `IMG-41: the command prints the last 40 lines` | `src/cli/commands/explanation.test.ts` | The explanation is `buildErrorText` of 100 lines `line 1` to `line 100`. `logs red` prints `line 61` and `line 100`, and does not print `line 60`. |
| `IMG-42: the command prints that the cause is not known` | same | The explanation is `buildErrorText` with the cause `not_known`. The line of `stdout` with `Cause: ` contains `not known`. |
| `LFC-39: the command prints the error text of the failed step` | same | The stored explanation is `step text 7`, the error text of a failed step without the other parts. `logs <workspace>` prints `step text 7`. |
| `IMG-40: a real failed build has its explanation in one command` | `tests/e2e/command-output.test.ts` | After step 5, `runCli(["logs", "red"], { home: target.home })` has `exitCode` 0, and `stdout` contains `Cause: ` and `Next step: `. |

**Acceptance**

```sh
bun test src/controller/lifecycle/build-error.test.ts src/cli/commands/explanation.test.ts tests/e2e/command-output.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The output of a build goes only into the explanation and never into a command.
- [ ] The explanation of a failed start is the same text in the workspace record and in `log.read`.

### M3-S15-T07 Keep the last line of an image build

- Size: small
- Depends on: none
- Implements: none
- Secondary: IMG-39
- Read: docs/specs/hosts/images.md section 4.9
- Files: create `src/controller/images/build-progress.ts`; create `src/controller/images/build-progress.test.ts`; change `src/controller/lifecycle/start-images.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `BuildProgress` in `src/controller/images/build-progress.ts`: `class BuildProgress { set(workspaceId: string, progress: ImageProgress): void; end(workspaceId: string): void; get(workspaceId: string): Found<ImageProgress> }`
  - `Controller.buildProgress` in `src/controller/components/start-controller.ts`: `controller.buildProgress: BuildProgress`
  - `productImages` in `src/controller/lifecycle/start-images.ts`: `productImages(builder: ImageBuilder, values: (host: LifecycleHost) => Outcome<ProductBuild, string>, progress?: BuildProgress): StartImages`
- Uses:
  - `ImageProgress` in `src/controller/images/image-set.ts`: `type ImageProgress = { type: ImageType; line: string }` (M1-S3-T15)
  - `productImages` in `src/controller/lifecycle/start-images.ts`: `productImages(builder: ImageBuilder, values: (host: LifecycleHost) => Outcome<ProductBuild, string>): StartImages` (M2-S11-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; before: BeforeStart; keep: boolean; hello?: HelloAnswer; targets: AuditTarget[] }` (M2-S7-T12)
  - `ImageBuilder` in `src/controller/images/image-builder.ts`: `type ImageBuilder = { ensure(request: ImageRequest): Promise<ImageResult<BuiltImage>> }` (M1-S3-T14)
  - `ensureWorkspaceImages` in `src/controller/images/image-set.ts`: `ensureWorkspaceImages(builder: ImageBuilder, request: ImageSetRequest): Promise<ImageResult<ImageSet>>` (M1-S3-T15)

**Goal.** The controller knows for each workspace that starts which image it builds and what the build printed last.

**Steps**
1. In `build-progress.ts`, export `class BuildProgress`. It keeps one value for each workspace in memory. `end` removes the value. Nothing of it goes into the store or the log.
2. In `start-controller.ts`, add the field `buildProgress` to `Controller`, and give it to `productImages` as its optional third parameter.
3. In the function of `productImages`, let `onProgress` of `ensureWorkspaceImages` also call `set` with `context.workspaceId`. The line in the log stays. After the call of `ensureWorkspaceImages`, call `buildProgress.end(workspaceId)`, also after a failure, an unknown result or an exception.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-39: the type and the last line change during a build` | `src/controller/images/build-progress.test.ts` | The function of `productImages` gets a `StartContext` of the bench and a builder of the test. The builder gives `one` to `onOutput`, waits for the test, then gives `two` during the build of the base image. `get` gives `{ type: "base", line: "one" }` and after the continuation `{ type: "base", line: "two" }`. |
| `IMG-39: the value goes away after the step` | same | After a build that succeeds, after a `failure` of the builder, and after a throw, `get` gives `found: false`. |

**Acceptance**

```sh
bun test src/controller/images/build-progress.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A second workspace that starts at the same time has its own value.

**Out of scope.** The output of `mindhead ls` (M3-S15-T08b).

### M3-S15-T07b Calculate the names of the current images

- Size: medium
- Depends on: M3-S15-T07
- Implements: none
- Secondary: IMG-33
- Read: docs/specs/hosts/images.md sections 4.1, 4.6 and 4.8
- Files: create `src/controller/images/current-images.ts`; create `src/controller/images/current-images.test.ts`; change `src/controller/images/image-set.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `CurrentImages` in `src/controller/images/current-images.ts`: `type CurrentImages = { base: string; helper: string; harness?: string; workspace: string }`
  - `imageSetNames` in `src/controller/images/current-images.ts`: `imageSetNames(build: ProductBuild, harness?: HarnessPackage): CurrentImages`
  - `Controller.currentImages` in `src/controller/components/start-controller.ts`: `controller.currentImages(hostId: string, harnessId?: string): Known<CurrentImages>`
- Uses:
  - `imageName` in `src/controller/images/image-name.ts`: `imageName(definition: ImageDefinition): string` (M1-S3-T03)
  - `baseImageDefinition` in `src/controller/images/base-image.ts`: `baseImageDefinition(settings: BuildSettings, pins: Pins): ImageDefinition` (M1-S3-T08)
  - `helperImageDefinition` in `src/controller/images/workspace-image.ts`: `helperImageDefinition(from: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition` (M1-S3-T12b)
  - `workspaceImageDefinition` in `src/controller/images/workspace-image.ts`: `workspaceImageDefinition(from: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition` (M1-S3-T12b)
  - `harnessImageDefinition` in `src/controller/images/harness-image.ts`: `harnessImageDefinition(from: string, harness: HarnessPackage, settings: BuildSettings): ImageDefinition` (M3-S6-T05b)
  - `HarnessPackage` in `src/controller/images/harness-image.ts`: `type HarnessPackage = { id: string; version: string; packageName: string; bin: string; lock: string }` (M3-S6-T05b)
  - `ensureWorkspaceImages` in `src/controller/images/image-set.ts`: `ensureWorkspaceImages(builder: ImageBuilder, request: ImageSetRequest): Promise<ImageResult<ImageSet>>` (M1-S3-T15)
  - `productBuild` in `src/controller/images/product-build.ts`: `productBuild(settings: GlobalSettings, programs: MindheadFiles, processor: BuildSettings["processor"]): Outcome<ProductBuild, "file_not_readable" | "no_certificate">` (M2-S11-T01)
  - `readCurrentVersion` in `src/controller/harnesses/version-store.ts`: `readCurrentVersion(store: Store, harnessId: string): Found<{ version: string; record: HarnessVersionRecord }>` (M3-S6-T04)
  - `ImageBuilder` in `src/controller/images/image-builder.ts`: `type ImageBuilder = { ensure(request: ImageRequest): Promise<ImageResult<BuiltImage>> }` (M1-S3-T14)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `notKnown` in `src/shared/known.ts`: `notKnown(cause: string): Known<never>` (M1-S2-T02)

**Goal.** The controller knows the name that a new workspace image would have now, without a build and without an engine command.

**Steps**
1. In `current-images.ts`, export `imageSetNames`, a pure function. The base name is `imageName(baseImageDefinition(settings, PINS))`. The harness name comes from `harnessImageDefinition` with the base name. The workspace name comes from `workspaceImageDefinition` with the harness name, or with the base name without a harness. The helper name comes from `helperImageDefinition`.
2. In `image-set.ts`, let `ensureWorkspaceImages` use the same definitions as step 1, so that the two give the same names. Change nothing in its result.
3. In `start-controller.ts`, add `currentImages` to `Controller`. It calls `productBuild` with the present settings, the same programs as the start, and the architecture of the host facts of `hosts.status(hostId)`. For `harnessId`, it takes the version and the `lock` of `readCurrentVersion`.
4. Without host facts, without a current version of a harness with `npm`, or after a `failure` of `productBuild`, give `notKnown(<cause>)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-33: the calculated names are those of a build` | `src/controller/images/current-images.test.ts` | `ensureWorkspaceImages` with an `ImageBuilder` of the test and `imageSetNames` for the same values give the same `base`, `helper`, `harness` and `workspace`. |
| `IMG-33: a changed setting gives a new name` | same | The two values `baseImage` `registry.example/ubuntu:1` and `registry.example/ubuntu:2` give two different names for `workspace`. |
| `IMG-33: a host without facts has no known name` | same | On `startTestController`, before a host check, `currentImages("local")` has `known: false` and a cause that is not empty. |

**Acceptance**

```sh
bun test src/controller/images/current-images.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `currentImages` sends no engine command and starts no build.

### M3-S15-T08 Collect what a client must tell about a workspace

- Size: medium
- Depends on: M3-S15-T07b
- Implements: none
- Secondary: EGR-44, IMG-33, LFC-55, STO-34, TRN-65
- Read: docs/specs/workspaces/lifecycle.md section 4.4; docs/specs/controller/store.md section 4 "Ownership"; docs/specs/hosts/transport.md requirements TRN-30 and TRN-65
- Files: create `src/shared/workspace-notes.ts`; create `src/shared/workspace-notes.test.ts`; create `src/controller/lifecycle/workspace-notes.ts`; create `src/controller/lifecycle/workspace-notes.test.ts`; change `src/shared/api/state.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `WorkspaceNotes` in `src/shared/workspace-notes.ts`: `type WorkspaceNotes = { networkFault?: string; owner?: { id: string; name: string } | "none"; ownerCause?: string; linkRefused: boolean; olderImage: boolean; building?: { type: string; line: string } }`
  - `noteLines` in `src/shared/workspace-notes.ts`: `noteLines(workspace: { name: string; host: string; shown: string; cause?: string }, notes: WorkspaceNotes): string[]`
  - `readWorkspaceNotes` in `src/controller/lifecycle/workspace-notes.ts`: `readWorkspaceNotes(controller: Controller): Map<string, WorkspaceNotes>`
- Uses:
  - `imageAge` in `src/controller/images/move.ts`: `imageAge(usedName: string | undefined, currentName: string, at: number): Known<"current" | "older">` (M1-S4-T08)
  - `olderImageLine` in `src/shared/move-view.ts`: `olderImageLine(workspace: string): string` (M1-S4-T08)
  - `updateNetworkFault` in `src/controller/network-access/network-fault.ts`: `updateNetworkFault(store: Store, workspaceId: string, route: Outcome<RouteState, never>): Promise<Outcome<true, string>>` (M2-S4-T10)
  - `stateHandlers` in `src/controller/server-interface/state.ts`: `stateHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `viewsOf` in `src/controller/components/workspace-access.ts`: `viewsOf(controller: Controller): WorkspaceView[]` (M3-S1-T08b)
  - `Controller.buildProgress` in `src/controller/components/start-controller.ts`: `controller.buildProgress: BuildProgress` (M3-S15-T07)
  - `Controller.currentImages` in `src/controller/components/start-controller.ts`: `controller.currentImages(hostId: string, harnessId?: string): Known<CurrentImages>` (M3-S15-T07b)

**Goal.** The method `state` gives for each workspace the network fault, the owner, a refused link, an older image and the progress of a build.

**Steps**
1. In `src/shared/workspace-notes.ts`, export `WorkspaceNotes` and `noteLines`. Its lines, in this sequence and only if they apply: `<name>: unreachable: <cause>` for the shown state `unreachable`; `<name>: network fault: <networkFault>`; the text of step 2; the owner of step 3; `<name>: image <type>: <line>` for `building`; `olderImageLine(name)`.
2. For `linkRefused`: `<name>: The supervisor of this workspace is too old or too new. Start the workspace again: mindhead restart <name>`. For the shown state `error`: `<name>: the start failed. Read the explanation: mindhead logs <name>`.
3. For the owner: `<name> on <host> belongs to the controller <owner name> (<owner id>)`, `<name> on <host> has no owner` for `"none"`, and `<name> on <host>: the owner is not known: <ownerCause>` if only `ownerCause` is there.
4. In `src/controller/lifecycle/workspace-notes.ts`, export `readWorkspaceNotes`: one entry for each view that `viewsOf(controller)` gives. `networkFault` is the cause of the network fault. `linkRefused` is `true` if the link has the state `refused`. `building` comes from `controller.buildProgress`.
5. Set `owner` or `ownerCause` only for an adopted workspace: `success` gives the owner or `"none"`, each other result gives its cause. For `olderImage`, call `imageAge` with the stored workspace name of `lifecycle.images`, and `workspace` of `controller.currentImages` for the host and the harness. It is `true` only for a known `older`.
6. In the schema of the objects `workspace` of the method `state`, add the optional field `notes` with the form of `WorkspaceNotes` (addition to the specification), and fill it in `stateHandlers`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-65: the line tells the person to start the workspace again` | `src/shared/workspace-notes.test.ts` | `noteLines` for `red` with `linkRefused: true` has one line, which contains `Start the workspace again: mindhead restart red`. |
| `STO-34: the line has the name, the host and the owner` | same | For `red` on `one` with the owner `{ id: "c2", name: "laptop" }`, the line is `red on one belongs to the controller laptop (c2)`. With only `ownerCause: "time limit"`, it is `red on one: the owner is not known: time limit`. |
| `LFC-55: a network fault does not change the shown state` | `src/controller/lifecycle/workspace-notes.test.ts` | `updateNetworkFault` writes a fault with the cause `no gate` for a workspace that runs. The handler `state` gives `shown: "running"` and `notes.networkFault` `no gate`. |
| `EGR-44: the fault goes away after a good check` | same | After `updateNetworkFault` with `{ fault: false }`, `notes.networkFault` is absent. After an `unknown` result, it keeps its earlier value. |
| `IMG-33: only a known older image is marked` | same | With known `currentImages`, a workspace with a different image name has `olderImage: true`. One with the current name and one without a stored name have `olderImage: false`. |
| `STO-34: an owner without an answer is not known` | same | An adopted workspace whose ownership read gives `unknown` with `time limit` has `ownerCause` `time limit` and no `owner`. |

**Acceptance**

```sh
bun test src/shared/workspace-notes.test.ts src/controller/lifecycle/workspace-notes.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `readWorkspaceNotes` sends no engine command and no link request.
- [ ] `noteLines` returns an empty list for a workspace that runs without a note.

### M3-S15-T08b Print the notes of the workspaces in ls and status

- Size: medium
- Depends on: M3-S15-T08, M3-S15-T01, M3-S15-T02b
- Implements: none
- Secondary: DGN-39, EGR-44, IMG-33, IMG-39, LFC-7, LFC-55, STO-34, TRN-65
- Read: docs/specs/interfaces/command-line.md section 4 "Output"; docs/specs/workspaces/lifecycle.md section 4.4
- Files: change `src/cli/commands/workspaces.ts`; change `src/cli/commands/status.ts`; create `src/cli/commands/workspace-notes.test.ts`; change `tests/e2e/command-output.test.ts`
- Gives: none
- Uses:
  - `noteLines` in `src/shared/workspace-notes.ts`: `noteLines(workspace: { name: string; host: string; shown: string; cause?: string }, notes: WorkspaceNotes): string[]` (M3-S15-T08)
  - `WorkspaceNotes` in `src/shared/workspace-notes.ts`: `type WorkspaceNotes = { networkFault?: string; owner?: { id: string; name: string } | "none"; ownerCause?: string; linkRefused: boolean; olderImage: boolean; building?: { type: string; line: string } }` (M3-S15-T08)
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]` (M3-S2-T08b)
  - `STATUS_COMMANDS` in `src/cli/commands/status.ts`: `const STATUS_COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `startCliBench` in `src/testing/cli-process-bench.ts`: `startCliBench(): Promise<CliProcessBench>` (M3-S15-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string` (M3-S2-T12)

**Goal.** `mindhead ls` and `mindhead status` show each fault, each cause and the next command below the table of the workspaces.

**Steps**
1. In `ls`, print the table as before. Its state column has the shown state of the object, also `unreachable`. If a listed workspace gives at least one line of `noteLines`, print an empty line and then these lines, in the sequence of the table.
2. Give `noteLines` the name of the host from the list of the hosts, and the fields `shown` and `cause` of the workspace. Pass each cause and each build line through `inlineOutside` of "src/cli/quote.ts" first, because they can have text from outside.
3. In `status`, print the same lines below the table of the workspaces. Use one function for the two commands, and put it into `status.ts`.
4. With `--json`, the output is the object without a change. Print no line of `noteLines` there.
5. In the end-to-end test, start a workspace with `startScriptedWorkspace(target, { prompt: "hello", name: "red" })`. Stop its answers with the engine command `pause` for the main container. Repeat `ls` until the row of `red` changes, for at most 90 seconds. Then use `unpause` and repeat in the same way.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-7: ls shows unreachable with its cause` | `src/cli/commands/workspace-notes.test.ts` | A workspace `red` with `shown: "unreachable"` and the cause `time limit`: `run(["ls"])` has a row with `red` and `unreachable`, and the line `red: unreachable: time limit`. |
| `LFC-55 EGR-44: ls shows running and the network fault` | same | `shown: "running"` with `networkFault: "no gate"` gives a row with `running` and the line `red: network fault: no gate`. |
| `TRN-65 STO-34: ls tells the restart and the owner` | same | One workspace with `linkRefused: true` and one with the owner `laptop` give the line with `mindhead restart red` and the line `blue on one belongs to the controller laptop (c2)`. |
| `IMG-33: status marks a workspace with an older image` | same | With `olderImage: true`, `run(["status"])` prints `red uses an older image. Run "mindhead restart red" to move it.` |
| `IMG-39: ls shows the image and the last line` | same | With `building: { type: "base", line: "Get:1 packages" }`, `ls` prints `red: image base: Get:1 packages`. After a change of the line by the test, a second `ls` prints the new line. |
| `DGN-39: ls gives the command for the explanation` | same | With `shown: "error"`, `ls` prints `red: the start failed. Read the explanation: mindhead logs red`. |
| `LFC-7: a real workspace without an answer is unreachable` | `tests/e2e/command-output.test.ts` | After step 5, the row of `red` in `runCli(["ls"], { home: target.home })` contains `unreachable` and not `stopped`. After `unpause`, it contains `running` again. |

**Acceptance**

```sh
bun test src/cli/commands/workspace-notes.test.ts tests/e2e/command-output.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A workspace without a note adds no line.
- [ ] `ls` and `status` have no second text for a fault.

**Common mistakes.** A paused container still is in the list of the engine. The shown state is `unreachable` because the link does not answer (LFC-8), and the stored state stays `running`.

### M3-S15-T09 Tell bad records and missing references as problems

- Size: medium
- Depends on: M3-S15-T01
- Implements: none
- Secondary: DAT-31, PRJ-23, PRJ-26, STO-22
- Read: docs/specs/controller/store.md section 4 "Bad records"; docs/specs/interfaces/data-model.md section 4 "References"; docs/specs/controller/projects.md section 4.5
- Files: create `src/controller/diagnostics/start-problems.ts`; create `src/controller/diagnostics/start-problems.test.ts`; change `src/controller/components/start-controller.ts`; change `src/shared/api/state.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `ProblemRow` in `src/shared/api/state.ts`: `type ProblemRow = { kind: string; workspaceId?: string; what?: string; cause: string; next?: string; at: number }`
  - `raiseStoreProblems` in `src/controller/diagnostics/start-problems.ts`: `raiseStoreProblems(store: Store, problems: Problems, ids: IdSource): void`
- Uses:
  - `findMissingReferences` in `src/controller/data-model/missing-references.ts`: `findMissingReferences(store: Store, kinds: readonly RecordKind<unknown>[]): readonly BadRecord[]` (M0-S3-T11)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `createProblems` in `src/controller/diagnostics/problems.ts`: `createProblems(clock: Clock): Problems` (M0-S4-T08)
  - `openSettingsFile` in `src/controller/settings/settings-file.ts`: `openSettingsFile(deps: { path: string; clock: Clock; onChange(state: SettingsState): void }): SettingsFile` (M1-S5-T12)
  - `ErrorBody` in `src/shared/errors/error-message.ts`: `type ErrorBody = { code: ErrorCode; outcome: "failure" | "not known"; what: string; cause: string; next: string; request: string; external?: string }` (M0-S4-T06)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `stateHandlers` in `src/controller/server-interface/state.ts`: `stateHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `ProblemObject` in `src/shared/api/state.ts`: `type ProblemObject = { kind: "agent-status"; workspaceId: string; cause: string; at: number }` (M3-S4-T05)

**Goal.** The method `state` has one entry for each bad record, each missing reference and each fault of the settings file.

**Steps**
1. In `start-problems.ts`, export `raiseStoreProblems`. For each entry of `store.badRecords()`, call `problems.raise("record:<kind>:<key>", <error>)`. The error has `what` `The record <kind> <key> cannot be read.`, the cause of the entry, and `next` `The record stays in the store. All other records are in use.`
2. For each entry of `findMissingReferences(store, ALL_RECORD_KINDS)`, call `problems.raise("reference:<kind>:<key>", <error>)` with `what` `The record <kind> <key> names a record that is absent.` and the cause of the entry. The code of the two errors is `internal-error`, the outcome is `failure`, and `request` is a new identifier of `ids`.
3. In `startController`, call `raiseStoreProblems` one time after the store is open and `problems` exists.
4. In `src/shared/api/state.ts`, export `ProblemRow`, and use it in the place of `ProblemObject` for the list `problem`. The kind `agent-status` stays as it is. The new kind is `controller` (addition to the specification).
5. In `stateHandlers`, add one row of the kind `controller` for each entry of `controller.problems.present()`, with `what`, `cause` and `next` of its error and `since` as `at`. Leave out an entry that has the same cause and the same time as a row of the kind `agent-status`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-22: each bad record has its kind, its identifier and its cause` | `src/controller/diagnostics/start-problems.test.ts` | Two rows of the store file are bad: one has broken JSON, one fails its schema. `state` gives two rows of the kind `controller`. Each `what` contains the kind and the key of its record, and the two causes are different. |
| `DAT-31: a workspace of an absent project is a problem` | same | The test deletes the project row with `bun:sqlite` and starts the controller. One row has the `what` with the key of the workspace and a cause that contains `refers to absent project`. `state` still has each workspace. |
| `PRJ-23: a bad setting has its name and its cause` | same | The test writes a port number in the place of the list `allow` into the settings file of a running controller. After `onChange` of the settings file ran, `state` has a row that contains `allow` and a cause that is not empty. |
| `PRJ-26: an unknown name of the file is told` | same | With the name `alow` in the file, a row contains `alow`. After the test removes the name, the row is absent. |

**Acceptance**

```sh
bun test src/controller/diagnostics/start-problems.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No row contains the value of a record or of a setting that failed its check.
- [ ] A controller without a problem gives an empty list.

**Common mistakes.** Wait for the change event of the settings file with the listener of `openSettingsFile`, not with a fixed time.

### M3-S15-T09b Tell a failed replacement of a gate

- Size: small
- Depends on: M3-S15-T09
- Implements: none
- Secondary: EGR-43
- Read: docs/specs/isolation/network-access.md section 4 "Replacement of the gate"
- Files: create `src/controller/network-access/gate-notice.ts`; create `src/controller/network-access/gate-notice.test.ts`; change `src/controller/lifecycle/host-events.ts`
- Gives:
  - `rulesText` in `src/controller/network-access/gate-notice.ts`: `rulesText(rules: GateRules | undefined): string`
  - `gateNotice` in `src/controller/network-access/gate-notice.ts`: `gateNotice(problems: Problems, ids: IdSource, workspaceName: string): (notice: GateNotice) => Promise<Outcome<true, string>>`
- Uses:
  - `replaceGate` in `src/controller/network-access/gate-replacement.ts`: `replaceGate(deps: ReplacementDeps, input: ReplacementInput): Promise<Outcome<true, ReplacementReason>>` (M2-S4-T08)
  - `createProblems` in `src/controller/diagnostics/problems.ts`: `createProblems(clock: Clock): Problems` (M0-S4-T08)
  - `ErrorBody` in `src/shared/errors/error-message.ts`: `type ErrorBody = { code: ErrorCode; outcome: "failure" | "not known"; what: string; cause: string; next: string; request: string; external?: string }` (M0-S4-T06)
  - `GateNotice` in `src/controller/network-access/gate-replacement.ts`: `type GateNotice = { workspaceId: string; cause: string; rulesInEffect: GateRules | undefined }` (M2-S4-T08)
  - `GateRules` in `src/shared/gate-rules.ts`: `type GateRules = { mode: "public" } | { mode: "allowlist"; allow: string[] }` (M2-S3-T03)
  - `onHostOnline` in `src/controller/lifecycle/host-events.ts`: `onHostOnline(deps: LifecycleDeps, hostId: string): Promise<void>` (M2-S8-T06b)
  - `resumeReplacement` in `src/controller/network-access/resume-replacement.ts`: `resumeReplacement(store: Store, deps: ReplacementDeps, workspaceId: string): Promise<Outcome<true, string>>` (M2-S4-T09b)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** A person gets one notice with the failure of a replacement and the rules that the gate still applies.

**Steps**
1. In `gate-notice.ts`, export `rulesText`: `public destinations` for the mode `public`, and `only <name>, <name>` with the destinations in their sequence for `allowlist`. An empty list gives `no destination`, and `undefined` gives `not known`.
2. Export `gateNotice`. The function that it returns calls `problems.raise("gate-replacement:<workspaceId>", <error>)` and gives `success(true)`. The error has `what` `The network rules of <workspaceName> did not change.`, the cause of the notice, and `next` `Rules in effect: <rulesText>. Change the network rules of the workspace again.` `request` is a new identifier of `ids`.
3. In `onHostOnline`, use `gateNotice` with `deps.problems`, `deps.ids` and the name of the workspace as `notify`, in the place of the function of M2-S8-T06b that raises the same key. Each later caller of `replaceGate` does the same.
4. In `onHostOnline`, a `resumeReplacement` with `success` that called `notify` zero times ends the notice: call `problems.end("gate-replacement:<workspaceId>")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-43: the notice has the failure and the rules in effect` | `src/controller/network-access/gate-notice.test.ts` | A notice for `red` with the cause `time limit` and the rules `allowlist` with `a.example`. `present()` has one entry. Its cause is `time limit`, and `next` starts with `Rules in effect: only a.example.` |
| `EGR-43: the same failure two times gives one notice` | same | Two equal calls give one entry and one call of the listener of `onChange`. |
| `EGR-43: a good replacement ends the notice` | same | On the bench, the key `gate-replacement:<id>` is present, and the store has a record `gateReplacement` whose `gate` answers with the new rules. After `onHostOnline`, `present()` has no such key. |

**Acceptance**

```sh
bun test src/controller/network-access/gate-notice.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The rules in the notice come from `rulesInEffect` and never from the request.

### M3-S15-T10 Give the project its image and refresh lines

- Size: medium
- Depends on: none
- Implements: none
- Secondary: GIT-4, IMG-13
- Read: docs/specs/hosts/images.md section 4.3; docs/specs/workspaces/git-flow.md section 4.1
- Files: create `src/controller/projects/project-notes.ts`; create `src/controller/projects/project-notes.test.ts`; change `src/shared/api/state.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `projectNotes` in `src/controller/projects/project-notes.ts`: `projectNotes(project: ProjectRecord, now: number): string[]`
- Uses:
  - `customImageLine` in `src/shared/custom-image.ts`: `customImageLine(image: StoredCustomImage): string` (M1-S4-T04)
  - `refreshLines` in `src/shared/refresh-view.ts`: `refreshLines(view: { refreshedAt: number; failure?: string }, now: number): string[]` (M1-S5-T09)
  - `stateHandlers` in `src/controller/server-interface/state.ts`: `stateHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `ProjectRecord` in `src/shared/records/projects.ts`: `type ProjectRecord = { id: string; name: string; source: string; settings: Record<string, unknown>; imageDigest?: string; imageDigestAt?: number; approvedAddresses: string[]; refreshedAt?: number; refreshFailure?: string }` (M0-S3-T02b)

**Goal.** The method `state` gives for each project the custom image with its digest and time, and a failed refresh with its cause and the time of the last good one.

**Steps**
1. In `project-notes.ts`, export `projectNotes`. If `settings.image`, `imageDigest` and `imageDigestAt` are there, the first line is that of `customImageLine` with these three values as `name`, `digest` and `at`.
2. If `refreshFailure` is there and `refreshedAt` is there, add the lines of `refreshLines({ refreshedAt, failure: refreshFailure }, now)`. Without `refreshFailure`, add nothing.
3. If `refreshFailure` is there and `refreshedAt` is absent, add `last refresh failed: <refreshFailure>` and `last successful refresh: not known`.
4. In the schema of the objects `project` of the method `state`, add the optional field `notes`, a list of texts (addition to the specification). Fill it in `stateHandlers` with the time of the clock of the controller.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-13: the line has the digest and the time` | `src/controller/projects/project-notes.test.ts` | A project with the setting `image` `shop:1`, a digest `sha256:ab12` and `imageDigestAt` 1767225600000 gives one line that contains `sha256:ab12` and `2026-01-01`. |
| `GIT-4: a failed refresh has its cause and the last good time` | same | With `refreshFailure: "no connection"` and `refreshedAt` 1767225600000, the lines contain `last refresh failed: no connection` and `last successful refresh: ` with `2026-01-01`. |
| `GIT-4: a time that is absent is not known` | same | With only `refreshFailure`, one line is `last successful refresh: not known`. |

**Acceptance**

```sh
bun test src/controller/projects/project-notes.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A project without a custom image and without a failure has an empty list.

### M3-S15-T10b Print the problems and the project lines in status

- Size: small
- Depends on: M3-S15-T01, M3-S15-T08b, M3-S15-T09, M3-S15-T09b, M3-S15-T10
- Implements: none
- Secondary: DAT-31, EGR-43, GIT-4, IMG-13, PRJ-23, PRJ-26, STO-22
- Read: docs/specs/interfaces/command-line.md table 1 row `status` and section 4 "Output"
- Files: change `src/cli/commands/status.ts`; create `src/cli/commands/status-problems.test.ts`
- Gives:
  - `problemLines` in `src/cli/commands/status.ts`: `problemLines(problems: readonly ProblemRow[]): string[]`
- Uses:
  - `ProblemRow` in `src/shared/api/state.ts`: `type ProblemRow = { kind: string; workspaceId?: string; what?: string; cause: string; next?: string; at: number }` (M3-S15-T09)
  - `STATUS_COMMANDS` in `src/cli/commands/status.ts`: `const STATUS_COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `startCliBench` in `src/testing/cli-process-bench.ts`: `startCliBench(): Promise<CliProcessBench>` (M3-S15-T01)
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string` (M3-S2-T12)

**Goal.** `mindhead status` prints each project line and each problem with its cause and its next step.

**Steps**
1. In `status`, print `<project name>: <line>` below the table of the projects for each text of the field `notes`.
2. Export `problemLines`. A row of the kind `controller` gives the three lines `<what>`, `  Cause: <cause>` and `  Next step: <next>`. A row of the kind `agent-status` keeps the line that M3-S4-T05 gave it.
3. Print the lines after the last table, below the line `Problems:`. Without a row, print neither. Pass each cause through `inlineOutside` of "src/cli/quote.ts".
4. A problem does not change the exit code of `status`: the read succeeded.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-22 DAT-31: status shows a bad record and a missing reference` | `src/cli/commands/status-problems.test.ts` | Two rows with the `what` `The record host h1 cannot be read.` and `The record workspace w1 names a record that is absent.` and their causes. `stdout` has the two texts, and each next line starts with `  Cause: `. |
| `PRJ-23 PRJ-26: status shows the setting and the unknown name` | same | Rows whose `what` contains `allow` and `alow` are in `stdout` with their causes. |
| `EGR-43: status shows the rules in effect` | same | A row with the `next` `Rules in effect: only a.example.` gives the line `  Next step: Rules in effect: only a.example.` |
| `IMG-13 GIT-4: status shows the lines of a project` | same | A project `shop` with the notes `shop:1 sha256:ab12` and `last refresh failed: no connection` gives `shop: shop:1 sha256:ab12` and `shop: last refresh failed: no connection`. |
| `STO-22: without a problem there is no heading` | same | With an empty list, `stdout` does not contain `Problems:`, and `exitCode` is 0. |

**Acceptance**

```sh
bun test src/cli/commands/status-problems.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `status --json` has the rows and the notes as data, without a line for a person.

### M3-S15-T11 Name the processes before a restart

- Size: small
- Depends on: M3-S15-T01
- Implements: none
- Secondary: IMG-32
- Read: docs/specs/hosts/images.md section 4.7; docs/specs/interfaces/command-line.md section 4 "Confirmation and force"
- Files: change `src/cli/commands/workspaces.ts`; create `src/cli/commands/restart.test.ts`
- Gives: none
- Uses:
  - `moveQuestion` in `src/shared/move-view.ts`: `moveQuestion(view: MoveView): string[]` (M1-S4-T08)
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]` (M3-S2-T08b)
  - `startCliBench` in `src/testing/cli-process-bench.ts`: `startCliBench(): Promise<CliProcessBench>` (M3-S15-T01)

**Goal.** `mindhead restart` names each process that ends, asks, and restarts only after a `y`.

**Steps**
1. In `restart` without `--force`, read `effect.get` for `workspace.renew`. Make a `MoveView` with the name of the workspace and one entry of `processes` for each item with the action `stop`.
2. If the effect has no such item, send `workspace.renew` with the effect identifier without a question. Else print the lines of `moveQuestion(view)` on standard error, and add ` [y/N]` to the last one.
3. Only `y` or `yes` sends `workspace.renew` with the `effect` that was shown. Each other answer prints `The workspace did not change.` and ends with the exit code 1.
4. If `effect.get` gives not known, print the lines of `moveQuestion` for processes that are not known on standard error. Then end with the result not known (exit code 2), without a question and without a change.
5. Keep the way without a terminal (CLI-53) and `--force` as M3-S2-T10 made them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-32: the two processes are named before the question` | `src/cli/commands/restart.test.ts` | The effect has the items `node server.js` and `bash` with the action `stop`. `answer(["restart", "red"], ["y"])` has an `output` where the two names come before `[y/N]`. Then `target.calls` has one `workspace.renew` with the shown effect. |
| `IMG-32: the answer n restarts nothing` | same | With the answer `n`, `exitCode` is 1, and `target.calls` has no `workspace.renew`. |
| `IMG-32: processes that are not known are told` | same | `effect.get` gives `unknown` with `time limit`. `run(["restart", "red"])` has `exitCode` 2, `stderr` contains `processes: not known: `, and no `workspace.renew` arrives. |

**Acceptance**

```sh
bun test src/cli/commands/restart.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `restart` prints an unknown list of processes never as an empty list.

### M3-S15-T12 Read a project before its addition

- Size: medium
- Depends on: M3-S15-T01
- Implements: none
- Secondary: EGR-46, GIT-51, PRJ-6
- Read: docs/specs/controller/projects.md sections 4.1 and 4.9 with table 3; docs/specs/workspaces/git-flow.md section 4.10
- Files: change `src/shared/api/projects.ts`; change `src/controller/projects/calls.ts`; change `src/controller/projects/project-service.ts`; create `src/controller/projects/preview.test.ts`
- Gives:
  - `project.preview` in `src/shared/api/projects.ts`: `project.preview({ source: string; harness?: string }): { name: string; branches: string[]; defaultBranch: string | null; fromDirectory: boolean; allowlist: string[] }`
  - `project.add` in `src/shared/api/projects.ts`: `project.add({ source: string; name?: string; host?: string; harness?: string; egress?: Egress; mainBranch?: string }): Project`
  - `ProjectPreview` in `src/controller/projects/project-service.ts`: `type ProjectPreview = { name: string; branches: string[]; defaultBranch: string | null; fromDirectory: boolean; allowlist: string[] }`
- Uses:
  - `projectHandlers` in `src/controller/projects/calls.ts`: `projectHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T07)
  - `offerAllowlist` in `src/controller/network-access/network-mode.ts`: `offerAllowlist(input: { harnessDomains: string[]; registry: string | undefined }): { mode: "allowlist"; destinations: string[] }` (M2-S3-T11)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitServer>` (M3-S9-T04)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `ProjectService.preview` in `src/controller/projects/project-service.ts`: `preview(source: string, signal?: AbortSignal): Promise<Outcome<ProjectPreview, AddRefusal>>` (M1-S5-T14c)
  - `Controller.harnesses` in `src/controller/components/start-controller.ts`: `controller.harnesses: HarnessSet` (M3-S3-T01)
  - `Controller.settings` in `src/controller/components/start-controller.ts`: `settings: SettingsFile` (M1-S5-T12c)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A client gets the branches, the default branch and the destinations of the network mode `allowlist` before it adds a project, and can name the main branch.

**Steps**
1. In `projects.ts`, define `project.preview` with the class `read` (addition to the specification: table 19 of Server interface has no such method). Add the optional parameter `mainBranch` to `project.add` (addition to the specification).
2. In `project-service.ts`, add the field `defaultBranch: string | null` to `ProjectPreview`. The parameters of `ProjectService.preview` stay. It is `null` only if the origin answered without a default branch. An origin without an answer gives `unknown`.
3. The handler replaces `allowlist` of the preview by the `destinations` of `offerAllowlist`: `harnessDomains` are the `domains` of the definition of the harness, or of the first one of `controller.harnesses.list()`, and `registry` is `build.registry` of `controller.settings`.
4. In `projectHandlers`, add the handler of `project.preview`. Map its failures as `project.add` does it. Pass `mainBranch` from `project.add` to `ProjectService.add`.
5. Map `main_branch_needed` and `main_branch_absent` to `parameter-not-valid`, with the names of the branches in the cause and the next step `Give the name of the main branch.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-51: a directory gives its branches and stores nothing` | `src/controller/projects/preview.test.ts` | A repository of `makeGitRepository` with the branches `main`, `dev` and `old`: `project.preview` gives the three names and `fromDirectory: true`, and the store has 0 projects. |
| `PRJ-6: an origin without a default branch gives null` | same | An origin with a detached `HEAD` and the branches `main` and `dev` gives `defaultBranch: null`. With `mainBranch: "dev"`, `project.add` stores a project whose `settings.mainBranch` is `dev`. |
| `PRJ-6: an addition without the main branch is refused with the names` | same | For the same origin, `project.add` without `mainBranch` gives `failure` with `parameter-not-valid`, a cause with `main` and `dev`, and 0 projects in the store. |
| `EGR-46: the preview has the destinations of the harness and the registry` | same | A test definition with `domains: ["api.example"]` and `build.registry` `https://npm.example` give an `allowlist` that contains `api.example` and `npm.example`, each one time. |
| `PRJ-6: an origin without an answer is not an origin without a branch` | same | `startGitServer` in the mode `hang`, with a `TestClock` at the limit: `project.preview` gives `unknown`, and no value `null` for `defaultBranch`. |

**Acceptance**

```sh
bun test src/controller/projects/preview.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `project.preview` writes no file, no record and no mirror.

### M3-S15-T12b Ask before the addition of a project

- Size: medium
- Depends on: M3-S15-T12
- Implements: none
- Secondary: EGR-46, GIT-51, PRJ-6, PRJ-51
- Read: docs/specs/controller/projects.md sections 4.1 and 4.9; docs/specs/interfaces/command-line.md table 2
- Files: change `src/cli/commands/project.ts`; create `src/cli/commands/project-add.test.ts`
- Gives:
  - `mindhead project add` in `src/cli/commands/project.ts`: `mindhead project add <address or directory> [--name <name>] [--host <host>] [--harness <harness>] [--network <mode>] [--main-branch <name>]`
- Uses:
  - `project.preview` in `src/shared/api/projects.ts`: `project.preview({ source: string; harness?: string }): { name: string; branches: string[]; defaultBranch: string | null; fromDirectory: boolean; allowlist: string[] }` (M3-S15-T12)
  - `project.add` in `src/shared/api/projects.ts`: `project.add({ source: string; name?: string; host?: string; harness?: string; egress?: Egress; mainBranch?: string }): Project` (M3-S15-T12)
  - `directoryLines` in `src/shared/project-view.ts`: `directoryLines(branches: readonly string[]): string[]` (M1-S5-T14)
  - `networkOffer` in `src/shared/project-view.ts`: `networkOffer(allowlist: readonly string[]): NetworkOffer[]` (M1-S5-T14)
  - `startCliBench` in `src/testing/cli-process-bench.ts`: `startCliBench(): Promise<CliProcessBench>` (M3-S15-T01)

**Goal.** `mindhead project add` shows the branches of a directory, asks for an absent main branch, and offers the network mode `allowlist`.

**Steps**
1. Add the option `--main-branch <name>` (addition to the specification). Call `project.preview` first. A failure or an unknown result ends the command without `project.add`.
2. If `fromDirectory` is `true`, print the lines of `directoryLines(branches)` on standard error. If standard input is a terminal, ask `Add this directory as a project? [y/N]`. Each answer other than `y` or `yes` ends with `The project was not added.` and the exit code 1.
3. If `defaultBranch` is `null` and `--main-branch` is absent, print `The origin has no default branch. Branches: <names with commas>` and `Main branch: ` on standard error. Read one line of standard input, also if it is not a terminal.
4. If the line is empty or is not one of `branches`, end with the exit code 1 and `Give the main branch with --main-branch <name>.`
5. Without `--network`, print for each entry of `networkOffer(allowlist)` the text and its destinations on standard error. If standard input is a terminal, ask `Use the network mode allowlist? [y/N]`. Only `y` or `yes` sends `egress` with the mode `allowlist` and the shown destinations.
6. Without an answer, or without a terminal, send no `egress`: the controller then uses `public` (PRJ-52). Send `mainBranch` only if step 3 or the option gave it. With `--network allowlist`, send the destinations of the preview.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-51: the branches come before the addition` | `src/cli/commands/project-add.test.ts` | A preview with `fromDirectory: true` and three branches. With the answers `y`, `n`, the `output` has the three names before `Add this directory`, and one `project.add` arrives. With the answer `n`, no `project.add` arrives. |
| `PRJ-6: the command asks for the main branch` | same | `defaultBranch: null` with `main` and `dev`. `run(["project", "add", "https://git.example/a.git"], "dev\n")` has `Main branch: ` in `stderr`, and `project.add` has `mainBranch: "dev"`. |
| `PRJ-6: a name that the origin does not have is refused` | same | With the standard input `none\n`, and with an empty one, `exitCode` is 1, `stderr` contains `--main-branch`, and no `project.add` arrives. |
| `PRJ-51 EGR-46: the offer has the destinations and a y selects it` | same | `allowlist` is `["api.example", "npm.example"]`. The `output` contains the two names, and with the answer `y`, `project.add` has `egress` with the mode `allowlist` and the two names. |
| `PRJ-51: without a selection there is no mode in the call` | same | With the answer `n`, and without a terminal, `project.add` has no `egress`. |

**Acceptance**

```sh
bun test src/cli/commands/project-add.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each question goes to standard error, so that `--json` keeps one JSON value on standard output.
- [ ] `project.ts` has no list of destinations.

### M3-S15-T13 Print what a project setting permits

- Size: medium
- Depends on: M3-S15-T01, M3-S15-T12b
- Implements: none
- Secondary: PRJ-11, PRJ-63
- Read: docs/specs/controller/projects.md section 4.2 with table 1, and requirement PRJ-63
- Files: change `src/controller/projects/calls.ts`; change `src/cli/commands/project.ts`; create `src/cli/commands/project-set.test.ts`
- Gives: none
- Uses:
  - `checkSettings` in `src/shared/project-settings.ts`: `checkSettings(values: Record<string, unknown>, known: KnownValues): Outcome<CheckedSettings, "not_permitted">` (M1-S5-T05)
  - `publishWarning` in `src/shared/project-view.ts`: `publishWarning(setting: "ask" | "allow" | "deny"): Found<string>` (M1-S5-T14)
  - `projectHandlers` in `src/controller/projects/calls.ts`: `projectHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T07)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startCliBench` in `src/testing/cli-process-bench.ts`: `startCliBench(): Promise<CliProcessBench>` (M3-S15-T01)

**Goal.** A refused value of `mindhead project set` is printed with its setting and the permitted values, and `--publish allow` tells its effect.

**Steps**
1. In `projectHandlers`, use the full message of `checkSettings` as the cause of the error `parameter-not-valid` for `project.update`: one entry for each bad value, with the label, the option, the value and the permitted values. The next step is `Correct the values and send the command again. No value changed.`
2. In `project set`, send an option for a number as the number if the text is a decimal number, and else as the text itself. The controller then refuses `4g` with its rule. The command refuses no value by itself.
3. After a success of `project set` with `--publish`, write the text of `publishWarning(<value>)` to standard error if it is found.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-11: a refused value has its setting and the permitted values` | `src/cli/commands/project-set.test.ts` | A real store with the project `shop`, through `serveController`; `home` is the `MINDHEAD_HOME` of its controller. `runCli(["project", "set", "shop", "--cpus", "2", "--memory", "4g"], { home })` has `exitCode` 1. `stderr` contains `--memory`, `4g` and `1024`, and does not contain `--cpus`. |
| `PRJ-11: one bad value changes nothing` | same | After the same command, the record of `shop` has the same limits as before. |
| `PRJ-63: allow tells that agents publish without an approval` | same | `project set shop --publish allow` has `exitCode` 0, and `stderr` contains `Agents of this project then publish without a further approval.` |
| `PRJ-63: ask gives no such text` | same | `project set shop --publish ask` has an empty `stderr`. |

**Acceptance**

```sh
bun test src/cli/commands/project-set.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The rules and the permitted values stand only in the table of "src/shared/project-settings.ts".

### M3-S15-T14 Print why a host stays and what stays on it

- Size: medium
- Depends on: M3-S15-T01, M3-S15-T02b
- Implements: none
- Secondary: HST-50, HST-60
- Read: docs/specs/hosts/hosts.md section 4.11; docs/specs/interfaces/server-interface.md table 18 row `host.remove`
- Files: change `src/controller/hosts/calls.ts`; change `src/cli/commands/host.ts`; create `src/cli/commands/host-rm.test.ts`
- Gives: none
- Uses:
  - `hostHandlers` in `src/controller/hosts/calls.ts`: `hostHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T06)
  - `hostRemovalLines` in `src/shared/host-removal-view.ts`: `hostRemovalLines(hostName: string, ends: readonly HostObjectEnd[]): string[]` (M1-S4-T11)
  - `HostObjectEnd` in `src/shared/host-removal-view.ts`: `type HostObjectEnd = { object: string; kind: "image" | "volume"; result: "removed" | "stays"; cause?: string }` (M1-S4-T10)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startCliBench` in `src/testing/cli-process-bench.ts`: `startCliBench(): Promise<CliProcessBench>` (M3-S15-T01)

**Goal.** `mindhead host rm` names the projects that use the host, or each object that stays there with its cause.

**Steps**
1. In `hostHandlers`, the handler of `host.remove` gives for each entry of `stays` one entry of `stayed` with the name `<kind> <object>` and the cause. An entry without a cause gets `not known`.
2. Map the reason `used_by_projects` to `object-in-use`. The cause of the error is the full message, which has the name of each project, and the next step is `mindhead project set <project> --host <other host>`.
3. In `host rm`, make a list of `HostObjectEnd` from `stayed`: the first word of the name is the kind, the other text is the object, and the result is `stays`. Print the lines of `hostRemovalLines(<host name>, <list>)` on standard output.
4. An object that stays does not change the exit code 0: the controller forgot the host.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-50: the projects that use the host are in the error` | `src/cli/commands/host-rm.test.ts` | A real store with the host `one` and the projects `shop` and `blog` that have it as their default host, through `serveController`; `home` is the `MINDHEAD_HOME` of its controller. `runCli(["host", "rm", "one"], { home })` has `exitCode` 1, `stderr` contains `shop` and `blog`, and the record of `one` stays. |
| `HST-60: an object that stays has its cause` | same | `host.remove` answers with `stayed: [{ name: "volume mindhead-repo-ab", cause: "volume is in use" }]`. `stdout` has the line `stays on one: volume mindhead-repo-ab: volume is in use`. |
| `HST-60: a host without an object says so` | same | With an empty list, `stdout` contains `one has no object of this controller`. |

**Acceptance**

```sh
bun test src/cli/commands/host-rm.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `host.ts` has no text of its own for an object that stays.

### M3-S15-T15 Add the demonstration of the sprint

- Size: small
- Depends on: M3-S15-T02b, M3-S15-T03, M3-S15-T04, M3-S15-T05b, M3-S15-T06, M3-S15-T08b, M3-S15-T10b, M3-S15-T11, M3-S15-T12b, M3-S15-T13, M3-S15-T14
- Implements: none
- Secondary: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m3-s15.ts`
- Gives: none
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)

**Goal.** One script shows each delivery of this sprint with real commands and a temporary home.

**Steps**
1. Create the script with a temporary `MINDHEAD_HOME`, a test engine of `makeFakeEngine("podman")`, a controller and `serveController` with the port 0. It prints `STEP <n> OK: <text>` after each step and exits with 1 at the first step that fails.
2. Step 1 runs `host` and examines that a load value has a time. Step 2 sets the test engine to give no answer, starts a new controller on the same home, and examines that `host` prints `not known:` for the free memory and no 0.
3. Step 3 writes the name `alow` into the settings file and examines that `status` prints it. Step 4 adds a directory of `makeGitRepository` with `project add` through `runWithAnswer`, and examines that the branches come before the question.
4. Step 5 runs `project set <project> --memory 4g` and examines the text with the permitted values. Step 6 runs `host rm local` and examines the refusal.
5. Step 7 makes a start fail, runs `ls`, and examines that `logs <workspace>` prints the explanation. Step 8 runs `logs --level debug` and examines the answer.
6. The script ends the controller, deletes the home, and prints `M3-S15 DEMO PASSED` as the last line.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s15.ts
bun run check
```

Expected: the last line is `M3-S15 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script needs no real engine and no network.
- [ ] A failed step prints the output of its command.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S15
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s15.ts
```

Expected: one line `STEP <n> OK` for each step of the last card. The last line is `M3-S15 DEMO PASSED`.
