# M3-S12 Removal

Milestone: M3 agent
Sprint: M3-S12
Depends on: M3-S11
Requirements: PRJ 41-50, 57-59; TST 17; LFC 28, 43, 58-59; SNP 17-24, 30, 48-49, 53-54
Specifications: docs/specs/controller/projects.md, docs/specs/quality/testing.md, docs/specs/workspaces/lifecycle.md, docs/specs/workspaces/snapshot.md
Tasks: 21
New dependencies: none

## Goal

A person removes a workspace or a project with one command, and no work goes away without a snapshot or an answer of the person.
After a removal, the host has no container, volume or network of the workspace.
The exit demonstration of M3 passes on the local host with rootless Podman.

## Prerequisites

M3-S11 is done: its cards give the snapshot, the snapshot run and the removal record.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: exit code 0; `true`.

## Deliveries

- D1: A removal runs only when the conditions of SNP-17 to SNP-24, SNP-48, SNP-49, SNP-53 and SNP-54 hold, or a person confirms the loss (M3-S12-T01, M3-S12-T01b, M3-S12-T02, M3-S12-T03, M3-S12-T04, M3-S12-T05).
- D2: The removal sequence obeys LFC-28, LFC-43, LFC-58 and LFC-59 (M3-S12-T06, M3-S12-T07c, M3-S12-T08).
- D3: A removal that stops in the middle continues without a loss of work (M3-S12-T07).
- D4: After a removal, no container, volume or network of the workspace is on the host (M3-S12-T01b, M3-S12-T07, M3-S12-T07b).
- D5: The removal of a project obeys PRJ-41 to PRJ-50 and PRJ-57 to PRJ-59 (M3-S12-T09, M3-S12-T09b, M3-S12-T09c, M3-S12-T10, M3-S12-T10b, M3-S12-T11, M3-S12-T11b, M3-S12-T11c, M3-S12-T12).
- D6: `sh scripts/demo/m3.sh` passes on the local host with the first engine (M3-S12-T13).

## Tasks

### M3-S12-T01 Remove a workspace after a complete snapshot

- Size: medium
- Depends on: none
- Implements: SNP-17
- Secondary: ENG-20
- Read: docs/specs/workspaces/snapshot.md section 4.6
- Files: create `src/controller/lifecycle/removal/delete-objects.ts`; create `src/controller/lifecycle/removal/delete-objects.test.ts`
- Gives:
  - `deleteWorkspaceObjects` in `src/controller/lifecycle/removal/delete-objects.ts`: `deleteWorkspaceObjects(deps: LifecycleDeps, workspaceId: string, saved: SavedWork | null): Promise<Outcome<true, "objects_stay">>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `SavedWork` in `src/shared/snapshot-report.ts`: `type SavedWork = { mirror: string; prefix: string; report: SnapshotReport; at: number }` (M3-S11-T02c)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `replaceContainers` in `src/controller/lifecycle/read-before-start.ts`: `replaceContainers(engine: HostEngine, workspaceId: string, why: { reason: "start"; before: BeforeStart } | { reason: "stop" | "restart" | "removal" }): Promise<Outcome<true, string>>` (M2-S7-T03)
  - `removeWorkspaceVolume` in `src/controller/containers/remove-object.ts`: `removeWorkspaceVolume(engine: HostEngine, name: string, expected: { workspaceId: string; projectId: string }): Promise<Outcome<"removed" | "absent", RemovalReason>>` (M2-S1-T11)
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId projectId deps clock engine directory addWorkspace read stop` (M2-S7-T01b)

**Goal.** One function deletes all objects of a workspace on its host, and no volume goes away before the mirror has the saved work. T01b calls it.

**Steps**
1. In `delete-objects.ts`, export `deleteWorkspaceObjects`. The engine is that of `deps.hostOf(<host of the record>)`; its failure gives `unknown("no_answer", ...)`. First call `deps.links.close(workspaceId)`, then `replaceContainers(engine, workspaceId, { reason: "removal" })`.
2. Before the first volume, read each reference of `saved.report.refs` below `saved.prefix` in the mirror `saved.mirror` with `runGit`. If one is absent or has a different commit, return `failure("objects_stay", "The mirror does not have the saved work.")` (SNP-17). With `saved: null`, there is nothing to read.
3. Call `removeWorkspaceVolume` for `codeVolume`, `homeVolume`, `engineVolume` and `ownerVolume` of `workspaceNames(workspaceId)`, with the workspace and its project as `expected`. It reads the labels and then sends `volume rm`. Do not delete the repository volume.
4. Read the network of `workspaceNames` with `inspect("network", name)` of the `HostEngine`. If its label `mindhead.workspace` is the workspace identifier, send `network rm <name>` with `change`. A different label gives `objects_stay`.
5. An object that the engine shows as absent is a success, thus a repeat of the function has the same result.
6. The first `failure` ends the function with `failure("objects_stay", "<name>: <cause>")`. The first `unknown` ends it with `unknown` and the name in the message.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-17: a reference that is absent in the mirror keeps the volumes` | `src/controller/lifecycle/removal/delete-objects.test.ts` | `saved.report.refs` has the reference `snapshot`, which the mirror does not have. The result is `failure` with the reason `objects_stay`, and `commands()` of the bench has no `volume rm`. |
| `SNP-17: the volumes go away after the mirror has the work` | same | With the reference in the mirror, the result is `success`, and `commands()` has 4 `volume rm` and 1 `network rm`, all after the `rm` of the containers. |
| `ENG-20: an engine without an answer gives unknown` | same | `engine.answer` of the bench gives `unknown` for `volume rm` and `volume inspect`. The result is `unknown`, and `commands()` has no `network rm`. |
| `ENG-20: a volume that the engine keeps is a failure` | same | `engine.answer` gives `failure("object_in_use", "volume is being used")` for `volume rm`. The result is `objects_stay`, and its message has the name of the volume. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/delete-objects.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `deleteWorkspaceObjects` is the only function that calls `removeWorkspaceVolume` in `src/controller/lifecycle/`.
- [ ] The function changes nothing in the store.

**Common mistakes.** `No such volume` is an answer with the value absent. A connection error is not.

### M3-S12-T01b Write the removal record after the deletion

- Size: medium
- Depends on: M3-S12-T01
- Implements: TST-17
- Secondary: SNP-17, ENG-20
- Read: docs/specs/workspaces/snapshot.md section 4.6; docs/specs/workspaces/lifecycle.md section 5, table 3, rows T14 to T16
- Files: create `src/controller/lifecycle/removal/remove-workspace.ts`; create `src/controller/lifecycle/removal/remove-workspace.test.ts`; create `tests/e2e/removal.test.ts`
- Gives:
  - `RemovalCommand` in `src/controller/lifecycle/removal/remove-workspace.ts`: `type RemovalCommand = { by: ActionCaller; reason?: string; effect?: string; loss?: boolean }`
  - `WorkspaceRemovalRefusal` in `src/controller/lifecycle/removal/remove-workspace.ts`: `type WorkspaceRemovalRefusal = "not_found" | "not_owner" | "loss_not_confirmed" | "effect_changed" | "person_only" | "snapshot_failed" | "objects_stay"`
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>`
- Uses:
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace; copyLfs: typeof copyLfsObjects; auditMain: (workspaceId: string) => Promise<Outcome<true, "audit_failed">> }` (M3-S11-T09)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `saveWork` in `src/controller/snapshot/save-work.ts`: `saveWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed" | "not_permitted">>` (M3-S11-T09b)
  - `deleteWorkspaceObjects` in `src/controller/lifecycle/removal/delete-objects.ts`: `deleteWorkspaceObjects(deps: LifecycleDeps, workspaceId: string, saved: SavedWork | null): Promise<Outcome<true, "objects_stay">>` (M3-S12-T01)
  - `makeRemovalRecord` in `src/controller/snapshot/removal-record.ts`: `makeRemovalRecord(workspace: WorkspaceRecord, input: { by: ActionCaller; reason?: string; at: number; savedWork: SavedWork | null; confirmedLoss?: string; hostLost: boolean; mirror: string }): RemovalRecord` (M3-S11-T11)
  - `removalAnswer` in `src/controller/snapshot/removal-record.ts`: `removalAnswer(workspaceId: string, record: RemovalRecord): Removal` (M3-S11-T11)
  - `removeWorkspaceRecords` in `src/controller/data-model/remove.ts`: `removeWorkspaceRecords(store: Store, removal: RemovalRecord): Promise<Outcome<Committed, StoreRefusal | "absent">>` (M0-S3-T09)
  - `runControlled` in `src/controller/lifecycle/control.ts`: `runControlled<T>(deps: LifecycleDeps, workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<Outcome<T, string>>): Promise<Outcome<T, string>>` (M2-S9-T05)
  - `changeState` in `src/controller/lifecycle/transitions.ts`: `changeState(deps: LifecycleDeps, workspaceId: string, transition: TransitionId, more?: StateChange): Promise<Outcome<true, "adopted" | "not_permitted" | "not_saved">>` (M2-S8-T09)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)

**Goal.** One controller function saves the work, deletes all objects of the workspace and leaves a removal record. This is the simple case: the snapshot is complete.

**Steps**
1. In `remove-workspace.ts`, export the names of `Gives`. Import the types of the caller and of the answer from the files from which `src/controller/snapshot/removal-record.ts` imports them.
2. An absent record gives `not_found`. Do all other work in `runControlled` with the sequence `removal`. Its refusals for a workspace without control give `not_owner`.
3. Call `saveWork(deps, workspaceId, operationId)`. Continue only for `success` with the report result `complete`. Else return `failure("snapshot_failed", <the message>)`. T02 gives the other cases. The tests make the supervisor script and the bare mirror as "src/controller/snapshot/save-work.test.ts" does it.
4. Store the state `removing` with `changeState` and the transition `T14`, before the first engine command that deletes.
5. Call `deleteWorkspaceObjects` with the saved work. Return its `failure` or `unknown`: the workspace record stays.
6. After its `success`, call `removeWorkspaceRecords(deps.store, <the record of makeRemovalRecord>)`, with `mirror` of the saved work or of the project, and return `removalAnswer`. This is the transition T16.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-17: no container, volume or network stays after a removal` | `tests/e2e/removal.test.ts` | For each target of `forEachTarget`, start two workspaces and call `removeWorkspace` for them, with the dependencies of the served controller as in "tests/e2e/snapshot.test.ts". `ps --all`, `volume ls` and `network ls` with `--filter label=mindhead.workspace=<id>` print nothing for the two. |
| `SNP-17: a copy that stops keeps the volumes` | `src/controller/lifecycle/removal/remove-workspace.test.ts` | A bench workspace, and `makeSnapshotDeps` with a `fetchRefs` that gives `failure("git_failed")`. The result is `snapshot_failed`, `commands()` has no `volume rm`, and the workspace record stays. |
| `ENG-20: an object that stays keeps the workspace record` | same | `engine.answer` gives a `failure` for `volume rm` one time, and `unknown` in a second trial, also for `volume inspect`. The results are `objects_stay` and `unknown`, and the store has the workspace record and no removal record. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/remove-workspace.test.ts
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The workspace record goes away only after the engine said that each object is absent (ENG-20).

### M3-S12-T02 Decide if a removal can continue

- Size: medium
- Depends on: M3-S12-T01b
- Implements: SNP-18, SNP-19, SNP-21, SNP-24, SNP-48
- Read: docs/specs/workspaces/snapshot.md section 4.7 and section 5 "Conditions for a removal"
- Files: create `src/controller/lifecycle/removal/decide.ts`; create `src/controller/lifecycle/removal/decide.test.ts`; change `src/controller/lifecycle/removal/remove-workspace.ts`; change `src/controller/lifecycle/removal/remove-workspace.test.ts`; change `tests/e2e/removal.test.ts`
- Gives:
  - `RemovalFacts` in `src/controller/lifecycle/removal/decide.ts`: `type RemovalFacts = { agentStart: "none" | "asked" | "started"; snapshot: "complete" | "incomplete" | "failed" | "no_repository"; confirmation: { effect: string; by: ActionCaller } | null; presentEffect: string }`
  - `decideRemoval` in `src/controller/lifecycle/removal/decide.ts`: `decideRemoval(facts: RemovalFacts): Outcome<"no_work" | "saved" | "confirmed", WorkspaceRemovalRefusal>`
- Uses:
  - `WorkspaceRemovalRefusal` in `src/controller/lifecycle/removal/remove-workspace.ts`: `type WorkspaceRemovalRefusal = "not_found" | "not_owner" | "loss_not_confirmed" | "effect_changed" | "person_only" | "snapshot_failed" | "objects_stay"` (M3-S12-T01b)
  - `RemovalCommand` in `src/controller/lifecycle/removal/remove-workspace.ts`: `type RemovalCommand = { by: ActionCaller; reason?: string; effect?: string; loss?: boolean }` (M3-S12-T01b)
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>` (M3-S12-T01b)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string } | { kind: "orchestrator"; workspaceId: string } | { kind: "automatic"; name: string }` (M3-S11-T11)
  - `saveWork` in `src/controller/snapshot/save-work.ts`: `saveWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed" | "not_permitted">>` (M3-S11-T09b)
  - `effectIdentifier` in `src/shared/effect.ts`: `effectIdentifier(content: EffectContent): string` (M3-S2-T09)
  - `makeRemovalRecord` in `src/controller/snapshot/removal-record.ts`: `makeRemovalRecord(workspace: WorkspaceRecord, input: { by: ActionCaller; reason?: string; at: number; savedWork: SavedWork | null; confirmedLoss?: string; hostLost: boolean; mirror: string }): RemovalRecord` (M3-S11-T11)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId projectId deps clock engine directory addWorkspace read stop` (M2-S7-T01b)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)

**Goal.** One pure function decides each removal, and its default is a refusal.

**Steps**
1. In `decide.ts`, export the names of `Gives`. A `confirmation` exists only if the command has `loss: true`.
2. If the kind of `confirmation.by` is not `person`, `decideRemoval` gives `failure("person_only", ...)`, also if the snapshot is complete (SNP-21).
3. Then `agentStart: "none"` gives `no_work` (SNP-48), `snapshot: "no_repository"` gives `no_work`, and `snapshot: "complete"` gives `saved`.
4. An `incomplete` or `failed` snapshot without a confirmation gives `failure("loss_not_confirmed", ...)`. With a confirmation for `presentEffect`, it gives `confirmed`. With a different effect, it gives `failure("effect_changed", ...)`.
5. In `removeWorkspace`, call `saveWork` only if the agent-start mark is not `none`. Map its reason `no_repository` to `no_repository`. Each other `failure` and each `unknown` is `failed`.
6. Then call `decideRemoval` in the place of the condition of T01b step 3, before the state `removing`. Until T03, `presentEffect` is `effectIdentifier` of the empty items, the omitted items and the failure text.
7. For `confirmed`, give `confirmedLoss` to `makeRemovalRecord`: the failure text, or one line `<path>: <cause>` for each omitted item. For `no_work`, `savedWork` is `null`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-18: a failed snapshot needs a loss confirmation` | `src/controller/lifecycle/removal/decide.test.ts` | `failed` without a confirmation gives `failure` with the reason `loss_not_confirmed`. |
| `SNP-19: an incomplete snapshot needs a loss confirmation` | same | `incomplete` without a confirmation gives `failure` with the reason `loss_not_confirmed`. |
| `SNP-21: only a person can confirm a loss` | same | A confirmation of each of the kinds `agent`, `orchestrator` and `automatic` gives `failure` with the reason `person_only`. |
| `SNP-24: each removal has a snapshot, a confirmation or no work` | same | A loop over the 3 × 4 × 3 combinations of mark, snapshot and confirmation (none, present, old). `success` occurs only for the mark `none`, for `no_repository`, for `complete`, or with the present confirmation. |
| `SNP-48: a workspace that never had an agent needs no snapshot` | `src/controller/lifecycle/removal/remove-workspace.test.ts` | A bench workspace with the mark `none`. The result is `success`, and the supervisor received no `repo.snapshot`. |
| `SNP-18 SNP-19: the containers and volumes stay without an answer` | `tests/e2e/removal.test.ts` | One workspace runs `$ rm -rf .git/objects/*`, one runs `$ touch f && chmod 000 f`. `removeWorkspace` without `loss` gives `loss_not_confirmed` for the two, and the engine still lists their containers and volumes. |
| `SNP-24: a workspace without a repository goes away` | same | The agent runs `$ rm -rf .git`. `removeWorkspace` gives `success`, and the answer has no field `saved`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/decide.test.ts src/controller/lifecycle/removal/remove-workspace.test.ts
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `decideRemoval` reads no store and no engine.
- [ ] No other function of `src/controller/lifecycle/removal/` compares a caller or a loss.

### M3-S12-T03 Show the loss and accept a loss confirmation

- Size: medium
- Depends on: M3-S12-T02
- Implements: SNP-20, SNP-22, SNP-49
- Read: docs/specs/workspaces/snapshot.md section 4.7; docs/specs/interfaces/server-interface.md section 4 "Effects and confirmations"
- Files: create `src/controller/lifecycle/removal/removal-effect.ts`; create `src/controller/lifecycle/removal/removal-effect.test.ts`; change `src/controller/lifecycle/removal/remove-workspace.ts`; change `src/controller/lifecycle/calls.ts`; change `tests/e2e/removal.test.ts`
- Gives:
  - `RemovalEffect` in `src/controller/lifecycle/removal/removal-effect.ts`: `type RemovalEffect = { items: EffectItem[]; losses: OmittedItem[]; failure?: string }`
  - `readRemovalEffect` in `src/controller/lifecycle/removal/removal-effect.ts`: `readRemovalEffect(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<{ effect: RemovalEffect; id: string; snapshot: RemovalFacts["snapshot"]; saved: SavedWork | null }, "not_found" | "not_owner">>`
- Uses:
  - `decideRemoval` in `src/controller/lifecycle/removal/decide.ts`: `decideRemoval(facts: RemovalFacts): Outcome<"no_work" | "saved" | "confirmed", WorkspaceRemovalRefusal>` (M3-S12-T02)
  - `RemovalFacts` in `src/controller/lifecycle/removal/decide.ts`: `type RemovalFacts = { agentStart: "none" | "asked" | "started"; snapshot: "complete" | "incomplete" | "failed" | "no_repository"; confirmation: { effect: string; by: ActionCaller } | null; presentEffect: string }` (M3-S12-T02)
  - `saveWork` in `src/controller/snapshot/save-work.ts`: `saveWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed" | "not_permitted">>` (M3-S11-T09b)
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>` (M3-S12-T01b)
  - `lifecycleHandlers` in `src/controller/lifecycle/calls.ts`: `lifecycleHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T08)
  - `Effects` in `src/controller/server-interface/effects.ts`: `class Effects { register(method: string, read: (params: unknown) => Promise<Outcome<EffectContent, ErrorCode>>): void; get(method: string, params: unknown): Promise<Outcome<Effect, ErrorCode>>; check(method: string, params: unknown, effect: string): Promise<Outcome<true, ErrorCode>> }` (M3-S2-T09)
  - `mindhead rm` in `src/cli/commands/remove.ts`: `mindhead rm <workspace> [--force]` (M3-S2-T11)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `runControlled` in `src/controller/lifecycle/control.ts`: `runControlled<T>(deps: LifecycleDeps, workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<Outcome<T, string>>): Promise<Outcome<T, string>>` (M2-S9-T05)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)

**Goal.** The person sees the failure or each omitted item before the answer, and the answer is valid only for that list.

**Steps**
1. In `removal-effect.ts`, export `readRemovalEffect`. Its caller has the lock of the workspace. It moves the call of `saveWork` and its mapping from `removeWorkspace` to this function. `losses` has the omitted items, and `failure` has the text of a failed snapshot. For the mark `none`, it makes no snapshot.
2. `items` has one entry with the action `delete` for each container, volume and network name of `workspaceNames`, with the kinds `container`, `volume` and `network`. `id` is the effect identifier, calculated as in T02 step 6.
3. For a workspace that is not `running` and whose stored `savedWork.valid` is `true`, use this saved work and make no new snapshot run.
4. In `removeWorkspace`, call `readRemovalEffect` in its `runControlled`, and give its `id` as `presentEffect` to `decideRemoval`. An older confirmation thus gives `effect_changed` (SNP-22).
5. In `src/controller/lifecycle/calls.ts`, register `workspace.remove` with `controller.effects.register`. Its function calls `readRemovalEffect(makeSnapshotDeps(controller.lifecycle), ...)` with a new operation identifier of `controller.ids`, in `runControlled` with the sequence `removal_effect`. A refusal of `runControlled` is `not_owner`.
6. In `lifecycleHandlers`, add `workspace.remove`. It calls `removeWorkspace` with `by: { kind: "person" }`, `effect` and `loss`. Its operation identifier is the first 32 hexadecimal digits of the SHA-256 of `remove:<operation>`, because the server records the operation itself. It does not call `Effects.check`, because `removeWorkspace` compares the effect itself.
7. Map the reasons: `not_found` to `object-not-known`, `not_owner` to `not-owner`, `loss_not_confirmed` to `loss-not-confirmed`, `effect_changed` to `effect-changed`, `snapshot_failed` to `snapshot-failed`, `objects_stay` to `engine-refused`, `person_only` to `internal-error`. An `unknown` gives `engine-no-answer`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-20: the effect has the failure or all omitted items` | `src/controller/lifecycle/removal/removal-effect.test.ts` | A bench supervisor that answers with a failed report gives `failure` with its text. One with two omitted items gives two `losses` with their paths and causes. |
| `SNP-22: a new omitted item makes the confirmation invalid` | same | Read the effect with one item, let the supervisor report a second one, then call `removeWorkspace` with `loss: true` and the old effect. The result is `effect_changed`, and `commands()` has no `rm`. |
| `SNP-49: force from an agent is refused` | same | `removeWorkspace` with `loss: true` and `by: { kind: "agent", workspaceId }` gives `failure` with the reason `person_only`. |
| `SNP-20 SNP-49: force shows the list and then removes` | `tests/e2e/removal.test.ts` | A workspace of `startScriptedWorkspace` with the unreadable files `a` and `b`. `mindhead rm <name>` prints `a`, `b` and `--force`, exits with 1, and the volumes stay. `runWithAnswer` with `mindhead rm <name> --force` and `y` prints `a` and `b` and exits with 0. `mindhead removed --json` has two omitted items and `lossConfirmed: true`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/removal-effect.test.ts
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `loss: true` has no effect on `decideRemoval` other than the confirmation.
- [ ] The controller code has no word `force`: only the command has it.

**Out of scope.** The confirmation requests of agents (M4-S1). The question and its text, which `mindhead rm` has from M3-S2-T11.

### M3-S12-T04 Show ignored files and volume sizes

- Size: medium
- Depends on: M3-S12-T03
- Implements: SNP-53, SNP-54
- Read: docs/specs/workspaces/snapshot.md section 4.2 and section 4.6, the last two paragraphs
- Files: create `src/controller/lifecycle/removal/volume-sizes.ts`; create `src/controller/lifecycle/removal/volume-sizes.test.ts`; change `src/controller/lifecycle/removal/removal-effect.ts`; change `src/controller/snapshot/snapshot-run.ts`; change `src/controller/snapshot/save-work.ts`; change `src/controller/server-interface/effects.ts`; change `tests/e2e/removal.test.ts`
- Gives:
  - `VolumeSize` in `src/controller/lifecycle/removal/volume-sizes.ts`: `type VolumeSize = { name: string; role: "home" | "nested engine"; bytes: number | null }`
  - `readVolumeSizes` in `src/controller/lifecycle/removal/volume-sizes.ts`: `readVolumeSizes(deps: LifecycleDeps, workspaceId: string): Promise<VolumeSize[]>`
  - `stableEffect` in `src/controller/server-interface/effects.ts`: `stableEffect(effect: RemovalEffect): RemovalEffect // each item has an empty name`
  - `SnapshotDeps.whileRunning` in `src/controller/snapshot/save-work.ts`: `whileRunning?: () => Promise<void>`
- Uses:
  - `Effects` in `src/controller/server-interface/effects.ts`: `class Effects { register(method: string, read: (params: unknown) => Promise<Outcome<EffectContent, ErrorCode>>): void; get(method: string, params: unknown): Promise<Outcome<Effect, ErrorCode>>; check(method: string, params: unknown, effect: string): Promise<Outcome<true, ErrorCode>> }` (M3-S2-T09)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace; copyLfs: typeof copyLfsObjects; auditMain: (workspaceId: string) => Promise<Outcome<true, "audit_failed">> }` (M3-S11-T09)
  - `runForSnapshot` in `src/controller/snapshot/snapshot-run.ts`: `runForSnapshot(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed">>` (M3-S11-T09)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `effectIdentifier` in `src/shared/effect.ts`: `effectIdentifier(content: EffectContent): string` (M3-S2-T09)
  - `readRemovalEffect` in `src/controller/lifecycle/removal/removal-effect.ts`: `readRemovalEffect(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<{ effect: RemovalEffect; id: string; snapshot: RemovalFacts["snapshot"]; saved: SavedWork | null }, "not_found" | "not_owner">>` (M3-S12-T03)
  - `RemovalEffect` in `src/controller/lifecycle/removal/removal-effect.ts`: `type RemovalEffect = { items: EffectItem[]; losses: OmittedItem[]; failure?: string }` (M3-S12-T03)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `mindhead rm` in `src/cli/commands/remove.ts`: `mindhead rm <workspace> [--force]` (M3-S2-T11)
  - `saveWork` in `src/controller/snapshot/save-work.ts`: `saveWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed" | "not_permitted">>` (M3-S11-T09b)

**Goal.** Before a removal, the person sees the ignored files and the size of the home volume and of the volume of the nested engine.

**Steps**
1. In `volume-sizes.ts`, export `readVolumeSizes`. It runs `exec <container> du -s --block-size=1 <path>` with `run` of the `engine` of `deps.hostOf`: `/home/agent` in the main container, and `/storage` in the engine container, if the workspace has one.
2. If the container does not run, the command fails, the output is not a number, or there is no answer, `bytes` is `null`. The removal can continue.
3. In `save-work.ts`, add the optional member `whileRunning` to `SnapshotDeps`. In `snapshot-run.ts`, `runForSnapshot` calls it after the snapshot and before the stop of the container. An error in it does not change the result.
4. In `readRemovalEffect`, read the sizes. For a workspace that does not run, read them in `whileRunning` of the dependencies that it gives to `saveWork`. Put `<role> volume, <bytes> bytes` or `<role> volume, size not known` into the `name` of the item of this volume. With a stored valid snapshot, no container runs and the size is not known.
5. Add one item `{ kind: "ignored files", id: "total", name: "<n> ignored files, <bytes> bytes", action: "delete" }`, and one item of this kind for each of the first 100 paths of `report.ignored`, with the path as `id` and `name`. Without an ignored file, add none.
6. In `effects.ts`, export `stableEffect`. Let `Effects.get`, `Effects.check` and `readRemovalEffect` calculate the identifier with `effectIdentifier(stableEffect(effect))`. A size that changes thus keeps the confirmation valid. A new ignored path changes the identifier (API-45).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-54: a size that cannot be read is not known` | `src/controller/lifecycle/removal/volume-sizes.test.ts` | `engine.answer` of the bench gives the exit code 1 for `exec`, and then `unknown`. The two results have `bytes: null`, and the item has the name `home volume, size not known`. |
| `SNP-53: ignored files are items and no loss` | same | A report with the ignored paths `.env` and `out/` gives three items of the kind `ignored files` and `losses: []`. |
| `SNP-54: a larger volume keeps the effect identifier` | same | Two effects that differ only in the size of the home volume have the same identifier. A third ignored path gives a different one. |
| `SNP-53 SNP-54: the command shows the ignored files and the volume sizes` | `tests/e2e/removal.test.ts` | The agent makes an ignored `.env` of 300 bytes and 5242880 bytes in `/home/agent/big`. The output of `mindhead rm <name>` before the question `Continue? [y/N]` has `.env`, `1 ignored files, 300 bytes` and a home volume of 5242880 bytes or more. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/volume-sizes.test.ts
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No size `0` is shown for a read that failed.
- [ ] Paths of ignored files go to the client as text from outside. `confirmEffect` prints them without control characters.

### M3-S12-T05 Save changes that come during the removal

- Size: medium
- Depends on: M3-S12-T04
- Implements: SNP-23
- Read: docs/specs/workspaces/snapshot.md section 4.6, and the text before SNP-17 in section 5
- Files: create `src/controller/lifecycle/removal/final-snapshot.ts`; create `src/controller/lifecycle/removal/final-snapshot.test.ts`; change `src/controller/lifecycle/removal/remove-workspace.ts`; change `tests/e2e/removal.test.ts`
- Gives:
  - `finalSnapshot` in `src/controller/lifecycle/removal/final-snapshot.ts`: `finalSnapshot(deps: SnapshotDeps, workspaceId: string, decision: { kind: "no_work" | "saved" | "confirmed"; losses: OmittedItem[]; snapshotFailed: boolean }, operationId: string): Promise<Outcome<SavedWork | null, "snapshot_failed" | "effect_changed">>`
- Uses:
  - `deleteWorkspaceObjects` in `src/controller/lifecycle/removal/delete-objects.ts`: `deleteWorkspaceObjects(deps: LifecycleDeps, workspaceId: string, saved: SavedWork | null): Promise<Outcome<true, "objects_stay">>` (M3-S12-T01)
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace; copyLfs: typeof copyLfsObjects; auditMain: (workspaceId: string) => Promise<Outcome<true, "audit_failed">> }` (M3-S11-T09)
  - `SavedWork` in `src/shared/snapshot-report.ts`: `type SavedWork = { mirror: string; prefix: string; report: SnapshotReport; at: number }` (M3-S11-T02c)
  - `OmittedItem` in `src/shared/effect.ts`: `type OmittedItem = { path: string; type: string; size?: number; cause: string }` (M3-S2-T09)
  - `stopContainers` in `src/controller/lifecycle/stop-containers.ts`: `stopContainers(engine: HostEngine, workspaceId: string): Promise<Outcome<{ allStopped: true }, "still_running">>` (M2-S7-T04)
  - `runForSnapshot` in `src/controller/snapshot/snapshot-run.ts`: `runForSnapshot(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed">>` (M3-S11-T09)
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>` (M3-S12-T01b)
  - `changeState` in `src/controller/lifecycle/transitions.ts`: `changeState(deps: LifecycleDeps, workspaceId: string, transition: TransitionId, more?: StateChange): Promise<Outcome<true, "adopted" | "not_permitted" | "not_saved">>` (M2-S8-T09)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId projectId deps clock engine directory addWorkspace read stop` (M2-S7-T01b)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)

**Goal.** A file that the agent writes after the first snapshot is in the saved work, because the last snapshot comes when no agent process can run.

**Steps**
1. In `final-snapshot.ts`, export `finalSnapshot`. It returns `null` immediately for the decision `no_work`.
2. Call `deps.links.close`, and `stopContainers` with the `engine` of `deps.hostOf`. Continue only after its `success`. An `unknown` goes back unchanged. A `failure` gives `failure("snapshot_failed", <its message>)`.
3. If `decision.snapshotFailed` is `true`, return `null`: the person confirmed a failed snapshot, and SNP-23 has no effect.
4. If the workspace did not run before the removal and its stored `savedWork.valid` is `true`, return that saved work.
5. Else call `runForSnapshot` with a new operation identifier of `deps.ids`. A `failure` gives `failure("snapshot_failed", ...)`.
6. If the new report has an omitted path that is not in `decision.losses`, return `failure("effect_changed", "New items are not in the saved work: <paths>")`.
7. In `removeWorkspace`, call `finalSnapshot` after the state `removing` and before `deleteWorkspaceObjects`. Use its result for the two and for the removal record. After a `failure`, do the transition `T15` to `error` with the message as the explanation, and delete no volume. After an `unknown`, keep `removing`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-23: a file from after the first snapshot is in the saved work` | `tests/e2e/removal.test.ts` | The agent runs `$ (i=0; while :; do i=$((i+1)); echo $i > n; sleep 0.1; done) >/dev/null 2>&1 &`. `removeWorkspace` gets the dependencies of T01b. Read `n` of the first snapshot with `git show` in `fetchRefs` of the test. After the removal, the number that `git show` of `saved + "snapshot:n"` prints is larger. |
| `SNP-23: a new loss during the removal gives the state error` | `src/controller/lifecycle/removal/final-snapshot.test.ts` | The second report has one omitted item. The result is `effect_changed`, the stored state is `error`, and `commands()` has no `volume rm`. |
| `SNP-23: a final snapshot that fails gives the state error` | same | The second report is `failed`. The result is `snapshot_failed`, the stored state is `error`, and `commands()` has no `volume rm`. |
| `SNP-23: a stopped workspace with valid saved work needs no second run` | same | A `stopped` bench workspace. After the effect is read, `commands()` has no more `start`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/final-snapshot.test.ts
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No volume is deleted between the end of the last agent process and the end of the final snapshot.
- [ ] `savedWork.valid` is `true` only if no main container ran after the snapshot, except the snapshot run itself.

**Common mistakes.** The engine can start a container again by its restart rule. `stopContainers` uses the stop command of the engine, which ends this. Do not use `kill`.

### M3-S12-T06 Remove a workspace during a start or a stop

- Size: medium
- Depends on: M3-S12-T05
- Implements: LFC-28, LFC-43
- Secondary: LFC-5, LFC-25
- Read: docs/specs/workspaces/lifecycle.md section 4.12 and table 3
- Files: change `src/controller/lifecycle/removal/remove-workspace.ts`; create `src/controller/lifecycle/removal/remove-during-start.test.ts`; change `tests/e2e/removal.test.ts`
- Gives: none
- Uses:
  - `decideRemoval` in `src/controller/lifecycle/removal/decide.ts`: `decideRemoval(facts: RemovalFacts): Outcome<"no_work" | "saved" | "confirmed", WorkspaceRemovalRefusal>` (M3-S12-T02)
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>` (M3-S12-T01b)
  - `endStart` in `src/controller/lifecycle/start.ts`: `endStart(deps: LifecycleDeps, workspaceId: string, cause: "stop_command" | "removal_command"): Promise<void>` (M2-S8-T03)
  - `changeState` in `src/controller/lifecycle/transitions.ts`: `changeState(deps: LifecycleDeps, workspaceId: string, transition: TransitionId, more?: StateChange): Promise<Outcome<true, "adopted" | "not_permitted" | "not_saved">>` (M2-S8-T09)
  - `stopContainers` in `src/controller/lifecycle/stop-containers.ts`: `stopContainers(engine: HostEngine, workspaceId: string): Promise<Outcome<{ allStopped: true }, "still_running">>` (M2-S7-T04)
  - `continueStopping` in `src/controller/lifecycle/failed-start.ts`: `continueStopping(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "stopped" | "error" }, string>>` (M2-S7-T04)
  - `saveWork` in `src/controller/snapshot/save-work.ts`: `saveWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed" | "not_permitted">>` (M3-S11-T09b)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId projectId deps clock engine directory addWorkspace read stop` (M2-S7-T01b)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)

**Goal.** A removal command ends a start. Without an agent, the workspace goes away at once. With possible work, the start stops first and a snapshot run follows.

**Steps**
1. At the start of `removeWorkspace`, before it waits for the lock, read the stored state. For `creating`, call `endStart(deps, workspaceId, "removal_command")`. It aborts the engine command in progress and records no failed start (LFC-25).
2. In the lock, read the state and the agent-start mark again, in the transaction that stores the next state. The mark can change from `none` to `asked` before the start ends.
3. With the mark `none`: store `removing` with `T14` immediately. This function makes no snapshot and sends no engine command before this write. Then delete the objects (LFC-28).
4. With the mark `asked` or `started`: the state is `stopping` after `endStart`. Call `stopContainers`, do `T9` to `stopped`, and then continue as for a `stopped` workspace (LFC-43).
5. If the state was already `stopping`, call `continueStopping`, and then continue in the same way.
6. If the stop in step 4 or 5 gives no `success`, the snapshot is `failed` with the text `The engine did not stop the workspace.` Only a loss confirmation then permits the removal.
7. If `decideRemoval` refuses after step 4, the workspace stays `stopped`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-28: a removal before the agent start shows removing in 1 second` | `src/controller/lifecycle/removal/remove-during-start.test.ts` | For each step of a first start before the step `agent`, the test holds the step in `deps.steps` of the bench, and a removal comes. The stored state is `removing` before the test clock moves 1000 ms. The supervisor received no `repo.snapshot`, and the workspace record goes away. |
| `LFC-43: a removal during a restart goes through stopping and stopped` | same | With the mark `started` and a held start of the kind `restart_by_person`, the states in the store are `stopping`, `stopped`, `removing` in this sequence. |
| `LFC-25 LFC-43: without a confirmation the workspace stays stopped` | same | The snapshot is `failed`. The result is `loss_not_confirmed`, the stored state is `stopped`, and the store has no failed start. |
| `LFC-5: a start and a removal do not mix their engine commands` | same | Call `startWorkspace` with `other_start` and `removeWorkspace` in the same moment, 20 times with a different first call. In `commands()`, no command of the start comes after the first command of the removal. |
| `LFC-43: the saved work has the file from before the restart` | `tests/e2e/removal.test.ts` | The agent writes `f`. Call the restart, and `removeWorkspace` when the state is `creating`. `git show` of `saved + "snapshot:f"` in the mirror prints the text. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/remove-during-start.test.ts
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each engine command of `src/controller/lifecycle/removal/` runs in the lock of the workspace (LFC-5).
- [ ] No unit test of this card waits for real time.

### M3-S12-T07 Continue a removal after a failure or a restart

- Size: medium
- Depends on: M3-S12-T06
- Implements: none
- Secondary: SNP-17, SNP-24
- Read: docs/specs/workspaces/snapshot.md section 4.6, the paragraph about a failure after the snapshot; docs/specs/workspaces/lifecycle.md table 3, rows T14 to T16
- Files: change `src/shared/records/projects.ts`; change `src/controller/lifecycle/removal/remove-workspace.ts`; create `src/controller/lifecycle/removal/continue-removal.ts`; create `src/controller/lifecycle/removal/continue-removal.test.ts`; change `src/controller/components/start-controller.ts`; change `tests/e2e/removal.test.ts`
- Gives:
  - `workspace.removal` in `src/shared/records/projects.ts`: `workspace record, new field removal?: { by: ActionCaller; reason?: string; kind: "no_work" | "saved" | "confirmed"; losses: OmittedItem[]; snapshotFailed: boolean; confirmedLoss?: string; operationId: string }`
  - `continueRemoval` in `src/controller/lifecycle/removal/continue-removal.ts`: `continueRemoval(deps: SnapshotDeps, workspaceId: string): Promise<Outcome<true, WorkspaceRemovalRefusal>>`
- Uses:
  - `readRemovalEffect` in `src/controller/lifecycle/removal/removal-effect.ts`: `readRemovalEffect(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<{ effect: RemovalEffect; id: string; snapshot: RemovalFacts["snapshot"]; saved: SavedWork | null }, "not_found" | "not_owner">>` (M3-S12-T03)
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace; copyLfs: typeof copyLfsObjects; auditMain: (workspaceId: string) => Promise<Outcome<true, "audit_failed">> }` (M3-S11-T09)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>` (M3-S12-T01b)
  - `finalSnapshot` in `src/controller/lifecycle/removal/final-snapshot.ts`: `finalSnapshot(deps: SnapshotDeps, workspaceId: string, decision: { kind: "no_work" | "saved" | "confirmed"; losses: OmittedItem[]; snapshotFailed: boolean }, operationId: string): Promise<Outcome<SavedWork | null, "snapshot_failed" | "effect_changed">>` (M3-S12-T05)
  - `deleteWorkspaceObjects` in `src/controller/lifecycle/removal/delete-objects.ts`: `deleteWorkspaceObjects(deps: LifecycleDeps, workspaceId: string, saved: SavedWork | null): Promise<Outcome<true, "objects_stay">>` (M3-S12-T01)
  - `workspace.savedWork` in `src/shared/records/projects.ts`: `workspace record, new field savedWork?: SavedWork & { valid: boolean }` (M3-S11-T09b)
  - `reconcileHost` in `src/controller/lifecycle/reconcile.ts`: `reconcileHost(deps: LifecycleDeps, hostId: string, containers: readonly ContainerData[], continueRemoval: ContinueRemoval): Promise<void>` (M2-S8-T05)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId projectId deps clock engine directory addWorkspace read stop` (M2-S7-T01b)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `connectLifecycle` in `src/controller/lifecycle/host-events.ts`: `connectLifecycle(deps: LifecycleDeps, continueRemoval?: ContinueRemoval): { reconcile: ReconcileHost; settled(): Promise<void>; stop(): void }` (M2-S8-T05)

**Goal.** A removal that stops at any point continues, does not delete unsaved work, and leaves no object on the host.

**Steps**
1. In `projects.ts`, add the optional field `removal` to the workspace record. `removeWorkspace` writes it in the transaction of `T14`: the decision of the person survives a restart.
2. In `continue-removal.ts`, export `continueRemoval`. Move the part of `removeWorkspace` after `T14` to it: `finalSnapshot`, `deleteWorkspaceObjects`, the removal record. It reads the decision from the field `removal`. Its caller has the lock: `removeWorkspace`, or the action of the host check. `removeWorkspace` calls it.
3. If a code or home volume of the workspace is already absent, make no snapshot run. Use the stored `savedWork` if it is valid or the kind is `no_work`. Else do `T15` with the text `A volume is absent and the saved work is not valid.`
4. A `failure` of the deletion does `T15` to `error`, with the name of the object and the cause. An `unknown` keeps `removing`: the action `continue_removal` of the host check (M2-S8-T05) calls the function again at the next successful host check.
5. In `start-controller.ts`, give `connectLifecycle` its second parameter: `(deps, id) => continueRemoval(makeSnapshotDeps(deps), id)`. Until now it was absent (M2-S8-T05).
6. A removal of a workspace in `error` with valid saved work uses that saved work: `readRemovalEffect` has this rule (T03 step 3). Add no second rule.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-17: a removal continues after a new controller start` | `src/controller/lifecycle/removal/continue-removal.test.ts` | For each store write and each engine command of a removal, hold it there with `engine.hold`, call `restartController()`, and then `reconcileHost` with the function of step 5. Then the workspace record is absent, the removal record exists, and in `commands()` the first `volume rm` comes after the reference `snapshot` was in the mirror. |
| `SNP-24: a second removal uses the valid saved work` | same | `engine.answer` gives a `failure` for `network rm` one time. The state is `error`. A second `removeWorkspace` gives `success`, and the supervisor received no second `repo.snapshot` after the error. |
| `SNP-24: a start makes the old saved work invalid` | same | After the same error, call `startWorkspace` with `restart_by_person` and remove again. The supervisor receives a new `repo.snapshot`. |
| `SNP-17: an answer that is lost keeps the state removing` | same | `engine.answer` gives `unknown` one time for `volume rm` and `volume inspect`. The state is `removing`. After `reconcileHost` with the function of step 5, the workspace record is absent. |
| `SNP-24: a workspace in each state leaves the host by the rules` | `tests/e2e/removal.test.ts` | Remove one workspace in `running`, one in `stopped`, one in `error` and one with the mark `none`. The first three answers have `saved`, the last one has not. The engine lists no object with a label of the four. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/continue-removal.test.ts
bun test tests/e2e/removal.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A removal that was interrupted needs no command of a person.
- [ ] The removal has one code path for a new and for a continued removal.

### M3-S12-T07b Show the removal record of a real removal

- Size: small
- Depends on: M3-S12-T07
- Implements: none
- Secondary: SNP-27, SNP-28
- Read: docs/specs/workspaces/snapshot.md requirements SNP-27 and SNP-28 with their procedures
- Files: create `tests/e2e/removal-record.test.ts`
- Gives: none
- Uses:
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>` (M3-S12-T01b)
  - `readRemovalEffect` in `src/controller/lifecycle/removal/removal-effect.ts`: `readRemovalEffect(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<{ effect: RemovalEffect; id: string; snapshot: RemovalFacts["snapshot"]; saved: SavedWork | null }, "not_found" | "not_owner">>` (M3-S12-T03)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `RemovalRecord` in `src/shared/records/runs.ts`: `type RemovalRecord // zod: id, name, projectId, hostId, state, mirror: string; at: number; by: RecordActor; why?, taskId?, saved?, confirmedLoss?: string; omitted: OmittedItem[]; lossConfirmed, hostLost: boolean; report?: SnapshotReport` (M3-S11-T11)
  - `listRemovals` in `src/controller/snapshot/saved-work-list.ts`: `listRemovals(deps: LifecycleDeps): Promise<(Removal & { bytes?: number })[]>` (M3-S11-T12)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** End-to-end tests show that a real removal writes the git reference, the omitted items or the fact that there is no saved work.

**Steps**
1. In the test file, make each workspace with `startScriptedWorkspace`, after `serveTarget(target)`. Its `controller` gives the dependencies `makeSnapshotDeps(controller.lifecycle)` and the store with the removal record.
2. For the first test, read the effect with `readRemovalEffect` and give its `id` with `loss: true` to `removeWorkspace`.
3. For the second test, damage the repository with `$ rm -rf .git/objects/*` and confirm the loss in the same way.
4. This card changes no product code. If a test fails, write a question into `docs/build/questions.md` with the output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-27: a removal writes the reference and the omitted items` | `tests/e2e/removal-record.test.ts` | The workspace has a new file `n` and an unreadable file `u`. `saved` is `refs/mindhead/<id>/`, `git show` of `saved + "snapshot:n"` prints the text, and `omitted` has one item with the path `u`. |
| `SNP-28: a removal without saved work writes this fact` | same | The record has no field `saved`, `omitted` is `[]`, and `confirmedLoss` contains the failure text of the snapshot. `listRemovals` gives this entry with `bytes: 0`. |

**Acceptance**

```sh
bun test tests/e2e/removal-record.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two tests read the record from the store and not from the answer of `removeWorkspace`.

### M3-S12-T07c Tell the lifecycle the state of a host

- Size: small
- Depends on: M3-S12-T07b
- Implements: none
- Secondary: LFC-58
- Read: docs/specs/workspaces/lifecycle.md section 4.13; docs/specs/hosts/hosts.md section 4.5
- Files: change `src/controller/lifecycle/start.ts`; change `src/controller/lifecycle/open-lifecycle.ts`; change `src/testing/lifecycle-bench.ts`; create `src/controller/lifecycle/host-state.test.ts`
- Gives:
  - `LifecycleDeps.hostState` in `src/controller/lifecycle/start.ts`: `hostState(hostId: string): HostState`
  - `LifecycleBench.setHostState` in `src/testing/lifecycle-bench.ts`: `setHostState(hostId: string, state: HostState): void`
- Uses:
  - `HostState` in `src/controller/hosts/host-state.ts`: `type HostState = "connecting" | "online" | "offline"` (M1-S2-T08)
  - `HostService.status` in `src/controller/hosts/host-service.ts`: `status(hostId: string): HostStatus` (M1-S2-T08)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId projectId deps clock engine directory addWorkspace read stop` (M2-S7-T01b)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)

**Goal.** The lifecycle knows if a host is `offline` or still `connecting`. `hostOf` gives the same failure for the two.

**Steps**
1. In `start.ts`, add the function `hostState` to `LifecycleDeps`.
2. In `open-lifecycle.ts`, make it from `hosts.status(hostId).state` of the `HostService` in the parts. Read it at each call and keep it in no variable.
3. In `lifecycle-bench.ts`, add `setHostState` to the bench. Each host starts with `online`. For each other state, `hostOf` gives `failure("host_not_online", "The host is not online.")`. After `restartController()`, the states stay.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-58: offline and connecting are different` | `src/controller/lifecycle/host-state.test.ts` | On a bench with two hosts, `setHostState` gives `offline` to the first one and then `connecting`. `deps.hostState` gives these values, `deps.hostOf` gives `host_not_online` in the two cases, and the second host is `online`. |
| `LFC-58: the product reads the state from the host service` | same | On `startTestController` with `programs` of a fake engine whose `version` ends with the exit code 1, `controller.lifecycle.hostState("local")` is the state of `controller.hosts.status("local")` after one host check. |

**Acceptance**

```sh
bun test src/controller/lifecycle/host-state.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each caller of `hostState` reads it again after a wait.

### M3-S12-T08 Forget the workspaces of a lost host

- Size: medium
- Depends on: M3-S12-T07c
- Implements: LFC-58, LFC-59
- Read: docs/specs/workspaces/lifecycle.md section 4.13 and table 3, row T18; docs/specs/interfaces/data-model.md table 8, row "Lost host"
- Files: change `src/controller/data-model/remove-others.ts`; create `src/controller/hosts/lost-host.ts`; create `src/controller/hosts/lost-host.test.ts`; change `src/controller/lifecycle/adoption.ts`; change `src/controller/lifecycle/adoption.test.ts`
- Gives:
  - `removeLostHostRecords` in `src/controller/data-model/remove-others.ts`: `removeLostHostRecords(store: Store, hostId: string, removalFor: (workspace: WorkspaceRecord) => RemovalRecord, options?: { keepHost: boolean }): Promise<Outcome<Committed, StoreRefusal | "absent">>`
  - `forgetWorkspacesOfLostHost` in `src/controller/hosts/lost-host.ts`: `forgetWorkspacesOfLostHost(deps: LifecycleDeps, hostId: string, by: ActionCaller, operationId: string): Promise<Outcome<Removal[], "not_offline" | "person_only" | "not_found" | "not_saved">>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: ActionCaller, action: string): Outcome<true, "person_only">` (M1-S5-T03b)
  - `removalAnswer` in `src/controller/snapshot/removal-record.ts`: `removalAnswer(workspaceId: string, record: RemovalRecord): Removal` (M3-S11-T11)
  - `makeRemovalRecord` in `src/controller/snapshot/removal-record.ts`: `makeRemovalRecord(workspace: WorkspaceRecord, input: { by: ActionCaller; reason?: string; at: number; savedWork: SavedWork | null; confirmedLoss?: string; hostLost: boolean; mirror: string }): RemovalRecord` (M3-S11-T11)
  - `removeLostHostRecords` in `src/controller/data-model/remove-others.ts`: `removeLostHostRecords(store: Store, hostId: string, removalFor: (workspace: WorkspaceRecord) => RemovalRecord): Promise<Outcome<Committed, StoreRefusal | "absent">>` (M0-S3-T09b)
  - `workspace.savedWork` in `src/shared/records/projects.ts`: `workspace record, new field savedWork?: SavedWork & { valid: boolean }` (M3-S11-T09b)
  - `endStart` in `src/controller/lifecycle/start.ts`: `endStart(deps: LifecycleDeps, workspaceId: string, cause: "stop_command" | "removal_command"): Promise<void>` (M2-S8-T03)
  - `adoptWorkspaces` in `src/controller/lifecycle/adoption.ts`: `adoptWorkspaces(deps: LifecycleDeps, hostId: string, containers: readonly ContainerData[]): Promise<void>` (M2-S8-T08)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleDeps.hostState` in `src/controller/lifecycle/start.ts`: `hostState(hostId: string): HostState` (M3-S12-T07c)
  - `LifecycleBench.setHostState` in `src/testing/lifecycle-bench.ts`: `setHostState(hostId: string, state: HostState): void` (M3-S12-T07c)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)

**Goal.** One controller function replaces the workspace records of an offline host by removal records, and the workspaces come back as adopted workspaces if the host answers again.

**Steps**
1. In `lost-host.ts`, export `forgetWorkspacesOfLostHost`. It calls `onlyPerson` first. An absent host gives `not_found`. A `deps.hostState(hostId)` that is not `offline` gives `not_offline`.
2. Call `endStart` for each workspace of the host in `creating`, so that no sequence writes to its record later.
3. For each workspace record of the host, also for an adopted one and in each stored state, make the record with `makeRemovalRecord`: `hostLost: true`, `mirror` of `controllerFiles(deps.dirs)`, the stored `savedWork` or `null`, and `confirmedLoss: "The host is lost. Work after the last copy is lost."`
4. Add the option `keepHost` to `removeLostHostRecords`. With `true`, the host record, its harness versions and its cleanup records stay until the person removes the host (HST-66). Call it with `keepHost: true` and the records of step 3. Its one transaction replaces all workspace records. A refusal of the store gives `not_saved`. Send no engine command.
5. In `adoptWorkspaces`, a removal record with `hostLost: true` does not prevent the adoption. Each other removal record still prevents it. Keep the removal record (DAT-37). The adopted record has the agent-start mark `asked`.
6. Add no code that deletes an object of the host because its workspace has a removal record (HST-66).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-58: a removal record replaces each workspace of the host` | `src/controller/hosts/lost-host.test.ts` | A bench host after `setHostState(hostId, "offline")` with a workspace in each of the 6 stored states and an adopted one. The store has 0 workspace records of the host, 7 removal records with `hostLost: true` and still the host record, and `commands()` has no new entry. |
| `LFC-58: the records stay for a host that is online` | same | The result is `failure` with the reason `not_offline`, and all records are the same as before. |
| `LFC-58: a write that fails keeps all records` | same | With the option `faults` and `failAtWrite` for this write, the result is `failure` with the reason `not_saved`, and the store has the 7 workspace records. |
| `LFC-59: a host that is added again gets its workspaces back` | `src/controller/lifecycle/adoption.test.ts` | After the loss, call `adoptWorkspaces` with the container list of the host. The workspace record has `adopted: true`, the removal record stays, and `commands()` has no `rm`. |

**Acceptance**

```sh
bun test src/controller/hosts/lost-host.test.ts
bun test src/controller/lifecycle/adoption.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The transition T18 occurs only in `forgetWorkspacesOfLostHost`.
- [ ] A failure leaves all records.

**Out of scope.** The command `mindhead host lost` and what it shows before the answer (M3-S13).

### M3-S12-T09 Remove a project without workspaces

- Size: medium
- Depends on: M3-S12-T08
- Implements: PRJ-41, PRJ-45, PRJ-50
- Read: docs/specs/controller/projects.md section 4.7; docs/specs/interfaces/data-model.md table 8, row Project
- Files: change `src/shared/records/projects.ts`; create `src/controller/projects/remove-project.ts`; create `src/controller/projects/remove-project.test.ts`
- Gives:
  - `project.removing` in `src/shared/records/projects.ts`: `project record, new field removing?: "workspaces" | "records"`
  - `ProjectRemoval` in `src/controller/projects/remove-project.ts`: `type ProjectRemoval = { mirror: string | null; saved: string[]; stay: { name: string; cause: string }[] }`
  - `ProjectRefusal` in `src/controller/projects/remove-project.ts`: `type ProjectRefusal = "not_found" | "person_only" | "has_workspaces" | "workspace_stays" | "effect_changed" | "not_saved"`
  - `removeProject` in `src/controller/projects/remove-project.ts`: `removeProject(deps: ProjectRemovalDeps, projectId: string, command: { by: ActionCaller; agents: boolean; effect: string; loss?: boolean }, operationId: string): Promise<Outcome<ProjectRemoval, ProjectRefusal>>`
  - `readProjectEffect` in `src/controller/projects/remove-project.ts`: `readProjectEffect(deps: ProjectRemovalDeps, projectId: string, agents: boolean, operationId: string): Promise<Outcome<{ effect: RemovalEffect; id: string }, "not_found" | "has_workspaces">>`
  - `ProjectRemovalDeps` in `src/controller/projects/remove-project.ts`: `type ProjectRemovalDeps = SnapshotDeps & { secrets: Pick<Secrets, "all" | "delete">; credentials: Pick<CredentialStore, "logins" | "save"> }`
  - `finishProjectRemovals` in `src/controller/projects/remove-project.ts`: `finishProjectRemovals(deps: ProjectRemovalDeps): Promise<void>`
- Uses:
  - `stableEffect` in `src/controller/server-interface/effects.ts`: `stableEffect(effect: RemovalEffect): RemovalEffect // each item has an empty name` (M3-S12-T04)
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace; copyLfs: typeof copyLfsObjects; auditMain: (workspaceId: string) => Promise<Outcome<true, "audit_failed">> }` (M3-S11-T09)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string } | { kind: "orchestrator"; workspaceId: string } | { kind: "automatic"; name: string }` (M3-S11-T11)
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: ActionCaller, action: string): Outcome<true, "person_only">` (M1-S5-T03b)
  - `RemovalEffect` in `src/controller/lifecycle/removal/removal-effect.ts`: `type RemovalEffect = { items: EffectItem[]; losses: OmittedItem[]; failure?: string }` (M3-S12-T03)
  - `effectIdentifier` in `src/shared/effect.ts`: `effectIdentifier(content: EffectContent): string` (M3-S2-T09)
  - `removeProjectRecords` in `src/controller/data-model/remove-others.ts`: `removeProjectRecords(store: Store, projectId: string): Promise<Outcome<Committed, StoreRefusal | "absent" | "in_use">>` (M0-S3-T09b)
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>` (M0-S2-T11)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId projectId deps clock engine directory addWorkspace read stop` (M2-S7-T01b)
  - `Secrets` in `src/controller/projects/secrets.ts`: `interface Secrets { all(): Promise<Outcome<StoredSecret[], "not_readable">>; set(by: ActionCaller, scope: SecretScope, name: string, value: string): Promise<Outcome<{ at: number }, SecretRefusal>>; delete(by: ActionCaller, scope: SecretScope, name: string): Promise<Outcome<true, SecretRefusal>> }` (M3-S8-T06)
  - `CredentialStore` in `src/controller/logins/credential-store.ts`: `interface CredentialStore { logins(): StoredLogin[]; values(id: string): LoginRead; save(login: NewLogin, values?: LoginValues): Promise<Outcome<StoredLogin, CredentialRefusal>>; removeLogin(id: string): Promise<Outcome<true, CredentialRefusal>>; keys: KeyStore }` (M3-S7-T02)

**Goal.** One controller function deletes the record of a project, its secrets and its permissions, and refuses a project that has a workspace.

**Steps**
1. In `remove-project.ts`, export the names of `Gives`. `removeProject` calls `onlyPerson` first and runs in `runOperation` with the method `project.remove`.
2. Without `agents`, a project with a workspace record, also an archived one, gives `failure("has_workspaces", "The project has workspaces: <names>. Remove them, or use --agents.")` in the two functions, with the names in the sequence of the letters and `, ` between them. T10 adds `agents`.
3. `readProjectEffect` gives one item for the project, each task, each schedule and each secret, with the kinds `project`, `task`, `schedule` and `secret` and the action `delete`. Its `id` is `effectIdentifier(stableEffect(effect))`. `removeProject` compares it with `command.effect`: a difference gives `effect_changed`.
4. In `projects.ts`, add the optional field `removing` to the project record. `removeProject` stores `removing: "records"` before it deletes anything.
5. Then call `deps.secrets.delete({ kind: "person" }, projectId, <name>)` for each secret of this project. For each login whose `projects` has the project, take it away with `deps.credentials.save` without values. A `failure` or `unknown` deletes the mark and gives `failure("not_saved", <message>)`.
6. Then call `removeProjectRecords`: its one transaction deletes the project record, its tasks, schedules, skill decisions and device permissions. The removal records of its workspaces stay.
7. Export `finishProjectRemovals`. It finishes steps 5 and 6 for each project with `removing: "records"`. T09b calls it at the start of the controller. No function of this file runs git with the origin or writes into the directory of the person.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-41: a project with workspaces is refused with their names` | `src/controller/projects/remove-project.test.ts` | A project with the workspace `red` and the archived workspace `blue`. The result is `has_workspaces` with `The project has workspaces: blue, red. Remove them, or use --agents.`, and the store is the same as before. |
| `PRJ-45: the store has all records of the project or none` | same | Use the option `faults` of the bench with `failAtWrite` for each write of the removal, one trial for each. After each trial, the store has the project record with its task and its schedule, or none of the three. |
| `PRJ-45: a new controller finishes the removal` | same | A test function for `secrets.delete` never answers. Call `restartController()`, and then `finishProjectRemovals` with a function that answers. The project record is absent. |
| `PRJ-50: the origin and the directory of the person stay the same` | same | The SHA-256 of each file of the project directory and the output of `git show-ref` in its origin are the same before and after. |

**Acceptance**

```sh
bun test src/controller/projects/remove-project.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A secret that cannot be deleted gives a failure that the caller gets.
- [ ] The tests put the task and schedule records directly into the store, because later sprints make their functions. They give their own `secrets` and `credentials`.

**Out of scope.** `agents: true` (T10), the mirror (T11), the repository volumes (T12). Until T11, `mirror` is the path of the mirror and `saved` is `[]`.

### M3-S12-T09b Serve the removal of a project

- Size: medium
- Depends on: M3-S12-T09
- Implements: PRJ-46
- Secondary: PRJ-41, PRJ-45
- Read: docs/specs/interfaces/server-interface.md section 4 table 19, the row `project.remove`
- Files: change `src/shared/api/projects.ts`; change `src/controller/projects/calls.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/projects/calls.test.ts`
- Gives:
  - `project.remove` in `src/shared/api/projects.ts`: `project.remove({ id: string; agents?: boolean; effect: string; loss?: boolean }): { mirror: string; saved: string[] }`
  - `projectRemovalDeps` in `src/controller/projects/calls.ts`: `projectRemovalDeps(controller: Controller): ProjectRemovalDeps`
- Uses:
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `projectHandlers` in `src/controller/projects/calls.ts`: `projectHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T07)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `Effects` in `src/controller/server-interface/effects.ts`: `class Effects { register(method: string, read: (params: unknown) => Promise<Outcome<EffectContent, ErrorCode>>): void; get(method: string, params: unknown): Promise<Outcome<Effect, ErrorCode>>; check(method: string, params: unknown, effect: string): Promise<Outcome<true, ErrorCode>> }` (M3-S2-T09)
  - `removeProject` in `src/controller/projects/remove-project.ts`: `removeProject(deps: ProjectRemovalDeps, projectId: string, command: { by: ActionCaller; agents: boolean; effect: string; loss?: boolean }, operationId: string): Promise<Outcome<ProjectRemoval, ProjectRefusal>>` (M3-S12-T09)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `ProjectRemovalDeps` in `src/controller/projects/remove-project.ts`: `type ProjectRemovalDeps = SnapshotDeps & { secrets: Pick<Secrets, "all" | "delete">; credentials: Pick<CredentialStore, "logins" | "save"> }` (M3-S12-T09)
  - `finishProjectRemovals` in `src/controller/projects/remove-project.ts`: `finishProjectRemovals(deps: ProjectRemovalDeps): Promise<void>` (M3-S12-T09)
  - `openSecrets` in `src/controller/projects/secrets.ts`: `openSecrets(controller: Controller): Secrets` (M3-S8-T06)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `readProjectEffect` in `src/controller/projects/remove-project.ts`: `readProjectEffect(deps: ProjectRemovalDeps, projectId: string, agents: boolean, operationId: string): Promise<Outcome<{ effect: RemovalEffect; id: string }, "not_found" | "has_workspaces">>` (M3-S12-T09)

**Goal.** A client removes a project after it saw the effect.

**Steps**
1. In `src/shared/api/projects.ts`, define `project.remove` with the class `host`. `mirror` is an empty text if the mirror is absent after the removal.
2. In `src/controller/projects/calls.ts`, export `projectRemovalDeps`: `makeSnapshotDeps(controller.lifecycle)` with `secrets` of `openSecrets(controller)` and `credentials` of the controller. Register the effect of `project.remove` with `controller.effects.register`. Its function calls `readProjectEffect` with the parameters `id` and `agents`.
3. In `projectHandlers`, add `project.remove`. It calls `removeProject` with `by: { kind: "person" }`. The operation identifier is the first 32 hexadecimal digits of the SHA-256 of `project-remove:<operation>`. It does not call `Effects.check`, because `removeProject` compares the effect itself.
4. In `start-controller.ts`, call `finishProjectRemovals` with these dependencies after the parts of the controller are made.
5. Map the reasons: `not_found` to `object-not-known`, `has_workspaces` and `workspace_stays` to `object-in-use`, `effect_changed` to `effect-changed`, `not_saved` to `store-not-writable`, `person_only` to `internal-error`. Keep the message, because it has the names. An `unknown` gives `host-no-answer`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-41: the answer names the workspaces` | `src/controller/projects/calls.test.ts` | After `seed()` of `startTestController`, the effect of the project with the workspace `red` gives `failure` with the reason `object-in-use` and a message that contains `red`. |
| `PRJ-45: the method removes the project with the present effect` | same | With the effect identifier of `Effects.get`, the result is `success` and the project record is absent. |
| `PRJ-45: an old effect removes nothing` | same | Add a task after the effect was read. The result is `failure` with the reason `effect-changed`, and the project record stays. |
| `PRJ-46: no secret and no permission of the project stays` | same | On `startTestController`, a project with the secret `KEY` of the value `v-73194`, a login whose `projects` has it, and a device permission in the store. After the removal, no file below the state and configuration directories contains `v-73194`, and no record contains the project identifier, except removal records. |

**Acceptance**

```sh
bun test src/controller/projects/calls.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The handler has no rule of its own: each refusal comes from `removeProject`.

### M3-S12-T09c Remove a project from the command line

- Size: small
- Depends on: M3-S12-T09b
- Implements: none
- Secondary: PRJ-41, PRJ-45
- Read: docs/specs/interfaces/command-line.md section 4, the row `project rm`
- Files: change `src/cli/commands/project.ts`; change `src/cli/commands/project.test.ts`
- Gives:
  - `mindhead project rm` in `src/cli/commands/project.ts`: `mindhead project rm <project> [--agents]`
- Uses:
  - `PROJECT_COMMANDS` in `src/cli/commands/project.ts`: `const PROJECT_COMMANDS: CommandSpec[]` (M3-S2-T07b)
  - `project.remove` in `src/shared/api/projects.ts`: `project.remove({ id: string; agents?: boolean; effect: string; loss?: boolean }): { mirror: string; saved: string[] }` (M3-S12-T09b)
  - `confirmEffect` in `src/cli/confirm.ts`: `confirmEffect(client: ApiClient, method: string, params: object, context: CliContext): Promise<Outcome<string, "refused" | "waits" | ErrorCode>>` (M3-S2-T09b)
  - `confirmResult` in `src/cli/confirm.ts`: `confirmResult(outcome: Outcome<string, "refused" | "waits" | ErrorCode>): CommandResult` (M3-S2-T09b)
  - `selectProject` in `src/cli/select.ts`: `selectProject(name: string, projects: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** `mindhead project rm <project>` shows the effect, asks, and removes the project.

**Steps**
1. In `project.ts`, add `project rm <project> [--agents]` to `PROJECT_COMMANDS`. It finds the project with `selectProject`.
2. Call `confirmEffect` for `project.remove` with `id` and `agents`. After its `success`, send `project.remove` with the effect identifier. For each other result, return `confirmResult`.
3. After a success, print `The project <name> is removed.` If `mirror` is not empty, print `Mirror: <path>` and one line `Saved work: <reference>` for each entry of `saved`.
4. Do not send `loss`. The effect prints each loss. A workspace with a loss then stays, and the message tells the person to use `mindhead rm <workspace> --force` for it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-41: project rm of a project with a workspace fails` | `src/cli/commands/project.test.ts` | `serveController` for a `startTestController` after `seed()`, whose project has the workspace `red`. The exit code is 1, and standard error contains `red` and `--agents`. |
| `PRJ-45: project rm asks and removes` | same | `runWithAnswer` with `n` gives the exit code 1 and the project stays. With `y`, the exit code is 0, the output contains `is removed.`, and the store has no project record. |

**Acceptance**

```sh
bun test src/cli/commands/project.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mindhead project rm --help` names `--agents`.

**Out of scope.** The controller refuses `--agents` until T10 gives its function.

### M3-S12-T10 Remove a project with its workspaces

- Size: medium
- Depends on: M3-S12-T09c
- Implements: PRJ-42, PRJ-44
- Read: docs/specs/controller/projects.md section 4.7, the last two paragraphs
- Files: change `src/controller/projects/remove-project.ts`; change `src/controller/projects/remove-project.test.ts`; change `src/controller/lifecycle/start.ts`; change `src/controller/lifecycle/create-workspace.ts`
- Gives: none
- Uses:
  - `stableEffect` in `src/controller/server-interface/effects.ts`: `stableEffect(effect: RemovalEffect): RemovalEffect // each item has an empty name` (M3-S12-T04)
  - `removeProject` in `src/controller/projects/remove-project.ts`: `removeProject(deps: ProjectRemovalDeps, projectId: string, command: { by: ActionCaller; agents: boolean; effect: string; loss?: boolean }, operationId: string): Promise<Outcome<ProjectRemoval, ProjectRefusal>>` (M3-S12-T09)
  - `readProjectEffect` in `src/controller/projects/remove-project.ts`: `readProjectEffect(deps: ProjectRemovalDeps, projectId: string, agents: boolean, operationId: string): Promise<Outcome<{ effect: RemovalEffect; id: string }, "not_found" | "has_workspaces">>` (M3-S12-T09)
  - `project.removing` in `src/shared/records/projects.ts`: `project record, new field removing?: "workspaces" | "records"` (M3-S12-T09)
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>` (M3-S12-T01b)
  - `readRemovalEffect` in `src/controller/lifecycle/removal/removal-effect.ts`: `readRemovalEffect(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<{ effect: RemovalEffect; id: string; snapshot: RemovalFacts["snapshot"]; saved: SavedWork | null }, "not_found" | "not_owner">>` (M3-S12-T03)
  - `createWorkspace` in `src/controller/lifecycle/create-workspace.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T02b)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `effectIdentifier` in `src/shared/effect.ts`: `effectIdentifier(content: EffectContent): string` (M3-S2-T09)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `finishProjectRemovals` in `src/controller/projects/remove-project.ts`: `finishProjectRemovals(deps: ProjectRemovalDeps): Promise<void>` (M3-S12-T09)
  - `runControlled` in `src/controller/lifecycle/control.ts`: `runControlled<T>(deps: LifecycleDeps, workspaceId: string, sequence: string, work: (signal: AbortSignal) => Promise<Outcome<T, string>>): Promise<Outcome<T, string>>` (M2-S9-T05)

**Goal.** With `agents`, the controller removes the orchestrator first, then each other workspace, and keeps the project if one workspace stays.

**Steps**
1. With `agents: true`, `readProjectEffect` adds the items and losses of `readRemovalEffect` for each workspace, sorted by workspace name. It holds `runControlled` for each read. `<workspace name>/` comes before each `id` and `name` of an item and before each `path` of a loss. A failed snapshot is a loss with the path `<workspace name>/`, the type `other` and the failure text as its cause.
2. In `removeProject`, compare the effect. Then store `removing: "workspaces"` in the project record.
3. In `createWorkspace` and `startWorkspace`, refuse a project whose record has `removing` with `failure("project_removing", "The project <name> is being removed.")`.
4. Remove the workspace with the role `orchestrator` with `removeWorkspace`. If it stays, do not go on. Then remove the others one after the other. Give each one the effect identifier that `readRemovalEffect` gave for it in step 1, and `loss` of the command.
5. After a `failure` or `unknown` for a workspace that is not the orchestrator, continue with the others. At the end, delete the field `removing`, keep the project, and return `failure("workspace_stays", text)`. `text` is `The project stays, because these workspaces stay:` and one line `<name>: <message of its result>` for each one.
6. If all workspaces are absent, continue with T09 step 4.
7. In `finishProjectRemovals`, delete the field `removing` with the value `workspaces`: the person requests the removal again. A workspace in `removing` still continues by T07.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-42: the orchestrator goes first and no workspace starts` | `src/controller/projects/remove-project.test.ts` | A project with an orchestrator record, a task with the state `ready` and two workspaces. The first `rm` in `commands()` has the main container of the orchestrator. `createWorkspace` during the removal gives `failure` with the reason `project_removing`. |
| `PRJ-42: an orchestrator that stays ends the removal` | same | The snapshot of the orchestrator is `failed`. The result is `workspace_stays`, and the two other workspace records stay in `running`. |
| `PRJ-44: a workspace without an answer keeps the project` | same | `engine.answer` gives `unknown` for `volume rm` and `volume inspect` of `red`. The result is `workspace_stays`, its text has a line that starts with `red: `, and the project record has no field `removing`. |
| `PRJ-44: a new controller keeps the project` | same | Hold the first engine command for the second workspace, call `restartController()` and then `finishProjectRemovals`. The project record is there without the field `removing`. |

**Acceptance**

```sh
bun test src/controller/projects/remove-project.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The removal of a project calls `removeWorkspace` and has no second path that deletes volumes.
- [ ] A workspace that was made after the person saw the list makes the effect identifier different.

### M3-S12-T10b Show the removal of a project with its workspaces

- Size: small
- Depends on: M3-S12-T10
- Implements: PRJ-43
- Secondary: PRJ-44
- Read: docs/specs/controller/projects.md section 6, the row "PRJ-43, PRJ-44"
- Files: create `tests/e2e/project-removal.test.ts`
- Gives: none
- Uses:
  - `mindhead project rm` in `src/cli/commands/project.ts`: `mindhead project rm <project> [--agents]` (M3-S12-T09c)
  - `mindhead new` in `src/cli/commands/workspaces.ts`: `mindhead new "<task>" [--project <name>] [--host <name>] [--harness <name>] [--model <name>] [--name <name>] [--base <branch>]` (M3-S2-T08b)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)

**Goal.** An end-to-end test shows that `mindhead project rm <project> --agents` applies the rules of a workspace removal to each workspace.

**Steps**
1. In the test file, make the first workspace with `startScriptedWorkspace`, which serves the controller. Make the second one with `mindhead new` through `runCli` with the `home` of the first one.
2. Damage the first one: its prompt is `$ rm -rf .git/objects/*`.
3. Run `mindhead project rm <project> --agents` with `runWithAnswer` and the answer `y`.
4. This card changes no product code. If the test fails, write a question into `docs/build/questions.md` with the output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-43 PRJ-44: a workspace whose snapshot fails keeps the project` | `tests/e2e/project-removal.test.ts` | The exit code is 1, and the output has the name of the first workspace with the failure of its snapshot. `mindhead ls` still shows the first workspace and not the second one. The volumes of the first one are in the engine, and the saved work of the second one is in the mirror. |

**Acceptance**

```sh
bun test tests/e2e/project-removal.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test passes for each target of `forEachTarget`.

### M3-S12-T11 Keep or delete the mirror of a removed project

- Size: medium
- Depends on: M3-S12-T10b
- Implements: PRJ-57, PRJ-58, SNP-30
- Read: docs/specs/controller/projects.md section 4.7; docs/specs/interfaces/server-interface.md section 4 table 19, the row `project.removed`
- Files: create `src/controller/projects/removed-mirrors.ts`; create `src/controller/projects/removed-mirrors.test.ts`; change `src/controller/projects/remove-project.ts`; change `src/controller/snapshot/saved-work-list.ts`; change `src/shared/api/projects.ts`
- Gives:
  - `RemovedMirror` in `src/controller/projects/removed-mirrors.ts`: `type RemovedMirror = { name: string; path: string; bytes: number; saved: number }`
  - `cleanMirror` in `src/controller/projects/removed-mirrors.ts`: `cleanMirror(deps: LifecycleDeps, projectId: string): Promise<Outcome<{ kept: boolean; saved: string[] }, "project_exists" | "not_deleted">>`
  - `listRemovedMirrors` in `src/controller/projects/removed-mirrors.ts`: `listRemovedMirrors(deps: LifecycleDeps): Promise<RemovedMirror[]>`
  - `project.removed` in `src/shared/api/projects.ts`: `project.removed({}): { mirrors: { name: string; path: string; bytes: number; saved: number }[] }`
- Uses:
  - `removeProjectRecords` in `src/controller/data-model/remove-others.ts`: `removeProjectRecords(store: Store, projectId: string): Promise<Outcome<Committed, StoreRefusal | "absent" | "in_use">>` (M0-S3-T09b)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `pathInside` in `src/controller/installation/directories.ts`: `pathInside(base: string, ...parts: string[]): Outcome<string, "outside">` (M0-S1-T12)
  - `removeProject` in `src/controller/projects/remove-project.ts`: `removeProject(deps: ProjectRemovalDeps, projectId: string, command: { by: ActionCaller; agents: boolean; effect: string; loss?: boolean }, operationId: string): Promise<Outcome<ProjectRemoval, ProjectRefusal>>` (M3-S12-T09)
  - `deleteRemoval` in `src/controller/snapshot/saved-work-list.ts`: `deleteRemoval(deps: LifecycleDeps, workspaceId: string, options: { work: boolean; loss: boolean }, caller: ActionCaller): Promise<Outcome<true, "person_only" | "not_found" | "loss_not_confirmed" | "not_saved" | "git_refused">>` (M3-S11-T12)
  - `makeRemovalRecord` in `src/controller/snapshot/removal-record.ts`: `makeRemovalRecord(workspace: WorkspaceRecord, input: { by: ActionCaller; reason?: string; at: number; savedWork: SavedWork | null; confirmedLoss?: string; hostLost: boolean; mirror: string }): RemovalRecord` (M3-S11-T11)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId projectId deps clock engine directory addWorkspace read stop` (M2-S7-T01b)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)

**Goal.** The mirror goes away only if it has nothing that the origin does not have. Each other mirror stays and is in a list.

**Steps**
1. In `removed-mirrors.ts`, export `cleanMirror`. A project record that exists gives `project_exists`. `saved` has each reference `refs/mindhead/<id>/snapshot` of the mirror.
2. Delete the mirror only if `git for-each-ref refs/mindhead/` prints no `snapshot`, and `git rev-list --all --not --branches --tags` ends with exit code 0 and prints nothing. For each other result, also for `failure` and `unknown`, return `kept: true` (PRJ-58).
3. The path is `controllerFiles(deps.dirs).mirror(projectId)`. Rename the directory to `<path>.old` and then delete it. Then delete the Git LFS data of the project, `pathInside(deps.dirs.data, "lfs", <project identifier>)`, and `gitExtras(projectId)`: no other project uses it. A deletion that fails gives `not_deleted`. If the mirror stays, this data stays.
4. Before `removeProject` calls `removeProjectRecords`, write the project name into the mirror with `git config mindhead.projectName <name>`. After it, call `cleanMirror`, and return `mirror` as the path or `null`, and `saved`.
5. Export `listRemovedMirrors`. It reads the directory of the mirrors below `deps.dirs.data` and gives each entry `<project identifier>.git` that no project record has: the name of this value, the path, the size of its files, and the number of references `refs/mindhead/*/snapshot`. Without the value, the name is the project identifier.
6. In `deleteRemoval`, after the deletion of the last saved work of a mirror whose project is absent, call `cleanMirror`.
7. In `src/shared/api/projects.ts`, define `project.removed` with the class `read`. T11c adds its handler.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-57: a mirror with only commits of the origin goes away` | `src/controller/projects/removed-mirrors.test.ts` | The project has one Git LFS object in its store. After `removeProject`, `mirror` is `null`, and the mirror and `<data directory>/lfs/<project identifier>` do not exist. |
| `PRJ-58: a mirror with other contents or not known stays` | same | One mirror has a commit that only `refs/mindhead/w1/head` leads to. One has an object file of 0 bytes. After `removeProject`, the two directories and their Git LFS data exist. |
| `SNP-30: the saved work of a removed project stays` | same | The mirror has `refs/mindhead/w1/snapshot`. After `removeProject`, `saved` is `["refs/mindhead/w1/snapshot"]`, and `git show refs/mindhead/w1/snapshot:f` prints the file. |
| `PRJ-58: the list has the name, the size and the number` | same | Two removed projects `a` and `b` with one and two references `snapshot` give two entries: `name: "a", saved: 1` and `name: "b", saved: 2`, each with `bytes` above 0. |
| `PRJ-57: the last saved work takes the mirror with it` | same | `deleteRemoval` with `{ work: true, loss: true }` for the only saved work of a removed project. The directory of the mirror does not exist. |

**Acceptance**

```sh
bun test src/controller/projects/removed-mirrors.test.ts
bun test src/controller/snapshot/saved-work-list.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A git command that fails never leads to the deletion of a mirror.
- [ ] Only `removeProject` writes `mindhead.projectName`: the name is text of the person and not of an agent.

**Out of scope.** The deletion of one saved work does not delete its Git LFS data while the mirror stays, because other references of the mirror can use it.

### M3-S12-T11b Print the list of the kept mirrors

- Size: small
- Depends on: M3-S12-T11
- Implements: none
- Secondary: PRJ-59
- Read: docs/specs/interfaces/command-line.md section 4, the row `removed --projects`
- Files: change `src/cli/commands/removed.ts`; change `src/cli/commands/removed.test.ts`
- Gives: none
- Uses:
  - `project.removed` in `src/shared/api/projects.ts`: `project.removed({}): { mirrors: { name: string; path: string; bytes: number; saved: number }[] }` (M3-S12-T11)
  - `REMOVED_COMMANDS` in `src/cli/commands/removed.ts`: `const REMOVED_COMMANDS: CommandSpec[]` (M3-S11-T12c)
  - `mindhead removed` in `src/cli/commands/removed.ts`: `mindhead removed` (M3-S11-T12c)
  - `table` in `src/cli/output.ts`: `table(columns: string[], rows: string[][]): string` (M3-S2-T04)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** `mindhead removed --projects` prints the list of `project.removed`.

**Steps**
1. In `removed.ts`, add the option `--projects` to `removed`. It calls `project.removed` and prints `table` with the columns `PROJECT`, `PATH`, `SIZE` and `SAVED WORKS`. `SIZE` is the number of bytes with the word `bytes`.
2. Without an entry, print `No mirrors of removed projects.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-59: removed --projects prints each kept mirror` | `src/cli/commands/removed.test.ts` | The recording target of `src/testing/recording-target.ts` answers with two mirrors. The output has a row with `shop`, its path, `2048 bytes` and `2`. |
| `PRJ-59: removed --projects without a mirror says so` | same | An empty list gives `No mirrors of removed projects.` and the exit code 0. |

**Acceptance**

```sh
bun test src/cli/commands/removed.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The command prints the path in full, so that a person can copy it.

### M3-S12-T11c Read the saved work of a removed project

- Size: small
- Depends on: M3-S12-T11b
- Implements: PRJ-49, PRJ-59
- Read: docs/specs/controller/projects.md section 6, the row "PRJ-49, PRJ-58, PRJ-59"
- Files: change `src/controller/projects/calls.ts`; change `src/controller/projects/calls.test.ts`; change `tests/e2e/project-removal.test.ts`
- Gives: none
- Uses:
  - `projectHandlers` in `src/controller/projects/calls.ts`: `projectHandlers(controller: Controller): Map<string, Handler>` (M3-S2-T07)
  - `listRemovedMirrors` in `src/controller/projects/removed-mirrors.ts`: `listRemovedMirrors(deps: LifecycleDeps): Promise<RemovedMirror[]>` (M3-S12-T11)
  - `project.removed` in `src/shared/api/projects.ts`: `project.removed({}): { mirrors: { name: string; path: string; bytes: number; saved: number }[] }` (M3-S12-T11)
  - `mindhead project rm` in `src/cli/commands/project.ts`: `mindhead project rm <project> [--agents]` (M3-S12-T09c)
  - `mindhead removed` in `src/cli/commands/removed.ts`: `mindhead removed` (M3-S11-T12c)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** After the removal of a project, a person can read the saved work with only the path and the git reference that the command prints.

**Steps**
1. In `projectHandlers`, add `project.removed`. It answers with `listRemovedMirrors`.
2. In the end-to-end test, take the path from the line `Mirror: ` and the reference from the line `Saved work: ` of `mindhead project rm <project> --agents`. Use no other source.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-59: project.removed gives the kept mirrors` | `src/controller/projects/calls.test.ts` | On `startTestController`, after the removal of a project with one saved work, `mirrors` has one entry with `saved: 1`. |
| `PRJ-49 PRJ-59: the answer is enough to read the saved work` | `tests/e2e/project-removal.test.ts` | A project with one workspace that has a new file `f`. After the removal, `git -C <path> show <reference>:f` prints its text. `mindhead removed --projects` prints the path. |

**Acceptance**

```sh
bun test src/controller/projects/calls.test.ts
bun test tests/e2e/project-removal.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test reads the file with the program `git` and with no function of the product.

### M3-S12-T12 Delete the repository volumes of a removed project

- Size: medium
- Depends on: M3-S12-T11c
- Implements: PRJ-47, PRJ-48
- Read: docs/specs/interfaces/data-model.md, the table row "Host cleanup"
- Files: create `src/controller/projects/repository-volumes.ts`; create `src/controller/projects/repository-volumes.test.ts`; change `src/controller/projects/remove-project.ts`; change `src/controller/lifecycle/host-events.ts`; change `tests/e2e/project-removal.test.ts`
- Gives:
  - `runHostCleanups` in `src/controller/projects/repository-volumes.ts`: `runHostCleanups(deps: LifecycleDeps, hostId: string): Promise<{ removed: string[]; stay: { name: string; cause: string }[] }>`
- Uses:
  - `repositoryVolumeName` in `src/controller/data-model/object-names.ts`: `repositoryVolumeName(projectId: string): string` (M2-S1-T08)
  - `removeRepositoryVolume` in `src/controller/containers/remove-object.ts`: `removeRepositoryVolume(engine: HostEngine, projectId: string): Promise<Outcome<"removed" | "absent", RemovalReason>>` (M2-S1-T11)
  - `removeProject` in `src/controller/projects/remove-project.ts`: `removeProject(deps: ProjectRemovalDeps, projectId: string, command: { by: ActionCaller; agents: boolean; effect: string; loss?: boolean }, operationId: string): Promise<Outcome<ProjectRemoval, ProjectRefusal>>` (M3-S12-T09)
  - `ProjectRemoval` in `src/controller/projects/remove-project.ts`: `type ProjectRemoval = { mirror: string | null; saved: string[]; stay: { name: string; cause: string }[] }` (M3-S12-T09)
  - `onHostOnline` in `src/controller/lifecycle/host-events.ts`: `onHostOnline(deps: LifecycleDeps, hostId: string): Promise<void>` (M2-S8-T06b)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `hostCleanupKind` in `src/shared/records/hosts.ts`: `const hostCleanupKind: RecordKind<{ hostId: string; object: "container" | "volume" | "network" | "image"; name: string; projectId?: string }> // key [hostId, object, name]` (M0-S3-T02)
  - `LifecycleDeps.hostState` in `src/controller/lifecycle/start.ts`: `hostState(hostId: string): HostState` (M3-S12-T07c)
  - `LifecycleBench.setHostState` in `src/testing/lifecycle-bench.ts`: `setHostState(hostId: string, state: HostState): void` (M3-S12-T07c)

**Goal.** The repository volume of a removed project goes away on each host, on an offline host later.

**Steps**
1. In `removeProject`, in the transaction that stores `removing: "records"`, write one record of `hostCleanupKind` for each host record of the store: `object` is `volume`, `name` is `repositoryVolumeName(projectId)`, and `projectId` is the project.
2. In `repository-volumes.ts`, export `runHostCleanups`. For each record of the host whose project record is absent, it calls `removeRepositoryVolume` with the `engine` of `deps.hostOf`, which reads the labels first. `removed` and `absent` delete the record.
3. A `failure` or an `unknown` keeps the record and goes into `stay` with the name of the volume and the cause.
4. At the end of `removeProject`, call it for each host whose `deps.hostState(<host>)` is `online`, and put the entries of `stay` into the answer. Their cause starts with the host name.
5. In `host-events.ts`, call it at the end of `onHostOnline` and at the end of `reconcile` of a host check (PRJ-48).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-47: no host has the repository volume after the removal` | `tests/e2e/project-removal.test.ts` | After `mindhead project rm <project> --agents`, `volume ls --filter label=mindhead.project=<id>` of the engine prints nothing. |
| `PRJ-48: an offline host loses the volume when it is online again` | `src/controller/projects/repository-volumes.test.ts` | A bench with two hosts, the second one `offline` through `setHostState`. `engine.answer` gives the labels of the volume. After the removal, `commands()` has one `volume rm`. After `setHostState` with `online` and `onHostOnline` of the second one, it has two, and the store has no record of `hostCleanupKind`. |
| `PRJ-47: a volume that cannot be deleted is shown with its cause` | same | `engine.answer` gives `failure("object_in_use", "volume is being used")` for `volume rm`. `stay` has the name of the volume and a cause that contains `volume is being used`, and the record stays. |
| `PRJ-48: a cleanup survives a new controller` | same | Call `restartController()` before the second host is online. After `onHostOnline`, `commands()` has the second `volume rm`. |

**Acceptance**

```sh
bun test src/controller/projects/repository-volumes.test.ts
bun test tests/e2e/project-removal.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A volume with the label of a different project or controller stays.
- [ ] A removed host has no cleanup record: `removeHostRecords` of M0-S3-T09 deletes them.

### M3-S12-T13 Add the demonstrations of the sprint and of M3

- Size: medium
- Depends on: M3-S12-T12
- Implements: none
- Read: docs/build/conventions.md sections 7 and 8; docs/build/roadmap.md section "M3 agent", the exit demonstration
- Files: create `scripts/dev/demo-m3-s12.ts`; create `scripts/demo/m3.sh`
- Gives:
  - `scripts/dev/demo-m3-s12.ts`: `bun scripts/dev/demo-m3-s12.ts`
  - `scripts/demo/m3.sh`: `sh scripts/demo/m3.sh [<test target>]`
- Uses:
  - `parseTestTargets` in `src/testing/e2e-target.ts`: `parseTestTargets(text: string | undefined): Outcome<TestTarget[], "not_valid">` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `mindhead rm` in `src/cli/commands/remove.ts`: `mindhead rm <workspace> [--force]` (M3-S2-T11)
  - `mindhead removed` in `src/cli/commands/removed.ts`: `mindhead removed` (M3-S11-T12c)
  - `mindhead project rm` in `src/cli/commands/project.ts`: `mindhead project rm <project> [--agents]` (M3-S12-T09c)
  - `mindhead new` in `src/cli/commands/workspaces.ts`: `mindhead new "<task>" [--project <name>] [--host <name>] [--harness <name>] [--model <name>] [--name <name>] [--base <branch>]` (M3-S2-T08b)
  - `mindhead status` in `src/cli/commands/status.ts`: `mindhead status [--json]` (M3-S2-T02)

**Goal.** One script shows the removals of this sprint, and `sh scripts/demo/m3.sh` does the exit demonstration of M3 on the local host.

**Steps**
1. In `demo-m3-s12.ts`, start the first workspace with `startScriptedWorkspace`. Do these six steps: remove a workspace with a commit; run `mindhead rm` for one with an unreadable file, which stays; run it with `--force` and `y`; run `mindhead removed`; run `mindhead project rm <project> --agents`; print the engine lists of containers, volumes and networks, which are empty.
2. Create `scripts/demo/m3.sh` with the steps 1 to 6 of the exit demonstration in `roadmap.md`. It uses the `mindhead` command, `git` and the engine program.
3. The first argument of `m3.sh` is a test target of the form of conventions.md section 6.4. The default is `podman@local`. Each other target prints `target not supported before M3-S13` and exits with 2.
4. Each command that asks gets its answer through `bun src/testing/run-with-answer.ts y -- <command>`, because a command without a terminal ends with the code 3 (CLI-53). The script makes a temporary `MINDHEAD_HOME` and a bare repository as the origin, and selects the scripted harness by the test configuration.
5. After step 6, the script examines that the origin has the commit `hi`, that the answer of `mindhead rm` names a reference with `refs/mindhead/`, and that the engine lists no object of the workspace. Then it prints the text of the manual step 7.
6. The script prints `STEP <n> OK: <text>` for each step and `M3 DEMO PASSED` as the last line. A `trap` ends the server and removes the engine objects of the demonstration, also after a failure.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s12.ts
sh scripts/demo/m3.sh podman@local; echo "exit $?"
bun run check
```

Expected: the last line `M3-S12 DEMO PASSED`; `STEP 1 OK` to `STEP 6 OK`, `M3 DEMO PASSED` and `exit 0`; exit code 0.

**Done when**
- [ ] `podman ps -a --filter label=mindhead.managed=1` lists no container of the demonstration after each script.
- [ ] `m3.sh` runs with `sh` and has no `bash` syntax.

**Common mistakes.** Do not wait with a fixed `sleep` for the agent. Ask `mindhead status --json` again until the state is `idle`, with a maximum of 120 seconds.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| SNP-20 | The window shows the failure or all omitted items before it asks for the loss confirmation. | M4-S12 |
| SNP-53 | The window shows the ignored files before a removal. | M4-S12 |
| SNP-54 | The window shows the size of each other volume before a removal. | M4-S12 |
| PRJ-59 | The window lists the mirrors of removed projects. | M4-S12 |
| SNP-21 | An agent request with a loss confirmation is refused at the agent command. The controller function refuses it now. | M5-S12 |
| PRJ-42 | A real orchestrator with open tasks is removed first and starts nothing. A record with the role shows it now. | M5-S12 |
| PRJ-46 | The permission for a real serial device goes away with the project. A record in the store shows it now. | M6-S8b |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S12
sh scripts/demo/m3.sh podman@local
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`; `m3.sh` prints `M3 DEMO PASSED`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s12.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 2 shows the unreadable file and the option `--force`, and the workspace stays. Step 6 shows three empty lists. The last line is `M3-S12 DEMO PASSED`.
