# M2-S7 Workspace start

Milestone: M2 workspace
Sprint: M2-S7
Depends on: M2-S6
Requirements: ENG 21, 23; GIT 17-24; LFC 1-24, 37-40, 42, 44-46, 52, 54-57
Specifications: docs/specs/hosts/engine-results.md, docs/specs/workspaces/git-flow.md, docs/specs/workspaces/lifecycle.md
Tasks: 22
New dependencies: none

## Goal

One call makes a workspace from a project and brings it to the state `running`, with the repository on its branch and an agent program in its terminal.
The store has each step before it occurs, thus a controller that stops during a start continues it after its restart.
A failed start stops its containers and gives a person the cause.

## Prerequisites

The earlier sprints give the containers, the audit, the gate and the link.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
bun run trace M2-S6
```

Expected: exit code 0; `true`; `0 requirements without a test`.

## Deliveries

- D1: `startWorkspace` writes its intention to the store, makes the objects, runs the audit, opens the link and reaches the state `running` (LFC-10 to LFC-16, LFC-42, LFC-44) (M2-S7-T01, M2-S7-T01b, M2-S7-T01c, M2-S7-T02, M2-S7-T02b, M2-S7-T02c, M2-S7-T03, M2-S7-T04, M2-S7-T11)
- D2: The repository of the project is in `/workspace` on the workspace branch (GIT-17 to GIT-24) (M2-S7-T06, M2-S7-T06b, M2-S7-T07, M2-S7-T07b, M2-S7-T08, M2-S7-T09)
- D3: A controller that stops during a start continues from the store after its restart (LFC-17 to LFC-24, LFC-45, LFC-46) (M2-S7-T07, M2-S7-T12, M2-S7-T13)
- D4: The shown state never says `stopped` because a read failed (LFC-7 to LFC-9, ENG-21, ENG-23) (M2-S7-T14)
- D5: A failed start gives the explanation of LFC-37 to LFC-40 (M2-S7-T04, M2-S7-T05)
- D6: The setup command of a project runs one time, before the agent (M2-S7-T10)

## Tasks

### M2-S7-T01 Start a workspace up to the state running

- Size: medium
- Depends on: none
- Implements: LFC-3
- Read: docs/specs/workspaces/lifecycle.md sections 4.1, 4.2 and 4.5
- Files: create `src/shared/records/lifecycle-data.ts`; change `src/shared/records/projects.ts`; create `src/controller/lifecycle/start.ts`; create `src/controller/lifecycle/start.test.ts`; create `src/testing/lifecycle-bench.ts`; create `src/testing/test-agent.sh`
- Gives:
  - `LifecycleData` in `src/shared/records/lifecycle-data.ts`: `type LifecycleData = { taskPrompt: string; attempt: number; adopted: boolean; promptTyped: boolean; stopCause?: StopCause; pendingExplanation?: string; agentOp?: string; images?: { workspace: string; helper: string }; mainEnd?: MainEnd }`
  - `StopCause` in `src/shared/records/lifecycle-data.ts`: `type StopCause = "failed_start" | "stop_command" | "removal_command"`
  - `MainEnd` in `src/shared/records/lifecycle-data.ts`: `type MainEnd = { exitCode: number | null; outOfMemory: boolean; endedAt: number }`
  - `lifecycleOf` in `src/shared/records/lifecycle-data.ts`: `lifecycleOf(record: { lifecycle?: LifecycleData }): LifecycleData`
  - `StartStep` in `src/controller/lifecycle/start.ts`: `type StartStep = { name: "images" | "repository" | "containers" | "audit" | "checkout" | "nested_engine" | "setup" | "agent"; run(context: StartContext): Promise<Outcome<true>> }`
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; hello?: HelloAnswer; targets: AuditTarget[] }`
  - `LifecycleHost` in `src/controller/lifecycle/start.ts`: `type LifecycleHost = { host: HostRecord; access: EngineAccess; engine: HostEngine; status(): HostStatus }`
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[] }`
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>`
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { deps: LifecycleDeps; clock: TestClock; engine: BenchEngine; directory: string; addWorkspace(change?: Partial<WorkspaceRecord>): Promise<string>; read(workspaceId: string): WorkspaceRecord; stop(): Promise<void> }`
  - `BenchEngine` in `src/testing/lifecycle-bench.ts`: `class BenchEngine implements HostEngine { calls(): string[][]; hold(words: string[]): () => void; answer(words: string[], outcome: Outcome<unknown>, times?: number): void; setContainer(name: string, state: { running: boolean; exitCode?: number; outOfMemory?: boolean } | "absent"): void }`
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: { directory?: string; steps?: readonly StartStep[] }): Promise<LifecycleBench>`
- Uses:
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId` (M0-S3-T02b)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ProjectRecords` in `src/controller/projects/project-records.ts`: `interface ProjectRecords { list(): StoredProject[]; get(id: string): Found<StoredProject>; add(id: string, make: (names: string[]) => Outcome<ProjectInput, string>): Promise<Outcome<StoredProject, string>>; update(id: string, change: ProjectChange): Promise<Outcome<StoredProject, string>> }` (M1-S5-T03b)
  - `Refresher` in `src/controller/git-flow/refresh.ts`: `interface Refresher { refresh(projectId: string): Promise<Outcome<true, GitRefusal | "not_found">>; baseForStart(projectId: string, branch: string): Promise<Outcome<StartBase, "no_base_commit" | "not_found">>; start(): void; stop(): Promise<void> }` (M1-S5-T09)
  - `HostRecord` in `src/shared/records/hosts.ts`: `type HostRecord = { id: string; name: string; ssh?: { target: string; port?: number; identityFile?: string }; engine?: "podman" | "docker"; logins: boolean; maxWorkspaces: number; mark?: string; lastGoodCheck?: number }` (M0-S3-T02)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number; load?: HostLoad }` (M1-S2-T11)
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { protocol: unknown; instance: string; revision: number; supports: string[]; needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; terminals?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; repository?: unknown; prompted?: unknown }` (M2-S5-T02b)
  - `StartKind` in `src/controller/images/select-image.ts`: `type StartKind = "first_start" | "restart_by_person" | "other_start"` (M1-S4-T07)
  - `AuditTarget` in `src/controller/containers/startup-sequence.ts`: `type AuditTarget = { name: string; role: ContainerRole }` (M2-S1-T14)

**Goal.** One function runs the steps of a start and stores each state before the first engine command that belongs to it, and a bench makes each later test of the lifecycle possible.

**Steps**
1. In `lifecycle-data.ts`, export the three types and a `zod` schema. In `projects.ts`, add the optional field `lifecycle` with this schema to the workspace record (addition to the specification: the names of these fields).
2. It is optional, so that the records of earlier tests stay correct. `attempt` starts at 1. Export `lifecycleOf` from `lifecycle-data.ts`: it gives the field, and throws a `Bug` for a record without it.
3. In `start.ts`, export the four types and `startWorkspace`. It gets the host with `hostOf`; its failure `host_not_online` ends the call. It stores the state `creating`, then runs `deps.steps` in sequence, and stores `running` after the last one. The next cards add the rules between these parts.
4. A `failure` or an `unknown` of a step ends the list and goes back to the caller, with the message `<step name>: <message>`. A write of the store that fails ends the start before the next engine command.
5. In `lifecycle-bench.ts`, `BenchEngine` keeps its objects and its call list in files of the bench directory, thus a second process sees them. `create`, `start`, `stop`, `rm` and `inspect` have their usual effect; each other command succeeds with an empty output. `hold` stops at the first call that starts with these words until its result is called. `answer` sets an outcome.
6. `makeLifecycleBench` has a real store with all record kinds, a `TestClock`, one host that is online, one project with a local git repository, and the steps of its parameter. `addWorkspace` writes `lifecycle` and the network mode `open` in `startSettings`, if `change` has no other value.
7. With `directory`, it opens the data of an earlier bench again. `stop` closes the store and removes the directory, unless the caller gave it.
8. `test-agent.sh` appends its arguments as one line to `/home/agent/test-agent.log`. With `--continue` it exits with 1 if `/home/agent/test-agent.conversation` is absent. Else it makes that file and waits for input.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-3: a step that is not known does not give running` | `src/controller/lifecycle/start.test.ts` | For each of three steps, the step gives `failure("x", "text")` and then `unknown("timeout", "text")`. The message is `<step name>: text`, the later steps ran 0 times, and the state is not `running`. |
| `LFC-3: running comes after the last step` | same | Three steps give `success`. The changes of the state are `creating`, `running` in this sequence, and the result is `success`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/start.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `start.ts` contains no engine command: it knows only `StartStep`.
- [ ] The bench waits for no real time.

**Out of scope.** The links and the end of the process (M2-S7-T01b). The production steps (M2-S7-T01c). The guard of the transitions (M2-S7-T02). The failed start (M2-S7-T04).

### M2-S7-T01b Give each workspace one link

- Size: medium
- Depends on: M2-S7-T01
- Implements: none
- Secondary: LFC-3, LFC-11
- Read: docs/specs/workspaces/lifecycle.md section 4.2
- Files: create `src/controller/lifecycle/workspace-links.ts`; create `src/controller/lifecycle/workspace-links.test.ts`; change `src/controller/lifecycle/start.ts`; change `src/testing/lifecycle-bench.ts`; create `src/testing/fixtures/lifecycle/controller-child.ts`
- Gives:
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { connect(workspaceId: string): Promise<Outcome<HelloAnswer>>; get(workspaceId: string): Found<WorkspaceLink>; close(workspaceId: string): void; onEnd(run: (workspaceId: string, cause: string) => void): () => void }`
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks }`
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId projectId deps clock engine directory addWorkspace read stop`
  - `LinkCall` in `src/testing/lifecycle-bench.ts`: `type LinkCall = { method: string; id: number; params: unknown }`
  - `runControllerChild` in `src/testing/lifecycle-bench.ts`: `runControllerChild(directory: string, words: string[]): { waitFor(line: string): Promise<void>; kill(): Promise<void> }`
  - `BenchOptions` in `src/testing/lifecycle-bench.ts`: `type BenchOptions = { directory?: string; steps?: readonly StartStep[]; hosts?: number; workspaces?: number; supervisor?: SupervisorScript; faults?: StoreFaults }`
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[] }` (M2-S7-T01)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { deps: LifecycleDeps; clock: TestClock; engine: BenchEngine; directory: string; addWorkspace(change?: Partial<WorkspaceRecord>): Promise<string>; read(workspaceId: string): WorkspaceRecord; stop(): Promise<void> }` (M2-S7-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: { directory?: string; steps?: readonly StartStep[] }): Promise<LifecycleBench>` (M2-S7-T01)
  - `BenchEngine` in `src/testing/lifecycle-bench.ts`: `class BenchEngine implements HostEngine { calls(): string[][]; hold(words: string[]): () => void; answer(words: string[], outcome: Outcome<unknown>, times?: number): void; setContainer(name: string, state: { running: boolean; exitCode?: number; outOfMemory?: boolean } | "absent"): void }` (M2-S7-T01)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { protocol: unknown; instance: string; revision: number; supports: string[]; needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; terminals?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; repository?: unknown; prompted?: unknown }` (M2-S5-T02b)
  - `ByteProcess` in `src/controller/transport/host-command.ts`: `type ByteProcess = { write(bytes: Uint8Array): void; onBytes(run: (bytes: Uint8Array) => void): void; onEnd(run: (cause: string) => void): void; kill(): void }` (M2-S5-T06b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `SupervisorScript` in `src/testing/test-supervisor.ts`: `type SupervisorScript = { protocol: number; instance: string; supports: string[]; needs: string[]; answers: Record<string, ScriptedAnswer[]>; onStart?: ScriptedStep[] }` (M2-S5-T04)
  - `TestSupervisor` in `src/testing/test-supervisor.ts`: `type TestSupervisor = { argv: string[]; received(): Promise<{ method: string; id: number; params: unknown }[]>; answers(): Promise<unknown[]>; send(step: ScriptedStep): Promise<void>; stop(): Promise<void> }` (M2-S5-T04)
  - `StoreFaults` in `src/controller/store/faults.ts`: `type StoreFaults = { failAtWrite?: number; killAtWrite?: number; refuseCommit?: boolean; delayMs?: number; pause?: SharedArrayBuffer }` (M0-S2-T05)

**Goal.** The lifecycle has one link for each workspace, and a test can end a controller process at each moment.

**Steps**
1. In `workspace-links.ts`, export `WorkspaceLinks`. Its constructor gets `{ clock: Clock; open: (workspaceId: string) => Outcome<ByteProcess> }`. It keeps one `WorkspaceLink` for each workspace. `get` gives it if it is there.
2. `connect` starts the link, or uses the one that is there, and resolves with the answer to `hello` at the state `open`. Without this state in 60000 ms (addition to the specification), or at the state `refused`, it gives `unknown("no_answer", <cause>)` and closes the link.
3. `close` ends the link and forgets it. `onEnd` gets a link that went from `open` to `down`, with the cause. A link that `close` ended calls no `onEnd`.
4. Add `links` to `LifecycleDeps`. In the bench, each link gets the streams of `startTestSupervisor` with the script of `setSupervisor`. The default script answers each request of a start with a success, and `hello` has no terminal. `received` has all requests of all links in sequence.
5. `controller-child.ts` gets a directory, then optionally `--hold <word>`, then `start <id>`. It opens this bench with one step `containers` that calls `change(["create", "x"])`. `--hold` holds the first engine command or link request with this first word.
6. The child prints `ready`, `state <state>` at each change of a stored state, and `held` at a held command. `runControllerChild` starts it, and `kill` sends `SIGKILL`.
7. Export `BenchOptions`: `hosts` online hosts and `workspaces` records in the state `running` (default 1 and 0), `supervisor` for `setSupervisor`, and `faults` for the store. `hostId` and `projectId` are the first ones. `commands` has the calls of `engine` with their time of `clock`. `supervisor` gives the test supervisor of an open link and throws without one.
8. `restartController` closes each link and the store, opens the store of the directory again, and puts a new `LifecycleDeps` into `deps`. The objects of the engine and its call list stay.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-3: the store has creating before the first engine command` | `src/controller/lifecycle/workspace-links.test.ts` | The child runs with `--hold create` and `start <id>`. After the line `held`, `kill()` ends the child. The store of the directory has the state `creating`. |
| `LFC-3: a workspace has one link` | same | Two calls of `connect` for one workspace give the same `hello` instance, and `received()` has one `hello`. |
| `LFC-11: a supervisor without an answer is not known` | same | `hello` has the answer `{ silent: true }`. After `clock.advance(60000)`, `connect` gives `unknown` with the kind of cause `no_answer`, and `get` finds nothing. |
| `LFC-3: the bench gives a second controller the same data` | same | `makeLifecycleBench({ hosts: 2, workspaces: 3 })` has 2 hosts and 3 `running` records. After `clock.advance(5)` and one `change`, the last entry of `commands()` has the time of `clock.now()`. After `restartController()`, `deps` is a new object with the same 3 records, and `commands()` is equal. |

**Acceptance**

```sh
bun test src/controller/lifecycle/workspace-links.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `onEnd` runs one time for each link that ends.

### M2-S7-T01c Give the start its first steps

- Size: medium
- Depends on: M2-S7-T01b
- Implements: none
- Secondary: LFC-3
- Read: docs/specs/hosts/images.md requirements IMG-27 and IMG-48 to IMG-50
- Files: create `src/controller/lifecycle/start-steps.ts`; create `src/controller/lifecycle/start-images.ts`; create `src/controller/lifecycle/start-images.test.ts`; change `src/controller/lifecycle/start.ts`; change `src/testing/lifecycle-bench.ts`; change `src/testing/fixtures/lifecycle/controller-child.ts`
- Gives:
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages): StartStep[]`
  - `networkInputOf` in `src/controller/lifecycle/start.ts`: `networkInputOf(deps: LifecycleDeps, record: WorkspaceRecord): Outcome<WorkspaceNetworkInput, "bad_rule">`
  - `StartImages` in `src/controller/lifecycle/start-images.ts`: `type StartImages = (context: StartContext) => Promise<Outcome<{ workspace: string; helper: string }>>`
  - `productImages` in `src/controller/lifecycle/start-images.ts`: `productImages(builder: ImageBuilder, values: () => { settings: BuildSettings; programs: MindheadFiles }): StartImages`
- Uses:
  - `StartStep` in `src/controller/lifecycle/start.ts`: `type StartStep = { name: "images" | "repository" | "containers" | "audit" | "checkout" | "nested_engine" | "setup" | "agent"; run(context: StartContext): Promise<Outcome<true>> }` (M2-S7-T01)
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; hello?: HelloAnswer; targets: AuditTarget[] }` (M2-S7-T01)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks }` (M2-S7-T01b)
  - `ensureWorkspaceImages` in `src/controller/images/image-set.ts`: `ensureWorkspaceImages(builder: ImageBuilder, request: ImageSetRequest): Promise<ImageResult<ImageSet>>` (M1-S3-T15)
  - `selectImage` in `src/controller/images/select-image.ts`: `selectImage(question: ImageQuestion): Outcome<SelectedImage, "last_image_absent" | "last_image_not_known">` (M1-S4-T07)
  - `createWorkspaceObjects` in `src/controller/containers/workspace-objects.ts`: `createWorkspaceObjects(engine: HostEngine, ids: IdSource, input: WorkspaceObjectsInput): Promise<Outcome<{ targets: AuditTarget[] }, ObjectReason>>` (M2-S3-T10b)
  - `createAudit` in `src/controller/containers/audit.ts`: `createAudit(deps: AuditDeps): Audit` (M2-S2-T07)
  - `auditRecorder` in `src/controller/containers/audit-record.ts`: `auditRecorder(store: Store, workspaceId: string): (result: AuditResult) => Promise<Outcome<true, string>>` (M2-S2-T08)
  - `linkKernelReport` in `src/controller/containers/kernel-report.ts`: `linkKernelReport(link: WorkspaceLink): KernelReportSource` (M2-S5-T14)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `gateRules` in `src/controller/network-access/rule-sources.ts`: `gateRules(mode: "public" | "allowlist", sources: RuleSources): Outcome<GateRules, "bad_rule">` (M2-S3-T09)
  - `WorkspaceNetworkInput` in `src/controller/network-access/workspace-access.ts`: `type WorkspaceNetworkInput = { mode: "open" } | { mode: "public" | "allowlist"; rules: GateRules }` (M2-S3-T10)

**Goal.** The first three steps of a start use the parts of the earlier sprints.

**Steps**
1. In `start-images.ts`, export `StartImages` and `productImages`. For the kind `other_start` of a project that does not permit newer images, with `lifecycle.images`, use only `selectImage` with `workspace` (the name of the record), `start: context.kind`, `newerImages: false`, the stored workspace image as `currentName` and `lastName`, and `lastImage` from `inspect` of it.
2. A read without an answer is `not_known`. A `success` of `selectImage` gives the two stored names without a build.
3. In each other case, call `ensureWorkspaceImages(builder, { hostId, engine: context.host.access, ...values(), signal: context.signal, onProgress })`, and use `workspace` and `helper` of its value. `onProgress` writes each line to the logger with the level `debug`. In each case, store the two names in `lifecycle.images` before the result.
4. In `start-steps.ts`, export `makeStartSteps` with the steps `images`, `containers` and `audit`. It is the only file of the lifecycle that calls these parts of earlier sprints. `images` calls the function of the parameter.
5. In `start.ts`, export `networkInputOf`: `open` gives `{ mode }`, and each other mode gives also the `rules` of `gateRules` with `allow` of `startSettings` as `workspace` and three empty lists.
6. `containers` calls `createWorkspaceObjects` with the labels, the limits of `startSettings` and the network of `networkInputOf`, puts the audit targets into the context, and then calls `links.connect`. Its `HelloAnswer` goes into `context.hello`. Do not store its instance here: the step `agent` does it.
7. `audit` calls the audit of `createAudit` with `linkKernelReport(link)` and `auditRecorder(store, workspaceId)` for the targets of the context.
8. Let the bench and its child use `makeStartSteps` if no steps are given, with the images `w1` and `h1` from a stand-in. The bench replaces the steps with the names `audit` and `repository` by steps that give `success`, because `BenchEngine` runs no container. `repository` comes in M2-S7-T06.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-3: the images of a start are in the record` | `src/controller/lifecycle/start-images.test.ts` | With a stand-in for the images that gives `w1` and `h1`, `lifecycle.images` is `{ workspace: "w1", helper: "h1" }` before the step `containers` sends its first engine command. |

**Acceptance**

```sh
bun test src/controller/lifecycle/start-images.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `start-steps.ts` is the only file of `src/controller/lifecycle/` that imports `createWorkspaceObjects`.

**Out of scope.** The start on a real engine (M2-S7-T02c). The rules for the image of a later start have their tests in M2-S8-T02b.

### M2-S7-T02 Guard each change of the stored state

- Size: medium
- Depends on: M2-S7-T01b
- Implements: LFC-1, LFC-2, LFC-5, LFC-6
- Read: docs/specs/workspaces/lifecycle.md section 4.4 with table 1, and section 5 table 3 with the text below it
- Files: create `src/controller/lifecycle/transitions.ts`; create `src/controller/lifecycle/transitions.test.ts`; create `src/controller/lifecycle/workspace-lock.ts`; create `src/controller/lifecycle/workspace-lock.test.ts`; change `src/controller/lifecycle/start.ts`; change `src/testing/lifecycle-bench.ts`
- Gives:
  - `TransitionId` in `src/controller/lifecycle/transitions.ts`: `type TransitionId = "T1" | "T2" | "T3" | "T4" | "T5" | "T6" | "T7" | "T8" | "T9" | "T10" | "T11" | "T12" | "T13" | "T14" | "T15" | "T16" | "T17" | "T18"`
  - `StateChange` in `src/controller/lifecycle/transitions.ts`: `type StateChange = { lifecycle?: Partial<LifecycleData>; explanation?: { text: string }; networkFault?: null; supervisorInstance?: string }`
  - `changeState` in `src/controller/lifecycle/transitions.ts`: `changeState(deps: LifecycleDeps, workspaceId: string, transition: TransitionId, more?: StateChange): Promise<Outcome<true, "not_permitted" | "not_saved">>`
  - `updateWorkspace` in `src/controller/lifecycle/transitions.ts`: `updateWorkspace(store: Store, workspaceId: string, change: (old: WorkspaceRecord) => Omit<WorkspaceRecord, "state">): Promise<Outcome<true, "absent" | "not_saved">>`
  - `WorkspaceLocks` in `src/controller/lifecycle/workspace-lock.ts`: `class WorkspaceLocks { run<T>(workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<T>): Promise<T>; busy(workspaceId: string): Found<string>; abort(workspaceId: string, cause: string): Promise<void> }`
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks }` (M2-S7-T01b)
  - `LifecycleData` in `src/shared/records/lifecycle-data.ts`: `type LifecycleData = { taskPrompt: string; attempt: number; adopted: boolean; promptTyped: boolean; stopCause?: StopCause; pendingExplanation?: string; agentOp?: string; images?: { workspace: string; helper: string }; mainEnd?: MainEnd }` (M2-S7-T01)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId` (M0-S3-T02b)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `logEvents.workspaceState` in `src/controller/diagnostics/events.ts`: `workspaceState(workspace: string, from: string, to: string, cause?: string): LogInput` (M0-S4-T04)
  - `lifecycleOf` in `src/shared/records/lifecycle-data.ts`: `lifecycleOf(record: { lifecycle?: LifecycleData }): LifecycleData` (M2-S7-T01)
  - `logEvents` in `src/controller/diagnostics/events.ts`: `const logEvents // one function per row of table 2 returning LogInput; hostState(host: string, from: string, to: string): LogInput; workspaceState has its own member signature` (M0-S4-T04)

**Goal.** The stored state changes only through a row of table 3, and one workspace has one sequence at a time.

**Steps**
1. In `transitions.ts`, define `TRANSITIONS`, a constant with one entry `{ id, from, to }` for each of T1 to T18 of table 3. `from` is a list of states; `none` stands for "No record", also in `to`.
2. Export `changeState`. In one transaction, read the record and write the new state with `more`. A state that is not in `from` gives `failure("not_permitted", "<transition> is not permitted from <state>.")` and changes nothing.
3. The text of `explanation` goes into the text field `explanation` of the record. After the write, log the entry of `logEvents.workspaceState`, with the cause if there is one. T1, T2, T3, T16 and T18 throw a `Bug` here: other functions make and delete records.
4. Export `updateWorkspace` for each other field. It keeps the present state, whatever the function gives. In `src/controller/lifecycle/`, only `changeState` and the code that makes a record write the field `state`.
5. In `workspace-lock.ts`, export `WorkspaceLocks`. Work for the same workspace waits in sequence, and different workspaces do not wait for each other. A throw in the work frees the lock and goes to the caller. `busy` gives the name of the sequence that has the lock. `abort` ends the signal of this sequence with `cause` as its reason, and resolves when it left the lock.
6. Let `startWorkspace` run in the lock with the sequence name `start`. After it has the lock, it reads the record again. It uses T11 or T12 before the steps and T4 after them. For the state `creating` of a new record it does no transition before the steps.
7. Before the first engine command, refuse with `failure("archived", "The workspace is archived. Remove the archived mark first.")` for the archived mark, and `failure("removing", "The workspace is in removal.")` for the state `removing` (LFC-6).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-1: a workspace has one stored state of table 1` | `src/controller/lifecycle/transitions.test.ts` | The schema of `workspaceKind` refuses the state `unreachable`, an absent state and the word `x`, and accepts each of the six stored values. |
| `LFC-2: only the rows of table 3 change the state` | same | For each of the 6 states and each of the 13 transitions that `changeState` accepts: a pair of table 3 gives `success` and its `to`; each other pair gives `not_permitted`, and the record stays equal. |
| `LFC-5: two sequences of one workspace do not mix` | `src/controller/lifecycle/workspace-lock.test.ts` | Two calls of `run` for `w1` write `a1 a2 b1 b2` into a list. A call for `w2` ends while the first one of `w1` still waits. |
| `LFC-5: a fault in one sequence frees the lock` | same | The first work throws. The second one runs and gives its value. |
| `LFC-6: an archived workspace and a removal refuse a start` | same | `startWorkspace` of the two gives `archived` and `removing`, and `engine.calls()` is empty. |

**Acceptance**

```sh
bun test src/controller/lifecycle/transitions.test.ts src/controller/lifecycle/workspace-lock.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `TRANSITIONS` has 18 entries in the sequence of the table.
- [ ] `grep -rn 'state: "' src/controller/lifecycle --include=*.ts` shows no write of a stored state outside `transitions.ts`.

**Common mistakes.** T14 has all states but `removing` in `from`, and T18 has all states. Do not add a row that table 3 does not have.

### M2-S7-T02b Make the record of a new workspace

- Size: medium
- Depends on: M2-S7-T02
- Implements: none
- Secondary: GIT-1, GIT-5
- Read: docs/specs/workspaces/git-flow.md section 4.2
- Files: create `src/controller/lifecycle/create-workspace.ts`; create `src/controller/lifecycle/create-workspace.test.ts`
- Gives:
  - `CreateInput` in `src/controller/lifecycle/create-workspace.ts`: `type CreateInput = { projectId: string; hostId: string; name?: string; taskPrompt: string; role?: WorkspaceRecord["role"]; parentId?: string; branch?: string; base?: string; values?: Partial<WorkspaceValues>; known?: KnownValues }`
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>`
  - `CreatedStart` in `src/controller/lifecycle/create-workspace.ts`: `type CreatedStart = { workspaceId: string; stale?: { cause: string; at: number } }`
  - `makeWorkspaceRecord` in `src/controller/lifecycle/create-workspace.ts`: `makeWorkspaceRecord(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<CreatedStart, string>>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `LifecycleData` in `src/shared/records/lifecycle-data.ts`: `type LifecycleData = { taskPrompt: string; attempt: number; adopted: boolean; promptTyped: boolean; stopCause?: StopCause; pendingExplanation?: string; agentOp?: string; images?: { workspace: string; helper: string }; mainEnd?: MainEnd }` (M2-S7-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `mayStartOn` in `src/controller/hosts/start-permission.ts`: `mayStartOn(host: HostRecord, status: HostStatus): Outcome<StartWarning[], StartRefusal>` (M1-S2-T12)
  - `mayStartProject` in `src/controller/projects/setting-problems.ts`: `mayStartProject(project: ProjectRecord, request: Partial<WorkspaceValues>, known: KnownValues): Outcome<true, "setting_not_correct">` (M1-S5-T07)
  - `createWorkspaceRecord` in `src/controller/data-model/create.ts`: `createWorkspaceRecord(store: Store, ids: IdSource, record: unknown): Promise<Outcome<WorkspaceRecord, StoreRefusal | "host_absent" | "project_absent" | "no_free_identifier">>` (M0-S3-T03)
  - `uniqueWorkspaceName` in `src/controller/data-model/names.ts`: `uniqueWorkspaceName(text: string, taken: ReadonlySet<string>): Outcome<string, "empty">` (M0-S3-T04)
  - `Refresher` in `src/controller/git-flow/refresh.ts`: `interface Refresher { refresh(projectId: string): Promise<Outcome<true, GitRefusal | "not_found">>; baseForStart(projectId: string, branch: string): Promise<Outcome<StartBase, "no_base_commit" | "not_found">>; start(): void; stop(): Promise<void> }` (M1-S5-T09)
  - `keepBase` in `src/controller/git-flow/workspace-refs.ts`: `keepBase(clock: Clock, mirror: string, workspaceId: string, commit: string): Promise<Outcome<true, GitRefusal | "base_is_different">>` (M1-S5-T10)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `valuesForWorkspace` in `src/controller/projects/workspace-values.ts`: `valuesForWorkspace(request: Partial<WorkspaceValues>, project: ProjectRecord): WorkspaceValues` (M1-S5-T06)

**Goal.** A new workspace has a record with the base commit of a fresh mirror before the first engine command.

**Steps**
1. In `create-workspace.ts`, export `makeWorkspaceRecord`. First call `mayStartOn` with the host of `hostOf` and its `status()`, and `mayStartProject` with the project record and `values`, if `known` is there. A failure of one ends the call.
2. Then call `refresher.baseForStart(projectId, branch)`, which does the refresh of the mirror (GIT-1). `branch` is that of the input, else the main branch of the project. Its failure ends the call, and no record is there. Its `stale` goes into the result. With `base` in the input, a commit that the mirror has already, do not call it: `base` is the base commit.
3. The name is `uniqueWorkspaceName` of `name`, else of the first line of `taskPrompt`, else of the text `workspace`. A result `empty` leads to the next one of these texts. `taken` has the names of all workspaces of the store.
4. Store the record with `createWorkspaceRecord(deps.store, deps.ids, ...)`, which makes the identifier: give no `id`, and read it from the result.
5. The fields are the base commit, the branch `mindhead/<name>`, the values of `valuesForWorkspace` as `startSettings`, the state `creating`, the role (default `independent`), the mark `none`, `archived` and `pinned` `false`, and `lifecycle` with the task prompt, `attempt: 1`, `adopted: false` and `promptTyped: false`.
6. Then write the git reference of the base commit with `keepBase(deps.clock, controllerFiles(deps.dirs).mirror(projectId), id, baseCommit)` (GIT-5). If it does not succeed, delete the record in a `transact` with the key `{ kind: "workspace", parts: [id] }`, and give its result.
7. Export `createWorkspace`: `makeWorkspaceRecord`, then `startWorkspace` with the kind `first_start`. A start that fails keeps the record.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-1: the refresh comes before the record` | `src/controller/lifecycle/create-workspace.test.ts` | The origin of the bench project gets a new commit. After `createWorkspace`, `baseCommit` of the record is this commit. |
| `GIT-1: a branch that the mirror does not have makes no record` | same | `branch: "absent"` gives `failure` with `no_base_commit`. The store has 0 workspaces, and `engine.calls()` is empty. |
| `GIT-5: the mirror keeps the base commit` | same | `git rev-parse refs/mindhead/<id>/base` in the mirror gives `baseCommit`. |
| `GIT-5: a second workspace with the same prompt gets its own name` | same | Two calls with the task prompt `Fix it` give the names `fix-it` and `fix-it-2` and the branches `mindhead/fix-it` and `mindhead/fix-it-2`. |
| `GIT-5: a given commit is the base` | same | `base` is the first of two commits of the mirror. `baseCommit` of the record and `refs/mindhead/<id>/base` are this commit. With 40 zeros as `base`, the result is a `failure`, and the store has no new workspace. |

**Acceptance**

```sh
bun test src/controller/lifecycle/create-workspace.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The task prompt is in no log line and in no label.

### M2-S7-T02c Start a workspace on a real engine

- Size: medium
- Depends on: M2-S7-T01c, M2-S7-T02b
- Implements: none
- Secondary: LFC-3
- Read: docs/specs/workspaces/lifecycle.md section 4.5
- Files: create `src/controller/lifecycle/open-lifecycle.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/lifecycle/start.ts`; change `src/testing/lifecycle-bench.ts`; create `tests/e2e/start.test.ts`
- Gives:
  - `openLifecycle` in `src/controller/lifecycle/open-lifecycle.ts`: `openLifecycle(controller: Controller, parts: LifecycleParts): LifecycleDeps`
  - `LifecycleDeps.registry` in `src/controller/lifecycle/start.ts`: `registry: SecretRegistry`
  - `LifecycleParts` in `src/controller/lifecycle/open-lifecycle.ts`: `type LifecycleParts = { clock: Clock; ids: IdSource; hosts: HostService; projects: ProjectRecords; refresher: Refresher; builder: ImageBuilder; images(): { settings: BuildSettings; programs: MindheadFiles }; accessOf: HostServiceDeps["accessOf"] }`
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; clock: Clock; ids: IdSource; registry: SecretRegistry; problems: Problems; hosts: HostService; settings: SettingsFile; projects: ProjectService; refresher: Refresher; stop(): Promise<void>; lifecycle: LifecycleDeps }`
- Uses:
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `DEFAULT_GLOBAL_SETTINGS` in `src/shared/global-settings.ts`: `const DEFAULT_GLOBAL_SETTINGS: GlobalSettings` (M1-S5-T11)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { connect(workspaceId: string): Promise<Outcome<HelloAnswer>>; get(workspaceId: string): Found<WorkspaceLink>; close(workspaceId: string): void; onEnd(run: (workspaceId: string, cause: string) => void): () => void }` (M2-S7-T01b)
  - `WorkspaceLocks` in `src/controller/lifecycle/workspace-lock.ts`: `class WorkspaceLocks { run<T>(workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<T>): Promise<T>; busy(workspaceId: string): Found<string>; abort(workspaceId: string, cause: string): Promise<void> }` (M2-S7-T02)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages): StartStep[]` (M2-S7-T01c)
  - `productImages` in `src/controller/lifecycle/start-images.ts`: `productImages(builder: ImageBuilder, values: () => { settings: BuildSettings; programs: MindheadFiles }): StartImages` (M2-S7-T01c)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms }): Promise<Outcome<Controller, "start_failed">>` (M1-S2-T15b)
  - `HostService` in `src/controller/hosts/host-service.ts`: `interface HostService // add, change, status, access, startChecks, stopChecks, view and remove have their own member signatures` (M1-S4-T11)
  - `readLastAudit` in `src/controller/containers/audit-record.ts`: `readLastAudit(store: Store, workspaceId: string): Found<StoredAudit>` (M2-S2-T08)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)

**Goal.** The controller has the lifecycle, and a workspace of a project reaches `running` on a real engine.

**Steps**
1. In `open-lifecycle.ts`, export `openLifecycle`. `hostOf` gives the host only in the state `online`, with the engine of the host record in `programs` of `accessOf(host)` as `access`, and one `HostEngine` for each host. The open function of `WorkspaceLinks` runs `exec -i <main container> /opt/mindhead/bin/mindhead connect` through `openStream`.
2. In `start-controller.ts`, add the field `lifecycle: LifecycleDeps` to `Controller`, made by `openLifecycle` after the host service and the project service. Its part `projects` is the `ProjectRecords` that `startController` made there, not the project service. `stop` closes each link before it closes the store, and stops no container.
3. In `start.ts`, add the field `registry` to `LifecycleDeps`: `openLifecycle` gives that of the controller, and the bench makes a new one with the create function of "src/controller/diagnostics/redact.ts".
4. In `start-controller.ts`, `images()` gives `DEFAULT_OS_IMAGE`, the registry of `DEFAULT_GLOBAL_SETTINGS`, no certificates and the processor type of `process.arch` as `settings`. `programs` has one file: `dist/mindhead-container` at `/opt/mindhead/bin/mindhead` with the mode `0o755` and the bytes of the file, read at the call. M2-S11-T01 takes the values from the settings file of the person.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-3: a workspace of a project reaches running on a real engine` | `tests/e2e/start.test.ts` | `createWorkspace` with a local git repository gives `success`. The store has the state `running`, `readLastAudit` has `passed: true`, and `ping` on the link gives `pong`. |

**Acceptance**

```sh
bun test tests/e2e/start.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `start.test.ts` removes each object of its workspaces, also after a failed test.
- [ ] `bun run check` finds no import cycle between `start.ts` and `start-steps.ts`.

### M2-S7-T03 Read the main container before a start

- Size: medium
- Depends on: M2-S7-T01c, M2-S7-T02
- Implements: LFC-10, LFC-11, LFC-12, LFC-13
- Read: docs/specs/workspaces/lifecycle.md sections 4.1 and 4.2; docs/specs/hosts/engine-results.md section 4 "Why not known is not absent"
- Files: create `src/controller/lifecycle/read-before-start.ts`; create `src/controller/lifecycle/read-before-start.test.ts`; change `src/controller/lifecycle/start.ts`; change `src/controller/lifecycle/start-steps.ts`
- Gives:
  - `BeforeStart` in `src/controller/lifecycle/read-before-start.ts`: `type BeforeStart = { main: "absent" | "stopped" } | { main: "running"; agent: "running" | "none"; hello: HelloAnswer }`
  - `readBeforeStart` in `src/controller/lifecycle/read-before-start.ts`: `readBeforeStart(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<BeforeStart>>`
  - `readMain` in `src/controller/lifecycle/read-before-start.ts`: `readMain(engine: HostEngine, workspaceId: string): Promise<Outcome<{ state: "running" | "stopped" | "absent"; end?: MainEnd }>>`
  - `replaceContainers` in `src/controller/lifecycle/read-before-start.ts`: `replaceContainers(engine: HostEngine, workspaceId: string, why: { reason: "start"; before: BeforeStart } | { reason: "stop" | "restart" | "removal" }): Promise<Outcome<true, string>>`
  - `AGENT_TERMINAL` in `src/controller/lifecycle/read-before-start.ts`: `const AGENT_TERMINAL = "agent"`
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; before: BeforeStart; hello?: HelloAnswer; targets: AuditTarget[] }`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; hello?: HelloAnswer; targets: AuditTarget[] }` (M2-S7-T01)
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { connect(workspaceId: string): Promise<Outcome<HelloAnswer>>; get(workspaceId: string): Found<WorkspaceLink>; close(workspaceId: string): void; onEnd(run: (workspaceId: string, cause: string) => void): () => void }` (M2-S7-T01b)
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { protocol: unknown; instance: string; revision: number; supports: string[]; needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; terminals?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; repository?: unknown; prompted?: unknown }` (M2-S5-T02b)
  - `MainEnd` in `src/shared/records/lifecycle-data.ts`: `type MainEnd = { exitCode: number | null; outOfMemory: boolean; endedAt: number }` (M2-S7-T01)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages): StartStep[]` (M2-S7-T01c)
  - `changeState` in `src/controller/lifecycle/transitions.ts`: `changeState(deps: LifecycleDeps, workspaceId: string, transition: TransitionId, more?: StateChange): Promise<Outcome<true, "not_permitted" | "not_saved">>` (M2-S7-T02)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `removeWorkspaceContainers` in `src/controller/containers/workspace-objects.ts`: `removeWorkspaceContainers(engine: HostEngine, workspaceId: string): Promise<Outcome<true, HostEngineRefusal | "labels_differ">>` (M2-S1-T11)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** A start never removes containers whose agent works, and never acts on a read that gave no answer.

**Steps**
1. In `read-before-start.ts`, export `readMain`. It calls `inspect` for the main container. `State.Running` gives `running` or `stopped`, with `State.ExitCode`, `State.OOMKilled` and `State.FinishedAt` in `end`. A report without `State.Running` gives `unknown("bad_answer", ...)`.
2. Export `readBeforeStart`. For `running`, call `links.connect`. The terminal `AGENT_TERMINAL` with the state `running` in its answer gives `agent: "running"`. A read or a `connect` without a success gives `unknown`. No part of the answer was checked before: `terminals` that is not a list gives `unknown`, too.
3. In `startWorkspace`, call `readBeforeStart` before the first transition. An `unknown` ends the start with this result: the stored state and each object stay (LFC-11).
4. For `agent: "running"`, do T11 or T12 and then T4, and give `success`. Run no step and send no engine command that changes an object (LFC-12).
5. Else put the value into `context.before`. The step `containers` calls `replaceContainers` first, and then makes the containers. The volumes and the network stay.
6. Export `replaceContainers`. It calls `removeWorkspaceContainers`. For the reason `start` with `agent: "running"`, it throws a `Bug`. No other function of the lifecycle removes a container (LFC-13).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-10: a read comes before the first removal` | `src/controller/lifecycle/read-before-start.test.ts` | A start from `stopped` with an old main container. In `engine.calls()`, `container inspect` of the main container comes before the first call that starts with `rm`. |
| `LFC-11: no answer to the read changes nothing` | same | `answer(["container", "inspect"], unknown("timeout", "x"))`. The start gives `unknown`, no call starts with `rm` or `create`, and the state is `stopped`. |
| `LFC-11: a container that runs without an answer of its supervisor is not known` | same | The container runs, and `hello` has the answer `{ silent: true }`. After `clock.advance(60000)`, the start gives `unknown`, and no call changed an object. |
| `LFC-12 LFC-13: a start keeps a container with an agent that runs` | same | The state is `stopped`, the container runs, and `hello` has the terminal `agent` with the state `running`. After the start, each engine call is a read, and the state is `running`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/read-before-start.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `replaceContainers` is the only function of `src/controller/lifecycle/` that calls `removeWorkspaceContainers`.
- [ ] The stored state does not change when the read gives `unknown`.

**Common mistakes.** An error text of `inspect` that the code does not know is `unknown`, not `absent`.

### M2-S7-T04 End a failed start

- Size: medium
- Depends on: M2-S7-T02, M2-S7-T03
- Implements: LFC-4, LFC-44
- Read: docs/specs/workspaces/lifecycle.md section 5 table 3, rows T5, T9 and T10
- Files: create `src/controller/lifecycle/stop-containers.ts`; create `src/controller/lifecycle/failed-start.ts`; create `src/controller/lifecycle/failed-start.test.ts`; change `src/controller/lifecycle/start.ts`
- Gives:
  - `stopContainers` in `src/controller/lifecycle/stop-containers.ts`: `stopContainers(engine: HostEngine, workspaceId: string): Promise<Outcome<{ allStopped: true }, "still_running">>`
  - `FailedStep` in `src/controller/lifecycle/failed-start.ts`: `type FailedStep = { step: StartStep["name"]; since: number; result: Outcome<never> }`
  - `endFailedStart` in `src/controller/lifecycle/failed-start.ts`: `endFailedStart(deps: LifecycleDeps, workspaceId: string, failed: FailedStep): Promise<Outcome<true, string>>`
  - `continueStopping` in `src/controller/lifecycle/failed-start.ts`: `continueStopping(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "stopped" | "error" }, string>>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `StartStep` in `src/controller/lifecycle/start.ts`: `type StartStep = { name: "images" | "repository" | "containers" | "audit" | "checkout" | "nested_engine" | "setup" | "agent"; run(context: StartContext): Promise<Outcome<true>> }` (M2-S7-T01)
  - `StopCause` in `src/shared/records/lifecycle-data.ts`: `type StopCause = "failed_start" | "stop_command" | "removal_command"` (M2-S7-T01)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `changeState` in `src/controller/lifecycle/transitions.ts`: `changeState(deps: LifecycleDeps, workspaceId: string, transition: TransitionId, more?: StateChange): Promise<Outcome<true, "not_permitted" | "not_saved">>` (M2-S7-T02)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** A start whose step failed or gave no answer stops its containers, and the store gets `error` only after the engine showed that none runs.

**Steps**
1. In `stop-containers.ts`, export `stopContainers`. List the containers of the workspace with `ps --all --filter label=mindhead.workspace=<id> --format {{.Names}}`. Send `stop --time 10` to the engine container, the main container, the gate and each other name, in this sequence.
2. Read each container after its `stop`, with each result of the `stop`. Only a read that shows that it does not run, or that it is absent, counts. A container that runs gives `failure("still_running", <text of the stop command>)`. A list or a read without an answer gives its `unknown`.
3. In `failed-start.ts`, export `endFailedStart`: T5 with `lifecycle: { stopCause: "failed_start" }`, then `links.close`, then `stopContainers`. Only after its `success`, do T10. Else the state stays `stopping`.
4. Export `continueStopping`. It calls `stopContainers` again. After its `success`, it does T10 for the stored cause `failed_start`, and T9 for `stop_command` and `removal_command`. Its caller has the lock of the workspace.
5. Let `startWorkspace` call `endFailedStart` for a `failure` and for an `unknown` of each step, before it gives the result of the step to its caller (LFC-44).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-44: a create without an answer ends the start` | `src/controller/lifecycle/failed-start.test.ts` | `create`, `stop` and `inspect` give `unknown`. The start ends, and the state is `stopping`. Then `inspect` gives an absent container, and `continueStopping` gives the state `error`. |
| `LFC-4: a stop without an answer does not give error or stopped` | same | `stop` and all reads give `unknown`. After three calls of `continueStopping`, the state is `stopping`. |
| `LFC-4: a container that still runs keeps stopping` | same | `stop` gives a failure with the text `cannot stop`, and the read shows that it runs. The result is `failure` with `still_running` and this text, and the state is `stopping`. |
| `LFC-4: running comes only after the last step` | same | The test holds the last step: the state is `creating`. After its success, the state is `running`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/failed-start.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No call in a failed start contains `volume rm` or `network rm`.
- [ ] `stopContainers` finds the containers by their label, not by a list of the start.

**Out of scope.** The stop command and the host check that calls `continueStopping` (M2-S8).

**Common mistakes.** Do not store `error` first and stop the containers later.

### M2-S7-T05 Explain a failed start

- Size: medium
- Depends on: M2-S7-T04
- Implements: LFC-37, LFC-38, LFC-39, LFC-40
- Read: docs/specs/workspaces/lifecycle.md section 4.11 and section 5 table 4
- Files: create `src/controller/lifecycle/explanation.ts`; create `src/controller/lifecycle/explanation.test.ts`; change `src/controller/lifecycle/failed-start.ts`
- Gives:
  - `StartFacts` in `src/controller/lifecycle/explanation.ts`: `type StartFacts = { step: string; waitedMs: number; error: string; main: Outcome<{ state: "running" | "stopped" | "absent"; end?: MainEnd }>; output: Outcome<OutsideText>; linkCause?: string; load: Outcome<HostLoad> }`
  - `collectFacts` in `src/controller/lifecycle/explanation.ts`: `collectFacts(deps: LifecycleDeps, workspaceId: string, failed: FailedStep): Promise<StartFacts>`
  - `writeExplanation` in `src/controller/lifecycle/explanation.ts`: `writeExplanation(facts: StartFacts): string`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `FailedStep` in `src/controller/lifecycle/failed-start.ts`: `type FailedStep = { step: StartStep["name"]; since: number; result: Outcome<never> }` (M2-S7-T04)
  - `endFailedStart` in `src/controller/lifecycle/failed-start.ts`: `endFailedStart(deps: LifecycleDeps, workspaceId: string, failed: FailedStep): Promise<Outcome<true, string>>` (M2-S7-T04)
  - `stopContainers` in `src/controller/lifecycle/stop-containers.ts`: `stopContainers(engine: HostEngine, workspaceId: string): Promise<Outcome<{ allStopped: true }, "still_running">>` (M2-S7-T04)
  - `changeState` in `src/controller/lifecycle/transitions.ts`: `changeState(deps: LifecycleDeps, workspaceId: string, transition: TransitionId, more?: StateChange): Promise<Outcome<true, "not_permitted" | "not_saved">>` (M2-S7-T02)
  - `readMain` in `src/controller/lifecycle/read-before-start.ts`: `readMain(engine: HostEngine, workspaceId: string): Promise<Outcome<{ state: "running" | "stopped" | "absent"; end?: MainEnd }>>` (M2-S7-T03)
  - `HostLoad` in `src/controller/hosts/load.ts`: `type HostLoad = { processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number>; startsInProgress: number; failedStarts: number }` (M1-S2-T11)
  - `readLoad` in `src/controller/hosts/load.ts`: `readLoad(route: HostRoute, clock: Clock, volumeLocation: Known<string>, starts: { inProgress: number; failedInLastHour: number }): Promise<HostLoad>` (M1-S2-T11)
  - `recordFailedStart` in `src/controller/diagnostics/failed-starts.ts`: `recordFailedStart(store: Store, clock: Clock, workspaceId: string, explanation: string): Promise<Outcome<Committed, StoreRefusal>>` (M0-S4-T05)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** A person gets the cause of a failed start with the facts of that moment.

**Steps**
1. In `explanation.ts`, export `EXPLANATION_LIMIT_MS = 8000 // LFC-38` and `collectFacts`. At the same time, read the main container with `readMain`, and its last output with `logs --tail 40 <main container>`.
2. `readLoad(access.route, clock, ...)` gives the load. Its location is `facts.engine.volumeLocation` of the host status. `inProgress` is the number of other `creating` records of the host, and `failedInLastHour` is 0, because no text shows it.
3. Give the reads 6000 ms (addition to the specification) with `clock.after`. At this limit, each read without an answer becomes `unknown("timeout", "time limit")`.
4. Export `writeExplanation`, a pure function with one line or block for each part of table 4, in its sequence: `The start failed in the step <step>: <error>`; `Step: <step>. The controller waited <n> seconds.`; the error text only if the first line does not contain it; `Container: running`, `Container: stopped, exit code <n>` or `Container: absent`.
5. Then: `Link: <cause>` if it is there; `Host: <n> starts in progress, load <x>, free memory <n> MiB, free space <n> MiB`, each value only if it is known; and `Last output:` with the lines. A container state that is not known gives `The state of the container is not known: <cause>`.
6. The output has the newest 40 lines, at most 300 characters for each line and 6000 in total, through `stripControlCharacters`. `collectFacts` gives it as `outsideText(text, "agent")`. An empty output gives `Last output: empty`, and one that is not known gives `Last output: not readable: <cause>`. There is no such part for an absent container.
7. In `endFailedStart`, call `collectFacts` before `stopContainers`. Put the text into `lifecycle.pendingExplanation` with T5. With T10, store it as `explanation` in the same transaction (LFC-40), then call `recordFailedStart(deps.store, deps.clock, workspaceId, text)`.
8. If one of the two functions throws, catch it at this one place, log it with the level `error`, and use the error text of the failed step as the explanation (LFC-39).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-37: the explanation has the parts of table 4` | `src/controller/lifecycle/explanation.test.ts` | The output has 100 lines, one with 1000 characters. The parts come in the sequence of table 4. The last part has at most 40 lines, 300 characters for a line and 6000 characters. |
| `LFC-37: part 3 is absent if part 1 contains it` | same | With the error `no space left`, this text is in the explanation one time. |
| `LFC-38: reads without an answer do not hold the explanation` | same | `inspect` and `logs` are held. After `clock.advance(6000)` the text is there, and it contains `The state of the container is not known: time limit`. |
| `LFC-39: a fault in the explanation gives the error text` | same | `hostOf` of the bench gives a host whose `status()` throws from the second call on. The stored explanation is the error text of the failed step. |
| `LFC-40: the explanation stays with the state error` | same | After a failed start, a new store on the same directory gives the state `error` and the same text in `explanation`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/explanation.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The facts are read before the first `stop`.
- [ ] `writeExplanation` reads no clock, no file and no engine.

**Common mistakes.** Do not write `0` or an empty list for a value without an answer.

### M2-S7-T06 Copy the commits of the origin to the host

- Size: medium
- Depends on: M2-S7-T02c, M2-S7-T03
- Implements: GIT-17
- Read: docs/specs/workspaces/git-flow.md sections 4.1 and 4.3, and section 4.7 table 2
- Files: change `src/controller/git-flow/run-git.ts`; create `src/controller/git-flow/engine-push.ts`; create `src/controller/git-flow/engine-push.test.ts`; create `src/testing/exec-engine.ts`
- Gives:
  - `enginePush` in `src/controller/git-flow/engine-push.ts`: `enginePush(engine: EngineAccess, input: { mirror: string; container: string; directory: string; references: readonly string[]; prune: boolean }): Promise<Outcome<true, GitRefusal>>`
  - `makeExecEngine` in `src/testing/exec-engine.ts`: `makeExecEngine(containers: Record<string, Record<string, string>>): Promise<{ engine: EngineAccess; calls(): string[][]; loseNext(when: "before" | "after"): void; remove(): Promise<void> }>`
  - `GitCall` in `src/controller/git-flow/run-git.ts`: `type GitCall = { directory?: string; args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; transfer?: boolean; ext?: { env?: Readonly<Record<string, string>> } }`
  - `REPOSITORY_REFERENCES` in `src/controller/git-flow/engine-push.ts`: `const REPOSITORY_REFERENCES: readonly string[] // ["+refs/heads/*:refs/heads/*", "+refs/tags/*:refs/tags/*"]`
- Uses:
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = ({ kind: "local" } | { kind: "shell"; prefix: readonly string[] }) & { env?: Readonly<Record<string, string>>; withoutEnv?: readonly string[] }` (M1-S5-T01)
  - `quoteCommand` in `src/controller/transport/quote.ts`: `quoteCommand(argv: readonly string[]): string` (M1-S1-T04)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `GitRefusal` in `src/controller/git-flow/run-git.ts`: `type GitRefusal = "git_refused" | "git_absent"` (M1-S5-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** A push from the mirror goes into a repository in a container through `exec`, and a lost answer is examined.

**Steps**
1. In `run-git.ts`, add `ext` to `GitCall`. With `ext`, `runGit` sets `GIT_ALLOW_PROTOCOL` to `ext` for this one command and adds `ext.env` to the environment. Without it, the list stays, thus git refuses an address that starts with `ext::`.
2. In `engine-push.ts`, export `REPOSITORY_REFERENCES` (GIT-17) and `enginePush`. The words of its address for the route `local` are `engine.program`, `exec`, `-i`, `<container>`, `%S` and `<directory>`. git replaces `%S` by the name of its program on the other side.
3. For the route `shell`, the words are those of `route.prefix` and one last word: `quoteCommand([engine.program, "exec", "-i", container])`, then ` %S `, then `quoteCommand([directory])`. In each word other than `%S`, write a percent sign as `%%` and then a space as `% `; in the last word, only `%S` keeps its percent sign. The address is `ext::` and the words with one space between them.
4. Call `runGit(engine.clock, { directory: mirror, args: ["push", "--quiet", ...(prune ? ["--prune"] : []), address, ...references], transfer: true, ext: { env: engine.route.env } })`, without `env` if the route has none. A `success` gives `success(true)`, and a `failure` goes back unchanged.
5. After an `unknown`, read the two sides with `runGit`: `for-each-ref --format=%(objectname)%09%(refname)` in the mirror, and `ls-remote --refs <address>` with the same `ext`. For each reference `+<left>:<right>` (the `+` can be absent), the names of the mirror that match `<left>` must have the same commit below the name that `<right>` gives. A `*` stands for one equal part of the two.
6. If each name is equal, and with `prune` the other side has no more names that match a `<right>`, give `success(true)`. In each other condition, also if one of the two reads is not a `success`, give the `unknown` of the push.
7. In `exec-engine.ts`, export `makeExecEngine`: an executable Bun script in a new temporary directory, with the kind `podman`, the route `local` and `systemClock`. For `exec`, it leaves out the options and the container, replaces a path of the parameter at the start of an argument by its local directory, and runs the command with the same streams and exit code. All other commands exit with 125.
8. It appends the arguments of each call as one JSON line to a file that `calls()` reads. `loseNext("before")` makes the file `lose`: the next call deletes it and exits with 255 before the command. With `"after"`, it runs the command, sends no output of it and exits with 255. `remove` deletes the directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-17: only the branches and tags of the origin go to the volume` | `src/controller/git-flow/engine-push.test.ts` | The mirror is the bare clone of a `makeGitRepository` with the branches `main` and `old` and the tag `v1`, and with a second commit below `refs/mindhead/x/head`. The target is an empty bare repository in the directory `target`; the engine is that of `makeExecEngine({ c1: { "/mindhead/repo": target } })`. After `enginePush(engine, { mirror, container: "c1", directory: "/mindhead/repo", references: REPOSITORY_REFERENCES, prune: true })`, `git cat-file -e` of the second commit fails in the target, and `for-each-ref refs/heads refs/tags` is equal on the two sides. |
| `GIT-17: a branch that the origin deleted goes away in the volume` | same | After the push of the first test, delete the branch `old` in the mirror. After a second push with `prune: true`, the target has no `refs/heads/old`. |
| `GIT-17: a lost answer is examined` | same | `loseNext("after")` and `enginePush` into the empty target give `success`, and `calls()` has two lines: the push and the `ls-remote`. With a new commit in the mirror and `loseNext("before")`, the result is `unknown`. |

**Acceptance**

```sh
bun test src/controller/git-flow/engine-push.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ext` is permitted only in the calls of `engine-push.ts`.
- [ ] `engine-push.ts` never uses `--mirror` or `--all`: the mirror has the work of agents below `refs/mindhead/`.

**Out of scope.** The repository volume (M2-S7-T06b). Git LFS data and submodules (M3-S10).

### M2-S7-T06b Keep the repository volume of a project

- Size: medium
- Depends on: M2-S7-T06
- Implements: GIT-18
- Read: docs/specs/workspaces/git-flow.md sections 4.1 and 4.4
- Files: create `src/controller/git-flow/repository-volume.ts`; change `src/controller/lifecycle/start-steps.ts`; create `tests/e2e/repository-volume.test.ts`
- Gives:
  - `updateRepositoryVolume` in `src/controller/git-flow/repository-volume.ts`: `updateRepositoryVolume(deps: LifecycleDeps, input: { projectId: string; host: LifecycleHost; helperImage: string }): Promise<Outcome<true, string>>`
- Uses:
  - `enginePush` in `src/controller/git-flow/engine-push.ts`: `enginePush(engine: EngineAccess, input: { mirror: string; container: string; directory: string; references: readonly string[]; prune: boolean }): Promise<Outcome<true, GitRefusal>>` (M2-S7-T06)
  - `REPOSITORY_REFERENCES` in `src/controller/git-flow/engine-push.ts`: `const REPOSITORY_REFERENCES: readonly string[] // ["+refs/heads/*:refs/heads/*", "+refs/tags/*:refs/tags/*"]` (M2-S7-T06)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `LifecycleHost` in `src/controller/lifecycle/start.ts`: `type LifecycleHost = { host: HostRecord; access: EngineAccess; engine: HostEngine; status(): HostStatus }` (M2-S7-T01)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `repositoryVolumeName` in `src/controller/data-model/object-names.ts`: `repositoryVolumeName(projectId: string): string` (M2-S1-T08)
  - `repositoryLabels` in `src/controller/data-model/object-labels.ts`: `repositoryLabels(projectId: string): Record<string, string>` (M2-S1-T08)
  - `ensureVolume` in `src/controller/containers/volumes.ts`: `ensureVolume(engine: HostEngine, name: string, labels: Record<string, string>): Promise<Outcome<true, VolumeReason>>` (M2-S1-T06)
  - `ContainerSpec` in `src/controller/containers/container-spec.ts`: `type ContainerSpec = { name: string; role: ContainerRole; image: string; command: string[]; network: ContainerNetwork; volumes: VolumeMount[]; tmpfs: TmpfsMount[]; limits: ResourceLimits; labels: Record<string, string>; env: Record<string, string>; interactive?: true }` (M2-S3-T03)
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>` (M2-S1-T05)
  - `startContainer` in `src/controller/containers/create-container.ts`: `startContainer(engine: HostEngine, name: string): Promise<Outcome<true, HostEngineRefusal>>` (M2-S1-T05)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages): StartStep[]` (M2-S7-T01c)

**Goal.** The repository volume of a project has the branches and tags of the origin, and nothing of an agent.

**Steps**
1. In `repository-volume.ts`, export `updateRepositoryVolume`. Two updates of one volume wait for each other: keep a `Map` of the last promise with the key `<host identifier> <project identifier>`.
2. Call `ensureVolume(host.engine, repositoryVolumeName(projectId), repositoryLabels(projectId))`, then `createContainer`: the name `mindhead-helper-<deps.ids.randomId(10)>`, the role `helper`, `helperImage`, the command `["sleep", "infinity"]`, the network `{ kind: "none" }`, this volume at `/mindhead/repo` with `readOnly: false`, a `tmpfs` at `/tmp`, `limits` `{ processes: 256 }`, `env` `{}`.
3. Its `labels` are those of `repositoryLabels(projectId)` and `mindhead.role` = `helper`. Then call `startContainer`. A result of one of these calls that is not a `success` goes back to the caller unchanged.
4. With `host.engine.run(["exec", name, ...])`, run in this sequence `git init --bare --quiet /mindhead/repo`, `git -C /mindhead/repo config gc.auto 0` and `git -C /mindhead/repo config receive.autogc false`: the workspaces use these objects. An exit code that is not 0 gives `failure("git_failed", "The repository volume is not ready.", <its standard error>)`. An `unknown` goes back unchanged.
5. Then call `enginePush(host.access, { mirror, container: name, directory: "/mindhead/repo", references: REPOSITORY_REFERENCES, prune: true })`, with the mirror `controllerFiles(deps.dirs).mirror(projectId)`, and give its result.
6. After each result, in a `finally`, call `host.engine.change(["rm", "--force", name])`. If this gives no `success`, write its message to `deps.logger` with the level `warn`: the result of the update stays the same.
7. In `makeStartSteps`, add the step `repository` between `images` and `containers`. It calls `updateRepositoryVolume(context.deps, { projectId, host: context.host, helperImage })`, with the project of the workspace record and `lifecycle.images.helper`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-18: the main container cannot write to the repository volume` | `tests/e2e/repository-volume.test.ts` | With the setup of `tests/e2e/start.test.ts` (M2-S7-T02c) and its `createWorkspace`: `engine.run(["exec", <main container>, "touch", "/mindhead/repo/x"])` has an exit code other than 0 and a `stderr` with `Read-only file system`. `git -C /mindhead/repo rev-parse refs/heads/main` in the container prints the head of the local repository, and `git -C /mindhead/repo for-each-ref refs/mindhead` prints nothing. |

**Acceptance**

```sh
bun test tests/e2e/repository-volume.test.ts
bun test tests/e2e/start.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No program of the repository runs on the controller machine.
- [ ] After each update, also after a failed one, no container with the name `mindhead-helper-` stays.

**Out of scope.** Git LFS data and submodules (M3-S10).

**Common mistakes.** `runHelper` ends with its command. This helper container must stay for the push, thus it is the one other place that mounts the volume with write access.

### M2-S7-T07 Make the checkout on the workspace branch

- Size: medium
- Depends on: none
- Implements: GIT-21, GIT-22, LFC-24
- Read: docs/specs/workspaces/git-flow.md section 4.4; docs/specs/workspaces/lifecycle.md section 4.5 item 5; docs/specs/interfaces/link-messages.md table "Repository and checkpoints" row `repo.init`
- Files: change `src/shared/link/catalog.ts`; create `src/supervisor/repository-init.ts`; create `src/supervisor/repository-init.test.ts`; change `src/supervisor/supervisor.ts`
- Gives:
  - `RepositoryInit` in `src/shared/link/catalog.ts`: `type RepositoryInit = { branch: string; base: string; mainBranch: string; authorName?: string; authorEmail?: string }`
  - `initRepository` in `src/supervisor/repository-init.ts`: `initRepository(places: { root: string; source: string }, input: RepositoryInit): Promise<Outcome<{ head: string; made: boolean }, "base_absent" | "git_failed">>`
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `changeAnswerSchema` in `src/shared/link/change-answer.ts`: `const changeAnswerSchema: z.ZodType<ChangeAnswer>` (M2-S6-T04)
  - `HelloAnswer` in `src/shared/link/schemas.ts`: `type HelloAnswer = { protocol: unknown; instance: string; revision: number; supports: string[]; needs: string[]; name?: unknown; kernel?: unknown; limits?: unknown; agent?: unknown; terminals?: unknown; ports?: unknown; engine?: unknown; tests?: unknown; repository?: unknown; prompted?: unknown }` (M2-S5-T02b)
  - `runRecordedChange` in `src/supervisor/run-recorded-change.ts`: `runRecordedChange(record: OperationRecord, request: { op: string; method: string; params: unknown }, examine: () => Promise<Outcome<Found<unknown>>>, act: () => Promise<Outcome<unknown>>): Promise<Outcome<ChangeAnswer>>` (M2-S6-T05)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)

**Goal.** The supervisor makes the repository of the project in `/workspace` one time, on the branch of the workspace.

**Steps**
1. In `catalog.ts`, `repo.init` has the parameters of `RepositoryInit` with `op`, and the answer `changeAnswerSchema`. In `supervisor.ts`, its handler goes through `runRecordedChange` with the places `/workspace` and `/mindhead/repo`. `examine` finds the effect if `initRepository` would change nothing.
2. In `repository-init.ts`, export `initRepository`. If `<root>/.git` is there without the file `<root>/.git/mindhead-checkout-open`, change nothing and give `made: false` with the present `HEAD` (LFC-24). With this file, delete all contents of the root and make the checkout again.
3. If the root has files and no `.git`, give `failure("git_failed", "The workspace has files but no repository.")` and delete nothing: the files can be work.
4. Run `git init` in the root and write the mark file immediately after it. Write `<source>/objects` into `.git/objects/info/alternates`. Read the references of the source with `for-each-ref`, and write each branch as `refs/remotes/origin/<branch>` and each tag with `update-ref --stdin`. Copy no object.
5. If `cat-file -e <base>^{commit}` fails, give `failure("base_absent", "The base commit <base> is not in the repository volume.")`. Else run `checkout -b <branch> <base>`.
6. Set `user.name` and `user.email` in this repository from the input, each one only if it is there (GIT-22). Keep the base and the main branch as `mindhead.base` and `mindhead.main` in its configuration. Delete the mark file as the last action.
7. Run git with an environment of only `PATH`, `HOME`, `LC_ALL=C` and `GIT_CONFIG_NOSYSTEM=1`, and with `core.hooksPath=/dev/null`. In the answer of `hello`, `repository` is `complete` for a `.git` without the mark file, else `not_complete`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-21: the branch starts at the base commit` | `src/supervisor/repository-init.test.ts` | The source has 3 commits, and the base is the second. `git symbolic-ref HEAD` prints `refs/heads/mindhead/demo`, and `git rev-parse HEAD` prints the base. |
| `GIT-22: a new commit has the author of the person` | same | After `git commit --allow-empty`, `git log -1 --format='%an <%ae>'` prints `Ada <ada@example.org>`, the values of the input. |
| `LFC-24: a complete checkout stays` | same | The test changes `a.txt` and calls the function again. The answer has `made: false`, and `a.txt` has the change. |
| `LFC-24: an incomplete checkout is made again` | same | The mark file is there, and `a.txt` is absent. After the call, `git status --porcelain` prints nothing, and the mark file is absent. |
| `GIT-21: files without a repository are not deleted` | same | A root with `x.txt` and no `.git` gives `failure` with `git_failed`, and `x.txt` is there. |
| `GIT-21: an absent base commit is refused` | same | The base `0123456789012345678901234567890123456789` gives `failure` with `base_absent`. |

**Acceptance**

```sh
bun test src/supervisor/repository-init.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] After the first checkout, `.git/objects` has no pack file.
- [ ] `initRepository` starts no program of the repository.

**Out of scope.** The recovery of saved work (M3-S11).

### M2-S7-T07b Do the checkout in the start sequence

- Size: small
- Depends on: M2-S7-T06b, M2-S7-T07
- Implements: none
- Secondary: GIT-21, GIT-22
- Read: nothing more
- Files: create `src/controller/git-flow/author.ts`; create `src/controller/git-flow/author.test.ts`; change `src/controller/lifecycle/start-steps.ts`; change `tests/e2e/start.test.ts`
- Gives:
  - `readAuthor` in `src/controller/git-flow/author.ts`: `readAuthor(clock: Clock): Promise<{ authorName?: string; authorEmail?: string }>`
- Uses:
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages): StartStep[]` (M2-S7-T01c)
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; before: BeforeStart; hello?: HelloAnswer; targets: AuditTarget[] }` (M2-S7-T03)
  - `RepositoryInit` in `src/shared/link/catalog.ts`: `type RepositoryInit = { branch: string; base: string; mainBranch: string; authorName?: string; authorEmail?: string }` (M2-S7-T07)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `ProjectRecord` in `src/shared/records/projects.ts`: `type ProjectRecord = { id: string; name: string; source: string; settings: Record<string, unknown>; imageDigest?: string; imageDigestAt?: number; approvedAddresses: string[]; refreshedAt?: number; refreshFailure?: string }` (M0-S3-T02b)

**Goal.** A started workspace has the code of the project on its branch, with the name of the person as the author.

**Steps**
1. In `author.ts`, export `readAuthor`. It runs `git config --get --default "" user.name` and the same for `user.email` with `runGit(clock, { args })`. An empty output and a result other than `success` omit the value.
2. In `makeStartSteps`, add the step `checkout` after `audit`. It sends `repo.init` with `requestChange` and a new operation identifier. The values are the branch and the base commit of the record, the main branch of the project, and the result of `readAuthor`.
3. If one of the two values of the author is absent, write a log entry with the level `warn` and the message `The git configuration has no name or no address. Commits of the workspace need one.`
4. A `failure` and an `unknown` of the request end the step with this result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-22: a configuration without an author omits the values` | `src/controller/git-flow/author.test.ts` | With `GIT_CONFIG_GLOBAL=/dev/null` the result is `{}`. With a file that sets `user.name=Ada`, it is `{ authorName: "Ada" }`. |
| `GIT-21: a started workspace has its branch` | `tests/e2e/start.test.ts` | After `createWorkspace` with the name `demo`, `git -C /workspace branch --show-current` in the main container prints `mindhead/demo`, and `git status --porcelain` prints nothing. |

**Acceptance**

```sh
bun test src/controller/git-flow/author.test.ts
bun test tests/e2e/start.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The step `checkout` comes after `audit` in the list of `makeStartSteps`.

### M2-S7-T08 Hand commits over to a second workspace

- Size: small
- Depends on: M2-S7-T06b
- Implements: GIT-19, GIT-20
- Read: docs/specs/workspaces/git-flow.md section 4.3 and table 1
- Files: create `src/controller/git-flow/handover.ts`; create `src/controller/git-flow/handover.test.ts`
- Gives:
  - `mayHandOver` in `src/controller/git-flow/handover.ts`: `mayHandOver(actor: ActionCaller, sender: WorkspaceRecord & { id: string }, receiver: WorkspaceRecord & { id: string }, orchestratorId: string | undefined): Outcome<true, "no_relation">`
  - `handOver` in `src/controller/git-flow/handover.ts`: `handOver(deps: LifecycleDeps, actor: ActionCaller, senderId: string, receiverId: string): Promise<Outcome<{ reference: string; commit: string }, "no_relation" | "no_commits" | GitRefusal>>`
- Uses:
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string }` (M1-S5-T03b)
  - `WorkspaceRecord` in `src/shared/records/projects.ts`: `type WorkspaceRecord = z.infer<typeof workspaceSchema> // Workspace in table 3 of docs/specs/interfaces/data-model.md, with id and hostId` (M0-S3-T02b)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `enginePush` in `src/controller/git-flow/engine-push.ts`: `enginePush(engine: EngineAccess, input: { mirror: string; container: string; directory: string; references: readonly string[]; prune: boolean }): Promise<Outcome<true, GitRefusal>>` (M2-S7-T06)
  - `readMain` in `src/controller/lifecycle/read-before-start.ts`: `readMain(engine: HostEngine, workspaceId: string): Promise<Outcome<{ state: "running" | "stopped" | "absent"; end?: MainEnd }>>` (M2-S7-T03)
  - `GitRefusal` in `src/controller/git-flow/run-git.ts`: `type GitRefusal = "git_refused" | "git_absent"` (M1-S5-T01)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `workspaceRef` in `src/controller/git-flow/workspace-refs.ts`: `workspaceRef(workspaceId: string, name: "base" | "head"): string` (M1-S5-T10)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `makeExecEngine` in `src/testing/exec-engine.ts`: `makeExecEngine(containers: Record<string, Record<string, string>>): Promise<{ engine: EngineAccess; calls(): string[][]; loseNext(when: "before" | "after"): void; remove(): Promise<void> }>` (M2-S7-T06)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `readRef` in `src/controller/git-flow/workspace-refs.ts`: `readRef(clock: Clock, mirror: string, ref: string): Promise<Outcome<Found<string>, GitRefusal>>` (M1-S5-T10)

**Goal.** Commits of one workspace go from the mirror into the code volume of exactly one other workspace, and only for somebody who has the relation.

**Steps**
1. In `handover.ts`, export the pure function `mayHandOver`. A person has permission. An agent has it if its workspace is `orchestratorId`, the orchestrator of the project of the two workspaces.
2. An agent also has it if its workspace is the parent of the sender, and is the receiver or the parent of the receiver. Each other case, also two workspaces of different projects, gives `failure("no_relation", "This agent cannot hand over commits between these workspaces.")`.
3. Export `handOver`. Read the two records, and call `mayHandOver` before all else. Read the commit with `readRef(deps.clock, mirror, workspaceRef(senderId, "head"))`; the mirror is `controllerFiles(deps.dirs).mirror(projectId)`. An absent one gives `failure("no_commits", "The controller has no commits of the workspace <sender name>.")`.
4. Push this one commit with `enginePush` to the main container of the receiver, the directory `/workspace` and the reference `<commit>:refs/remotes/mindhead/<sender name>` with a leading `+`, without `prune`. The result has this reference and the commit.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-19: only the receiver gets the commits` | `src/controller/git-flow/handover.test.ts` | `makeExecEngine` has the directories of two main containers and of `/mindhead/repo`. After `handOver`, `git cat-file -e <commit>` succeeds in the receiver and fails in the repository volume and in the third directory. |
| `GIT-20: an agent without a relation is refused` | same | An agent of the same project that is not the parent and not the orchestrator gets `failure` with `no_relation`, and `calls()` of the engine is empty. |
| `GIT-20: the person, the parent and the orchestrator can hand over` | same | One case for each of the three gives `success`. A parent of the sender only gives `no_relation`. |
| `GIT-19: a lost answer is examined` | same | `loseNext("after")` gives `success`, and `loseNext("before")` gives `unknown`. |

**Acceptance**

```sh
bun test src/controller/git-flow/handover.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mayHandOver` runs before each push.
- [ ] `handover.ts` does not contain the name of the repository volume.

**Out of scope.** The copy of the commits of a workspace into the mirror (M3-S9). The agent command `take` (M5-S4).

### M2-S7-T09 Refresh the main branch in a workspace

- Size: small
- Depends on: M2-S7-T06b
- Implements: GIT-23, GIT-24
- Read: docs/specs/workspaces/git-flow.md sections 4.2 and 4.3
- Files: create `src/controller/git-flow/sync.ts`; create `src/controller/git-flow/sync.test.ts`
- Gives:
  - `SyncAnswer` in `src/controller/git-flow/sync.ts`: `type SyncAnswer = { reference: string; commit: string; missing: Outcome<number>; refreshed: { ok: true } | { ok: false; cause: string; ageMs: number | "not_known" } }`
  - `syncWorkspace` in `src/controller/git-flow/sync.ts`: `syncWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<SyncAnswer, string>>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `Refresher` in `src/controller/git-flow/refresh.ts`: `interface Refresher { refresh(projectId: string): Promise<Outcome<true, GitRefusal | "not_found">>; baseForStart(projectId: string, branch: string): Promise<Outcome<StartBase, "no_base_commit" | "not_found">>; start(): void; stop(): Promise<void> }` (M1-S5-T09)
  - `ProjectRecords` in `src/controller/projects/project-records.ts`: `interface ProjectRecords { list(): StoredProject[]; get(id: string): Found<StoredProject>; add(id: string, make: (names: string[]) => Outcome<ProjectInput, string>): Promise<Outcome<StoredProject, string>>; update(id: string, change: ProjectChange): Promise<Outcome<StoredProject, string>> }` (M1-S5-T03b)
  - `updateRepositoryVolume` in `src/controller/git-flow/repository-volume.ts`: `updateRepositoryVolume(deps: LifecycleDeps, input: { projectId: string; host: LifecycleHost; helperImage: string }): Promise<Outcome<true, string>>` (M2-S7-T06b)
  - `enginePush` in `src/controller/git-flow/engine-push.ts`: `enginePush(engine: EngineAccess, input: { mirror: string; container: string; directory: string; references: readonly string[]; prune: boolean }): Promise<Outcome<true, GitRefusal>>` (M2-S7-T06)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `makeExecEngine` in `src/testing/exec-engine.ts`: `makeExecEngine(containers: Record<string, Record<string, string>>): Promise<{ engine: EngineAccess; calls(): string[][]; loseNext(when: "before" | "after"): void; remove(): Promise<void> }>` (M2-S7-T06)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `readRef` in `src/controller/git-flow/workspace-refs.ts`: `readRef(clock: Clock, mirror: string, ref: string): Promise<Outcome<Found<string>, GitRefusal>>` (M1-S5-T10)

**Goal.** A workspace gets the newest commit of the main branch, and a failed refresh tells the age of the commits.

**Steps**
1. In `sync.ts`, export `syncWorkspace`. Call `refresher.refresh(projectId)`. After a `failure` or an `unknown`, continue, and put its message and the age into `refreshed`. The age is `clock.now()` minus `refreshedAt` of the project record, or `not_known` without this field.
2. Call `updateRepositoryVolume` with the helper image of `lifecycle.images`. Then call `enginePush` with the mirror `controllerFiles(deps.dirs).mirror(projectId)` for the main container, `/workspace` and the one reference `+refs/heads/<main branch>:refs/remotes/origin/<main branch>`, without `prune`. A result other than `success` of one of the two ends the function.
3. `commit` is the commit of the main branch, which `readRef` reads in the mirror, and `reference` is `refs/remotes/origin/<main branch>`.
4. Calculate `missing` with `exec <main container> git -C /workspace rev-list --count HEAD..<reference>`. A command that fails, and an output that is not a number, give `unknown`, never the number 0.
5. A second call for the same workspace during a sync waits for the first one and gives its result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-23: only the git reference of the main branch changes` | `src/controller/git-flow/sync.test.ts` | The origin gets a commit on `main` and one on `other`, and the workspace has a changed file. After the sync, `git for-each-ref` of the workspace differs only in `refs/remotes/origin/main`, `git status --porcelain` is equal, and `missing` is 1. |
| `GIT-24: a failed refresh gives the cause and the age` | same | The origin directory is moved away, and `refreshedAt` is 600000 ms before `clock.now()`. `refreshed` has `ok: false`, a `cause` that is the `message` of the result of `refresh`, and `ageMs: 600000`. |
| `GIT-24: a count that git cannot make is not known` | same | The workspace has no `HEAD` commit. `missing` has the kind `unknown`. |

**Acceptance**

```sh
bun test src/controller/git-flow/sync.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The answer has the condition of the refresh in each case.
- [ ] No branch and no file of the agent changes.

**Out of scope.** The agent command `mindhead sync` (M5-S4).

### M2-S7-T10 Run the setup command one time

- Size: medium
- Depends on: M2-S7-T02, M2-S7-T07b
- Implements: none
- Secondary: PRJ-20, PRJ-21, LFC-24
- Read: docs/specs/workspaces/lifecycle.md section 4.5 item 7; docs/specs/controller/projects.md requirements PRJ-20 and PRJ-21
- Files: change `src/shared/records/lifecycle-data.ts`; create `src/controller/lifecycle/setup-command.ts`; create `src/controller/lifecycle/setup-command.test.ts`; change `src/controller/lifecycle/start-steps.ts`
- Gives:
  - `runSetupCommand` in `src/controller/lifecycle/setup-command.ts`: `runSetupCommand(context: StartContext): Promise<Outcome<true>>`
  - `SetupMark` in `src/shared/records/lifecycle-data.ts`: `type SetupMark = { state: "started" | "still_running" } | { state: "ended"; exitCode: number }`
  - `LifecycleData` in `src/shared/records/lifecycle-data.ts`: `type LifecycleData = { taskPrompt: string; attempt: number; adopted: boolean; promptTyped: boolean; stopCause?: StopCause; pendingExplanation?: string; setup?: SetupMark; setupNotice?: string; agentOp?: string; images?: { workspace: string; helper: string }; mainEnd?: MainEnd }`
- Uses:
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; before: BeforeStart; hello?: HelloAnswer; targets: AuditTarget[] }` (M2-S7-T03)
  - `LifecycleData` in `src/shared/records/lifecycle-data.ts`: `type LifecycleData = { taskPrompt: string; attempt: number; adopted: boolean; promptTyped: boolean; stopCause?: StopCause; pendingExplanation?: string; agentOp?: string; images?: { workspace: string; helper: string }; mainEnd?: MainEnd }` (M2-S7-T01)
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { connect(workspaceId: string): Promise<Outcome<HelloAnswer>>; get(workspaceId: string): Found<WorkspaceLink>; close(workspaceId: string): void; onEnd(run: (workspaceId: string, cause: string) => void): () => void }` (M2-S7-T01b)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages): StartStep[]` (M2-S7-T01c)
  - `updateWorkspace` in `src/controller/lifecycle/transitions.ts`: `updateWorkspace(store: Store, workspaceId: string, change: (old: WorkspaceRecord) => Omit<WorkspaceRecord, "state">): Promise<Outcome<true, "absent" | "not_saved">>` (M2-S7-T02)
  - `setupCommandStart` in `src/shared/setup-command.ts`: `setupCommandStart(command: string): { argv: string[]; directory: string; terminal: string }` (M1-S5-T14b)
  - `setupResultText` in `src/shared/setup-command.ts`: `setupResultText(exitCode: number): Found<{ person: string; agent: string }>` (M1-S5-T14b)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `makeError` in `src/shared/errors/error-message.ts`: `makeError(input: Omit<ErrorBody, "cause"> & { cause: ErrorCause }): ErrorBody` (M0-S4-T06)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** The setup command of a project prepares a new workspace before its agent starts, and a failure of it reaches a person.

**Steps**
1. Add `setup` and `setupNotice` to `LifecycleData` with `SetupMark` and its schema. In `setup-command.ts`, export `runSetupCommand`. Without a setup command in the project, or with `lifecycle.setup` in the state `ended` or `still_running`, give `success(true)` and do nothing. Store `{ state: "started" }` before the first request.
2. Send `term.open` with `requestChange`: the terminal, the arguments and the directory of `setupCommandStart`, 80 columns and 24 rows. If `lifecycle.setup` was already `started` and `hello` has the terminal `setup`, open no second one. A `failure` and an `unknown` of `term.open` end the start.
3. Read `term.state` each 1000 ms of the `Clock` until it has an exit code. Define `SETUP_LIMIT_MS = 900000` (Lifecycle section 4.5). At this limit, store `still_running` and give `success(true)`: the command continues to run.
4. At the end, store `{ state: "ended", exitCode }`. If `setupResultText(exitCode)` is found, store its text `agent` in `lifecycle.setupNotice`. Raise the problem `setup:<workspaceId>` with `makeError`: the code `internal-error`, the outcome `failure`, the text `person` as the known cause, and the next step `Correct the setup command of the project.` The start continues.
5. In `makeStartSteps`, add the step `setup` after `checkout`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-20: the setup command runs with bash in the workspace directory` | `src/controller/lifecycle/setup-command.test.ts` | The project has the command `pwd; echo $BASH_VERSION`. The recorded `term.open` has `argv` `["bash", "-c", "pwd; echo $BASH_VERSION"]`, `cwd` `/workspace` and the terminal `setup`. |
| `PRJ-21: the exit code reaches the person and the agent` | same | `term.state` gives the exit code 3. `problems.present()` has the key `setup:<id>` with a cause that contains `3`, `setupNotice` contains `3`, and the result is `success`. |
| `LFC-24: the setup command runs only at the first start` | same | After two starts, `received()` has one `term.open` for `setup`. A start with the mark `started` and the terminal `setup` in `hello` opens none. |
| `PRJ-20: the start continues after 15 minutes` | same | `term.state` always gives `running`. After `clock.advance(900000)`, the result is `success` and `lifecycle.setup` is `{ state: "still_running" }`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/setup-command.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The command text comes from the project settings and goes to `bash` as one argument.
- [ ] The step changes only its own fields of `lifecycle`.

### M2-S7-T11 Start the agent with its mark

- Size: medium
- Depends on: M2-S7-T07b, M2-S7-T10
- Implements: LFC-14, LFC-15, LFC-16, LFC-42
- Read: docs/specs/workspaces/lifecycle.md sections 4.3, 4.6 and 4.7
- Files: create `src/controller/lifecycle/agent-start.ts`; create `src/controller/lifecycle/agent-start.test.ts`; change `src/controller/lifecycle/start-steps.ts`; change `src/controller/lifecycle/open-lifecycle.ts`; change `src/controller/components/start-controller.ts`; change `tests/e2e/start.test.ts`
- Gives:
  - `AgentCommands` in `src/controller/lifecycle/agent-start.ts`: `type AgentCommands = { first(text: string): string[]; resume(): string[]; env: Record<string, string>; promptRoute: "argument" | "terminal" }`
  - `runAgentStep` in `src/controller/lifecycle/agent-start.ts`: `runAgentStep(context: StartContext, commands: AgentCommands): Promise<Outcome<true>>`
  - `openAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `openAgentTerminal(context: StartContext, commands: AgentCommands, argv: string[]): Promise<Outcome<true>>`
  - `setAgentStartMark` in `src/controller/lifecycle/agent-start.ts`: `setAgentStartMark(deps: LifecycleDeps, workspaceId: string, mark: "asked" | "started", more?: { instance: string; operation: string }): Promise<Outcome<true, string>>`
  - `LifecycleParts` in `src/controller/lifecycle/open-lifecycle.ts`: `type LifecycleParts = { clock: Clock; ids: IdSource; hosts: HostService; projects: ProjectRecords; refresher: Refresher; builder: ImageBuilder; images(): { settings: BuildSettings; programs: MindheadFiles }; accessOf: HostServiceDeps["accessOf"]; agent: AgentCommands }`
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages, agent: AgentCommands): StartStep[]`
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands }): Promise<Outcome<Controller, string>>`
- Uses:
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms }): Promise<Outcome<Controller, "start_failed">>` (M1-S2-T15b)
  - `openLifecycle` in `src/controller/lifecycle/open-lifecycle.ts`: `openLifecycle(controller: Controller, parts: LifecycleParts): LifecycleDeps` (M2-S7-T02c)
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; before: BeforeStart; hello?: HelloAnswer; targets: AuditTarget[] }` (M2-S7-T03)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages): StartStep[]` (M2-S7-T01c)
  - `AGENT_TERMINAL` in `src/controller/lifecycle/read-before-start.ts`: `const AGENT_TERMINAL = "agent"` (M2-S7-T03)
  - `updateWorkspace` in `src/controller/lifecycle/transitions.ts`: `updateWorkspace(store: Store, workspaceId: string, change: (old: WorkspaceRecord) => Omit<WorkspaceRecord, "state">): Promise<Outcome<true, "absent" | "not_saved">>` (M2-S7-T02)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `runControllerChild` in `src/testing/lifecycle-bench.ts`: `runControllerChild(directory: string, words: string[]): { waitFor(line: string): Promise<void>; kill(): Promise<void> }` (M2-S7-T01b)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)

**Goal.** The store shows at each moment if the command that starts the agent went out, and the agent gets its task prompt one time.

**Steps**
1. In `agent-start.ts`, export `AgentCommands`. A later sprint makes it from a harness definition. The tests use `test-agent.sh` with the text as its argument and `--continue` for `resume()`; `start.test.ts` first writes the script to `/home/agent/test-agent.sh`. Add `agent` to `LifecycleParts` and to `makeStartSteps`.
2. Give `startController` the option `agent`, which goes to `openLifecycle`, and keep its other options, also `programs`. Without it, `first` and `resume` give `["bash"]`, `env` is empty and `promptRoute` is `terminal`, until M3-S3 gives the commands of a harness.
3. Export `setAgentStartMark`, the only writer of the mark after the record was made. `asked` after `started` throws a `Bug`. Its type has no `none` (LFC-42). `more` goes into `supervisorInstance` and `lifecycle.agentOp` in the same transaction.
4. Export `openAgentTerminal`. Make a new operation identifier. Before the request, store the instance of `context.hello`, the identifier and the mark `asked`; with the mark `started`, store only the first two (LFC-14). If this write fails, give its result and send no request.
5. Then send `term.open` with `requestChange` for the terminal `AGENT_TERMINAL`, `argv`, `env`, the directory `/workspace`, 80 columns and 24 rows. After `success`, store `started` (LFC-15). A `failure` and an `unknown` end the start, and the mark stays as it is.
6. Export `runAgentStep`. If `context.hello` has the terminal `AGENT_TERMINAL` with the state `running`, store only `started`. Else open it with `first(taskPrompt)` for the mark `none`, and with `resume()` for the other two marks (LFC-16). M2-S7-T13 makes the decision for `asked` exact.
7. Add the step `agent` as the last one in `makeStartSteps`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-14: the store has asked and the instance before the command` | `src/controller/lifecycle/agent-start.test.ts` | The child runs with `--hold term.open` in a project without a setup command, and gets `SIGKILL` at `held`. The record has the mark `asked`, the instance of `hello`, and an `agentOp` of 32 digits. With the mark `started` before, the mark stays `started`. |
| `LFC-16: a later start tells the program to continue` | same | With the mark `started`, `argv` of `term.open` is equal to `resume()` and does not contain the task prompt. |
| `LFC-42: the mark never goes back to none` | same | A first start, a start that fails in the step `audit`, and a further start. After each one, the mark is `asked` or `started`. `setAgentStartMark(..., "asked")` after `started` throws. |
| `LFC-14: a mark that the store refuses stops the start` | same | The store refuses the write with its fault `refuseCommit`. `received()` has no `term.open` for `agent`, and the result is not `success`. |
| `LFC-15: a full start on a real engine gives started` | `tests/e2e/start.test.ts` | The mark is `started` and the state `running`. `cat /home/agent/test-agent.log` prints one line, the task prompt. |

**Acceptance**

```sh
bun test src/controller/lifecycle/agent-start.test.ts
bun test tests/e2e/start.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `agent-start.ts` names no harness.
- [ ] Only `setAgentStartMark` writes the mark after the record was made with `none`.

**Out of scope.** The harness definitions and the agent state (M3-S3). Text that the supervisor types into the terminal (M3-S5).

### M2-S7-T12 Continue an interrupted start

- Size: medium
- Depends on: M2-S7-T04, M2-S7-T11
- Implements: LFC-17, LFC-18, LFC-45, LFC-46
- Read: docs/specs/workspaces/lifecycle.md section 4.7
- Files: create `src/controller/lifecycle/interrupted-start.ts`; create `src/controller/lifecycle/interrupted-start.test.ts`; change `src/controller/lifecycle/start.ts`; change `src/controller/lifecycle/start-steps.ts`; change `src/controller/components/start-controller.ts`
- Gives:
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; before: BeforeStart; keep: boolean; hello?: HelloAnswer; targets: AuditTarget[] }`
  - `runSteps` in `src/controller/lifecycle/start.ts`: `runSteps(deps: LifecycleDeps, workspaceId: string, run: { kind: StartKind; before: BeforeStart; keep: boolean; signal: AbortSignal }): Promise<Outcome<{ state: "running" }, string>>`
  - `continueStart` in `src/controller/lifecycle/start.ts`: `continueStart(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "running" }, string>>`
  - `continueInterruptedStarts` in `src/controller/lifecycle/interrupted-start.ts`: `continueInterruptedStarts(deps: LifecycleDeps, hostId: string): Promise<void>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; before: BeforeStart; hello?: HelloAnswer; targets: AuditTarget[] }` (M2-S7-T03)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(images: StartImages, agent: AgentCommands): StartStep[]` (M2-S7-T11)
  - `BeforeStart` in `src/controller/lifecycle/read-before-start.ts`: `type BeforeStart = { main: "absent" | "stopped" } | { main: "running"; agent: "running" | "none"; hello: HelloAnswer }` (M2-S7-T03)
  - `readBeforeStart` in `src/controller/lifecycle/read-before-start.ts`: `readBeforeStart(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<BeforeStart>>` (M2-S7-T03)
  - `endFailedStart` in `src/controller/lifecycle/failed-start.ts`: `endFailedStart(deps: LifecycleDeps, workspaceId: string, failed: FailedStep): Promise<Outcome<true, string>>` (M2-S7-T04)
  - `WorkspaceLocks` in `src/controller/lifecycle/workspace-lock.ts`: `class WorkspaceLocks { run<T>(workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<T>): Promise<T>; busy(workspaceId: string): Found<string>; abort(workspaceId: string, cause: string): Promise<void> }` (M2-S7-T02)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)
  - `ReconcileHost` in `src/controller/hosts/host-check.ts`: `type ReconcileHost = (hostId: string, containers: readonly ContainerData[]) => Promise<void>` (M1-S2-T09)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `runControllerChild` in `src/testing/lifecycle-bench.ts`: `runControllerChild(directory: string, words: string[]): { waitFor(line: string): Promise<void>; kill(): Promise<void> }` (M2-S7-T01b)

**Goal.** A new controller process continues each start that the end of the last one interrupted, without a command and without a new attempt.

**Steps**
1. In `start.ts`, move the part of `startWorkspace` from the first step up to T4 into `runSteps`. Its caller has the lock and did the transition to `creating`. In the step `containers`, `keep` with a `before` that has a `hello` uses this container and makes none. `startWorkspace` gives `keep: false`.
2. Export `continueStart`. In the lock, a state other than `creating` gives `success` for `running`, else `failure("not_permitted", ...)`. Then it calls `readBeforeStart` and `runSteps` with `other_start` and `keep: true`. It does not change `attempt`. The step `audit` always runs again. `startWorkspace` of a `first_start` that finds `running` gives `success`.
3. A `readBeforeStart` with `unknown`, or `hostOf` with `host_not_online`, ends `continueStart` with this result, and the state stays `creating` (LFC-45). A step that fails ends the start with `endFailedStart` only if `engine.read(["version", "--format", "json"])` then succeeds. Else the state stays `creating`.
4. `runSteps` races each step with its signal. The abort reason `controller_end` gives `unknown("interrupted", "controller_end")`, does not call `endFailedStart` and changes no state (LFC-18).
5. In `interrupted-start.ts`, export `continueInterruptedStarts`. For each workspace of the host with the state `creating`, `adopted: false` and no sequence in `locks.busy`, call `continueStart`, all at the same time. A throw of one is logged and does not stop the others.
6. In `start-controller.ts`, give the host service a `ReconcileHost` function that calls `continueInterruptedStarts`, in the place of the function that does nothing. It does not wait for the starts. `stop` of the controller first calls `locks.abort` with `controller_end` for each busy workspace.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-17: a new controller continues a start` | `src/controller/lifecycle/interrupted-start.test.ts` | The store has a workspace in `creating` with the mark `none`. After `continueInterruptedStarts`, `term.open` for `agent` has the task prompt, and the state is `running`. |
| `LFC-18: the end of the controller records no failed start` | same | For each step that sends a command, the child is held in it with `--hold` and gets `SIGKILL`. A new bench on the same directory continues. The state becomes `running`, and the store has 0 failed starts. |
| `LFC-45: a host without an answer holds the start` | same | `hostOf` gives `host_not_online` during `clock.advance(300000)`. The state is `creating`, and the store has 0 failed starts. Then the host is online, and a new call gives `running`. |
| `LFC-46: a continued start is the same attempt` | same | `lifecycle.attempt` is 1 before and after. |

**Acceptance**

```sh
bun test src/controller/lifecycle/interrupted-start.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One workspace whose continuation fails does not stop the continuation of the others.
- [ ] No timer other than `Clock` waits for the host.

**Out of scope.** The decision after a lost answer (M2-S7-T13).

### M2-S7-T13 Decide a lost answer of the agent start

- Size: medium
- Depends on: M2-S7-T12
- Implements: LFC-19, LFC-20, LFC-21, LFC-22, LFC-23
- Read: docs/specs/workspaces/lifecycle.md sections 4.6 and 4.7 with table 2
- Files: create `src/controller/lifecycle/lost-answer.ts`; create `src/controller/lifecycle/lost-answer.test.ts`; change `src/controller/lifecycle/agent-start.ts`; change `tests/e2e/start.test.ts`
- Gives:
  - `AgentStartDecision` in `src/controller/lifecycle/lost-answer.ts`: `type AgentStartDecision = "already_started" | "first" | "resume_then_first" | "resume_then_lost_text"`
  - `decideAgentStart` in `src/controller/lifecycle/lost-answer.ts`: `decideAgentStart(input: { mark: "none" | "asked" | "started"; storedInstance: string | undefined; instance: string; agentTerminal: boolean; promptTyped: boolean }): AgentStartDecision`
  - `LOST_CONVERSATION_TEXT` in `src/controller/lifecycle/lost-answer.ts`: `const LOST_CONVERSATION_TEXT: string`
- Uses:
  - `runAgentStep` in `src/controller/lifecycle/agent-start.ts`: `runAgentStep(context: StartContext, commands: AgentCommands): Promise<Outcome<true>>` (M2-S7-T11)
  - `openAgentTerminal` in `src/controller/lifecycle/agent-start.ts`: `openAgentTerminal(context: StartContext, commands: AgentCommands, argv: string[]): Promise<Outcome<true>>` (M2-S7-T11)
  - `setAgentStartMark` in `src/controller/lifecycle/agent-start.ts`: `setAgentStartMark(deps: LifecycleDeps, workspaceId: string, mark: "asked" | "started", more?: { instance: string; operation: string }): Promise<Outcome<true, string>>` (M2-S7-T11)
  - `AgentCommands` in `src/controller/lifecycle/agent-start.ts`: `type AgentCommands = { first(text: string): string[]; resume(): string[]; env: Record<string, string>; promptRoute: "argument" | "terminal" }` (M2-S7-T11)
  - `AGENT_TERMINAL` in `src/controller/lifecycle/read-before-start.ts`: `const AGENT_TERMINAL = "agent"` (M2-S7-T03)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `runControllerChild` in `src/testing/lifecycle-bench.ts`: `runControllerChild(directory: string, words: string[]): { waitFor(line: string): Promise<void>; kill(): Promise<void> }` (M2-S7-T01b)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)

**Goal.** A start after a lost answer never gives two agents and never leaves a task without an agent.

**Steps**
1. In `lost-answer.ts`, export the pure function `decideAgentStart`. Rules in sequence: an agent terminal gives `already_started`. The mark `none` gives `first`. The mark `asked` with the stored instance equal to `instance` gives `first`, or `resume_then_lost_text` if `promptTyped`.
2. Each other case (the mark `asked` with a new or an absent stored instance, and the mark `started`) gives `resume_then_first`, or `resume_then_lost_text` if `promptTyped`.
3. Export `LOST_CONVERSATION_TEXT` with the value `Your conversation is lost. Read the history of your branch with "git log" to see your work. If the rest of the work is not clear, ask a question.`
4. In `agent-start.ts`, let `runAgentStep` use the decision and write it into the log entry of the start. `already_started` stores `started` and opens nothing. An agent terminal is one with the state `running`.
5. For the two `resume` decisions, open the terminal with `resume()`. Define `NO_CONVERSATION_LIMIT_MS = 10000` (addition to the specification). Read `term.state` each 500 ms up to this limit. An exit code other than 0 before it means that there is no conversation (LFC-22).
6. Then send `term.close` for the ended terminal, and open it again: with `first(taskPrompt)` for `resume_then_first`, and with `first(LOST_CONVERSATION_TEXT)` for `resume_then_lost_text` (LFC-23). The new request has a new operation identifier.
7. An exit code of 0, and an end after the limit, open nothing more and end the step with `success`. If the second program also ends before the limit with a code other than 0, give `failure("agent_ended", "The agent ended with the exit code <n>.")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-19: an agent terminal means started` | `src/controller/lifecycle/lost-answer.test.ts` | The mark is `asked`, and `hello` has the terminal `agent` with the state `running`. The mark becomes `started`, and `received()` has no `term.open`. |
| `LFC-20: the stored instance without a terminal gets the task prompt` | same | The mark is `asked`. The first `term.open` has `argv` equal to `first(taskPrompt)`. |
| `LFC-21: a new instance first gets the command to continue` | same | The stored instance differs. The first `term.open` has `argv` equal to `resume()`. |
| `LFC-22: a program without a conversation then gets the task prompt` | same | `term.state` gives the exit code 1 after 2 seconds. The second `term.open` has `first(taskPrompt)`. With an exit after 11 seconds, there is one `term.open`. |
| `LFC-23: a typed task prompt is not given again` | same | With `promptTyped: true`, the second `term.open` has `first(LOST_CONVERSATION_TEXT)`. |
| `LFC-22: a real container without a conversation gets the task prompt` | `tests/e2e/start.test.ts` | The test sets the mark `asked` with a different instance, removes `/home/agent/test-agent.conversation` and starts the workspace. The log of the test agent ends with the lines `--continue` and the task prompt. |

**Acceptance**

```sh
bun test src/controller/lifecycle/lost-answer.test.ts
bun test tests/e2e/start.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `lost-answer.test.ts` also has a table of all 24 combinations of the inputs in the test for LFC-20.
- [ ] An `unknown` of the supervisor leads to no decision: the step gives this `unknown`.

### M2-S7-T14 Calculate the shown state

- Size: medium
- Depends on: M2-S7-T02
- Implements: LFC-7, LFC-8, LFC-9, LFC-52, LFC-55, ENG-21, ENG-23
- Read: docs/specs/workspaces/lifecycle.md sections 4.4, 4.9 and 4.14; docs/specs/hosts/engine-results.md section 4 "Host checks"
- Files: create `src/shared/shown-state.ts`; create `src/shared/shown-state.test.ts`; create `src/controller/lifecycle/workspace-view.ts`; create `src/controller/lifecycle/workspace-view.test.ts`
- Gives:
  - `StoredState` in `src/shared/shown-state.ts`: `type StoredState = "creating" | "running" | "stopping" | "stopped" | "error" | "removing"`
  - `ShownStateInput` in `src/shared/shown-state.ts`: `type ShownStateInput = { stored: StoredState; adopted: boolean; main: Known<"running" | "stopped" | "absent">; mainReadAt: number | null; link: "open" | "down"; linkCause: string | null; networkFault: { cause: string } | null }`
  - `ShownState` in `src/shared/shown-state.ts`: `type ShownState = { state: StoredState | "unreachable"; stored: StoredState; cause: string | null; lastAnswerAt: number | null; adopted: boolean; networkFault: { cause: string } | null }`
  - `shownState` in `src/shared/shown-state.ts`: `shownState(input: ShownStateInput): ShownState`
  - `WorkspaceView` in `src/controller/lifecycle/workspace-view.ts`: `type WorkspaceView = { workspaceId: string; name: string; hostId: string; projectId: string; shown: ShownState; explanation: string | null; mainEnd: MainEnd | null }`
  - `readWorkspaceViews` in `src/controller/lifecycle/workspace-view.ts`: `readWorkspaceViews(deps: LifecycleDeps, lists: ReadonlyMap<string, { containers: Known<ContainerData[]>; lastAnswerAt: number | null }>): WorkspaceView[]`
- Uses:
  - `Known` in `src/shared/known.ts`: `type Known<T> = { known: true; value: T; at: number } | { known: false; cause: string }` (M1-S2-T02)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `MainEnd` in `src/shared/records/lifecycle-data.ts`: `type MainEnd = { exitCode: number | null; outOfMemory: boolean; endedAt: number }` (M2-S7-T01)
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { connect(workspaceId: string): Promise<Outcome<HelloAnswer>>; get(workspaceId: string): Found<WorkspaceLink>; close(workspaceId: string): void; onEnd(run: (workspaceId: string, cause: string) => void): () => void }` (M2-S7-T01b)
  - `ContainerData` in `src/controller/engine-results/container-list.ts`: `type ContainerData = ObjectData & { running: boolean; image: string; state: string; mounts: { volume?: string; target: string }[]; addresses: string[] }` (M1-S1-T09)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `updateNetworkFault` in `src/controller/network-access/network-fault.ts`: `updateNetworkFault(store: Store, workspaceId: string, route: Outcome<RouteState, never>): Promise<Outcome<true, string>>` (M2-S4-T10)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** One function gives each client the state of a workspace, and a read without an answer never looks like a stop.

**Steps**
1. In `shown-state.ts`, export the types and the pure function `shownState`. `stored`, `adopted` and `networkFault` go into the result unchanged, and `lastAnswerAt` is `mainReadAt`. The network fault never changes `state` (LFC-55).
2. If `main` is not known, the state is `unreachable` with the cause of `main` (LFC-7).
3. For an adopted workspace, the state is `running` for `main` `running`, else `stopped`. Its link has no effect (LFC-52).
4. For another workspace with the stored state `running` whose `main` is `running`, a link that is `down` gives `unreachable` with `linkCause`, or `The link is down.` without one (LFC-8). In each other case, the state is `stored` and the cause is `null`.
5. In `workspace-view.ts`, export `readWorkspaceViews`. It joins each record of the store, the container list of its host and its link. A host without an entry in the map has a list that is not known, with the cause `no host check since the start`.
6. A successful list without the main container gives `main` `absent`. A list that is not known makes `main` of each workspace of this host not known. The function writes nothing (ENG-21).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-7 ENG-23: a list that is not known gives unreachable` | `src/controller/lifecycle/workspace-view.test.ts` | Two workspaces are `running`, and the list of their host is not known. The two views have the state `unreachable`, and none has `stopped`. |
| `ENG-21: a list that is not known changes no stored state` | same | The two records are equal before and after the call. |
| `LFC-8: a link that is down gives unreachable` | `src/shared/shown-state.test.ts` | The stored state is `running`, `main` is `running`, and the link is `down` with the cause `x`. The state is `unreachable`, and the cause is `x`. |
| `LFC-9: unreachable has the stored state, the cause and the time` | same | `main` is not known with the cause `time limit`, and `mainReadAt` is 5000. The result has `stored: "running"`, `cause: "time limit"` and `lastAnswerAt: 5000`. |
| `LFC-52: an adopted workspace shows its container` | same | `main` `running` with the link `down` gives `running` and `adopted: true`. `main` that is not known gives `unreachable`. |
| `LFC-55: a network fault is separate` | same | With `networkFault: { cause: "no route" }`, the state is `running`, and the result has the same fault. |

**Acceptance**

```sh
bun test src/controller/lifecycle/workspace-view.test.ts src/shared/shown-state.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test for LFC-9 also runs all six stored states with the three forms of `main`.
- [ ] No other code compares a stored state with a container state for a client.

**Out of scope.** The texts, signs and colors (M3-S2 and M4-S2).

### M2-S7-T15 Set the archived mark and show the start

- Size: medium
- Depends on: M2-S7-T04, M2-S7-T14
- Implements: LFC-54, LFC-56, LFC-57
- Read: docs/specs/workspaces/lifecycle.md sections 4.10 and 4.14
- Files: create `src/controller/lifecycle/marks.ts`; create `src/controller/lifecycle/marks.test.ts`; create `src/controller/lifecycle/route-check.ts`; create `src/controller/lifecycle/route-check.test.ts`
- Gives:
  - `archiveWorkspace` in `src/controller/lifecycle/marks.ts`: `archiveWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ archived: true; stopped: Outcome<true> }, string>>`
  - `checkWorkspaceRoutes` in `src/controller/lifecycle/route-check.ts`: `checkWorkspaceRoutes(deps: LifecycleDeps, hostId: string): Promise<void>`
  - `unarchiveWorkspace` in `src/controller/lifecycle/marks.ts`: `unarchiveWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<true, string>>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `changeState` in `src/controller/lifecycle/transitions.ts`: `changeState(deps: LifecycleDeps, workspaceId: string, transition: TransitionId, more?: StateChange): Promise<Outcome<true, "not_permitted" | "not_saved">>` (M2-S7-T02)
  - `updateWorkspace` in `src/controller/lifecycle/transitions.ts`: `updateWorkspace(store: Store, workspaceId: string, change: (old: WorkspaceRecord) => Omit<WorkspaceRecord, "state">): Promise<Outcome<true, "absent" | "not_saved">>` (M2-S7-T02)
  - `stopContainers` in `src/controller/lifecycle/stop-containers.ts`: `stopContainers(engine: HostEngine, workspaceId: string): Promise<Outcome<{ allStopped: true }, "still_running">>` (M2-S7-T04)
  - `updateNetworkFault` in `src/controller/network-access/network-fault.ts`: `updateNetworkFault(store: Store, workspaceId: string, route: Outcome<RouteState, never>): Promise<Outcome<true, string>>` (M2-S4-T10)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `networkInputOf` in `src/controller/lifecycle/start.ts`: `networkInputOf(deps: LifecycleDeps, record: WorkspaceRecord): Outcome<WorkspaceNetworkInput, "bad_rule">` (M2-S7-T01c)
  - `checkRoute` in `src/controller/network-access/network-fault.ts`: `checkRoute(engine: HostEngine, input: { gate: string; network: string; address: string }): Promise<Outcome<RouteState, never>>` (M2-S4-T10)
  - `repairGate` in `src/controller/network-access/network-fault.ts`: `repairGate(engine: HostEngine, input: GateInput): Promise<Outcome<true, GateReason>>` (M2-S4-T10)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `workspaceLabels` in `src/controller/data-model/object-labels.ts`: `workspaceLabels(input: { workspaceId: string; projectId: string; role?: "workspace" | "engine" | "egress" | "helper" }): Record<string, string>` (M2-S1-T08)
  - `addressAt` in `src/controller/network-access/workspace-network.ts`: `addressAt(subnet: string, offset: number): string` (M2-S3-T01b)

**Goal.** The two marks of a workspace change nothing in its stored state.

**Steps**
1. In `marks.ts`, export `archiveWorkspace`. In the lock, set the archived mark with `updateWorkspace` first. If `hostOf` gives `host_not_online`, give `stopped` as `unknown("no_answer", "The host does not answer.")`, send no engine command and keep the stored state (LFC-57).
2. If the host is online and the state is `running`, do T7 with the stop cause `stop_command`, close the link, call `stopContainers`, and do T9 after its `success`. Its result goes into `stopped`. In each other state, `stopped` is `success(true)`.
3. Export `unarchiveWorkspace`. It removes only the mark, sends no engine command and starts nothing (LFC-56).
4. `updateNetworkFault` stays the only writer of a network fault. In `route-check.ts`, export `checkWorkspaceRoutes`. It takes each `running` workspace of the host that is not adopted and not archived, has no sequence in `locks.busy`, and has a network mode other than `open`. It works on all at the same time, each one in its lock with the sequence name `route`.
5. Read the network of `workspaceNames` with `inspect`; its label `mindhead.subnet` gives the subnet. Without this label or an answer, change nothing. Then call `repairGate` one time, with the offset 2, the helper image of `lifecycle.images`, the `rules` of `networkInputOf` and `workspaceLabels` of the role `egress`.
6. Then call `checkRoute` with the address of `addressAt(subnet, 2)`, and give its result to `updateNetworkFault`, also if the repair failed. Log a throw and go on with the others. M2-S8-T04 calls the function at each host check.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-54: a network fault keeps the state running` | `src/controller/lifecycle/marks.test.ts` | `updateNetworkFault` with `success({ fault: true, cause: "no route" })` for a `running` workspace. The state is `running`, and `networkFault` has the cause `no route`. `success({ fault: false })` removes the fault. |
| `LFC-56: the removal of the mark starts nothing` | same | An archived workspace in `stopped`. After `unarchiveWorkspace`, the mark is absent, the state is `stopped`, and `engine.calls()` is empty. |
| `LFC-57: an archive on a host without an answer sets only the mark` | same | The host is not online. The mark is set, the state is `running`, and `engine.calls()` is empty. |
| `LFC-54: a host check stores and removes a network fault` | `src/controller/lifecycle/route-check.test.ts` | A `running` workspace in the mode `public`; `answer` gives its network and a gate that does not run. After the call, `networkFault.cause` is `the gate does not run`, the state is `running`, and one call started the gate. With a gate that runs at its address, `networkFault` is absent. |
| `LFC-54: a workspace without a gate gets no route check` | same | A workspace in the mode `open` and an adopted one in the mode `public`: `engine.calls()` is empty. |

**Acceptance**

```sh
bun test src/controller/lifecycle/marks.test.ts src/controller/lifecycle/route-check.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The archived mark is a field of its own and not a value of the stored state.

**Out of scope.** The stop of an archived workspace when its host answers again (M2-S8). The demonstration (M2-S7-T15b).

### M2-S7-T15b Add the demonstration of the start

- Size: small
- Depends on: M2-S7-T05, M2-S7-T07b, M2-S7-T12, M2-S7-T13, M2-S7-T15
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m2-s7.ts`; create `scripts/dev/demo-controller.ts`
- Gives:
  - `openDemoController` in `scripts/dev/demo-controller.ts`: `openDemoController(options: { home: string; agent: AgentCommands }): Promise<Controller & { lifecycle: LifecycleDeps }>`
- Uses:
  - `makeWorkspaceRecord` in `src/controller/lifecycle/create-workspace.ts`: `makeWorkspaceRecord(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<CreatedStart, string>>` (M2-S7-T02b)
  - `updateWorkspace` in `src/controller/lifecycle/transitions.ts`: `updateWorkspace(store: Store, workspaceId: string, change: (old: WorkspaceRecord) => Omit<WorkspaceRecord, "state">): Promise<Outcome<true, "absent" | "not_saved">>` (M2-S7-T02)
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>` (M1-S1-T12)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands }): Promise<Outcome<Controller, string>>` (M2-S7-T11)
  - `openLifecycle` in `src/controller/lifecycle/open-lifecycle.ts`: `openLifecycle(controller: Controller, parts: LifecycleParts): LifecycleDeps` (M2-S7-T02c)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `continueInterruptedStarts` in `src/controller/lifecycle/interrupted-start.ts`: `continueInterruptedStarts(deps: LifecycleDeps, hostId: string): Promise<void>` (M2-S7-T12)
  - `archiveWorkspace` in `src/controller/lifecycle/marks.ts`: `archiveWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ archived: true; stopped: Outcome<true> }, string>>` (M2-S7-T15)
  - `unarchiveWorkspace` in `src/controller/lifecycle/marks.ts`: `unarchiveWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<true, string>>` (M2-S7-T15)
  - `AgentCommands` in `src/controller/lifecycle/agent-start.ts`: `type AgentCommands = { first(text: string): string[]; resume(): string[]; env: Record<string, string>; promptRoute: "argument" | "terminal" }` (M2-S7-T11)
  - `readWorkspaceViews` in `src/controller/lifecycle/workspace-view.ts`: `readWorkspaceViews(deps: LifecycleDeps, lists: ReadonlyMap<string, { containers: Known<ContainerData[]>; lastAnswerAt: number | null }>): WorkspaceView[]` (M2-S7-T14)

**Goal.** One script shows the deliveries of the sprint on a real engine.

**Steps**
1. In `demo-controller.ts`, export `openDemoController`: a controller of `startController` with the given `MINDHEAD_HOME` and the option `agent`. It waits until the local host is `online`. With the words `<home> start <workspaceId>` as arguments, the file is a program that starts this workspace and prints `state <state>` for each change.
2. Create `demo-m2-s7.ts` with a temporary `MINDHEAD_HOME` and a local git repository as the project. Step 1 makes a workspace and prints each stored state with its time. Step 2 prints the branch and the last commit in `/workspace`.
3. Step 3 prints the log of the test agent with one task prompt. Step 4 starts the workspace again in `demo-controller.ts`, ends this process with `SIGKILL` at `state creating`, calls `continueInterruptedStarts`, and prints `running` and the attempt number 1.
4. Step 5 makes a record with `makeWorkspaceRecord`, sets its `baseCommit` to 40 zeros with `updateWorkspace`, starts it with `first_start`, and prints the state `error` and the explanation, which has the step `checkout`. Step 6 archives the first workspace, prints `stopped`, and removes the mark.
5. Print `STEP <n> OK: <text>` for each step and `M2-S7 DEMO PASSED` at the end. Exit with 1 at the first step that fails. Remove all engine objects in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m2-s7.ts
bun run trace M2-S7
bun run check
```

Expected: six lines that start with `STEP 1 OK` to `STEP 6 OK` and the last line `M2-S7 DEMO PASSED`; `0 requirements without a test`; exit code 0.

**Done when**
- [ ] The demonstration leaves no container, volume or network that it made.
- [ ] Step 1 prints `creating` and then `running`.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| LFC-3 | The store has `stopping` before the first engine command of a stop. | M2-S8 |
| LFC-3 | The store has `removing` before the first engine command of a removal. | M3-S16 |
| LFC-5 | A start and a removal at the same moment do not mix their engine commands. | M3-S12 |
| LFC-13 | An adoption and a reconciliation send no command that stops or removes the containers of an agent that runs. | M2-S8 |
| LFC-16 | A real harness definition gives the options that continue a conversation. | M3-S3 |
| LFC-23 | The supervisor types the task prompt for a harness without a prompt argument, and the event `told` sets the mark. | M3-S16 |
| LFC-46 | A task has one attempt after an interrupted start, and the count for the start limit does not change. | M5-S2 |
| LFC-7 | `mindhead ls` shows `unreachable`. | M3-S15 |
| LFC-7 | The window shows `unreachable`. | M4-S13 |
| LFC-8 | The two clients show `unreachable` for a link that is down. | M4-S13 |
| LFC-9 | The two clients show the stored state, the cause and the time of the last answer. | M4-S13 |
| LFC-52 | The two clients show the state of the main container and the word "adopted". | M4-S13 |
| LFC-55 | `mindhead ls` shows the network fault and its cause. | M3-S15 |
| LFC-55 | The window shows the network fault and its cause. | M4-S13 |
| LFC-39 | A client shows the error text of the failed step to the person. | M3-S15 |
| ENG-23 | The two clients show no `stopped` for a list that is not known. | M4-S13 |
| GIT-17 | A publication request puts no commit of an agent into the repository volume. | M3-S16 |
| GIT-21 | In a recovery of saved work, the branch starts at the saved commit. | M3-S16 |
| GIT-23 | The agent command `mindhead sync` calls the refresh and prints its answer. | M5-S4 |
| GIT-19 | A handover takes the commits through the mirror (the fetch of M3-S9) and sends them only to the code volume of the receiver. | M3-S9 |
| GIT-20 | A handover that an agent requests with the agent command is refused unless the agent is the parent agent or the orchestrator of the two workspaces. | M5-S4 |
| GIT-24 | The answer of the agent command `mindhead sync` for a failed refresh contains the cause and the age of the commits. | M5-S4 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M2-S7
```

Expected: each command exits with 0; the end-to-end suite reports `0 fail`; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m2-s7.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 1 shows the states `creating` and `running`. Step 5 shows an explanation with a cause. The last line is `M2-S7 DEMO PASSED`.
