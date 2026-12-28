# M4-S12 Pages for hosts, projects and removal, and the Environment view

Milestone: M4 window
Sprint: M4-S12
Depends on: M4-S11
Requirements: none
Specifications: none
Tasks: 20
New dependencies: none

## Goal

Show in the window what the sprints M0-S2 to M3-S13 gave to "each client" or to "the window" for hosts, images, projects, harness versions, secrets, issues and removal, and add the Environment view of an agent.
This sprint implements no new requirement. `python3 docs/build/tools/plan.py carried` lists the rows that it takes (`-> M4-S12`).

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> M4-S12 '
grep -c "registerSettingsPart" src/window/navigation/settings-page.tsx
grep -c "windowPages" src/testing/window-pages.ts
```

Expected: `bun run check` exits with 0; the second command prints the number of carried rows for this sprint; each `grep -c` of a source file prints a count above 0.

## Deliveries

- D1: The window shows each fact that a carried row for this sprint names, in the page that `SETTING_PLACES` or the page list gives (M4-S12-T01, M4-S12-T01b, M4-S12-T01c, M4-S12-T02, M4-S12-T03, M4-S12-T04, M4-S12-T05, M4-S12-T06, M4-S12-T06b, M4-S12-T07, M4-S12-T08, M4-S12-T09, M4-S12-T10, M4-S12-T11, M4-S12-T11b, M4-S12-T12).
- D2: The Environment view of an agent exists (`registerView("environment", ...)`) and shows the network and the isolation of the workspace (M4-S12-T14, M4-S12-T14b). The skills come in M5-S12, the devices in M6-S2.
- D3: The window opens the explanation of a workspace in `error` in one action (M4-S12-T13).
- D4: Each new page and view is in the page list of the accessibility tests, and `MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser` passes (M4-S12-T12, M4-S12-T14, M4-S12-T15).

## Tasks

### M4-S12-T01 Put the missing facts into the state

- Size: medium
- Depends on: none
- Implements: none
- Secondary: ENG-30, IMG-33, STO-34, DGN-39
- Read: docs/specs/hosts/engine-results.md, the line of ENG-30; docs/specs/interfaces/server-interface.md table 4 and table 16 rows `Host`, `Project` and `Workspace`
- Files: change `src/shared/api/types.ts`; create `src/controller/server-interface/state-facts.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/server-interface/state-facts.test.ts`
- Gives:
  - `HostFactsMore` in `src/shared/api/types.ts`: `type HostFactsMore = { load?: { at: number; processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number> } }`
  - `ProjectFactsMore` in `src/shared/api/types.ts`: `type ProjectFactsMore = { refresh?: { at?: number; cause?: string }; problems: { setting: string; value: string; cause: string }[] }`
  - `WorkspaceFactsMore` in `src/shared/api/types.ts`: `type WorkspaceFactsMore = { image?: "current" | "older" | "not known"; owner?: { name?: string; cause?: string }; explanation?: { at: number; text: string }; egress?: Egress }`
  - `stateFacts` in `src/controller/server-interface/state-facts.ts`: `stateFacts(controller: Controller): { host(id: string): HostFactsMore; project(id: string): ProjectFactsMore; workspace(id: string): WorkspaceFactsMore }`
- Uses:
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `HostLoad` in `src/controller/hosts/load.ts`: `type HostLoad = { processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number>; startsInProgress: number; failedStarts: number }` (M1-S2-T11)
  - `failedStartKind` in `src/shared/records/runs.ts`: `const failedStartKind: RecordKind<FailedStartRecord>` (M0-S3-T05)
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16` (M3-S1-T10)
  - `Project` in `src/shared/api/state.ts`: `type Project // the fields of table 16` (M3-S1-T10)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `ProjectService.problems` in `src/controller/projects/project-service.ts`: `problems(projectId: string): Promise<Outcome<SettingProblem[], GitRefusal | "not_found">>` (M1-S5-T07)
  - `readWorkspaceNotes` in `src/controller/lifecycle/workspace-notes.ts`: `readWorkspaceNotes(controller: Controller): Map<string, WorkspaceNotes>` (M3-S15-T08)
  - `viewsOf` in `src/controller/components/workspace-access.ts`: `viewsOf(controller: Controller): WorkspaceView[]` (M3-S1-T08b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** The state has each fact about hosts, projects and workspaces that the pages of this sprint show, and a value that is not known says so.

**Steps**
1. In `types.ts`, export the three types, and add their fields as optional fields to the schemas of `Host`, `Project` and `Workspace` (additions to the specification). `Egress` is the type of table 16.
2. In `state-facts.ts`, export `stateFacts`. `host` has the three values of `load` of `controller.hosts.status(id)`, which is a `HostLoad`, and `at`, which is its `lastGoodCheck`. A host that was never examined has no `load`.
3. `project` has `refreshedAt` of its record as `refresh.at` and `refreshFailure` as `refresh.cause`. `problems` is `label`, `value` and `cause` of each entry of `controller.projects.problems(id)`. This call is asynchronous: keep its last answer in memory, give `[]` before the first one, and ask again after a change of the record.
4. `workspace`: `image` is `older` if `olderImage` of `readWorkspaceNotes` is `true`, `not known` if the record has no `images` in `lifecycle`, else `current`. For an adopted workspace, `owner` comes from `owner` of its entry in `viewsOf`: the name, or the cause of a read without an answer. `egress` is `{ mode, allow }` from `networkMode` and `allow` of its `startSettings`.
5. `explanation` has `at` and the text of the newest `failedStartKind` record of a workspace in `error`. It is absent in each other state. The state makes no read of the engine.
6. The readers `host`, `project` and `workspace` in `STATE_READERS` add these fields.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-30: a value that is not known is not zero` | `src/controller/server-interface/state-facts.test.ts` | A host whose `df` gave no value has `freeVolumeBytes` with the cause, and not 0. A project whose refresh never succeeded has no `at`. An adopted workspace without a read of its owner has a `cause` and no `name`. |
| `IMG-33: a workspace with an older image has the mark` | same | Two workspaces with the present and an older image name have `current` and `older`. One without `images` in its record has `not known`. |
| `STO-34: an adopted workspace has its owner` | same | The object of an adopted workspace has the name and the host, and `owner.name` is `laptop`. |
| `DGN-39: the explanation is only there for an error` | same | Two `failedStartKind` records and the state `error` give the newer one. The same records with the state `running` give no `explanation`. |

**Acceptance**

```sh
bun test src/controller/server-interface/state-facts.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No field of these types has a secret value.

**Common mistakes.** `Known` is the type of `src/shared/known.ts`. Do not make a second one.

### M4-S12-T01b Answer the usage, the blocked connections and the image

- Size: medium
- Depends on: M4-S12-T01
- Implements: none
- Secondary: ENG-29, ENG-30, EGR-44, IMG-13
- Read: docs/specs/interfaces/server-interface.md table 19 row `project.image` and table 20 rows `workspace.usage` and `workspace.blocked`; docs/specs/hosts/engine-results.md, the lines of ENG-29 and ENG-30
- Files: create `src/controller/lifecycle/environment-calls.ts`; change `src/controller/projects/calls.ts`; change `src/controller/server-interface/state.ts`; change `src/shared/api/workspaces.ts`; create `src/controller/lifecycle/environment-calls.test.ts`
- Gives:
  - `environmentHandlers` in `src/controller/lifecycle/environment-calls.ts`: `environmentHandlers(controller: Controller): Map<string, Handler>`
  - `workspace.usage` in `src/shared/api/workspaces.ts`: `workspace.usage({ id: string }): { at: number; containers: { role: string; cpu?: number; memoryBytes?: number }[]; volumes: { name: string; bytes?: number }[] }`
  - `workspace.blocked` in `src/shared/api/workspaces.ts`: `workspace.blocked({ id: string }): { blocked: { at: number; host: string; port: number; why: string }[] }`
- Uses:
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `readVolumeSizes` in `src/controller/lifecycle/removal/volume-sizes.ts`: `readVolumeSizes(deps: LifecycleDeps, workspaceId: string): Promise<VolumeSize[]>` (M3-S12-T04)
  - `GateLogLine` in `src/supervisor/gate/proxy.ts`: `type GateLogLine = { time: number; destination: string; reason: "port" | "no_rule" | "private" | "invalid" }` (M2-S3-T08)
  - `projectHandlers` in `src/controller/projects/calls.ts`: `projectHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T07)
  - `ProjectService.updateImage` in `src/controller/projects/project-service.ts`: `updateImage(caller: ActionCaller, projectId: string, signal?: AbortSignal): Promise<Outcome<StoredProject, SetRefusal | "no_custom_image">>` (M1-S5-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** A client reads what a workspace uses and which connections its gate refused, and gets the custom image of a project again.

**Steps**
1. In `workspaces.ts`, make `cpu`, `memoryBytes` and `bytes` of the result of `workspace.usage` optional (addition to the specification). A value that is not known is absent.
2. In `environment-calls.ts`, export `environmentHandlers`, and add it to `productHandlers`. The two methods work only for the stored state `running`: each other state gives `state-not-permitted`. An `unknown` of the engine stays `unknown`.
3. `workspace.usage`: read `stats --no-stream --format "{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}"` for the containers `main`, `gate` and `engine` of `workspaceNames` that exist. `cpu` is the percent value. The memory is the part before `/`, with the units `kB`, `MB`, `GB` (1000) and `KiB`, `MiB`, `GiB` (1024).
4. The volumes come from `readVolumeSizes`: a `null` is an absent `bytes`. A line of `stats` that has a different form gives a container without values.
5. `workspace.blocked`: read `logs --tail 1000` of the container `gate`. Each line that is a JSON object of `GateLogLine` gives one entry, the newest first. `destination` is `<host>:<port>`, and the last `:` divides it. Ignore each other line. `why` is `reason`.
6. In `projectHandlers`, add `project.image`. It calls `controller.projects.updateImage` with `{ kind: "person" }` and gives `imageDigest` and, as `imageAt`, the `imageDigestAt` of the project that it returns. `no_custom_image` and `no_digest` give `parameter-not-valid`, `not_found` gives `object-not-known`, `host_not_online` gives `host-no-answer`, and an engine reason gives `image-failed`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-29: the usage has a value for each container` | `src/controller/lifecycle/environment-calls.test.ts` | On `makeLifecycleBench` with a running workspace, the answers `1.50%` and `2MiB / 1GiB` of `stats` give `cpu` 1.5 and `memoryBytes` 2097152. |
| `ENG-30: a usage value that was not read is absent` | same | `--` as the memory of one container gives an entry without `memoryBytes`. A `stats` command that hangs gives `unknown` after the time limit, and no value 0. |
| `EGR-44: the refused connections of the gate are listed` | same | Two log lines of the gate for `a.test:443` and `[::1]:22`, and one line `start`, give two entries with the ports 22 and 443. |
| `IMG-13: the image of a project is read again` | same | A test `ProjectService` whose `updateImage` gives a record with a new digest: `project.image` gives this digest and its time. A project without an image gives `parameter-not-valid`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/environment-calls.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No entry of the answers has a 0 for a value that the engine did not give.

### M4-S12-T01c Change the destinations of one workspace

- Size: small
- Depends on: M4-S12-T01b
- Implements: none
- Secondary: EGR-43, EGR-44
- Read: docs/specs/isolation/network-access.md, the lines of EGR-43 and EGR-44; docs/specs/interfaces/server-interface.md table 20 row `workspace.allow`
- Files: create `src/controller/network-access/change-destinations.ts`; change `src/controller/lifecycle/environment-calls.ts`; create `src/controller/network-access/change-destinations.test.ts`
- Gives:
  - `changeDestinations` in `src/controller/network-access/change-destinations.ts`: `changeDestinations(controller: Controller, workspaceId: string, allow: string[], operationId: string): Promise<Outcome<string[], ErrorCode>>`
- Uses:
  - `environmentHandlers` in `src/controller/lifecycle/environment-calls.ts`: `environmentHandlers(controller: Controller): Map<string, Handler>` (M4-S12-T01b)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `gateRules` in `src/controller/network-access/rule-sources.ts`: `gateRules(mode: "public" | "allowlist", sources: RuleSources): Outcome<GateRules, "bad_rule">` (M2-S3-T09)
  - `workspaceRuleSources` in `src/controller/network-access/workspace-rules.ts`: `workspaceRuleSources(controller: Controller, workspaceId: string): Promise<Outcome<RuleSources, "not_readable">>` (M3-S7-T14)
  - `startReplacement` in `src/controller/network-access/resume-replacement.ts`: `startReplacement(store: Store, deps: ReplacementDeps, operationId: string, input: ReplacementInput): Promise<Outcome<true, string>>` (M2-S4-T09b)
  - `isAllowlistName` in `src/shared/project-settings.ts`: `isAllowlistName(text: string): boolean` (M1-S5-T05)
  - `ErrorCode` in `src/shared/errors/error-codes.ts`: `type ErrorCode = keyof typeof ERROR_CODES` (M0-S4-T06)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** A person changes the allowlist of one workspace, and the gate applies the new list or keeps the old one.

**Steps**
1. In `change-destinations.ts`, export `changeDestinations`. Each name must pass `isAllowlistName`; else give `parameter-not-valid` with the name in the message. A workspace whose mode is not `allowlist` gives `state-not-permitted`. An absent one gives `object-not-known`.
2. Make `oldRules` with `gateRules` from the awaited result of `workspaceRuleSources`, and `newRules` from the same sources with `allow` as `workspace`. A `not_readable` gives `failure("engine-refused", <its message>)`, and the gate stays.
3. For the stored state `running`, read the network of `workspaceNames` with `inspect`. Its label `mindhead.subnet` gives the subnet, and `images.helper` in `lifecycle` of the record gives the image. Call `startReplacement` with them, with `operationId` and with the dependencies that the start uses for a gate.
4. Only after a `success`, write the list into `startSettings.allow` of the record. For a `failure`, the old gate stays: give `network-route-absent` for `no_gate` and `engine-refused` for each other reason. An `unknown` stays `unknown`.
5. For the stored state `stopped`, only write the list: the next start uses it. Each other state gives `state-not-permitted`.
6. In `environmentHandlers`, add `workspace.allow`, which calls this function. `examine` gives the list of the record if it is equal to the parameter, else `ABSENT`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-43: a failed replacement keeps the old destinations` | `src/controller/network-access/change-destinations.test.ts` | On `makeLifecycleBench` with a workspace in the mode `allowlist` with `a.test`, the engine refuses `create` of the new gate. The result is `failure` with `engine-refused`, and the record still has `["a.test"]`. |
| `EGR-44: a running workspace gets a new gate with the new list` | same | With `["a.test", "b.test"]`, the arguments of `create` contain `b.test`, and the record has the two names after the success. |
| `EGR-44: a stopped workspace only gets the list` | same | For `stopped`, the engine gets 0 calls, and the record has the new list. The mode `public` gives `state-not-permitted`. |

**Acceptance**

```sh
bun test src/controller/network-access/change-destinations.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code writes rules into a gate that runs.

### M4-S12-T02 Show the condition of each host

- Size: small
- Depends on: M4-S12-T01
- Implements: none
- Secondary: ENG-28, HST-42, HST-24, HST-34
- Read: docs/specs/hosts/hosts.md section 4 table 2 and the lines of HST-24, HST-34, HST-42
- Files: create `src/window/accessibility/known-value.tsx`; create `src/window/navigation/host-facts.tsx`; change `src/window/navigation/host-settings.tsx`; create `src/window/navigation/host-facts.test.tsx`
- Gives:
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode`
  - `HostFactsView` in `src/window/navigation/host-facts.tsx`: `HostFactsView(props: { host: Host }): ReactNode`
- Uses:
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16` (M3-S1-T10)
  - `HostFactsMore` in `src/shared/api/types.ts`: `type HostFactsMore = { load?: { at: number; processorLoad: Known<number>; freeMemoryBytes: Known<number>; freeVolumeBytes: Known<number> } }` (M4-S12-T01)
  - `HostSettings` in `src/window/navigation/host-settings.tsx`: `HostSettings(): ReactElement` (M4-S3-T12)
  - `showKnown` in `src/shared/known.ts`: `showKnown<T>(value: Known<T>, format: (value: T) => string): string` (M1-S2-T13)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `testEnvironment` in `src/testing/page.tsx`: `testEnvironment(overrides?: Partial<WindowEnvironment>): WindowEnvironment` (M4-S2-T03)

**Goal.** A person sees the load, the nested engine and the containers of each host, with the time and the cause of what is not known.

**Steps**
1. In `known-value.tsx`, export `KnownValue`. It shows the value, or "not known: <cause>", and with `at` the time of the read as "at <time>". Without a cause, the text is "not known: the host did not give a cause".
2. In `host-facts.tsx`, export `HostFactsView`, and draw it in `HostSettings` for each host in the place of its present load values.
3. Show the processor load, the free memory and the free volume space, each with `KnownValue` and the time of the read. Without `load`, show "not known: the host was not examined".
4. For `containersKnown: false` of a host in the state `online`, show "The containers of this host are not known." with the cause of the host.
5. For `facts.nesting.ok: false`, show "A nested engine is not possible:" and `reason`, which has the condition and the repair of table 2. Without `nesting`, show it as not known.
6. For the state `offline`, show `cause` of the host object with `VisibleText`. If the cause contains `mindhead host login`, show the command `mindhead host login <name>` as a code line with the button "Copy". Remove the present line of `HostSettings` with this command.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-28: an unknown container list is told` | `src/window/navigation/host-facts.test.tsx` | A host with `online` and `containersKnown: false` shows "The containers of this host are not known." With `true`, the text is absent. |
| `HST-42: each load value has its time` | same | The three values show "at 10:00". Without `load`, the page has "not known: the host was not examined" and no "0". |
| `HST-24: the repair of a nested engine is shown` | same | With `reason` "`/dev/fuse` is not available. Load the kernel module `fuse`.", the page has this text. |
| `HST-34: a refused login shows its command` | same | A cause with `Permission denied` and the command shows `mindhead host login build-1`. The cause of an unknown host key does not show it. |

**Acceptance**

```sh
bun test src/window/navigation/host-facts.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `KnownValue` is the only component of this sprint that writes the words "not known: ".

### M4-S12-T03 Add a host with its login policy

- Size: small
- Depends on: none
- Implements: none
- Secondary: HST-39, HST-40, HST-55, INS-12
- Read: docs/specs/hosts/hosts.md, the lines of HST-39, HST-40, HST-55; docs/specs/interfaces/installation.md, the line of INS-12
- Files: create `src/window/navigation/add-host.tsx`; change `src/window/navigation/host-settings.tsx`; change `src/window/navigation/overview-page.tsx`; create `src/window/navigation/add-host.test.tsx`; change `src/window/navigation/overview-page.test.tsx`
- Gives:
  - `AddHost` in `src/window/navigation/add-host.tsx`: `AddHost(): ReactNode`
  - `LoginPolicy` in `src/window/navigation/add-host.tsx`: `LoginPolicy(props: { value: boolean | undefined; onChange: (value: boolean) => void }): ReactNode`
- Uses:
  - `Field` in `src/window/accessibility/field.tsx`: `Field(props: { label: string; help?: string; error?: string; children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode }): ReactNode` (M4-S11-T08b)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `HostSettings` in `src/window/navigation/host-settings.tsx`: `HostSettings(): ReactElement` (M4-S3-T12)
  - `OverviewPage` in `src/window/navigation/overview-page.tsx`: `OverviewPage(): ReactElement` (M4-S3-T04c)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16` (M3-S1-T10)

**Goal.** A person who adds a host decides about the logins, and a person without an engine finds this form.

**Steps**
1. In `add-host.tsx`, export `LoginPolicy`: two radio buttons with the question "Can the account logins of Mindhead go to this host?" and the answers "Yes, account logins go to this host" and "No, account logins stay off this host".
2. With "No", show "Keys still go to this host: API keys and project secrets that the harness uses."
3. Export `AddHost`: the form "Add a host" that `HostSettings` has now. Move it with its `host.add` out of `host-settings.tsx`, because each method has one file. Use `Field` and `LoginPolicy`. No answer is selected at the start. "Add" without an answer shows the error "Select if account logins can go to this host." and sends nothing.
4. `HostSettings` uses `AddHost`, and `LoginPolicy` for a change of a present host (`host.update` with `logins`).
5. `OverviewPage`: if the local host has no `engine` and there is no other host, show "This machine has no engine. Install Podman or Docker, or add a remote host that has one." with the link "Add a remote host" to `#/settings/hosts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-55: the form asks before it adds a host` | `src/window/navigation/add-host.test.tsx` | "Add" without an answer gives 0 requests and the error at the question. With "No", `host.add` has `logins: false`. |
| `HST-39: the policy of the new host is shown` | same | After the success, the row of the host has "Account logins go to this host" for `true`, and "Account logins stay off this host" for `false`. |
| `HST-40: the policy off tells about the keys` | same | "No" shows the sentence that starts with "Keys still go to this host". "Yes" does not. |
| `INS-12: a machine without an engine shows the next step` | `src/window/navigation/overview-page.test.tsx` | With one local host without `engine`, the page has the sentence and a link to `#/settings/hosts`. With a second host that is `online`, the sentence is absent. |

**Acceptance**

```sh
bun test src/window/navigation/add-host.test.tsx src/window/navigation/overview-page.test.tsx
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window sends `logins` with each `host.add`.

### M4-S12-T04 Show what a removal deletes

- Size: small
- Depends on: M4-S12-T02
- Implements: none
- Secondary: SNP-20, SNP-53, SNP-54
- Read: docs/specs/controller/snapshots.md, the lines of SNP-20, SNP-53, SNP-54; docs/specs/interfaces/server-interface.md section 4 "Effects and confirmations"
- Files: create `src/window/navigation/effect-question.tsx`; change `src/window/navigation/agent-actions.tsx`; create `src/window/navigation/effect-question.test.tsx`
- Gives:
  - `EffectQuestion` in `src/window/navigation/effect-question.tsx`: `EffectQuestion(props: { title: string; method: MethodName; params: Record<string, unknown>; confirm: string; onSend: (values: { effect: string; loss?: true }) => Promise<CallResult<unknown>>; onClose: () => void }): ReactNode`
- Uses:
  - `Effect` in `src/shared/effect.ts`: `type Effect = EffectContent & { effect: string }` (M3-S2-T09)
  - `ApiOmittedItem` in `src/shared/api/types.ts`: `type ApiOmittedItem = { path: string; type: string; size?: number; cause: string }` (M4-S1-T07)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode` (M4-S12-T02)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `CallResult` in `src/window/client-state/calls.ts`: `type CallResult<T> = Outcome<T, ErrorCode> & { error?: ApiError }` (M4-S2-T10)
  - `EffectDialog` in `src/window/navigation/agent-actions.tsx`: `EffectDialog(props: { title: string; method: string; params: object; confirm: string; onClose(): void }): ReactElement` (M4-S3-T03b)

**Goal.** One dialog shows the effect of a deletion and each loss before it accepts a confirmation.

**Steps**
1. In `effect-question.tsx`, export `EffectQuestion`. It reads `effect.get` with `method` and `params` through `useRead`, in a `Dialog`. Before the answer, the confirm button is off. A failed read shows its cause, no confirm button and never an empty list.
2. Show `items` in groups by `kind`, each with its `name` through `VisibleText` and its action. The names have the sizes already. In the group `ignored files`, show the item with the identifier `total`, and the other items, which are the paths, in a list that unfolds.
3. Show `failure` above the list as "Mindhead could not save the work: <cause>". Show each entry of `losses` with its path, size and cause. If there is a failure or a loss, show the check box "Delete this work". The confirm button is off until it is checked, and `onSend` then gets `loss: true`.
4. If `onSend` gives the code `effect-changed`, read the effect again, clear the check box, and show "The effect changed. Read the new list."
5. `EffectDialog` in `agent-actions.tsx` keeps its properties and draws `EffectQuestion`. Its `onSend` sends `method` with `params`, `effect` and `loss`. Thus each present caller, also the command "Remove", has this dialog, and its present tests pass without a change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-20: a failure and each omitted item come before the confirmation` | `src/window/navigation/effect-question.test.tsx` | With `failure` and two losses, the page shows the three causes. The button "Remove" is off, and `workspace.remove` has `loss: true` only after the check box. |
| `SNP-53: the ignored files are shown` | same | The items `3 ignored files, 12000000 bytes` and three paths: the dialog has the first text and, after a press, the three paths. |
| `SNP-54: each volume has its size` | same | The dialog has `home volume, 1200000000 bytes` and `nested engine volume, size not known`. |
| `SNP-20: a changed effect needs a new confirmation` | same | After `effect-changed`, the check box is off, the new item is in the list, and there is no second `workspace.remove` before a press. |

**Acceptance**

```sh
bun test src/window/navigation/effect-question.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An empty effect shows "Mindhead deletes nothing else."
- [ ] The first focus is on the heading of the dialog.

### M4-S12-T05 Show the loss of a host and a takeover

- Size: small
- Depends on: M4-S12-T04
- Implements: none
- Secondary: HST-63, SNP-58, STO-34, STO-48
- Read: docs/specs/hosts/hosts.md, the line of HST-63; docs/specs/controller/snapshots.md, the line of SNP-58; docs/specs/controller/store.md, the lines of STO-34 and STO-48
- Files: create `src/window/navigation/lost-host.tsx`; create `src/window/navigation/other-workspaces.tsx`; change `src/window/navigation/host-settings.tsx`; create `src/window/navigation/lost-host.test.tsx`; create `src/window/navigation/other-workspaces.test.tsx`
- Gives:
  - `LostHost` in `src/window/navigation/lost-host.tsx`: `LostHost(props: { host: Host }): ReactNode`
  - `OtherWorkspaces` in `src/window/navigation/other-workspaces.tsx`: `OtherWorkspaces(props: { hostId: string }): ReactNode`
- Uses:
  - `EffectQuestion` in `src/window/navigation/effect-question.tsx`: `EffectQuestion(props: { title: string; method: MethodName; params: Record<string, unknown>; confirm: string; onSend: (values: { effect: string; loss?: true }) => Promise<CallResult<unknown>>; onClose: () => void }): ReactNode` (M4-S12-T04)
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode` (M4-S12-T02)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `WorkspaceFactsMore` in `src/shared/api/types.ts`: `type WorkspaceFactsMore = { image?: "current" | "older" | "not known"; owner?: { name?: string; cause?: string }; explanation?: { at: number; text: string }; egress?: Egress }` (M4-S12-T01)
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16` (M3-S1-T10)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `HostSettings` in `src/window/navigation/host-settings.tsx`: `HostSettings(): ReactElement` (M4-S3-T12)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** Before a person gives up a host or takes a workspace, the window shows the work and the owner.

**Steps**
1. In `lost-host.tsx`, export `LostHost`: the button "This host does not come back", only for a host in the state `offline`. It opens `EffectQuestion` with the method `host.lost` and the confirm text "Give up this host".
2. Each loss of this effect has the name of a workspace in `path` and in `cause` the last saved commit with its time, or that there is no saved work. Above the list, show "All later work on this host is lost for Mindhead. If the host answers again, its workspaces come back as adopted workspaces."
3. In `other-workspaces.tsx`, export `OtherWorkspaces`: a list of the workspaces of the host with `controlled: false`, each with its name, the host and its owner. A failed read of the owner shows `KnownValue` with the cause. Without a name and a cause, show "no owner".
4. Each row has "Take over". It opens `EffectQuestion` with the method `workspace.takeover` and `{ ids: [id] }`. The effect has an item of the kind `owner`, whose name tells if the owner has a link now. The controller answers this method from M5-S3 on; until then the dialog shows the failure of `effect.get`.
5. `HostSettings` uses the two components for each host, in the place of its present button for a lost host.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-63 SNP-58: each workspace has its saved work and its loss` | `src/window/navigation/lost-host.test.tsx` | An effect with two losses shows `red` with "all work after 1a2b3c4 of 10:00" and `blue` with "there is no saved work". `host.lost` goes out only after the check box, with `loss: true`. |
| `STO-34: an adopted workspace has a name, a host and an owner` | `src/window/navigation/other-workspaces.test.tsx` | The row shows `red`, `build-1` and `laptop`. A failed read shows "not known: " and its cause, and not "no owner". |
| `STO-48: the link of the owner is shown before the confirmation` | same | The effect of the stand-in has the item `owner` with the name `laptop with a link now`. The dialog shows it, and `workspace.takeover` has 0 calls before the press. |

**Acceptance**

```sh
bun test src/window/navigation/lost-host.test.tsx src/window/navigation/other-workspaces.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A host in the state `online` has no button to give it up.

### M4-S12-T06 Look at a project source before the addition

- Size: small
- Depends on: none
- Implements: none
- Secondary: GIT-51, PRJ-6
- Read: docs/specs/controller/projects.md, the line of PRJ-6; docs/specs/controller/git-flow.md, the line of GIT-51
- Files: create `src/window/navigation/source-look.tsx`; create `src/window/navigation/source-look.test.tsx`
- Gives:
  - `SourceLook` in `src/window/navigation/source-look.tsx`: `type SourceLook = { name: string; branches: string[]; defaultBranch: string | null; fromDirectory: boolean; allowlist: string[] }`
  - `SourceLookForm` in `src/window/navigation/source-look.tsx`: `SourceLookForm(props: { harness?: string; onLook: (source: string, look: SourceLook | undefined) => void }): ReactNode`
- Uses:
  - `project.preview` in `src/shared/api/projects.ts`: `project.preview({ source: string; harness?: string }): { name: string; branches: string[]; defaultBranch: string | null; fromDirectory: boolean; allowlist: string[] }` (M3-S15-T12)
  - `directoryLines` in `src/shared/project-view.ts`: `directoryLines(branches: readonly string[]): string[]` (M1-S5-T14)
  - `Field` in `src/window/accessibility/field.tsx`: `Field(props: { label: string; help?: string; error?: string; children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode }): ReactNode` (M4-S11-T08b)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person can read the branches and the main branch of a source before the addition of the project.

**Steps**
1. In `source-look.tsx`, export `SourceLook`, the result of `project.preview`, and `SourceLookForm`. The method exists since M3-S15: make no second one. It writes nothing.
2. The form has the field "Address or directory" and the button "Look", which calls `project.preview` with `source` and `harness`. During the call, show "Looks at the source". After a success, call `onLook` with the source and the answer.
3. A failure shows its cause at the field. A result that is not known shows "It is not known what the source has: <cause>". Neither shows an empty list of branches.
4. A change of the field, or of `harness`, removes the last answer and calls `onLook` with `undefined`. A change of `harness` after an answer looks again. A late answer for an earlier source changes nothing.
5. Below the field, show the name and the branches: for `fromDirectory: true` each line of `directoryLines(branches)`, else the branches. All go through `VisibleText`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-51: the look shows the branches and adds no project` | `src/window/navigation/source-look.test.tsx` | After "Look" at a directory with the branches `main` and `secret-idea`, the page has the two names, and `requests` has one `project.preview` and no `project.add`. |
| `PRJ-6: a source without a default branch is told to the form` | same | With `defaultBranch: null`, `onLook` gets `null` for it. After `answerError("project.preview", ...)` with the cause `C`, the page has `C` and no branch, and `onLook` gets `undefined`. |

**Acceptance**

```sh
bun test src/window/navigation/source-look.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The form changes no object of Mindhead.

### M4-S12-T06b Add a project in the window

- Size: small
- Depends on: M4-S12-T06
- Implements: none
- Secondary: GIT-51, GIT-52, PRJ-6
- Read: docs/specs/controller/git-flow.md, the lines of GIT-51 and GIT-52
- Files: create `src/window/navigation/add-project.tsx`; change `src/window/navigation/projects-page.tsx`; create `src/window/navigation/add-project.test.tsx`; change `src/window/navigation/project-page.test.tsx`
- Gives:
  - `AddProject` in `src/window/navigation/add-project.tsx`: `AddProject(): ReactNode`
  - `ProjectForm` in `src/window/navigation/add-project.tsx`: `type ProjectForm = { source: string; name: string; mainBranch: string; host: string; harness: string; egress: Egress }`
- Uses:
  - `SourceLook` in `src/window/navigation/source-look.tsx`: `type SourceLook = { name: string; branches: string[]; defaultBranch: string | null; fromDirectory: boolean; allowlist: string[] }` (M4-S12-T06)
  - `Field` in `src/window/accessibility/field.tsx`: `Field(props: { label: string; help?: string; error?: string; children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode }): ReactNode` (M4-S11-T08b)
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `SourceLookForm` in `src/window/navigation/source-look.tsx`: `SourceLookForm(props: { harness?: string; onLook: (source: string, look: SourceLook | undefined) => void }): ReactNode` (M4-S12-T06)
  - `project.add` in `src/shared/api/projects.ts`: `project.add({ source: string; name?: string; host?: string; harness?: string; egress?: Egress; mainBranch?: string }): Project` (M3-S15-T12)
  - `ProjectsPage` in `src/window/navigation/projects-page.tsx`: `ProjectsPage(): ReactElement` (M4-S3-T08b)

**Goal.** A person sees which branches the agents can read before the project exists.

**Steps**
1. In `add-project.tsx`, export `AddProject`: the button "Add a project", which opens the form. `ProjectsPage` draws it in the place of its present form. The first step is `SourceLookForm`, which shows the name and the branches of the source.
2. The second step is there only after a look with an answer. It has the name from the answer, and the host, the harness and the network mode of the present form.
3. With a `defaultBranch` of the answer, show it as the selected value of the field "Main branch". For `null`, the field has no selection, shows "The origin does not tell its main branch. Select it.", and "Add" sends nothing.
4. "Add" sends `project.add` with the source and the values of the form, and with `mainBranch`. After the success, `go` opens the page of the project. A failure shows its cause, and the form keeps its values.
5. In `project-page.test.tsx`, let the test of the refused project look at its source first, with an answer of `project.preview`. Its assertion stays.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-51: the branches are there before the addition` | `src/window/navigation/add-project.test.tsx` | After the look, the page has `main` and `secret-idea`, and `requests` has no `project.add`. |
| `GIT-52: the text tells who can read the branches` | same | For a directory, the page has "Each agent of this project can read all these branches, also those that you never published." For an address, it does not. |
| `PRJ-6: the person selects the main branch` | same | With `defaultBranch: null`, "Add" gives 0 `project.add` and an error at the field. After a selection of `main`, the call has `mainBranch: "main"`. |

**Acceptance**

```sh
bun test src/window/navigation/add-project.test.tsx src/window/navigation/project-page.test.tsx
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The form keeps its values after a failed `project.add`.

### M4-S12-T07 Offer the network mode and the harness

- Size: medium
- Depends on: M4-S12-T06b
- Implements: none
- Secondary: EGR-46, PRJ-51, HRN-7, HRN-66
- Read: docs/specs/controller/projects.md, the line of PRJ-51 and table 3; docs/specs/agents/harnesses.md, the lines of HRN-7 and HRN-66
- Files: create `src/window/navigation/network-choice.tsx`; create `src/window/navigation/harness-choice.tsx`; change `src/window/navigation/add-project.tsx`; change `src/window/navigation/new-agent-page.tsx`; create `src/window/navigation/network-choice.test.tsx`; create `src/window/navigation/harness-choice.test.tsx`
- Gives:
  - `NetworkChoice` in `src/window/navigation/network-choice.tsx`: `NetworkChoice(props: { value: Egress; allowlist: readonly string[]; onChange: (value: Egress) => void }): ReactNode`
  - `HarnessChoice` in `src/window/navigation/harness-choice.tsx`: `HarnessChoice(props: { value: string; onChange: (id: string) => void }): ReactNode`
- Uses:
  - `networkOffer` in `src/shared/project-view.ts`: `networkOffer(allowlist: readonly string[]): NetworkOffer[]` (M1-S5-T14)
  - `AddProject` in `src/window/navigation/add-project.tsx`: `AddProject(): ReactNode` (M4-S12-T06b)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `NewAgentPage` in `src/window/navigation/new-agent-page.tsx`: `NewAgentPage(props: { item: Record<string, string> }): ReactElement` (M4-S3-T13)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `HarnessObject` in `src/shared/api/state.ts`: `type HarnessObject = { id: string; name?: string; structuredSource: boolean; terms: boolean; refused?: { element: string; cause: string } }` (M3-S3-T10)

**Goal.** A person selects the network and the harness with the facts that matter for the decision.

**Steps**
1. In `network-choice.tsx`, export `NetworkChoice`: one radio button for each entry of `networkOffer(allowlist)` with its text. `public` is selected at the start. `allowlist` shows its destinations in a text field, one in each line, which the person can change.
2. In `harness-choice.tsx`, export `HarnessChoice`: a selection of the objects `harness` of the state, which have the fields of `HarnessObject`. An entry with `refused` cannot be selected and shows its cause.
3. For `structuredSource: false`, show in the option itself and below the field: "Mindhead reads the state of this harness only from its screen. The state can be wrong or not known."
4. For `terms: true`, show "The maker of <id> has terms of use. You accept them when you select this harness." in the option and below the field. `shell` has `terms: false` and thus no such line.
5. `AddProject` uses the two components, and gives the harness to `SourceLookForm`, which then looks again: the allowlist has the destinations of the harness. `NewAgentPage` uses `HarnessChoice`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `EGR-46 PRJ-51: the allowlist is offered with its destinations` | `src/window/navigation/network-choice.test.tsx` | The offer has `public`, which is selected, and `allowlist` with `registry.npmjs.org` and `api.anthropic.com`. After a selection, `project.add` has `egress` with the mode `allowlist` and these destinations. |
| `EGR-46: the open mode is not in the offer` | same | The choice has two radio buttons, and no text "open". |
| `HRN-7: a harness without a structured source tells it before the selection` | `src/window/navigation/harness-choice.test.tsx` | The option of this harness contains "only from its screen" while another harness is selected. |
| `HRN-66: the terms are told at the selection` | same | The selection of `claude` shows "The maker of claude has terms of use." `shell` shows no text with "terms". |

**Acceptance**

```sh
bun test src/window/navigation/network-choice.test.tsx src/window/navigation/harness-choice.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The texts of the network modes come from `networkOffer` only.

### M4-S12-T08 Show the condition of a project

- Size: small
- Depends on: M4-S12-T01b, M4-S12-T02
- Implements: none
- Secondary: GIT-4, PRJ-17, PRJ-63, IMG-13
- Read: docs/specs/controller/git-flow.md, the line of GIT-4; docs/specs/controller/projects.md, the lines of PRJ-17 and PRJ-63; docs/specs/hosts/images.md, the line of IMG-13
- Files: create `src/window/navigation/project-facts.tsx`; change `src/window/navigation/project-page.tsx`; change `src/window/navigation/project-settings.tsx`; create `src/window/navigation/project-facts.test.tsx`; change `src/window/navigation/settings-page.test.tsx`
- Gives:
  - `ProjectFacts` in `src/window/navigation/project-facts.tsx`: `ProjectFacts(props: { project: Project }): ReactNode`
- Uses:
  - `Project` in `src/shared/api/state.ts`: `type Project // the fields of table 16` (M3-S1-T10)
  - `ProjectFactsMore` in `src/shared/api/types.ts`: `type ProjectFactsMore = { refresh?: { at?: number; cause?: string }; problems: { setting: string; value: string; cause: string }[] }` (M4-S12-T01)
  - `ProjectPage` in `src/window/navigation/project-page.tsx`: `ProjectPage(props: { id: string; view: string }): ReactElement` (M4-S3-T08b)
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode` (M4-S12-T02)
  - `publishWarning` in `src/shared/project-view.ts`: `publishWarning(setting: "ask" | "allow" | "deny"): Found<string>` (M1-S5-T14)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)

**Goal.** The page of a project shows an old mirror, a setting that is no longer correct, and the custom image.

**Steps**
1. In `project-facts.tsx`, export `ProjectFacts`, and draw it at the top of each view of `ProjectPage`.
2. With `refresh.cause`, show "The last refresh failed: <cause>. The last successful refresh was at <time>." Without `refresh.at`, show "There was no successful refresh." The cause goes through `VisibleText`.
3. For each entry of `problems`, show "The setting <setting> has the value <value>, which is not correct: <cause>" with a link to the view `settings` of the project.
4. With `image`, show its name, `imageDigest` and "Got at <time>" with `imageAt`. If one of them is absent, use `KnownValue`. The button "Get the image again" sends `project.image`.
5. In `ProjectSettings` of `project-settings.tsx`, a selection of `allow` for publications shows the text of `publishWarning("allow")`. "Save" sends it only after "Yes, publish without my approval" in a `Dialog`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-4: a failed refresh has its cause and a time` | `src/window/navigation/project-facts.test.tsx` | With `cause` "the origin gave no answer" and `at` 10:00, the page has the two. After an object without `cause`, the text is gone. |
| `PRJ-17: a setting that is no longer correct is shown` | same | With one problem, the page has `harness`, `old-harness`, the cause and a link to `#/projects/p1/settings`. |
| `IMG-13: the custom image has its digest and time` | same | The page has `sha256:1111` and "Got at 10:00". Without `imageAt`, it has "not known: ". |
| `PRJ-63: the publication without an approval is told` | `src/window/navigation/settings-page.test.tsx` | `allow` shows "Agents of this project then publish without a further approval." and gives 0 `project.update` before the confirmation. `ask` shows no such text. |

**Acceptance**

```sh
bun test src/window/navigation/project-facts.test.tsx src/window/navigation/settings-page.test.tsx
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The present settings tests pass without a change of their asserts.

### M4-S12-T09 Show the issues of a project

- Size: medium
- Depends on: M4-S12-T08
- Implements: none
- Secondary: GIT-16, GIT-44, GIT-46, GIT-55
- Read: docs/specs/controller/git-flow.md, the lines of GIT-16, GIT-44, GIT-46 and GIT-55
- Files: create `src/window/navigation/issues-view.tsx`; create `src/window/navigation/git-cause.tsx`; change `src/window/navigation/project-page.tsx`; change `src/window/navigation/project-facts.tsx`; create `src/window/navigation/issues-view.test.tsx`; create `src/window/navigation/git-cause.test.tsx`
- Gives:
  - `IssuesView` in `src/window/navigation/issues-view.tsx`: `IssuesView(props: { project: Project; item: Record<string, string> }): ReactNode`
  - `GitCause` in `src/window/navigation/git-cause.tsx`: `GitCause(props: { cause: string; source: string }): ReactNode`
- Uses:
  - `ProjectPage` in `src/window/navigation/project-page.tsx`: `ProjectPage(props: { id: string; view: string }): ReactElement` (M4-S3-T08b)
  - `ProjectFacts` in `src/window/navigation/project-facts.tsx`: `ProjectFacts(props: { project: Project }): ReactNode` (M4-S12-T08)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `DataTable` in `src/window/accessibility/data-table.tsx`: `DataTable<T>(props: { caption: string; columns: DataColumn<T>[]; items: { id: string; name: string; item: T }[] }): ReactNode` (M4-S11-T13)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person goes through all issues, and sees if the list is not complete or not known.

**Steps**
1. In `issues-view.tsx`, export `IssuesView`, and draw it for the view `issues` of `ProjectPage` in the place of its present list. It reads `project.issues` with `page` 1 and shows the number, the title, the labels and the author with `DataTable`, and the body in a part that unfolds. All texts go through `VisibleText`.
2. For `more: true`, show "This list is not complete." and the button "More", which reads the next `page` and adds its issues. A failed next page keeps the issues that are there and shows its cause.
3. Each issue has "Start an agent", which opens `#/new` with the items `project` and `issue`.
4. For a failure and a result that is not known, show "The issues are not known: <cause>" with "Try again", and no table. An empty answer with success shows "The project has no open issues."
5. In `git-cause.tsx`, export `GitCause`. It shows the text `cause` with `VisibleText`. If this text contains `mindhead login`, it also shows the git host of `source` and the command `mindhead login <scheme>://<host and port>` as a code line with "Copy". Use it here and for `refresh.cause` in `ProjectFacts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-44: an incomplete list is marked` | `src/window/navigation/issues-view.test.tsx` | With `more: true`, the page has "This list is not complete." With `false`, it does not. |
| `GIT-46: no answer is not an empty list` | same | `unknown` shows "The issues are not known: " with the cause, and not "The project has no open issues." |
| `GIT-55: each page can be read` | same | "More" two times gives the calls with `page` 1, 2 and 3, and the table has the issues of the three pages. |
| `GIT-16: a refused login shows the host and the command` | `src/window/navigation/git-cause.test.tsx` | For the cause "git.example.test refused the login. Run: mindhead login https://git.example.test" and the source `https://git.example.test/a/b`, the page has the host and the command as a code line. A different cause shows no command. |

**Acceptance**

```sh
bun test src/window/navigation/issues-view.test.tsx src/window/navigation/git-cause.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The view has no login data of the address.

### M4-S12-T10 Show the versions of each harness

- Size: medium
- Depends on: M4-S12-T02
- Implements: none
- Secondary: HRN-18, HRN-23, HRN-26, HRN-31
- Read: docs/specs/agents/harnesses.md, the lines of HRN-18, HRN-23, HRN-26 and HRN-31
- Files: create `src/window/navigation/harness-settings.tsx`; change `src/window/main.tsx`; create `src/window/navigation/harness-settings.test.tsx`
- Gives:
  - `HarnessSelectionSettings` in `src/window/navigation/harness-settings.tsx`: `HarnessSelectionSettings(): ReactNode`
- Uses:
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void` (M4-S3-T11)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode` (M4-S12-T02)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `HarnessView` in `src/shared/api/harnesses.ts`: `type HarnessView = { id: string; name: string; structuredSource: boolean; current?: string; newest?: string; pin?: string; versions: VersionView[]; hosts: { hostId: string; host: string; version: string; cause: string }[]; lastAnswerAt?: number; lastFailure?: { at: number; cause: string } }` (M3-S6-T15)
  - `VersionView` in `src/shared/api/harnesses.ts`: `type VersionView = { version: string; state: VersionState; testsAt?: number; failed?: { test: string; cause: string; at: number } }` (M3-S6-T15)

**Goal.** A person sees which version each harness has, why a newer one is not in use, and how old this knowledge is.

**Steps**
1. The objects `harness` of the state have the fields of `HarnessView` with its schema in `src/shared/api/harnesses.ts`. Make no second type.
2. In `harness-settings.tsx`, export `HarnessSelectionSettings`, call `registerSettingsPart("harnesses", HarnessSelectionSettings)` and import the file in `src/window/main.tsx`. Parse each object with the schema. An object that does not match shows its `id` and "Mindhead cannot read the versions of this harness."
3. For each harness, show the present version, and "Last answer of the registry at <time>" or "The registry never answered". With `lastFailure`, add "A later request failed at <time>: <cause>".
4. For each version in the state `failed`, show the version, `failed.test` and `failed.cause`. For `waiting`, show `testsAt` as the end of the wait and "Test it now", which sends `harness.except` with `id` and `version` after a `Dialog`.
5. With `pin`, show "Pinned to <pin>. The newest version is <newest>." or that the newest one is not known.
6. For each entry of `hosts`, show "<host> uses <version>, not <current>: <cause>". "Look for new versions" sends `harness.update` with `id`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-18: the last answer and a later failure are shown` | `src/window/navigation/harness-settings.test.tsx` | The page has "Last answer of the registry at 10:00" and "A later request failed at 11:00: no route". The text "no new version" is absent. |
| `HRN-23: a failed harness test has its version, test and cause` | same | The page has `1.2.0`, `continuation` and "the conversation was empty". |
| `HRN-26: a host with a different version is shown` | same | The page has "build-1 uses 1.0.0, not 1.1.0: the image could not be built". |
| `HRN-31: a pin shows the newest version` | same | The page has "Pinned to 1.0.0. The newest version is 1.2.0." Without `newest`, it has "not known: ". |

**Acceptance**

```sh
bun test src/window/navigation/harness-settings.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] All causes go through `VisibleText`.

### M4-S12-T11 Name the secrets that a host does not get

- Size: small
- Depends on: M4-S12-T07
- Implements: none
- Secondary: PRJ-61
- Read: docs/specs/controller/projects.md, the lines of PRJ-60 and PRJ-61
- Files: create `src/window/navigation/secrets-not-sent.tsx`; change `src/window/navigation/new-agent-page.tsx`; change `src/window/navigation/new-agent-page.test.tsx`
- Gives:
  - `SecretsNotSent` in `src/window/navigation/secrets-not-sent.tsx`: `SecretsNotSent(props: { projectId: string; harness: string; hostId: string; onSettled: (settled: boolean) => void }): ReactNode`
- Uses:
  - `NewAgentPage` in `src/window/navigation/new-agent-page.tsx`: `NewAgentPage(props: { item: Record<string, string> }): ReactElement` (M4-S3-T13)
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `secret.left` in `src/shared/api/secrets.ts`: `secret.left({ projectId: string; harness?: string; hostId?: string }): { host: string; names: string[] }` (M3-S8-T10)

**Goal.** Before a start on a host with the login policy off, the person sees the names of the secrets that stay behind.

**Steps**
1. In `secrets-not-sent.tsx`, export `SecretsNotSent`. It calls `secret.left` with the project, the harness and the host 300 ms after the last change of one of them, measured with the `Clock` of the environment. The method exists since M3-S8.
2. For names in the answer, show "These secrets do not go to <host>, because its login policy is off: <names>". For an empty list, show nothing.
3. For a failure or a result that is not known, show "It is not known which secrets do not go to <host>: <cause>". A late answer for earlier values changes nothing.
4. `onSettled` gets `false` at each change and `true` after the answer, or 10 seconds after the call.
5. `NewAgentPage` draws it above "Start". "Start" waits until it is settled. The text does not stop the start.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-61: names that are not known are told` | `src/window/navigation/new-agent-page.test.tsx` | With `secret.left` as a failure with the cause `C`, the page has "It is not known which secrets do not go to" and `C`. "Start" then sends `workspace.create`. With `names: []`, no text is there. |
| `PRJ-61: the names are there before the start` | `src/window/navigation/new-agent-page.test.tsx` | After the selection of `build-1`, the page has "API_TOKEN, DB_PASSWORD" and `requests` has no `workspace.create`. A late answer for an earlier host changes nothing. |

**Acceptance**

```sh
bun test src/window/navigation/new-agent-page.test.tsx
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The page has names of secrets and no value.

### M4-S12-T11b Show logins with keys and old secret values

- Size: small
- Depends on: M4-S12-T04
- Implements: none
- Secondary: LGN-45, PRJ-38
- Read: docs/specs/agents/logins.md, the line of LGN-45; docs/specs/controller/projects.md, the line of PRJ-38
- Files: create `src/window/navigation/old-secret-list.tsx`; change `src/window/navigation/login-settings.tsx`; change `src/window/navigation/secret-settings.tsx`; create `src/window/navigation/login-settings.test.tsx`; create `src/window/navigation/old-secret-list.test.tsx`
- Gives:
  - `OldSecretList` in `src/window/navigation/old-secret-list.tsx`: `OldSecretList(props: { scope: string; name: string }): ReactNode`
- Uses:
  - `LoginSettings` in `src/window/navigation/login-settings.tsx`: `LoginSettings(): ReactElement` (M4-S3-T12b)
  - `SecretSettings` in `src/window/navigation/secret-settings.tsx`: `SecretSettings(): ReactElement` (M4-S3-T12b)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `EffectQuestion` in `src/window/navigation/effect-question.tsx`: `EffectQuestion(props: { title: string; method: MethodName; params: Record<string, unknown>; confirm: string; onSend: (values: { effect: string; loss?: true }) => Promise<CallResult<unknown>>; onClose: () => void }): ReactNode` (M4-S12-T04)
  - `HarnessView` in `src/shared/api/harnesses.ts`: `type HarnessView = { id: string; name: string; structuredSource: boolean; current?: string; newest?: string; pin?: string; versions: VersionView[]; hosts: { hostId: string; host: string; version: string; cause: string }[]; lastAnswerAt?: number; lastFailure?: { at: number; cause: string } }` (M3-S6-T15)

**Goal.** A person knows before a sign-in that only a key operates, and which agents still have an old secret.

**Steps**
1. `LoginSettings`: each object `harness` of the state has `accounts` with `provider` and `needsRefresh`. For a provider, show for each harness with `needsRefresh: true`: "<harness> needs the refresh token of the account in the workspace, and Mindhead does not send it. Use an API key." If each harness of the provider has it, show only the field for the key, and not the command `mindhead login`.
2. In `old-secret-list.tsx`, export `OldSecretList`. It takes each `running` workspace whose field `oldSecrets` in the state contains the name, in the range of the secret.
3. It shows "These agents still have the old value of <name>:" and a link to each one, with the button "Restart", which sends `workspace.renew` through `EffectQuestion`. For a workspace with the shown state `unreachable`, add "It is not known if this agent still runs with the old value."
4. `SecretSettings` shows the list below each secret, thus also after `secret.set` and `secret.delete`. Without such a workspace, there is no text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LGN-45: the cause is there before the sign-in` | `src/window/navigation/login-settings.test.tsx` | The state has the harness `needy` with `accounts` `[{ provider: "p1", needsRefresh: true }]`. For `p1`, the page has "needy needs the refresh token", one password field, and no `mindhead login p1`. |
| `PRJ-38: the agents with the old value are listed` | `src/window/navigation/old-secret-list.test.tsx` | After `secret.set` and a state with `oldSecrets: ["DB_PASSWORD"]` for `red`, the page has a link to `red` and not to `blue`. After the state without the field, the list is gone. |

**Acceptance**

```sh
bun test src/window/navigation/login-settings.test.tsx src/window/navigation/old-secret-list.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The list has no secret value.

### M4-S12-T12 Show saved work and mirrors of removed projects

- Size: medium
- Depends on: M4-S12-T04
- Implements: none
- Secondary: SNP-62, PRJ-59
- Read: docs/specs/controller/snapshots.md, the line of SNP-62; docs/specs/controller/projects.md, the line of PRJ-59
- Files: create `src/window/navigation/saved-work.tsx`; change `src/window/main.tsx`; change `src/window/navigation/setting-places.ts`; change `src/testing/window-pages.ts`; create `src/window/navigation/saved-work.test.tsx`; change `tests/browser/accessibility-pages.test.ts`
- Gives:
  - `SavedWorkView` in `src/window/navigation/saved-work.tsx`: `SavedWorkView(): ReactNode`
  - `showBytes` in `src/window/navigation/saved-work.tsx`: `showBytes(bytes: number): string`
- Uses:
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void` (M4-S3-T11)
  - `SETTINGS_PARTS` in `src/window/navigation/setting-places.ts`: `const SETTINGS_PARTS: readonly { part: string; name: string }[]` (M4-S3-T11)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `DataTable` in `src/window/accessibility/data-table.tsx`: `DataTable<T>(props: { caption: string; columns: DataColumn<T>[]; items: { id: string; name: string; item: T }[] }): ReactNode` (M4-S11-T13)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `EffectQuestion` in `src/window/navigation/effect-question.tsx`: `EffectQuestion(props: { title: string; method: MethodName; params: Record<string, unknown>; confirm: string; onSend: (values: { effect: string; loss?: true }) => Promise<CallResult<unknown>>; onClose: () => void }): ReactNode` (M4-S12-T04)
  - `Removal` in `src/shared/api/workspaces.ts`: `type Removal // zod, the fields of the row Removal of table 16 of docs/specs/interfaces/server-interface.md` (M3-S2-T11)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person finds the work of each removed agent and each mirror that takes disk space.

**Steps**
1. Add the part `saved-work` with the name "Saved work" to `SETTINGS_PARTS` in `setting-places.ts`.
2. In `saved-work.tsx`, export `SavedWorkView`, call `registerSettingsPart("saved-work", SavedWorkView)` and import the file in `src/window/main.tsx`. The first table comes from `removal.list`: the workspace, the project, the time, the size and the reference `saved`. A removal without `saved` has "no saved work".
3. Export `showBytes` with the units B, kB, MB and GB in steps of 1000 and one digit after the point, for example `12.3 MB`.
4. Each row has "Start an agent on this work", which opens `#/new` with the item `removed`, and "Delete", which uses `EffectQuestion` with the method `removal.delete` and `{ id, work: true }`. A removal without `bytes` shows "size not known".
5. The second table comes from `mirrors` of `project.removed`: the name, the path, the size and the number of saved works. Its empty text is "There is no mirror of a removed project."
6. A read that fails shows its cause in its own table, and the other table stays.
7. Add the part to `fullTarget` of `window-pages.ts` with two removals and one mirror, so that the accessibility tests examine it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-62: each saved work has its workspace, time and size` | `src/window/navigation/saved-work.test.tsx` | Two removals show `red`, `12.3 MB` and its time, and `blue` with "no saved work". |
| `PRJ-59: the mirrors of removed projects are listed` | same | One mirror shows `shop`, its path, `1.5 GB` and the number 3. |
| `PRJ-59: a failed read is not an empty list` | same | With a failed `project.removed`, the page has the cause and not "There is no mirror of a removed project.", and the first table is there. |
| `SNP-62: the new part has no accessibility fault` | `tests/browser/accessibility-pages.test.ts` | `checkPage` gives an empty list for `#/settings/saved-work` in the two themes. |

**Acceptance**

```sh
bun test src/window/navigation/saved-work.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-pages.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] "Delete" sends nothing before the confirmation.

### M4-S12-T13 Show the state of an agent with its facts

- Size: medium
- Depends on: M4-S12-T04
- Implements: none
- Secondary: DGN-39, AST-41, IMG-39, IMG-33
- Read: docs/specs/quality/diagnostics.md, the line of DGN-39; docs/specs/agents/agent-status.md, the line of AST-41; docs/specs/hosts/images.md, the lines of IMG-33 and IMG-39
- Files: create `src/window/navigation/agent-facts.tsx`; create `src/window/navigation/explanation.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/window/client-state/workspace-state.tsx`; create `src/window/navigation/explanation.test.tsx`; create `src/window/navigation/agent-facts.test.tsx`
- Gives:
  - `AgentFacts` in `src/window/navigation/agent-facts.tsx`: `AgentFacts(props: { workspace: Workspace }): ReactNode`
  - `Explanation` in `src/window/navigation/explanation.tsx`: `Explanation(props: { workspace: Workspace }): ReactNode`
- Uses:
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `WorkspaceFactsMore` in `src/shared/api/types.ts`: `type WorkspaceFactsMore = { image?: "current" | "older" | "not known"; owner?: { name?: string; cause?: string }; explanation?: { at: number; text: string }; egress?: Egress }` (M4-S12-T01)
  - `WorkspaceState` in `src/window/client-state/workspace-state.tsx`: `WorkspaceState(props: { workspace: Workspace; unseenResult?: boolean }): ReactElement` (M4-S2-T09)
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement` (M4-S3-T03)
  - `EffectQuestion` in `src/window/navigation/effect-question.tsx`: `EffectQuestion(props: { title: string; method: MethodName; params: Record<string, unknown>; confirm: string; onSend: (values: { effect: string; loss?: true }) => Promise<CallResult<unknown>>; onClose: () => void }): ReactNode` (M4-S12-T04)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `WorkspaceNotes` in `src/shared/workspace-notes.ts`: `type WorkspaceNotes = { networkFault?: string; owner?: { id: string; name: string } | "none"; ownerCause?: string; linkRefused: boolean; olderImage: boolean; building?: { type: string; line: string } }` (M3-S15-T08)

**Goal.** The page of an agent tells where its state comes from, why it failed, and what a start does now.

**Steps**
1. In `explanation.tsx`, export `Explanation`: the button "Why?", which opens a `Dialog` with the text and the time of `explanation`, through `VisibleText`, with its line ends. The text has the step, the cause, the output and the next step. Without `explanation`, it shows `cause` of the workspace, or "The cause is not known."
2. `WorkspaceState` draws "Why?" next to the sign of the state `error`. Thus each page that names a workspace opens the explanation with one press.
3. In `agent-facts.tsx`, export `AgentFacts`, and draw it in `AgentPage` below the name. Show the agent state, "from <source>" and the age as "<n> seconds ago" or "<n> minutes ago". The age grows with the `Clock` between two updates. Without `agent`, show nothing.
4. During a start, show the entries of `progress` with their `label` and state. For `notes.building`, show "image <type>: <line>" at the step that is `doing`. The field comes from `WorkspaceNotes` of the state.
5. For `image: "older"`, show "This agent uses an older image." and "Move to the current image", which uses `EffectQuestion` with the method `workspace.renew`. For `image: "not known"`, show "It is not known if the image is current." without a button.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-39: one press opens the explanation` | `src/window/navigation/explanation.test.tsx` | The text of `explanation` is "The start failed in the step checkout: no branch x" and two more lines. On the Agents page and the page of the agent, one press on "Why?" shows the three lines. A workspace in `running` has no "Why?". |
| `AST-41: the state has its source and its age` | `src/window/navigation/agent-facts.test.tsx` | `working`, `event` and `ageMs` 5000 show "from event" and "5 seconds ago". After 120 seconds of the `TestClock`, the text is "2 minutes ago". |
| `IMG-39: a build shows its image and its last line` | same | With `notes.building` `{ type: "harness", line: "npm ci" }`, the page has "image harness: npm ci" at the step that is `doing`. After the step is `done`, the line is gone and the step has its duration. |
| `IMG-33: an older image offers the move` | same | `older` shows the button. It opens the effect with its containers and processes, and `workspace.renew` goes out only after the confirmation. `current` shows neither. |

**Acceptance**

```sh
bun test src/window/navigation/explanation.test.tsx src/window/navigation/agent-facts.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The explanation has no secret value, because the controller stores none (DGN-40).

### M4-S12-T14 Add the Environment view with the network

- Size: medium
- Depends on: M4-S12-T01c
- Implements: none
- Secondary: NAV-36, EGR-44
- Read: docs/specs/window/navigation.md table 4 row "Environment"; docs/specs/isolation/network-access.md, the line of EGR-44
- Files: create `src/window/environment/environment-view.tsx`; create `src/window/environment/network-part.tsx`; change `src/window/main.tsx`; change `src/testing/window-pages.ts`; create `src/window/environment/environment-view.test.tsx`; create `src/window/environment/network-part.test.tsx`; change `tests/browser/accessibility-pages.test.ts`
- Gives:
  - `EnvironmentView` in `src/window/environment/environment-view.tsx`: `EnvironmentView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode`
  - `NetworkPart` in `src/window/environment/network-part.tsx`: `NetworkPart(props: { workspace: Workspace }): ReactNode`
- Uses:
  - `registerView` in `src/window/navigation/agent-views.ts`: `registerView(view: string, component: (props: AgentViewProps) => ReactNode): void` (M4-S3-T03)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `DataTable` in `src/window/accessibility/data-table.tsx`: `DataTable<T>(props: { caption: string; columns: DataColumn<T>[]; items: { id: string; name: string; item: T }[] }): ReactNode` (M4-S11-T13)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `WorkspaceFactsMore` in `src/shared/api/types.ts`: `type WorkspaceFactsMore = { image?: "current" | "older" | "not known"; owner?: { name?: string; cause?: string }; explanation?: { at: number; text: string }; egress?: Egress }` (M4-S12-T01)
  - `WorkspaceNotes` in `src/shared/workspace-notes.ts`: `type WorkspaceNotes = { networkFault?: string; owner?: { id: string; name: string } | "none"; ownerCause?: string; linkRefused: boolean; olderImage: boolean; building?: { type: string; line: string } }` (M3-S15-T08)
  - `workspace.blocked` in `src/shared/api/workspaces.ts`: `workspace.blocked({ id: string }): { blocked: { at: number; host: string; port: number; why: string }[] }` (M4-S12-T01b)

**Goal.** The page of each agent has the view Environment, and it shows what the network of the workspace permits and blocked.

**Steps**
1. In `environment-view.tsx`, export `EnvironmentView`, call `registerView("environment", EnvironmentView)` and import the file in `src/window/main.tsx`. It has the heading "Network" and draws `NetworkPart`. The parts for skills (M5-S12) and devices (M6-S2) come below.
2. In `network-part.tsx`, export `NetworkPart`. It shows the mode of `egress` of the workspace in words, and for `allowlist` the destinations. "Save" sends `workspace.allow` with the changed list, one destination in each line. An error shows at the field. Without `egress`, show "The network mode is not known."
3. Read `workspace.blocked` when the view opens, and again after "Read again". Show the time, the host, the port and the cause of each entry with `DataTable`. With an empty list, show "The gate blocked no connection." A failed read shows "The blocked connections are not known: <cause>".
4. For `notes.networkFault` of a workspace with the shown state `running`, show the word `running` and next to it "The workspace has no route through its gate: <cause>". The state does not change to `error`.
5. Add the network data to the function "fullTarget" of `window-pages.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-36: each agent has the view Environment` | `src/window/environment/environment-view.test.tsx` | The address `#/agents/w1/environment` shows the heading "Network" for an agent with and without the role `orchestrator`, and not "This view comes in a later version." |
| `EGR-44: a network fault is next to running` | `src/window/environment/network-part.test.tsx` | `running` with `notes.networkFault` `no gate` shows "running" and "The workspace has no route through its gate: no gate". Without the field, the second text is absent. |
| `EGR-44: the blocked connections are shown` | same | One entry shows `example.test`, 443 and its cause. A failed read shows "The blocked connections are not known: " and not "The gate blocked no connection." |
| `NAV-36: the view has no accessibility fault` | `tests/browser/accessibility-pages.test.ts` | `checkPage` gives an empty list for the view in the two themes. |

**Acceptance**

```sh
bun test src/window/environment/environment-view.test.tsx src/window/environment/network-part.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-pages.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The view makes no request for a workspace that is not `running`, except the change of the list.

### M4-S12-T14b Show the usage and the isolation

- Size: small
- Depends on: M4-S12-T01b, M4-S12-T12, M4-S12-T14
- Implements: none
- Secondary: ENG-29, ENG-30, ENG-31, NAV-36
- Read: docs/specs/hosts/engine-results.md, the lines of ENG-29 to ENG-31; docs/specs/isolation/containers.md section "Audit"
- Files: create `src/window/environment/usage-part.tsx`; create `src/window/environment/isolation-part.tsx`; change `src/window/environment/environment-view.tsx`; create `src/window/environment/usage-part.test.tsx`; create `src/window/environment/isolation-part.test.tsx`
- Gives:
  - `UsagePart` in `src/window/environment/usage-part.tsx`: `UsagePart(props: { workspace: Workspace }): ReactNode`
  - `IsolationPart` in `src/window/environment/isolation-part.tsx`: `IsolationPart(props: { workspace: Workspace }): ReactNode`
- Uses:
  - `EnvironmentView` in `src/window/environment/environment-view.tsx`: `EnvironmentView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S12-T14)
  - `KnownValue` in `src/window/accessibility/known-value.tsx`: `KnownValue(props: { value: string | undefined; cause?: string; at?: number }): ReactNode` (M4-S12-T02)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `DataTable` in `src/window/accessibility/data-table.tsx`: `DataTable<T>(props: { caption: string; columns: DataColumn<T>[]; items: { id: string; name: string; item: T }[] }): ReactNode` (M4-S11-T13)
  - `SignView` in `src/window/client-state/sign.tsx`: `SignView(props: { sign: Sign; cause?: string }): ReactElement` (M4-S2-T08)
  - `showBytes` in `src/window/navigation/saved-work.tsx`: `showBytes(bytes: number): string` (M4-S12-T12)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `workspace.usage` in `src/shared/api/workspaces.ts`: `workspace.usage({ id: string }): { at: number; containers: { role: string; cpu?: number; memoryBytes?: number }[]; volumes: { name: string; bytes?: number }[] }` (M4-S12-T01b)
  - `workspace.audit` in `src/shared/api/workspaces.ts`: `workspace.audit({ id: string }): { at: number; containers: { name: string; role: string; checks: Check[] }[] }` (M3-S2-T14)

**Goal.** A person sees the use of the machine and each check of the isolation, and never a zero for a value that nobody read.

**Steps**
1. In `usage-part.tsx`, export `UsagePart` with the heading "Use of the machine". It reads `workspace.usage` and shows the processor and the memory of each container and the size of each volume, with "at <time>" one time above the table.
2. If a value is absent, or the call gives `failure` or `unknown`, use `KnownValue` with the cause of the call. A failed call shows the rows "Processor", "Memory" and "Volumes", each as not known.
3. In `isolation-part.tsx`, export `IsolationPart` with the heading "Isolation". It reads `workspace.audit` and shows each container with its checks: the name of the check and a sign with the word `ok`, `fail` or `not known`, with the cause directly after it.
4. "Examine again" reads the audit one more time. During the read, the old result stays with its time.
5. For a workspace that is not `running`, the two parts show "not known: the workspace is not running" and send no request.
6. `EnvironmentView` draws the two parts below the network.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-29 ENG-31: a value that is not known shows the words and the cause` | `src/window/environment/usage-part.test.tsx` | A failed `workspace.usage` with "the engine gave no answer" shows "not known: the engine gave no answer" three times. |
| `ENG-30: no zero is in the place of a value` | same | An answer without the memory of one container shows "not known: " in this cell, and no cell has the text "0". |
| `NAV-36: the isolation shows each check` | `src/window/environment/isolation-part.test.tsx` | Three checks show `ok`, `fail` with its cause, and `not known` with its cause. A failed audit shows its cause and no `ok`. |

**Acceptance**

```sh
bun test src/window/environment/usage-part.test.tsx src/window/environment/isolation-part.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `fail` and `not known` have different words and shapes.

### M4-S12-T15 Demonstrate the pages

- Size: small
- Depends on: M4-S12-T03, M4-S12-T05, M4-S12-T07, M4-S12-T09, M4-S12-T10, M4-S12-T11, M4-S12-T11b, M4-S12-T13, M4-S12-T14b
- Implements: none
- Secondary: DGN-39, NAV-36, SNP-62
- Read: docs/build/conventions.md sections 6.6 and 8
- Files: create `scripts/dev/demo-m4-s12.ts`; create `tests/browser/pages-m4-s12.test.ts`
- Gives: none
- Uses:
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `findBrowser` in `src/testing/browser.ts`: `findBrowser(env: Record<string, string | undefined>, exists: (path: string) => boolean): Outcome<{ program: string } | { address: string }, "no_browser">` (M4-S2-T02)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)

**Goal.** One script shows the new pages with a real server, a real workspace and a real browser.

**Steps**
1. Create `scripts/dev/demo-m4-s12.ts`. It runs `bun run build`, makes a temporary `MINDHEAD_HOME`, starts `dist/mindhead serve --port 0` and opens the window with `puppeteer-core` and a headless browser of `findBrowser`, with the sign-in link of the server. Each step reads the text of the page.
2. STEP 1 adds a project from a repository of `makeGitRepository` in the window and prints its branches and the selected network mode. STEP 2 opens the hosts and prints the load values with their time.
3. STEP 3 starts a workspace of the scripted harness and prints the lines of the start, then the source and the age of its state. STEP 4 opens the Environment view and prints the network mode, one volume size and the number of checks.
4. STEP 5 starts a workspace with a base branch that does not exist, presses "Why?" one time and prints the cause. STEP 6 removes the first workspace, prints the items of the dialog, and prints the row of "Saved work".
5. The script prints `STEP <n> OK: <text>` for each step and `M4-S12 DEMO PASSED` as the last line. It exits with 1 at the first step that fails, and removes all its workspaces and the directory also then.
6. In the browser test, open `#/settings/hosts`, `#/settings/harnesses`, `#/settings/saved-work` and the Environment view with `fullTarget`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-36 SNP-62: the new pages can be loaded again` | `tests/browser/pages-m4-s12.test.ts` | Each of the four addresses shows the same `h1` and the same heading after a reload. |
| `DGN-39: the explanation opens with the keyboard` | same | Tab goes to "Why?", Enter opens the dialog with the cause, and Escape gives the focus back to "Why?". |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/pages-m4-s12.test.ts
bun scripts/dev/demo-m4-s12.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run check
```

Expected: `2 pass`, `0 fail`; the script prints `STEP 1 OK` to `STEP 6 OK` and `M4-S12 DEMO PASSED`; exit code 0; exit code 0.

**Done when**
- [ ] The demonstration leaves no container, process or directory.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M4-S12
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s12.ts
```

Expected: one line `STEP <n> OK` for each delivery. The last line is `M4-S12 DEMO PASSED`.
