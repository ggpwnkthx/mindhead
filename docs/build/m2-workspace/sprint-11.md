# M2-S11 Carried parts of the workspace

Milestone: M2 workspace
Sprint: M2-S11
Depends on: M2-S10
Requirements: none
Specifications: none
Tasks: 12
New dependencies: none

## Goal

Show the parts of earlier requirements that the sprints M2-S1 to M2-S7 could not take, now that a workspace starts.
This sprint implements no new requirement. `python3 docs/build/tools/plan.py carried` lists the rows that it takes (`-> M2-S11`).
Four cards also connect a part of M1 with the start: the settings file, the certificate file, the custom image and the interval of the refresh.

## Prerequisites

```sh
bun run check
bun run trace M2-S10
python3 docs/build/tools/plan.py carried | grep -c -- '-> M2-S11 '
```

Expected: exit code 0; `0 requirements without a test`; `23`, the number of carried rows for this sprint.

## Deliveries

- D1: Each row of the Carried tables of M0-S1 to M2-S10 that names this sprint has a card here, with a test whose name starts with the requirement (M2-S11-T01, M2-S11-T02, M2-S11-T02b, M2-S11-T03, M2-S11-T04, M2-S11-T05, M2-S11-T06, M2-S11-T07, M2-S11-T08, M2-S11-T09, M2-S11-T10)
- D2: `bun scripts/demo/m2.ts` still passes (M2-S11-T11)

## Tasks

### M2-S11-T01 Take the build values from the settings file

- Size: medium
- Depends on: none
- Implements: none
- Secondary: IMG-18
- Read: docs/specs/hosts/images.md section 4.4
- Files: create `src/controller/images/product-build.ts`; create `src/controller/images/product-build.test.ts`; change `src/controller/lifecycle/start-images.ts`; change `src/controller/lifecycle/start-images.test.ts`; change `src/controller/lifecycle/open-lifecycle.ts`; change `src/controller/components/start-controller.ts`; change `tests/e2e/start-image.test.ts`
- Gives:
  - `ProductBuild` in `src/controller/images/product-build.ts`: `type ProductBuild = { settings: BuildSettings; programs: MindheadFiles }`
  - `productBuild` in `src/controller/images/product-build.ts`: `productBuild(settings: GlobalSettings, programs: MindheadFiles, processor: BuildSettings["processor"]): Outcome<ProductBuild, "file_not_readable" | "no_certificate">`
  - `productImages` in `src/controller/lifecycle/start-images.ts`: `productImages(builder: ImageBuilder, values: (host: LifecycleHost) => Outcome<ProductBuild, string>): StartImages`
  - `LifecycleParts` in `src/controller/lifecycle/open-lifecycle.ts`: `type LifecycleParts = { clock: Clock; ids: IdSource; hosts: HostService; projects: ProjectRecords; refresher: Refresher; builder: ImageBuilder; images(host: LifecycleHost): Outcome<ProductBuild, string>; accessOf: HostServiceDeps["accessOf"]; agent: AgentCommands }`
- Uses:
  - `productImages` in `src/controller/lifecycle/start-images.ts`: `productImages(builder: ImageBuilder, values: () => { settings: BuildSettings; programs: MindheadFiles }): StartImages` (M2-S7-T01c)
  - `LifecycleParts` in `src/controller/lifecycle/open-lifecycle.ts`: `type LifecycleParts = { clock: Clock; ids: IdSource; hosts: HostService; projects: ProjectRecords; refresher: Refresher; builder: ImageBuilder; images(): { settings: BuildSettings; programs: MindheadFiles }; accessOf: HostServiceDeps["accessOf"]; agent: AgentCommands }` (M2-S7-T11)
  - `LifecycleHost` in `src/controller/lifecycle/start.ts`: `type LifecycleHost = { host: HostRecord; access: EngineAccess; engine: HostEngine; status(): HostStatus }` (M2-S7-T01)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `BuildSettings` in `src/controller/images/base-image.ts`: `type BuildSettings = { osImage: string; network?: string; registry: string; certificates: readonly string[]; processor: "x86_64" | "arm64" }` (M1-S3-T08)
  - `MindheadFiles` in `src/controller/images/workspace-image.ts`: `type MindheadFiles = readonly { path: string; mode: number; contents: Uint8Array }[]` (M1-S3-T12b)
  - `GlobalSettings` in `src/shared/global-settings.ts`: `type GlobalSettings = { baseImage?: string; build: { network?: string; registry: string; caFile?: string }; allow: string[]; modelCatalog: string; usageBias: Record<string, unknown>; automaticMoves: boolean; releaseCheck: boolean; keptTextDays: number; defaultSkillRepos?: boolean }` (M1-S5-T11)
  - `DEFAULT_GLOBAL_SETTINGS` in `src/shared/global-settings.ts`: `const DEFAULT_GLOBAL_SETTINGS: GlobalSettings` (M1-S5-T11)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `readCertificateFile` in `src/controller/images/certificates.ts`: `readCertificateFile(path: string): Outcome<string[], "file_not_readable" | "no_certificate">` (M1-S3-T09)
  - `openSettingsFile` in `src/controller/settings/settings-file.ts`: `openSettingsFile(deps: { path: string; clock: Clock; onChange(state: SettingsState): void }): SettingsFile` (M1-S5-T12)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** The images of a workspace use the values of the person, and a certificate file that is not readable stops the start before a build.

**Steps**
1. In `product-build.ts`, export `productBuild`. `osImage` is `baseImage`, or `DEFAULT_OS_IMAGE` without it. `network` and `registry` are those of `build`. `certificates` are the texts of `readCertificateFile(build.caFile)`, or an empty list without this setting. A `failure` of the file is the result.
2. In `start-images.ts`, let `values` get `context.host` and give an `Outcome`. A result other than `success` ends the step before each call of the builder, also for the engine image. For the kind `other_start` that keeps its image, do not call `values`.
3. In `open-lifecycle.ts`, change `images` in the same way.
4. In `start-controller.ts`, `images` calls `productBuild` with `state().settings` of the file that `openSettingsFile` opened there, the same programs as before, and `host.engine.facts.architecture`. It reads the state at each call. Remove the values that M2-S7-T02c wrote there.
5. In `tests/e2e/start-image.test.ts`, put the result of `images()` into `success(...)`. Change no assert.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-18: an absent certificate file gives its path` | `src/controller/images/product-build.test.ts` | `caFile` `/absent/ca.pem` gives `failure("file_not_readable", "The certificate file /absent/ca.pem is not readable.")`. |
| `IMG-18: the build values come from the settings` | same | With `baseImage` `registry.example/ubuntu:1`, `network` `host` and the registry `http://127.0.0.1:9`, `settings` has the three values and an empty list of certificates. With `DEFAULT_GLOBAL_SETTINGS`, `osImage` is `DEFAULT_OS_IMAGE`. |
| `IMG-18: a start with an absent certificate file starts no build` | `src/controller/lifecycle/start-images.test.ts` | The bench has only one step `images`, which calls the function of `productImages` with a builder that counts its calls. `startWorkspace` with `first_start` gives a `failure` whose message contains `/absent/ca.pem`. The count is 0, and no engine call starts with `create`. |

**Acceptance**

```sh
bun test src/controller/images/product-build.test.ts src/controller/lifecycle/start-images.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A change of the settings file has an effect on the next start without a restart of the controller.

**Common mistakes.** Do not continue without the certificate when the file is not readable: a build then trusts fewer servers than the person asked for, and its error hides the cause.

### M2-S11-T02 Refuse a workspace when its settings are not correct

- Size: medium
- Depends on: M2-S11-T01
- Implements: none
- Secondary: PRJ-18, PRJ-24, PRJ-25
- Read: docs/specs/controller/projects.md section 4.4 and requirement PRJ-18
- Files: change `src/controller/lifecycle/start.ts`; change `src/controller/lifecycle/create-workspace.ts`; create `src/controller/lifecycle/settings-refusal.test.ts`; change `src/controller/lifecycle/open-lifecycle.ts`; change `src/controller/components/start-controller.ts`; change `src/testing/lifecycle-bench.ts`; change `tests/e2e/start-image.test.ts`
- Gives:
  - `LifecycleDeps.settings` in `src/controller/lifecycle/start.ts`: `settings(): SettingsState`
  - `LifecycleParts.settings` in `src/controller/lifecycle/open-lifecycle.ts`: `settings(): SettingsState`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `LifecycleParts` in `src/controller/lifecycle/open-lifecycle.ts`: `type LifecycleParts = { clock: Clock; ids: IdSource; hosts: HostService; projects: ProjectRecords; refresher: Refresher; builder: ImageBuilder; images(host: LifecycleHost): Outcome<ProductBuild, string>; accessOf: HostServiceDeps["accessOf"]; agent: AgentCommands }` (M2-S11-T01)
  - `openLifecycle` in `src/controller/lifecycle/open-lifecycle.ts`: `openLifecycle(controller: Controller, parts: LifecycleParts): LifecycleDeps` (M2-S7-T02c)
  - `SettingsState` in `src/controller/settings/settings-file.ts`: `type SettingsState = { settings: GlobalSettings; errors: SettingError[]; unknownNames: string[]; mayMakeWorkspace: Outcome<true, "settings_not_correct"> }` (M1-S5-T12)
  - `openSettingsFile` in `src/controller/settings/settings-file.ts`: `openSettingsFile(deps: { path: string; clock: Clock; onChange(state: SettingsState): void }): SettingsFile` (M1-S5-T12)
  - `makeWorkspaceRecord` in `src/controller/lifecycle/create-workspace.ts`: `makeWorkspaceRecord(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<CreatedStart, string>>` (M2-S7-T02b)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `productBuild` in `src/controller/images/product-build.ts`: `productBuild(settings: GlobalSettings, programs: MindheadFiles, processor: BuildSettings["processor"]): Outcome<ProductBuild, "file_not_readable" | "no_certificate">` (M2-S11-T01)
  - `mayStartProject` in `src/controller/projects/setting-problems.ts`: `mayStartProject(project: ProjectRecord, request: Partial<WorkspaceValues>, known: KnownValues): Outcome<true, "setting_not_correct">` (M1-S5-T07)
  - `KnownValues` in `src/shared/project-settings.ts`: `type KnownValues = { harness: string; hosts: ReadonlySet<string>; branches: ReadonlySet<string>; harnesses: ReadonlySet<string>; modelPermitted(harness: string, model: string): boolean }` (M1-S5-T05)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `networkInputOf` in `src/controller/lifecycle/start.ts`: `networkInputOf(deps: LifecycleDeps, record: WorkspaceRecord): Outcome<WorkspaceNetworkInput, "bad_rule">` (M2-S7-T01c)

**Goal.** No new workspace starts with settings that the person did not write.

**Steps**
1. Add the function `settings` to `LifecycleDeps` and to `LifecycleParts`. `openLifecycle` passes it on. In `start-controller.ts`, it is `state` of the file that `openSettingsFile` opened there. In `tests/e2e/start-image.test.ts`, it gives the same state with the default settings.
2. In `makeWorkspaceRecord`, read `settings().mayMakeWorkspace` before each other check. Its `failure` goes back unchanged: the message has the path of the file (PRJ-25). A start of a workspace that has a record does not read it. In `networkInputOf` of `start.ts`, `configuration` of the rules is now `settings().settings.allow`.
3. In the bench, open the real file `<bench directory>/config.json` with `openSettingsFile` and the clock of the bench. An absent file gives the defaults. `stop` closes it.
4. The file event of PRJ-24 comes in real time, and the delay after it is on the clock of the bench. Thus the test calls `clock.advance(100)` each 20 ms of real time until `settings().errors` has one entry. The limit is 5 seconds of real time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-25: a bad file at the start of the controller refuses a workspace` | `src/controller/lifecycle/settings-refusal.test.ts` | The bench gets a `directory` whose `config.json` has the text `{`. `createWorkspace` gives `failure` with `settings_not_correct`, and the text starts with `The global settings file <bench directory>/config.json is not correct.` The store has 0 workspaces, and `engine.calls()` is empty. |
| `PRJ-24: a file that became bad keeps the last values for a new workspace` | same | The file has the registry `http://127.0.0.1:9` at first and then the text `{`. `createWorkspace` gives `success`, and `productBuild` with `settings().settings` has the registry `http://127.0.0.1:9`. |
| `PRJ-18: a project setting that is not correct refuses the start` | same | The project record has the harness `harness-x`, and `known.harnesses` is an empty set. `createWorkspace` gives `failure` with `setting_not_correct`, and the text starts with `harness: harness-x is not correct.` The store has 0 workspaces, and `engine.calls()` is empty. |

**Acceptance**

```sh
bun test src/controller/lifecycle/settings-refusal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `makeWorkspaceRecord` never uses `DEFAULT_GLOBAL_SETTINGS`.

**Out of scope.** The texts of the clients (M3-S2). `CreateInput.known` gets its value from the server (M3-S2).

### M2-S11-T02b Open the lifecycle in an end-to-end test

- Size: small
- Depends on: M2-S11-T02
- Implements: none
- Read: nothing more
- Files: create `src/testing/e2e-lifecycle.ts`; create `tests/e2e/e2e-lifecycle.test.ts`
- Gives:
  - `E2eLifecycle` in `src/testing/e2e-lifecycle.ts`: `type E2eLifecycle = { deps: LifecycleDeps; parts: LifecycleParts; commands: string[][]; addProject(source: string): Promise<string>; close(): Promise<void> }`
  - `openE2eLifecycle` in `src/testing/e2e-lifecycle.ts`: `openE2eLifecycle(target: E2eTarget, options?: { change?(parts: LifecycleParts): Partial<LifecycleParts>; env?: Record<string, string> }): Promise<E2eLifecycle>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `LifecycleParts` in `src/controller/lifecycle/open-lifecycle.ts`: `type LifecycleParts = { clock: Clock; ids: IdSource; hosts: HostService; projects: ProjectRecords; refresher: Refresher; builder: ImageBuilder; images(host: LifecycleHost): Outcome<ProductBuild, string>; accessOf: HostServiceDeps["accessOf"]; agent: AgentCommands }` (M2-S11-T01)
  - `LifecycleParts.settings` in `src/controller/lifecycle/open-lifecycle.ts`: `settings(): SettingsState` (M2-S11-T02)
  - `openLifecycle` in `src/controller/lifecycle/open-lifecycle.ts`: `openLifecycle(controller: Controller, parts: LifecycleParts): LifecycleDeps` (M2-S7-T02c)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands }): Promise<Outcome<Controller, string>>` (M2-S7-T11)
  - `productBuild` in `src/controller/images/product-build.ts`: `productBuild(settings: GlobalSettings, programs: MindheadFiles, processor: BuildSettings["processor"]): Outcome<ProductBuild, "file_not_readable" | "no_certificate">` (M2-S11-T01)
  - `AgentCommands` in `src/controller/lifecycle/agent-start.ts`: `type AgentCommands = { first(text: string): string[]; resume(): string[]; env: Record<string, string>; promptRoute: "argument" | "terminal" }` (M2-S7-T11)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)

**Goal.** Each later end-to-end test of the sprint gets the lifecycle on a real engine from one function.

**Steps**
1. In `e2e-lifecycle.ts`, export `openE2eLifecycle`. It starts `startController` with the `home` of the target and the agent command `["bash"]`, and waits until the local host is `online`, with a limit of 60 seconds.
2. Make the parts from the services of this controller, with `controller.lifecycle.projects` as `projects`, and `images` with `productBuild` as `start-controller.ts` does. Then put the result of `options.change(parts)` over them. Give `openLifecycle(controller, parts)` as `deps`.
3. `accessOf` gives the access of the host with `options.env` added to `route.env`, there and in each engine of `programs`. `observe` of these engines adds each command to `commands` and also calls `observe` of `target.engine`. Thus `target.cleanup()` removes the objects.
4. `addProject` adds a project with `controller.projects.add({ kind: "person" }, { source })` and gives its identifier. A result that is not `success` throws an `Error` with the message.
5. `close` closes the links and stops the controller. It removes no engine object.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the lifecycle of a test starts a workspace and keeps its commands` | `tests/e2e/e2e-lifecycle.test.ts` | With a local git repository, `createWorkspace` gives `success`. `commands` has one `create` with the name `main` of `workspaceNames(id)`. After `close()` and `cleanup()`, `ps --all` shows no container of the workspace. |

**Acceptance**

```sh
bun test tests/e2e/e2e-lifecycle.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `e2e-lifecycle.ts` changes no file outside `target.home`.

### M2-S11-T03 Start a workspace from a custom image

- Size: medium
- Depends on: M2-S11-T02b
- Implements: none
- Secondary: IMG-8, IMG-47
- Read: docs/specs/hosts/images.md section 4.3
- Files: change `src/controller/images/image-set.ts`; change `src/controller/images/image-set.test.ts`; change `src/controller/lifecycle/start-images.ts`; change `images/scripts/bundle-programs.sh` (only if the test of IMG-8 fails); create `tests/e2e/custom-start.test.ts`
- Gives:
  - `ImageSetRequest` in `src/controller/images/image-set.ts`: `type ImageSetRequest = { hostId: string; engine: EngineAccess; settings: BuildSettings; programs: MindheadFiles; pins?: Pins; signal?: AbortSignal; onProgress: (progress: ImageProgress) => void; custom?: StoredCustomImage }`
- Uses:
  - `ensureWorkspaceImages` in `src/controller/images/image-set.ts`: `ensureWorkspaceImages(builder: ImageBuilder, request: ImageSetRequest): Promise<ImageResult<ImageSet>>` (M1-S3-T15)
  - `StoredCustomImage` in `src/shared/custom-image.ts`: `type StoredCustomImage = { name: string; digest: string; at: number }` (M1-S4-T04)
  - `getCustomImage` in `src/controller/images/custom-image.ts`: `getCustomImage(engine: EngineAccess, image: StoredCustomImage, call: { signal?: AbortSignal; onOutput?: EngineCall["onOutput"] }): Promise<Outcome<ObjectData, EngineRefusal>>` (M1-S4-T04)
  - `customImageReference` in `src/controller/images/custom-image.ts`: `customImageReference(image: StoredCustomImage): string` (M1-S4-T04)
  - `customWorkspaceImageDefinition` in `src/controller/images/workspace-image.ts`: `customWorkspaceImageDefinition(from: string, base: string, programs: MindheadFiles, settings: BuildSettings): ImageDefinition` (M1-S4-T05)
  - `productImages` in `src/controller/lifecycle/start-images.ts`: `productImages(builder: ImageBuilder, values: (host: LifecycleHost) => Outcome<ProductBuild, string>): StartImages` (M2-S11-T01)
  - `openE2eLifecycle` in `src/testing/e2e-lifecycle.ts`: `openE2eLifecycle(target: E2eTarget, options?: { change?(parts: LifecycleParts): Partial<LifecycleParts>; env?: Record<string, string> }): Promise<E2eLifecycle>` (M2-S11-T02b)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { connect(workspaceId: string): Promise<Outcome<HelloAnswer, "not_owner">>; get(workspaceId: string): Found<WorkspaceLink>; close(workspaceId: string): void; refusal(workspaceId: string): Found<HelloRefused> } // also onStateEvent, onStatus, onEnd of M2-S7-T01b, M2-S8-T10` (M2-S9-T04b)
  - `startContainerRegistry` in `src/testing/container-registry.ts`: `startContainerRegistry(): Promise<ContainerRegistry>` (M1-S3-T07)
  - `ContainerRegistry` in `src/testing/container-registry.ts`: `type ContainerRegistry = { address: string; server: DownloadServer; push(name: string, tag: string, files: Record<string, string>): PushedImage; remove(name: string, digest: string): void; engineEnvironment(): Record<string, string>; stop(): Promise<void> }` (M1-S3-T07)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)

**Goal.** A project with a custom image starts its workspaces from the stored digest, or not at all.

**Steps**
1. In `image-set.ts`, add the optional `custom` to `ImageSetRequest`, the request of `ensureWorkspaceImages`.
2. With `custom`, make the base image and the helper image as before. Then call `getCustomImage`, and make the workspace image from `customWorkspaceImageDefinition` with `customImageReference(custom)` and the name of the base image. A result other than `success` of `getCustomImage` ends the function with this result.
3. In `start-images.ts`, give `custom` from `settings.image`, `imageDigest` and `imageDigestAt` of the project record as `name`, `digest` and `at`, if the project has the three. The rules for the image of the last start stay as they are.
4. In `custom-start.test.ts`, use `openE2eLifecycle`. Write the three image fields with `parts.projects.update`. For the test of IMG-47, give `engineEnvironment()` of the registry as `env`, and change no file of the person.
5. The older system is the value `olderSystem` in the file "pins.json" of `tests/e2e/`. Its text has the form `<name>@<digest>`: the two parts are `settings.image` and `imageDigest`. If its test fails, copy the library that `ldd` names in the stage `bundle` of `bundle-programs.sh`. Install nothing in the custom image.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-47: the custom image comes before its workspace image` | `src/controller/images/image-set.test.ts` | The fake engine refuses `pull` with the text `manifest unknown`. The result is not `success` and has this text, and `calls()` has no `build` after the `pull`. |
| `IMG-47: a start without the stored digest makes no container` | `tests/e2e/custom-start.test.ts` | The test pushes an image to `startContainerRegistry`, writes its digest into the project, and removes the digest from the registry. `createWorkspace` is not `success`, its result as JSON text contains the first 12 hexadecimal digits of the digest, and `ps --all` shows no container of the workspace. |
| `IMG-8: the supervisor operates in the older system` | same | A workspace from `olderSystem` gets the state `running`, `ping` on its link gives `pong`, and `ldd --version` in the main container has `2.31` in its first line. |

**Acceptance**

```sh
bun test src/controller/images/image-set.test.ts
bun test tests/e2e/custom-start.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code of a start uses the name of a custom image with its tag.
- [ ] The tests remove their workspaces and the custom workspace images, and keep the image of the older system.

**Out of scope.** The selection and the update of the custom image by a person (M1-S5-T08).

### M2-S11-T04 Share one build between two starts

- Size: small
- Depends on: M2-S11-T02b
- Implements: none
- Secondary: IMG-23, IMG-24
- Read: docs/specs/hosts/images.md section 4.6
- Files: create `tests/e2e/shared-build.test.ts`
- Gives: none
- Uses:
  - `openE2eLifecycle` in `src/testing/e2e-lifecycle.ts`: `openE2eLifecycle(target: E2eTarget, options?: { change?(parts: LifecycleParts): Partial<LifecycleParts>; env?: Record<string, string> }): Promise<E2eLifecycle>` (M2-S11-T02b)
  - `LifecycleParts` in `src/controller/lifecycle/open-lifecycle.ts`: `type LifecycleParts = { clock: Clock; ids: IdSource; hosts: HostService; projects: ProjectRecords; refresher: Refresher; builder: ImageBuilder; images(host: LifecycleHost): Outcome<ProductBuild, string>; accessOf: HostServiceDeps["accessOf"]; agent: AgentCommands }` (M2-S11-T01)
  - `ProductBuild` in `src/controller/images/product-build.ts`: `type ProductBuild = { settings: BuildSettings; programs: MindheadFiles }` (M2-S11-T01)
  - `makeWorkspaceRecord` in `src/controller/lifecycle/create-workspace.ts`: `makeWorkspaceRecord(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<CreatedStart, string>>` (M2-S7-T02b)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `stopWorkspace` in `src/controller/lifecycle/stop.ts`: `stopWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "stopped" }, string>>` (M2-S8-T01)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)

**Goal.** Two real workspaces that start at the same time need one build, and a stop of the first one does not end it.

**Steps**
1. In `shared-build.test.ts`, use `openE2eLifecycle` for each test. With `change`, replace `images`: it calls `parts.images(host)` and adds one more file to `programs`, `/opt/mindhead/test-<random value>`, thus the images of the test are absent on the host.
2. The list of the asserts has the value of `--tag` of each command in `commands` whose first word is `build`.
3. Make two workspaces with `makeWorkspaceRecord`. Then call `startWorkspace` with `first_start` for the two, without a wait between them.
4. For IMG-24, wait for the first entry of the list with a limit of 60 seconds. Then call `stopWorkspace` for the first workspace, and wait for the second start.
5. If an assert fails because of a product file, do not change the assert. This card does not permit a change of that file: write a question with its path and the output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-23: two starts at the same time cause one build` | `tests/e2e/shared-build.test.ts` | The two workspaces are `running`. The list has at least one entry, and no `--tag` value is in it two times. The two records have the same `lifecycle.images.workspace`. |
| `IMG-24: a stop of one start does not end the build of the other` | same | With new programs, the first workspace is `stopped` and the second one is `running`. No `--tag` value is in the list two times, and the store has 0 failed starts. |

**Acceptance**

```sh
bun test tests/e2e/shared-build.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test deletes the images that it made and no other one.

**Common mistakes.** A build that starts again for the second workspace also gives `running`. The count of the `--tag` values shows the difference.

### M2-S11-T05 Show the programs and the limits of a started workspace

- Size: small
- Depends on: M2-S11-T02b
- Implements: none
- Secondary: IMG-2, IMG-4, PRJ-13
- Read: docs/specs/hosts/images.md section 4.2; docs/specs/controller/projects.md requirement PRJ-13
- Files: create `tests/e2e/started-workspace.test.ts`
- Gives: none
- Uses:
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `openE2eLifecycle` in `src/testing/e2e-lifecycle.ts`: `openE2eLifecycle(target: E2eTarget, options?: { change?(parts: LifecycleParts): Partial<LifecycleParts>; env?: Record<string, string> }): Promise<E2eLifecycle>` (M2-S11-T02b)
  - `ProjectRecords` in `src/controller/projects/project-records.ts`: `interface ProjectRecords { list(): StoredProject[]; get(id: string): Found<StoredProject>; add(id: string, make: (names: string[]) => Outcome<ProjectInput, string>): Promise<Outcome<StoredProject, string>>; update(id: string, change: ProjectChange): Promise<Outcome<StoredProject, string>> }` (M1-S5-T03b)
  - `WorkspaceValues` in `src/controller/projects/workspace-values.ts`: `type WorkspaceValues = { host: string; harness: string; model: string; nested: boolean; networkMode: "open" | "public" | "allowlist"; allow: string[]; memoryMb: Found<number>; cpus: Found<number>; pids: number }` (M1-S5-T06)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)

**Goal.** A real workspace has its programs in the one directory of Mindhead, the processor type of its host and the limits of its own values.

**Steps**
1. Create `started-workspace.test.ts` with `openE2eLifecycle`. Write the setting `memoryMb: 2048` into the project with `parts.projects.update`. Make workspace A with `values: { memoryMb: found(1024) }` and workspace B without `values`. Run each command with an engine `exec` in the main container.
2. The supervisor is the process whose `/proc/<pid>/cmdline` has the word `supervisor` after the path of its program. Read its program with `readlink /proc/<pid>/exe`.
3. The `mindhead` command of the agent is the same file as the program of the supervisor. Search all program files with `find / -xdev -type f -name 'mindhead*' -perm /111`.
4. If an assert fails because of a product file, do not change the assert. This card does not permit a change of that file: write a question with its path and the output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-2: the supervisor and the agent command are below the Mindhead directory` | `tests/e2e/started-workspace.test.ts` | The program of the supervisor is `/opt/mindhead/bin/mindhead`. The search prints this path, and each printed path starts with `/opt/mindhead/`. |
| `IMG-4: a workspace starts from the images of its processor type` | same | The state is `running`, and `uname -m` in the main container is equal to `uname -m` on the host. |
| `PRJ-13: each workspace has its own limit or that of the project` | same | `HostConfig.Memory` is 1073741824 for A and 2147483648 for B. |

**Acceptance**

```sh
bun test tests/e2e/started-workspace.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test removes the two workspaces, also after a failure.

**Out of scope.** The build of `arm64` images: this test shows the processor type of the machine that runs it.

### M2-S11-T06 Refresh the origin while a workspace runs

- Size: medium
- Depends on: M2-S11-T02b
- Implements: none
- Secondary: GIT-2, GIT-3
- Read: docs/specs/workspaces/git-flow.md section 4.2
- Files: create `src/controller/components/project-count.ts`; create `src/controller/components/project-count.test.ts`; change `src/controller/components/start-controller.ts`; create `tests/e2e/refresh.test.ts`
- Gives:
  - `countRunningOfProject` in `src/controller/components/project-count.ts`: `countRunningOfProject(store: Store, projectId: string): number`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId` (M0-S3-T02b)
  - `createRefresher` in `src/controller/git-flow/refresh.ts`: `createRefresher(deps: RefresherDeps): Refresher` (M1-S5-T09)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands }): Promise<Outcome<Controller, string>>` (M2-S7-T11)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string): Promise<GitServer>` (M1-S5-T02)
  - `openE2eLifecycle` in `src/testing/e2e-lifecycle.ts`: `openE2eLifecycle(target: E2eTarget, options?: { change?(parts: LifecycleParts): Partial<LifecycleParts>; env?: Record<string, string> }): Promise<E2eLifecycle>` (M2-S11-T02b)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `stopWorkspace` in `src/controller/lifecycle/stop.ts`: `stopWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "stopped" }, string>>` (M2-S8-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)

**Goal.** The mirror of a project follows its origin while a workspace of the project runs, and an origin that stopped does not stop a start.

**Steps**
1. In `project-count.ts`, export `countRunningOfProject`. It counts the workspace records of the project with the state `running`, also an adopted one, as the count of the host does. It reads the store at each call.
2. In `start-controller.ts`, give this function as `countRunning` to `createRefresher`. Until now, the count was 0.
3. In `refresh.test.ts`, make an origin with `startGitServer` and a workspace in `openE2eLifecycle`. Then make a second `createRefresher` with a `TestClock` as `clock`, `parts.projects` as `records`, `deps.dirs` as `directories` and `countRunningOfProject` as `countRunning`, and call its `start()`. Thus the test does not wait for 2 minutes.
4. After `advance(120000)`, wait for the new commit in the mirror with a limit of 20 seconds of real time. Read it with `rev-parse refs/heads/main` in `controllerFiles(deps.dirs).mirror(projectId)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-2: only running workspaces of the project count` | `src/controller/components/project-count.test.ts` | The project has two `running` workspaces, one of them adopted, and a `stopped` one. The count is 2. For a different project it is 0. |
| `GIT-2: a running workspace starts the interval` | `tests/e2e/refresh.test.ts` | A new commit is at the origin. After `advance(120000)`, the mirror has it and `requests()` has new entries. After `stopWorkspace`, a further commit and `advance(240000)`, `requests()` has no new entry. |
| `GIT-3: a workspace starts while the origin is stopped` | same | After `stop()` of the git server, `createWorkspace` gives `success`, and the state is `running`. `baseCommit` is the last commit of the mirror, and the project record has a `refreshFailure` that is not empty. |

**Acceptance**

```sh
bun test src/controller/components/project-count.test.ts
bun test tests/e2e/refresh.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `start-controller.ts` has no other count for the refresher.

### M2-S11-T07 Show the origin in the repository volume

- Size: small
- Depends on: M2-S11-T02b
- Implements: none
- Secondary: DAT-26, DAT-28
- Read: docs/specs/interfaces/data-model.md requirements DAT-26 and DAT-28
- Files: change `tests/e2e/repository-volume.test.ts`
- Gives: none
- Uses:
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `syncWorkspace` in `src/controller/git-flow/sync.ts`: `syncWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<SyncAnswer, string>>` (M2-S7-T09)
  - `repositoryVolumeName` in `src/controller/data-model/object-names.ts`: `repositoryVolumeName(projectId: string): string` (M2-S1-T08)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `openE2eLifecycle` in `src/testing/e2e-lifecycle.ts`: `openE2eLifecycle(target: E2eTarget, options?: { change?(parts: LifecycleParts): Partial<LifecycleParts>; env?: Record<string, string> }): Promise<E2eLifecycle>` (M2-S11-T02b)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)

**Goal.** Each workspace reads the commits of its own origin, and only the helper container writes them.

**Steps**
1. In `repository-volume.test.ts`, make two projects with one local origin each, and one workspace of each project in one `openE2eLifecycle`.
2. Read the commits with `git -C /mindhead/repo rev-parse refs/heads/main` in the main container.
3. For DAT-28, read the length of `commands`, add a commit to the first origin, and call `syncWorkspace` for its workspace. Find each later command with the word `create` and the name of the repository volume in an argument.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-26: each workspace has the commits of its own origin` | `tests/e2e/repository-volume.test.ts` | Each workspace prints the commit of `main` of its origin, and the two commits are different. `Mounts` of each main container has `repositoryVolumeName` of its project at `/mindhead/repo` with `RW` `false`. |
| `DAT-28: a refresh writes only through a helper container` | same | After `syncWorkspace`, the workspace prints the new commit. Exactly one later command is a `create` with the volume, and it has the label `mindhead.role=helper`. |

**Acceptance**

```sh
bun test tests/e2e/repository-volume.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] After the test, no helper container of the two projects is there.

### M2-S11-T08 Refuse or continue a start by what the host told

- Size: small
- Depends on: M2-S11-T02
- Implements: none
- Secondary: HST-43, HST-53, HST-56, ENG-11
- Read: docs/specs/hosts/hosts.md requirements HST-43, HST-53 and HST-56; docs/specs/hosts/engine-results.md requirement ENG-11
- Files: create `src/controller/lifecycle/start-refusal.test.ts`
- Gives: none
- Uses:
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; before: BeforeStart; keep: boolean; hello?: HelloAnswer; targets: AuditTarget[] }` (M2-S7-T12)
  - `LifecycleHost` in `src/controller/lifecycle/start.ts`: `type LifecycleHost = { host: HostRecord; access: EngineAccess; engine: HostEngine; status(): HostStatus }` (M2-S7-T01)
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number; load?: HostLoad }` (M1-S2-T11)
  - `HostLoad` in `src/controller/hosts/load.ts`: `type HostLoad = { processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number>; startsInProgress: number; failedStarts: number }` (M1-S2-T11)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `productImages` in `src/controller/lifecycle/start-images.ts`: `productImages(builder: ImageBuilder, values: (host: LifecycleHost) => Outcome<ProductBuild, string>): StartImages` (M2-S11-T01)
  - `createImageBuilder` in `src/controller/images/image-builder.ts`: `createImageBuilder(): ImageBuilder` (M1-S3-T04)
  - `productBuild` in `src/controller/images/product-build.ts`: `productBuild(settings: GlobalSettings, programs: MindheadFiles, processor: BuildSettings["processor"]): Outcome<ProductBuild, "file_not_readable" | "no_certificate">` (M2-S11-T01)
  - `DEFAULT_GLOBAL_SETTINGS` in `src/shared/global-settings.ts`: `const DEFAULT_GLOBAL_SETTINGS: GlobalSettings` (M1-S5-T11)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A start makes no object after a read without an answer, and a load value that is not known does not stop it.

**Steps**
1. In `start-refusal.test.ts`, replace `hostOf` of the bench: it gives the host of the bench with a changed `status()`. Each test changes one value of the status and leaves the others good.
2. For the network, use `answer` of the bench engine for `["network", "ls"]` and `["network", "inspect"]` with `unknown("timeout", "x")`. The bench writes a call of `inspect(kind, name)` as the words `<kind> inspect <name>`.
3. For the image, call the function of `productImages` with a `StartContext` of a bench workspace, the kind `first_start` and `productBuild` with the default settings and no programs. Its `host.access` has the `program` of `makeFakeEngine("podman")` and a `TestClock`.
4. There, the rule for `["image", "inspect"]` has the answer `{ hang: true }`. Wait until `calls()` has `image inspect`, then call `clock.advance(60000)`, the limit of a read.
5. If an assert fails because of a product file, do not change the assert. This card does not permit a change of that file: write a question with its path and the output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-43: a start continues without a load value` | `src/controller/lifecycle/start-refusal.test.ts` | `processorLoad`, `freeMemoryBytes` and `freeVolumeBytes` of `load` have `known: false`. `createWorkspace` gives `success`, and the state is `running`. |
| `HST-53: a host whose mark is not known gets no object` | same | `facts.mark` has `known: false`. `createWorkspace` gives `failure` with `mark_not_known`. The store has 0 workspaces, and `engine.calls()` is empty. |
| `HST-56: a host without seccomp gets no container` | same | `facts.engine.seccomp` has the value `false`, and then `known: false`. The results are `failure` with `seccomp_absent` and `seccomp_not_known`, each message contains `seccomp`, and `engine.calls()` is empty. |
| `ENG-11: a network that is not known is not made again` | same | The start is not `success`, and no call starts with `network create`. |
| `ENG-11: an image that is not known is not built` | same | The result is `unknown`, and `calls()` of the fake engine has no `build`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/start-refusal.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test changes no product file.

### M2-S11-T09 Show the three results of a call to a supervisor

- Size: small
- Depends on: none
- Implements: none
- Secondary: ENG-1, ENG-35
- Read: docs/specs/hosts/engine-results.md requirements ENG-1 and ENG-35
- Files: create `src/controller/transport/supervisor-results.test.ts`
- Gives: none
- Uses:
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number; owner?: OwnershipRecord }): Promise<LinkPair & { ownerFile: string; connectAs(controllerId: string): Promise<Outcome<WorkspaceLink>> }>` (M2-S9-T04)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `requestSupervisorReport` in `src/controller/transport/supervisor-report.ts`: `requestSupervisorReport(link: WorkspaceLink): Promise<Outcome<KernelStatus>>` (M2-S6-T12)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `encodeFrame` in `src/shared/link/frames.ts`: `encodeFrame(frame: Frame): Outcome<Uint8Array, "too_large">` (M2-S5-T01)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A call to a supervisor gives success, failure or not known, and silence is never a failure.

**Steps**
1. In `supervisor-results.test.ts`, use `makeLinkPair()` for the test of ENG-1. It has the real supervisor and the real link.
2. For the call without an answer, let `filter` drop each frame to the controller. Then move the clock by the limit of the request in `LINK_CATALOG`.
3. For ENG-35, open a new `WorkspaceLink` to `startTestSupervisor` for each answer. The script gives one of three answers to `supervisor.report`: `{ silent: true }`, `{ ok: "text" }`, and `{ raw: <text> }` with the first 10 bytes of an `encodeFrame` answer as hexadecimal digits. The last one is an answer that has no end.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-1: a call to a supervisor has three results` | `src/controller/transport/supervisor-results.test.ts` | `requestRead(link, "supervisor.log", {}, 1)` gives `success`. `requestRead(link, "term.read", { terminal: "absent" }, 1)` gives `failure`. `supervisor.log` with the dropped answer gives `unknown` with the cause `timeout` after `clock.advance(5000)`. |
| `ENG-35: a supervisor without a readable answer is not known` | same | Each of the three answers gives the kind `unknown` from `requestSupervisorReport`, at the latest after `clock.advance(10000)`. No result is `failure`. |

**Acceptance**

```sh
bun test src/controller/transport/supervisor-results.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test changes no product file.

### M2-S11-T10 Give the output of each container of a workspace

- Size: medium
- Depends on: M2-S11-T02b
- Implements: none
- Secondary: DGN-15, DGN-50
- Read: docs/specs/quality/diagnostics.md requirements DGN-15, DGN-46 and DGN-50
- Files: create `src/controller/diagnostics/container-outputs.ts`; create `src/controller/diagnostics/container-outputs.test.ts`; create `tests/e2e/workspace-output.test.ts`
- Gives:
  - `workspaceOutputs` in `src/controller/diagnostics/container-outputs.ts`: `workspaceOutputs(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ container: string; output: { known: true; text: OutsideText } | { known: false; cause: string } }[], string>>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `containerOutput` in `src/controller/diagnostics/request-errors.ts`: `containerOutput(read: () => Promise<Outcome<string>>): Promise<{ known: true; text: OutsideText } | { known: false; cause: string }>` (M0-S4-T07)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `openE2eLifecycle` in `src/testing/e2e-lifecycle.ts`: `openE2eLifecycle(target: E2eTarget, options?: { change?(parts: LifecycleParts): Partial<LifecycleParts>; env?: Record<string, string> }): Promise<E2eLifecycle>` (M2-S11-T02b)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)

**Goal.** A person can read the last output of each container of a workspace, and the log of a supervisor has nothing of their work.

**Steps**
1. In `container-outputs.ts`, export `workspaceOutputs`. It lists the containers with `ps --all --filter label=mindhead.workspace=<id> --format {{.Names}}`. A list or a host without an answer gives this result, never an empty list.
2. For each container, call `containerOutput` with a read of `logs --tail 40 <name>` through `engine.read`. Its text is the standard output and then the standard error of the command. One read without an answer does not stop the others.
3. The entries are in the sequence of the names. A container without output has `known: true` and an empty text.
4. In `workspace-output.test.ts`, start a workspace with `openE2eLifecycle` and `values` `{ networkMode: "public" }`. Its task prompt is `zq91-prompt`. With `requestChange`, send `term.open` for the terminal `zq` with `argv` `["echo", "zq92-output"]`, `cwd` `/workspace`, 80 columns, 24 rows and `env` `{ ZQ_SECRET: "zq93-secret" }`.
5. Write the file `/workspace/zq94-file` with an engine `exec`. Then send one request that fails, `term.read` for the terminal `absent`, and read `supervisor.log` with `requestRead`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-15: an output without an answer is not known` | `src/controller/diagnostics/container-outputs.test.ts` | `logs` of the main container gives `unknown("timeout", "time limit")`, and that of the gate gives `abc`. The entry of the main container has `known: false` and a cause that contains `time limit`. The entry of the gate has the text `abc`. |
| `DGN-15: a list without an answer is not an empty list` | same | `ps` gives `unknown`. The result has the kind `unknown`. |
| `DGN-15: each container of a real workspace gives its output` | `tests/e2e/workspace-output.test.ts` | The names of the entries are `main` and `gate` of `workspaceNames(id)`, and each output has `known: true`. |
| `DGN-50: the log of a real supervisor has no work of the person` | same | The text is not empty and contains `term.read`. It contains none of the words `zq91`, `zq92`, `zq93` and `zq94`. |

**Acceptance**

```sh
bun test src/controller/diagnostics/container-outputs.test.ts
bun test tests/e2e/workspace-output.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The outputs go to the caller only: the function writes them to no log.

**Out of scope.** The command `mindhead logs` (M3-S2) and the page of the window.

### M2-S11-T11 Add the demonstration of the carried parts

- Size: small
- Depends on: M2-S11-T03, M2-S11-T04, M2-S11-T05, M2-S11-T06, M2-S11-T07, M2-S11-T08, M2-S11-T09, M2-S11-T10
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s11.ts`
- Gives: none
- Uses:
  - `openDemoController` in `scripts/dev/demo-controller.ts`: `openDemoController(options: { home: string; agent: AgentCommands }): Promise<Controller & { lifecycle: LifecycleDeps }>` (M2-S7-T15b)
  - `AgentCommands` in `src/controller/lifecycle/agent-start.ts`: `type AgentCommands = { first(text: string): string[]; resume(): string[]; env: Record<string, string>; promptRoute: "argument" | "terminal" }` (M2-S7-T11)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string): Promise<GitServer>` (M1-S5-T02)
  - `workspaceOutputs` in `src/controller/diagnostics/container-outputs.ts`: `workspaceOutputs(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ container: string; output: { known: true; text: OutsideText } | { known: false; cause: string } }[], string>>` (M2-S11-T10)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)

**Goal.** One script shows what a person gets from the carried parts, and the milestone still passes.

**Steps**
1. Create `demo-m2-s11.ts` with a temporary `MINDHEAD_HOME`. Step 1 writes a `build.caFile` that is absent into the settings file, `globalSettings` of `controllerFiles`, before the controller opens. It requests a workspace and prints the failure, which has the path. Then it writes `{}` and waits until `lifecycle.settings()` has no `caFile`.
2. Step 2 makes a project from `startGitServer`, stops this server, starts a workspace, and prints `running` and the cause of the failed refresh.
3. Step 3 prints the name and the first output line of each container of this workspace. Step 4 closes the controller, writes the text `{` into the settings file, opens a new controller, requests a workspace, and prints the refusal with the path of the file.
4. Print `STEP <n> OK: <text>` for each step and `M2-S11 DEMO PASSED` at the end. Exit with 1 at the first step that fails. Remove all engine objects in each case.
5. If the demonstration of the milestone below `scripts/demo/` fails, do not change it: write a question with the step and its output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s11.ts
bun scripts/demo/m2.ts
bun run trace M2-S11
bun run check
```

Expected: four lines that start with `STEP 1 OK` to `STEP 4 OK` and the last line `M2-S11 DEMO PASSED`; six lines that start with `STEP 1 OK` to `STEP 6 OK` and the last line `M2 DEMO PASSED`; `0 requirements without a test`; exit code 0.

**Done when**
- [ ] The two scripts leave no container, volume or network that they made.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S11
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s11.ts
bun scripts/demo/m2.ts
```

Expected: each script prints `STEP <n> OK` for each step. The last lines are `M2-S11 DEMO PASSED` and `M2 DEMO PASSED`.
