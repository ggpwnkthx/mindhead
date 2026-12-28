# M6-S8b Carried parts of the release milestone

Milestone: M6 release
Sprint: M6-S8b
Depends on: M6-S8
Requirements: none
Specifications: none
Tasks: 9
New dependencies: none

## Goal

Show the parts of earlier requirements that the full sprints M6-S2 to M6-S7 could not take, before the release sprint.
This sprint implements no new requirement. Each card has the carried requirement in the line `Secondary`.

## Prerequisites

```sh
bun run check
bun run trace M6-S7
bun run trace M6-S8
```

Expected: exit code 0; `0 requirements without a test`; `0 requirements without a test`.

## Deliveries

- D1: Each row of the Carried tables that names this sprint has a card here, with a test whose name starts with the requirement (M6-S8b-T01 to M6-S8b-T08).
- D2: The Environment view shows the devices of a workspace with their live condition (M6-S8b-T07).

## Tasks

### M6-S8b-T01 Show that each server method has its handler

- Size: small
- Depends on: none
- Implements: none
- Secondary: API-40
- Read: docs/specs/interfaces/server-interface.md tables 5 to 14 and section 6 (API-40)
- Files: create `src/controller/server-interface/all-handlers.test.ts`
- Gives: none
- Uses:
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `TestServer` in `src/testing/test-server.ts`: `type TestServer = { address: string; token: string; clock: TestClock; controller: Controller; engine: FakeEngine; call(method: string, params?: object, headers?: object): Promise<{ status: number; body: unknown }>; openEvents(revision?: string | null): Promise<EventsProbe>; stop(): Promise<void> }` (M4-S1-T01c)

**Goal.** A test shows that no method of the server interface waits for a later sprint.

**Steps**
1. Read the names of the first column of tables 5 to 14 in `docs/specs/interfaces/server-interface.md`. A name is the text in backticks at the start of a row.
2. Start `startTestServer()` and call `productHandlers(controller)` with its `controller`.
3. Compare the three sets: the names of the tables, the keys of `METHODS`, and the keys of the handlers. The methods that the server itself answers (`hello`, `login`, `login.code` and `token.replace`) need no handler of the controller: write them as a constant list with one comment for each.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-40: each method of the tables is in the catalog` | `src/controller/server-interface/all-handlers.test.ts` | No name of tables 5 to 14 is absent in `METHODS`, and `METHODS` has no name that the tables do not have. |
| `API-40: each method has a handler` | same | The list of the names without a handler and without an entry in the constant list is empty. |
| `API-40: no method answers that it is absent` | same | A call of each method of the class `read` through HTTP with `{}` gives no answer with the code `method-not-known` or `function-not-available`. |

**Acceptance**

```sh
bun test src/controller/server-interface/all-handlers.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the names without a handler and the sprint of their specification. This card changes no product file.

### M6-S8b-T02 Show that the link has each operation of its catalog

- Size: medium
- Depends on: none
- Implements: none
- Secondary: LNK-2, LNK-3, STO-35
- Read: docs/specs/interfaces/link-messages.md section 6 (LNK-2, LNK-3); docs/specs/controller/store.md section 6 (STO-35)
- Files: create `src/supervisor/all-methods.test.ts`; create `tests/e2e/link-catalog.test.ts`
- Gives: none
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `LinkSession` in `src/shared/link/session.ts`: `class LinkSession { notify(event: string, data: unknown): void; close(): void; setRules(rules: ProtocolRules): void; setPeerFunctions(names: readonly string[]): void; peerSupports(name: LinkFunction): boolean } // also constructor, request, sendData, receive of M2-S5-T03, M2-S5-T08` (M2-S5-T09)
  - `OwnerGate` in `src/supervisor/owner-gate.ts`: `class OwnerGate { constructor(readRecord: () => Promise<Outcome<Found<OwnershipRecord>>>); check(controllerId: string | undefined): Promise<Outcome<true, "not_owner" | "no_record">>; owner(): Promise<Outcome<Found<OwnershipRecord>>> }` (M2-S9-T04)
  - `OwnershipRecord` in `src/shared/ownership.ts`: `type OwnershipRecord = { version: 1; controllerId: string; controllerName: string; revision: number; changedAt: number }` (M2-S9-T01)
  - `supervisorHandlers` in `src/controller/transport/supervisor-requests.ts`: `supervisorHandlers(workspaceId: string, handle: SupervisorRequestHandler): LinkHandlers` (M2-S5-T11)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string; project?: string; network?: "public" | "allowlist" | "open"; allow?: string[] }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M6-S7-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)
  - `runSupervisorProgram` in `src/supervisor/main.ts`: `runSupervisorProgram(argv: string[], env: Record<string, string | undefined>): Promise<number>` (M2-S3-T02)

**Goal.** Tests show that no row of the link catalog waits for a later sprint, and that a different controller can use none of them.

**Steps**
1. In the unit test, start `startSupervisor` in a temporary run directory with the same `parts` that `runSupervisorProgram` gives it, and connect one `LinkSession` to its `control.sock`. The ownership record of the test has the identifier of this session.
2. Send a request with the unknown method `x.unknown` and keep its error text. Replace the name of the method in this text by `<m>`. This is the text for a method without a handler.
3. Send each method of `LINK_CATALOG` with the sender `controller` and the parameters `{}`. An error answer is permitted. An answer whose text has the form of step 2 is not permitted.
4. For the rows with the sender `supervisor`, compare the names with the keys of `supervisorHandlers`.
5. Repeat step 3 on a second session whose controller identifier is different from the one of the record.
6. In the end-to-end test, start the server with `startServe(target.home)` and a scripted workspace on the target with a serial pair as its device. Call `devices.put`, open the port of the device in the workspace, and send bytes in the two directions.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-2 LNK-3: no row of the catalog has an unfinished schema` | `src/supervisor/all-methods.test.ts` | The text of `src/shared/link/catalog.ts` does not contain `notReady`. |
| `LNK-2: each method of the controller has a handler` | same | No answer of step 3 has the form of an unknown method. |
| `LNK-2: each method of the supervisor has a handler` | same | Each name with the sender `supervisor` that is no event is a key of `supervisorHandlers`. |
| `STO-35: each method is refused for a different controller` | same | Each answer of step 5 other than those of `hello` and `ping` has the reason `not_owner`. |
| `LNK-2 LNK-3: the device methods do their operation` | `tests/e2e/link-catalog.test.ts` | `devices.put` answers with `listening: true`. The pair gets the bytes of the workspace, and the workspace gets the bytes of the pair. |

**Acceptance**

```sh
bun test src/supervisor/all-methods.test.ts
bun test tests/e2e/link-catalog.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the names of the methods and the sprint of their specification. This card changes no product file.

### M6-S8b-T03 Repair a copied controller with a command

- Size: medium
- Depends on: none
- Implements: none
- Secondary: STO-56
- Read: docs/specs/controller/store.md STO-46, STO-47 and STO-56; docs/specs/interfaces/command-line.md table 1 (row `serve --new-controller`)
- Files: change `src/controller/store/controller-identity.ts`; change `src/controller/components/start-controller.ts`; change `src/cli/commands/serve.ts`; create `src/controller/store/new-controller.test.ts`
- Gives:
  - `renewIdentity` in `src/controller/store/controller-identity.ts`: `renewIdentity(store: Store, directories: MindheadDirectories, deps: { ids: IdSource; machine: string }): Promise<Outcome<{ controllerId: string }, "not_written">>`
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: ControllerStartOptions & { automatic?: boolean; newController?: boolean; onMigration?(from: number, to: number): void; migrations?: readonly Migration[] }): Promise<Outcome<Controller, string>> // automatic is true if absent`
- Uses:
  - `ControllerStartOptions` in `src/controller/components/start-controller.ts`: `type ControllerStartOptions = { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[]; }` (M6-S5-T04b)
  - `decideIdentity` in `src/controller/store/controller-identity.ts`: `decideIdentity(store: Found<string>, file: Outcome<Found<IdentityFile>>, newId: () => string, present: { machine: string; stateDirectory: string }): IdentityDecision` (M2-S9-T03)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `machineIdentifier` in `src/controller/installation/machine-id.ts`: `machineIdentifier(deps: { stateDir: string; ids: IdSource; readValue: () => Promise<Outcome<Secret, "no_machine_value">> }): Promise<Outcome<string, "no_machine_value" | "random_not_usable">>` (M2-S9-T02b)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: ControllerStartOptions & { automatic?: boolean; onMigration?(from: number, to: number): void; migrations?: readonly Migration[] }): Promise<Outcome<Controller, string>> // automatic is true if absent` (M6-S5-T13b)
  - `SERVE_COMMANDS` in `src/cli/commands/serve.ts`: `const SERVE_COMMANDS: CommandSpec[]` (M3-S2-T02)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)

**Goal.** The two repairs that the message about a copied controller names exist as commands.

**Steps**
1. `renewIdentity` makes a new identifier of 32 hexadecimal digits. It writes it to the store first, and then to the controller identity file with the machine and the present state directory.
2. Give the option `newController?: boolean` to `startController`. It calls `renewIdentity` before `decideIdentity`. Without the option, the start stays as it is.
3. Add the option `--new-controller` to `serve`. It passes `newController: true` and prints `This controller has the new identifier <id>. Each workspace of the earlier controller needs a takeover.`
4. Give the message for a copied controller (STO-56) these two next steps: `mindhead backup <file> --move` on the first machine, and `mindhead serve --new-controller` on this machine.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-56: the two commands of the message exist` | `src/controller/store/new-controller.test.ts` | Start a controller from a copy of the state directory. The message contains the two commands. Each one is a path of `COMMANDS` with its option. |
| `STO-56: a new identifier lets the copy start` | same | After `serve --new-controller` on the copy, the store and the identity file have one new identifier that differs from that of the first directory. Then `startServe` without the option starts. |
| `STO-56: the first controller stays the same` | same | The identity file of the first directory has the same bytes as before. |

**Acceptance**

```sh
bun test src/controller/store/new-controller.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No start without the option makes a new identifier for a copy.

### M6-S8b-T04 Remove the permissions of a removed project

- Size: small
- Depends on: none
- Implements: none
- Secondary: PRJ-46
- Read: docs/specs/controller/projects.md PRJ-46 and section 6 (PRJ-46)
- Files: create `tests/e2e/project-permissions.test.ts`
- Gives: none
- Uses:
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)

**Goal.** A test with a real serial line shows that the removal of a project removes its secrets and its permissions.

**Steps**
1. Make a serial pair and a git repository. With `runCli` and the home of the target, run `project add <path> --name shop --harness scripted`, `device add <path of the pair>` and `device share <device> --project shop`.
2. Run `secret set TOKEN --project shop` and `login scripted --key`, each with a random value on standard input. Then run `login share scripted --project shop`.
3. Run `project rm shop` with `runWithAnswer`, the answer `y` and the `MINDHEAD_HOME` of the target. Then add the project again with the same name and address, and start a workspace in it.
4. Read `devices --json`, `login --json` and the files of the directories `config` and `state` of `resolveDirectories`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-46: the device permission goes away with the project` | `tests/e2e/project-permissions.test.ts` | `devices --json` has the device without a permission. In the new workspace, `mindhead devices` lists no device. |
| `PRJ-46: no secret and no login permission stays` | same | No file of the two directories contains the value of `TOKEN`. `login --json` has `scripted` without the old project identifier. |

**Acceptance**

```sh
bun test tests/e2e/project-permissions.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the record or the file that stays. This card changes no product file.

### M6-S8b-T05 Find each file that the controller writes

- Size: medium
- Depends on: none
- Implements: none
- Secondary: INS-10, DAT-34
- Read: docs/specs/product/installation.md INS-10 and table 1; docs/specs/interfaces/data-model.md DAT-34 and table 9
- Files: create `src/testing/written-files.ts`; create `tests/e2e/written-files.test.ts`
- Gives:
  - `filesChangedBelow` in `src/testing/written-files.ts`: `filesChangedBelow(roots: readonly string[], since: number): Promise<string[]>`
- Uses:
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string; project?: string; network?: "public" | "allowlist" | "open"; allow?: string[] }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M6-S7-T02)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)
  - `scripts/e2e/sshd-stop.sh`: `sh scripts/e2e/sshd-stop.sh // ends the server of the same directory and deletes the directory` (M3-S13-T01)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)

**Goal.** A test shows that the controller writes only below its directories and to paths that a person gives.

**Steps**
1. `filesChangedBelow` walks each root and gives each file and socket whose change time (`ctimeMs`) is at or after `since`. It follows no symbolic link. A root that is absent gives nothing.
2. Start the server with `startServe(home, { env })` and new directories for `HOME`, `TMPDIR` and the working directory, and with `XDG_RUNTIME_DIR` of the machine. The roots are these four directories. Take the time before the start.
3. Do the usual operations with `runCli`: a project, a workspace with a commit, `login scripted --key`, `secret set`, `setting keptTextDays 30`, `skill add <directory>`, a host through `scripts/e2e/sshd-start.sh`, `publish` with `approve`, `rm`, `backup <file>` and `report-fault <file>`.
4. Remove the files of the engine from the list: the paths below `containers`, `crun`, `libpod`, `podman`, `netns` and `systemd` of `XDG_RUNTIME_DIR`, and below `.local/share/containers`, `.config/containers` and `.cache/containers` of `HOME`. Write this list as a constant with a comment for each entry.
5. For DAT-34, make a pattern for each row of table 9 from `controllerFiles`. A store has two more files with the endings `-wal` and `-shm`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-10: each written file is in a location of table 1 or at a given path` | `tests/e2e/written-files.test.ts` | Each path of the list is below one of the four directories of `resolveDirectories`, or it is the backup file or the fault report. The list has at least 10 entries. |
| `DAT-34: each file of table 9 is in its directory and there is no other file` | same | Each file below the four directories agrees with exactly one row. The rows store, identity, contact, log, settings, login, key, mirror and control socket each have a file. |

**Acceptance**

```sh
bun test tests/e2e/written-files.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the path of each other file and the operation that made it. This card changes no product file.

**Common mistakes.** Do not add a path of Mindhead to the constant list of the engine.

### M6-S8b-T06 Use demo mode through the usual client path

- Size: small
- Depends on: none
- Implements: none
- Secondary: CLS-37
- Read: docs/specs/window/client-state.md CLS-37 and section 6 (CLS-37); docs/specs/window/demo-mode.md section 4
- Files: create `tests/browser/demo-client-path.test.ts`
- Gives: none
- Uses:
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `listenOnFreePort` in `src/testing/free-port.ts`: `listenOnFreePort(): Promise<{ port: number; close(): Promise<void> }>` (M0-S1-T09)

**Goal.** A test shows that the window recovers, types and saves a file in demo mode as it does in normal mode.

**Steps**
1. Find a free port with `listenOnFreePort` and close it. Start `bun src/cli/main.ts serve --demo --port <port>` as a child process, and read the sign-in link from its standard error. End the process in `afterAll`.
2. Open the link in the page of `BrowserTarget`. Record the addresses of all requests and WebSocket connections of the page.
3. For the gap, close the WebSocket `/ws/events` of the page with `Network.emulateNetworkConditions` and `offline: true` for 2 seconds, then set it back.
4. Type `echo one` into the terminal of one sample agent with the state `running`, and `echo two` into that of a second one. Then open the view `files` of an agent, change a file, save it, reload the page and open the file again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-37: the window recovers after a loss in demo mode` | `tests/browser/demo-client-path.test.ts` | The sign of the connection shows the loss, and then the current state, without a reload of the page. |
| `CLS-37: two terminals in demo mode have their own echo` | same | The first terminal contains `one` and not `two`. The second one contains `two` and not `one`. |
| `CLS-37: a saved file is there after a reload in demo mode` | same | The file has the new text. Each request went to `127.0.0.1:<port>` and to a path below `/api/`, `/ws/`, `/login` or a file of the window. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/demo-client-path.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the step and the text of the page. This card changes no product file.

### M6-S8b-T07 Show the live devices in the Environment view

- Size: medium
- Depends on: none
- Implements: none
- Secondary: API-42, NAV-36
- Read: docs/specs/interfaces/server-interface.md table 4 (row Forward, preview and device); docs/specs/window/navigation.md table 4 (row Environment)
- Files: change `src/window/environment/environment-view.tsx`; change `src/testing/window-pages.ts`; create `src/controller/server-interface/live-conditions.test.ts`; create `tests/browser/environment-devices.test.ts`
- Gives: none
- Uses:
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `DevicesPanel` in `src/window/devices/devices-panel.tsx`: `DevicesPanel(props: { workspaceId?: string }): ReactNode` (M6-S2-T14)
  - `fullState` in `src/testing/window-pages.ts`: `fullState(): StateObjects` (M4-S11-T01)
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `checkPage` in `src/testing/check-accessibility.ts`: `checkPage(page: Page): Promise<Outcome<Fault[], "checker_failed">>` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `controllerStateSource` in `src/controller/server-interface/state.ts`: `controllerStateSource(controller: Controller): StateSource` (M4-S1-T01b)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)

**Goal.** The state has the live condition of each forward and device, and the Environment view of an agent shows its devices.

**Steps**
1. In the unit test, use `startTestController()`, the handlers of `productHandlers(controller)` and `read` of `controllerStateSource(controller)`. Add the path of a serial pair with the method `device.add`, and call `remove()` and later `await comeBack()` of the pair. Advance the test clock by 10 seconds after each one, and read the state again.
2. Open the link of the workspace of `seed()` with `connect` and a `startTestSupervisor`, and open a forward with `port.open`. Then stop the supervisor. The object `forward` must show the change.
3. In `window-pages.ts`, add two devices to `fullState`: one that is `free` with a permission for the first agent, and one that is `not connected` with a cause. `windowPages` gives the address `#/agents/<id>/environment` of this agent.
4. In `environment-view.tsx`, render `DevicesPanel` below the existing sections with the current workspace identifier as `workspaceId`. In the browser test, open this address on a test server whose state source gives `fullState`. Then send the change of the first device to `in use by this workspace`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-42: a device has its live condition` | `src/controller/server-interface/live-conditions.test.ts` | The object `device` has the state `free`, after `remove()` `not connected` with a cause, and after `comeBack()` `free` again. |
| `API-42: a forward has its live condition` | same | The object `forward` has its address and an open condition. After the end of the link, its condition is a different one and has a cause. |
| `NAV-36: the Environment view shows the devices` | `tests/browser/environment-devices.test.ts` | The view has the names of the two devices, the cause of the second one, and after the change the text `in use by this workspace` without a reload. |
| `NAV-36: the view with devices has no fault of the checker` | same | `checkPage` gives `success` with an empty list. |

**Acceptance**

```sh
bun test src/controller/server-interface/live-conditions.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/environment-devices.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The settings and Environment both use the existing devices panel and get the live condition from the state feed.

### M6-S8b-T08 Show the automatic contacts in the window

- Size: medium
- Depends on: none
- Implements: none
- Secondary: PRD-9
- Read: docs/specs/product/definition.md section 4.7 (the text after table 4) and PRD-9, PRD-10, PRD-38
- Files: create `src/window/navigation/automatic-contacts.tsx`; change `src/window/navigation/settings-page.tsx`; change `src/window/navigation/setting-places.ts`; create `src/window/navigation/automatic-contacts.test.tsx`
- Gives:
  - `AutomaticContacts` in `src/window/navigation/automatic-contacts.tsx`: `AutomaticContacts(): ReactNode`
- Uses:
  - `SETTING_PLACES` in `src/window/navigation/setting-places.ts`: `const SETTING_PLACES: SettingPlace[]` (M4-S3-T11)
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void` (M4-S3-T11)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)

**Goal.** A person sees in the window each connection that the controller opens by itself, and can switch each one off.

**Steps**
1. `AutomaticContacts` reads the object `setting` with the name `automaticContactList` (M6-S7-T13). Its value is a list of `{ id, purpose, addresses, interval, on }`.
2. Show a table with the columns `Purpose`, `Addresses`, `Interval` and `On`. The column `On` is a check box with the purpose as its label. Without the object, show `The list of automatic contacts is not known.`
3. A change of a check box sends `setting.put` with `useAction`: the name `automaticContacts` and the full object of the present values with the one change. For `release_check` the name is `releaseCheck` with `true` or `false`. A refused change shows `ActionResult` with the state of `useAction`, and the check box shows the stored value.
4. Read the object `setting` with the name `newestVersion`. Its value is `{ version, address }`. If it is there, show `Mindhead <version> is available: <address>` as characters above the table. No control starts an upgrade.
5. Show the component below the fields of the part `mindhead` of the settings page. Add one entry to `SETTING_PLACES` for the name `automaticContacts`, with the level `mindhead` and the address `#/settings/mindhead`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-9: the window shows each contact with its address and purpose` | `src/window/navigation/automatic-contacts.test.tsx` | Six entries give six rows with their purpose and each address. Without the object, the text of step 2 is there and no row. |
| `PRD-9: a switch changes only its contact` | same | A click on the check box of `usage` sends one `setting.put` with the name `automaticContacts` and an object in which only `usage` changed to `false`. A refused answer shows its `message`, and the check box is on. |
| `PRD-9: a newer version is a text only` | same | With `newestVersion`, the page has the version and the address. The number of buttons on the page is the same as without it. |

**Acceptance**

```sh
bun test src/window/navigation/automatic-contacts.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The list comes from the state. The window has no list of its own.

### M6-S8b-T09 Add the demonstration of the carried parts

- Size: small
- Depends on: M6-S8b-T01, M6-S8b-T02, M6-S8b-T03, M6-S8b-T04, M6-S8b-T05, M6-S8b-T06, M6-S8b-T07, M6-S8b-T08
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m6-s8b.ts`
- Gives: none
- Uses:
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)

**Goal.** One script shows the deliveries of the sprint.

**Steps**
1. Step 1 prints the number of methods of `METHODS` and of rows of `LINK_CATALOG`, and runs `bun test src/controller/server-interface/all-handlers.test.ts src/supervisor/all-methods.test.ts`.
2. Step 2 starts a server on a temporary home with `startServe` and stops it, copies its state directory, starts from the copy and prints the message with the two repairs. Then it runs `serve --new-controller` on the copy and prints the new identifier.
3. Step 3 adds the path of a serial pair with `device add`, prints `devices`, calls `remove()` of the pair and prints `devices` again.
4. Step 4 runs `bun test src/window/navigation/automatic-contacts.test.tsx` and prints its last line.
5. Print `STEP <n> OK: <text>` after each step and `M6-S8b DEMO PASSED` as the last line. Exit with 1 at the first step that fails. Remove the temporary directories at the end.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) |  | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m6-s8b.ts
bun run trace M6-S8b
bun run check
```

Expected: four lines `STEP 1 OK` to `STEP 4 OK` and the last line `M6-S8b DEMO PASSED`; `0 requirements without a test`; exit code 0.

**Done when**
- [ ] The demonstration needs no engine and no browser.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run trace M6-S8b
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m6-s8b.ts
```

Expected: `STEP 1 OK` to `STEP 4 OK`. Step 2 prints the two repairs of a copied controller. Step 3 prints the device as free and then as not connected. The last line is `M6-S8b DEMO PASSED`.
