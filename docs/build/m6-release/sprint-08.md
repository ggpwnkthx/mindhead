# M6-S8 Support levels and status page

Milestone: M6 release
Sprint: M6-S8
Depends on: M6-S7
Requirements: PRD 1-6, 21-33, 35-36, 39-47; TST 32-35, 49-50, 65
Specifications: docs/specs/product/definition.md, docs/specs/quality/testing.md
Tasks: 24
New dependencies: none

## Goal

Each harness, engine, platform, browser and git host has one support level in one table, and each client shows the word "experimental" adjacent to each such item.
A status page tells what the product does not do, what the project tested, with which stand-ins and on which date.
Tests show that a person, an agent and an orchestrator can do each use case of Product definition.

## Prerequisites

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
bun run trace THR
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
```

Expected: exit code 0; `true`; `0 requirements without a test`; the browser tests pass.

## Deliveries

- D1: Each item has one support level, and each client shows the word "experimental" adjacent to each such item (PRD-27 to PRD-33, PRD-35, PRD-41, PRD-47) (M6-S8-T01, M6-S8-T02, M6-S8-T02c, M6-S8-T05, M6-S8-T08).
- D2: The platform checks of PRD-21 to PRD-26, PRD-39 and PRD-40 run at the start (M6-S8-T01b, M6-S8-T03, M6-S8-T03b, M6-S8-T04, M6-S8-T06, M6-S8-T08).
- D3: The license and price requirements of PRD-42 to PRD-46 hold in the build tree (M6-S8-T02b, M6-S8-T02c, M6-S8-T07).
- D4: The status page lists what the product does not do, and each test result with its date (TST-32 to TST-35, TST-49, TST-50, TST-65) (M6-S8-T09).
- D5: A test compares the use cases of Product definition with the catalog and the command line, and the use cases run with one client each (PRD-1 to PRD-6, PRD-36) (M6-S8-T10, M6-S8-T11, M6-S8-T11b, M6-S8-T11c, M6-S8-T12, M6-S8-T12b, M6-S8-T13, M6-S8-T13b, M6-S8-T14, M6-S8-T14b).

## Tasks

### M6-S8-T01 Write the table of the support levels

- Size: medium
- Depends on: none
- Implements: PRD-27, PRD-29
- Read: docs/specs/product/definition.md section 4.8 with tables 5 and 6; docs/specs/agents/harnesses.md section 4.2
- Files: create `src/shared/support-levels.ts`; create `src/shared/support-levels.test.ts`; change `src/cli/commands/harness.ts`; create `src/cli/commands/harness-level.test.ts`
- Gives:
  - `SupportLevel` in `src/shared/support-levels.ts`: `type SupportLevel = "supported" | "experimental"`
  - `ItemKind` in `src/shared/support-levels.ts`: `type ItemKind = "controller_platform" | "host_platform" | "engine" | "browser" | "harness" | "git_host"`
  - `LevelTest` in `src/shared/support-levels.ts`: `type LevelTest = "unit-suite" | "e2e-suite" | "deep-examination" | "browser-tests" | "real-model-podman" | "real-model-docker" | "git-host-tests"`
  - `SupportItem` in `src/shared/support-levels.ts`: `type SupportItem = { kind: ItemKind; id: string; name: string; level: SupportLevel; minimum?: string; firstCase: boolean; levelTests: readonly LevelTest[] }`
  - `SUPPORT_ITEMS` in `src/shared/support-levels.ts`: `const SUPPORT_ITEMS: readonly SupportItem[]`
  - `supportLevel` in `src/shared/support-levels.ts`: `supportLevel(kind: ItemKind, id: string): SupportLevel`
  - `levelMark` in `src/shared/support-levels.ts`: `levelMark(kind: ItemKind, id: string): "" | "experimental"`
  - `misplacedLevels` in `src/shared/support-levels.ts`: `misplacedLevels(items: readonly SupportItem[]): string[]`
- Uses:
  - `BUILT_IN_HARNESSES` in `src/controller/harnesses/definitions.ts`: `const BUILT_IN_HARNESSES: BuiltInHarness[]` (M3-S3-T01)
  - `HARNESS_COMMANDS` in `src/cli/commands/harness.ts`: `const HARNESS_COMMANDS: CommandSpec[]` (M3-S6-T15b)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `TestServer` in `src/testing/test-server.ts`: `type TestServer = { address: string; token: string; clock: TestClock; controller: Controller; engine: FakeEngine; call(method: string, params?: object, headers?: object): Promise<{ status: number; body: unknown }>; openEvents(revision?: string | null): Promise<EventsProbe>; stop(): Promise<void> }` (M4-S1-T01c)
  - `writeServerContact` in `src/controller/data-model/server-contact.ts`: `writeServerContact(path: string, contact: ServerContact): Promise<Outcome<true, "not_writable">>` (M3-S1-T02)

**Goal.** One table gives each item exactly one support level, and `mindhead harness` shows the level of each harness.

**Steps**
1. Write `SUPPORT_ITEMS`. An item has `firstCase: true` and the level `supported` only if it is in the column "Item in the first complete case" of table 5. Each other item is `experimental`.
2. Platforms: `linux-x64` (first case, `minimum` `24.04`), `linux-x64-other` and `linux-arm64` for the kinds `controller_platform` and `host_platform`; also `darwin-arm64` and `darwin-x64` for `controller_platform`.
3. Engines: `podman-rootless` (`4.9`) and `docker-rootful` (`27.1`) of the first case; `podman-rootful` (`4.9`), `docker-rootless` (`27.1`) and `podman-macos` (`4.9`). Browsers: `chromium-desktop` of the first case; `firefox`, `safari` and `phone`. Git hosts: `git` and `github` of the first case; `gitlab` and `gitea`.
4. Embed Harnesses as text in the binary. Parse the bullet list after "Mindhead comes with definitions for these harnesses:" in section 4.2. The display name is the bullet text without its final period. Use the lowercased first word as the identifier, or the lowercased second word for a bullet starting with "a ". Only `claude` has `firstCase: true`.
5. Set `levelTests` from table 6: `controller_platform` has `unit-suite` and `e2e-suite`; `host_platform` and `engine` have `e2e-suite` and `deep-examination`; `browser` has `browser-tests`; `harness` has `real-model-podman` and `real-model-docker`; `git_host` has `git-host-tests`.
6. `supportLevel` gives `experimental` for an item that is not in the table. `levelMark` gives the empty text for `supported`. `misplacedLevels` gives `<kind> <id>` for each `supported` item with `firstCase: false`, if an item with `firstCase: true` is `experimental`.
7. In `harness.ts`, add the column `LEVEL` as the last column of the table of `mindhead harness`, with the result of `supportLevel`, and the field `level` of each harness in the JSON output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-27: each item that the product names has exactly one level` | `src/shared/support-levels.test.ts` | Each identifier of `BUILT_IN_HARNESSES` is present in `SUPPORT_ITEMS`. No pair of `kind` and `id` occurs two times. The nine harness rows match the names and identifiers derived from section 4.2, including id `claude` with the level `supported`. |
| `PRD-27: an unknown item is experimental` | same | `supportLevel("harness", "my-own")` gives `experimental`. |
| `PRD-29: no other item is supported before the first complete case` | same | A copy of the table with `github` as `experimental` and `gitlab` as `supported` gives `git_host gitlab`. The real table gives an empty list. |
| `PRD-27: the CLI shows the level of each harness` | `src/cli/commands/harness-level.test.ts` | A test server has a test definition named `scripted`, and `writeServerContact` writes its address and token into the home of `runCli`. In the JSON output of `mindhead harness`, `claude` has `supported` and `scripted` has `experimental`. The text output has the word `experimental` in the row of `scripted` and not in the row of `claude`. |

**Acceptance**

```sh
bun test src/shared/support-levels.test.ts
bun test src/cli/commands/harness-level.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The file has the comment `PRD-27, tables 5 and 6 of Product definition` above the table.

**Out of scope.** The other lists and controls of the clients (T02, T02c). The proof of a level by its tests (T08).

**Common mistakes.** A person can select an unknown Linux distribution or engine mode. Give it the level `experimental`, not an error.

### M6-S8-T01b Take each level and minimum version from the table

- Size: medium
- Depends on: M6-S8-T01
- Implements: PRD-26
- Read: docs/specs/product/definition.md section 4.8 with table 5
- Files: change `src/shared/support-levels.ts`; change `src/controller/hosts/examination.ts`; change `src/controller/diagnostics/host-checks.ts`; change `scripts/platforms.ts`; create `src/controller/hosts/minimum-version.test.ts`
- Gives:
  - `minimumVersion` in `src/shared/support-levels.ts`: `minimumVersion(kind: ItemKind, id: string): string`
  - `MINIMUM_ENGINE_VERSIONS` in `src/controller/hosts/examination.ts`: `const MINIMUM_ENGINE_VERSIONS: { podman: string; docker: string }`
- Uses:
  - `SUPPORT_ITEMS` in `src/shared/support-levels.ts`: `const SUPPORT_ITEMS: readonly SupportItem[]` (M6-S8-T01)
  - `supportLevel` in `src/shared/support-levels.ts`: `supportLevel(kind: ItemKind, id: string): SupportLevel` (M6-S8-T01)
  - `MINIMUM_ENGINE_VERSIONS` in `src/controller/hosts/examination.ts`: `const MINIMUM_ENGINE_VERSIONS = { podman: "4.9", docker: "27.1" }` (M1-S2-T05)
  - `hostChecks` in `src/controller/diagnostics/host-checks.ts`: `hostChecks(reads: HostReads): Check[]` (M6-S4-T01)
  - `PLATFORMS` in `scripts/platforms.ts`: `const PLATFORMS: readonly { name: "linux-x64" | "linux-arm64" | "darwin-x64" | "darwin-arm64"; level: "supported" | "experimental" }[]` (M6-S5-T01)
  - `mayStartOn` in `src/controller/hosts/start-permission.ts`: `mayStartOn(host: HostRecord, status: HostStatus): Outcome<StartWarning[], StartRefusal>` (M1-S2-T12)
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number; load?: HostLoad }` (M1-S2-T11)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)

**Goal.** The levels and the minimum versions are at one place, and an old engine gets no workspace.

**Steps**
1. In `support-levels.ts`, export `minimumVersion`. It gives the field `minimum` of the item. An item without this field, and an unknown item, throw a `Bug`.
2. In `examination.ts`, set `MINIMUM_ENGINE_VERSIONS` to `minimumVersion("engine", "podman-rootless")` and `minimumVersion("engine", "docker-rootful")`.
3. In `host-checks.ts`, use `MINIMUM_ENGINE_VERSIONS` for the check `engine`, and `supportLevel` for the check `support-level`. Remove the numbers and the lists of this file.
4. In `scripts/platforms.ts`, set `level` of each entry to `supportLevel("controller_platform", <name of the entry>)`.
5. In the test, call `mayStartOn` with an `online` status of a host whose other facts permit a start, and change only the engine and its version.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-26: an engine below its minimum version gets no workspace` | `src/controller/hosts/minimum-version.test.ts` | Podman `4.8` and Docker `27.0` give `engine_too_old`. The message has `4.8` and `4.9`, or `27.0` and `27.1`. Podman `4.9` and Docker `27.1` give `success`. |
| `PRD-26: an unknown version refuses the start` | same | A version with `known: false`, and the version text `abc`, give `engine_version_not_known`. |
| `PRD-26: the minimum versions are at one place` | same | A search of the `*.ts` and `*.tsx` files of `src/` without the test files finds the texts `"4.9"`, `"27.1"` and `"24.04"` only in `src/shared/support-levels.ts`. |

**Acceptance**

```sh
bun test src/controller/hosts/minimum-version.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The tests of M1-S2, M3-S14 and M6-S4 still pass without a change.

### M6-S8-T02 Show the level at each selection in the window

- Size: medium
- Depends on: M6-S8-T01
- Implements: PRD-30
- Read: docs/specs/product/definition.md section 4.8
- Files: create `src/window/navigation/item-name.tsx`; change `src/window/navigation/new-agent-page.tsx`; change `src/window/navigation/project-settings.tsx`; change `src/window/navigation/host-settings.tsx`; change `src/window/navigation/login-settings.tsx`; create `src/window/navigation/support-level.test.tsx`
- Gives:
  - `ItemName` in `src/window/navigation/item-name.tsx`: `ItemName(props: { kind: ItemKind; id: string }): ReactNode`
  - `itemLabel` in `src/window/navigation/item-name.tsx`: `itemLabel(kind: ItemKind, id: string): string`
- Uses:
  - `ItemKind` in `src/shared/support-levels.ts`: `type ItemKind = "controller_platform" | "host_platform" | "engine" | "browser" | "harness" | "git_host"` (M6-S8-T01)
  - `SUPPORT_ITEMS` in `src/shared/support-levels.ts`: `const SUPPORT_ITEMS: readonly SupportItem[]` (M6-S8-T01)
  - `levelMark` in `src/shared/support-levels.ts`: `levelMark(kind: ItemKind, id: string): "" | "experimental"` (M6-S8-T01)
  - `NewAgentPage` in `src/window/navigation/new-agent-page.tsx`: `NewAgentPage(props: { item: Record<string, string> }): ReactElement` (M4-S3-T13)
  - `ProjectSettings` in `src/window/navigation/project-settings.tsx`: `ProjectSettings(props: { projectId: string }): ReactElement` (M4-S3-T11c)
  - `HostSettings` in `src/window/navigation/host-settings.tsx`: `HostSettings(): ReactElement` (M4-S3-T12)
  - `LoginSettings` in `src/window/navigation/login-settings.tsx`: `LoginSettings(): ReactElement` (M4-S3-T12b)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person sees the word "experimental" at the place where the person selects an item.

**Steps**
1. In `item-name.tsx`, export `itemLabel`: the `name` of `SUPPORT_ITEMS`, or the identifier for an unknown item, then ` (experimental)` if `levelMark` is not empty. `ItemName` shows this text in a `span`. An `option` of a `select` takes the text of `itemLabel`.
2. Use it for each harness in the field "Harness" of `NewAgentPage` and of `ProjectSettings`.
3. In `HostSettings`, use it for the field "Engine" of the form "Add a host". The choice Podman is `podman-rootless`, and the choice Docker is `docker-rootful`. Below the field, show: `Rootful Podman and rootless Docker are experimental.`
4. In `LoginSettings`, use it for each harness of a login, and for the git host of the field of `git.login`: `github` for the address `github.com`, else `git`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-30: the controls for a harness mark an experimental one` | `src/window/navigation/support-level.test.tsx` | With the harnesses `claude` and `scripted` in the state, the fields "Harness" of the new agent and of the project settings each have one option that contains `experimental`, and it is the option of `scripted`. |
| `PRD-30: the form of a host marks experimental engine modes` | same | The options Podman and Docker have no mark, and the sentence of step 3 is there. |
| `PRD-30: the logins mark an experimental harness` | same | The harness `scripted` of a login has the word, and `claude` does not have it. |

**Acceptance**

```sh
bun test src/window/navigation/support-level.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The mark is text and not only a color, so that a screen reader gets it.

### M6-S8-T02b Show the notice about costs in the window

- Size: medium
- Depends on: M6-S8-T02
- Implements: PRD-46
- Read: docs/specs/product/definition.md section 4.9
- Files: create `src/shared/cost-notice.ts`; change `src/window/navigation/host-settings.tsx`; change `src/window/navigation/login-settings.tsx`; create `src/window/navigation/cost-notice.test.tsx`
- Gives:
  - `CostKind` in `src/shared/cost-notice.ts`: `type CostKind = "model_service" | "git_host" | "remote_host"`
  - `costNotice` in `src/shared/cost-notice.ts`: `costNotice(kind: CostKind, name: string): string`
- Uses:
  - `HostSettings` in `src/window/navigation/host-settings.tsx`: `HostSettings(): ReactElement` (M4-S3-T12)
  - `LoginSettings` in `src/window/navigation/login-settings.tsx`: `LoginSettings(): ReactElement` (M4-S3-T12b)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** The window tells at each selection of a service or a remote host that Mindhead does not include its costs.

**Steps**
1. In `cost-notice.ts`, export `costNotice`. The text for each kind is `<name> can ask for money. Mindhead does not include its costs.`
2. In the form "Add a host" of `HostSettings`, show the notice of the kind `remote_host` with the text of the field "Target" above the button. While the field is empty, the name is `The owner of this host`. The local host has no notice.
3. In `LoginSettings`, show the notice of the kind `model_service` with the name of the provider at each command for a sign-in and at each field for a key or a token. Show the notice of the kind `git_host` with the address at the field of `git.login`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-46: the form of a remote host has the notice` | `src/window/navigation/cost-notice.test.tsx` | With the target `w@h.test`, the form contains `costNotice("remote_host", "w@h.test")`. |
| `PRD-46: the logins have the notice for a provider and a git host` | same | The page contains one notice for the provider `claude` and one for the typed address `git.test`. |

**Acceptance**

```sh
bun test src/window/navigation/cost-notice.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of the notice is in `src/shared/cost-notice.ts` only.

### M6-S8-T02c Show the level and the costs in the commands

- Size: medium
- Depends on: M6-S8-T01, M6-S8-T02b
- Implements: PRD-30, PRD-46
- Read: docs/specs/product/definition.md sections 4.8 and 4.9
- Files: create `src/cli/selection-note.ts`; change `src/cli/commands/project.ts`; change `src/cli/commands/workspaces.ts`; change `src/cli/commands/host.ts`; change `src/cli/commands/login.ts`; create `src/cli/selection-note.test.ts`
- Gives:
  - `experimentalNote` in `src/cli/selection-note.ts`: `experimentalNote(kind: ItemKind, id: string): string | undefined`
- Uses:
  - `ItemKind` in `src/shared/support-levels.ts`: `type ItemKind = "controller_platform" | "host_platform" | "engine" | "browser" | "harness" | "git_host"` (M6-S8-T01)
  - `levelMark` in `src/shared/support-levels.ts`: `levelMark(kind: ItemKind, id: string): "" | "experimental"` (M6-S8-T01)
  - `SUPPORT_ITEMS` in `src/shared/support-levels.ts`: `const SUPPORT_ITEMS: readonly SupportItem[]` (M6-S8-T01)
  - `costNotice` in `src/shared/cost-notice.ts`: `costNotice(kind: CostKind, name: string): string` (M6-S8-T02b)
  - `PROJECT_COMMANDS` in `src/cli/commands/project.ts`: `const PROJECT_COMMANDS: CommandSpec[]` (M3-S2-T07b)
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]` (M3-S2-T08b)
  - `HOST_COMMANDS` in `src/cli/commands/host.ts`: `const HOST_COMMANDS: CommandSpec[]` (M3-S2-T06b)
  - `LOGIN_COMMANDS` in `src/cli/commands/login.ts`: `const LOGIN_COMMANDS: CommandSpec[]` (M3-S7-T13)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)

**Goal.** Each command that selects an item tells its level, and each command that selects a paid service tells about its costs.

**Steps**
1. In `selection-note.ts`, export `experimentalNote`: `<name> is experimental.` if `levelMark` is not empty, else `undefined`. The name is that of `SUPPORT_ITEMS`, or the identifier.
2. Before the call to the server, print this note on standard error for `project add --harness`, `project set --harness` and `new --harness`.
3. After `host add` and `host set --engine`, read the field `rootless` of the host facts of the answer. Print the note for `podman-rootful` or `docker-rootless`. Without this field, print `The mode of the engine is not known yet.`
4. Print `costNotice` on standard error before the first question or call: `host add <SSH target>` with the kind `remote_host`, `login <provider>` with `model_service`, and `login <address>` with `git_host`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-30: a command with an experimental harness prints the note` | `src/cli/selection-note.test.ts` | The commands run with `makeCliBench` and a `RecordingTarget`. `project add`, `project set` and `new` with `--harness scripted` print `Scripted is experimental.` on standard error. With `--harness claude` they print no line with `experimental`. |
| `PRD-30: host add prints the mode of the engine` | same | An answer with Podman and `rootless: false` gives a line with `is experimental.`. With `rootless: true` there is none. |
| `PRD-46: a command prints the notice before its question` | same | `host add w@h.test`, `login claude --key` and `login git.test` print their text of `costNotice` before the first question. With an answer `failure`, the text is before the message of the failure. |

**Acceptance**

```sh
bun test src/cli/selection-note.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Standard output of each command has no new text, also with `--json`.

### M6-S8-T03 Examine the platform of the controller

- Size: medium
- Depends on: M6-S8-T01
- Implements: PRD-24
- Read: docs/specs/product/definition.md section 4.8 with table 5
- Files: create `src/shared/platform-level.ts`; create `src/controller/definition/controller-platform.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/definition/controller-platform.test.ts`
- Gives:
  - `platformItem` in `src/shared/platform-level.ts`: `platformItem(facts: { os?: string; arch?: string }): Found<string>`
  - `engineItem` in `src/shared/platform-level.ts`: `engineItem(facts: { engine?: string; rootless?: boolean }): Found<string>`
  - `readControllerPlatform` in `src/controller/definition/controller-platform.ts`: `readControllerPlatform(source?: { osRelease: string; platform: string; arch: string }): Found<string>`
  - `reportPlatform` in `src/controller/definition/controller-platform.ts`: `reportPlatform(problems: ReturnType<typeof createProblems>, item: Found<string>): void`
- Uses:
  - `SUPPORT_ITEMS` in `src/shared/support-levels.ts`: `const SUPPORT_ITEMS: readonly SupportItem[]` (M6-S8-T01)
  - `supportLevel` in `src/shared/support-levels.ts`: `supportLevel(kind: ItemKind, id: string): SupportLevel` (M6-S8-T01)
  - `createProblems` in `src/controller/diagnostics/problems.ts`: `createProblems(clock: Clock): Problems` (M0-S4-T08)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: ControllerStartOptions & { automatic?: boolean; onMigration?(from: number, to: number): void; migrations?: readonly Migration[] }): Promise<Outcome<Controller, string>> // automatic is true if absent` (M6-S5-T13b)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** At each start, the controller tells the person if the platform of its machine is not `supported`.

**Steps**
1. In `platform-level.ts`, `platformItem` reads `os` in the form `<ID> <VERSION_ID>`, for example `ubuntu 24.04`. `ubuntu` with the version `24.04` or newer on `x64` is `linux-x64`. Another text on `x64` is `linux-x64-other`. `arm64` is `linux-arm64`. If `os` or `arch` is absent, or `arch` is another one, it gives `ABSENT`. Compare the two parts of the version as numbers.
2. `engineItem` gives `podman-rootless`, `podman-rootful`, `docker-rootful` or `docker-rootless`. Without `engine` or `rootless` it gives `ABSENT`.
3. `readControllerPlatform` reads `/etc/os-release`, `process.platform` and `process.arch`, or `source`. `os` is `ID` and `VERSION_ID` of the file without quotation marks, with one space. For `darwin` it gives `darwin-<arch>`. If the file is not readable, it gives `linux-x64-other` or `linux-arm64`.
4. `reportPlatform` calls `raise` with the key `controller-platform` and the code `function-not-available` if `supportLevel("controller_platform", <item>)` is not `supported`. `<name>` is the `name` of the item in `SUPPORT_ITEMS`. `ABSENT` counts as not supported, with the name `not known`.
5. `what` is `The machine of Mindhead is an experimental platform: <name>.` `cause` is `The project did not test this release on it.` `next` is `Read docs/status.md.`
6. In `startController`, call the two functions after `createProblems`. The list `problems` of the state object `server` (M4-S1) and the output of `mindhead serve` then have the problem.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-24: an experimental platform is told at each start` | `src/controller/definition/controller-platform.test.ts` | Two times, make `createProblems(systemClock)` and call `reportPlatform` with `readControllerPlatform({ osRelease: "ID=fedora\nVERSION_ID=42\n", platform: "linux", arch: "x64" })`. Each time gives one problem with the key `controller-platform` and `Other Linux distribution` in `what`. |
| `PRD-24: a supported platform gives no problem` | same | `ubuntu 24.04` and `ubuntu 26.04` on `x64` give no problem. `ubuntu 22.04` gives one. |
| `PRD-24: the state has the problem` | same | The list `problems` of the state object `server` of a test server has an entry with the identifier `controller-platform` after `reportPlatform` with `controller.problems` of this server and `linux-arm64`. |
| `PRD-24: a platform without a readable file is experimental` | same | `readControllerPlatform` with an empty `osRelease` gives `linux-x64-other`. |

**Acceptance**

```sh
bun test src/controller/definition/controller-platform.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The controller starts on each platform. The problem stops nothing.

### M6-S8-T03b Show the level of each host

- Size: medium
- Depends on: M6-S8-T02, M6-S8-T02c, M6-S8-T03
- Implements: PRD-25
- Read: docs/specs/product/definition.md section 4.8 with table 5
- Files: change `src/cli/commands/status.ts`; change `src/cli/commands/host.ts`; change `src/window/navigation/host-settings.tsx`; create `src/cli/commands/host-level.test.ts`; create `src/window/navigation/host-level.test.tsx`
- Gives: none
- Uses:
  - `platformItem` in `src/shared/platform-level.ts`: `platformItem(facts: { os?: string; arch?: string }): Found<string>` (M6-S8-T03)
  - `engineItem` in `src/shared/platform-level.ts`: `engineItem(facts: { engine?: string; rootless?: boolean }): Found<string>` (M6-S8-T03)
  - `supportLevel` in `src/shared/support-levels.ts`: `supportLevel(kind: ItemKind, id: string): SupportLevel` (M6-S8-T01)
  - `ItemName` in `src/window/navigation/item-name.tsx`: `ItemName(props: { kind: ItemKind; id: string }): ReactNode` (M6-S8-T02)
  - `STATUS_COMMANDS` in `src/cli/commands/status.ts`: `const STATUS_COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `HOST_COMMANDS` in `src/cli/commands/host.ts`: `const HOST_COMMANDS: CommandSpec[]` (M3-S2-T06b)
  - `HostSettings` in `src/window/navigation/host-settings.tsx`: `HostSettings(): ReactElement` (M4-S3-T12)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `ApiHostFacts` in `src/shared/api/types.ts`: `type ApiHostFacts = z.infer<typeof hostFactsSchema>` (M4-S1-T06b)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)

**Goal.** Each client shows the support level of the platform and of the engine of each host.

**Steps**
1. In `status.ts`, add the columns `PLATFORM` and `ENGINE` to the table of the hosts. Each one has the name of the item and `(supported)` or `(experimental)`. Make the item with `platformItem` and `engineItem` from the field `facts` (`ApiHostFacts`) of the host. `ABSENT` gives `not known`.
2. In the JSON output of `status`, add `platformLevel` and `engineLevel` to each host, with `supported`, `experimental` or `not known`.
3. In `host.ts`, print the same two values after `host add`.
4. In `host-settings.tsx`, show `ItemName` with the kind `host_platform` and `ItemName` with the kind `engine` in the row of each host, or `not known`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-25: status shows the two levels of each host` | `src/cli/commands/host-level.test.ts` | The `RecordingTarget` of `makeCliBench` answers `state` with a host. A host with `os` `ubuntu 24.04`, `arch` `x64` and rootful Podman has `supported` and `experimental`. The same host with rootless Podman has `supported` two times. |
| `PRD-25: host add prints the two levels` | same | The output of `host add` has the same two words as `status` for this host. |
| `PRD-25: the window shows the two levels of a host` | `src/window/navigation/host-level.test.tsx` | The row of a host with `fedora 42` contains `experimental`. The row of a host without `facts` contains `not known` two times and not `supported`. |

**Acceptance**

```sh
bun test src/cli/commands/host-level.test.ts
bun test src/window/navigation/host-level.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No client shows a level for a fact that is not known.

### M6-S8-T04 Tell the person about an unsupported browser

- Size: medium
- Depends on: M6-S8-T01
- Implements: PRD-23, PRD-39
- Read: docs/specs/product/definition.md section 4.8 (table 5, row Browser)
- Files: create `src/shared/browser-level.ts`; change `src/window/client-state/environment.ts`; create `src/window/navigation/browser-message.tsx`; change `src/window/navigation/shell.tsx`; change `src/testing/page.tsx`; create `src/shared/browser-level.test.ts`; create `tests/browser/browser-level.test.ts`
- Gives:
  - `BrowserFacts` in `src/shared/browser-level.ts`: `type BrowserFacts = { brands: readonly { brand: string; version: string }[]; mobile: boolean }`
  - `BROWSER_MAIN_VERSIONS` in `src/shared/browser-level.ts`: `const BROWSER_MAIN_VERSIONS: readonly [number, number]`
  - `browserLevel` in `src/shared/browser-level.ts`: `browserLevel(facts: BrowserFacts | undefined): SupportLevel`
  - `BrowserMessage` in `src/window/navigation/browser-message.tsx`: `BrowserMessage(props: { env: WindowEnvironment }): ReactNode`
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment extends FrameParts { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document; browser(): BrowserFacts | undefined }`
- Uses:
  - `SupportLevel` in `src/shared/support-levels.ts`: `type SupportLevel = "supported" | "experimental"` (M6-S8-T01)
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment extends FrameParts { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }` (M4-S5-T05)
  - `signIn` in `src/window/client-state/environment.ts`: `signIn(env: WindowEnvironment, code: string): Promise<Outcome<true, "code_refused" | "refused">>` (M4-S2-T03)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)
  - `testEnvironment` in `src/testing/page.tsx`: `testEnvironment(overrides?: Partial<WindowEnvironment>): WindowEnvironment` (M4-S2-T03)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** After each sign-in in a browser without the level `supported`, the window tells this fact.

**Steps**
1. In `browser-level.ts`, set `BROWSER_MAIN_VERSIONS` to the main version of the browser that `bun run test:browser` uses and the one before it. The comment says: `M6-S9 sets the two newest versions before each release.`
2. `browserLevel` gives `supported` for a brand `Chromium` with the smaller of the two versions or a newer one, and `mobile: false`. `undefined` gives `experimental`.
3. In `environment.ts`, add `browser(): BrowserFacts | undefined` to `WindowEnvironment`. It reads `navigator.userAgentData`. In `testEnvironment` of `src/testing/page.tsx`, it gives a supported browser.
4. In `signIn`, write `1` to the session storage with the key `mindhead.newSignIn` after each success.
5. `BrowserMessage` shows its text if this key is there and the level is `experimental`: `This browser is experimental. Mindhead is tested with <versions> of the Chromium engine on a desktop.` The button "Close" removes the key. Put it into `Shell` above the contents of the page.
6. In the browser test, set the brands and `mobile` with the protocol command `Emulation.setUserAgentOverride` and its field `userAgentMetadata`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-39: only a desktop Chromium of a permitted version is supported` | `src/shared/browser-level.test.ts` | The two versions and a newer one give `supported`. The version below them, `mobile: true`, an empty list of brands and `undefined` give `experimental`. |
| `PRD-23 PRD-39: a supported browser gets no message` | `tests/browser/browser-level.test.ts` | With the newer version, the page after the sign-in has its main heading and no text `This browser is experimental`. |
| `PRD-39: the message comes after each sign-in` | same | With an older version, and with `mobile: true`, the message is there after the first sign-in. After "Close" it is absent, also after a reload. After a second sign-in it is there. |

**Acceptance**

```sh
bun test src/shared/browser-level.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/browser-level.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The message does not prevent the use of the window.

### M6-S8-T05 Use a supported harness by default

- Size: medium
- Depends on: M6-S8-T01
- Implements: PRD-31, PRD-32
- Read: docs/specs/product/definition.md section 4.8; docs/specs/controller/projects.md section 4.2 (table 1, row Harness)
- Files: create `src/controller/definition/harness-permission.ts`; change `src/controller/supervision/plan.ts`; change `src/controller/supervision/task-queue.ts`; create `src/controller/definition/harness-permission.test.ts`; change `src/shared/records/tasks.ts`
- Gives:
  - `acceptTaskHarness` in `src/controller/definition/harness-permission.ts`: `acceptTaskHarness(harness: string, permitted: readonly string[]): Outcome<true, "experimental_not_permitted">`
  - `TaskHold` in `src/shared/records/tasks.ts`: `type TaskHold = { cause: "start_failed" | "start_limit" | "host_full" | "host_not_known" | "removal" | "host_lost" | "experimental_not_permitted"; text: string; at: number }`
- Uses:
  - `supportLevel` in `src/shared/support-levels.ts`: `supportLevel(kind: ItemKind, id: string): SupportLevel` (M6-S8-T01)
  - `planTask` in `src/controller/supervision/plan.ts`: `planTask(ctx: AgentCommandContext, caller: AgentCaller, params: PlanInput): Promise<Outcome<{ name: string; state: "starts" | "waits"; reason?: string; usage?: string[]; secretsNotSent?: string[] }>>` (M5-S12-T03)
  - `readCrew` in `src/controller/supervision/crew.ts`: `readCrew(ctx: AgentCommandContext, projectId: string): Crew` (M5-S2-T04)
  - `runTaskQueue` in `src/controller/supervision/task-queue.ts`: `runTaskQueue(ctx: AgentCommandContext, projectId: string): Promise<void>` (M5-S2-T02)
  - `PROJECT_SETTINGS` in `src/shared/project-settings.ts`: `const PROJECT_SETTINGS: readonly ProjectSetting[]` (M1-S5-T05)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(options?: { realSkills?: boolean }): Promise<AgentBench>` (M5-S8-T13)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)

**Goal.** A new project uses a `supported` harness, and an orchestrator gets an `experimental` one only with the permission of the person.

**Steps**
1. `acceptTaskHarness` gives `failure("experimental_not_permitted", ...)` for a harness with the level `experimental` that is not in `permitted`. Each other harness gives `success`. `permitted` is the field `harnesses` of `readCrew`: the harness that the person set for the project, and those of `mindhead orchestrate --agents`.
2. The message is `<harness> is experimental, and the person did not permit it. You can use: <list>. A person permits it with: mindhead orchestrate --agents <harnesses>`
3. In `planTask`, call it before the check of the crew that refuses other harnesses.
4. In `runTaskQueue`, call it again immediately before the start of the workspace of a task. A refusal holds the task with a `TaskHold` of the new cause `experimental_not_permitted`, and `mindhead tasks` shows this cause.
5. A direct start by a person (`workspace.create`) does not call this function.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-31: the default harness of a new project is supported` | `src/controller/definition/harness-permission.test.ts` | The entry of `PROJECT_SETTINGS` with the option `--harness` has the default `claude`, and its `supportLevel` is `supported`. |
| `PRD-32: an orchestrator cannot select an experimental harness by itself` | same | With `harnesses: ["claude"]`, `runInProcess("lead-shop", ["spawn", "--harness", "scripted", "x"])` ends with 1, prints `scripted is experimental, and the person did not permit it. You can use: claude. A person permits it with: mindhead orchestrate --agents claude,scripted`, and makes no task record. With `harnesses: ["claude", "scripted"]`, the task gets its workspace. |
| `PRD-32: a removed permission holds a task that waits` | same | A planned task with `scripted` whose permission the person removes makes no call of `start` and has the cause `experimental_not_permitted`. |

**Acceptance**

```sh
bun test src/controller/definition/harness-permission.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The tests of M5-S2 with the harness `scripted` still pass: each one has `scripted` as the harness of its project.

### M6-S8-T06 Show the text of Mindhead in English

- Size: small
- Depends on: M6-S8-T02c, M6-S8-T04
- Implements: PRD-40
- Read: docs/specs/product/definition.md section 4.6
- Files: create `src/cli/english.test.ts`; create `tests/browser/english.test.ts`
- Gives: none
- Uses:
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `PAGES` in `src/window/navigation/addresses.ts`: `const PAGES: readonly string[]` (M4-S3-T01)

**Goal.** Tests show that the language of the operating system and of the browser has no effect on the text of Mindhead.

**Steps**
1. In `english.test.ts`, run `mindhead <path> --help` for each entry of `COMMANDS`, and `mindhead status --froce`, with the environment `LANG=de_DE.UTF-8` and `LC_ALL=de_DE.UTF-8`, and then with `C`.
2. In the same file, search the `*.ts` and `*.tsx` files of `src/` without the test files for `toLocaleString(`, `toLocaleDateString(`, `toLocaleTimeString(`, `toLocaleLowerCase(`, `localeCompare(` and `Intl.<name>(`. Each one must have the text `"en"` as its language. The one exception is `Intl.DateTimeFormat().resolvedOptions().timeZone`.
3. In the browser test, open the window two times on one test server with the option `language` of `BrowserTarget.open`: `de` and `en`. Open `#/<page>` for each entry of `PAGES`, and read `document.body.innerText` and the attribute `lang` of the document.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-40: the CLI has the same text in each language of the system` | `src/cli/english.test.ts` | The outputs of the two environments are equal for each command and for the failure. |
| `PRD-40: no code uses the language of the system for a text` | same | The search of step 2 gives an empty list. |
| `PRD-40: the window has the same text in each language of the browser` | `tests/browser/english.test.ts` | For each page, the two texts are equal after the removal of each number, and `lang` is `en`. |

**Acceptance**

```sh
bun test src/cli/english.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/english.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the file and the line of the text. This card changes no product file.

### M6-S8-T07 Examine the license of each external part

- Size: medium
- Depends on: M6-S8-T02b
- Implements: PRD-42, PRD-43, PRD-44, PRD-45
- Read: docs/specs/product/definition.md section 4.9
- Files: create `LICENSE`; change `package.json`; create `scripts/external-parts.json`; create `scripts/licenses.ts`; create `scripts/licenses.test.ts`
- Gives:
  - `LICENSE`: `the text of the MIT license`
  - `scripts/licenses.ts`: `bun scripts/licenses.ts [--release]`
  - `scripts/external-parts.json`: `the list of ExternalPart that a person maintains`
  - `ExternalPart` in `scripts/licenses.ts`: `type ExternalPart = { name: string; version: string; maker: string; license: string; terms: string; examined: string | null; group: "release" | "image_build" }`
  - `RELEASE_LICENSES` in `scripts/licenses.ts`: `const RELEASE_LICENSES: readonly string[]`
  - `readParts` in `scripts/licenses.ts`: `readParts(root: string): Promise<Outcome<ExternalPart[], "unknown_license" | "bad_file">>`
  - `licenseProblems` in `scripts/licenses.ts`: `licenseProblems(parts: readonly ExternalPart[], options: { release: boolean }): string[]`
- Uses:
  - `costNotice` in `src/shared/cost-notice.ts`: `costNotice(kind: CostKind, name: string): string` (M6-S8-T02b)
  - `PINS` in `src/controller/images/pins.ts`: `const PINS: Pins` (M1-S3-T02)
  - `BUILT_IN_HARNESSES` in `src/controller/harnesses/definitions.ts`: `const BUILT_IN_HARNESSES: BuiltInHarness[]` (M3-S3-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** The build tree has the MIT license, and a command shows that the license of each external part permits its use.

**Steps**
1. Create `LICENSE` with the text of the MIT license and the line `Copyright (c) <year of this commit> The Mindhead project`. Set `"license": "MIT"` in the package file.
2. Create `external-parts.json`: a list of `ExternalPart` for each part that is no package of the program file. `Bun` has the group `release`. The group `image_build` has `Ubuntu`, `Node.js`, `npm`, and one entry for each field `npm` of `BUILT_IN_HARNESSES`. `terms` is an `https` address of the maker. `examined` is `null` until a person writes the date.
3. `readParts` joins these entries with the packages of `dependencies` of the package file and, one after the other, of their own `dependencies`, from `node_modules/<name>/package.json`. A package without the field `license` gives `unknown_license` with its name.
4. `RELEASE_LICENSES` is `MIT`, `ISC`, `BSD-2-Clause`, `BSD-3-Clause`, `Apache-2.0`, `0BSD`, `Unlicense`, `CC0-1.0`, `Zlib` and `BlueOak-1.0.0`.
5. `licenseProblems` gives one text for each part of the group `release` with a different license, and for each part of the group `image_build` with an empty `license` or `terms`. With `release: true`, also for each part of `image_build` with `examined: null`.
6. The main part prints `<group>  <name>  <version>  <license>` for each part, each problem, and `<n> problems`. It exits with 1 if `n` is above 0. The option `--release` sets `release: true`.
7. Add ` && bun scripts/licenses.ts` to the end of the script `lint` of the package file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-42: the build tree has the MIT license` | `scripts/licenses.test.ts` | `LICENSE` starts with `MIT License` and has the paragraph that starts with `Permission is hereby granted, free of charge`. The field `license` of the package file is `MIT`. |
| `PRD-44: a part with a license outside the list stops the check` | same | In a temporary root, a package with `GPL-3.0` gives one problem with its name and the exit code 1. The real tree gives none. |
| `PRD-45: a download without examined terms stops the release check` | same | An entry of `image_build` with `terms` `""` gives a problem. One with `examined: null` gives a problem only with `release: true`. Each name of `PINS.packages` and each field `npm` of `BUILT_IN_HARNESSES` has an entry. |
| `PRD-43: no client asks for a payment or a license key` | same | The files of `src/cli/` and `src/window/` without the test files have no match for `/license key|credit card|donat|subscri(be|ption) to Mindhead|buy Mindhead/i`. |

**Acceptance**

```sh
bun test scripts/licenses.test.ts
bun scripts/licenses.ts
bun run check
```

Expected: `4 pass`, `0 fail`; the last line `0 problems`; exit code 0.

**Done when**
- [ ] Only a person writes a date into `examined`. Each entry of this card has `null`.

**Out of scope.** The license notice of a release and the stop of its build (M6-S9).

**Common mistakes.** If a package has no field `license`, do not guess it from its text. Write a question.

### M6-S8-T08 Compare each level with its test results

- Size: medium
- Depends on: M6-S8-T01
- Implements: PRD-21, PRD-22, PRD-28, PRD-33, PRD-35, PRD-41, PRD-47
- Read: docs/specs/product/definition.md section 4.8 with table 6
- Files: create `scripts/release/level-results.ts`; create `scripts/release/level-results.test.ts`; create `docs/release/records/README.md`
- Gives:
  - `levelResultSchema` in `scripts/release/level-results.ts`: `const levelResultSchema: z.ZodType<LevelResult>`
  - `LevelResult` in `scripts/release/level-results.ts`: `type LevelResult = { kind: ItemKind; item: string; test: LevelTest; result: "pass" | "fail"; date: string; version: string; revision: string; standIns: string[]; person?: string; service?: string; accountOwner?: "project owner" }`
  - `readResults` in `scripts/release/level-results.ts`: `readResults(root: string, version: string): Promise<Outcome<LevelResult[], "bad_record">>`
  - `missingResults` in `scripts/release/level-results.ts`: `missingResults(items: readonly SupportItem[], results: readonly LevelResult[], version: string, revision: string): string[]`
  - `renderLevels` in `scripts/release/level-results.ts`: `renderLevels(items: readonly SupportItem[], results: readonly LevelResult[]): string[]`
- Uses:
  - `SUPPORT_ITEMS` in `src/shared/support-levels.ts`: `const SUPPORT_ITEMS: readonly SupportItem[]` (M6-S8-T01)
  - `SupportItem` in `src/shared/support-levels.ts`: `type SupportItem = { kind: ItemKind; id: string; name: string; level: SupportLevel; minimum?: string; firstCase: boolean; levelTests: readonly LevelTest[] }` (M6-S8-T01)
  - `ItemKind` in `src/shared/support-levels.ts`: `type ItemKind = "controller_platform" | "host_platform" | "engine" | "browser" | "harness" | "git_host"` (M6-S8-T01)
  - `LevelTest` in `src/shared/support-levels.ts`: `type LevelTest = "unit-suite" | "e2e-suite" | "deep-examination" | "browser-tests" | "real-model-podman" | "real-model-docker" | "git-host-tests"` (M6-S8-T01)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** A command tells for each `supported` item which level tests have a pass for this version and which are absent.

**Steps**
1. Write the strict schema. `date` has the form `YYYY-MM-DD`, and `revision` has 40 hexadecimal digits.
2. `readResults` reads the files `docs/release/records/<version>/level-*.json` below `root`. An absent directory gives an empty list. A file that does not agree gives `failure("bad_record", <file name and cause>)`.
3. `missingResults` examines each `supported` item and each entry of its `levelTests`. Without a `pass` for this version and revision it gives `<kind> <item> <test>: no pass for <version>`.
4. A `pass` of `real-model-podman`, `real-model-docker` and `git-host-tests` counts only with an empty `standIns` and with `person`, `service` and `accountOwner`. Otherwise the text is `<kind> <item> <test>: the record needs a real service, a person and an account of the project owner`.
5. `renderLevels` gives one line for each item: `<kind>  <name>  <level>`, then for each level test `<test>: <date> <result>` of the newest record, or `<test>: no result`.
6. The main part prints these lines. With `--release <revision>` it then prints `missingResults` and exits with 1 if there is one. `--root <directory>` replaces the build tree.
7. In `docs/release/records/README.md`, give the name and the form of a record with one example that has the version `0.0.0`, and the sentence `A person or the release workflow writes a record. A test never does.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-28: a supported item without a passed level test is refused` | `scripts/release/level-results.test.ts` | With one absent result, one `fail` and one result of a different version, the command prints three texts and exits with 1. With all results it exits with 0. |
| `PRD-21 PRD-22: each supported platform and engine needs its suites` | same | Without a record, the texts for `controller_platform linux-x64` have `unit-suite` and `e2e-suite`. Those for `host_platform linux-x64`, `engine podman-rootless` and `engine docker-rootful` have `e2e-suite` and `deep-examination`. |
| `PRD-33 PRD-47: the real-model test needs a real service and an account of the project owner` | same | A record with `standIns: ["scripted-harness"]`, and one without `accountOwner`, give the text of step 4. |
| `PRD-41: a test by hand has its person and the revision` | same | A record without `person` gives the text of step 4. A record with a different revision gives the text of step 3. |
| `PRD-35: each item has its level, a date and a result or no result` | same | `renderLevels` gives 30 lines. With one record, its line has `2026-01-31 pass`, and each other level test has `no result`. |

**Acceptance**

```sh
bun test scripts/release/level-results.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `docs/release/records/` contains only `README.md`.

**Common mistakes.** Never write a pass into a record to make the command exit with 0. Before the first release, `no result` is correct.

### M6-S8-T09 Write the status page from the records

- Size: medium
- Depends on: M6-S8-T08
- Implements: TST-32, TST-33, TST-34, TST-35, TST-49, TST-50, TST-65
- Secondary: PRF-4
- Read: docs/specs/quality/testing.md section 4 "The status page"; docs/specs/product/definition.md section 4.6
- Files: create `scripts/status-page.ts`; create `docs/status-text.json`; create `docs/status.md`; create `scripts/status-page.test.ts`
- Gives:
  - `StatusInput` in `scripts/status-page.ts`: `type StatusInput = { text: StatusText; results: LevelResult[]; limits: MeasurementRecord[]; standIns: { file: string; replaces: string }[]; version: string }`
  - `StatusText` in `scripts/status-page.ts`: `type StatusText = { absentFunctions: { text: string; names: string[] }[]; notTried: string[] }`
  - `renderStatusPage` in `scripts/status-page.ts`: `renderStatusPage(input: StatusInput): Outcome<string, "function_exists">`
- Uses:
  - `LevelResult` in `scripts/release/level-results.ts`: `type LevelResult = { kind: ItemKind; item: string; test: LevelTest; result: "pass" | "fail"; date: string; version: string; revision: string; standIns: string[]; person?: string; service?: string; accountOwner?: "project owner" }` (M6-S8-T08)
  - `readResults` in `scripts/release/level-results.ts`: `readResults(root: string, version: string): Promise<Outcome<LevelResult[], "bad_record">>` (M6-S8-T08)
  - `renderLevels` in `scripts/release/level-results.ts`: `renderLevels(items: readonly SupportItem[], results: readonly LevelResult[]): string[]` (M6-S8-T08)
  - `SUPPORT_ITEMS` in `src/shared/support-levels.ts`: `const SUPPORT_ITEMS: readonly SupportItem[]` (M6-S8-T01)
  - `MeasurementRecord` in `src/testing/measurement.ts`: `type MeasurementRecord = { limit: LimitId; case: string; value: number; limitValue: number; permitted: number; unit: string; version: string; revision: string; at: string; machine: Machine; complete: boolean; verdict: "pass" | "fail" }` (M6-S6-T01)
  - `readRecords` in `scripts/perf-report.ts`: `readRecords(directory: string): Promise<Outcome<MeasurementRecord[], "bad_record" | "not_readable">>` (M6-S6-T15)
  - `newestValues` in `scripts/perf-report.ts`: `newestValues(records: readonly MeasurementRecord[]): { limit: LimitId; value: Found<MeasurementRecord> }[]` (M6-S6-T15)
  - `renderLimitTable` in `scripts/perf-report.ts`: `renderLimitTable(values: { limit: LimitId; value: Found<MeasurementRecord> }[]): string` (M6-S6-T15)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** One command writes the status page from records and a small text file, so that the page cannot disagree with them.

**Steps**
1. In `docs/status-text.json`, `absentFunctions` has each of the 15 items of section 4.6 of Product definition with its text, and in `names` the server method or command that would give it, for example `person.add` for accounts, or an empty list. `notTried` has `Real model services other than those with a result` and `Real serial boards`.
2. `renderStatusPage` gives the first line `<!-- bun scripts/status-page.ts writes this file. -->` and these parts in sequence: `What Mindhead does not do`, `Support levels`, `End-to-end tests`, `Real-model tests`, `Measured limits`, `Stand-ins`, `What the project did not try`. A name of `names` that is in `METHODS` or is a path of `COMMANDS` gives `function_exists`.
3. `Support levels` has the lines of `renderLevels`. `End-to-end tests` has one row for each record of `e2e-suite` with item, minimum version, date, result and stand-ins. `Real-model tests` has one row for each harness with the date and the result of its newest record, or `no result`.
4. `Measured limits` has `renderLimitTable(newestValues(limits))`, with the records that `readRecords` gives for `docs/release/records/<version>`. The reason `not_readable` gives an empty list.
5. `Stand-ins` has one row for each file of the table of `docs/build/conventions.md` section 6.5: write this table as the constant `STAND_INS` in the program. A result whose record has `standIns` shows ` (with <stand-ins>)` after it.
6. `What the project did not try` has `notTried` and the name of each `experimental` item without a record.
7. The main part reads the inputs for `PRODUCT_VERSION` and writes the status page. With `--check` it writes nothing and exits with 1 if the file is different.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-32: the page lists what the product does not do` | `scripts/status-page.test.ts` | The number of `absentFunctions` is the number of items in the list of section 4.6 of `docs/specs/product/definition.md`, and each text is in the page. |
| `TST-50: the page has no function that the product has` | same | An entry with the name `state`, and one with the name `status`, each give `function_exists`. The real text file gives `success`. |
| `TST-33 TST-49: each result has a system, an engine and a date` | same | Two records of `e2e-suite` give two rows with `Ubuntu 24.04` or `Podman`, and with their dates. |
| `TST-65 PRF-4: the real-model test and the limits have their newest result` | same | Of two records of `claude`, the row has the newer date. The part `Measured limits` has 17 rows. |
| `TST-34: a result with a stand-in shows it` | same | A record with `standIns: ["scripted-harness"]` gives a row with `(with scripted-harness)`. |
| `TST-35: the page lists what the project did not try` | same | Take the first experimental harness in `SUPPORT_ITEMS` and omit its record. That item’s display name and `Firefox` appear in the last part. |
| `TST-49: the page in the build tree agrees with the records` | same | `bun scripts/status-page.ts --check` exits with 0. After one more character in a copy of the file, it exits with 1. |

**Acceptance**

```sh
bun scripts/status-page.ts
bun test scripts/status-page.test.ts
bun run check
```

Expected: exit code 0; `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A value without a record says `no result` or `not measured`, never a number.

### M6-S8-T10 Compare the use cases with the catalog

- Size: medium
- Depends on: none
- Implements: PRD-1, PRD-36
- Read: docs/specs/product/definition.md sections 4.4, 4.5 and 4.10 with tables 2, 3 and 7
- Files: create `src/testing/use-cases.ts`; create `src/testing/use-cases.test.ts`
- Gives:
  - `UseCase` in `src/testing/use-cases.ts`: `type UseCase = { number: string; clients: readonly ("W" | "C")[]; commands: readonly string[]; methods: readonly string[]; page: string | null; agentCommands: readonly string[] }`
  - `USE_CASES` in `src/testing/use-cases.ts`: `const USE_CASES: readonly UseCase[]`
- Uses:
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `AGENT_COMMANDS` in `src/shared/agent-command-table.ts`: `const AGENT_COMMANDS: readonly AgentCommandRow[]` (M5-S1-T03)
  - `parseAddress` in `src/window/navigation/addresses.ts`: `parseAddress(hash: string): Address` (M4-S3-T01)

**Goal.** One table connects each use case with its commands, its server methods and its page, and a test compares it with the specification and the product.

**Steps**
1. Write one entry for each of UC-1 to UC-25, AC-1 to AC-5 and OC-1 to OC-5. `clients` is the last column of table 2. Steps 2 to 6 give `commands` / `methods` / `page`, with `x` for an identifier.
2. UC-1 `serve`, `doctor` / `host.probe` / none. UC-2 `project add` / `project.add` / `#/projects`. UC-3 `new` / `workspace.create` / `#/new`. UC-4 `new`, `ls` / `workspace.create` / `#/agents`. UC-5 `read`, `say` / `agent.read`, `agent.say` / `#/agents/x/chat`. UC-6 `inbox`, `answer`, `approve` / `inbox.answer`, `inbox.publish` / `#/inbox`.
3. UC-7 `diff`, `test`, `note send` / `repo.diff`, `tests.run`, `note.send` / `#/agents/x/changes`. UC-8 `ports`, `forward` / `port.open`, `preview.open` / `#/agents/x/preview`. UC-9 `publish`, `approve` / `workspace.publish`, `inbox.publish` / `#/agents/x/changes`. UC-10 `host add` / `host.add` / `#/settings/hosts`. UC-11 `login` / `login.open`, `login.token` / `#/settings/logins`.
4. UC-12 `project set` / `project.update` / `#/projects/x/settings`. UC-13 `project set`, `allow`, `blocked` / `project.update`, `workspace.allow`, `workspace.blocked` / `#/projects/x/settings`. UC-14 `orchestrate`, `tasks` / `orchestrator.begin` / `#/projects/x/board`. UC-15 none / `workspace.create`, `repo.diff` / `#/projects/x/compare`. UC-16 `ls` / `state` / `#/overview`.
5. UC-17 `takeover` / `workspace.takeover` / `#/agents`. UC-18 `stop`, `rm`, `removed` / `workspace.stop`, `workspace.remove`, `removal.list` / `#/agents`. UC-19 `skill add`, `template put`, `command put` / `skill.put`, `template.put`, `command.put` / `#/settings/skills`. UC-20 `devices`, `device share` / `device.share` / `#/agents/x/environment`.
6. UC-21 none / `state` / `#/overview`. UC-22 `doctor`, `logs`, `report-fault` / `host.probe`, `log.read` / `#/settings/hosts`. UC-23 `backup`, `recover`, `uninstall` / `backup.create` / none. UC-24 `usage` / `usage.refresh` / `#/usage`. UC-25 `search` / `search` / `#/search`.
7. The field `agentCommands`: AC-1 `ask`; AC-2 `report`; AC-3 `publish`; AC-4 `spawn`; AC-5 none; OC-1 `guide`, `spawn`; OC-2 `inbox`, `status`; OC-3 `spawn`; OC-4 `accept`; OC-5 `status`. These ten entries have empty lists and `null` in the other fields.
8. In the test, read tables 2, 3 and 7 from `docs/specs/product/definition.md`. The title of a specification is the first line of its file below `docs/specs/`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-1: each use case has a client, a command or page, and a method` | `src/testing/use-cases.test.ts` | The numbers and the marks are those of tables 2 and 3. An entry with `C` has a command, an entry with `W` a page, and each UC entry a method. |
| `PRD-1: each command, method and page exists` | same | Each command is a path of `COMMANDS`, each method is in `METHODS`, each agent command is in `AGENT_COMMANDS`, and `parseAddress` of each page does not give `unknown`. |
| `PRD-36: table 7 has a specification with requirements for each use case` | same | Each number of tables 2 and 3 is in table 7. Each specification of table 7 is the title of a file that has at least one line that starts with `- **` and an identifier. |

**Acceptance**

```sh
bun test src/testing/use-cases.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `USE_CASES` has 35 entries.

**Common mistakes.** If a command, a method or a page of steps 2 to 7 is absent in the product, do not change the table. Write a question.

### M6-S8-T11 Do the first use cases with the CLI

- Size: small
- Depends on: M6-S8-T10
- Implements: PRD-3
- Read: docs/specs/product/definition.md section 4.4 with table 2 (UC-1 to UC-4, UC-11)
- Files: create `src/testing/use-case-run.ts`; create `tests/e2e/use-cases-cli-work.test.ts`
- Gives:
  - `runUseCaseCommand` in `src/testing/use-case-run.ts`: `runUseCaseCommand(home: string, args: string[], stdin?: string): Promise<{ exitCode: number; json: unknown; stderr: string }>`
  - `waitForAgent` in `src/testing/use-case-run.ts`: `waitForAgent(home: string, name: string, until: (workspace: Workspace) => boolean): Promise<Outcome<Workspace, "not_seen">>`
  - `testProject` in `src/testing/use-case-run.ts`: `testProject(target: E2eTarget, name: string): Promise<{ origin: string; name: string }>`
- Uses:
  - `USE_CASES` in `src/testing/use-cases.ts`: `const USE_CASES: readonly UseCase[]` (M6-S8-T10)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)

**Goal.** A person can start Mindhead, add a project, sign in and start agents with commands only.

**Steps**
1. In `use-case-run.ts`, `runUseCaseCommand` calls `runCli` with `--json` at the end of `args` and the home, and parses standard output. An empty output gives `null`.
2. `waitForAgent` runs `ls --json` until `until` is true for the workspace with this name, with a limit of 60 seconds. It waits for the end of each command and does not sleep.
3. `testProject` makes a bare clone of `makeGitRepository({ "a.txt": "a\n" })` in `target.home`, and runs `project add <path> --name <name> --harness scripted`.
4. UC-1: with an empty home, run `doctor local`. It starts the server. UC-2: call `testProject`. UC-11: run `login scripted --key` with the value `k-1` on standard input, then `login`.
5. UC-3: run `new '$ echo b > b.txt && git add b.txt && git commit -m b' --project shop --name one`. UC-4: start `two` with the same text and `three` with `$ exit 7`, all without a wait between them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-3: UC-1, UC-2 and UC-11 with commands only` | `tests/e2e/use-cases-cli-work.test.ts` | Each command exits with 0. `doctor` has the check `engine` with `ok`, `status` has the project, and `login` has `scripted` with `signedIn: true` and no text `k-1`. |
| `PRD-3: UC-3 and UC-4 with commands only` | same | `ls` has the three workspaces. `diff one` and `diff two` contain `b.txt`. `read three` contains `MINDHEAD-SCRIPTED-DONE 1`, and `diff three` is empty. |

**Acceptance**

```sh
bun test tests/e2e/use-cases-cli-work.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the number of the use case, the command and its output. This card changes no product file.
- [ ] The test calls no controller function and opens no browser.

**Common mistakes.** A count of tests in Expected is for one test target. Leave `MINDHEAD_E2E_HOSTS` empty.

### M6-S8-T11b Follow, answer, examine and try work with the CLI

- Size: small
- Depends on: M6-S8-T11
- Implements: PRD-3
- Read: docs/specs/product/definition.md section 4.4 with table 2 (UC-5 to UC-8)
- Files: change `tests/e2e/use-cases-cli-work.test.ts`
- Gives: none
- Uses:
  - `USE_CASES` in `src/testing/use-cases.ts`: `const USE_CASES: readonly UseCase[]` (M6-S8-T10)
  - `runUseCaseCommand` in `src/testing/use-case-run.ts`: `runUseCaseCommand(home: string, args: string[], stdin?: string): Promise<{ exitCode: number; json: unknown; stderr: string }>` (M6-S8-T11)
  - `waitForAgent` in `src/testing/use-case-run.ts`: `waitForAgent(home: string, name: string, until: (workspace: Workspace) => boolean): Promise<Outcome<Workspace, "not_seen">>` (M6-S8-T11)
  - `testProject` in `src/testing/use-case-run.ts`: `testProject(target: E2eTarget, name: string): Promise<{ origin: string; name: string }>` (M6-S8-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)

**Goal.** A person can follow an agent, answer it, examine its work and try the result with commands only.

**Steps**
1. Start one agent `one` with the prompt `$ echo b > b.txt` in a project of `testProject`. The project has the test command `test -f b.txt` (`project set <name> --test-command`).
2. UC-5: run `read one`, then `say one '$ echo hello-5'`, and wait until `read one` contains `hello-5`.
3. UC-6: run `say one '$ mindhead ask "Which color?"'`. Take the identifier of the entry from `inbox`, and run `answer <entry> blue`. Then run `say one '$ mindhead publish --title t'` and `approve <entry>`.
4. UC-7: run `diff one`, `test one`, `note one b.txt:1 'Use c.'` and `note send one`.
5. UC-8: run `say one '$ node -e "require(\"http\").createServer((q,r)=>r.end(\"up\")).listen(8000)" &'`. Then run `forward one 8000:0` and request the printed address.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-3: UC-5 and UC-6 with commands only` | `tests/e2e/use-cases-cli-work.test.ts` | `read one` contains `hello-5` and later `blue`. After `approve`, the bare repository has one more branch. |
| `PRD-3: UC-7 and UC-8 with commands only` | same | `diff one` contains `b.txt`, `tests one` has a result with the exit code 0, `read one` contains `Use c.`, and the local address answers `up`. |

**Acceptance**

```sh
bun test tests/e2e/use-cases-cli-work.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the number of the use case, the command and its output. This card changes no product file.

### M6-S8-T11c Publish, use a remote host and limit the network with the CLI

- Size: small
- Depends on: M6-S8-T11b
- Implements: PRD-3
- Read: docs/specs/product/definition.md section 4.4 with table 2 (UC-9, UC-10, UC-12, UC-13)
- Files: change `tests/e2e/use-cases-cli-work.test.ts`
- Gives: none
- Uses:
  - `USE_CASES` in `src/testing/use-cases.ts`: `const USE_CASES: readonly UseCase[]` (M6-S8-T10)
  - `runUseCaseCommand` in `src/testing/use-case-run.ts`: `runUseCaseCommand(home: string, args: string[], stdin?: string): Promise<{ exitCode: number; json: unknown; stderr: string }>` (M6-S8-T11)
  - `waitForAgent` in `src/testing/use-case-run.ts`: `waitForAgent(home: string, name: string, until: (workspace: Workspace) => boolean): Promise<Outcome<Workspace, "not_seen">>` (M6-S8-T11)
  - `testProject` in `src/testing/use-case-run.ts`: `testProject(target: E2eTarget, name: string): Promise<{ origin: string; name: string }>` (M6-S8-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `startGitHostServer` in `src/testing/git-host-server.ts`: `startGitHostServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitHostServer>` (M3-S10-T01)
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)
  - `scripts/e2e/sshd-stop.sh`: `sh scripts/e2e/sshd-stop.sh // ends the server of the same directory and deletes the directory` (M3-S13-T01)

**Goal.** A person can publish work, use a remote host, use nested containers and limit the network with commands only.

**Steps**
1. UC-9: start `startGitHostServer(root, { login })`, store the token of `login` with `login <address>`, add its repository as a project, and let an agent make a commit. Run `publish <workspace> --title t --body b` and `approve <entry>`.
2. UC-10: run `sh scripts/e2e/sshd-start.sh`. Take the user, the host and the port from the printed entry. Run `host add <user>@<host> --port <port> --name far --logins off`, and `new '$ git commit --allow-empty -m far' --host far`. End the server with `sh scripts/e2e/sshd-stop.sh` in `afterAll`.
3. UC-12: run `project set <name> --containers on`, start an agent, and send it `$ mkdir -p c && printf 'FROM scratch\n' > c/Dockerfile && docker build -t t c && docker image ls`.
4. UC-13: run `project set <name> --network allowlist --allow a.test`, start an agent, and send it `$ curl -sS https://b.test/`. Then run `blocked <workspace>` and `allow <workspace> a.test,b.test`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-3: UC-9 and UC-10 with commands only` | `tests/e2e/use-cases-cli-work.test.ts` | `pulls()` of the git host server has one pull request, and the repository has the branch. The workspace on `far` is `running`, and its terminal has the text of the commit. |
| `PRD-3: UC-12 and UC-13 with commands only` | same | The terminal of the agent shows the image `t`. `blocked` contains `b.test`, and `allow` exits with 0. |

**Acceptance**

```sh
bun test tests/e2e/use-cases-cli-work.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the number of the use case, the command and its output. This card changes no product file.
- [ ] No request of the test goes to a public server. `a.test` and `b.test` do not exist.

### M6-S8-T12 Lead, continue, take over and remove with the CLI

- Size: small
- Depends on: M6-S8-T11
- Implements: PRD-3
- Read: docs/specs/product/definition.md section 4.4 with table 2 (UC-14, UC-16 to UC-18)
- Files: create `tests/e2e/use-cases-cli-upkeep.test.ts`
- Gives: none
- Uses:
  - `USE_CASES` in `src/testing/use-cases.ts`: `const USE_CASES: readonly UseCase[]` (M6-S8-T10)
  - `runUseCaseCommand` in `src/testing/use-case-run.ts`: `runUseCaseCommand(home: string, args: string[], stdin?: string): Promise<{ exitCode: number; json: unknown; stderr: string }>` (M6-S8-T11)
  - `waitForAgent` in `src/testing/use-case-run.ts`: `waitForAgent(home: string, name: string, until: (workspace: Workspace) => boolean): Promise<Outcome<Workspace, "not_seen">>` (M6-S8-T11)
  - `testProject` in `src/testing/use-case-run.ts`: `testProject(target: E2eTarget, name: string): Promise<{ origin: string; name: string }>` (M6-S8-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)

**Goal.** A person can lead an orchestrator, continue later, change the machine and remove a workspace with commands only.

**Steps**
1. UC-15 and UC-21 have no mark `C`. The tests of the CLI do not do them.
2. UC-14: run `orchestrate 'Two files' --project <name>`. Then send the orchestrator with `say` two lines `$ mindhead spawn --name a '$ echo a > a.txt && git add a.txt && git commit -m a && mindhead report done'`, one for `a` and one for `b`. Run `tasks --json` until each task has a report. Run `task accept a` and `task accept b`.
3. UC-16: start an agent with `$ sleep 5; git commit --allow-empty -m late`. End the server process with `SIGTERM` in the first 5 seconds. Run `ls` after 10 seconds, which starts a new server, and read the terminal.
4. UC-17: make a second home directory with an empty state, and run `doctor local` and `ls` there. Then run `takeover <workspace>` with that home.
5. UC-18: in the first home, run `stop <workspace>`, `rm <workspace>` and `removed` for a workspace with a commit.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-3: UC-14 and UC-16 with commands only` | `tests/e2e/use-cases-cli-upkeep.test.ts` | `tasks` has `a` and `b` as `done`. After the new start of the server, `read` contains `late`, and the workspace has the same identifier. |
| `PRD-3: UC-17 and UC-18 with commands only` | same | After `takeover`, `ls` of the second home has `controlled: true`, and that of the first home has `controlled: false`. `removed` has the workspace with a value in `saved`. |

**Acceptance**

```sh
bun test tests/e2e/use-cases-cli-upkeep.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the number of the use case, the command and its output. This card changes no product file.
- [ ] The wait of UC-16 has a comment that it measures real time.

### M6-S8-T12b Give instructions, use a device and maintain Mindhead with the CLI

- Size: medium
- Depends on: M6-S8-T12
- Implements: PRD-3
- Read: docs/specs/product/definition.md section 4.4 with table 2 (UC-19, UC-20, UC-22 to UC-25)
- Files: change `tests/e2e/use-cases-cli-upkeep.test.ts`
- Gives: none
- Uses:
  - `USE_CASES` in `src/testing/use-cases.ts`: `const USE_CASES: readonly UseCase[]` (M6-S8-T10)
  - `runUseCaseCommand` in `src/testing/use-case-run.ts`: `runUseCaseCommand(home: string, args: string[], stdin?: string): Promise<{ exitCode: number; json: unknown; stderr: string }>` (M6-S8-T11)
  - `waitForAgent` in `src/testing/use-case-run.ts`: `waitForAgent(home: string, name: string, until: (workspace: Workspace) => boolean): Promise<Outcome<Workspace, "not_seen">>` (M6-S8-T11)
  - `testProject` in `src/testing/use-case-run.ts`: `testProject(target: E2eTarget, name: string): Promise<{ origin: string; name: string }>` (M6-S8-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `SerialPair` in `src/testing/serial-pair.ts`: `type SerialPair = { path: string; send(bytes: Uint8Array): void; received(): Uint8Array; remove(): void; comeBack(): Promise<void>; end(): void }` (M6-S2-T01)
  - `startProviderServer` in `src/testing/provider-server.ts`: `startProviderServer(options?: { mode?: ProviderMode }): Promise<ProviderServer>` (M5-S6-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `restartTarget` in `src/testing/e2e-target.ts`: `E2eTarget.restartTarget(options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<void>` (M5-S6-T09b)

**Goal.** A person can keep instructions, share a device and maintain Mindhead with commands only.

**Steps**
1. UC-19: run `skill add <directory>` for a directory with a `SKILL.md`, `template put greet` with a text on standard input, and `command put list 'ls'`. Start an agent with `new --template greet --project <name>`, and run `run <workspace> list`.
2. UC-20: make a pair with `makeSerialPair()`. Run `device add <path>`, `devices` and `device share <device> <workspace>`. Let the agent write the bytes `hi` to the address that `$ mindhead devices` prints.
3. UC-22: run `new 'x' --base absent-branch`. Then run `doctor local`, `logs` and `report-fault <file>`.
4. UC-23: run `backup <file>`, then `recover <file>` with a new home, and `status` there. Run `uninstall` for the new home with `runWithAnswer`.
5. UC-24: call `target.restartTarget({ providerInterfaces })` with the entry of `openrouter`, whose `provider` is `scripted` and whose `url` is that of the provider server. Store a key with `login scripted --key`, and run `usage --now`. UC-25: send the text `needle-25` to an agent, and run `search needle-25`.
6. Add one test that reads the two files of the CLI use cases and collects each `UC-<n>` of the test names, with `UC-1 to UC-3` read as three numbers.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-3: UC-19 and UC-20 with commands only` | `tests/e2e/use-cases-cli-upkeep.test.ts` | The first prompt of the agent has the text of the template, `run` prints `a.txt`, `skill` lists the skill, and `received()` of the pair has `hi`. |
| `PRD-3: UC-22 and UC-23 with commands only` | same | `new` exits with 1, and its error has a `cause` and a `next` that are not empty. The report file exists. The recovered `status` has the same projects. After `uninstall`, the new home does not exist. |
| `PRD-3: UC-24 and UC-25 with commands only` | same | `usage` has the used value 420 of the stand-in. `search` gives one hit with the workspace. |
| `PRD-3: each use case with the mark C is in a test` | same | The collected numbers are equal to the numbers of `USE_CASES` with `C` in `clients`. |

**Acceptance**

```sh
bun test tests/e2e/use-cases-cli-upkeep.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the number of the use case, the command and its output. This card changes no product file.

### M6-S8-T13 Do the work use cases in the window

- Size: medium
- Depends on: M6-S8-T10
- Implements: PRD-2
- Read: docs/specs/product/definition.md section 4.4 with table 2 (UC-2 to UC-9, UC-12, UC-13)
- Files: create `src/testing/window-controls.ts`; create `tests/browser/use-cases-window.test.ts`
- Gives:
  - `openWindowOf` in `src/testing/window-controls.ts`: `openWindowOf(browser: BrowserTarget, home: string, options?: { controller?: Controller }): Promise<{ page: Page; close(): Promise<void> }>`
  - `press` in `src/testing/window-controls.ts`: `press(page: Page, name: string): Promise<void>`
  - `fill` in `src/testing/window-controls.ts`: `fill(page: Page, label: string, text: string): Promise<void>`
- Uses:
  - `USE_CASES` in `src/testing/use-cases.ts`: `const USE_CASES: readonly UseCase[]` (M6-S8-T10)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `startGitHostServer` in `src/testing/git-host-server.ts`: `startGitHostServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitHostServer>` (M3-S10-T01)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)

**Goal.** A person can do each work use case in the window, without the CLI.

**Steps**
1. `openWindowOf` starts the real process with `startServe(home)`, or serves `options.controller` with `serveController`. It gets one sign-in link from the command `mindhead` with a `PATH` without a browser, and opens this link. This is the only use of the CLI.
2. `press` finds a button or a link by its role and its accessible name. `fill` finds a field by its label. Each one fails with the name after 10 seconds. No test uses a style class or an identifier of an element.
3. UC-2 to UC-4: on `#/projects`, add the repository of `startGitHostServer(root)` with the harness `scripted`. On `#/new`, start `one` with `$ echo b > b.txt && git add b.txt && git commit -m b`, and `two` with `$ true`.
4. UC-5 and UC-6: in the chat of `one`, send `$ mindhead ask "Which color?"`. Answer `blue` on `#/inbox`.
5. UC-7 and UC-8: open the changes of `one`, start the tests, write a note on line 1 of `b.txt` and send it. Start a server on the port 8000 with a chat message, and open the preview of this port.
6. UC-9, UC-12 and UC-13: publish the branch of `one` and approve it on `#/inbox`. In the project settings, set the nested engine to `on`, the network mode to `allowlist` and one name in the allowlist.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-2: UC-2 to UC-4 in the window` | `tests/browser/use-cases-window.test.ts` | `#/agents` has the rows `one` and `two`, and the changes of `one` contain `b.txt`. |
| `PRD-2: UC-5 to UC-8 in the window` | same | The terminal of `one` contains `blue` and the text of the note. The test run has a result. The preview shows the text of the server. |
| `PRD-2: UC-9, UC-12 and UC-13 in the window` | same | The git host server has the branch and one pull request. After a reload, the project settings have the three new values. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/use-cases-window.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the number of the use case, the page and the control. This card changes no product file.
- [ ] After the sign-in link, the test starts no `mindhead` command.

### M6-S8-T13b Do the other use cases in the window

- Size: medium
- Depends on: M6-S8-T13
- Implements: PRD-2
- Read: docs/specs/product/definition.md section 4.4 with table 2 (UC-10, UC-11, UC-14 to UC-22, UC-24, UC-25)
- Files: change `tests/browser/use-cases-window.test.ts`
- Gives: none
- Uses:
  - `USE_CASES` in `src/testing/use-cases.ts`: `const USE_CASES: readonly UseCase[]` (M6-S8-T10)
  - `openWindowOf` in `src/testing/window-controls.ts`: `openWindowOf(browser: BrowserTarget, home: string, options?: { controller?: Controller }): Promise<{ page: Page; close(): Promise<void> }>` (M6-S8-T13)
  - `press` in `src/testing/window-controls.ts`: `press(page: Page, name: string): Promise<void>` (M6-S8-T13)
  - `fill` in `src/testing/window-controls.ts`: `fill(page: Page, label: string, text: string): Promise<void>` (M6-S8-T13)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `startProviderServer` in `src/testing/provider-server.ts`: `startProviderServer(options?: { mode?: ProviderMode }): Promise<ProviderServer>` (M5-S6-T01)
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)
  - `scripts/e2e/sshd-stop.sh`: `sh scripts/e2e/sshd-stop.sh // ends the server of the same directory and deletes the directory` (M3-S13-T01)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: ControllerStartOptions & { automatic?: boolean; onMigration?(from: number, to: number): void; migrations?: readonly Migration[] }): Promise<Outcome<Controller, string>> // automatic is true if absent` (M6-S5-T13b)

**Goal.** A person can lead, manage hosts and continue later in the window, without the CLI.

**Steps**
1. UC-14 and UC-15: on the page of the project, give a goal. In the chat of the orchestrator, send two `$ mindhead spawn` lines, and see the tasks on `#/projects/x/board`. Open `#/projects/x/compare` with the two agents.
2. UC-10 and UC-11: start the SSH server of `scripts/e2e/sshd-start.sh`, add this host on `#/settings/hosts`, and store a key for `scripted` on `#/settings/logins`.
3. UC-17 and UC-20: make a workspace with a second home before the test, and take it over on its page. Make a serial pair, and give it to the workspace on `#/agents/x/environment`.
4. UC-21: start the server with `--listen` and a second loopback address `127.0.0.2` and `--encrypted-route`. Open the window at this address with a width of 390 pixels and touch.
5. UC-16, UC-18, UC-19: close the browser and open a new one. Remove a workspace, and see it in the finished list of `#/inbox`. Make a template on `#/settings/templates`, and use it in the message field of an agent.
6. UC-22, UC-24, UC-25: start an agent with a base branch that does not exist, and read the explanation. Read the usage of `startProviderServer()` on `#/usage`: this window has a controller of `startController` with an entry of `providerInterfaces` for `scripted` with the address of the server. Search a word on `#/search`.
7. Add the test that compares the numbers in the test names of this file with `USE_CASES`. `UC-2 to UC-4` gives three numbers.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-2: UC-14 and UC-15 in the window` | `tests/browser/use-cases-window.test.ts` | The board has the two tasks, and the comparison has one column for each of the two agents. |
| `PRD-2: UC-10, UC-11, UC-17, UC-20 and UC-21 in the window` | same | The host is `online`, the login is in the list, the page of the workspace has no text about a different owner, the device shows the permission, and the second address shows `#/agents`. |
| `PRD-2: UC-16, UC-18, UC-19, UC-22, UC-24 and UC-25 in the window` | same | The agents are there after the new start of the browser. The finished list has the workspace. The explanation has a cause and a next step. `#/usage` has 420, and the search has one hit. |
| `PRD-2: each use case with the mark W is in a test` | same | The numbers are equal to the numbers of `USE_CASES` with `W` in `clients`. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/use-cases-window.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the number of the use case, the page and the control. This card changes no product file.

### M6-S8-T14 Do the use cases of agents

- Size: medium
- Depends on: M6-S8-T11
- Implements: PRD-4, PRD-5
- Read: docs/specs/product/definition.md section 4.5 with table 3
- Files: create `tests/e2e/use-cases-agent.test.ts`
- Gives: none
- Uses:
  - `USE_CASES` in `src/testing/use-cases.ts`: `const USE_CASES: readonly UseCase[]` (M6-S8-T10)
  - `runUseCaseCommand` in `src/testing/use-case-run.ts`: `runUseCaseCommand(home: string, args: string[], stdin?: string): Promise<{ exitCode: number; json: unknown; stderr: string }>` (M6-S8-T11)
  - `waitForAgent` in `src/testing/use-case-run.ts`: `waitForAgent(home: string, name: string, until: (workspace: Workspace) => boolean): Promise<Outcome<Workspace, "not_seen">>` (M6-S8-T11)
  - `testProject` in `src/testing/use-case-run.ts`: `testProject(target: E2eTarget, name: string): Promise<{ origin: string; name: string }>` (M6-S8-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)

**Goal.** An agent and an orchestrator do all their work with the agent command.

**Steps**
1. Give each line below to the agent with `say <workspace> '$ <line>'`. The test answers as the person with `runUseCaseCommand`.
2. AC-1 to AC-3: `mindhead ask "Which color?"`, with the answer `blue`; `mindhead report done`; `git commit --allow-empty -m c && mindhead publish --title t`, which the test approves.
3. AC-4 and AC-5: `mindhead spawn --name child '$ true'`; and in a project with `--containers on`, `docker image ls && echo nested-ok`.
4. OC-1 to OC-4: start the orchestrator with a goal. It runs `mindhead guide | head -1`, `mindhead spawn --name a '<commit and report>'`, `mindhead spawn --name b --after a --harness scripted '<commit and report>'`, `mindhead inbox`, `mindhead status`, `mindhead accept a` and `mindhead accept b`.
5. OC-5: stop the orchestrator. Delete `/home/agent/.scripted/record.jsonl` in its main container with `changeEngine`. Start it again with `mindhead start`, and read its first prompt with `mindhead read`.
6. PRD-5: during these steps, run `mindhead logs --json` for the server. Each log entry of a request has the address of its sender. Compare the addresses with those of the containers of the workspaces from `inspect`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-4: AC-1 to AC-5 with the agent command` | `tests/e2e/use-cases-agent.test.ts` | The terminal has `blue` and `nested-ok`. `inbox` shows the report. The bare repository has the branch. `ls` has `child`. |
| `PRD-4: OC-1 to OC-5 with the agent command` | same | The task `b` starts only after `a` is `done`, and the two tasks are `done`. The new first prompt contains the goal, `a` and `b`. |
| `PRD-5: no request of an orchestrator goes to the server` | same | At least 5 requests were recorded, and each sender is `127.0.0.1` or `::1`. |

**Acceptance**

```sh
bun test tests/e2e/use-cases-agent.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the number of the use case, the command and its output. This card changes no product file.
- [ ] Each number of table 3 is in the name of a test.

### M6-S8-T14b Use one host with two controllers

- Size: small
- Depends on: M6-S8-T11
- Implements: PRD-6
- Read: docs/specs/product/definition.md section 5 (PRD-6) and section 6 (PRD-6)
- Files: create `tests/e2e/two-controllers.test.ts`
- Gives: none
- Uses:
  - `runUseCaseCommand` in `src/testing/use-case-run.ts`: `runUseCaseCommand(home: string, args: string[], stdin?: string): Promise<{ exitCode: number; json: unknown; stderr: string }>` (M6-S8-T11)
  - `waitForAgent` in `src/testing/use-case-run.ts`: `waitForAgent(home: string, name: string, until: (workspace: Workspace) => boolean): Promise<Outcome<Workspace, "not_seen">>` (M6-S8-T11)
  - `testProject` in `src/testing/use-case-run.ts`: `testProject(target: E2eTarget, name: string): Promise<{ origin: string; name: string }>` (M6-S8-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)

**Goal.** Two controllers on one host do not disturb each other.

**Steps**
1. Use `target.home` for controller 1 and a second temporary directory for controller 2, on the same engine. Start one scripted workspace with each.
2. Read the containers, the volumes, the networks and the images with the label `mindhead.managed=1` with `readEngine`, before and after step 3. Keep the identifiers of the objects of controller 2 from `workspaceNames`.
3. With controller 1, run `ls`, `stop` for the workspace of controller 2, `prune local` and `stop` for its own workspace. End its server and start it again with `ls`.
4. Remove the workspaces of the two controllers in `afterAll`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-6: two controllers on one host control only their own workspaces` | `tests/e2e/two-controllers.test.ts` | `ls` of each controller has its own workspace with `controlled: true` and the other one with `controlled: false`. The `stop` of the other workspace exits with 1. |
| `PRD-6: the objects of the other controller stay` | same | After step 3, each object and each image that the workspace of controller 2 uses is there with the same identifier, and its main container runs. |

**Acceptance**

```sh
bun test tests/e2e/two-controllers.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a test fails, a question in `docs/build/questions.md` has the number of the use case, the command and its output. This card changes no product file.

**Common mistakes.** Two controllers with the same user account share the engine. Their directories and controller identifiers must be different.

### M6-S8-T15 Add the demonstration of the support levels

- Size: small
- Depends on: M6-S8-T01b, M6-S8-T02c, M6-S8-T03b, M6-S8-T04, M6-S8-T05, M6-S8-T06, M6-S8-T07, M6-S8-T08, M6-S8-T09, M6-S8-T11c, M6-S8-T12b, M6-S8-T13b, M6-S8-T14, M6-S8-T14b
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m6-s8.ts`
- Gives: none
- Uses:
  - `SUPPORT_ITEMS` in `src/shared/support-levels.ts`: `const SUPPORT_ITEMS: readonly SupportItem[]` (M6-S8-T01)
  - `mayStartOn` in `src/controller/hosts/start-permission.ts`: `mayStartOn(host: HostRecord, status: HostStatus): Outcome<StartWarning[], StartRefusal>` (M1-S2-T12)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number; load?: HostLoad }` (M1-S2-T11)

**Goal.** One script shows the deliveries of the sprint.

**Steps**
1. Step 1 prints each entry of `SUPPORT_ITEMS` with its kind, its name and its level.
2. Step 2 calls `mayStartOn` with an `online` host whose engine is Podman 4.8, and prints the message with the two versions.
3. Step 3 runs `bun scripts/release/level-results.ts` with `runProgram` and prints the lines with `no result`.
4. Step 4 runs `bun scripts/status-page.ts --check` and prints the first 20 lines of the status page.
5. Step 5 runs `bun scripts/licenses.ts` and prints its last line.
6. Print `STEP <n> OK: <text>` after each step and `M6-S8 DEMO PASSED` as the last line. Exit with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) |  | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m6-s8.ts
bun run trace M6-S8
bun run check
```

Expected: five lines `STEP 1 OK` to `STEP 5 OK` and the last line `M6-S8 DEMO PASSED`; `0 requirements without a test`; exit code 0.

**Done when**
- [ ] The demonstration writes no file below `docs/`.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| PRD-28 | The release check runs the examination of the level results and stops a release without them. | M6-S9 |
| PRD-42 | The text of a release names the MIT license, and the release contains it. | M6-S9 |
| PRD-44 | The license notice of a release lists each external part with its license. | M6-S9 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| PRD-1 | A person does each use case of table 2 on a real engine before a release and writes the result to `docs/release/checklist.md` (M6-S9). |
| PRD-33 | A person examines the record of the real-model test: the requests went to the address of the model service. The check of M6-S8-T08 refuses a record with a stand-in. |
| PRD-41 | A person does the real-model test and the level tests of the git host before each release. The check of M6-S8-T08 refuses a release without the two records. |
| PRD-45 | A person reads the terms of the maker of each part that an image build downloads. The person writes the date into the field `examined` of `scripts/external-parts.json` (M6-S8-T07). The release check refuses a part without a date. |
| PRD-47 | A person of the project compares the accounts in the records with the accounts of the project owner. |
| PRD-36 | A person reads the specifications that table 7 names for each use case one time. The test of M6-S8-T10 examines only that each name exists and has requirements. |

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun scripts/status-page.ts --check
bun run trace M6-S8
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m6-s8.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 1 prints each item with its level. Step 3 prints the results that a release still needs. Step 4 prints the first lines of `docs/status.md`. The last line is `M6-S8 DEMO PASSED`.
