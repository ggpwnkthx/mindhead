# M6-S5 Installation, upgrade and backup

Milestone: M6 release
Sprint: M6-S5
Depends on: M6-S4
Requirements: INS 1-6, 14-18, 20, 22-35, 43-57, 60-63; CLI 63
Specifications: docs/specs/interfaces/command-line.md, docs/specs/product/installation.md
Tasks: 24
New dependencies: age-encryption 0.4.0 (the age file format with a passphrase for the credentials in a backup; the runtime has no function for this format, and Mindhead has no cryptography of its own)

## Goal

A person installs Mindhead as one program file, upgrades it without an effect on the workspaces that run, and goes back to the release before.
A person makes a backup, recovers it on the same or on a second machine, and removes Mindhead with a list of each effect.

## Prerequisites

```sh
bun run check
bun run build
bun run trace STO-14
bun run trace STO-44
bun run trace SNP-24
grep -cE '^[0-9a-f]{32}$' /etc/machine-id
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: exit code 0 for the first two; at least one test for each of the three requirements (the store copy of M0-S2, the controller identity file of M2-S9, the removal of M3-S12); `1`; `true`.

## Deliveries

- D1: A person gets one program file, examines its integrity and starts it, or starts the source after one install command (M6-S5-T01, M6-S5-T01b). The checksum file and its signature come with the release workflow of M6-S9.
- D2: An upgrade makes a store copy, migrates, and keeps workspaces that run (M6-S5-T02, M6-S5-T03, M6-S5-T03b, M6-S5-T04, M6-S5-T04b, M6-S5-T05, M6-S5-T06).
- D3: A backup and its recovery, also on a second machine, obey INS-14, INS-24 to INS-35 and INS-52 to INS-57 (M6-S5-T07, M6-S5-T07b, M6-S5-T08, M6-S5-T09, M6-S5-T10, M6-S5-T10b, M6-S5-T11, M6-S5-T11b, M6-S5-T12).
- D4: The uninstallation removes what INS-43 to INS-50 and INS-60 to INS-63 give, and nothing else (M6-S5-T13, M6-S5-T13b, M6-S5-T14, M6-S5-T15, M6-S5-T15b).
- D5: One script shows an upgrade, a backup with its recovery, a machine move and an uninstallation (M6-S5-T15c).

## Tasks

### M6-S5-T01 Start Mindhead from one file

- Size: medium
- Depends on: none
- Implements: INS-1, INS-2, INS-3
- Secondary: INS-6
- Read: docs/specs/product/installation.md section 4.1
- Files: change `scripts/build.ts`; create `scripts/platforms.ts`; create `scripts/program-file.test.ts`; create `tests/e2e/program-file.test.ts`
- Gives:
  - `PLATFORMS` in `scripts/platforms.ts`: `const PLATFORMS: readonly { name: "linux-x64" | "linux-arm64" | "darwin-x64" | "darwin-arm64"; level: "supported" | "experimental" }[]`
  - `buildProgram` in `scripts/build.ts`: `buildProgram(entry: string, outfile: string, options?: { platform?: string }): Promise<number> // the exit code of bun build --compile`
- Uses:
  - `scripts/build.ts`: `bun scripts/build.ts (makes dist/mindhead from src/cli/main.ts)` (M0-S1-T04)
  - `buildProgram` in `scripts/build.ts`: `buildProgram(entry: string, outfile: string): Promise<number> // the exit code of bun build --compile` (M0-S2-T02)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `listenOnFreePort` in `src/testing/free-port.ts`: `listenOnFreePort(): Promise<{ port: number; close(): Promise<void> }>` (M0-S1-T09)

**Goal.** The program file starts on a machine without a language runtime and has all that a workspace needs.

**Steps**
1. In `platforms.ts`, export `PLATFORMS` with `linux-x64` (`supported`), `linux-arm64`, `darwin-x64` and `darwin-arm64` (`experimental`), as table 1 of Product definition gives them.
2. Give `buildProgram` the parameter `options`. `platform` adds `--target=bun-<platform>` to `bun build --compile`. Without the options, the function does the same as before. The release workflow of M6-S9 calls it for each platform.
3. In `program-file.test.ts`, run `bun run build` one time in `beforeAll` and copy only `dist/mindhead` to a new directory. Start it with an environment that has only `HOME` (a new directory) and `PATH` (a directory with links to `git` and `ssh`), as the present user.
4. In the same file, assert with `id -u` that the test does not run as `root`. If it does, the test fails with `Run this test as a normal user.`
5. In `tests/e2e/program-file.test.ts`, start the copied file with `serve --port <free port>` and with a directory without the source tree as its working directory. Add a project and start a workspace with the commands of the same file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-2 INS-6: the program file starts without a runtime` | `scripts/program-file.test.ts` | `serve --port <free port>` answers `GET /health` with 200 and `GET /` with 200 and `text/html`. The directory of the program file has one file, and `Bun.which("bun", { PATH })` for the `PATH` of the test is `null`. |
| `INS-1: each supported platform has a program file` | same | `PLATFORMS` has `linux-x64` with `supported`. `buildProgram("src/cli/main.ts", <file>, { platform: <the platform of the machine> })` gives 0, and the file prints the product version for `--version`. |
| `INS-3: the images and the supervisor come from the program file` | `tests/e2e/program-file.test.ts` | The copied file starts a workspace up to `running`. The label `mindhead.image` of its image is `workspace`, the working directory has no new file, and `doctor <workspace>` of this file prints the product version of the file for `supervisor-version`. |

**Acceptance**

```sh
bun test scripts/program-file.test.ts
bun test tests/e2e/program-file.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] No test makes a program file for a platform other than that of the machine.

**Common mistakes.** `bun build --compile --target` for a different platform downloads a runtime. Do this only in the release workflow.

**Out of scope.** The checksum file, the signature and the license notice (M6-S9).

### M6-S5-T01b Start Mindhead from its source

- Size: small
- Depends on: M6-S5-T01
- Implements: INS-4, INS-5, INS-6
- Read: docs/specs/product/installation.md section 4.1 and requirements INS-4 to INS-6
- Files: change `package.json`; create `scripts/source-distribution.test.ts`
- Gives: none
- Uses:
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` (M3-S6-T02)
  - `listenOnFreePort` in `src/testing/free-port.ts`: `listenOnFreePort(): Promise<{ port: number; close(): Promise<void> }>` (M0-S1-T09)

**Goal.** The source starts after one install command, and a changed package stops the installation.

**Steps**
1. In `package.json`, add the script `"start": "bun src/cli/main.ts"`. The two commands of INS-4 are `bun install --frozen-lockfile` and `bun run start`. The first one is the one command that installs, and it needs no `root` privileges.
2. In the test of INS-4, copy the files of `git ls-files` to a temporary directory, and run the two commands there with `BUN_INSTALL_CACHE_DIR` of the machine.
3. In the test of a changed package, make a package with one dependency `left` of `startRegistryServer` in a temporary directory, with an own `BUN_INSTALL_CACHE_DIR` and the registry in the variable `BUN_CONFIG_REGISTRY`. Run `bun install` one time for the lockfile.
4. Then give the package `left` a changed file at the same version, delete `node_modules` and the cache, and run `bun install --frozen-lockfile`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-4 INS-6: the source starts after one install command` | `scripts/source-distribution.test.ts` | `bun run start --version` prints the version of `package.json`. `bun run start serve --port <free port>` answers `GET /health` with 200. The two commands ran as a user other than `root`. |
| `INS-5: each package has an exact version and an integrity value` | same | Each version in `dependencies` and `devDependencies` matches `^\d+\.\d+\.\d+(-[\w.]+)?$`, and each entry of `packages` in `bun.lock` has a value that starts with `sha512-`. |
| `INS-5: a changed package stops the installation` | same | The exit code of the second installation is not 0, `stderr` contains `left`, and `node_modules/left` is absent. |

**Acceptance**

```sh
bun test scripts/source-distribution.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The command is `mindhead` in the program file and `bun run start` in the source, with the same arguments.

### M6-S5-T02 Accept or refuse older directories

- Size: medium
- Depends on: M6-S5-T01
- Implements: INS-15, INS-51
- Read: docs/specs/product/installation.md sections 4.4 and 4.5
- Files: create `src/controller/installation/releases.ts`; create `src/controller/installation/releases.test.ts`; create `scripts/make-release-fixture.ts`; change `src/controller/components/start-controller.ts`; create `src/testing/fixtures/releases/0.1.0/state/store.db` (the script makes it, with the other files of this directory)
- Gives:
  - `SchemaRelease` in `src/controller/installation/releases.ts`: `type SchemaRelease = { schema: number; first: string; last: string }`
  - `SCHEMA_RELEASES` in `src/controller/installation/releases.ts`: `const SCHEMA_RELEASES: readonly SchemaRelease[]`
  - `upgradePath` in `src/controller/installation/releases.ts`: `upgradePath(storeSchema: number, version: string, releases: readonly SchemaRelease[]): Outcome<true, "too_old" | "newer">`
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `readStoreRows` in `src/controller/store/read-only-store.ts`: `readStoreRows(stateDirectory: string): Outcome<{ schema: number; good: Map<string, StoredRecord<unknown>[]>; bad: BadRecord[] }, "absent" | "not_readable"> // opens the store read-only, never writes` (M6-S4-T07b)
  - `CONTROLLER_SCHEMA_VERSION` in `src/controller/store/store.ts`: `const CONTROLLER_SCHEMA_VERSION = 1` (M0-S2-T01b)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `machineIdentifier` in `src/controller/installation/machine-id.ts`: `machineIdentifier(deps: { stateDir: string; ids: IdSource; readValue: () => Promise<Outcome<Secret, "no_machine_value">> }): Promise<Outcome<string, "no_machine_value" | "random_not_usable">>` (M2-S9-T02b)
  - `readMachineValue` in `src/controller/installation/machine-id.ts`: `readMachineValue(env: Record<string, string | undefined>, path?: string): Promise<Outcome<Secret, "no_machine_value">>` (M2-S9-T02b)
  - `writeIdentityFile` in `src/controller/store/controller-identity.ts`: `writeIdentityFile(dirs: MindheadDirectories, identity: IdentityFile): Promise<Outcome<true, "not_writable">>` (M2-S9-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)

**Goal.** The controller starts with the directories of each release that it can upgrade, and stops without a change for an older one.

**Steps**
1. In `releases.ts`, export `SchemaRelease`, and `SCHEMA_RELEASES` with one row for each schema version. For now it has the row `{ schema: CONTROLLER_SCHEMA_VERSION, first: "0.1.0", last: "0.1.0" }`.
2. Export the pure function `upgradePath`. It is `success` if `last` of the schema has the main version of `version` or the one before it. A schema above the newest row gives `newer`. An older main version gives `too_old`.
3. The message of `too_old` is `These directories come from release <last>. Mindhead <version> cannot upgrade them directly. Next step: install release <between>, start it one time, then install <version>.` `<between>` is `last` of the newest row whose main version is one above that of `<last>`.
4. In `start-controller.ts`, before `openStore`, read the schema version with `readStoreRows`. For `too_old`, `startController` gives this failure and changes no file. For `newer`, it continues, and `openStore` gives its message of STO-18. An absent store is a first start.
5. `make-release-fixture.ts <version>` starts `dist/mindhead` with a temporary `MINDHEAD_HOME`, adds a host, a project of a local repository, one workspace with the program of `makeFakeEngine` as `podman`, one setting and one task, and ends the controller.
6. It then copies the state, the configuration and the data directory to `src/testing/fixtures/releases/<version>/`. It writes `MACHINE` and `STATE` in the place of the machine and the path in the controller identity file, and leaves out `machine-random` and the log files.
7. The test copies a fixture to a temporary directory, writes the values of `machineIdentifier` and the present path with `writeIdentityFile`, and calls `startController`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-15: the directories of each earlier release start` | `src/controller/installation/releases.test.ts` | For each directory below `src/testing/fixtures/releases/`, `startController` gives `success`. The store has one host other than `local`, one project, one workspace and one task, and the setting has its value. |
| `INS-51: a release that is two main versions older is refused` | same | With rows for 1.0.0 to 1.4.0, 2.0.0 to 2.3.0 and 3.0.0 to 3.1.0, the version 3.1.0 accepts the schemas of 2 and 3. For the schema of 1, the message has `come from release 1.4.0` and `install release 2.3.0`. |
| `INS-51: the refusal changes no file` | same | The hash and the change time of each file of the state directory are equal after the refused start, and no file name starts with `store-copy-`. |

**Acceptance**

```sh
bun test src/controller/installation/releases.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `releases.ts` is the one list of schema versions and releases.
- [ ] A new release adds one row or one fixture and changes no older one.
- [ ] No file of `src/` imports `make-release-fixture.ts`.

**Common mistakes.** An empty state directory is a first start and not an old release.

### M6-S5-T03 Show that a workspace needs a restart after an upgrade

- Size: medium
- Depends on: M6-S5-T02
- Implements: INS-17
- Read: docs/specs/product/installation.md section 4.5; docs/specs/hosts/transport.md requirements TRN-30, TRN-64 and TRN-65
- Files: change `scripts/build.ts`; change `src/shared/version.ts`; change `src/controller/lifecycle/workspace-view.ts`; create `src/controller/installation/upgrade.test.ts`
- Gives:
  - `RESTART_CAUSE` in `src/controller/lifecycle/workspace-view.ts`: `const RESTART_CAUSE = "Needs a restart. The supervisor of this workspace is from a different release."`
  - `buildProgram` in `scripts/build.ts`: `buildProgram(entry: string, outfile: string, options?: { platform?: string; version?: string }): Promise<number> // the exit code of bun build --compile`
- Uses:
  - `buildProgram` in `scripts/build.ts`: `buildProgram(entry: string, outfile: string, options?: { platform?: string }): Promise<number> // the exit code of bun build --compile` (M6-S5-T01)
  - `package.json`: `the package file, with "version": "0.1.0" and the scripts typecheck, lint, format, test, test:e2e, test:browser, build, trace and check` (M0-S1-T01)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `PROTOCOL` in `src/shared/link/protocol.ts`: `const PROTOCOL: ProtocolSupport` (M2-S5-T08)
  - `LinkStatus` in `src/controller/transport/workspace-link.ts`: `type LinkStatus = { state: "opening" | "open" | "down" | "closed" | "refused"; cause?: string; hello?: HelloAnswer; refused?: HelloRefused }` (M2-S9-T04b)
  - `readWorkspaceViews` in `src/controller/lifecycle/workspace-view.ts`: `readWorkspaceViews(deps: LifecycleDeps, lists: ReadonlyMap<string, { containers: Known<ContainerData[]>; lastAnswerAt: number | null }>, owners: OwnerReadings): WorkspaceView[]` (M2-S9-T11)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `WorkspaceView` in `src/controller/lifecycle/workspace-view.ts`: `type WorkspaceView = { workspaceId: string; name: string; hostId: string; projectId: string; shown: ShownState; explanation: string | null; mainEnd: MainEnd | null; owner: Outcome<{ controllerId: string; controllerName: string } | null>; own: boolean }` (M2-S9-T11)

**Goal.** A new program file continues with the workspaces that run, and the state tells which workspace needs a restart.

**Steps**
1. In `build.ts`, add the option `version` to `buildProgram`. If present, add `--define process.env.MINDHEAD_BUILD_VERSION='"<version>"'`. The main part passes the version of `package.json`, or that of `--product-version <version>`, and takes `--outfile <path>`.
2. In `version.ts`, `PRODUCT_VERSION` is `process.env.MINDHEAD_BUILD_VERSION` if the build defined it, else the version of `package.json`. A test or a person cannot change the value of a built file with the environment, because the build replaces the expression.
3. In `workspace-view.ts`, export `RESTART_CAUSE`. For a link with the state `refused` because of the protocol version, `shown.cause` of the view is `<RESTART_CAUSE> Next step: mindhead restart <name>`. The stored state stays `running` (INS-17).
4. Do not call a stop, a start or a removal in the path of a refused supervisor. The controller waits for a command of the person.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-17: the protocol of the release before works and an older one needs a restart` | `src/controller/installation/upgrade.test.ts` | `PROTOCOL` of the test has the versions 3 and 2. A test supervisor with 2 gives a link with the state `open`. One with 1 gives a view of `readWorkspaceViews` whose `shown.cause` starts with `RESTART_CAUSE`, and the stored state is `running`. |
| `INS-17: a refused supervisor gets no command` | same | `commands()` of `makeLifecycleBench` has no `stop`, `start`, `create` and `rm` in the 60 seconds after the refusal, on the `TestClock`. |
| `INS-17: a built file has its own version` | same | `buildProgram` with `version: "0.1.99"` makes a file that prints `0.1.99` for `--version`, also with `MINDHEAD_BUILD_VERSION=9.9.9` in the environment. |

**Acceptance**

```sh
bun test src/controller/installation/upgrade.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code compares product versions to decide about a link. Only the protocol version decides.

### M6-S5-T03b Keep running workspaces through an upgrade

- Size: small
- Depends on: M6-S5-T03
- Implements: INS-16
- Secondary: INS-17
- Read: docs/specs/product/installation.md section 4.5 and requirements INS-16 and INS-17
- Files: change `src/cli/commands/status.ts`; create `src/cli/commands/status-restart.test.ts`; create `tests/e2e/upgrade.test.ts`
- Gives: none
- Uses:
  - `STATUS_COMMANDS` in `src/cli/commands/status.ts`: `const STATUS_COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `RESTART_CAUSE` in `src/controller/lifecycle/workspace-view.ts`: `const RESTART_CAUSE = "Needs a restart. The supervisor of this workspace is from a different release."` (M6-S5-T03)
  - `buildProgram` in `scripts/build.ts`: `buildProgram(entry: string, outfile: string, options?: { platform?: string; version?: string }): Promise<number> // the exit code of bun build --compile` (M6-S5-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)

**Goal.** The containers and the agents continue during an upgrade, and the command line names each workspace that needs a restart.

**Steps**
1. In `status.ts`, `status` and `ls` print the field `shown.cause` of a workspace in a line below it if it starts with `RESTART_CAUSE`, also for the state `running`. The window shows the field `cause` of each workspace already (M4-S4), thus it needs no change.
2. In `upgrade.test.ts`, make a second file with `buildProgram` and the version `0.1.99`. Start three workspaces with the first file, one of them with the prompt `$ sleep 60`.
3. End the controller of the first file with `SIGTERM`, start the second file with the same `MINDHEAD_HOME`, and wait until `status --json` gives the link `ok` for the three workspaces, for a maximum of 60 seconds.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-17: the command line shows the restart` | `src/cli/commands/status-restart.test.ts` | The target of `makeCliBench` answers `state` with two `running` workspaces, the second one with the cause. `ls` and `status` print `Needs a restart.` one time, and `mindhead restart <name of the second one>`. |
| `INS-16: each container and agent stays through the upgrade` | `tests/e2e/upgrade.test.ts` | The container identifiers, the start times and the process identifiers of the three agents are equal before and after the upgrade. The prompt with `sleep 60` ends with its marker, and a later prompt to each workspace gets its marker. |

**Acceptance**

```sh
bun test src/cli/commands/status-restart.test.ts
bun test tests/e2e/upgrade.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The test sends no command that starts a workspace again.

### M6-S5-T04 Tell about two versions

- Size: small
- Depends on: M6-S5-T03b
- Implements: INS-18
- Read: docs/specs/product/installation.md requirement INS-18; docs/specs/interfaces/server-interface.md section 4 with table 1
- Files: create `src/cli/server-version.ts`; create `src/cli/server-version.test.ts`; change `src/cli/server-connection.ts`
- Gives:
  - `versionNotice` in `src/cli/server-version.ts`: `versionNotice(cli: string, server: string, processId?: number): string | undefined`
- Uses:
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `API_VERSIONS` in `src/shared/api/version.ts`: `const API_VERSIONS: readonly number[]` (M4-S1-T03)
  - `CliContext` in `src/cli/command.ts`: `type CliContext = { env: Record<string, string | undefined>; stdin: NodeJS.ReadStream; stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream; cwd: string; clock: Clock; ids: IdSource; connect(): Promise<Outcome<ApiClient, string>> }` (M3-S2-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startServer` in `src/server/server.ts`: `startServer(options: ServerOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted">>` (M3-S1-T01)
  - `writeServerContact` in `src/controller/data-model/server-contact.ts`: `writeServerContact(path: string, contact: ServerContact): Promise<Outcome<true, "not_writable">>` (M3-S1-T02)

**Goal.** A person learns that a server of a different version still runs.

**Steps**
1. In `server-version.ts`, export the pure function `versionNotice`. For equal versions it gives `undefined`. Else it gives `This command is Mindhead <cli>. The server is Mindhead <server>. Next step: end the server, then run "mindhead serve".`
2. With `processId`, the next step is `end the process <n>, then run "mindhead serve"`. The number comes from `store.owner` of the state directory (M0-S2-T06). A file that cannot be read gives no number.
3. In `connectToServer`, send `POST /api/hello`, take `product` of the answer to `POST /api/hello`, and print the notice one time on standard error before the command runs. The command then continues.
4. Without a common API version, print the notice and the error `version-not-supported`, and end with 1. The command never ends a server.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-18: two versions give a notice with the next step` | `src/cli/server-version.test.ts` | A server of the test answers `GET /health` and `POST /api/hello` with the product `0.0.9`, and `writeServerContact` names it in the home of the test. `runCli(["ls"], { home })` has the notice with the two versions one time in `stderr`, and `stdout` has the list. The exit code is 0. |
| `INS-18: equal versions give no notice` | same | `versionNotice("0.1.0", "0.1.0")` is `undefined`, and `stderr` of `ls` is empty. |
| `INS-18: no common API version stops the command` | same | The server answers 409 with `version-not-supported`. The exit code is 1, and `stderr` has the notice and the code. |

**Acceptance**

```sh
bun test src/cli/server-version.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The notice is on standard error, so that a script gets the correct standard output.

### M6-S5-T04b Tell about a migration in progress

- Size: medium
- Depends on: M6-S5-T04
- Implements: INS-22
- Read: docs/specs/product/installation.md section 4.5 and requirement INS-22; docs/specs/controller/store.md requirement STO-16
- Files: change `src/controller/components/start-controller.ts`; change `src/cli/commands/serve.ts`; change `src/cli/server-connection.ts`; create `src/cli/migration-notice.test.ts`
- Gives:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: ControllerStartOptions & { onMigration?(from: number, to: number): void; migrations?: readonly Migration[] }): Promise<Outcome<Controller, string>>`
  - `ControllerStartOptions` in `src/controller/components/start-controller.ts`: `type ControllerStartOptions = { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[]; }`
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `readStoreRows` in `src/controller/store/read-only-store.ts`: `readStoreRows(stateDirectory: string): Outcome<{ schema: number; good: Map<string, StoredRecord<unknown>[]>; bad: BadRecord[] }, "absent" | "not_readable"> // opens the store read-only, never writes` (M6-S4-T07b)
  - `CONTROLLER_SCHEMA_VERSION` in `src/controller/store/store.ts`: `const CONTROLLER_SCHEMA_VERSION = 1` (M0-S2-T01b)
  - `SERVE_COMMANDS` in `src/cli/commands/serve.ts`: `const SERVE_COMMANDS: CommandSpec[]` (M3-S2-T02)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** A person sees during a migration that it is in progress and must not be ended.

**Steps**
1. Export `ControllerStartOptions` for the existing options of `startController`. Extend the parameter with `onMigration` and `migrations`. If the schema of `readStoreRows` is lower than the one of the program, it calls `onMigration(from, to)` before `openStore`, thus before the store copy. It gives `migrations` to `openStore`.
2. In `serve.ts`, `onMigration` writes to standard error: `Mindhead updates its store from schema <from> to <to>. This can take some minutes. Do not end it.` If standard error is not a terminal, it writes the line `MINDHEAD-MIGRATION <from> <to>` before it.
3. `connectToServer`, which starts the server for a command (CLI-8), reads the standard error of the new process until the server answers. After the line `MINDHEAD-MIGRATION`, it prints the text one time on its own standard error, and waits without a time limit until the server answers or the process ends.
4. If the process ends with a failure of the migration, print its message, which has the cause and the path of the store copy (STO-16), and end with 1.
5. For the tests, `serve` reads the file of the variable `MINDHEAD_TEST_MIGRATIONS` as a JSON list of `Migration` if `NODE_ENV` is `test`. No help text has this variable.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-22: a slow migration is told before it ends` | `src/cli/migration-notice.test.ts` | A migration of the test writes 200000 rows. `runCli(["ls"], { home })` on a store of the schema 1 has `updates its store from schema 1 to 2` in `stderr`, before the server contact file exists. The command then exits with 0. |
| `INS-22: a failed migration has the path of the store copy` | same | A migration with the statement `BAD SQL` gives the exit code 1. `stderr` has the path of a file that exists and whose name starts with `store-copy-`. |
| `INS-22: a start without a migration prints nothing about it` | same | On a store of the present schema, `stderr` has no `updates its store`. |

**Acceptance**

```sh
bun test src/cli/migration-notice.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The line `MINDHEAD-MIGRATION` never goes to a terminal.

### M6-S5-T05 Keep a settings file that has an error

- Size: medium
- Depends on: none
- Implements: INS-20
- Read: docs/specs/controller/projects.md requirements PRJ-22 to PRJ-28; docs/specs/interfaces/data-model.md table 9
- Files: create `src/shared/json-position.ts`; create `src/shared/json-position.test.ts`; change `src/controller/settings/settings-file.ts`; change `src/controller/data-model/harness-file.ts`; change `src/controller/components/private-values.ts`; create `src/controller/installation/settings-error.test.ts`
- Gives:
  - `findJsonError` in `src/shared/json-position.ts`: `findJsonError(text: string): Found<{ line: number; column: number; what: string }>`
- Uses:
  - `openPrivateValues` in `src/controller/components/private-values.ts`: `openPrivateValues(path: string, registry: SecretRegistry): PrivateValues` (M0-S4-T12)
  - `openSettingsFile` in `src/controller/settings/settings-file.ts`: `openSettingsFile(deps: { path: string; clock: Clock; onChange(state: SettingsState): void }): SettingsFile` (M1-S5-T12)
  - `parseGlobalSettings` in `src/shared/global-settings.ts`: `parseGlobalSettings(text: string): ParsedSettings` (M1-S5-T11)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `readHarnessFile` in `src/controller/data-model/harness-file.ts`: `readHarnessFile(path: string): Promise<Outcome<HarnessFile, "not_readable" | "not_a_list">>` (M0-S3-T13)
  - `createSecretRegistry` in `src/controller/diagnostics/redact.ts`: `createSecretRegistry(): SecretRegistry` (M0-S4-T03)

**Goal.** The controller never replaces a settings file that it cannot read, and tells the person where the error is.

**Steps**
1. In `json-position.ts`, export the pure function `findJsonError`, because `JSON.parse` of the runtime gives no position. It is a small reader of JSON with a depth limit of 100 levels, and gives the first character that JSON does not permit. The line and the column start at 1.
2. `what` is one of: `a value is absent`, `a comma is absent`, `a name must be in double quotes`, `a text has no end`, `this character is not permitted here`, `the text ends too early`, `there are too many levels`.
3. In `settings-file.ts`, `harness-file.ts` and `private-values.ts`, add `<path>, line <n>, column <n>: <what>` to the cause of each file with a syntax error. For a value that is not correct in the first two files, add the line and the column of its name.
4. For the login file and the key file, `what` and the position are the only text about the contents. Do not print the line or a part of it, because it can contain a secret.
5. In `settings-file.ts` and `private-values.ts`, read the present file again before each write. If it cannot be read or has an error, do not write, and give the failure with the position. The server gives the code `settings-not-valid` for it. An absent file is not an error.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-20: the position of an error is found` | `src/shared/json-position.test.ts` | A table of ten texts gives the line, the column and `what`: for example `{"a":1 "b":2}` gives line 1, column 8, `a comma is absent`, and `{"a":1,}` gives column 8, `a name must be in double quotes`. For 200 texts of `JSON.stringify` on generated values, the result is `found: false`. |
| `INS-20: a settings file with an error is not written` | `src/controller/installation/settings-error.test.ts` | `config.json`, `logins.json` and `keys.json` each have a syntax error in line 3. `set` of `openSettingsFile` and `set` of `openPrivateValues` for the two other files give a `failure` whose message has the path and `line 3, column `. The bytes of the files are equal after it. |
| `INS-20: the harness definitions file gives the position` | same | `readHarnessFile` on a file with an absent comma in line 2 gives a `failure` with `harnesses.json, line 2, column `. |
| `INS-20: a secret is not in the message` | same | The line with the error in `keys.json` has the value `sk-known-value`. The message and the log do not contain it. |

**Acceptance**

```sh
bun test src/shared/json-position.test.ts src/controller/installation/settings-error.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each write of a settings file goes through the check of the last step.
- [ ] A file that a person corrects is used without a new start (PRJ-24).

### M6-S5-T06 Go back to the store before a migration

- Size: medium
- Depends on: M6-S5-T02
- Implements: INS-23
- Secondary: CLI-63
- Read: docs/specs/product/installation.md section 4.5, the last two paragraphs
- Files: create `src/controller/store/store-access.ts`; create `src/controller/installation/downgrade.ts`; create `src/controller/installation/downgrade.test.ts`; create `src/cli/commands/downgrade.ts`; change `src/cli/command.ts`; change `src/testing/run-with-answer.ts`
- Gives:
  - `holdStore` in `src/controller/store/store-access.ts`: `holdStore(stateDirectory: string): Outcome<{ release(): void }, "controller_runs"> // the exclusive write access of STO-25 without a migration`
  - `examineStore` in `src/controller/store/store-access.ts`: `examineStore(path: string): Outcome<{ schema: number }, "not_readable"> // read-only, with PRAGMA integrity_check`
  - `downgradeStore` in `src/controller/installation/downgrade.ts`: `downgradeStore(directories: MindheadDirectories, clock: Clock): Promise<Outcome<{ schema: number; copy: string; kept: string }, "controller_runs" | "no_copy" | "copy_not_readable" | "write_failed">>`
  - `DOWNGRADE_COMMANDS` in `src/cli/commands/downgrade.ts`: `const DOWNGRADE_COMMANDS: CommandSpec[]`
- Uses:
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)

**Goal.** `mindhead downgrade` puts the newest store copy in the place of the store, so that the old release starts again.

**Steps**
1. In `store-access.ts`, export `holdStore` and `examineStore`. `holdStore` opens `store.db` with `locking_mode=EXCLUSIVE` and `BEGIN EXCLUSIVE`, as `openStore` does, and changes no record. `SQLITE_BUSY` gives `controller_runs` with `The process <n> has the store.` from `store.owner`. An absent store gives an access that holds nothing.
2. In `downgrade.ts` of the controller, export `downgradeStore`. First call `holdStore`. For `controller_runs`, write no file (CLI-63).
3. Take the newest file of the form `store-copy-<time>-v<schema>.db` in the state directory, by `<time>`. No file gives `no_copy`. `examineStore` refuses a damaged copy with `copy_not_readable`, and the store stays.
4. Copy the store copy to `store.db.new` with the mode `0600` and sync it. Rename `store.db`, with its `-wal` and `-shm` files, to `store.db.before-downgrade-<time>`. Rename `store.db.new` to `store.db`. If the last rename fails, rename the present store back and give `write_failed`.
5. `mindhead downgrade` prints the time of the copy, the two schema versions and `Records from after this time are not in the store. Workspaces from after this time are found again on their hosts.` Then it asks `Continue? [y/N]` (CLI-47).
6. After `y`, it prints `The earlier store is kept in <path>.` and `Next step: start the earlier release of Mindhead.` Each failure prints its message and ends with 1. The command uses no server and starts none. Add `DOWNGRADE_COMMANDS` to `COMMANDS`.
7. Let `runWithAnswer` also type an answer after a question that ends in `:`, with or without a space after it. The signature stays.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-23: the store has the records from before the migration` | `src/controller/installation/downgrade.test.ts` | `openStore` with a migration of the test to the schema 2 gets one more record and is closed. After `downgradeStore`, `examineStore` gives the schema 1, and the store opens without the added record. The file `kept` has it. |
| `CLI-63 INS-23: a running controller stops the downgrade` | same | A child process has the store open. `runCli(["downgrade"], { home })` exits with 1 before a question, and `stderr` has `The process <its number> has the store.` The hash of each file in the state directory is equal. |
| `INS-23: a damaged or absent copy leaves the store` | same | A copy with 4096 random bytes gives `copy_not_readable`, and no copy gives `no_copy`. The store opens with all its records after each of them. |
| `INS-23: the command asks first` | same | `runWithAnswer` with `n` exits with 1 and changes no file. With `y`, it exits with 0, and the output has `Next step: start the earlier release of Mindhead.` |

**Acceptance**

```sh
bun test src/controller/installation/downgrade.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The present store is never deleted.
- [ ] The write access is held until the last rename.

**Out of scope.** The test with two real releases runs in the exit demonstration of M6 (M6-S9).

### M6-S5-T07 Write the store and the settings into a backup file

- Size: medium
- Depends on: M6-S5-T06
- Implements: INS-24, INS-25, INS-26
- Read: docs/specs/product/installation.md section 4.6 with table 2; docs/specs/interfaces/server-interface.md row `backup.create`
- Files: create `src/controller/installation/backup.ts`; create `src/controller/installation/backup.test.ts`; change `src/controller/store/store.ts`; change `src/controller/store/writer-worker.ts`; change `src/controller/store/messages.ts`; create `src/shared/api/installation.ts`
- Gives:
  - `Store.copyTo` in `src/controller/store/store.ts`: `copyTo(path: string): Promise<Outcome<true, "not_writable">> // a member of Store, one consistent read`
  - `BackupOptions` in `src/controller/installation/backup.ts`: `type BackupOptions = { path: string; passphrase?: Secret; move: boolean; machineId: string; clock: Clock }`
  - `BackupResult` in `src/controller/installation/backup.ts`: `type BackupResult = { path: string; bytes: number; parts: string[]; left: { workspaceId: string; hostId: string }[]; savedWorks: number }`
  - `BackupFailure` in `src/controller/installation/backup.ts`: `type BackupFailure = "file_exists" | "write_failed" | "too_large" | "settings_not_readable" | "git_failed" | "not_available"`
  - `createBackup` in `src/controller/installation/backup.ts`: `createBackup(directories: MindheadDirectories, store: Store, options: BackupOptions): Promise<Outcome<BackupResult, BackupFailure>>`
  - `backup.create` in `src/shared/api/installation.ts`: `backup.create({ path: string; passphrase?: string; move?: boolean }): { path: string; bytes: number; parts: string[]; left: { workspaceId: string; hostId: string }[] }`
  - `move.cancel` in `src/shared/api/installation.ts`: `move.cancel({ confirmed: true }): null`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `writeBackupArchive` in `src/controller/installation/backup-archive.ts`: `writeBackupArchive(path: string, about: Omit<BackupDescription, "parts">, parts: { name: string; source: string }[]): Promise<Outcome<BackupDescription, "write_failed" | "too_large">>` (M6-S4-T11)
  - `readBackupArchive` in `src/controller/installation/backup-archive.ts`: `readBackupArchive(path: string): Promise<Outcome<{ description: BackupDescription; members: BackupMember[] }, "not_a_backup" | "member_refused" | "part_damaged">>` (M6-S4-T11)
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `readIdentityFile` in `src/controller/store/controller-identity.ts`: `readIdentityFile(dirs: MindheadDirectories): Promise<Outcome<Found<IdentityFile>, "not_readable">>` (M2-S9-T02)
  - `examineStore` in `src/controller/store/store-access.ts`: `examineStore(path: string): Outcome<{ schema: number }, "not_readable"> // read-only, with PRAGMA integrity_check` (M6-S5-T06)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)

**Goal.** One function writes a file with a consistent store, the settings files and a description.

**Steps**
1. Add `copyTo` to `Store`. The writer worker runs `VACUUM INTO '<path>'` between two commits, with a new message in `messages.ts`, so that the 10 milliseconds of STO-28 hold and the copy has only complete changes (INS-25). The file has the mode `0600`.
2. In `installation.ts`, define `backup.create` and `move.cancel` with `defineMethod`, the class `record` and the values of table 17 of Server interface. `path` is an absolute path.
3. In `backup.ts`, export the types and `createBackup`. For now, `passphrase` and `move: true` give `failure("not_available", ...)`, `left` is empty and `savedWorks` is 0.
4. The parts are `store.db` from `copyTo`, and `config/config.json` and `config/harnesses.json` if these files are there. Leave out the logs, the store copies, the server contact file, the login file, the key file and `machine-random`.
5. Give `writeBackupArchive` the description of INS-26: `form: 1`, the product version, the schema version of `examineStore`, `at`, `machineId`, `controllerId` of `readIdentityFile`, and for now an empty `lfsOf` and `absentLfs`.
6. An existing path gives `file_exists` with `The file exists. Next step: give a different name.` Write `<path>.part` and move it with `link` and `unlink`, so that an existing file is never replaced. Delete the part and the temporary files after a success and after a failure.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-24 INS-26: the file has the parts and a description with their checksums` | `src/controller/installation/backup.test.ts` | `tar -tf` prints `description.json`, `store.db`, `config/config.json` and `config/harnesses.json`. `readBackupArchive` gives `success`, and the description has the machine identifier, the controller identifier and the product version of the test. The bytes of the file do not contain a known key. |
| `INS-25: 20 backups during writes have only complete changes` | same | A loop writes two records `a<n>` and `b<n>` in each transaction without a pause. Each of the 20 copied stores passes `examineStore` and has `b<n>` for each `a<n>`. |
| `INS-24: a failed write leaves no file` | same | A directory with the mode `0500` gives `write_failed`, and it has no `.part` file. An existing file gives `file_exists`, and its bytes are equal. |

**Acceptance**

```sh
bun test src/controller/installation/backup.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The machine value of the system is not in the file.
- [ ] The backup file has the mode `0600`.

**Out of scope.** The command (T07b), the mirrors (T08), the credentials (T09), the machine move (T11).

### M6-S5-T07b Write a backup with the command backup

- Size: medium
- Depends on: M6-S5-T07
- Implements: INS-29
- Secondary: CLI-64, INS-24
- Read: docs/specs/interfaces/command-line.md table 9 row `backup` and requirement CLI-64; docs/specs/product/installation.md requirement INS-29
- Files: create `src/controller/installation/calls.ts`; change `src/controller/server-interface/state.ts`; create `src/cli/commands/backup.ts`; create `src/cli/commands/backup.test.ts`; change `src/cli/command.ts`
- Gives:
  - `installationHandlers` in `src/controller/installation/calls.ts`: `installationHandlers(controller: Controller): Map<string, Handler>`
  - `BACKUP_COMMANDS` in `src/cli/commands/backup.ts`: `const BACKUP_COMMANDS: CommandSpec[]`
- Uses:
  - `createBackup` in `src/controller/installation/backup.ts`: `createBackup(directories: MindheadDirectories, store: Store, options: BackupOptions): Promise<Outcome<BackupResult, BackupFailure>>` (M6-S5-T07)
  - `BackupResult` in `src/controller/installation/backup.ts`: `type BackupResult = { path: string; bytes: number; parts: string[]; left: { workspaceId: string; hostId: string }[]; savedWorks: number }` (M6-S5-T07)
  - `backup.create` in `src/shared/api/installation.ts`: `backup.create({ path: string; passphrase?: string; move?: boolean }): { path: string; bytes: number; parts: string[]; left: { workspaceId: string; hostId: string }[] }` (M6-S5-T07)
  - `machineIdentifier` in `src/controller/installation/machine-id.ts`: `machineIdentifier(deps: { stateDir: string; ids: IdSource; readValue: () => Promise<Outcome<Secret, "no_machine_value">> }): Promise<Outcome<string, "no_machine_value" | "random_not_usable">>` (M2-S9-T02b)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `answeringServer` in `src/cli/commands/offline-logs.ts`: `answeringServer(context: CliContext): Promise<ApiClient | undefined> // undefined if no server answers, starts none` (M6-S4-T09b)
  - `holdStore` in `src/controller/store/store-access.ts`: `holdStore(stateDirectory: string): Outcome<{ release(): void }, "controller_runs"> // the exclusive write access of STO-25 without a migration` (M6-S5-T06)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** `mindhead backup <file>` works with and without a controller, and tells what is not in the file.

**Steps**
1. In `calls.ts`, export `installationHandlers` with the handler of `backup.create`, and add it to `productHandlers`. Each failure gives the code `file-not-writable` with the message of `createBackup`.
2. In `backup.ts` of the command line, export `BACKUP_COMMANDS` with `backup <file>`, and add them to `COMMANDS`. Make `<file>` absolute with the working directory of the person.
3. If `answeringServer` gives a client, call `backup.create` with `timeoutMs: 3600000`. Else open the store with `openStore`, call `createBackup` in the process of the command, and close the store (CLI-64).
4. If `openStore` gives `locked`, print `A controller has the store and does not answer. Cause: <message>` and `Next step: end the process, then try again.`, write nothing and end with 1. An absent store ends with 1 and `There is no Mindhead data in <path>.`
5. Print the path, the size, the name of each part, and `The volumes of the workspaces are not in this file. They are on their hosts:` with one line `<workspace> on <host>` for each workspace (INS-29).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-64 INS-24: the command works with and without a controller` | `src/cli/commands/backup.test.ts` | `runCli(["backup", <file>], { home })` exits with 0 without a server and with `startController` and `serveController` in the test process. `readBackupArchive` gives the same part names for the two files. |
| `INS-29: the command names the volumes that are not in the file` | same | The store has the `running` workspace `fix` on the host `attic`. `stdout` has `The volumes of the workspaces are not in this file.` and the line `fix on attic`. |
| `CLI-64: a controller that does not answer stops the command` | same | A child process has the store open and answers no request. The exit code is 1, `stderr` has `A controller has the store and does not answer.`, and there is no file. |

**Acceptance**

```sh
bun test src/cli/commands/backup.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The command writes no file other than `<file>`, `<file>.part` and temporary files that it deletes.

### M6-S5-T08 Put the saved work into the backup

- Size: medium
- Depends on: M6-S5-T07b
- Implements: INS-28
- Read: docs/specs/product/installation.md section 4.6 table 2; docs/specs/workspaces/snapshot.md requirements SNP-25 and SNP-47
- Files: create `src/controller/installation/saved-work.ts`; create `src/controller/installation/saved-work.test.ts`; change `src/controller/installation/backup.ts`; change `src/cli/commands/backup.ts`; change `package.json`; change `bun.lock`
- Gives:
  - `listSavedWork` in `src/controller/installation/saved-work.ts`: `listSavedWork(clock: Clock, mirror: string): Promise<Outcome<{ ref: string; commit: string }[], "git_failed">>`
  - `bundleSavedWork` in `src/controller/installation/saved-work.ts`: `bundleSavedWork(clock: Clock, mirror: string, target: string): Promise<Outcome<{ refs: number }, "git_failed">>`
  - `lfsObjects` in `src/controller/installation/saved-work.ts`: `lfsObjects(clock: Clock, mirror: string): Promise<Outcome<string[], "git_failed">>`
- Uses:
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `createBackup` in `src/controller/installation/backup.ts`: `createBackup(directories: MindheadDirectories, store: Store, options: BackupOptions): Promise<Outcome<BackupResult, BackupFailure>>` (M6-S5-T07)
  - `BackupResult` in `src/controller/installation/backup.ts`: `type BackupResult = { path: string; bytes: number; parts: string[]; left: { workspaceId: string; hostId: string }[]; savedWorks: number }` (M6-S5-T07)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `readBackupArchive` in `src/controller/installation/backup-archive.ts`: `readBackupArchive(path: string): Promise<Outcome<{ description: BackupDescription; members: BackupMember[] }, "not_a_backup" | "member_refused" | "part_damaged">>` (M6-S4-T11)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `BACKUP_COMMANDS` in `src/cli/commands/backup.ts`: `const BACKUP_COMMANDS: CommandSpec[]` (M6-S5-T07b)

**Goal.** A backup file has all saved work of each mirror, so that git can read it from the backup alone.

**Steps**
1. In `saved-work.ts`, export `listSavedWork`. It runs `for-each-ref --format=%(refname) %(objectname) refs/mindhead/` in the mirror with `runGit`.
2. Export `bundleSavedWork`. It runs `bundle create <target> --glob=refs/mindhead/*` without an excluded commit, thus the bundle has the full history of these references. A mirror without saved work gives `refs: 0` and no file, because git refuses an empty bundle.
3. Then it runs `bundle verify <target>` in a new empty bare repository. A failure gives `failure("git_failed", "git cannot read the saved work of the project <project identifier>: <text of git>")` and stops the backup: a backup that leaves out saved work is not a success.
4. Export `lfsObjects`. It lists the objects with `rev-list --objects --glob=refs/mindhead/*`, gets their sizes with `cat-file --batch-check`, and reads each blob below 1024 bytes with `cat-file --batch`. A blob that starts with `version https://git-lfs.github.com/spec/v1` gives its value of `oid sha256:`.
5. In `createBackup`, add for each mirror of the data directory the parts `mirrors/<project identifier>.bundle` and `lfs/<oid>`, each `oid` one time. The data is in the directory `gitExtras(<project identifier>)` of `controllerFiles`. Put the `oid` values of each project into `lfsOf`, and an `oid` without data into `absentLfs`.
6. Do this also for a mirror without a project record (PRJ-59). Take the names of the mirrors from the data directory and not from the store. Give the sum of the references as `savedWorks`.
7. In the command, print `<n> saved works are in this file.` For each entry of `absentLfs`, print `The Git LFS data <oid> is not in this file, because the machine does not have it.`
8. For the next card, add the package with `bun add --exact age-encryption@0.4.0`. No file imports it yet.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-28: git reads two saved works from the backup` | `src/controller/installation/saved-work.test.ts` | A mirror has two references below `refs/mindhead/` that are in no branch. After `createBackup`, `git fetch <bundle> 'refs/mindhead/*:refs/mindhead/*'` into an empty bare repository gives the two commits, and `git fsck` exits with 0. `savedWorks` is 2. |
| `INS-28: a mirror of a removed project is there` | same | A mirror `gone1234` without a project record gives the part `mirrors/gone1234.bundle`. |
| `INS-28: Git LFS data of the saved work is there` | same | A saved commit has a pointer file. The part `lfs/<oid>` has the SHA-256 `<oid>`, and `lfsOf` has it. After the deletion of the data, `absentLfs` has the `oid`. |
| `INS-28: a damaged mirror stops the backup` | same | The object file of a saved commit is deleted. The result is `git_failed`, its text starts with `git cannot read the saved work of the project <project identifier>: `, and no backup file is there. |

**Acceptance**

```sh
bun test src/controller/installation/saved-work.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No git command of this file writes to a mirror.

**Common mistakes.** Do not hold a lock during the bundles. A reference of saved work does not change, and a new one is in the next backup.

### M6-S5-T09 Encrypt credentials in the backup

- Size: medium
- Depends on: M6-S5-T08
- Implements: INS-27, INS-52, INS-53
- Read: docs/specs/product/installation.md section 4.6, the paragraphs about the passphrase
- Files: create `src/controller/installation/credentials-part.ts`; create `src/controller/installation/credentials-part.test.ts`; change `src/controller/installation/backup.ts`; change `src/cli/commands/backup.ts`; change `src/cli/commands/backup.test.ts`; change `scripts/build.ts`
- Gives:
  - `sealCredentials` in `src/controller/installation/credentials-part.ts`: `sealCredentials(plain: Uint8Array, passphrase: Secret): Promise<Uint8Array>`
  - `openCredentials` in `src/controller/installation/credentials-part.ts`: `openCredentials(sealed: Uint8Array, passphrase: Secret): Promise<Outcome<Uint8Array, "cannot_open">>`
  - `CredentialFiles` in `src/controller/installation/credentials-part.ts`: `type CredentialFiles = { name: "logins" | "keys"; data: string }[] // data is the Base64 text of the bytes`
  - `readCredentialFiles` in `src/controller/installation/credentials-part.ts`: `readCredentialFiles(directories: MindheadDirectories): Outcome<CredentialFiles, "not_readable">`
- Uses:
  - `createBackup` in `src/controller/installation/backup.ts`: `createBackup(directories: MindheadDirectories, store: Store, options: BackupOptions): Promise<Outcome<BackupResult, BackupFailure>>` (M6-S5-T07)
  - `BackupOptions` in `src/controller/installation/backup.ts`: `type BackupOptions = { path: string; passphrase?: Secret; move: boolean; machineId: string; clock: Clock }` (M6-S5-T07)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `BACKUP_COMMANDS` in `src/cli/commands/backup.ts`: `const BACKUP_COMMANDS: CommandSpec[]` (M6-S5-T07b)
  - `readSecretValue` in `src/cli/secret-input.ts`: `readSecretValue(prompt: string, context: CliContext): Promise<Outcome<Secret, "empty" | "interrupted">>` (M3-S2-T12)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `writeBackupArchive` in `src/controller/installation/backup-archive.ts`: `writeBackupArchive(path: string, about: Omit<BackupDescription, "parts">, parts: { name: string; source: string }[]): Promise<Outcome<BackupDescription, "write_failed" | "too_large">>` (M6-S4-T11)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `buildProgram` in `scripts/build.ts`: `buildProgram(entry: string, outfile: string, options?: { platform?: string }): Promise<number> // the exit code of bun build --compile` (M6-S5-T01)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `readBackupArchive` in `src/controller/installation/backup-archive.ts`: `readBackupArchive(path: string): Promise<Outcome<{ description: BackupDescription; members: BackupMember[] }, "not_a_backup" | "member_refused" | "part_damaged">>` (M6-S4-T11)

**Goal.** The logins and the keys go into the backup file only on request, and then with encryption by a passphrase of the person.

**Steps**
1. Only `credentials-part.ts` imports `age-encryption` (M6-S5-T08 added it). Encryption uses `new Encrypter()`, `setPassphrase(text)` and `await encrypt(plain)`; the other direction uses `new Decrypter()`, `addPassphrase(text)` and `await decrypt(sealed)`. Keep the default work factor, and write no cryptography here.
2. One call takes about 0.7 seconds and would break STO-28. Thus `sealCredentials` and `openCredentials` start this file as a `Worker`. Send one message `{ kind, bytes, passphrase }` with `kind` `seal` or `open` and the revealed text, take one answer `{ ok: true, bytes }` or `{ ok: false }`, and end the worker. If `Bun.isMainThread` is `false`, the file sets `self.onmessage` for this.
3. The address of the worker is `import.meta.url.includes("$bunfs") ? "./controller/installation/credentials-part.ts" : import.meta.url`. In `scripts/build.ts`, add this file after the file of the writer worker. For `ok: false`, `openCredentials` always gives `failure("cannot_open", "The credentials cannot be opened with this passphrase.")`, also for a changed part.
4. Export `readCredentialFiles`. It reads `loginFile` (the name `logins`) and `keyFile` (the name `keys`) of `controllerFiles`; Mindhead has no other file with a credential. An absent file is left out. Each other error gives `failure("not_readable", "The file <path> is not readable.")`, and `createBackup` gives it as `write_failed` with this message.
5. In `createBackup` with `passphrase`, seal the bytes of `JSON.stringify` of `readCredentialFiles`. Write only the sealed bytes, with the mode `0600`, as `credentials.age` into the temporary directory with the copy of the store, and add the part `credentials.age` with this source. It goes away with the other temporary files. Without `passphrase`, the part is absent (INS-27).
6. In the command, `--credentials` without `context.stdin.isTTY` ends with 1 and `The passphrase comes only from a terminal.`, before a file is made. A value after it is refused as an unknown argument and is not printed (CLI-49).
7. Else call `readSecretValue` with `New passphrase: `, then with `The same passphrase: `. `PASSPHRASE_MIN = 12 // INS-53`: a shorter first one, also `empty`, gives at once `The passphrase has fewer than 12 characters.` Two different texts give `The two passphrases are different.` `interrupted` gives `No backup was made.` Each one ends with 1, and there is no file.
8. After a success, print `Without this passphrase, no one can read the logins in this file. Mindhead does not keep it.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-27: a backup without the option has no credential` | `src/controller/installation/credentials-part.test.ts` | In a temporary home, the test writes the texts `{"a":"known-login-1"}` and `{"b":"known-key-1"}` into `loginFile` and `keyFile` of `controllerFiles`, opens a store with `openStore`, and calls `createBackup` with `move: false`, `machineId` `m1` and a `TestClock`. The bytes of the file contain neither of the two values nor their Base64 form, and the description has no part `credentials.age`. |
| `INS-52: a backup with the option has them only in sealed form` | same | The same with `passphrase` = `parseSecret("correct horse 12")`, and with `TMPDIR` set to an empty directory. Until the call ends, the test reads all files below this directory and the directory of the backup file each 5 ms: no file contains a value or its Base64 form. `openCredentials` with the bytes of the part and the passphrase gives the JSON text with the bytes of the two files. |
| `INS-52: a changed part and an incorrect passphrase do not open` | same | A changed byte in the first line, in the recipient line and in the last byte, a different passphrase and an empty part give `cannot_open` with the same message. |
| `INS-52: the sealed part is in the age format` | same | The first line is `age-encryption.org/v1`, the second one starts with `-> scrypt `, and only one line starts with `-> `. |
| `INS-53: a short passphrase is refused` | `src/cli/commands/backup.test.ts` | `runWithAnswer(["bun", "src/cli/main.ts", "backup", <file>, "--credentials"], ["abcdefghijk"], { env: { MINDHEAD_HOME: <home> } })` on a home with a store gives the exit code 1 and `The passphrase has fewer than 12 characters.` The output does not contain `abcdefghijk`, and there is no file. An empty answer gives the same. |
| `INS-53: the passphrase is not an argument` | same | `runCli(["backup", <file>, "--credentials", "abcdefghijklmn"], { home })` exits with 1, and `stderr` does not contain `abcdefghijklmn`. |
| `INS-52: the program file finds the worker` | same | After `buildProgram("src/cli/main.ts", <temporary file>)`, `runWithAnswer([<temporary file>, "backup", <file>, "--credentials"], ["correct horse 12", "correct horse 12"], { env: { MINDHEAD_HOME: <home> } })` gives the exit code 0, and `readBackupArchive(<file>)` has the part `credentials.age`. |

**Acceptance**

```sh
bun test src/controller/installation/credentials-part.test.ts src/cli/commands/backup.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The passphrase is a `Secret` in each function.
- [ ] No file of the backup in `src/` imports `node:crypto` for a key or an encryption.
- [ ] `package.json` has the exact version 0.4.0.

### M6-S5-T10 Put a backup file into the directories

- Size: medium
- Depends on: M6-S5-T06, M6-S5-T08, M6-S5-T09
- Implements: INS-30, INS-32
- Secondary: INS-31, INS-54
- Read: docs/specs/product/installation.md section 4.6; docs/specs/controller/store.md requirement STO-46
- Files: create `src/controller/installation/recover.ts`; create `src/controller/installation/recover.test.ts`; create `src/controller/installation/keep-copy.ts`
- Gives:
  - `RecoverReport` in `src/controller/installation/recover.ts`: `type RecoverReport = { at: number; machineId: string; parts: string[]; kept: string[]; credentials: "written" | "not_in_file" | "not_opened" }`
  - `RecoverFailure` in `src/controller/installation/recover.ts`: `type RecoverFailure = "controller_runs" | "not_a_backup" | "member_refused" | "part_damaged" | "schema_newer" | "copy_failed" | "write_failed"`
  - `recoverBackup` in `src/controller/installation/recover.ts`: `recoverBackup(path: string, directories: MindheadDirectories, options: { passphrase?: Secret; machineId: string; clock: Clock }): Promise<Outcome<RecoverReport, RecoverFailure>>`
  - `keepCopy` in `src/controller/installation/keep-copy.ts`: `keepCopy(directories: MindheadDirectories, time: number): Promise<Outcome<string[], "copy_failed">> // the paths of the copies`
- Uses:
  - `holdStore` in `src/controller/store/store-access.ts`: `holdStore(stateDirectory: string): Outcome<{ release(): void }, "controller_runs"> // the exclusive write access of STO-25 without a migration` (M6-S5-T06)
  - `readBackupArchive` in `src/controller/installation/backup-archive.ts`: `readBackupArchive(path: string): Promise<Outcome<{ description: BackupDescription; members: BackupMember[] }, "not_a_backup" | "member_refused" | "part_damaged">>` (M6-S4-T11)
  - `openCredentials` in `src/controller/installation/credentials-part.ts`: `openCredentials(sealed: Uint8Array, passphrase: Secret): Promise<Outcome<Uint8Array, "cannot_open">>` (M6-S5-T09)
  - `examineStore` in `src/controller/store/store-access.ts`: `examineStore(path: string): Outcome<{ schema: number }, "not_readable"> // read-only, with PRAGMA integrity_check` (M6-S5-T06)
  - `pathInside` in `src/controller/installation/directories.ts`: `pathInside(base: string, ...parts: string[]): Outcome<string, "outside">` (M0-S1-T12)
  - `makeDirectories` in `src/controller/installation/directories.ts`: `makeDirectories(dirs: MindheadDirectories): Promise<Outcome<MindheadDirectories, "not_a_directory" | "no_permission">>` (M0-S1-T12)
  - `writeIdentityFile` in `src/controller/store/controller-identity.ts`: `writeIdentityFile(dirs: MindheadDirectories, identity: IdentityFile): Promise<Outcome<true, "not_writable">>` (M2-S9-T02)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `writePrivateFile` in `src/controller/data-model/private-file.ts`: `writePrivateFile(path: string, data: string | Uint8Array): Promise<Outcome<true, "not_writable">>` (M0-S3-T12)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `CONTROLLER_SCHEMA_VERSION` in `src/controller/store/store.ts`: `const CONTROLLER_SCHEMA_VERSION = 1` (M0-S2-T01b)
  - `createBackup` in `src/controller/installation/backup.ts`: `createBackup(directories: MindheadDirectories, store: Store, options: BackupOptions): Promise<Outcome<BackupResult, BackupFailure>>` (M6-S5-T07)

**Goal.** `recoverBackup` examines the whole file first, keeps a copy of the present data, and then writes the parts.

**Steps**
1. In `recover.ts`, export the types and `recoverBackup`. First call `holdStore` and give `controller_runs` with its message (INS-31). Then call `readBackupArchive`, and give its failure to the caller. Write no file before its success (INS-30).
2. A `schemaVersion` above that of the program gives `schema_newer` with the two product versions. Accept only the part names of T07, T08 and T09, and get each target path with `pathInside`. Each other name gives `member_refused`.
3. In `keep-copy.ts`, export `keepCopy`. For each of the three directories with a file in it, copy the configuration and the state directory to `<directory>.before-recover-<time>`, and the data directory with hard links (`cp -a` and `cp -al` in a child process). If a hard link is not possible, use `cp -a`. A failed copy stops the recovery (INS-32).
4. Write each part to a temporary name in its directory, sync it and rename it: `store.db` first (delete the old `-wal` and `-shm` files), then the settings files.
5. For each bundle, run `git init --bare` if the mirror is absent, and then `fetch <bundle> refs/mindhead/*:refs/mindhead/*`. Write the Git LFS data of `lfsOf` to the directory `gitExtras` of its project.
6. Write the controller identity file with the controller identifier of the description, `machineId` of the options and the present state directory. Do not change `machine-random`.
7. For `credentials.age`, call `openCredentials` and write each file with `writePrivateFile`. For `cannot_open`, or without a passphrase, change no credential file, continue, and give `credentials: "not_opened"` (INS-54).
8. A failure after `keepCopy` has the paths of the copies in its message. Release the store access at the end.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-30: one changed byte refuses the whole file` | `src/controller/installation/recover.test.ts` | For each part, also for `credentials.age` with the correct passphrase, one changed byte gives `part_damaged` with `The part <name> is damaged.` The hash of each file in the directories is equal, and there is no `.before-recover-` directory. |
| `INS-30: a refused member changes no file` | same | An archive with the additional member `../x` gives `member_refused`. The parent directory has no new entry. |
| `INS-32: the earlier data is kept` | same | Directories with a store, a setting and a mirror give three paths in `kept` with equal contents. After the recovery, the store has the records of the backup, and `for-each-ref refs/mindhead/` gives the saved work. |
| `INS-31: a running controller stops the recovery` | same | The test holds the store with `openStore`. The result is `controller_runs`, and the hash of each file is equal. |
| `INS-54: a sealed part that does not open leaves the rest` | same | In the first case the passphrase is incorrect. In the second case, the sealed part has a changed byte and the description its new checksum. The result is `success` with `credentials: "not_opened"`, the store has the records of the backup, and the bytes of the present login file are equal. |

**Acceptance**

```sh
bun test src/controller/installation/recover.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No part name of the file can lead out of the Mindhead directories.

**Common mistakes.** INS-30 and INS-54 are different cases. A checksum that does not agree refuses the whole file. Only a file with correct checksums gets to the decryption. Do not open and close `store.db` in the process that holds the store: the close ends the lock of the system.

### M6-S5-T10b Recover with the command recover

- Size: small
- Depends on: M6-S5-T10
- Implements: INS-31, INS-54, CLI-63
- Read: docs/specs/interfaces/command-line.md table 9 row `recover` and requirement CLI-63; docs/specs/product/installation.md requirements INS-31 and INS-54
- Files: create `src/cli/commands/recover.ts`; create `src/cli/commands/recover.test.ts`; change `src/cli/command.ts`
- Gives:
  - `RECOVER_COMMANDS` in `src/cli/commands/recover.ts`: `const RECOVER_COMMANDS: CommandSpec[]`
- Uses:
  - `recoverBackup` in `src/controller/installation/recover.ts`: `recoverBackup(path: string, directories: MindheadDirectories, options: { passphrase?: Secret; machineId: string; clock: Clock }): Promise<Outcome<RecoverReport, RecoverFailure>>` (M6-S5-T10)
  - `RecoverReport` in `src/controller/installation/recover.ts`: `type RecoverReport = { at: number; machineId: string; parts: string[]; kept: string[]; credentials: "written" | "not_in_file" | "not_opened" }` (M6-S5-T10)
  - `readBackupArchive` in `src/controller/installation/backup-archive.ts`: `readBackupArchive(path: string): Promise<Outcome<{ description: BackupDescription; members: BackupMember[] }, "not_a_backup" | "member_refused" | "part_damaged">>` (M6-S4-T11)
  - `holdStore` in `src/controller/store/store-access.ts`: `holdStore(stateDirectory: string): Outcome<{ release(): void }, "controller_runs"> // the exclusive write access of STO-25 without a migration` (M6-S5-T06)
  - `machineIdentifier` in `src/controller/installation/machine-id.ts`: `machineIdentifier(deps: { stateDir: string; ids: IdSource; readValue: () => Promise<Outcome<Secret, "no_machine_value">> }): Promise<Outcome<string, "no_machine_value" | "random_not_usable">>` (M2-S9-T02b)
  - `readMachineValue` in `src/controller/installation/machine-id.ts`: `readMachineValue(env: Record<string, string | undefined>, path?: string): Promise<Outcome<Secret, "no_machine_value">>` (M2-S9-T02b)
  - `readSecretValue` in `src/cli/secret-input.ts`: `readSecretValue(prompt: string, context: CliContext): Promise<Outcome<Secret, "empty" | "interrupted">>` (M3-S2-T12)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `DOWNGRADE_COMMANDS` in `src/cli/commands/downgrade.ts`: `const DOWNGRADE_COMMANDS: CommandSpec[]` (M6-S5-T06)

**Goal.** `mindhead recover <file>` asks, recovers, and tells the next step. It refuses to start if a controller has the store.

**Steps**
1. Export `RECOVER_COMMANDS` with `recover <file>`, and add them to `COMMANDS`. It uses no server and starts none.
2. First call `holdStore` and release it. For `controller_runs`, print `The process <n> has the store. Next step: end Mindhead, then try again.` and end with 1, before a question and before a read of the file (CLI-63).
3. Read the description with `readBackupArchive`. Print the time, the machine identifier and the parts of the backup, and `The present data goes to a copy.` Ask `Continue? [y/N]`. Without a terminal, end with 1.
4. If the file has the part `credentials.age`, ask one time `Passphrase of the backup (empty: no logins):` with `readSecretValue`. An empty text gives no passphrase.
5. Call `recoverBackup` with the value of `machineIdentifier`. Print the paths of `kept` and `Next step: start Mindhead with "mindhead serve".`
6. For `credentials: "not_opened"`, also print `The logins are not recovered. Next step: sign in again with "mindhead login".` and end with 0 (INS-54). Each failure prints its message and ends with 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-63 INS-31: a running controller stops recover and downgrade` | `src/cli/commands/recover.test.ts` | A child process has the store open. `runCli` with `["recover", <file>]` and with `["downgrade"]` and the option `home` exit with 1, `stderr` has `The process <its number> has the store.`, and the hash of each file in the three directories is equal. |
| `INS-54: the command tells the person to sign in again` | same | `runWithAnswer` gives `y` and an incorrect passphrase. The exit code is 0, and the output has `The logins are not recovered. Next step: sign in again with "mindhead login".` |
| `INS-31: the command asks before it writes` | same | With `n`, the exit code is 1, the hash of each file is equal, and there is no `.before-recover-` directory. |

**Acceptance**

```sh
bun test src/cli/commands/recover.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The passphrase is asked one time and is not printed.

### M6-S5-T11 Refuse changes to a workspace after a machine move

- Size: medium
- Depends on: M6-S5-T10b
- Implements: INS-14, INS-55, INS-56
- Secondary: INS-34
- Read: docs/specs/product/installation.md section 4.7; docs/specs/interfaces/data-model.md table 2 row "Machine move"
- Files: change `src/shared/records/hosts.ts`; create `src/controller/installation/machine-move.ts`; create `src/controller/installation/machine-move.test.ts`; change `src/controller/installation/backup.ts`; change `src/controller/lifecycle/control.ts`; change `src/controller/server-interface/call-target.ts`
- Gives:
  - `machineMoveKind` in `src/shared/records/hosts.ts`: `const machineMoveKind: RecordKind<MachineMoveRecord> // key: "machine"; fields: oldMachineId, at, left (workspace identifiers)`
  - `MoveMark` in `src/controller/installation/machine-move.ts`: `type MoveMark = { oldMachineId: string; at: number; left: string[] }`
  - `readMoveMark` in `src/controller/installation/machine-move.ts`: `readMoveMark(store: Store): Found<MoveMark>`
  - `mayChangeWorkspace` in `src/controller/installation/machine-move.ts`: `mayChangeWorkspace(mark: Found<MoveMark>, machineId: string): Outcome<true, "moved">`
  - `localWorkspaces` in `src/controller/installation/machine-move.ts`: `localWorkspaces(store: Store): { workspaceId: string; hostId: string; name: string }[]`
  - `cancelMove` in `src/controller/installation/machine-move.ts`: `cancelMove(store: Store): Promise<Outcome<true, "not_saved">>`
- Uses:
  - `machineMoveKind` in `src/shared/records/hosts.ts`: `const machineMoveKind: RecordKind<{ oldMachineId: string }> // key ["machine"]` (M0-S3-T02)
  - `createBackup` in `src/controller/installation/backup.ts`: `createBackup(directories: MindheadDirectories, store: Store, options: BackupOptions): Promise<Outcome<BackupResult, BackupFailure>>` (M6-S5-T07)
  - `BackupOptions` in `src/controller/installation/backup.ts`: `type BackupOptions = { path: string; passphrase?: Secret; move: boolean; machineId: string; clock: Clock }` (M6-S5-T07)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `checkControl` in `src/controller/lifecycle/control.ts`: `checkControl(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<true, "adopted" | "not_owner" | "no_record">>` (M2-S9-T05)
  - `runControlled` in `src/controller/lifecycle/control.ts`: `runControlled<T>(deps: LifecycleDeps, workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<Outcome<T, string>>): Promise<Outcome<T, string>>` (M2-S9-T05)
  - `createCallTarget` in `src/controller/server-interface/call-target.ts`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget` (M3-S1-T08)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `readIdentityFile` in `src/controller/store/controller-identity.ts`: `readIdentityFile(dirs: MindheadDirectories): Promise<Outcome<Found<IdentityFile>, "not_readable">>` (M2-S9-T02)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** After a backup for a machine move, the controller on the old machine refuses each change to a workspace.

**Steps**
1. In `hosts.ts`, add the fields `at` and `left` to the record of `machineMoveKind`. `left` has the workspaces on the local host at the time of the mark. The two fields are an addition to the specification.
2. In `machine-move.ts`, export the names of Gives. `mayChangeWorkspace` refuses only a mark whose `oldMachineId` is `machineId` (INS-56). `localWorkspaces` gives the workspaces whose host has no SSH settings.
3. In `createBackup` with `move: true`, write the mark in a transaction, and only then call `copyTo` (INS-55). The mark is thus in the store of the backup file. `left` of the result comes from `localWorkspaces`. If a later step fails, call `cancelMove`. If this also fails, add `Next step: mindhead backup --cancel-move` to the message.
4. In `control.ts`, `checkControl` first calls `mayChangeWorkspace` with the machine of the controller identity file. `moved` gives `failure("not_owner", ...)`, thus each start, stop, delivery, move, renewal and schedule run that goes through `runControlled` or `checkControl` stops.
5. In `call-target.ts`, call the same function before the handler of each method of the class `host`, `record` and `delivery` whose parameters have a workspace, a task or a project, except `move.cancel`, `backup.create` and the methods whose name starts with `view.`. Reads continue.
6. The refusal has the code `not-owner`, the cause `A different machine controls the workspaces since <time>.` and the next step `mindhead backup --cancel-move`.
7. Export the set of the refused methods as a constant that the code calculates from `METHODS`, so that a new method is refused by default.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-55: the mark is in the backup and in the store` | `src/controller/installation/machine-move.test.ts` | `readMoveMark` gives the machine identifier and `left` for the present store and for the `store.db` of the file. With a target directory without write permission, the result is `write_failed` and `readMoveMark` gives `found: false`. |
| `INS-14: each change to a workspace is refused after the move` | same | For each method of `METHODS` in the refused set, with parameters of the test, the code is `not-owner` and the cause starts with `A different machine controls the workspaces since`. The set contains `workspace.stop`, `agent.say` and `queue.add`. The fake engine got no command, and `state` still answers. |
| `INS-14: automatic work stops too` | same | `runControlled` for a workspace gives `failure`, and its `work` was called 0 times. |
| `INS-34: only local workspaces are in the list` | same | Of one workspace on the local host and one on a host with an SSH target, only the first is in `left`. |
| `INS-56: a mark of a different machine is not obeyed` | same | `mayChangeWorkspace` with the mark of `m1` gives `success` for the machine `m2` and `moved` for `m1`. Without a mark, it gives `success`. |

**Acceptance**

```sh
bun test src/controller/installation/machine-move.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The decision is in `mayChangeWorkspace` only.
- [ ] The mark needs no answer of a host.

### M6-S5-T11b Start and cancel a machine move with backup

- Size: medium
- Depends on: M6-S5-T11
- Implements: INS-34, INS-57
- Read: docs/specs/product/installation.md section 4.7 and requirements INS-34 and INS-57; docs/specs/interfaces/command-line.md table 9 row `backup --cancel-move`
- Files: change `src/controller/installation/calls.ts`; change `src/cli/commands/backup.ts`; create `src/cli/commands/backup-move.test.ts`
- Gives: none
- Uses:
  - `cancelMove` in `src/controller/installation/machine-move.ts`: `cancelMove(store: Store): Promise<Outcome<true, "not_saved">>` (M6-S5-T11)
  - `localWorkspaces` in `src/controller/installation/machine-move.ts`: `localWorkspaces(store: Store): { workspaceId: string; hostId: string; name: string }[]` (M6-S5-T11)
  - `readMoveMark` in `src/controller/installation/machine-move.ts`: `readMoveMark(store: Store): Found<MoveMark>` (M6-S5-T11)
  - `move.cancel` in `src/shared/api/installation.ts`: `move.cancel({ confirmed: true }): null` (M6-S5-T07)
  - `backup.create` in `src/shared/api/installation.ts`: `backup.create({ path: string; passphrase?: string; move?: boolean }): { path: string; bytes: number; parts: string[]; left: { workspaceId: string; hostId: string }[] }` (M6-S5-T07)
  - `BACKUP_COMMANDS` in `src/cli/commands/backup.ts`: `const BACKUP_COMMANDS: CommandSpec[]` (M6-S5-T07b)
  - `answeringServer` in `src/cli/commands/offline-logs.ts`: `answeringServer(context: CliContext): Promise<ApiClient | undefined> // undefined if no server answers, starts none` (M6-S4-T09b)
  - `holdStore` in `src/controller/store/store-access.ts`: `holdStore(stateDirectory: string): Outcome<{ release(): void }, "controller_runs"> // the exclusive write access of STO-25 without a migration` (M6-S5-T06)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `HostService.startChecks` in `src/controller/hosts/host-service.ts`: `startChecks(): void` (M1-S2-T10)

**Goal.** A person sees the workspaces that stay before the move starts, and cancels a move only with a clear answer.

**Steps**
1. In the command, `backup <file> --move` first prints `These workspaces stay on this machine. Publish or pull their work first:` with one line `<name>` for each local workspace, or `No workspace is on this machine.` (INS-34). The list comes from `state`, or without a server from `localWorkspaces`.
2. Then it prints `After this backup, this machine cannot change a workspace.` and asks `Continue? [y/N]`. Only then it writes the backup with `move: true`.
3. In `calls.ts`, add the handler of `move.cancel`. It needs `confirmed: true`, and calls `cancelMove`. Then it calls `stopChecks` and `startChecks` of `controller.hosts`, because a new host check opens the links again.
4. `backup --cancel-move` prints `Did a controller start from this backup file on a different machine? If yes, two controllers can give contrary commands.` and asks `Type "no" to cancel the machine move:`. Only the word `no` continues. Each other answer prints `The machine move stays.` and ends with 1 (INS-57).
5. It calls `move.cancel` if `answeringServer` gives a client. Else it opens the store with `openStore`, calls `cancelMove` and closes the store. Without a mark, it prints `There is no machine move.` and ends with 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-34: the list comes before the backup` | `src/cli/commands/backup-move.test.ts` | The store has `near` on the local host and `far` on a remote one. `runWithAnswer` with `n` prints `near` and not `far`, exits with 1, and there is no file and no mark. With `y`, the file and the mark are there. |
| `INS-57: only the word no cancels the move` | same | An empty answer, `y` and `yes` exit with 1, and the mark stays. After `no`, `readMoveMark` gives `found: false`. |
| `INS-57: a running controller accepts commands again` | same | With `serveController`, `workspace.stop` gives `not-owner` before `backup --cancel-move`, and after the answer `no` it gives the outcome `success`. |

**Acceptance**

```sh
bun test src/cli/commands/backup-move.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The question about the backup file has the safe answer as its default.

**Common mistakes.** Do not use the usual `yes` of the other commands for `--cancel-move`.

### M6-S5-T12 Continue after a recovery

- Size: medium
- Depends on: M6-S5-T11b
- Implements: INS-33, INS-35
- Secondary: INS-56
- Read: docs/specs/product/installation.md sections 4.6 and 4.7; docs/specs/workspaces/lifecycle.md requirements LFC-30 to LFC-33
- Files: create `src/controller/installation/after-recovery.ts`; create `src/controller/installation/after-recovery.test.ts`; change `src/controller/lifecycle/reconcile.ts`; change `src/controller/lifecycle/workspace-view.ts`; change `src/controller/lifecycle/control.ts`; create `tests/e2e/recover.test.ts`
- Gives:
  - `isNotMoved` in `src/controller/installation/after-recovery.ts`: `isNotMoved(mark: Found<MoveMark>, machineId: string, workspace: { id: string; hostIsLocal: boolean }): boolean`
- Uses:
  - `MoveMark` in `src/controller/installation/machine-move.ts`: `type MoveMark = { oldMachineId: string; at: number; left: string[] }` (M6-S5-T11)
  - `readMoveMark` in `src/controller/installation/machine-move.ts`: `readMoveMark(store: Store): Found<MoveMark>` (M6-S5-T11)
  - `reconcileHost` in `src/controller/lifecycle/reconcile.ts`: `reconcileHost(deps: LifecycleDeps, hostId: string, containers: readonly ContainerData[], continueRemoval: ContinueRemoval): Promise<void>` (M2-S8-T05)
  - `readWorkspaceViews` in `src/controller/lifecycle/workspace-view.ts`: `readWorkspaceViews(deps: LifecycleDeps, lists: ReadonlyMap<string, { containers: Known<ContainerData[]>; lastAnswerAt: number | null }>, owners: OwnerReadings): WorkspaceView[]` (M2-S9-T11)
  - `checkControl` in `src/controller/lifecycle/control.ts`: `checkControl(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<true, "adopted" | "not_owner" | "no_record">>` (M2-S9-T05)
  - `recoverBackup` in `src/controller/installation/recover.ts`: `recoverBackup(path: string, directories: MindheadDirectories, options: { passphrase?: Secret; machineId: string; clock: Clock }): Promise<Outcome<RecoverReport, RecoverFailure>>` (M6-S5-T10)
  - `createBackup` in `src/controller/installation/backup.ts`: `createBackup(directories: MindheadDirectories, store: Store, options: BackupOptions): Promise<Outcome<BackupResult, BackupFailure>>` (M6-S5-T07)
  - `adoptWorkspaces` in `src/controller/lifecycle/adoption.ts`: `adoptWorkspaces(deps: LifecycleDeps, hostId: string, containers: readonly ContainerData[]): Promise<void>` (M2-S8-T08)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)

**Goal.** After a recovery, the controller removes nothing that it does not know, and shows the workspaces of the old machine as not moved.

**Steps**
1. In `after-recovery.ts`, export the pure function `isNotMoved`. It is `true` if the mark has a different machine identifier, the host is the local host and `left` has the workspace.
2. For such a workspace, `reconcileHost` does no engine command, changes no stored state and starts no removal.
3. In `workspace-view.ts`, `shown.cause` of this workspace is `Not moved. It is on the machine <first 8 characters of the identifier> of the backup.` (INS-35). The command line and the window show this field already.
4. In `control.ts`, `checkControl` gives `failure("not_owner", <this cause>)` for it. The one exception is the removal of its record after a loss confirmation, which sends no engine command.
5. A workspace that is new on this machine has a new identifier. Thus it is not in `left` and works as usual, also on the local host.
6. A workspace on a host whose ownership record names this controller, but without a record in the store, goes to `adoptWorkspaces`. Examine each function that deletes an engine object: `reconcileHost`, the host cleanup, `host.prune` and the start. None of them deletes an object of a workspace that has no record (INS-33). If one does, correct it here.
7. In the end-to-end test, the second machine is a second `MINDHEAD_HOME` with the variable `MINDHEAD_MACHINE_VALUE`, which M2-S9-T02b reads if `/etc/machine-id` is not used. Call `recoverBackup` with the machine identifier of this home. Start and end the server of a home with `startServe(home)` and its `stop`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-35: a workspace of the old local host is not moved` | `src/controller/installation/after-recovery.test.ts` | `recoverBackup` runs with the machine identifier `m2`. The record is there, its `shown.cause` starts with `Not moved. It is on the machine`, `runCli(["status"], { home })` prints this text, and the engine got no `stop`, `start` and `rm`. |
| `INS-56: the new machine controls the remote workspace` | same | With the machine `m2`, `workspace.stop` of the workspace on the remote host gives `success`. With the machine `m1`, it gives `not-owner`. |
| `INS-33: an object without a record is not removed` | same | The container list has the workspace `after01`, which is not in the store. After `reconcileHost` and `host.prune`, no `rm` and no `rmi` has `after01`, and the store has it with `adopted: true`. |
| `INS-33: a workspace from after the backup stays` | `tests/e2e/recover.test.ts` | A backup is made, a workspace starts, the controller ends, and `recover` puts the backup back. After the next start, the containers and the volumes have the same identifiers, and `ls` prints the workspace. |

**Acceptance**

```sh
bun test src/controller/installation/after-recovery.test.ts
bun test tests/e2e/recover.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] No test needs a second machine.
- [ ] The words `Not moved` come from the controller, thus each client shows the same text.

### M6-S5-T13 Make the plan of an uninstallation

- Size: medium
- Depends on: M6-S5-T12
- Implements: INS-44
- Secondary: INS-43
- Read: docs/specs/product/installation.md section 4.8; docs/specs/workspaces/snapshot.md requirements SNP-17 to SNP-24
- Files: create `src/controller/installation/uninstall-plan.ts`; create `src/controller/installation/uninstall-plan.test.ts`; create `src/controller/installation/uninstall-work.ts`
- Gives:
  - `HostObjects` in `src/controller/installation/uninstall-plan.ts`: `type HostObjects = { hostId: string; name: string; objects: Outcome<EngineObject[]> }`
  - `UninstallPlan` in `src/controller/installation/uninstall-plan.ts`: `type UninstallPlan = { hosts: HostObjects[]; workspaces: { id: string; name: string; hostName: string }[]; directories: { path: string; bytes: number; delete: boolean }[]; savedWorks: number; programFile?: string }`
  - `makeUninstallPlan` in `src/controller/installation/uninstall-plan.ts`: `makeUninstallPlan(controller: Controller, options: { deleteWork: boolean }): Promise<UninstallPlan>`
  - `releaseWorkspace` in `src/controller/installation/uninstall-work.ts`: `releaseWorkspace(deps: SnapshotDeps, id: string, confirm: (effect: Effect) => Promise<boolean>): Promise<Outcome<true, "kept">>`
- Uses:
  - `EngineObject` in `src/controller/engine-results/objects.ts`: `type EngineObject = { kind: ObjectKind; name: string }` (M1-S1-T08)
  - `readOwnership` in `src/controller/store/ownership-record.ts`: `readOwnership(place: OwnerPlace): Promise<Outcome<Found<OwnershipRecord>>>` (M2-S9-T01)
  - `listMindheadImages` in `src/controller/images/image-list.ts`: `listMindheadImages(engine: EngineAccess): Promise<Outcome<MindheadImage[], EngineRefusal>>` (M1-S4-T01)
  - `listSavedWork` in `src/controller/installation/saved-work.ts`: `listSavedWork(clock: Clock, mirror: string): Promise<Outcome<{ ref: string; commit: string }[], "git_failed">>` (M6-S5-T08)
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>` (M3-S12-T01b)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `readRemovalEffect` in `src/controller/lifecycle/removal/removal-effect.ts`: `readRemovalEffect(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<{ effect: RemovalEffect; id: string; snapshot: RemovalFacts["snapshot"]; saved: SavedWork | null }, "not_found" | "not_owner">>` (M3-S12-T03)
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace; copyLfs: typeof copyLfsObjects; auditMain: (workspaceId: string) => Promise<Outcome<true, "audit_failed">> }` (M3-S11-T09)
  - `ownerPlace` in `src/controller/lifecycle/owner-place.ts`: `ownerPlace(deps: LifecycleDeps, workspaceId: string): Outcome<OwnerPlace, string>` (M2-S9-T02c)
  - `RemovalCommand` in `src/controller/lifecycle/removal/remove-workspace.ts`: `type RemovalCommand = { by: ActionCaller; reason?: string; effect?: string; loss?: boolean }` (M3-S12-T01b)

**Goal.** The plan has each object that belongs to this controller, and a workspace goes away only with its work saved or a loss confirmation.

**Steps**
1. In `uninstall-plan.ts`, export the types and `makeUninstallPlan`. The workspaces are those of the store that are not adopted. An adopted workspace belongs to a different controller.
2. For each host, `objects` has the containers, volumes and networks with the label `mindhead.workspace` of a workspace whose ownership record names this controller (`readOwnership` with `ownerPlace`, STO-31), the repository volumes of its projects, and the images of `listMindheadImages`. A host without an answer has the `unknown` of the read.
3. `directories` has the state, the configuration, the control sockets and the data directory with their sizes. The data directory has `delete: false` without `deleteWork`. `savedWorks` is the number of the references of `listSavedWork` for all mirrors.
4. `programFile` is `process.execPath` only if the build defined `MINDHEAD_BUILD_VERSION`, thus only for a compiled program.
5. In `uninstall-work.ts`, export `releaseWorkspace`. It reads `readRemovalEffect` with a new operation identifier; this read makes the snapshot. If `effect` has no `losses` and no `failure`, it calls `removeWorkspace` with `effect` set to the `id` of this read, `by: { kind: "person" }` and without `loss`.
6. For a failed or an incomplete snapshot, it calls `confirm` with the effect, which has the omitted items. Only `true` calls `removeWorkspace` also with `loss: true` (SNP-21). `false`, a failure and an `unknown` of the removal give `kept`, and all objects of the workspace stay (INS-44).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-43: the plan has each object of this controller` | `src/controller/installation/uninstall-plan.test.ts` | Two hosts of `makeLifecycleBench` have three workspaces of this controller and one of a second controller. The plan has the 3 main containers with their volumes and networks and no object of the fourth workspace. Nothing in `commands()` is a delete command. |
| `INS-43: a host without an answer is not empty` | same | `objects` of this host is `unknown`, and the other host has its list. |
| `INS-44: a workspace with a loss keeps its volumes` | same | The test supervisor reports one omitted item. `confirm` gives `false`: the result is `kept`, and `commands()` has no `rm`. With `true`, the volumes are removed. |
| `INS-44: a complete snapshot needs no question` | same | `confirm` was called 0 times, and the mirror has the reference of the saved work. |

**Acceptance**

```sh
bun test src/controller/installation/uninstall-plan.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No function of this card deletes a file. An engine object goes away only through `releaseWorkspace`.

**Out of scope.** The questions of the command (T13b). The deletion of the other objects and the directories (T14, T15).

### M6-S5-T13b Ask before an uninstallation deletes something

- Size: medium
- Depends on: M6-S5-T13, M6-S5-T04b
- Implements: INS-43, INS-45, INS-60
- Read: docs/specs/product/installation.md section 4.8 and requirements INS-43, INS-45 and INS-60; docs/specs/interfaces/command-line.md table 9 row `uninstall`
- Files: create `src/cli/commands/uninstall.ts`; create `src/cli/commands/uninstall.test.ts`; change `src/cli/command.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `UNINSTALL_COMMANDS` in `src/cli/commands/uninstall.ts`: `const UNINSTALL_COMMANDS: CommandSpec[]`
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: ControllerStartOptions & { automatic?: boolean; onMigration?(from: number, to: number): void; migrations?: readonly Migration[] }): Promise<Outcome<Controller, string>> // automatic is true if absent`
- Uses:
  - `ControllerStartOptions` in `src/controller/components/start-controller.ts`: `type ControllerStartOptions = { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[]; }` (M6-S5-T04b)
  - `makeUninstallPlan` in `src/controller/installation/uninstall-plan.ts`: `makeUninstallPlan(controller: Controller, options: { deleteWork: boolean }): Promise<UninstallPlan>` (M6-S5-T13)
  - `UninstallPlan` in `src/controller/installation/uninstall-plan.ts`: `type UninstallPlan = { hosts: HostObjects[]; workspaces: { id: string; name: string; hostName: string }[]; directories: { path: string; bytes: number; delete: boolean }[]; savedWorks: number; programFile?: string }` (M6-S5-T13)
  - `releaseWorkspace` in `src/controller/installation/uninstall-work.ts`: `releaseWorkspace(deps: SnapshotDeps, id: string, confirm: (effect: Effect) => Promise<boolean>): Promise<Outcome<true, "kept">>` (M6-S5-T13)
  - `listSavedWork` in `src/controller/installation/saved-work.ts`: `listSavedWork(clock: Clock, mirror: string): Promise<Outcome<{ ref: string; commit: string }[], "git_failed">>` (M6-S5-T08)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: ControllerStartOptions & { onMigration?(from: number, to: number): void; migrations?: readonly Migration[] }): Promise<Outcome<Controller, string>>` (M6-S5-T04b)
  - `holdStore` in `src/controller/store/store-access.ts`: `holdStore(stateDirectory: string): Outcome<{ release(): void }, "controller_runs"> // the exclusive write access of STO-25 without a migration` (M6-S5-T06)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)

**Goal.** `mindhead uninstall` lists each item before it deletes one, and deletes saved work only after its number.

**Steps**
1. Export `UNINSTALL_COMMANDS` with `uninstall [--delete-work]`, and add them to `COMMANDS`. The command uses no server. If `holdStore` gives `controller_runs`, print its message and `Next step: end Mindhead, then try again.`, and end with 1.
2. Else start the controller functions with `startController` in the process of the command, and wait for one host check of each host, for a maximum of 60 seconds. In `start-controller.ts`, add the option `automatic`. With `false`, the controller starts no schedule, no delivery and no workspace.
3. Print the plan: each host with each object, each workspace, each directory with `deleted` or `kept`, and the program file. For a host without an answer, print `<host>: not known. Cause: <cause>`. Then ask `Continue? [y/N]`. Without a terminal, end with 1. Nothing is deleted before this answer (INS-43).
4. Call `releaseWorkspace` for each workspace of the plan, with `makeSnapshotDeps(controller.lifecycle)`. For a loss, print each omitted item with its cause and ask `Delete "<name>" with this loss? [y/N]`.
5. Without `--delete-work`, ask nothing about saved work, and print `The saved work stays in <path of the data directory>.` at the end (INS-60).
6. With `--delete-work`, count the references again after the releases, and ask `Type the number of saved works to delete them (<n>):`. Only the exact number sets `delete: true` for the data directory. Each other answer keeps it and prints the text of INS-60 (INS-45).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-43: the list comes before the first delete` | `src/cli/commands/uninstall.test.ts` | `runWithAnswer` with `n` prints the two hosts, the three workspaces and the four directories, and exits with 1. `calls()` of the fake engine has no `rm`, and each file is there. |
| `INS-60: the saved work stays without the option` | same | With `y`, the output has no text `number of saved`, and it has `The saved work stays in <path>.` `git for-each-ref refs/mindhead/` still gives two references. |
| `INS-45: only the number deletes the saved work` | same | With `--delete-work` and two references below `refs/mindhead/`, the question has `(2)`. An empty answer and `y` keep `delete: false` in the plan, and `2` gives `delete: true`. |
| `INS-43: a running controller stops the command` | same | A child process has the store. The exit code is 1, and there is no question. |

**Acceptance**

```sh
bun test src/cli/commands/uninstall.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number of saved works includes the snapshots that this run made.

### M6-S5-T14 Delete the objects of this controller only

- Size: medium
- Depends on: M6-S5-T13b
- Implements: INS-46, INS-47, INS-48, INS-49, INS-61
- Read: docs/specs/product/installation.md section 4.8
- Files: create `src/controller/installation/uninstall-run.ts`; create `src/controller/installation/uninstall-run.test.ts`; change `src/cli/commands/uninstall.ts`; create `tests/e2e/uninstall.test.ts`
- Gives:
  - `Stayed` in `src/controller/installation/uninstall-run.ts`: `type Stayed = { hostId: string; kind: string; name: string; cause: string; command: string }`
  - `UninstallReport` in `src/controller/installation/uninstall-run.ts`: `type UninstallReport = { complete: boolean; stayed: Stayed[]; keptImages: { hostId: string; name: string; owner: string }[]; deleted: string[] }`
  - `runUninstall` in `src/controller/installation/uninstall-run.ts`: `runUninstall(controller: Controller, plan: UninstallPlan, released: readonly string[]): Promise<UninstallReport>`
- Uses:
  - `UninstallPlan` in `src/controller/installation/uninstall-plan.ts`: `type UninstallPlan = { hosts: HostObjects[]; workspaces: { id: string; name: string; hostName: string }[]; directories: { path: string; bytes: number; delete: boolean }[]; savedWorks: number; programFile?: string }` (M6-S5-T13)
  - `EngineObject` in `src/controller/engine-results/objects.ts`: `type EngineObject = { kind: ObjectKind; name: string }` (M1-S1-T08)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `readOwnership` in `src/controller/store/ownership-record.ts`: `readOwnership(place: OwnerPlace): Promise<Outcome<Found<OwnershipRecord>>>` (M2-S9-T01)
  - `listMindheadImages` in `src/controller/images/image-list.ts`: `listMindheadImages(engine: EngineAccess): Promise<Outcome<MindheadImage[], EngineRefusal>>` (M1-S4-T01)
  - `UNINSTALL_COMMANDS` in `src/cli/commands/uninstall.ts`: `const UNINSTALL_COMMANDS: CommandSpec[]` (M6-S5-T13b)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `ownerPlace` in `src/controller/lifecycle/owner-place.ts`: `ownerPlace(deps: LifecycleDeps, workspaceId: string): Outcome<OwnerPlace, string>` (M2-S9-T02c)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)

**Goal.** The uninstallation deletes each object of this controller on each host, keeps the objects of other controllers, and lists what stays.

**Steps**
1. In `uninstall-run.ts`, export the types and `runUninstall`. It does the hosts at the same time, and the objects of a host in the sequence containers, volumes, networks, images, each with `removeObject`.
2. Before the first delete of a workspace, read its ownership record again with `ownerPlace`. A different owner, an absent record and an unreadable record all keep the objects and add them to `stayed` (DAT-24). Remove a repository volume only if no container uses it (HST-59).
3. Before an image is removed, read the containers of all owners on the host, also those that do not run. If a container of a different owner uses the image, keep it and add it to `keptImages` with the controller identifier of its ownership record, or with `not known` (INS-47, INS-61). If the list is not known, add the image to `stayed`.
4. A `failure` or an `unknown` of a removal adds the object to `stayed`. If the plan has no list for a host, add one entry for each workspace of the store on it, with the name `the objects with the label mindhead.workspace=<identifier>`.
5. `command` of an entry is the engine command, for example `podman volume rm <name>`, with `ssh <target> ` before it for a remote host. For an unknown list, it is `podman ps --all --filter label=mindhead.workspace=<identifier>`.
6. `complete` is `true` only if `stayed` is empty and `released` has each workspace of the plan (INS-49). `keptImages` does not change it.
7. In the command, print each entry of `stayed` as `<host>: <kind> <name> stays. Cause: <cause>` and `Remove it with: <command>`. Print `This image stays, because the controller <owner> uses it: <name>.` for each entry of `keptImages`.
8. If `complete` is `false`, print `The uninstallation is not at its end. Run it again when each host answers.`, never the word `complete`, keep the directories, and end with 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-48 INS-49: a host without an answer is not complete` | `src/controller/installation/uninstall-run.test.ts` | One of two hosts gives no answer. `complete` is `false`, `stayed` has one entry for each of its workspaces with a `command` that starts with `ssh ann@attic podman`, and the other host has no object of this controller. |
| `INS-49: the command does not say that it is complete` | same | With this report, the exit code is 1, `stdout` and `stderr` do not contain `complete`, and `store.db` is there. |
| `INS-47: an object of a different controller gets no command` | same | The ownership records of three workspaces name a second controller, are absent, and are not readable. No delete command in `calls()` has one of their names. |
| `INS-47 INS-61: an image in use by a different owner stays` | same | The image is in `keptImages`, and `complete` is `true`. With `ps --all` without an answer, the image is in `stayed`. |
| `INS-46: no object of this controller stays` | `tests/e2e/uninstall.test.ts` | `startServe(target.home)` runs the controller. After `uninstall` with two workspaces, `ps --all`, `volume ls` and `network ls` with the filter `label=mindhead.workspace=<identifier>` give no line for the two identifiers. |
| `INS-47 INS-61: the workspace of a second controller stays` | same | A second `MINDHEAD_HOME`, also with `startServe`, has a workspace. The identifiers of its containers, volumes and image are equal after the uninstallation of the first one, its agent answers a prompt, and the output has `This image stays`. |

**Acceptance**

```sh
bun test src/controller/installation/uninstall-run.test.ts
bun test tests/e2e/uninstall.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `2 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] Each delete command has an exact name and no force option.
- [ ] The end-to-end test removes no object of a workspace that it did not make.

**Common mistakes.** Do not select images by their names. Two controllers use the same image names, thus only the containers show the use.

### M6-S5-T15 Delete the directories at the end of an uninstallation

- Size: medium
- Depends on: M6-S5-T14
- Implements: INS-50, INS-62
- Secondary: INS-49, INS-60
- Read: docs/specs/product/installation.md section 4.8, the last two paragraphs, and requirements INS-50 and INS-62
- Files: create `src/controller/installation/uninstall-end.ts`; create `src/controller/installation/uninstall-end.test.ts`; change `src/cli/commands/uninstall.ts`
- Gives:
  - `endUninstall` in `src/controller/installation/uninstall-end.ts`: `endUninstall(controller: Controller, plan: UninstallPlan, report: UninstallReport): Promise<Outcome<{ lines: string[]; notDeleted: { path: string; cause: string }[] }, "not_complete">>`
- Uses:
  - `UninstallPlan` in `src/controller/installation/uninstall-plan.ts`: `type UninstallPlan = { hosts: HostObjects[]; workspaces: { id: string; name: string; hostName: string }[]; directories: { path: string; bytes: number; delete: boolean }[]; savedWorks: number; programFile?: string }` (M6-S5-T13)
  - `UninstallReport` in `src/controller/installation/uninstall-run.ts`: `type UninstallReport = { complete: boolean; stayed: Stayed[]; keptImages: { hostId: string; name: string; owner: string }[]; deleted: string[] }` (M6-S5-T14)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `loginKind` in `src/shared/records/credentials.ts`: `const loginKind: RecordKind<LoginRecord>` (M0-S3-T07)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `UNINSTALL_COMMANDS` in `src/cli/commands/uninstall.ts`: `const UNINSTALL_COMMANDS: CommandSpec[]` (M6-S5-T13b)

**Goal.** After all objects are gone, the directories and the program file go away, and the person learns what only they can end.

**Steps**
1. In `uninstall-end.ts`, export `endUninstall`. With `report.complete` `false`, give `not_complete` and delete nothing.
2. First read the names of the logins with their providers from the records of `loginKind`, and the address of the server from the server contact file.
3. Then call `controller.stop()`, and delete the state, the configuration and the control sockets directory, and the data directory if the plan has `delete: true` for it. Delete `programFile` of the plan last.
4. Delete only the paths of `resolveDirectories`. A path that is a symbolic link, the home directory, `/` or empty is not deleted and goes into `notDeleted` with its cause.
5. `lines` has for each login `The login "<name>" is still valid at <provider>. End it there.` (INS-50), and then `Your browser can keep view preferences and unsent text for <address>. Open that address in the settings of the browser for site data and delete it.` (INS-62). The address has its port. Without a contact file, use `http://127.0.0.1:4310`.
6. The command prints `lines` as its last lines. An entry of `notDeleted` is printed with its path and cause, and the exit code is 1. Else it is 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-50 INS-62: the last output has the logins and the browser data` | `src/controller/installation/uninstall-end.test.ts` | A login `work` of the provider `anthropic` is in the store. `lines` has `The login "work" is still valid at anthropic. End it there.` and a line with `http://127.0.0.1:<port>`. The state, the configuration and the control sockets directory and the copy of the program file are absent. |
| `INS-60: the data directory stays without the option` | same | The mirror in the data directory still has its references, and the three other directories are absent. |
| `INS-49: an incomplete uninstallation deletes no directory` | same | With `complete: false`, the result is `not_complete`, and the four directories and the program file are there. |
| `INS-60: a link is not deleted` | same | The configuration directory is a symbolic link to a directory with a file. The path is in `notDeleted`, and the file is there. |

**Acceptance**

```sh
bun test src/controller/installation/uninstall-end.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The program file is deleted only if it is the compiled program that runs.
- [ ] No test deletes a path outside its temporary directory.

### M6-S5-T15b Delete the values of the browser at Sign out

- Size: medium
- Depends on: none
- Implements: INS-63
- Read: docs/specs/product/installation.md section 4.8, the last paragraph, and requirement INS-63; docs/specs/window/client-state.md requirement CLS-1
- Files: create `src/window/client-state/sign-out.ts`; change `src/window/navigation/shell.tsx`; change `src/shared/client-storage.ts`; create `tests/browser/sign-out.test.ts`
- Gives:
  - `signOut` in `src/window/client-state/sign-out.ts`: `signOut(env: WindowEnvironment, storage: ClientStorage): void`
  - `ClientStorage.clear` in `src/shared/client-storage.ts`: `clear(): void // deletes each value of Mindhead and refuses each later write of this object`
- Uses:
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment extends FrameParts { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }` (M4-S5-T05)
  - `createClientStorage` in `src/shared/client-storage.ts`: `createClientStorage(backend: StorageBackend): ClientStorage` (M0-S3-T14)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)
  - `SignInScreen` in `src/window/navigation/sign-in.tsx`: `SignInScreen(props: { env: WindowEnvironment; code: string | null; onSignedIn(): void }): ReactElement` (M4-S2-T03)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `ClientStorage` in `src/shared/client-storage.ts`: `interface ClientStorage { setViewPreference(name: string, value: string): void; viewPreference(name: string): Found<string>; setUnsentText(field: string, text: string): void; unsentText(field: string): Found<string>; removeUnsentText(field: string): void; clear(): void }` (M4-S3-T07)

**Goal.** After "Sign out", the browser has no value of Mindhead and the window shows the sign-in screen.

**Steps**
1. In `client-storage.ts`, let `clear` delete each key that starts with `view.` or `draft.`, and let each later write of the same object do nothing. A text that waits for its save is thus not written after the sign-out.
2. In `sign-out.ts`, export `signOut`. It calls `clear`, deletes each key that starts with `mindhead.` from the session storage and the local storage, and loads the page again with `env.location.reload()`. The new page has no token, thus it has no connection and shows the sign-in screen.
3. In `shell.tsx`, add the button "Sign out" at the end of the menu of the window, as the last item. It calls `signOut` without a question, because it deletes nothing on the server.
4. Other tabs of the window get the event `storage`. If the key `mindhead.token` or a view preference is deleted by it, do nothing: each tab has its own token in the session storage.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-63: sign out deletes each value in the browser` | `tests/browser/sign-out.test.ts` | The test changes a view preference and types a text without a send. After a click on "Sign out", `localStorage.length` and `sessionStorage.length` are 0, also after 2 seconds of `page.clock`, and the sign-in screen shows. |
| `INS-63: a new sign-in starts with the default values` | same | After a sign-in with a new code, the view preference has its default, and the text field is empty. |

**Acceptance**

```sh
bun test tests/browser/sign-out.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No value of a different program in the storage is deleted.

### M6-S5-T15c Add the demonstration of the sprint

- Size: small
- Depends on: M6-S5-T01b, M6-S5-T04b, M6-S5-T05, M6-S5-T15, M6-S5-T15b
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m6-s5.ts`
- Gives: none
- Uses:
  - `buildProgram` in `scripts/build.ts`: `buildProgram(entry: string, outfile: string, options?: { platform?: string; version?: string }): Promise<number> // the exit code of bun build --compile` (M6-S5-T03)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)

**Goal.** One script shows the deliveries of the sprint with the program file.

**Steps**
1. Create `scripts/dev/demo-m6-s5.ts` with two directories for `MINDHEAD_HOME` `startServe` for the first one, and one workspace of `startScriptedWorkspace`. Each command that asks runs with `runWithAnswer`.
2. STEP 1 starts a copy of `dist/mindhead` with a `PATH` that has only `git` and `ssh`, and prints its version. STEP 2 makes a second program file with `buildProgram` and the version `0.1.99`, starts it with the same directories, and prints the identifier of the container before and after the change.
3. STEP 3 removes the workspace, runs `mindhead backup`, runs `mindhead recover` in the second directory, and prints the saved commit from the mirror there.
4. STEP 4 runs `mindhead backup --move`, prints the refusal `not-owner` of a `mindhead stop`, and runs `mindhead backup --cancel-move` with the answer `no`.
5. STEP 5 runs `mindhead uninstall`, and prints that no object with the label of the workspace is on the host and the path of the saved work.
6. The script prints `STEP <n> OK: <text>` after each step and `M6-S5 DEMO PASSED` as its last line. It removes its directories, also after a failure, and exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun run build
bun scripts/dev/demo-m6-s5.ts
bun run check
```

Expected: exit code 0; five lines `STEP 1 OK` to `STEP 5 OK` and `M6-S5 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script leaves no container, no volume and no directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| INS-1 | The release workflow makes the program file of each platform, and a check lists the files of the release. | M6-S9 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| INS-3 | A person blocks the network of the machine except the route to one host, starts the program file, and starts a workspace on that host. This is a part of the exit demonstration of M6 on a new machine. |
| INS-15 | Before the first release of a main version, no earlier release exists. The fixture of 0.1.0 is the first one. From then on, each release adds its fixture with `bun scripts/make-release-fixture.ts`. |

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/sign-out.test.ts
bun run trace M6-S5
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun run build
bun scripts/dev/demo-m6-s5.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows one container identifier two times. Step 3 shows a commit from the recovered mirror. Step 4 shows a refusal with the machine move as the cause. Step 5 shows the path of the saved work. The last line is `M6-S5 DEMO PASSED`.
