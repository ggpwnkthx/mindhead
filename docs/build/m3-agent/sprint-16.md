# M3-S16 Carried parts of agents, git and removal

Milestone: M3 agent
Sprint: M3-S16
Depends on: M3-S15
Requirements: none
Specifications: none
Tasks: 21
New dependencies: none

## Goal

Show the parts of earlier requirements that the full sprints M3-S5 to M3-S13 could not take.
This sprint implements no new requirement. `python3 docs/build/tools/plan.py carried` lists the rows that it takes (`-> M3-S16`).

## Prerequisites

```sh
bun run check
python3 docs/build/tools/plan.py carried | grep -c -- '-> M3-S16 '
```

Expected: exit code 0; `50`.

## Deliveries

- D1: Each row of the Carried tables that names this sprint has a card here, with a test whose name starts with the requirement (M3-S16-T01, M3-S16-T02, M3-S16-T03, M3-S16-T04, M3-S16-T05, M3-S16-T05b, M3-S16-T06, M3-S16-T07, M3-S16-T07b, M3-S16-T08, M3-S16-T08b, M3-S16-T09, M3-S16-T10, M3-S16-T10b, M3-S16-T11, M3-S16-T11b, M3-S16-T12, M3-S16-T12b, M3-S16-T12c, M3-S16-T12d).
- D2: Each end-to-end test of this sprint passes on the three test targets (M3-S16-T03, M3-S16-T07b, M3-S16-T08, M3-S16-T08b, M3-S16-T09, M3-S16-T10, M3-S16-T10b, M3-S16-T11b, M3-S16-T12, M3-S16-T12b, M3-S16-T12c, M3-S16-T12d).
- D3: `sh scripts/demo/m3.sh` still passes with each of the three test targets (M3-S16-T13).

## Tasks

### M3-S16-T01 Show the sequence and the limits of a removal

- Size: medium
- Depends on: none
- Implements: none
- Secondary: ENG-2, ENG-20, LFC-3, LFC-27
- Read: docs/specs/workspaces/lifecycle.md table 3 rows T14 to T16; docs/specs/hosts/engine-results.md section 4 "What a command gives back"
- Files: create `src/controller/lifecycle/removal/removal-order.test.ts`; change `src/controller/lifecycle/removal/remove-workspace.ts`
- Gives: none
- Uses:
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>` (M3-S12-T01b)
  - `readRemovalEffect` in `src/controller/lifecycle/removal/removal-effect.ts`: `readRemovalEffect(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<{ effect: RemovalEffect; id: string; snapshot: RemovalFacts["snapshot"]; saved: SavedWork | null }, "not_found" | "not_owner">>` (M3-S12-T03)
  - `continueRemoval` in `src/controller/lifecycle/removal/continue-removal.ts`: `continueRemoval(deps: SnapshotDeps, workspaceId: string): Promise<Outcome<true, WorkspaceRemovalRefusal>>` (M3-S12-T07)
  - `forgetWorkspacesOfLostHost` in `src/controller/hosts/lost-host.ts`: `forgetWorkspacesOfLostHost(deps: LifecycleDeps, hostId: string, command: { by: ActionCaller; effect: string }, operationId: string): Promise<Outcome<Removal[], "not_offline" | "person_only" | "not_found" | "not_saved" | "effect_changed">>` (M3-S13-T10)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `lostHostEffect` in `src/controller/hosts/lost-host.ts`: `lostHostEffect(deps: LifecycleDeps, hostId: string): Promise<Outcome<{ effect: RemovalEffect; id: string }, "not_found" | "not_offline">>` (M3-S13-T10)
  - `reconcileHost` in `src/controller/lifecycle/reconcile.ts`: `reconcileHost(deps: LifecycleDeps, hostId: string, containers: readonly ContainerData[], continueRemoval: ContinueRemoval): Promise<void>` (M2-S8-T05)
  - `openHostEngine` in `src/controller/containers/host-engine.ts`: `openHostEngine(access: EngineAccess, facts: HostEngineFacts): HostEngine` (M2-S1-T01)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)

**Goal.** Tests on the lifecycle bench show that a removal stores its state first, uses the two time limits, keeps the record after an error, and continues in a new controller.

**Steps**
1. Write the tests of the table. Each test makes a workspace in `running` with `makeLifecycleBench`, with the dependencies of `makeSnapshotDeps`. A removal has the command `{ by: { kind: "person" }, effect }` with the `id` of `readRemovalEffect`.
2. For LFC-3, hold the first command of the removal that changes an object with `engine.hold` of the bench. Then call `restartController()`, which opens the store again. The held call never gets an answer.
3. For ENG-2, use `openHostEngine` with a `makeFakeEngine` that never answers and the `TestClock`, and send each different command of `commands()` of the bench to it, a read with `read` and a change with `change`. A command that reads is `version`, a list or an `inspect`. A command that changes is a creation, a start, a stop or a removal of an object.
4. For ENG-20, let `engine.answer` give a `failure` for `volume rm`. Then make the host `offline` as "src/controller/hosts/lost-host.test.ts" does it, and call `forgetWorkspacesOfLostHost` with the `id` of `lostHostEffect`.
5. If a test fails, correct `remove-workspace.ts` only. Do not change a limit and do not change the bench. If a different file must change, stop and write a question.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-3: the store has removing before the first engine command` | `src/controller/lifecycle/removal/removal-order.test.ts` | At the hold of step 2, and after `restartController()`, the stored state of the workspace is `removing`. |
| `LFC-27: a new controller continues an incomplete removal` | same | After the same `restartController()`, call `reconcileHost` with the container list and a function that calls `continueRemoval` with `makeSnapshotDeps`. The workspace record is absent, the removal record is there, and the test sent no command of a person. |
| `ENG-2: a start and a removal use the two limits` | same | For `startWorkspace` and `removeWorkspace` of one workspace, each command that reads gives `unknown` at 60000 ms, and each one that changes at 120000 ms, and not 1 ms earlier. The list has at least one `volume rm`. |
| `ENG-20: an error of the engine keeps the record` | same | `volume rm` answers with an error. After a removal, and after a second one with `loss: true`, the workspace record is in the store. |
| `ENG-20: a confirmed host loss ends the record` | same | After the state `offline`, `forgetWorkspacesOfLostHost` gives `success`, the workspace record is absent, and its removal record has `hostLost: true`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/removal-order.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test of the file waits for a real time limit: all use the clock of the bench.

**Common mistakes.** A command of the bench that is neither a read nor a change is a failure of the test, not a command to leave out.

### M3-S16-T02 Refuse removals that must change nothing

- Size: medium
- Depends on: M3-S16-T01
- Implements: none
- Secondary: DAT-23, DAT-38, LFC-51, STO-33
- Read: docs/specs/controller/store.md section 4 "Ownership"; docs/specs/interfaces/data-model.md section 4 "Engine labels" and requirement DAT-38
- Files: create `src/controller/lifecycle/removal/removal-refusals.test.ts`; change `src/controller/lifecycle/removal/delete-objects.ts`
- Gives: none
- Uses:
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>` (M3-S12-T01b)
  - `readRemovalEffect` in `src/controller/lifecycle/removal/removal-effect.ts`: `readRemovalEffect(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<{ effect: RemovalEffect; id: string; snapshot: RemovalFacts["snapshot"]; saved: SavedWork | null }, "not_found" | "not_owner">>` (M3-S12-T03)
  - `takeOver` in `src/controller/store/takeover.ts`: `takeOver(deps: LifecycleDeps, command: TakeoverCommand): Promise<Outcome<{ earlierOwner: string | null }, "owner_changed" | "not_adopted" | "no_workspace">>` (M2-S9-T06)
  - `deleteRemoval` in `src/controller/snapshot/saved-work-list.ts`: `deleteRemoval(deps: LifecycleDeps, workspaceId: string, options: { work: boolean; loss: boolean }, caller: ActionCaller): Promise<Outcome<true, "person_only" | "not_found" | "loss_not_confirmed" | "not_saved" | "git_refused">>` (M3-S11-T12)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string } | { kind: "orchestrator"; workspaceId: string } | { kind: "automatic"; name: string }` (M3-S11-T11)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)

**Goal.** A removal by a controller that is not the owner, of an object with a different label, or of saved work without a loss confirmation deletes nothing.

**Steps**
1. Write the tests of the table with `makeLifecycleBench`. A removal has the dependencies of `makeSnapshotDeps`, the command `{ by: { kind: "person" }, effect }` and the `id` of `readRemovalEffect`. For STO-33 and LFC-51, make two benches. The workspace of the first one is adopted in the second one, as in M2-S9-T06: `engine.answer` gives its containers and its ownership.
2. For DAT-23, let `engine.answer` give the inspect answer of the workspace volume with a different label `mindhead.project`.
3. In `delete-objects.ts`, the failure for a different label has the message `<object> has a different label: <label>. Mindhead did not remove it.` and the next step `Examine the object with the engine. Then remove the workspace again.` Return it one time, also if two objects have a different label: name each of them.
4. For DAT-38, make a mirror with a reference below "refs/mindhead/<id>/" and its removal record. Call `deleteRemoval` with the caller `{ kind: "person" }`. The server method compares the effect before it calls this function.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-33: a controller that is not the owner removes nothing` | `src/controller/lifecycle/removal/removal-refusals.test.ts` | `removeWorkspace` of the second controller gives `failure`. `commands()` of the second bench has no command that changes an object, and its workspace record is the same. |
| `LFC-51: a removal after a takeover makes a snapshot` | same | After `takeOver` gives `success`, `removeWorkspace` of the second controller sends one request `repo.snapshot` to the test supervisor before the first `volume rm`. |
| `DAT-23: a volume with a different label gives one message` | same | The result of the removal is a `failure` whose message contains the name of the volume and `mindhead.project`, with a next step that is not empty. `commands()` has no `volume rm` for it, and `present()` of the problems has at most 1 entry for this workspace. |
| `DAT-38: saved work goes away only with a loss confirmation` | same | `deleteRemoval` with `work: true, loss: false` gives `failure`, and the reference is in the mirror. With `loss: true`, the reference is absent. |
| `DAT-38: a deletion without work keeps the reference` | same | `deleteRemoval` with `work: false` deletes the record, and `git for-each-ref` still prints the reference. |

**Acceptance**

```sh
bun test src/controller/lifecycle/removal/removal-refusals.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test reads the text of an error to decide if an object is there: it reads `commands()` of the bench.

### M3-S16-T03 Show a real removal in the command line

- Size: medium
- Depends on: M3-S16-T01
- Implements: none
- Secondary: CLI-19, CLI-54, CLI-55, SNP-26
- Read: docs/specs/interfaces/command-line.md section 4 "Confirmation and force"; docs/specs/workspaces/snapshot.md section 4.7
- Files: create `tests/e2e/rm-output.test.ts`; change `src/cli/commands/remove.ts`; change `src/cli/commands/remove.test.ts`
- Gives: none
- Uses:
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `OmittedItem` in `src/shared/effect.ts`: `type OmittedItem = { path: string; type: string; size?: number; cause: string }` (M3-S2-T09)

**Goal.** With a real engine, `mindhead rm` prints where the saved work is or what the person loses, and a loss is only possible with `--force` and a `y`.

**Steps**
1. Write the tests in `forEachTarget("rm output", ...)`. Start each workspace with `startScriptedWorkspace` and the prompt `$ echo kept > kept.txt`.
2. Make an omitted item with the prompt line `$ echo x > closed.txt && chmod 000 closed.txt`. Make a failed snapshot with the prompt line `$ mv .git/objects .git/away`.
3. Take the mirror path and the git reference only from the output of the command, with the patterns `^Mirror: (.+)$` and `^Saved work: (.+)$`. M3-S2-T11 prints the two in one line: change `remove.ts` to the lines `Mirror: <path>` and `Saved work: <reference>`, and correct the expected texts of `remove.test.ts`.
4. If the removal record has omitted items, `remove.ts` prints `Not saved: <path>: <cause>` for each one after these two lines, in the place of `lost: <path>`. For a removal without saved work it prints `Nothing was saved: <failure>` in their place.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-19 SNP-26: the printed path and reference give the file` | `tests/e2e/rm-output.test.ts` | After `rm` with the answer `y`, `git -C <mirror> show <reference>snapshot:kept.txt` through `runProgram` prints `kept`. The engine has no container of the workspace. |
| `CLI-55: an omitted item keeps the workspace` | same | `runCli(["rm", workspace.name], { home: target.home })` for the workspace with `closed.txt` has `exitCode` 1. The output contains `closed.txt` and `--force`, and the main container still runs. |
| `CLI-54: a failed snapshot is shown before the question` | same | `runWithAnswer` with `rm <name> --force` and the answer `y`: the `output` has the failure of the snapshot before `[y/N]`. Afterwards the workspace is absent from `ls`. |
| `CLI-54 CLI-19: the confirmed loss is in the record and in the output` | same | After the same command, `output` contains `Nothing was saved: `, and the object of `mindhead removed --json` has `lossConfirmed: true`. |
| `SNP-26: the omitted items of a confirmed removal are printed` | same | `rm --force` with `y` for the workspace with `closed.txt` prints `Not saved: closed.txt: ` with a cause that is not empty. |

**Acceptance**

```sh
bun test tests/e2e/rm-output.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test takes a path from the store or from the controller object.

**Common mistakes.** `$ chmod 000` has no effect for the user root. The agent has the user 59000, thus the supervisor of the same user cannot read the file.

### M3-S16-T04 Watch a slow and a silent snapshot

- Size: medium
- Depends on: none
- Implements: none
- Secondary: LNK-41, LNK-42
- Read: docs/specs/interfaces/link-messages.md section 4 "A snapshot with much data"
- Files: change `src/supervisor/snapshot/snapshot-request.ts`; create `src/supervisor/snapshot/slow-snapshot.test.ts`; create `src/controller/snapshot/silent-snapshot.test.ts`
- Gives: none
- Uses:
  - `SnapshotProgress` in `src/supervisor/snapshot-progress.ts`: `class SnapshotProgress { constructor(clock: Clock, events: StateEvents, operation: string); examined(bytes: number): void; saved(bytes: number): void; finish(result: SnapshotResult): void }` (M2-S6-T13)
  - `takeSnapshot` in `src/supervisor/snapshot/snapshot.ts`: `takeSnapshot(repo: string, options?: SnapshotOptions): Promise<SnapshotReport>` (M3-S11-T01)
  - `saveRunningWork` in `src/controller/snapshot/save-work.ts`: `saveRunningWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed">>` (M3-S11-T02c)
  - `removeWorkspace` in `src/controller/lifecycle/removal/remove-workspace.ts`: `removeWorkspace(deps: SnapshotDeps, workspaceId: string, command: RemovalCommand, operationId: string): Promise<Outcome<Removal, WorkspaceRemovalRefusal>>` (M3-S12-T01b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)

**Goal.** A snapshot with much Git LFS data sends its progress every 30 seconds, and a snapshot that stops for 3 minutes deletes no volume.

**Steps**
1. In `snapshot-request.ts`, keep the one `SnapshotProgress` of each request `repo.snapshot` (M3-S11-T04). Make sure that `examined` and `saved` get the number of bytes after each file. Add no second timer for this event.
2. Give the function that reads the data of a Git LFS file as a parameter with the product function as its default, so that a test can make it slow. It gives its bytes in pieces of at most 8388608 bytes, and each piece counts as progress.
3. In the supervisor test, make a repository with 40 Git LFS files of 1024 bytes. The slow reader advances the `TestClock` by 30000 ms for each file: the snapshot takes 20 minutes of this clock.
4. In the controller test, the test supervisor sends `snapshot` events with the same number of bytes every 30 seconds of the clock of the bench. The functions get the dependencies of `makeSnapshotDeps`, and the removal has the command `{ by: { kind: "person" } }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-41: a snapshot of 20 minutes sends its progress` | `src/supervisor/snapshot/slow-snapshot.test.ts` | At least 40 events `snapshot` go out, no two of them are more than 30000 ms apart, and the last one has the result with `ok: true` and `complete: true`. |
| `LNK-41: the number of bytes increases with each file` | same | The values of `bytesSaved` or `examined` in the events never decrease, and the last one is at least 40960. |
| `LNK-42: three minutes without progress are a failed snapshot` | `src/controller/snapshot/silent-snapshot.test.ts` | `saveRunningWork` is open at 179999 ms and gives `failure` with `snapshot_failed` at 180000 ms. |
| `LNK-42: a removal with a silent snapshot deletes no volume` | same | `removeWorkspace` without `loss` gives `failure` at 180000 ms. The test engine got no `volume rm`, and the workspace record stays. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/slow-snapshot.test.ts src/controller/snapshot/silent-snapshot.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test writes more than 1 megabyte or waits for a real minute.

**Out of scope.** The procedure with 10 GB of real data: the clock and the slow reader take its place.

### M3-S16-T05 Write one table of the snapshot procedures

- Size: medium
- Depends on: none
- Implements: none
- Secondary: SNP-31
- Read: docs/specs/workspaces/snapshot.md section 6, rows SNP-2 to SNP-10, SNP-12 and SNP-13
- Files: create `src/testing/snapshot-procedures.ts`; create `src/supervisor/snapshot/procedures.test.ts`
- Gives:
  - `SnapshotProcedure` in `src/testing/snapshot-procedures.ts`: `type SnapshotProcedure = { requirement: string; prepare(repo: string): Promise<void>; check(repo: string, saved: SavedTrees): Promise<string[]> }`
  - `SavedTrees` in `src/testing/snapshot-procedures.ts`: `type SavedTrees = { result: "complete" | "incomplete" | "failed"; work: string | null; index: string | null; omitted: OmittedItem[]; ignored: { paths: string[]; bytes: number } }`
  - `SNAPSHOT_PROCEDURES` in `src/testing/snapshot-procedures.ts`: `const SNAPSHOT_PROCEDURES: SnapshotProcedure[]`
- Uses:
  - `takeSnapshot` in `src/supervisor/snapshot/snapshot.ts`: `takeSnapshot(repo: string, options?: SnapshotOptions): Promise<SnapshotReport>` (M3-S11-T01)
  - `takeCheckpoint` in `src/supervisor/snapshot/checkpoint.ts`: `takeCheckpoint(repository: string, clock: Clock, why: CheckpointCause, options?: { label?: string; prompt?: string }): Promise<Outcome<CheckpointResult, "git_failed">>` (M3-S10-T09b)
  - `OmittedItem` in `src/shared/effect.ts`: `type OmittedItem = { path: string; type: string; size?: number; cause: string }` (M3-S2-T09)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** One table has the procedures of the requirements, and each one runs for a snapshot and for a checkpoint with the same check.

**Steps**
1. In `snapshot-procedures.ts`, export the two types and `SNAPSHOT_PROCEDURES`. `prepare` changes a new repository with two commits. `check` returns a text for each fault, and an empty list if there is none. It reads the saved trees with `git ls-tree` and `git show`, never the working tree alone.
2. Add the entries for SNP-2 (change, rename, delete), SNP-3 (new files in new directories), SNP-4 (staged and unstaged version), SNP-5 (same size and same time as the index) and SNP-6 (checksums of the branches, the index and all files before and after).
3. Add the entries for SNP-7 (one unreadable file gives `incomplete`), SNP-8 (each omitted item has a path and a cause), SNP-9 (a new file adjacent to an unreadable one is saved), SNP-12 (a nested repository with one commit) and SNP-13 (an unreadable file and an unreadable directory).
4. In the test, run each entry two times in a new repository: through `takeSnapshot`, and through `takeCheckpoint(repo, clock, "hand")`. Two small functions of the test make `SavedTrees` from the two results.
5. Name the failed entry in the failure of the test: the expected value is an empty list of texts in the form `<requirement>: <fault>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-31: a snapshot passes each procedure of the table` | `src/supervisor/snapshot/procedures.test.ts` | For all entries, the joined list of `check` after `takeSnapshot` is `[]`. |
| `SNP-31: a checkpoint passes each procedure of the table` | same | For all entries, the joined list of `check` after `takeCheckpoint` is `[]`. |
| `SNP-31: the table finds a fault` | same | For each entry, `check` gets `SavedTrees` with the trees of the first commit, `result: "complete"` and empty lists. Each entry other than SNP-6 returns at least 1 text. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/procedures.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each entry has exactly one requirement, and no requirement is there two times.

**Out of scope.** The procedures for SNP-10, SNP-14, SNP-15 and SNP-38 (M3-S16-T05b).

### M3-S16-T05b Complete the table of the snapshot procedures

- Size: medium
- Depends on: M3-S16-T05
- Implements: none
- Secondary: SNP-31
- Read: docs/specs/workspaces/snapshot.md section 6, rows SNP-10, SNP-14, SNP-15 and SNP-38
- Files: change `src/testing/snapshot-procedures.ts`; change `src/supervisor/snapshot/procedures.test.ts`; change `src/supervisor/snapshot/checkpoint.ts`
- Gives: none
- Uses:
  - `SnapshotProcedure` in `src/testing/snapshot-procedures.ts`: `type SnapshotProcedure = { requirement: string; prepare(repo: string): Promise<void>; check(repo: string, saved: SavedTrees): Promise<string[]> }` (M3-S16-T05)
  - `SavedTrees` in `src/testing/snapshot-procedures.ts`: `type SavedTrees = { result: "complete" | "incomplete" | "failed"; work: string | null; index: string | null; omitted: OmittedItem[]; ignored: { paths: string[]; bytes: number } }` (M3-S16-T05)
  - `SNAPSHOT_PROCEDURES` in `src/testing/snapshot-procedures.ts`: `const SNAPSHOT_PROCEDURES: SnapshotProcedure[]` (M3-S16-T05)
  - `takeSnapshot` in `src/supervisor/snapshot/snapshot.ts`: `takeSnapshot(repo: string, options?: SnapshotOptions): Promise<SnapshotReport>` (M3-S11-T01)
  - `takeCheckpoint` in `src/supervisor/snapshot/checkpoint.ts`: `takeCheckpoint(repository: string, clock: Clock, why: CheckpointCause, options?: { label?: string; prompt?: string }): Promise<Outcome<CheckpointResult, "git_failed">>` (M3-S10-T09b)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** The table has each requirement that SNP-31 names for a checkpoint, also those about failed git commands, large files and programs of the repository.

**Steps**
1. Add the entry for SNP-14: a file of exactly the large-file limit is saved, and one that is one byte larger is an omitted item with its size. Make the two files with `truncate`, so that they use no space on the disk.
2. Add the entry for SNP-15: ignored files with 3000 bytes in total are in `ignored` with this size, and are not in `omitted`. Add the entry for SNP-38: a hook, a file monitor and a filter that write a marker file; the marker is absent, and the tree has the bytes of the disk.
3. Add a test for SNP-10 outside the table, because it needs many runs: a program `git` first in `PATH` fails at command number n, for each n up to the number of commands of a good run.
4. `completeness`, `omitted` and `ignored` of the result of `takeCheckpoint` are the fields of `SavedTrees`. If a procedure fails only for the checkpoint, correct `checkpoint.ts` with the functions that the snapshot uses. Write no second comparison with the disk.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-31: the table has each requirement of the list` | `src/supervisor/snapshot/procedures.test.ts` | The set of `requirement` is SNP-2 to SNP-9, SNP-12 to SNP-15 and SNP-38. |
| `SNP-31: a failed git command never reads as no changes` | same | For each n and for the two functions, the result is a `failure`, an `unknown`, a report with `failed` or `incomplete`, or one with the changed file in its tree. No result has the tree of the last commit with `complete`. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/procedures.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The rows of M3-S16-T05 pass with all entries.
- [ ] `checkpoint.ts` and `snapshot.ts` use the same comparison.

**Common mistakes.** The count of `bun test` does not change with a new entry of the table: the entries run in the same tests.

### M3-S16-T06 Give not known for a remote object without an answer

- Size: medium
- Depends on: none
- Implements: none
- Secondary: ENG-32, ENG-35
- Read: docs/specs/hosts/engine-results.md section 4 "The three results"; docs/specs/hosts/transport.md requirement TRN-51
- Files: create `src/controller/engine-results/no-answer.test.ts`
- Gives: none
- Uses:
  - `WaitQueue` in `src/controller/transport/wait-queue.ts`: `class WaitQueue { constructor(limit: number, waitLimitMs: number, clock: Clock); run<T>(work: () => Promise<Outcome<T>>, signal?: AbortSignal): Promise<Outcome<T>> }` (M3-S13-T06)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `findOpenPullRequest` in `src/controller/git-flow/pull-request.ts`: `findOpenPullRequest(controller: Controller, host: GitHost, branch: string): Promise<Outcome<Found<PullRequest>, "refused" | "auth">>` (M3-S10-T01)
  - `startGitHostServer` in `src/testing/git-host-server.ts`: `startGitHostServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitHostServer>` (M3-S10-T01)
  - `readNewestVersion` in `src/controller/harnesses/registry-query.ts`: `readNewestVersion(registry: string, packageName: string, clock: Clock): Promise<Outcome<PackageVersion, RegistryRefusal>>` (M3-S6-T03)
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` (M3-S6-T02)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A collected command at its wait limit, a git host without an answer and a package registry without an answer each give the result not known.

**Steps**
1. Write the tests of the table. The git host is `startGitHostServer`, and the registry is `startRegistryServer`; each one gives no answer. Call `findOpenPullRequest` with a value `GitHost` whose `api` is the address of the server and `/api/v3`, and use `answer(<path>, "hang")` of the server. The limits run on a `TestClock`.
2. For an answer that has no end, make a server with `Bun.serve` on `127.0.0.1` in the test. It sends the status 200 and the text `{"a":`, and then closes the connection.
3. For ENG-32, start 8 collected commands to one remote host with the program `ssh` of `makeFakeSsh` that never answers, and advance the clock by 30000 ms.
4. This card changes no product code: `WaitQueue` already gives `unknown` after its wait limit (M3-S13-T06). If a test fails, write a question into `docs/build/questions.md` with the output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-32: a collected command at its wait limit is not known` | `src/controller/engine-results/no-answer.test.ts` | Command 8 is open at 29999 ms, and gives `unknown` at 30000 ms. The log of the program `ssh` has 7 entries, also after command 1 ends. |
| `ENG-35: a git host without an answer is not known` | same | `findOpenPullRequest` against the mode `hang` gives `unknown` at the limit of 30000 ms, and not `found: false`. |
| `ENG-35: a git host with an answer that has no end is not known` | same | `findOpenPullRequest` against the server of step 2 gives `unknown`. |
| `ENG-35: a package registry without an answer is not known` | same | `readNewestVersion` against the mode `hang` gives `unknown`, and against the server of step 2 it also gives `unknown`. |

**Acceptance**

```sh
bun test src/controller/engine-results/no-answer.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code reads a result that is not known as an absent object.

### M3-S16-T07 Search files for known secret texts

- Size: small
- Depends on: none
- Implements: none
- Secondary: DAT-17
- Read: docs/specs/interfaces/data-model.md requirement DAT-17 and table 9
- Files: create `src/testing/known-texts.ts`; create `src/testing/known-texts.test.ts`; create `src/controller/data-model/known-texts.test.ts`
- Gives:
  - `KnownTexts` in `src/testing/known-texts.ts`: `type KnownTexts = { login: string; key: string; secret: string }`
  - `makeKnownTexts` in `src/testing/known-texts.ts`: `makeKnownTexts(): KnownTexts`
  - `findKnownTexts` in `src/testing/known-texts.ts`: `findKnownTexts(source: string | ReadableStream<Uint8Array>, texts: KnownTexts): Promise<Outcome<string[], "not_readable">>`
- Uses:
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `openSecrets` in `src/controller/projects/secrets.ts`: `openSecrets(controller: Controller): Secrets` (M3-S8-T06)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** One test helper finds a known login, key or secret in a directory or in a stream, and shows that the store and its copies have none.

**Steps**
1. In `known-texts.ts`, export the three names. `makeKnownTexts` gives three different random texts of 40 characters `a-z0-9`.
2. `findKnownTexts` reads each regular file below a directory, or one stream, in pieces. It searches for each text, for its `base64` form and for its form in a URL. It keeps the last 128 bytes of a piece, so that it finds a text at a border. The result has one entry `<place>: login`, `key` or `secret` for each hit.
3. A file that cannot be read gives `failure`, never an empty list.
4. In the store test, start a controller with `startTestController`. Save the login with `save` of `controller.credentials` as the `accessToken`, the key with `keys.set`, and the secret with `openSecrets(controller).set` for the scope `*` and the caller `{ kind: "person" }`. Make a copy of the store as a migration does it. Search the state directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DAT-17: a text at the border of two pieces is found` | `src/testing/known-texts.test.ts` | A stream whose first piece ends in the middle of the key gives one entry that ends with `: key`. The `base64` form of the login in a file gives one entry that ends with `: login`. |
| `DAT-17: a file that cannot be read is not an empty result` | same | A file with the mode 0000 gives `failure` with `not_readable`. |
| `DAT-17: the store and its copies have no login, key or secret` | `src/controller/data-model/known-texts.test.ts` | `findKnownTexts` for the state directory gives an empty list. The directory has the store file, its `-wal` file or none, and one copy. |
| `DAT-17: the search finds the texts in their own files` | same | `findKnownTexts` for the configuration directory gives an entry for `login`, one for `key` and one for `secret`. |

**Acceptance**

```sh
bun test src/testing/known-texts.test.ts src/controller/data-model/known-texts.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The helper prints no known text in a failure of a test: it prints its kind.

### M3-S16-T07b Search images and labels for known texts

- Size: medium
- Depends on: M3-S16-T07
- Implements: none
- Secondary: DAT-22, IMG-5, IMG-6
- Read: docs/specs/hosts/images.md section 4.1; docs/specs/interfaces/data-model.md section 4 "Engine labels"
- Files: create `tests/e2e/known-texts.test.ts`
- Gives: none
- Uses:
  - `findKnownTexts` in `src/testing/known-texts.ts`: `findKnownTexts(source: string | ReadableStream<Uint8Array>, texts: KnownTexts): Promise<Outcome<string[], "not_readable">>` (M3-S16-T07)
  - `makeKnownTexts` in `src/testing/known-texts.ts`: `makeKnownTexts(): KnownTexts` (M3-S16-T07)
  - `KnownTexts` in `src/testing/known-texts.ts`: `type KnownTexts = { login: string; key: string; secret: string }` (M3-S16-T07)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `openSecrets` in `src/controller/projects/secrets.ts`: `openSecrets(controller: Controller): Secrets` (M3-S8-T06)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** No image, no image history and no label of a workspace has a login, a key or a secret of a project.

**Steps**
1. In `forEachTarget("known texts", ...)`, make the three texts before the first image build. Call `serveTarget`. Save the login and the key with `controller.credentials`, and set the secret with `openSecrets` for the scope `*`. Set a new value for `baseImage` with the same image under a second name, so that the engine makes all images again.
2. Start one workspace with `startScriptedWorkspace`. Get the names of the base, the helper, the harness and the workspace image from the containers and the build record.
3. For each image, search the output of `image inspect`, of `history --no-trunc` and the archive of `save` as a stream with `findKnownTexts`. Use the engine program of the target.
4. For the labels, search the output of `inspect` for each container, volume and network with the label of this workspace, reduced to the field with the labels.
5. If a test fails, do not change it. Find the build argument, the file or the label with the text, and write a question with its place.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-5: no file of an image has a known text` | `tests/e2e/known-texts.test.ts` | `findKnownTexts` for the archive of each of the four images gives an empty list. The archive of each image has more than 1000000 bytes. |
| `IMG-6: no label, argument or history of an image has a known text` | same | The search of `image inspect` and `history` of the four images gives an empty list. |
| `DAT-22: no label of a workspace has a known text` | same | The search of the labels gives an empty list, and the number of the examined objects is at least 4. |

**Acceptance**

```sh
bun test tests/e2e/known-texts.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test shows that the engine built the images in this run: the build record has four new names.

### M3-S16-T08 Examine the image with the harness

- Size: medium
- Depends on: none
- Implements: none
- Secondary: IMG-2, IMG-16, TST-51
- Read: docs/specs/hosts/images.md sections 4.1 and 4.2; docs/specs/quality/testing.md section 4 "Downloads of the image builds"
- Files: create `tests/e2e/harness-image-content.test.ts`; create `src/controller/images/harness-downloads.test.ts`
- Gives: none
- Uses:
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` (M3-S6-T02)
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)
  - `selectVersion` in `src/controller/harnesses/version-selection.ts`: `selectVersion(deps: SelectionDeps, harness: KnownHarness, hostId: string): Promise<Outcome<SelectedVersion, "installation_failed" | "no_version" | "pin_failed">>` (M3-S6-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `harnessImageDefinition` in `src/controller/images/harness-image.ts`: `harnessImageDefinition(from: string, harness: HarnessPackage, settings: BuildSettings): ImageDefinition` (M3-S6-T05b)

**Goal.** The harness is below `/opt/mindhead`, comes only from the registry of the settings, and has an integrity check for each download.

**Steps**
1. In the end-to-end test, start `startRegistryServer`, publish the version `1.0.0` with `publishScriptedHarness`, and set `build.registry` to its address and `build.network` to `host`. Approve the version with an exception of a person, and build the image through `selectVersion`.
2. For IMG-2, list the files of the harness image and of its base image with `find / -xdev -type f`, run in a container of each one. Each file that only the harness image has must be below "/opt/mindhead".
3. For IMG-16, add the names `registry.npmjs.org` and `registry.yarnpkg.com` with the address 127.0.0.1 to the build with the option for a host entry of the engine. A download from the public registry thus fails.
4. In the unit test, read the texts of all files of `harnessImageDefinition`, thus the Containerfile and "install.sh". The rule is: an installation only with `npm ci` and the recorded lock file. If a file breaks the rule, change nothing and write a question with the line.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-2: the harness is below its directory` | `tests/e2e/harness-image-content.test.ts` | The list of the additional files has at least 1 entry, and each entry starts with `/opt/mindhead/`. |
| `IMG-16: the package comes only from the registry of the settings` | same | The build gives `success`. `requests` of the server has a path that ends with `.tgz`, and the output of the build does not contain `registry.npmjs.org`. |
| `TST-51: each download of the harness definition has an integrity check` | `src/controller/images/harness-downloads.test.ts` | The texts have no `curl`, no `wget` and no `npm install`. Each line that starts with `npm` has `ci`, and the lock file is a `COPY` of the build context. |
| `TST-51: a lock file without an integrity value builds no image` | same | A package of the version record whose lock text has one package without `integrity` gives a `failure`, and the test engine got no `build`. |

**Acceptance**

```sh
bun test tests/e2e/harness-image-content.test.ts src/controller/images/harness-downloads.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test uses no public server.

### M3-S16-T08b Keep the version of a harness and trust its test result

- Size: medium
- Depends on: M3-S16-T08
- Implements: none
- Secondary: AST-28, HRN-6
- Read: docs/specs/agents/harnesses.md section 4.3 with table 2; docs/specs/agents/agent-status.md requirement AST-28
- Files: change `src/controller/harnesses/start-agent.ts`; create `src/controller/harnesses/status-tested.test.ts`; create `tests/e2e/harness-update.test.ts`
- Gives:
  - `isStatusTested` in `src/controller/harnesses/start-agent.ts`: `isStatusTested(version: Found<HarnessVersionRecord>, harness: KnownHarness): boolean`
- Uses:
  - `startAgent` in `src/controller/harnesses/start-agent.ts`: `startAgent(controller: Controller, workspace: WorkspaceRecord, options?: { resume?: boolean; prompt?: string; model?: string; operation?: string }): Promise<Outcome<{ runId: string }, "harness-not-available" | "start-refused">>` (M3-S3-T09)
  - `buildStartCommand` in `src/controller/harnesses/start-command.ts`: `buildStartCommand(harness: KnownHarness, input: { prompt?: string; resume: boolean; model?: string }): { argv: string[]; env: Record<string, string>; typed?: string }` (M3-S3-T02c)
  - `BUILT_IN_HARNESSES` in `src/controller/harnesses/definitions.ts`: `const BUILT_IN_HARNESSES: BuiltInHarness[]` (M3-S3-T01)
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` (M3-S6-T02)
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `testVersion` in `src/controller/harnesses/harness-tests.ts`: `testVersion(deps: HarnessTestDeps, harness: KnownHarness, version: string): Promise<Outcome<HarnessTestResult[], "no_host" | "test_failed" | "absent">>` (M3-S6-T06)
  - `HarnessVersionRecord` in `src/shared/records/hosts.ts`: `type HarnessVersionRecord = { harness: string; version: string; integrity: string; publishedAt: number | null; firstFoundAt: number; state: VersionState; current: boolean; exception: boolean; tests: HarnessTestResult[]; lock?: string; approvedAt?: number; approvedFor?: ApprovedFor }` (M3-S6-T04)

**Goal.** A harness does not replace its own program, and a version without a successful status test never shows the state `idle`.

**Steps**
1. In `start-agent.ts`, move the rule of M3-S6-T11b for `statusTested` into the exported function `isStatusTested`. For a harness with a package, it is `true` only if the record of the version of this run has the test `status` with the result `ok`. An absent record, `fail`, `not_known` and an absent test give `false`.
2. For a harness without a package, keep the rule: `true` for `fixtures: "complete"`. Send the value as `statusTested` with the start of the agent.
3. In the end-to-end test for HRN-6, take the first entry of `BUILT_IN_HARNESSES` that has a package and complete fixtures. Serve its recorded package from `startRegistryServer`, and publish a copy with a higher version there.
4. Start this harness in a test container with the arguments and the environment of `buildStartCommand`, and with the test server as its package registry. Send one prompt, and let it run for 60 seconds of its own time. Then read the version and the SHA-256 of its program.
5. For AST-28, publish two versions of the scripted harness. Let `testVersion` with the test steps of the test give `ok` for the first one, and `fail` for the test `status` of the second one. Its record then has `exception: true`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-28: only a passed status test counts` | `src/controller/harnesses/status-tested.test.ts` | `isStatusTested` gives `true` for the result `ok`, and `false` for `fail`, for `not_known`, for a record without the test and for an absent record. |
| `AST-28: a version that failed never shows idle` | same | The start for the second version sends `statusTested: false`, and that for the first one sends `true`. The recorded link request shows the two values. |
| `HRN-6: a newer version in the registry changes no program` | `tests/e2e/harness-update.test.ts` | The version and the SHA-256 after step 4 are those from before the start. `requests` of the server has no path that ends with `.tgz` after the start. |

**Acceptance**

```sh
bun test src/controller/harnesses/status-tested.test.ts tests/e2e/harness-update.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test for HRN-6 sends no request to a public server and needs no login of a person.

**Common mistakes.** The harness answers the prompt with a failure of its model service, because the test has none. This is enough: the update function runs at the start and in the background.

### M3-S16-T09 Keep the images that a host can still need

- Size: medium
- Depends on: M3-S16-T08
- Implements: none
- Secondary: IMG-34, IMG-36
- Read: docs/specs/hosts/images.md sections 4.7 and 4.8; docs/specs/agents/harnesses.md requirement HRN-28
- Files: create `src/controller/images/keep-rules.ts`; create `src/controller/images/keep-rules.test.ts`; change `src/controller/lifecycle/start.ts`; change `src/controller/harnesses/version-selection.ts`; create `tests/e2e/kept-images.test.ts`
- Gives:
  - `makeKeepRules` in `src/controller/images/keep-rules.ts`: `makeKeepRules(controller: Controller, hostId: string): Outcome<KeepRules, "store_failed">`
  - `pruneHostImages` in `src/controller/images/keep-rules.ts`: `pruneHostImages(controller: Controller, hostId: string): Promise<Outcome<PruneResult, EngineRefusal | "store_failed">>`
  - `setLastGood` in `src/controller/images/keep-rules.ts`: `setLastGood(store: Store, hostId: string, harness: string, imageName: string): Promise<Outcome<true, "store_failed">>`
- Uses:
  - `pruneImages` in `src/controller/images/prune.ts`: `pruneImages(engine: EngineAccess, keep: KeepRules): Promise<Outcome<PruneResult, EngineRefusal>>` (M1-S4-T02)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` (M3-S6-T02)
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `keepRulesOf` in `src/controller/images/prune.ts`: `keepRulesOf(controller: Controller, hostId: string): KeepRules` (M3-S6-T11c)
  - `harnessOnHostKind` in `src/shared/records/hosts.ts`: `const harnessOnHostKind: RecordKind<HarnessOnHostRecord>` (M0-S3-T02)
  - `Controller.currentImages` in `src/controller/components/start-controller.ts`: `controller.currentImages(hostId: string, harnessId?: string): Known<CurrentImages>` (M3-S15-T07b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `selectVersion` in `src/controller/harnesses/version-selection.ts`: `selectVersion(deps: SelectionDeps, harness: KnownHarness, hostId: string): Promise<Outcome<SelectedVersion, "installation_failed" | "no_version" | "pin_failed">>` (M3-S6-T11)

**Goal.** A removal of old images keeps the last two versions of each harness and the image that started the last workspace.

**Steps**
1. In `keep-rules.ts`, export `setLastGood`. It writes the image name into the host version record of the harness (table 2 of Data model, row "Harness version on a host") of `harnessOnHostKind` as `lastGoodImage`. In `version-selection.ts`, `selectVersion` sets this field no longer: an image that only was built did not start a workspace (IMG-36). `lastGoodVersion` stays there.
2. Export `makeKeepRules`. It takes `lastGood` and `keptVersions` from `keepRulesOf`. `currentNames` has each name of `controller.currentImages(hostId, <harness>)` for each harness. Names that are not known give `failure`. An error of the store gives `failure`, and then no image goes away.
3. In `startWorkspace`, call `setLastGood(deps.store, ...)` when `running` is stored, with the workspace image of `lifecycle.images`. A start that ends in another state calls nothing.
4. Export `pruneHostImages`: it calls `makeKeepRules`, and only after a `success` calls `pruneImages` with these rules and the `access` of `hostOf`. Each product call of `pruneImages` uses it. M6-S4-T10 connects it to `mindhead prune`; until then only the tests call it.
5. In the end-to-end test, approve the versions 1.0.0, 1.1.0 and 1.2.0 one after the other, start one workspace with each of them, and remove the workspaces. Then publish 1.3.0 with a program that exits with 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-36: only a start that reaches running sets the image` | `src/controller/images/keep-rules.test.ts` | On the bench, a start to `running` with the image `a` sets `lastGood` to `a`. A later start with the image `b` that fails in the step `agent` leaves `a`. A successful one sets `b`. |
| `IMG-34: the rules have the versions of the harness` | same | With the current version 1.2.0 and the earlier one 1.1.0, `keptVersions` has these two for the harness. |
| `IMG-34: a store that fails keeps all images` | same | On `startTestController` with a closed store and a `makeFakeEngine`, `pruneHostImages` gives `failure` with `store_failed`, and `calls()` of the test engine has no `rmi`. |
| `IMG-34 IMG-36: a real host keeps two versions and the last good image` | `tests/e2e/kept-images.test.ts` | After `pruneHostImages`, the images of 1.1.0 and 1.2.0 are there and that of 1.0.0 is absent. After the failed start with 1.3.0 and a second `pruneHostImages`, the image of 1.2.0 is there. |

**Acceptance**

```sh
bun test src/controller/images/keep-rules.test.ts tests/e2e/kept-images.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `pruneHostImages` is the only product function that calls `pruneImages`.

### M3-S16-T10 Start no program of a repository at a publication

- Size: medium
- Depends on: none
- Implements: none
- Secondary: GIT-8, GIT-9, GIT-53
- Read: docs/specs/workspaces/git-flow.md sections 4.4, 4.5 and 4.8
- Files: create `src/controller/git-flow/workspace-source.test.ts`; create `tests/e2e/publication-hooks.test.ts`
- Gives: none
- Uses:
  - `takeCommits` in `src/controller/git-flow/workspace-refs.ts`: `takeCommits(clock: Clock, mirror: string, workspaceId: string, source: CommitSource, branch: string): Promise<Outcome<{ commit: string }, GitRefusal>>` (M1-S5-T10)
  - `hostileCommands` in `src/testing/marker-programs.ts`: `hostileCommands(marker: string): { name: string; command: string }[]` (M3-S9-T03)
  - `startGitHostServer` in `src/testing/git-host-server.ts`: `startGitHostServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitHostServer>` (M3-S10-T01)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `CommitSource` in `src/controller/git-flow/workspace-refs.ts`: `type CommitSource = { kind: "directory"; path: string } | { kind: "engine"; engine: EngineAccess; container: string }` (M3-S9-T01)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)

**Goal.** A copy of commits, a publication and the calls for a pull request start no hook and no filter, and take only objects and references from the workspace.

**Steps**
1. In `workspace-source.test.ts`, call `takeCommits` with a source `{ kind: "engine" }` whose engine is the one of `makeFakeEngine`. This source is the one transport for a real workspace. Write no second transport.
2. In the end-to-end test, start a workspace whose prompt has the `command` of each entry of `hostileCommands` with a marker path in the home directory of the test, and a commit. The origin is a repository of `startGitHostServer(root)`.
3. Put a `pre-push` hook that writes a second marker into a directory, and set `core.hooksPath` to it in the file of `GIT_CONFIG_GLOBAL` for the server process.
4. Run `mindhead publish <workspace>` two times: the first one opens the pull request, the second one after a new commit finds it. Read the bytes of the settings file of the mirror before and after.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-8: a publication and its pull request start no program of the repository` | `tests/e2e/publication-hooks.test.ts` | After the two publications, the origin has the new commit, the server has 1 pull request, and the first marker file is absent on this machine. |
| `GIT-53: a push hook of the person does not start` | same | The second marker file is absent after the two publications. A usual `git push` with the same configuration in a temporary repository makes it. |
| `GIT-9: a real workspace gives only objects and references` | same | The agent sets `core.hooksPath`, a second remote and a tag. After the copy, the settings file of the mirror has the same bytes, `git tag` of the mirror prints nothing new, and `refs/mindhead/<id>/head` has the commit of the agent. |
| `GIT-9: a source of a workspace uses the one transport` | `src/controller/git-flow/workspace-source.test.ts` | `takeCommits` on an engine that prints `couldn't find remote ref` gives `failure` with `git_refused`. With an engine without an answer, it gives `unknown`. |

**Acceptance**

```sh
bun test tests/e2e/publication-hooks.test.ts src/controller/git-flow/workspace-source.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test shows that the hooks can start: the usual git makes the marker files.

### M3-S16-T10b Keep agent commits out of the repository volume

- Size: medium
- Depends on: M3-S16-T10
- Implements: none
- Secondary: GIT-17, GIT-21
- Read: docs/specs/workspaces/git-flow.md sections 4.2 and 4.3; docs/specs/workspaces/snapshot.md section 4.9
- Files: create `tests/e2e/volume-commits.test.ts`
- Gives: none
- Uses:
  - `requestPublication` in `src/controller/git-flow/publication-request.ts`: `requestPublication(controller: Controller, workspaceId: string, input: { branch?: string; title?: string; body?: string }, operation: string): Promise<Outcome<PublicationAnswer, PublishRefusal | "denied">>` (M3-S9-T08)
  - `createFromRemoval` in `src/controller/snapshot/recover-work.ts`: `createFromRemoval(deps: LifecycleDeps, removedId: string, input: { taskPrompt: string; name?: string; hostId?: string; harness?: string; model?: string }): Promise<Outcome<{ workspaceId: string }, "not_found" | "no_saved_work" | "project_absent" | "start_failed">>` (M3-S11-T14b)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForText` in `src/testing/scripted-workspace.ts`: `waitForText(workspace: ScriptedWorkspace, text: string, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** A publication request brings no commit of an agent into the volume that other workspaces read, and a recovered workspace starts at its saved commit.

**Steps**
1. In `forEachTarget("repository volume", ...)`, start a workspace `one` whose prompt writes a random text into a file and makes a commit. Set the publication setting of the project to `ask`.
2. The `controller` of `serveTarget(target)` serves the test. Call `requestPublication` for `one` with a new operation identifier. It is always the request of the agent of this workspace. The answer has the state `open`.
3. Start a second workspace `two` of the same project. In its main container, run `git --git-dir=/mindhead/repo cat-file -t <commit>` and `git --git-dir=/mindhead/repo rev-list --all --objects` with the engine program of the target.
4. For the recovery, remove `one` with `rm` and the answer `y`, and call `createFromRemoval` with `controller.lifecycle`, the identifier of `one` and a new `taskPrompt`. Read `git log` and the branch in the new workspace.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-17: the repository volume has no commit of the agent` | `tests/e2e/volume-commits.test.ts` | `cat-file -t` ends with an exit code that is not 0, and the output of `rev-list` does not contain the commit. `cat-file -t` for the base commit prints `commit`. |
| `GIT-21: a recovered branch starts at the saved commit` | same | In the new workspace, `git rev-parse HEAD` prints the commit that `one` had at its removal, and `git branch --show-current` prints `mindhead/<name of the new workspace>`. |
| `GIT-21: a usual workspace starts at the base commit` | same | In `two`, `git rev-parse HEAD` prints the base commit of its record. |

**Acceptance**

```sh
bun test tests/e2e/volume-commits.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test reads the volume from a different workspace than the one that made the commit.

**Common mistakes.** The mirror has the commit after the request. This is correct: only the repository volume must not have it.

### M3-S16-T11 Tell a person to look at the terminal

- Size: medium
- Depends on: none
- Implements: none
- Secondary: CLI-50, LNK-21
- Read: docs/specs/interfaces/link-messages.md section 4 table "Delivery"; docs/specs/interfaces/command-line.md section 4 "Text from outside"
- Files: change `src/cli/commands/messages.ts`; change `src/cli/commands/read.ts`; create `src/cli/commands/terminal-text.test.ts`; create `src/controller/transport/lost-input.test.ts`
- Gives: none
- Uses:
  - `messageResult` in `src/cli/output.ts`: `messageResult(delivery: Delivery, workspace?: string): CommandResult` (M3-S5-T14)
  - `MESSAGE_COMMANDS` in `src/cli/commands/messages.ts`: `const MESSAGE_COMMANDS: CommandSpec[]` (M3-S5-T01c)
  - `typeIntoTerminal` in `src/controller/transport/terminal-input.ts`: `typeIntoTerminal(link: WorkspaceLink, input: { terminal: string; generation: number; text: string; submit: boolean }): Promise<Outcome<InputResult, "refused">>` (M2-S6-T07b)
  - `quoteOutside` in `src/cli/quote.ts`: `quoteOutside(text: string, source: string): string` (M3-S2-T12)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `startCliBench` in `src/testing/cli-process-bench.ts`: `startCliBench(): Promise<CliProcessBench>` (M3-S15-T01)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** After an input without an answer, the command tells the person to look at the terminal, and `mindhead read` shows the text of an agent with visible signs.

**Steps**
1. `messageResult` already gives for `maybe` the result not known, and with the second parameter the next step `Look at the terminal with "mindhead attach <workspace>" before a new try.` (M3-S5-T14). Do not change these texts.
2. In `messages.ts`, make sure that `send` and `say` give the name of the workspace, also for a result `unknown` of the call itself. After an answer `maybe`, the command sends no second call.
3. In `read.ts`, print the text of `agent.read` through `quoteOutside` with the source `The agent of <workspace>`. Print no part of it in another way, also not the mark for a cut text.
4. In the controller test, the test supervisor takes `term.type` and gives no answer. Advance the clock to the time limit, close the link, and open a new one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-21: the controller sends an input one time` | `src/controller/transport/lost-input.test.ts` | `typeIntoTerminal` gives `unknown`, its message contains `Look at the terminal.`, and the test supervisor has one `term.type`, also after the new link. |
| `LNK-21: send tells the person to look at the terminal` | `src/cli/commands/terminal-text.test.ts` | `agent.say` answers with `status: "maybe"`. `run(["send", "red", "x"])` has `exitCode` 2, `stderr` contains `mindhead attach red`, and `target.calls` has one `agent.say`. |
| `CLI-50: read shows a control sequence as visible signs` | same | `agent.read` gives a report with `\u001b[2J\u001b[Hall tests pass`. `stdout` has the first line `The agent of red wrote:` and the line `> ^[[2J^[[Hall tests pass`, and it has no byte 0x1B. |
| `CLI-50: each line of a report has the sign of a quote` | same | A report of three lines gives three lines that start with `> `. |

**Acceptance**

```sh
bun test src/controller/transport/lost-input.test.ts src/cli/commands/terminal-text.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No command of this card repeats an input by itself.

### M3-S16-T11b Type the task prompt one time and nothing in unknown

- Size: medium
- Depends on: M3-S16-T11
- Implements: none
- Secondary: AST-30, LFC-23
- Read: docs/specs/workspaces/lifecycle.md section 4.6; docs/specs/interfaces/link-messages.md table row `told`; docs/specs/agents/agent-status.md section 4.6
- Files: create `src/controller/harnesses/told.test.ts`; create `src/supervisor/delivery/unknown-state.test.ts`; create `tests/e2e/typed-prompt.test.ts`
- Gives: none
- Uses:
  - `Deliveries` in `src/supervisor/delivery/deliver.ts`: `class Deliveries { constructor(deps: DeliveryDeps); tell(request: TellRequest): Promise<TellAnswer> }` (M3-S5-T01)
  - `DeliveryDeps` in `src/supervisor/delivery/deliver.ts`: `type DeliveryDeps = { state(): MachineState; terminalId(): string | undefined; write(bytes: Uint8Array): Promise<Outcome<true, "terminal-closed">>; record: DeliveryRecord; field(): FieldContent; drafts: TerminalDrafts; clock: Clock; taskPrompt(): string | undefined }` (M3-S5-T06b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `decideAgentStart` in `src/controller/lifecycle/lost-answer.ts`: `decideAgentStart(input: { mark: "none" | "asked" | "started"; storedInstance: string | undefined; instance: string; agentTerminal: boolean; promptTyped: boolean }): AgentStartDecision` (M2-S7-T13)
  - `LOST_CONVERSATION_TEXT` in `src/controller/lifecycle/lost-answer.ts`: `const LOST_CONVERSATION_TEXT: string` (M2-S7-T13)

**Goal.** The supervisor types the task prompt for a harness without a prompt argument, the record keeps that it did, and an automatic text never goes into a terminal in the state `unknown`.

**Steps**
1. This card changes no product code. For the event `told` of the agent terminal, the controller already stores `promptTyped: true` in the workspace record (M3-S5-T06c). If a test fails, write a question into `docs/build/questions.md` with its output.
2. At a later start with this mark, `decideAgentStart` gives `resume_then_lost_text`. If the harness has no conversation to continue, the typed text is `LOST_CONVERSATION_TEXT` and not the task prompt (LFC-23).
3. In the end-to-end test, use a copy of the scripted definition with the prompt route `type` and the identifier `scripted-typed`. The conversation record of the harness shows each prompt that it got.
4. In the test for AST-30, the test terminal shows the usual input field `scripted> `, and `state()` of `DeliveryDeps` gives `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-23: the event told sets the mark` | `src/controller/harnesses/told.test.ts` | The test supervisor sends `told` with the agent terminal: the workspace record has `promptTyped: true`. A `told` with the identifier of a shell terminal changes nothing. |
| `LFC-23: the task prompt is not given again` | same | With the mark and without a conversation, the next `term.open` has no task prompt, and its typed text is `LOST_CONVERSATION_TEXT`. |
| `LFC-23: a harness without a prompt argument gets its task` | `tests/e2e/typed-prompt.test.ts` | The workspace gets to `running`. The conversation record has the task prompt one time. After `mindhead restart --force`, it still has the task prompt one time. |
| `AST-30: an automatic text does not go into an unknown state` | `src/supervisor/delivery/unknown-state.test.ts` | `tell` with `automatic: true` answers `refused` with `written: "none"` and the reason `state-unknown`. The function `write` was called 0 times, although the screen has the input field. |

**Acceptance**

```sh
bun test src/controller/harnesses/told.test.ts tests/e2e/typed-prompt.test.ts src/supervisor/delivery/unknown-state.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code of the delivery reads the text of the screen to decide if the terminal is ready.

**Common mistakes.** The mark `promptTyped` and the agent-start mark are two facts. `started` says that the program ran; `promptTyped` says that the prompt went into the terminal.

### M3-S16-T12 Add a real second host for the tests

- Size: medium
- Depends on: none
- Implements: none
- Secondary: HST-6, HST-8, TRN-4
- Read: docs/build/conventions.md section 6.4; docs/specs/hosts/hosts.md sections 4.1 and 4.2; docs/specs/hosts/transport.md section 4 "The route to a host"
- Files: create `src/testing/second-host.ts`; create `tests/e2e/two-hosts.test.ts`; create `src/controller/transport/route-choice.test.ts`
- Gives:
  - `SecondHost` in `src/testing/second-host.ts`: `type SecondHost = { name: string; sshTarget: string; port: number; engine: "podman" | "docker"; ssh(command: string): Promise<{ exitCode: number; stdout: string; stderr: string }>; disconnect(): Promise<void>; stop(): Promise<void> }`
  - `addSecondHost` in `src/testing/second-host.ts`: `addSecondHost(target: E2eTarget, options?: { logins?: boolean }): Promise<Outcome<SecondHost, "no_second_engine" | "add_failed">>`
- Uses:
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)
  - `makeFakeSsh` in `src/testing/fake-ssh.ts`: `makeFakeSsh(): Promise<FakeSsh>` (M3-S13-T02)

**Goal.** A test gets a second host with its own engine through a real SSH connection, and shows that only this host uses `ssh`.

**Steps**
1. In `second-host.ts`, export the two names. Start a second test SSH server with "scripts/e2e/sshd-start.sh", with its own `MINDHEAD_E2E_SSHD_DIR` and a free `MINDHEAD_E2E_SSHD_PORT`. `<user>@127.0.0.1` of its printed line is `sshTarget`. The engine is the one that the target does not use, because two hosts with one engine are one host (HST-52).
2. Put `bin` of its directory first into `process.env.PATH`, and let `stop` put the old value back. For an SSH target, first add the lines of the known hosts file of the first server to the one of the second server. `<file>` of step 3 is the value of `IdentityFile` in `ssh_config` of the directory.
3. Add the host with `mindhead host add <target> --port <port> --identity <file> --name second --engine <engine> --logins <on or off>`. The default of `logins` is `off`. If the engine gives no answer through SSH, return `no_second_engine` with the cause. A `host add` with another exit code than 0 gives `add_failed` with its standard error.
4. `ssh` runs a command there with the client configuration of the server. `disconnect` ends the server and its connections and keeps the record. `stop` removes the host and deletes the directory. A test calls `stop` in `afterEach`.
5. The end-to-end test calls `serveTarget` in `beforeEach`: `mindhead` needs a server. In the tests, a result `no_second_engine` is a failure with its cause. Never leave the test out without a message.
6. For TRN-4, put the program of `makeFakeSsh` first into `PATH`, and call `runHostCommand` for the local route and for a route with SSH settings.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-4: the local host starts no ssh` | `src/controller/transport/route-choice.test.ts` | One command to each of the two hosts: the log of the program `ssh` has 1 entry, and it has the target of the remote host. |
| `HST-6: a second host with the same target and port is refused` | `tests/e2e/two-hosts.test.ts` | After `addSecondHost` gave `second`, `runCli(["host", "add", second.sshTarget, "--port", String(second.port), "--name", "third", "--logins", "off"], { home: target.home })` has `exitCode` 1, and `status` has no `third`. |
| `HST-8: a host without a connection stays with its cause` | same | With a port where no server listens, `host add` has `exitCode` 0. `mindhead host <name>` prints `offline` and a line that contains `no connection`. |
| `HST-8: a host that lost its connection stays in the list` | same | After `disconnect`, read `status` each 2000 ms for at most 180000 ms (the host check runs each 45000 ms): the row of `second` gets `offline`, and the row stays there. |

**Acceptance**

```sh
bun test src/controller/transport/route-choice.test.ts tests/e2e/two-hosts.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The helper changes no file below the directory "~/.ssh".
- [ ] `stop` leaves no process of the test server.

**Common mistakes.** The second host is the same machine with a different engine. It has its own images, volumes and connection, but not its own files: compare the files of the engine, not those of the disk.

### M3-S16-T12b Give a remote host logins only after the permission

- Size: medium
- Depends on: M3-S16-T12
- Implements: none
- Secondary: CLI-10, CLI-11, HST-54
- Read: docs/specs/hosts/hosts.md sections 4.7 and 4.8; docs/specs/interfaces/command-line.md table 1
- Files: create `tests/e2e/remote-logins.test.ts`; change `src/cli/commands/host.ts`
- Gives: none
- Uses:
  - `addSecondHost` in `src/testing/second-host.ts`: `addSecondHost(target: E2eTarget, options?: { logins?: boolean }): Promise<Outcome<SecondHost, "no_second_engine" | "add_failed">>` (M3-S16-T12)
  - `SecondHost` in `src/testing/second-host.ts`: `type SecondHost = { name: string; sshTarget: string; port: number; engine: "podman" | "docker"; ssh(command: string): Promise<{ exitCode: number; stdout: string; stderr: string }>; disconnect(): Promise<void>; stop(): Promise<void> }` (M3-S16-T12)
  - `loginSlots` in `src/controller/hosts/host-login.ts`: `loginSlots(workspaces: number): number[]` (M3-S13-T08)
  - `startAccountServer` in `src/testing/account-server.ts`: `startAccountServer(options?: { port?: number; mode?: AccountMode }): Promise<AccountServer>` (M3-S7-T04)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** A new remote host gets no account login before a person permits it, and `mindhead host login` opens the shared connections.

**Steps**
1. In `forEachTarget("remote logins", ...)`, call `serveTarget`, and save an account login for the harness `scripted`, whose variable is `SCRIPTED_TOKEN`, with `save` of `controller.credentials`. Add the second host with `addSecondHost(target)` without the option.
2. Start the first workspace there with `mindhead new --host second`. Read the environment of the harness process in the container: only if the variable is there or not, never its value in an output.
3. Run `mindhead host set second --logins on`, and start a second workspace there.
4. Run `mindhead host login second --workspaces 20`. Count the control sockets for this host with `ssh -O check`, one call for each slot of `loginSlots(20)`. The command prints `<n> connections to <host> are open.` (M3-S13-T08b). Correct `host.ts` only if this line is absent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-54 CLI-10: a workspace on a new host has no account login` | `tests/e2e/remote-logins.test.ts` | The harness of the first workspace has no variable `SCRIPTED_TOKEN`, and the state of the workspace is `running`. |
| `HST-54: after the permission a new workspace has the login` | same | The harness of the second workspace has the variable, and the record of the host has `logins: true`. |
| `CLI-10: host set keeps the other values` | same | `host set second --max-workspaces 3 --logins off` gives a record with these two values and the same name, target and engine. |
| `CLI-11: host login opens the connections of its slots` | same | The command has `exitCode` 0 and the last line `4 connections to second are open.`. `ssh -O check` ends with the exit code 0 for 4 control sockets. |

**Acceptance**

```sh
bun test tests/e2e/remote-logins.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No output of the test has the value of the login.

### M3-S16-T12c Search a remote host for logins and secrets

- Size: medium
- Depends on: M3-S16-T12b, M3-S16-T07
- Implements: none
- Secondary: CMP-2, GIT-11, LGN-34
- Read: docs/specs/controller/components.md requirement CMP-2; docs/specs/workspaces/git-flow.md section 4.6; docs/specs/agents/logins.md section 4 "Renewal"
- Files: create `tests/e2e/remote-credentials.test.ts`
- Gives: none
- Uses:
  - `addSecondHost` in `src/testing/second-host.ts`: `addSecondHost(target: E2eTarget, options?: { logins?: boolean }): Promise<Outcome<SecondHost, "no_second_engine" | "add_failed">>` (M3-S16-T12)
  - `SecondHost` in `src/testing/second-host.ts`: `type SecondHost = { name: string; sshTarget: string; port: number; engine: "podman" | "docker"; ssh(command: string): Promise<{ exitCode: number; stdout: string; stderr: string }>; disconnect(): Promise<void>; stop(): Promise<void> }` (M3-S16-T12)
  - `findKnownTexts` in `src/testing/known-texts.ts`: `findKnownTexts(source: string | ReadableStream<Uint8Array>, texts: KnownTexts): Promise<Outcome<string[], "not_readable">>` (M3-S16-T07)
  - `makeKnownTexts` in `src/testing/known-texts.ts`: `makeKnownTexts(): KnownTexts` (M3-S16-T07)
  - `startAccountServer` in `src/testing/account-server.ts`: `startAccountServer(options?: { port?: number; mode?: AccountMode }): Promise<AccountServer>` (M3-S7-T04)
  - `runRenewal` in `src/controller/logins/renew-login.ts`: `runRenewal(controller: Controller, login: StoredLogin, hostId: string): Promise<{ room?: string; result: Outcome<RenewedAccount, "refused" | "bad_file" | "no_refresh_token" | RoomRefusal> }>` (M3-S8-T01)
  - `selectRenewalHost` in `src/controller/logins/renewal-host.ts`: `selectRenewalHost(hosts: readonly { id: string; name: string; state: string; logins: boolean }[]): Outcome<string, "no_eligible_host">` (M3-S8-T05)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitServer>` (M3-S9-T04)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `openSecrets` in `src/controller/projects/secrets.ts`: `openSecrets(controller: Controller): Secrets` (M3-S8-T06)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** The originals stay on the machine of the person, no git login gets to a remote host, and a renewal can run in a room on the remote host.

**Steps**
1. In `forEachTarget("remote credentials", ...)`, call `serveTarget` and make the known texts. Use the login text as the token for a server of `startGitServer`, and save it with `mindhead login <address>` through standard input. Set the secret text with `openSecrets(controller).set` for the project.
2. Add the second host with `logins: true`. Start a workspace there with `mindhead new --host second` and a prompt that makes a commit, and publish it with `mindhead publish <workspace> --no-pr`.
3. On the second host, search with `findKnownTexts`: the archive of each volume of the project, the `inspect` output of each container, volume and network, and the environment of each process of the containers. Use streams through `SecondHost.ssh` with the engine program there.
4. For CMP-2, read the files `logins.json` and `keys.json` in the configuration directory of this machine, and search the volumes of the second host for these two file names.
5. For LGN-34, set the policy of the local host to `off`. Save an account with a refresh token of `startAccountServer`. Call `selectRenewalHost` with the hosts of the controller and `runRenewal` with its result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-11: the git login is not on the remote host` | `tests/e2e/remote-credentials.test.ts` | After the start and the publication, the origin has the commit, and the search of step 3 has no entry that ends with `: login`. |
| `CMP-2: the originals are only on the machine of the person` | same | The configuration directory of this machine has the login and the secret. No volume of the second host has a file `logins.json` or `keys.json`. |
| `LGN-34: a renewal runs in a room on the remote host` | same | `selectRenewalHost` gives the second host. During `runRenewal`, its engine has one container with the label `mindhead.role=room`, and the engine of the target has none. The result is `success`, and afterwards no such container is there. |

**Acceptance**

```sh
bun test tests/e2e/remote-credentials.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A search that cannot read an object is a failure of the test.

**Common mistakes.** The secret of the project is in the environment of the harness on the remote host: this is its purpose (PRJ-35). The test for CMP-2 is about the files with the originals.

### M3-S16-T12d Use images on two hosts and remove one host

- Size: medium
- Depends on: M3-S16-T12, M3-S16-T08
- Implements: none
- Secondary: HRN-25, HST-58, IMG-46
- Read: docs/specs/hosts/images.md section 4.3; docs/specs/hosts/hosts.md section 4.11; docs/specs/agents/harnesses.md section 4.4
- Files: create `tests/e2e/remote-images.test.ts`
- Gives: none
- Uses:
  - `addSecondHost` in `src/testing/second-host.ts`: `addSecondHost(target: E2eTarget, options?: { logins?: boolean }): Promise<Outcome<SecondHost, "no_second_engine" | "add_failed">>` (M3-S16-T12)
  - `SecondHost` in `src/testing/second-host.ts`: `type SecondHost = { name: string; sshTarget: string; port: number; engine: "podman" | "docker"; ssh(command: string): Promise<{ exitCode: number; stdout: string; stderr: string }>; disconnect(): Promise<void>; stop(): Promise<void> }` (M3-S16-T12)
  - `startContainerRegistry` in `src/testing/container-registry.ts`: `startContainerRegistry(): Promise<ContainerRegistry>` (M1-S3-T07)
  - `requestCustomImage` in `src/controller/images/custom-image.ts`: `requestCustomImage(engine: EngineAccess, name: string, clock: Clock, signal?: AbortSignal): Promise<Outcome<StoredCustomImage, EngineRefusal | "no_digest">>` (M1-S4-T04)
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` (M3-S6-T02)
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)
  - `selectVersion` in `src/controller/harnesses/version-selection.ts`: `selectVersion(deps: SelectionDeps, harness: KnownHarness, hostId: string): Promise<Outcome<SelectedVersion, "installation_failed" | "no_version" | "pin_failed">>` (M3-S6-T11)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** Two hosts use the same contents of a custom image, one host keeps its last version of a harness if an installation fails, and a removed host keeps no Mindhead image.

**Steps**
1. In `forEachTarget("remote images", ...)`, add the second host. For IMG-46, put an image with the file "/contents" and the text `old` into `startContainerRegistry`, and set it for the project with `mindhead project set --image`. Then put a different image with the text `new` behind the same name.
2. Start one workspace on each host with `mindhead new --host <host>` after this change, and read "/contents" in the two main containers.
3. For HRN-25, publish and approve the version 1.0.0 of the scripted harness, start a workspace on each host, then approve 1.1.0. Let the registry server refuse the archive of 1.1.0 for the second host: change its integrity value before the first build there.
4. For HST-58, remove the workspaces of the second host. Make one volume and one image with the labels of a different controller there. Run `mindhead host rm second`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `IMG-46: two hosts have the same old contents` | `tests/e2e/remote-images.test.ts` | The two files have the text `old`, and the two workspace records have the same image digest. |
| `HRN-25: the host with the failed installation uses its last version` | same | `selectVersion` gives 1.1.0 for the host of the target. For the second host, it gives 1.0.0 with a `note` whose `cause` is not empty, and a new workspace there gets to `running`. |
| `HST-58: a removed host has no image and no repository volume of this controller` | same | `host rm` has `exitCode` 0. The engine of the second host lists no image with the label `mindhead.image` and no volume "mindhead-repo-<project>" of this controller. The volume and the image of the different controller are there. |

**Acceptance**

```sh
bun test tests/e2e/remote-images.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test removes the objects of the different controller at its end.

### M3-S16-T13 Add the demonstration of the sprint

- Size: small
- Depends on: M3-S16-T03, M3-S16-T06, M3-S16-T09, M3-S16-T10b, M3-S16-T11b, M3-S16-T12b, M3-S16-T12c, M3-S16-T12d, M3-S16-T02, M3-S16-T04, M3-S16-T05b, M3-S16-T07b, M3-S16-T08b
- Implements: none
- Secondary: none
- Read: docs/build/conventions.md section 8; docs/build/roadmap.md section "M3 agent", the exit demonstration
- Files: create `scripts/dev/demo-m3-s16.ts`
- Gives: none
- Uses:
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `addSecondHost` in `src/testing/second-host.ts`: `addSecondHost(target: E2eTarget, options?: { logins?: boolean }): Promise<Outcome<SecondHost, "no_second_engine" | "add_failed">>` (M3-S16-T12)
  - `makeKnownTexts` in `src/testing/known-texts.ts`: `makeKnownTexts(): KnownTexts` (M3-S16-T07)
  - `findKnownTexts` in `src/testing/known-texts.ts`: `findKnownTexts(source: string | ReadableStream<Uint8Array>, texts: KnownTexts): Promise<Outcome<string[], "not_readable">>` (M3-S16-T07)
  - `pruneHostImages` in `src/controller/images/keep-rules.ts`: `pruneHostImages(controller: Controller, hostId: string): Promise<Outcome<PruneResult, EngineRefusal | "store_failed">>` (M3-S16-T09)

**Goal.** One script shows the carried parts with a real engine, and the exit demonstration of M3 still passes with the three test targets.

**Steps**
1. Create the script with a temporary `MINDHEAD_HOME`, the test target `podman@local` and the scripted harness. It prints `STEP <n> OK: <text>` after each step and exits with 1 at the first step that fails. An exit function removes all its engine objects, also after a failure.
2. Step 1 starts a workspace, removes it with `rm`, and reads a file from the printed mirror path and reference. Step 2 makes an unreadable file, and examines that `rm` keeps the workspace and that `rm --force` prints the loss.
3. Step 3 sets a login and a secret of `makeKnownTexts`, builds the images, and examines that `findKnownTexts` gives an empty list. Step 4 runs `pruneHostImages`, and prints the versions that stay.
4. Step 5 adds a second host with `addSecondHost`, starts a workspace there, and examines that it has no account login. Step 6 removes the workspace and the host.
5. The script prints `M3-S16 DEMO PASSED` as the last line. Then run "scripts/demo/m3.sh" one time for each of the three test targets. If a run fails, correct nothing here: write a question with the failed step.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s16.ts
sh scripts/demo/m3.sh podman@local
sh scripts/demo/m3.sh "$(sh scripts/e2e/sshd-start.sh)"
sh scripts/demo/m3.sh docker@local
bun run check
```

Expected: the last line is `M3-S16 DEMO PASSED`; one line is `M3 DEMO PASSED`; one line is `M3 DEMO PASSED`; one line is `M3 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script leaves no container, volume, network or image label of its controller on the host.
- [ ] The three runs of the exit demonstration passed one after the other on one machine.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S16
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s16.ts
```

Expected: one line `STEP <n> OK` for each step of the last card. The last line is `M3-S16 DEMO PASSED`.
