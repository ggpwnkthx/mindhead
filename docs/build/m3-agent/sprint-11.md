# M3-S11 Snapshot

Milestone: M3 agent
Sprint: M3-S11
Depends on: M3-S10
Requirements: SNP 1-16, 25-29, 38-41, 45-47, 50-52, 61-66, 69
Specifications: docs/specs/workspaces/snapshot.md
Tasks: 24
New dependencies: none

## Goal

The controller saves all work of a workspace in the mirror, also from a workspace that does not run.
The report names each item that the snapshot does not contain.
A person can list the saved work, delete it, and make a new workspace from it.

## Prerequisites

M3-S10 is done: its cards give the trees of a checkpoint, the list of omitted items and the transfer of Git LFS data.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: exit code 0; `true`.

## Deliveries

- D1: A snapshot contains the items of SNP-1 to SNP-6 and SNP-38, with the special items of SNP-11 to SNP-16 and SNP-45 to SNP-47 (M3-S11-T01, M3-S11-T03, M3-S11-T05, M3-S11-T06, M3-S11-T07, M3-S11-T07b, M3-S11-T08, M3-S11-T08b).
- D2: The snapshot run is store-first and can run again after an interruption (M3-S11-T09, M3-S11-T09b, M3-S11-T10).
- D3: The report of a snapshot tells what it saved and what it did not save (M3-S11-T04, M3-S11-T05).
- D4: The saved work is in the mirror at the location of SNP-25 to SNP-29 (M3-S11-T02, M3-S11-T02b, M3-S11-T02c, M3-S11-T11).
- D5: A person can list, delete and recover the saved work (M3-S11-T12, M3-S11-T12b, M3-S11-T12c, M3-S11-T13, M3-S11-T14, M3-S11-T14b, M3-S11-T14c).
- D6: One script shows a snapshot, its report and its recovery (M3-S11-T15).

## Tasks

### M3-S11-T01 Make a snapshot of a simple repository

- Size: medium
- Depends on: none
- Implements: SNP-1, SNP-2, SNP-3, SNP-6
- Read: docs/specs/workspaces/snapshot.md sections 4.2 and 4.3
- Files: create `src/shared/snapshot-report.ts`; change `src/supervisor/snapshot/omitted-items.ts`; create `src/supervisor/snapshot/snapshot.ts`; create `src/supervisor/snapshot/snapshot.test.ts`
- Gives:
  - `SnapshotRef` in `src/shared/snapshot-report.ts`: `type SnapshotRef = { name: string; commit: string }`
  - `LfsData` in `src/shared/snapshot-report.ts`: `type LfsData = { oid: string; size: number; path: string }`
  - `NestedReport` in `src/shared/snapshot-report.ts`: `type NestedReport = { number: number; path: string; report: SnapshotReport }`
  - `SnapshotReport` in `src/shared/snapshot-report.ts`: `type SnapshotReport // zod: result "complete" | "incomplete" | "failed"; branch, head, snapshot, index: string | null; refs: SnapshotRef[]; omitted: OmittedItem[]; ignored: IgnoredFiles; nested: NestedReport[]; lfs: LfsData[]; failure?: string`
  - `NO_REPOSITORY` in `src/shared/snapshot-report.ts`: `const NO_REPOSITORY = "The workspace has no repository."`
  - `SnapshotOptions` in `src/supervisor/snapshot/snapshot.ts`: `type SnapshotOptions = { limitBytes?: number; env?: Record<string, string>; timeLimitMs?: number | null; lfsProgram?: string; known?: string[]; onProgress?: (bytes: { examined: number; saved: number }) => void }`
  - `takeSnapshot` in `src/supervisor/snapshot/snapshot.ts`: `takeSnapshot(repo: string, options?: SnapshotOptions): Promise<SnapshotReport>`
- Uses:
  - `buildTrees` in `src/supervisor/snapshot/build-trees.ts`: `buildTrees(repo: string, options?: { limitBytes?: number; env?: Record<string, string> }): Promise<Outcome<{ indexTree: string; workTree: string; head: string | null; omitted: OmittedItem[]; ignored: IgnoredFiles }, "git_failed" | "conflict">>` (M3-S10-T10)
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { cwd: string; env?: Record<string, string>; stdin?: Uint8Array; timeLimitMs?: number | null }): Promise<Outcome<GitOutput, "git_failed">>` (M3-S10-T09)
  - `OmittedItem` in `src/supervisor/snapshot/omitted-items.ts`: `type OmittedItem = { path: string; type: "nested_repository" | "unreadable_file" | "unreadable_directory" | "large_file" | "other"; size?: number; cause: string }` (M3-S10-T10)
  - `IgnoredFiles` in `src/supervisor/snapshot/omitted-items.ts`: `type IgnoredFiles = { paths: string[]; more: number; bytes: number }` (M3-S10-T10)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** One function of the supervisor makes a snapshot of a repository without nested repositories, and the repository of the agent stays the same.

**Steps**
1. In `src/shared/snapshot-report.ts`, export the zod schema and the type for each name of `Gives`. `head` is the last commit of the branch. `index` is the commit of the staged files, or `null` if they are equal to the working tree. T03 sets it.
2. Move the types `OmittedItem` and `IgnoredFiles` with their schemas from `src/supervisor/snapshot/omitted-items.ts` to `src/shared/snapshot-report.ts`. Let `omitted-items.ts` export the two again, so that each earlier import stays correct.
3. In `snapshot.ts`, export `takeSnapshot`. If `<repo>/.git` does not exist (`ENOENT`), it returns a report with `result: "failed"` and `failure: NO_REPOSITORY`. Else it calls `buildTrees` and gives `env` and `limitBytes` of the options to it. Do not write a second code that makes trees.
4. If `workTree` and `indexTree` are both equal to the tree of `head`, set `snapshot` to `head`. Else make a commit of `workTree` with `git commit-tree <workTree> -p <head> -m snapshot`. For `head: null`, omit `-p`.
5. Run `git update-ref refs/mindhead/snapshot/snapshot <commit>` and put `{ name: "snapshot", commit }` into `refs`.
6. Copy `omitted` and `ignored` from the answer of `buildTrees`. Set `result` to `incomplete` if `omitted` has an item, else to `complete`. Set `nested` and `lfs` to `[]`: T07 and T08 fill them.
7. If a git command gives `failure`, return a report with `result: "failed"`, `snapshot: null`, `refs: []` and `failure: "git <first argument> failed: <text>"`. For `unknown`, `failure` is `git <first argument> gave no answer: <cause>`. `timeLimitMs` is the limit of each git command, `null` by default.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-1: the snapshot leads to all commits of the branch` | `src/supervisor/snapshot/snapshot.test.ts` | A repository of `makeGitRepository` gets two more commits and one changed file. `git rev-list <snapshot>` contains the three commit identifiers. |
| `SNP-2: the snapshot has the present contents of tracked files` | same | Change `a`, rename `b` to `c` with `mv`, delete `d`. `git ls-tree -r --name-only <snapshot>` prints `a` and `c`, and `git show <snapshot>:a` prints the changed text. |
| `SNP-3: the snapshot has each untracked file` | same | New files `x/1` and `y/2` are in the output of `git ls-tree -r --name-only <snapshot>`, and `git show` prints their contents. |
| `SNP-2: a directory without a repository has its own text` | same | An empty directory gives `result: "failed"` and `failure` equal to `The workspace has no repository.` |
| `SNP-6: a snapshot changes no branch, index or file` | same | The SHA-256 of `git show-ref --heads`, of `.git/index` and of each file is the same before and after the call. |
| `SNP-1: a snapshot without changes is the last commit` | same | With a clean working tree, `snapshot` equals `head` and `result` is `complete`. |
| `SNP-2: a git command that fails gives a failed report` | same | `env.PATH` starts with a directory whose `git` exits with 128: `result` is `failed`, `snapshot` is `null` and `failure` starts with `git `. With a `git` that runs `sleep 60` and `timeLimitMs: 300`, `failure` contains `gave no answer: timeout`. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/snapshot.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The checkpoints and the snapshot use the one function `buildTrees`.
- [ ] No git command of `snapshot.ts` has `add`, `commit`, `stash` or `checkout` on the real index.
- [ ] The type `OmittedItem` is declared in one file of the build tree.

**Out of scope.** The comparison with the disk (T04), other branches (T06), nested repositories (T07).

### M3-S11-T02 Answer the snapshot request in the supervisor

- Size: medium
- Depends on: M3-S11-T01
- Implements: none
- Secondary: LNK-17, LNK-41
- Read: docs/specs/interfaces/link-messages.md section 4 "A snapshot with much data" and the rows `repo.snapshot` and `snapshot` of its catalog
- Files: change `src/shared/link/catalog.ts`; create `src/supervisor/snapshot/snapshot-request.ts`; create `src/supervisor/snapshot/snapshot-request.test.ts`; change `src/supervisor/supervisor.ts`
- Gives:
  - `repo.snapshot` in `src/shared/link/catalog.ts`: `repo.snapshot({ op: string }): { operation: string; report?: SnapshotReport }`
  - `snapshot` in `src/shared/link/catalog.ts`: `event snapshot: { operation: string; bytesExamined: number; bytesSaved: number; result?: SnapshotReport }`
  - `makeSnapshotHandler` in `src/supervisor/snapshot/snapshot-request.ts`: `makeSnapshotHandler(deps: { repo: string; clock: Clock; send: (data: unknown) => void; take?: typeof takeSnapshot }): (params: unknown) => Promise<Outcome<unknown>>`
- Uses:
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG // one entry for each row of the catalog: { sender, seconds, repeat, params: ZodType, answer: ZodType }` (M2-S5-T02)
  - `SnapshotProgress` in `src/supervisor/snapshot-progress.ts`: `class SnapshotProgress { constructor(clock: Clock, send: (data: unknown) => void); examined(bytes: number): void; saved(bytes: number): void; finish(result: unknown): void }` (M2-S6-T13)
  - `takeSnapshot` in `src/supervisor/snapshot/snapshot.ts`: `takeSnapshot(repo: string, options?: SnapshotOptions): Promise<SnapshotReport>` (M3-S11-T01)
  - `SnapshotReport` in `src/shared/snapshot-report.ts`: `type SnapshotReport // zod: result "complete" | "incomplete" | "failed"; branch, head, snapshot, index: string | null; refs: SnapshotRef[]; omitted: OmittedItem[]; ignored: IgnoredFiles; nested: NestedReport[]; lfs: LfsData[]; failure?: string` (M3-S11-T01)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: { runDirectory: string; clock: Clock; ids: IdSource; kernelStatus: () => Promise<Outcome<KernelStatus>> }): Promise<Outcome<Supervisor>>` (M2-S5-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The controller can start a snapshot with one link request, sees its progress, and a repeat of the request starts nothing.

**Steps**
1. In `src/shared/link/catalog.ts`, replace the `notReady` schemas of the rows `repo.snapshot` and `snapshot` of `LINK_CATALOG` by the forms of `Gives`. `op` is the operation identifier that the controller selects.
2. In `snapshot-request.ts`, export `makeSnapshotHandler`. `take` is `takeSnapshot` by default, so that a test can give a different function.
3. For a new `op`, make a `SnapshotProgress` with `clock` and `send`, start `take(repo, { onProgress })` without a wait for its end, and answer at once with `{ operation: op }`.
4. Give each value of `onProgress` to `examined` and `saved` of the `SnapshotProgress`. At the end, call `finish(report)` and keep the report in memory with its `op`.
5. For an `op` that runs, answer `{ operation: op }` and start nothing. For an `op` that ended, answer `{ operation: op, report }`.
6. If a different `op` comes while a snapshot runs, answer with `failure("busy", "A snapshot runs already.")`.
7. In `src/supervisor/supervisor.ts`, register the handler for `repo.snapshot` with `repo: "/workspace"` and with `send`, which sends the event `snapshot` on the open link.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LNK-41: the receipt comes before the end of the snapshot` | `src/supervisor/snapshot/snapshot-request.test.ts` | `take` is a function whose promise the test resolves. The answer `{ operation: "o1" }` is there before that. After it, the last event has `result` equal to the report. |
| `LNK-41: a long snapshot sends progress each 30 seconds` | same | `TestClock` moves 90000 ms while `take` runs. `send` got 4 events: at 0, 30000, 60000 and 90000 ms. |
| `LNK-17: a repeat starts no second snapshot` | same | Two requests with `op` `o1`: `take` was called one time. After the end, a third one gives `{ operation: "o1", report }`. |
| `LNK-17: a second operation during a snapshot is refused` | same | The request with `op` `o2` gives `failure` with the reason `busy`. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/snapshot-request.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The timer for the progress is only in `SnapshotProgress`.
- [ ] A snapshot that failed also sends one last event, with `result.result` `failed`.

### M3-S11-T02b Copy git references from a workspace

- Size: medium
- Depends on: M3-S11-T02
- Implements: none
- Secondary: LNK-42, SNP-25
- Read: docs/specs/workspaces/snapshot.md section 4.5
- Files: change `src/controller/git-flow/fetch-workspace.ts`; change `src/controller/git-flow/fetch-workspace.test.ts`; change `src/controller/transport/workspace-link.ts`; change `src/controller/transport/snapshot-watch.ts`; change `src/controller/transport/snapshot-watch.test.ts`
- Gives:
  - `fetchFromWorkspace` in `src/controller/git-flow/fetch-workspace.ts`: `fetchFromWorkspace(deps: LifecycleDeps, workspaceId: string, call: { directory: string; refs: { from: string; to: string }[] }): Promise<Outcome<true, "no_ref" | "bad_object" | "git_failed">>`
  - `snapshotEvents` in `src/controller/transport/snapshot-watch.ts`: `snapshotEvents(link: WorkspaceLink, operation: string): SnapshotEvents`
- Uses:
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>` (M3-S9-T01)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; directories: MindheadDirectories; locks: WorkspaceLocks; engine(hostId: string): HostEngine; link(workspaceId: string): WorkspaceLink; hostState(hostId: string): HostState }` (M2-S7-T01)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { constructor(deps: { open: () => Outcome<ByteProcess>; clock: Clock; onStatus: (s: LinkStatus) => void; onEvent: (name: string, data: unknown) => void }); start(): void; close(): void; request(method: string, params: unknown): Promise<Outcome<unknown>> }` (M2-S5-T07)
  - `SnapshotEvents` in `src/controller/transport/snapshot-watch.ts`: `type SnapshotEvents = { onEvent(run: (data: unknown) => void): () => void; onLink(run: (open: boolean) => void): () => void }` (M2-S6-T13)
  - `watchSnapshot` in `src/controller/transport/snapshot-watch.ts`: `watchSnapshot(clock: Clock, events: SnapshotEvents): Promise<Outcome<unknown, "no_progress" | "failed">>` (M2-S6-T13)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<{ argv: string[]; received(): Promise<{ method: string; id: number; params: unknown }[]>; send(step: ScriptedStep): Promise<void>; stop(): Promise<void> }>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: { script?: SupervisorScript; hosts?: number; steps?: StartStep[]; faults?: StoreFaults }): Promise<LifecycleBench>` (M2-S7-T01)
  - `mirrorPath` in `src/controller/git/mirror.ts`: `mirrorPath(directories: MindheadDirectories, projectId: string): string` (M1-S5-T02)

**Goal.** The controller copies any list of git references of a workspace into the mirror, and one reader gives the snapshot events of one operation.

**Steps**
1. In `fetch-workspace.ts`, move the code of `fetchWorkspaceHead` that starts `git upload-pack` through the engine and connects it to `git fetch` into `fetchFromWorkspace`. `directory` is the repository in the main container, for example `/workspace`.
2. `fetchFromWorkspace` runs one `git fetch` with `+<from>:<to>` for each entry of `refs`. Refuse with a `Bug` each `to` that does not start with `refs/mindhead/<workspace identifier>/incoming`.
3. An absent reference gives `failure("no_ref", ...)`, a refused object `failure("bad_object", ...)`, each other error of git `failure("git_failed", ...)`. A broken connection gives `unknown("connection_lost", ...)`. Let `fetchWorkspaceHead` call this function and map `no_ref` to `no_branch`.
4. In `workspace-link.ts`, add the two methods `listen(event: string, run: (data: unknown) => void): () => void` and `listenStatus(run: (open: boolean) => void): () => void` to `WorkspaceLink`. Each returns the function that ends the registration.
5. In `snapshot-watch.ts`, export `snapshotEvents`. Its `onEvent` gives only events `snapshot` whose `operation` is the given one. Its `onLink` uses `listenStatus`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-25: two references go below the prefix in one fetch` | `src/controller/git-flow/fetch-workspace.test.ts` | The engine of `makeLifecycleBench` runs a real `git upload-pack` on a temporary repository. After the call, `git -C <mirror> for-each-ref refs/mindhead/<id>/incoming` prints the two references with the two commits. |
| `SNP-25: an absent reference is a failure` | same | `from: "refs/mindhead/snapshot/none"` gives `failure` with the reason `no_ref`, and the mirror has no new reference. |
| `SNP-25: a broken connection is unknown` | same | The engine rule ends the output after 100 bytes (`cutStdoutAt: 100`). The result is `unknown` with the cause `connection_lost`. |
| `LNK-42: only events of the operation count` | `src/controller/transport/snapshot-watch.test.ts` | The test supervisor sends an event of `o1` and one of `o2`. The listener of `snapshotEvents(link, "o1")` ran one time. |

**Acceptance**

```sh
bun test src/controller/git-flow/fetch-workspace.test.ts src/controller/transport/snapshot-watch.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The code tree has one place that starts `git upload-pack` in a container.
- [ ] `fetchWorkspaceHead` has the same results as before: the tests of M3-S9-T01 pass without a change.

### M3-S11-T02c Put the saved work into the mirror

- Size: medium
- Depends on: M3-S11-T02b
- Implements: SNP-25, SNP-29
- Read: docs/specs/workspaces/snapshot.md section 4.5 with table 1
- Files: change `src/shared/snapshot-report.ts`; create `src/controller/snapshot/save-work.ts`; create `src/controller/snapshot/save-work.test.ts`; create `tests/e2e/snapshot.test.ts`
- Gives:
  - `SavedWork` in `src/shared/snapshot-report.ts`: `type SavedWork = { mirror: string; prefix: string; report: SnapshotReport; at: number }`
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace }`
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps`
  - `saveRunningWork` in `src/controller/snapshot/save-work.ts`: `saveRunningWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed">>`
- Uses:
  - `fetchFromWorkspace` in `src/controller/git-flow/fetch-workspace.ts`: `fetchFromWorkspace(deps: LifecycleDeps, workspaceId: string, call: { directory: string; refs: { from: string; to: string }[] }): Promise<Outcome<true, "no_ref" | "bad_object" | "git_failed">>` (M3-S11-T02b)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; directories: MindheadDirectories; locks: WorkspaceLocks; engine(hostId: string): HostEngine; link(workspaceId: string): WorkspaceLink; hostState(hostId: string): HostState }` (M2-S7-T01)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `snapshotEvents` in `src/controller/transport/snapshot-watch.ts`: `snapshotEvents(link: WorkspaceLink, operation: string): SnapshotEvents` (M3-S11-T02b)
  - `watchSnapshot` in `src/controller/transport/snapshot-watch.ts`: `watchSnapshot(clock: Clock, events: SnapshotEvents): Promise<Outcome<unknown, "no_progress" | "failed">>` (M2-S6-T13)
  - `SnapshotReport` in `src/shared/snapshot-report.ts`: `type SnapshotReport // zod: result "complete" | "incomplete" | "failed"; branch, head, snapshot, index: string | null; refs: SnapshotRef[]; omitted: OmittedItem[]; ignored: IgnoredFiles; nested: NestedReport[]; lfs: LfsData[]; failure?: string` (M3-S11-T01)
  - `NO_REPOSITORY` in `src/shared/snapshot-report.ts`: `const NO_REPOSITORY = "The workspace has no repository."` (M3-S11-T01)
  - `runGit` in `src/controller/git/run-git.ts`: `runGit(clock: Clock, call: { directory?: string; args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; transfer?: boolean }): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `mirrorPath` in `src/controller/git/mirror.ts`: `mirrorPath(directories: MindheadDirectories, projectId: string): string` (M1-S5-T02)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: { script?: SupervisorScript; hosts?: number; steps?: StartStep[]; faults?: StoreFaults }): Promise<LifecycleBench>` (M2-S7-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<ScriptedWorkspace>` (M3-S3-T03)

**Goal.** The controller gets the snapshot of a running workspace into the mirror, and earlier saved work stays until the new one is complete.

**Steps**
1. In `snapshot-report.ts`, export `SavedWork` with its zod schema. `mirror` is the absolute path of `mirrorPath`, `prefix` is `refs/mindhead/<workspace identifier>/`, `at` is `clock.now()` after the copy.
2. In `save-work.ts`, export `SnapshotDeps` and `makeSnapshotDeps`, which adds `fetchFromWorkspace` as `fetchRefs`. A test gives a different `fetchRefs`.
3. `saveRunningWork` sends `repo.snapshot` with `requestChange` and the operation identifier as `op`, and waits with `watchSnapshot(clock, snapshotEvents(link, operationId))`. A result that is not `success`, or a report with `result: "failed"`, gives `failure("snapshot_failed", <the cause>)`.
4. If `report.failure` is `NO_REPOSITORY`, the reason is `no_repository`. Parse the value with the schema of `SnapshotReport` first. A value that does not agree gives `failure("snapshot_failed", "The report of the supervisor is not readable.")`.
5. Call `fetchRefs` with `directory: "/workspace"`. Each entry of `report.refs` goes from `refs/mindhead/snapshot/<name>` to `refs/mindhead/<workspace identifier>/incoming/<operation identifier>/<name>`. An `unknown` goes back unchanged, a `failure` becomes `copy_failed`.
6. Read the commit of each incoming reference with `runGit` in the mirror. If one is absent or differs from the report, return `failure("copy_failed", ...)`.
7. In one `git update-ref --stdin` transaction, set `<prefix><name>` for each name. In it also delete each older `snapshot`, `branches/`, `tags/`, `stash/` and `nested/` name that the report does not have.
8. In each case, also after a failure, delete the incoming references of this operation.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-25: the saved work of a running workspace is below its prefix` | `tests/e2e/snapshot.test.ts` | The scripted harness runs `$ echo hi > new.txt`. After `saveRunningWork`, `git -C <mirror> for-each-ref --format=%(refname) refs/mindhead/<id>/` contains `refs/mindhead/<id>/snapshot`, and `git show refs/mindhead/<id>/snapshot:new.txt` prints `hi`. |
| `SNP-29: a second copy that stops keeps the first saved work` | `src/controller/snapshot/save-work.test.ts` | The bench supervisor sends the report of a real local repository, and `fetchRefs` copies from it. The second `fetchRefs` gives `failure("git_failed")`. The reference `snapshot` is still the first commit, and no reference has `incoming` in its name. |
| `SNP-29: a copy with a lost answer is unknown` | same | `fetchRefs` gives `unknown("connection_lost")`. The result is `unknown` with this cause, and `snapshot` is still the first commit. |
| `SNP-25: a false commit in the report is refused` | same | The report names 40 times `a` as the commit of `snapshot`. The result is `failure` with the reason `copy_failed`. |
| `SNP-25: a snapshot without progress for 3 minutes fails` | same | The bench supervisor sends one event with `bytesExamined: 1` and no other. The test clock moves 180000 ms. The result is `failure` with the reason `snapshot_failed`. |

**Acceptance**

```sh
bun test src/controller/snapshot/save-work.test.ts
bun test tests/e2e/snapshot.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The references of the saved work change in one transaction of git.
- [ ] A commit of `SavedWork` was read from the mirror, not only from the message of the supervisor.

**Common mistakes.** The mirror has more references of a workspace: `base` and `head` (GIT-5, GIT-25). Delete only the five kinds of names of step 7.

### M3-S11-T03 Keep the two versions and start no program of the repository

- Size: small
- Depends on: M3-S11-T02c
- Implements: SNP-4, SNP-5, SNP-38
- Read: docs/specs/workspaces/snapshot.md section 4.3 "The time of the index" and "The settings of the repository"
- Files: change `src/supervisor/snapshot/snapshot.ts`; change `src/supervisor/snapshot/safe-git.ts`; change `src/supervisor/snapshot/build-trees.ts`; create `src/supervisor/snapshot/hostile-repository.test.ts`
- Gives:
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { cwd: string; env?: Record<string, string>; stdin?: Uint8Array; timeLimitMs?: number | null; lfsProgram?: string }): Promise<Outcome<GitOutput, "git_failed">>`
  - `buildTrees` in `src/supervisor/snapshot/build-trees.ts`: `buildTrees(repo: string, options?: { limitBytes?: number; env?: Record<string, string>; lfsProgram?: string }): Promise<Outcome<{ indexTree: string; workTree: string; head: string | null; omitted: OmittedItem[]; ignored: IgnoredFiles }, "git_failed" | "conflict">>`
- Uses:
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { cwd: string; env?: Record<string, string>; stdin?: Uint8Array; timeLimitMs?: number | null }): Promise<Outcome<GitOutput, "git_failed">>` (M3-S10-T09)
  - `buildTrees` in `src/supervisor/snapshot/build-trees.ts`: `buildTrees(repo: string, options?: { limitBytes?: number; env?: Record<string, string> }): Promise<Outcome<{ indexTree: string; workTree: string; head: string | null; omitted: OmittedItem[]; ignored: IgnoredFiles }, "git_failed" | "conflict">>` (M3-S10-T10)
  - `takeSnapshot` in `src/supervisor/snapshot/snapshot.ts`: `takeSnapshot(repo: string, options?: SnapshotOptions): Promise<SnapshotReport>` (M3-S11-T01)
  - `SnapshotOptions` in `src/supervisor/snapshot/snapshot.ts`: `type SnapshotOptions = { limitBytes?: number; env?: Record<string, string>; timeLimitMs?: number | null; lfsProgram?: string; known?: string[]; onProgress?: (bytes: { examined: number; saved: number }) => void }` (M3-S11-T01)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** A snapshot has the staged and the unstaged version of a file, has the correct contents after a change in the same moment, and starts no hook, file monitor or filter of the repository.

**Steps**
1. In `takeSnapshot`, if `indexTree` differs from `workTree`, make a commit with `git commit-tree <indexTree> -p <head> -m index`. Put it into `report.index`, and give it to the snapshot commit as its last parent. If the two trees are equal, `index` is `null`.
2. In `safe-git.ts`, export `GIT_LFS_PROGRAM = "/usr/bin/git-lfs"`, the program of the base image, and add the option `lfsProgram` with this default.
3. For the filter name `lfs` only, `runSafeGit` sets `filter.lfs.clean` to `<lfsProgram> clean -- %f`, `filter.lfs.process` to an empty text and `filter.lfs.required` to `true`. Each other filter that the repository names stays disabled, as before.
4. Add `lfsProgram` to the options of `buildTrees`, and give it to each call of `runSafeGit`. `takeSnapshot` gives `options.lfsProgram` to `buildTrees`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-4: the staged and the unstaged version are in the snapshot` | `src/supervisor/snapshot/hostile-repository.test.ts` | Stage `one` in `f`, then write `two`. `git show <snapshot>:f` prints `two`, and `git show <index>:f` prints `one`. |
| `SNP-5: a change in the moment of the index is in the snapshot` | same | Stage `f` with `aaa`, write `bbb`, and set the same time on `f` and on `.git/index` with `utimes`. `git show <snapshot>:f` prints `bbb`. |
| `SNP-38: no hook, file monitor or filter starts` | same | The hooks `post-commit` and `reference-transaction`, a program in `core.fsmonitor` and a filter `x` with `clean` each run `touch <marker>-<name>`. After the snapshot, no file with the start `<marker>` exists. |
| `SNP-38: the snapshot has the contents of the disk` | same | The filter `x` has `clean = tr a b` and applies to `f`. `git show <snapshot>:f` prints `aaa`, the text of the disk. |
| `SNP-38: a Git LFS file uses the program of Mindhead` | same | `.gitattributes` has `*.bin filter=lfs`, and `filter.lfs.clean` of the repository runs `touch <marker>-lfs`. `lfsProgram` is a script that prints `pointer`. `git show <snapshot>:a.bin` prints `pointer`, and no marker exists. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/hostile-repository.test.ts
bun test src/supervisor/snapshot/snapshot.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each git command of `src/supervisor/snapshot/` goes through `runSafeGit`.
- [ ] `index` is `null` exactly if the staged files are equal to the working tree.

**Common mistakes.** A copy of the index with a newer time hides a change (SNP-5). `buildTrees` keeps the time: do not copy the index a second time.

### M3-S11-T04 Compare the snapshot with the disk

- Size: small
- Depends on: M3-S11-T03
- Implements: SNP-7, SNP-8, SNP-9, SNP-10
- Read: docs/specs/workspaces/snapshot.md section 4.4, the last three paragraphs
- Files: change `src/supervisor/snapshot/snapshot.ts`; create `src/supervisor/snapshot/snapshot-report.test.ts`
- Gives: none
- Uses:
  - `compareTree` in `src/supervisor/snapshot/compare-tree.ts`: `compareTree(repo: string, workTree: string, omitted: OmittedItem[]): Promise<Outcome<OmittedItem[], "git_failed">>` (M3-S10-T10)
  - `takeSnapshot` in `src/supervisor/snapshot/snapshot.ts`: `takeSnapshot(repo: string, options?: SnapshotOptions): Promise<SnapshotReport>` (M3-S11-T01)
  - `SnapshotReport` in `src/shared/snapshot-report.ts`: `type SnapshotReport // zod: result "complete" | "incomplete" | "failed"; branch, head, snapshot, index: string | null; refs: SnapshotRef[]; omitted: OmittedItem[]; ignored: IgnoredFiles; nested: NestedReport[]; lfs: LfsData[]; failure?: string` (M3-S11-T01)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** The report is `complete` only after a comparison with the disk. The exit code of git alone never gives `complete`.

**Steps**
1. In `takeSnapshot`, call `compareTree(repo, workTree, omitted)` after the commit is made. It gives one item for each difference between the disk and the tree that `omitted` does not explain.
2. Add these items to `omitted`. If a path is there two times, keep the first item.
3. Set `result` to `complete` only after `compareTree` gave `success` and `omitted` is empty. Set it to `incomplete` if `omitted` has an item.
4. If `compareTree` gives `failure` or `unknown`, return the failed report of T01 step 7. Do not return an empty list of changes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-7: the report is complete, incomplete or failed` | `src/supervisor/snapshot/snapshot-report.test.ts` | A usual repository gives `complete`. One with a file of the mode `000` gives `incomplete`. One whose object file of `HEAD` is cut to 0 bytes gives `failed`. |
| `SNP-8: each omitted item has its path and its cause` | same | The file `f` and the directory `d` have the mode `000`. `omitted` has two items with the paths `f` and `d`, and each `cause` has more than 0 characters. |
| `SNP-9: a new file beside bad items is saved` | same | The new file `ok` is adjacent to a file of the mode `000` and to a nested repository without a commit. `git show <snapshot>:ok` prints its contents. |
| `SNP-10: a git command that fails never reads as no changes` | same | `env.PATH` starts with a `git` script that counts its calls in a file and exits with 128 at call number `FAIL_AT`. One file is changed. For each `FAIL_AT` from 1 to the count of a run without a fault, `result` is `failed`, or the tree of the snapshot has the changed file. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/snapshot-report.test.ts
bun test src/supervisor/snapshot/hostile-repository.test.ts src/supervisor/snapshot/snapshot.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `12 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `result: "complete"` is set at one place, after `compareTree` gave `success`.
- [ ] The test for SNP-10 counts the git commands and does not have a fixed number.

**Common mistakes.** Git ends with exit code 0 when it cannot read a directory. Only the walk of the disk finds this. A test with the mode `000` cannot run as `root`: throw an error if `process.getuid?.()` is 0.

### M3-S11-T05 Report unreadable, large and ignored files

- Size: small
- Depends on: M3-S11-T04
- Implements: SNP-13, SNP-14, SNP-15, SNP-46
- Read: docs/specs/workspaces/snapshot.md section 4.4, the items "Unreadable file", "Unreadable directory" and "Large file"
- Files: change `src/supervisor/snapshot/snapshot.ts`; change `src/supervisor/snapshot/build-trees.ts`; create `src/supervisor/snapshot/special-files.test.ts`; change `tests/e2e/snapshot.test.ts`
- Gives: none
- Uses:
  - `buildTrees` in `src/supervisor/snapshot/build-trees.ts`: `buildTrees(repo: string, options?: { limitBytes?: number; env?: Record<string, string>; lfsProgram?: string }): Promise<Outcome<{ indexTree: string; workTree: string; head: string | null; omitted: OmittedItem[]; ignored: IgnoredFiles }, "git_failed" | "conflict">>` (M3-S11-T03)
  - `LARGE_FILE_LIMIT_BYTES` in `src/supervisor/snapshot/omitted-items.ts`: `const LARGE_FILE_LIMIT_BYTES = 1000000000` (M3-S10-T10)
  - `takeSnapshot` in `src/supervisor/snapshot/snapshot.ts`: `takeSnapshot(repo: string, options?: SnapshotOptions): Promise<SnapshotReport>` (M3-S11-T01)
  - `saveRunningWork` in `src/controller/snapshot/save-work.ts`: `saveRunningWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed">>` (M3-S11-T02c)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<ScriptedWorkspace>` (M3-S3-T03)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)

**Goal.** The report names the unreadable and the large files as omitted items, and the ignored files separately with their size.

**Steps**
1. In `takeSnapshot`, use `LARGE_FILE_LIMIT_BYTES` if the options have no `limitBytes`, and give the value to `buildTrees`. Only a unit test gives a different one.
2. In `build-trees.ts`, let a tracked file that is above the limit or not readable keep its version of the index in `workTree`. The file is still an item of `omitted`.
3. In `build-trees.ts`, make sure that an ignored file is never in `omitted`, also if it is large or not readable.
4. In `build-trees.ts`, count the size of each ignored file into `ignored.bytes`, also the files below an ignored directory. `ignored.paths` has the directory as one path that ends in `/`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-13: an unreadable file and directory are omitted items` | `src/supervisor/snapshot/special-files.test.ts` | After `chmod 000` on `f` and `d`, `omitted` has `{ path: "f", type: "unreadable_file" }` and `{ path: "d", type: "unreadable_directory" }`, and the modes of the two are still `000`. |
| `SNP-14 SNP-46: the limit divides saved from omitted files` | same | With `limitBytes: 1000`, a file of 1000 bytes is in the tree, and one of 1001 bytes is an item with `type: "large_file"` and `size: 1001`. |
| `SNP-46: a large tracked file keeps its staged version` | same | `f` has 10 bytes in the index and 1001 bytes on the disk. The tree has the version of 10 bytes, and `omitted` has `f`. |
| `SNP-15: ignored files have their own list and size` | same | The ignored files `.env` (300 bytes) and `out/a` (700 bytes) give `paths` `[".env", "out/"]` and `bytes: 1000`. `omitted` is empty. |
| `SNP-14 SNP-46: the limit is 1000000000 bytes` | `tests/e2e/snapshot.test.ts` | The agent runs `$ truncate -s 1000000000 a && truncate -s 1000000001 b`. After `saveRunningWork`, `git -C <mirror> cat-file -s refs/mindhead/<id>/snapshot:a` prints `1000000000`, and `omitted` has `b` with `size: 1000000001`. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/special-files.test.ts
bun test tests/e2e/snapshot.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number 1000000000 is in one constant of the product code.
- [ ] No code of `src/supervisor/snapshot/` changes a permission of a file.

**Common mistakes.** The tests must not run as `root`, because `root` can read each file. Throw an error if `process.getuid?.()` is 0.

### M3-S11-T06 Save other branches, tags and stashes

- Size: medium
- Depends on: M3-S11-T05
- Implements: SNP-16
- Read: docs/specs/workspaces/snapshot.md section 4.5 with table 1
- Files: create `src/supervisor/snapshot/other-commits.ts`; create `src/supervisor/snapshot/other-commits.test.ts`; change `src/supervisor/snapshot/snapshot.ts`; change `tests/e2e/snapshot.test.ts`
- Gives:
  - `listOtherCommits` in `src/supervisor/snapshot/other-commits.ts`: `listOtherCommits(repo: string, known: string[], options?: SnapshotOptions): Promise<Outcome<SnapshotRef[], "git_failed">>`
- Uses:
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { cwd: string; env?: Record<string, string>; stdin?: Uint8Array; timeLimitMs?: number | null; lfsProgram?: string }): Promise<Outcome<GitOutput, "git_failed">>` (M3-S11-T03)
  - `SnapshotRef` in `src/shared/snapshot-report.ts`: `type SnapshotRef = { name: string; commit: string }` (M3-S11-T01)
  - `SnapshotOptions` in `src/supervisor/snapshot/snapshot.ts`: `type SnapshotOptions = { limitBytes?: number; env?: Record<string, string>; timeLimitMs?: number | null; lfsProgram?: string; known?: string[]; onProgress?: (bytes: { examined: number; saved: number }) => void }` (M3-S11-T01)
  - `takeSnapshot` in `src/supervisor/snapshot/snapshot.ts`: `takeSnapshot(repo: string, options?: SnapshotOptions): Promise<SnapshotReport>` (M3-S11-T01)
  - `saveRunningWork` in `src/controller/snapshot/save-work.ts`: `saveRunningWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed">>` (M3-S11-T02c)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<ScriptedWorkspace>` (M3-S3-T03)

**Goal.** A commit that only a different branch, a tag or a stash leads to is in the saved work.

**Steps**
1. In `other-commits.ts`, export `listOtherCommits`. `known` has the commits that the mirror gave to the workspace.
2. For each branch other than the present one, run `git rev-list -1 <branch> --not <known>`. If it prints a line, return the name `branches/<branch>` with the commit of the branch.
3. For each tag that leads to a commit outside `known`, return `tags/<tag>`. The commit of an annotated tag is the identifier of its tag object. Return a tag of a tree or of a file always.
4. For each line of `git stash list --format=%H`, return `stash/<number>`. The newest one has the number 0.
5. In `takeSnapshot`, call it with `options.known`. If this is absent, `known` is the list of the commits of `git for-each-ref --format=%(objectname) refs/remotes/origin/`.
6. Set `refs/mindhead/snapshot/<name>` for each entry and add it to `report.refs`. Delete each name below `refs/mindhead/snapshot/` that is not in the new list.
7. If `listOtherCommits` gives `failure` or `unknown`, return the failed report of T01 step 7.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-16: a second branch, a tag and a stash are in the references` | `src/supervisor/snapshot/other-commits.test.ts` | A commit on the branch `feature/a`, one that only the tag `t1` leads to, and one stash give the names `branches/feature/a`, `tags/t1` and `stash/0`. |
| `SNP-16: an annotated tag keeps its tag object` | same | `git cat-file -t <commit of tags/t2>` prints `tag`. |
| `SNP-16: a branch without new commits is not sent` | same | The branch `old` is at a commit of `known`. The result has no name `branches/old`. |
| `SNP-16: a git command that fails is not an empty list` | same | `env.PATH` starts with a `git` that exits with 128. The result is `failure` with the reason `git_failed`. |
| `SNP-16: the saved work has the three commits` | `tests/e2e/snapshot.test.ts` | The agent makes a branch `b2`, a tag `t1` and a stash. After `saveRunningWork`, `git -C <mirror> cat-file -t refs/mindhead/<id>/<name>` prints `commit` for `branches/b2`, `tags/t1` and `stash/0`. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/other-commits.test.ts
bun test tests/e2e/snapshot.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The names agree with table 1 of the specification.
- [ ] A second snapshot after the deletion of the stash has no `stash/0` in the workspace and in the mirror.

### M3-S11-T07 Make a snapshot of each nested repository

- Size: medium
- Depends on: M3-S11-T06
- Implements: SNP-12, SNP-45
- Secondary: SNP-11
- Read: docs/specs/workspaces/snapshot.md section 4.4, the items "Nested repository with commits" and "Nested repository without a commit"
- Files: create `src/supervisor/snapshot/nested.ts`; create `src/supervisor/snapshot/nested.test.ts`; change `src/supervisor/snapshot/snapshot.ts`
- Gives:
  - `findNested` in `src/supervisor/snapshot/nested.ts`: `findNested(repo: string): Promise<Outcome<string[], "not_readable">>`
- Uses:
  - `takeSnapshot` in `src/supervisor/snapshot/snapshot.ts`: `takeSnapshot(repo: string, options?: SnapshotOptions): Promise<SnapshotReport>` (M3-S11-T01)
  - `SnapshotReport` in `src/shared/snapshot-report.ts`: `type SnapshotReport // zod: result "complete" | "incomplete" | "failed"; branch, head, snapshot, index: string | null; refs: SnapshotRef[]; omitted: OmittedItem[]; ignored: IgnoredFiles; nested: NestedReport[]; lfs: LfsData[]; failure?: string` (M3-S11-T01)
  - `NestedReport` in `src/shared/snapshot-report.ts`: `type NestedReport = { number: number; path: string; report: SnapshotReport }` (M3-S11-T01)
  - `SnapshotOptions` in `src/supervisor/snapshot/snapshot.ts`: `type SnapshotOptions = { limitBytes?: number; env?: Record<string, string>; timeLimitMs?: number | null; lfsProgram?: string; known?: string[]; onProgress?: (bytes: { examined: number; saved: number }) => void }` (M3-S11-T01)
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { cwd: string; env?: Record<string, string>; stdin?: Uint8Array; timeLimitMs?: number | null; lfsProgram?: string }): Promise<Outcome<GitOutput, "git_failed">>` (M3-S11-T03)
  - `OmittedItem` in `src/supervisor/snapshot/omitted-items.ts`: `type OmittedItem = { path: string; type: "nested_repository" | "unreadable_file" | "unreadable_directory" | "large_file" | "other"; size?: number; cause: string }` (M3-S10-T10)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** Each nested repository and submodule gets its own snapshot, or the report names it as an omitted item.

**Steps**
1. In `nested.ts`, export `findNested`. It walks the working tree and returns each directory other than `repo` that has a `.git` file or directory, at each depth, sorted by path, relative to `repo`. It does not follow a symbolic link and leaves out ignored directories.
2. In `takeSnapshot`, for each path of `findNested`, make a report of that directory with the same options and `known: []`, because the mirror does not have these commits. Do not look for nested repositories again in that call.
3. Put the reports into `nested`, with `number` from 1 in the sequence of the paths. The list is flat: a nested repository in a nested repository has its own number and its full path from `repo`.
4. Delete the item with the type `nested_repository` of `omitted` if the nested report for its path is `complete` or `incomplete`.
5. If a nested report is `failed`, keep one item with its path, the type `nested_repository` and the `failure` text as its cause. If it is `incomplete`, add its omitted items with the nested path and `/` in front of each path.
6. For each entry of the mode `160000` in `git ls-tree -r <snapshot>` without a nested report, for example a submodule whose directory is empty, add an item with the type `nested_repository` and the cause `only the commit identifier is saved` (SNP-12).
7. If `findNested` gives `failure`, return the failed report of T01 step 7. Calculate `result` after steps 4 to 6.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-11: nested repositories with and without a commit are saved` | `src/supervisor/snapshot/nested.test.ts` | `n0` has a file and no commit, `n1` has two commits, `sub` is a submodule. `nested` has 3 entries with `result` `complete`, and `git -C <dir> show <snapshot>:f` prints the file of each one. `result` of the main report is `complete`. |
| `SNP-12: a repository with only its identifier is an omitted item` | same | The directory of the submodule `sub` is empty. `omitted` has `sub` with the cause `only the commit identifier is saved`, and `result` is `incomplete`. |
| `SNP-45: a damaged nested repository is an omitted item` | same | The directory `n1/.git/objects` is empty. `omitted` has `n1` with the type `nested_repository`, `result` is `incomplete`, and the file `f` of the main repository is in the tree. |
| `SNP-11: a link to a directory outside is not followed` | same | `out` is a symbolic link to a repository in a different temporary directory. `nested` is empty. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/nested.test.ts
bun test src/supervisor/snapshot/omitted-items.test.ts src/supervisor/snapshot/checkpoint.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A checkpoint still reports each nested repository as an omitted item (SNP-67): the tests of M3-S10 have no change.

### M3-S11-T07b Copy the nested repositories into the mirror

- Size: small
- Depends on: M3-S11-T07
- Implements: SNP-11
- Read: docs/specs/workspaces/snapshot.md section 4.5 with table 1, the row `nested/<number>/`
- Files: change `src/controller/snapshot/save-work.ts`; change `src/controller/snapshot/save-work.test.ts`; change `tests/e2e/snapshot.test.ts`
- Gives: none
- Uses:
  - `saveRunningWork` in `src/controller/snapshot/save-work.ts`: `saveRunningWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed">>` (M3-S11-T02c)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace }` (M3-S11-T02c)
  - `fetchFromWorkspace` in `src/controller/git-flow/fetch-workspace.ts`: `fetchFromWorkspace(deps: LifecycleDeps, workspaceId: string, call: { directory: string; refs: { from: string; to: string }[] }): Promise<Outcome<true, "no_ref" | "bad_object" | "git_failed">>` (M3-S11-T02b)
  - `NestedReport` in `src/shared/snapshot-report.ts`: `type NestedReport = { number: number; path: string; report: SnapshotReport }` (M3-S11-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: { script?: SupervisorScript; hosts?: number; steps?: StartStep[]; faults?: StoreFaults }): Promise<LifecycleBench>` (M2-S7-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<ScriptedWorkspace>` (M3-S3-T03)

**Goal.** The files and the commits of each nested repository are in the mirror with the other saved work.

**Steps**
1. In `saveRunningWork`, before the fetch, check each `nested[].path` with the local function `nestedPathIsSafe(path: string): boolean`. It refuses an empty path, a path that starts with `/`, a part `..` or `.git`, and a control character.
2. A refused path gives `failure("copy_failed", "The path of a nested repository is not permitted.")`.
3. For each nested report with a snapshot, call `fetchRefs` with `directory: "/workspace/<path>"`. Each name goes from `refs/mindhead/snapshot/<name>` to `refs/mindhead/<workspace identifier>/incoming/<operation identifier>/nested/<number>/<name>`.
4. Treat these names as the names of the main report in the comparison of the commits, in the transaction and in the deletion of the incoming names. The final name is `<prefix>nested/<number>/<name>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-11: the mirror has the files and commits of each nested repository` | `tests/e2e/snapshot.test.ts` | The agent makes `n0` with a file and no commit, and `n1` with two commits. `git -C <mirror> show refs/mindhead/<id>/nested/1/snapshot:f` and `.../nested/2/snapshot:f` print the two files, and `git rev-list --count` of the second one prints `2`. |
| `SNP-11: a nested copy that fails keeps the old saved work` | `src/controller/snapshot/save-work.test.ts` | `fetchRefs` gives `failure` for `/workspace/n1`. The result is `copy_failed`, and all references below the prefix are the same as before. |
| `SNP-11: a nested path that leads out is refused` | same | The report has the path `../x`. The result is `copy_failed`, and `fetchRefs` was not called. |

**Acceptance**

```sh
bun test src/controller/snapshot/save-work.test.ts
bun test tests/e2e/snapshot.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The controller uses the nested path only as an argument of git in the container, never as a path on its own machine.

**Common mistakes.** The path comes from the agent. It is not trusted, also if the supervisor sends it.

### M3-S11-T08 List the Git LFS data of a snapshot

- Size: small
- Depends on: M3-S11-T07b
- Implements: none
- Secondary: SNP-47
- Read: docs/specs/workspaces/snapshot.md section 4.4, the item "Git LFS file"
- Files: create `src/supervisor/snapshot/lfs-list.ts`; create `src/supervisor/snapshot/lfs-list.test.ts`; change `src/supervisor/snapshot/snapshot.ts`
- Gives:
  - `listLfsData` in `src/supervisor/snapshot/lfs-list.ts`: `listLfsData(repo: string, refs: SnapshotRef[], known: string[], options: { limitBytes: number }): Promise<Outcome<{ objects: LfsData[]; omitted: OmittedItem[] }, "git_failed">>`
- Uses:
  - `SnapshotRef` in `src/shared/snapshot-report.ts`: `type SnapshotRef = { name: string; commit: string }` (M3-S11-T01)
  - `LfsData` in `src/shared/snapshot-report.ts`: `type LfsData = { oid: string; size: number; path: string }` (M3-S11-T01)
  - `OmittedItem` in `src/supervisor/snapshot/omitted-items.ts`: `type OmittedItem = { path: string; type: "nested_repository" | "unreadable_file" | "unreadable_directory" | "large_file" | "other"; size?: number; cause: string }` (M3-S10-T10)
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { cwd: string; env?: Record<string, string>; stdin?: Uint8Array; timeLimitMs?: number | null; lfsProgram?: string }): Promise<Outcome<GitOutput, "git_failed">>` (M3-S11-T03)
  - `takeSnapshot` in `src/supervisor/snapshot/snapshot.ts`: `takeSnapshot(repo: string, options?: SnapshotOptions): Promise<SnapshotReport>` (M3-S11-T01)
  - `listOtherCommits` in `src/supervisor/snapshot/other-commits.ts`: `listOtherCommits(repo: string, known: string[], options?: SnapshotOptions): Promise<Outcome<SnapshotRef[], "git_failed">>` (M3-S11-T06)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)

**Goal.** The report has each Git LFS object that the saved commits need and that the mirror did not give to the workspace.

**Steps**
1. In `lfs-list.ts`, export `listLfsData`. List the objects with `git rev-list --objects <refs> --not <known>`, and read the blobs of at most 1024 bytes with one `git cat-file --batch`.
2. A blob is a pointer if its first line is `version https://git-lfs.github.com/spec/v1`, and it has a line `oid sha256:<64 hexadecimal digits>` and a line `size <n>`. Each other blob has no effect.
3. If the size is above `limitBytes`, add an omitted item with the path, the type `large_file` and the size.
4. If the file `.git/lfs/objects/<first 2 digits>/<next 2 digits>/<oid>` is absent, add an omitted item with the type `other` and the cause `the Git LFS data is not in the workspace`.
5. Each other pointer goes into `objects`, one time for each `oid`.
6. In `takeSnapshot`, call it after `listOtherCommits`, also for a nested repository. Put `objects` into `report.lfs` and add `omitted` to the omitted items. A `failure` or `unknown` gives the failed report of T01 step 7.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-47: the list has the new Git LFS data` | `src/supervisor/snapshot/lfs-list.test.ts` | A commit has the pointer file `a.bin`, and the data of 5 bytes is in `.git/lfs/objects`. `objects` is `[{ oid, size: 5, path: "a.bin" }]`. With this commit in `known`, `objects` is `[]`. |
| `SNP-47: absent and large data are omitted items` | same | A pointer without data gives an item with the cause `the Git LFS data is not in the workspace`. A pointer with `size 1001` and `limitBytes: 1000` gives an item `large_file` with `size: 1001`. `objects` is `[]`. |
| `SNP-47: a text that only looks like a pointer is not one` | same | A file with the first line of a pointer and `oid sha256:xyz` gives no object and no item. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/lfs-list.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The code starts no Git LFS program: it only reads the pointers and the object directory.

### M3-S11-T08b Copy the Git LFS data of a snapshot

- Size: small
- Depends on: M3-S11-T08
- Implements: SNP-47
- Read: docs/specs/workspaces/snapshot.md section 4.4, the item "Git LFS file"
- Files: change `src/controller/git-flow/collect-lfs.ts`; change `src/controller/snapshot/save-work.ts`; change `src/controller/snapshot/save-work.test.ts`; change `tests/e2e/snapshot.test.ts`
- Gives:
  - `copyLfsObjects` in `src/controller/git-flow/collect-lfs.ts`: `copyLfsObjects(deps: LifecycleDeps, workspaceId: string, directory: string, objects: LfsData[]): Promise<Outcome<true, "absent_object" | "bad_hash">>`
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace; copyLfs: typeof copyLfsObjects }`
- Uses:
  - `collectLfsData` in `src/controller/git-flow/collect-lfs.ts`: `collectLfsData(workspaceId: string, from: string | null, to: string): Promise<Outcome<LfsObject[], "absent_object" | "bad_hash">>` (M3-S10-T08)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; directories: MindheadDirectories; locks: WorkspaceLocks; engine(hostId: string): HostEngine; link(workspaceId: string): WorkspaceLink; hostState(hostId: string): HostState }` (M2-S7-T01)
  - `LfsData` in `src/shared/snapshot-report.ts`: `type LfsData = { oid: string; size: number; path: string }` (M3-S11-T01)
  - `saveRunningWork` in `src/controller/snapshot/save-work.ts`: `saveRunningWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed">>` (M3-S11-T02c)
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace }` (M3-S11-T02c)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: { script?: SupervisorScript; hosts?: number; steps?: StartStep[]; faults?: StoreFaults }): Promise<LifecycleBench>` (M2-S7-T01)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { deps: LifecycleDeps; clock: TestClock; engine: FakeEngine; supervisor(workspaceId: string): TestSupervisor; addWorkspace(state: StoredState): Promise<string>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void>; cleanup(): Promise<void> }` (M2-S7-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<ScriptedWorkspace>` (M3-S3-T03)

**Goal.** The contents of a Git LFS file that only the workspace has are beside the mirror before the saved work counts as complete.

**Steps**
1. In `collect-lfs.ts`, move the part of `collectLfsData` that reads objects as a `tar` stream through the engine, checks each hash and stores them beside the mirror into `copyLfsObjects`. It reads from `<directory>/.git/lfs/objects`. Let `collectLfsData` call it.
2. `copyLfsObjects` asks only for objects that the store beside the mirror does not have. An `oid` that does not match `^[0-9a-f]{64}$` gives `failure("bad_hash", ...)` before it becomes a part of a path. A broken stream gives `unknown("connection_lost", ...)`.
3. In `save-work.ts`, add `copyLfs` to `SnapshotDeps` and to `makeSnapshotDeps`.
4. In `saveRunningWork`, before the transaction of the references, call `copyLfs` with `/workspace` and `report.lfs`, and with `/workspace/<path>` and the list `lfs` of each nested report. Do not call it for an empty list.
5. A `failure` gives `failure("copy_failed", ...)`, an `unknown` goes back unchanged. In the two cases, the old saved work stays.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-47: the full contents are beside the mirror` | `tests/e2e/snapshot.test.ts` | The agent runs `git lfs track "*.bin"` and commits `a.bin` of 2097152 random bytes. After `saveRunningWork`, the file `<data directory>/mirrors/lfs/objects/<aa>/<bb>/<oid>` has the SHA-256 `<oid>`. |
| `SNP-47: data with a wrong hash is refused` | `src/controller/snapshot/save-work.test.ts` | The engine rule of the bench gives a `tar` with other bytes for the object. The result is `failure` with the reason `copy_failed`, and the references below the prefix are the same as before. |
| `SNP-47: a lost answer keeps the old saved work` | same | `copyLfs` gives `unknown("connection_lost")`. The result is `unknown`, and the references below the prefix are the same as before. |

**Acceptance**

```sh
bun test src/controller/snapshot/save-work.test.ts
bun test tests/e2e/snapshot.test.ts
bun test src/controller/git-flow/collect-lfs.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; `5 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The Git LFS data has one store beside the mirror, the one of M3-S10-T05.
- [ ] The controller starts no Git LFS program.

### M3-S11-T09 Run the main container for a snapshot

- Size: medium
- Depends on: M3-S11-T08b
- Implements: SNP-40, SNP-41, SNP-50
- Read: docs/specs/workspaces/snapshot.md section 4.6, the paragraphs about the snapshot run; docs/specs/workspaces/lifecycle.md section 5 "States and transitions", the last three paragraphs before LFC-1
- Files: create `src/controller/snapshot/snapshot-run.ts`; create `src/controller/snapshot/snapshot-run.test.ts`; change `src/controller/lifecycle/start-steps.ts`; change `src/controller/snapshot/save-work.ts`
- Gives:
  - `startMainContainer` in `src/controller/lifecycle/start-steps.ts`: `startMainContainer(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<true, string>>`
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace; copyLfs: typeof copyLfsObjects; auditMain: (workspaceId: string) => Promise<Outcome<true, "audit_failed">> }`
  - `runForSnapshot` in `src/controller/snapshot/snapshot-run.ts`: `runForSnapshot(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed">>`
- Uses:
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(deps: LifecycleDeps): StartStep[]` (M2-S7-T01)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; directories: MindheadDirectories; locks: WorkspaceLocks; engine(hostId: string): HostEngine; link(workspaceId: string): WorkspaceLink; hostState(hostId: string): HostState }` (M2-S7-T01)
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace; copyLfs: typeof copyLfsObjects }` (M3-S11-T08b)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `saveRunningWork` in `src/controller/snapshot/save-work.ts`: `saveRunningWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed">>` (M3-S11-T02c)
  - `SavedWork` in `src/shared/snapshot-report.ts`: `type SavedWork = { mirror: string; prefix: string; report: SnapshotReport; at: number }` (M3-S11-T02c)
  - `createAudit` in `src/controller/containers/audit.ts`: `createAudit(deps: { engine: HostEngine; kernelReport: KernelReportSource; clock: Clock; record: (r: AuditResult) => Promise<Outcome<true>> }): Audit` (M2-S2-T07)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(workspaceId: string): { main: string; gate: string; engine: string; network: string; volumes: { code: string; home: string; owner: string; engine: string } }` (M2-S1-T08)
  - `stopContainers` in `src/controller/lifecycle/stop-containers.ts`: `stopContainers(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ allStopped: true }, "still_running">>` (M2-S7-T04)
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>` (M0-S2-T11)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: { script?: SupervisorScript; hosts?: number; steps?: StartStep[]; faults?: StoreFaults }): Promise<LifecycleBench>` (M2-S7-T01)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { deps: LifecycleDeps; clock: TestClock; engine: FakeEngine; supervisor(workspaceId: string): TestSupervisor; addWorkspace(state: StoredState): Promise<string>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void>; cleanup(): Promise<void> }` (M2-S7-T01)

**Goal.** The controller runs the main container of a stopped workspace for a short time, saves the work, starts no agent, and stops the container again.

**Steps**
1. In `start-steps.ts`, move the part of the step `containers` that makes and starts the main container into `startMainContainer`. It makes an absent container again with the same volumes and network, and starts it. It sends no command for the gate or the engine container. The step `containers` calls it.
2. In `save-work.ts`, add `auditMain` to `SnapshotDeps`. `makeSnapshotDeps` makes it from `createAudit` for one target: the main container of `workspaceNames` with the role `workspace`.
3. In `snapshot-run.ts`, export `runForSnapshot`. It runs in `runOperation` with the method `snapshot.run`, the workspace identifier as the object and the given operation identifier. The caller has the lock of the workspace.
4. First store `snapshotRun: true` in the workspace record (SNP-50). If this write fails, return `failure("container_failed", ...)` and send no engine command. Do not change the stored state.
5. Call `startMainContainer`, then `auditMain`, then open the link with `deps.link(workspaceId).start()`, then call `saveRunningWork`. Go to the next one only after `success`. Send no `term.open` (SNP-40).
6. A `failure` of `startMainContainer` or of the link gives `container_failed`. An `unknown` stays `unknown`. A result of `auditMain` that is not `success` gives `snapshot_failed`.
7. In each case, close the link and call `stopContainers` (SNP-41). After its `success`, store `snapshotRun: false` and return the result of the steps before. After `failure` or `unknown`, keep `snapshotRun: true` and return `unknown("no_answer", "The main container of the snapshot run possibly still runs.")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-40: a snapshot run opens no terminal` | `src/controller/snapshot/snapshot-run.test.ts` | A bench workspace in `stopped`, and a supervisor that sends a complete report. The result is `success`. `received()` of the supervisor has `repo.snapshot` and no `term.open`, and the agent-start mark is the same as before. |
| `SNP-41: the container is stopped again after the run` | same | One run with the report `complete` and one with `incomplete`. After each one, the last engine command that changes something is the `stop` of the main container, the stored state is `stopped` and `snapshotRun` is `false`. |
| `SNP-41: a stop without an answer keeps the mark` | same | The engine rule for `stop` and `inspect` hangs. The result is `unknown`, and `snapshotRun` is `true`. |
| `SNP-50: the mark is in the store before the first engine command` | same | The bench reads the record at the first engine command: `snapshotRun` is `true`. |
| `SNP-50: a mark that the store refuses starts nothing` | same | The bench has the fault `failAtWrite` for this write. The result is `failure` with the reason `container_failed`, and `commands()` has no new entry. |

**Acceptance**

```sh
bun test src/controller/snapshot/snapshot-run.test.ts
bun test src/controller/lifecycle/start.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code path of `runForSnapshot` sends `term.open` or changes the agent-start mark.
- [ ] `planReconciliation` of `src/controller/lifecycle/reconcile.ts` still gives `none` for a record with `snapshotRun: true`.

**Out of scope.** The audit that fails and the interrupted run (T10).

### M3-S11-T09b Save the work in each stored state

- Size: medium
- Depends on: M3-S11-T09
- Implements: SNP-39
- Secondary: SNP-40
- Read: docs/specs/workspaces/snapshot.md section 4.6, the paragraph that starts with "If an engine command fails after the snapshot"
- Files: change `src/shared/records/projects.ts`; change `src/controller/snapshot/save-work.ts`; change `src/controller/lifecycle/start.ts`; change `src/controller/snapshot/snapshot-run.test.ts`; create `tests/e2e/snapshot-run.test.ts`
- Gives:
  - `workspace.savedWork` in `src/shared/records/projects.ts`: `workspace record, new field savedWork?: SavedWork & { valid: boolean }`
  - `saveWork` in `src/controller/snapshot/save-work.ts`: `saveWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed" | "not_permitted">>`
- Uses:
  - `SavedWork` in `src/shared/snapshot-report.ts`: `type SavedWork = { mirror: string; prefix: string; report: SnapshotReport; at: number }` (M3-S11-T02c)
  - `SnapshotDeps` in `src/controller/snapshot/save-work.ts`: `type SnapshotDeps = LifecycleDeps & { fetchRefs: typeof fetchFromWorkspace; copyLfs: typeof copyLfsObjects; auditMain: (workspaceId: string) => Promise<Outcome<true, "audit_failed">> }` (M3-S11-T09)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `runForSnapshot` in `src/controller/snapshot/snapshot-run.ts`: `runForSnapshot(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed">>` (M3-S11-T09)
  - `saveRunningWork` in `src/controller/snapshot/save-work.ts`: `saveRunningWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed">>` (M3-S11-T02c)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, command: { by: "person" | "agent" | "controller" }): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: { script?: SupervisorScript; hosts?: number; steps?: StartStep[]; faults?: StoreFaults }): Promise<LifecycleBench>` (M2-S7-T01)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { deps: LifecycleDeps; clock: TestClock; engine: FakeEngine; supervisor(workspaceId: string): TestSupervisor; addWorkspace(state: StoredState): Promise<string>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void>; cleanup(): Promise<void> }` (M2-S7-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<ScriptedWorkspace>` (M3-S3-T03)

**Goal.** One function saves the work of a workspace that runs, that is stopped or that has an error, and the store knows if this saved work is still the newest.

**Steps**
1. In `projects.ts`, add the optional field `savedWork` to the workspace record, with the schema of `SavedWork` and the field `valid: boolean`.
2. In `save-work.ts`, export `saveWork`. It calls `saveRunningWork` for the stored state `running`, and `runForSnapshot` for `stopped`, `error` and `removing`. Each other state gives `failure("not_permitted", "The state <state> permits no snapshot.")`.
3. After a `success`, store `savedWork` with `valid: true`. If this write fails, return `failure("copy_failed", ...)`.
4. After a `failure` or an `unknown`, leave the earlier `savedWork` as it is.
5. In `startWorkspace`, set `savedWork.valid` to `false` in the transaction that stores `creating`, before the first engine command: a main container that runs can change the work.
6. `runForSnapshot` sets `savedWork.valid` to `false` in the write that sets `snapshotRun`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-39 SNP-40: a stopped workspace is saved without an agent` | `tests/e2e/snapshot-run.test.ts` | The agent writes `new.txt`. Stop the workspace and call `saveWork`. `git -C <mirror> show refs/mindhead/<id>/snapshot:new.txt` prints the text, and the log of the scripted harness has one start. |
| `SNP-39: a workspace whose main container is absent is saved` | same | Remove the main container with `rm` of the engine, then call `saveWork`. The mirror has `new.txt`. |
| `SNP-39: a workspace in error is saved` | `src/controller/snapshot/snapshot-run.test.ts` | A bench workspace in `error` gives `success`, and the stored state is still `error`. |
| `SNP-39: a start makes the saved work old` | same | After `saveWork`, `savedWork.valid` is `true`. At the first engine command of `startWorkspace`, it is `false`. |

**Acceptance**

```sh
bun test src/controller/snapshot/snapshot-run.test.ts
bun test tests/e2e/snapshot-run.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `valid: true` is written at one place, after the transaction of the references in the mirror.

### M3-S11-T10 End a snapshot run that fails or is interrupted

- Size: small
- Depends on: M3-S11-T09b
- Implements: SNP-51, SNP-52
- Read: docs/specs/workspaces/snapshot.md section 5 "Snapshot run"; docs/specs/workspaces/lifecycle.md section 4.8
- Files: change `src/controller/snapshot/snapshot-run.ts`; change `src/controller/snapshot/snapshot-run.test.ts`; change `src/controller/lifecycle/host-events.ts`; change `tests/e2e/snapshot-run.test.ts`
- Gives:
  - `endInterruptedRuns` in `src/controller/snapshot/snapshot-run.ts`: `endInterruptedRuns(deps: LifecycleDeps, hostId: string): Promise<Outcome<string[], "container_failed">>`
- Uses:
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>` (M0-S2-T11)
  - `runForSnapshot` in `src/controller/snapshot/snapshot-run.ts`: `runForSnapshot(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed">>` (M3-S11-T09)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; directories: MindheadDirectories; locks: WorkspaceLocks; engine(hostId: string): HostEngine; link(workspaceId: string): WorkspaceLink; hostState(hostId: string): HostState }` (M2-S7-T01)
  - `stopContainers` in `src/controller/lifecycle/stop-containers.ts`: `stopContainers(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ allStopped: true }, "still_running">>` (M2-S7-T04)
  - `reconcileHost` in `src/controller/lifecycle/reconcile.ts`: `reconcileHost(deps: LifecycleDeps, hostId: string, list: Outcome<ContainerReport[]>): Promise<void>` (M2-S8-T04)
  - `onHostOnline` in `src/controller/lifecycle/host-events.ts`: `onHostOnline(deps: LifecycleDeps, hostId: string): Promise<void>` (M2-S8-T09)
  - `saveWork` in `src/controller/snapshot/save-work.ts`: `saveWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed" | "not_permitted">>` (M3-S11-T09b)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: { script?: SupervisorScript; hosts?: number; steps?: StartStep[]; faults?: StoreFaults }): Promise<LifecycleBench>` (M2-S7-T01)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { deps: LifecycleDeps; clock: TestClock; engine: FakeEngine; supervisor(workspaceId: string): TestSupervisor; addWorkspace(state: StoredState): Promise<string>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void>; cleanup(): Promise<void> }` (M2-S7-T01)
  - `runControllerChild` in `src/testing/lifecycle-bench.ts`: `runControllerChild(script: string): Promise<{ kill(): Promise<void>; waitFor(text: string): Promise<void> }>` (M2-S7-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<ScriptedWorkspace>` (M3-S3-T03)

**Goal.** A main container that failed the audit does not continue, and a new controller stops the run that an old one left.

**Steps**
1. In `runForSnapshot`, if `auditMain` does not give `success`, call `stopContainers` before each other request. Return `failure("snapshot_failed", "The audit of the snapshot run failed: <message of the audit>")`.
2. Export `endInterruptedRuns`. For each workspace record of the host with `snapshotRun: true` and no snapshot run in this process, it calls `stopContainers` in the lock of the workspace. After `success`, it stores `snapshotRun: false`. It returns the workspace identifiers.
3. A `failure` of `stopContainers` gives `failure("container_failed", ...)`, and `unknown` stays `unknown`. In the two cases, `snapshotRun` stays `true`.
4. In `host-events.ts`, call `endInterruptedRuns` in `onHostOnline` and at each host check, before `reconcileHost`. A host that did not answer thus gets a new try at its next host check.
5. Do not start the run again: the removal needs a new request. `runOperation` gives `unknown("interrupted")` for the old operation identifier.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-52: an audit that fails stops the container and fails the snapshot` | `src/controller/snapshot/snapshot-run.test.ts` | `auditMain` gives `failure("audit_failed", "capabilities")`. The result is `failure` with the reason `snapshot_failed` and a message that ends in `capabilities`. `commands()` ends with the `stop`, and the supervisor received no `repo.snapshot`. |
| `SNP-52: an audit without an answer also fails the snapshot` | same | `auditMain` gives `unknown("timeout")`. The result is `failure` with the reason `snapshot_failed`, and `commands()` has the `stop`. |
| `SNP-51: a host without an answer keeps the mark` | same | The engine rule for `stop` and `inspect` hangs. `endInterruptedRuns` gives `unknown`, and `snapshotRun` is `true`. |
| `SNP-51: a new controller stops the run of the old one` | `tests/e2e/snapshot-run.test.ts` | A script calls `saveWork` in `runControllerChild`. End it with `SIGKILL` when the main container runs, and start a new controller. The main container does not run, the stored state is `stopped`, and the log of the scripted harness has one start. |

**Acceptance**

```sh
bun test src/controller/snapshot/snapshot-run.test.ts
bun test tests/e2e/snapshot-run.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `endInterruptedRuns` runs before `reconcileHost` for the same host.
- [ ] The stored state is the same before and after an interrupted run.

### M3-S11-T11 Write the removal record

- Size: medium
- Depends on: M3-S11-T10
- Implements: SNP-26, SNP-27, SNP-28
- Read: docs/specs/workspaces/snapshot.md section 4.5; docs/specs/interfaces/server-interface.md section 4 table 16, row `Removal`
- Files: change `src/shared/records/runs.ts`; change `src/controller/caller.ts`; create `src/controller/snapshot/removal-record.ts`; create `src/controller/snapshot/removal-record.test.ts`
- Gives:
  - `Caller` in `src/controller/caller.ts`: `type Caller = { kind: "person" } | { kind: "agent"; workspaceId: string } | { kind: "orchestrator"; workspaceId: string } | { kind: "automatic"; name: string }`
  - `removalRecord` in `src/shared/records/runs.ts`: `removalRecord [workspaceId]: { name; projectId; hostId; lastState; actor: string; reason; removedAt; taskId?; mirror: string; savedWorkRef?; omitted: OmittedItem[]; confirmedLoss?: string; hostLost: boolean; report?: SnapshotReport }`
  - `makeRemovalRecord` in `src/controller/snapshot/removal-record.ts`: `makeRemovalRecord(workspace: WorkspaceRecord, input: { by: Caller; reason?: string; at: number; savedWork: SavedWork | null; confirmedLoss?: string; hostLost: boolean; mirror: string }): RemovalRecord`
  - `removalAnswer` in `src/controller/snapshot/removal-record.ts`: `removalAnswer(workspaceId: string, record: RemovalRecord): Removal`
- Uses:
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: Caller, action: string): Outcome<true, "person_only">` (M1-S5-T07)
  - `removalRecord` in `src/shared/records/runs.ts`: `removalRecord [workspaceId]: { name; projectId; hostId; lastState; actor: string; reason; removedAt; taskId?; savedWorkRef?; omitted: string[]; confirmedLoss?: string; hostLost: boolean }` (M0-S3-T05)
  - `removeWorkspaceRecords` in `src/controller/data-model/remove.ts`: `removeWorkspaceRecords(store: Store, workspaceId: string, removal: RemovalRecord): Promise<Outcome<true, "not_saved">>` (M0-S3-T09)
  - `Caller` in `src/controller/caller.ts`: `type Caller = { kind: "person" } | { kind: "agent"; workspaceId: string }` (M1-S5-T07)
  - `SavedWork` in `src/shared/snapshot-report.ts`: `type SavedWork = { mirror: string; prefix: string; report: SnapshotReport; at: number }` (M3-S11-T02c)
  - `SnapshotReport` in `src/shared/snapshot-report.ts`: `type SnapshotReport // zod: result "complete" | "incomplete" | "failed"; branch, head, snapshot, index: string | null; refs: SnapshotRef[]; omitted: OmittedItem[]; ignored: IgnoredFiles; nested: NestedReport[]; lfs: LfsData[]; failure?: string` (M3-S11-T01)
  - `OmittedItem` in `src/supervisor/snapshot/omitted-items.ts`: `type OmittedItem = { path: string; type: "nested_repository" | "unreadable_file" | "unreadable_directory" | "large_file" | "other"; size?: number; cause: string }` (M3-S10-T10)
  - `Removal` in `src/shared/api/workspaces.ts`: `type Removal // zod, the fields of the row Removal of table 16 of docs/specs/interfaces/server-interface.md` (M3-S2-T11)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: { stateDirectory: string; kinds: readonly RecordKind<unknown>[]; clock: Clock; faults?: StoreFaults }): Promise<Outcome<Store, string>>` (M0-S2-T03)
  - `StoreFaults` in `src/controller/store/faults.ts`: `type StoreFaults = { failAtWrite?: number; killAtWrite?: number }` (M0-S2-T03)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)

**Goal.** A removal record tells where the saved work is, what it does not contain, or that there is no saved work.

**Steps**
1. In `runs.ts`, change the removal record to the fields of `Gives`: `omitted` is a list of `OmittedItem`, `mirror` and `report` are new. `report` is there because a recovery needs it. `savedWorkRef` is the prefix `refs/mindhead/<workspace identifier>/`.
2. In `caller.ts`, add the two kinds `orchestrator` and `automatic` to `Caller`. `onlyPerson` refuses them, as it refuses an agent.
3. In `removal-record.ts`, export the pure function `makeRemovalRecord`. `actor` is `person`, `agent <workspace identifier>`, `orchestrator <workspace identifier>` or `automatic <name>`.
4. With `savedWork: null`, `savedWorkRef` and `report` are absent and `omitted` is `[]`: this is the fact that there is no saved work (SNP-28). `confirmedLoss` has the text of the loss that the person confirmed.
5. Export `removalAnswer`. It gives the type `Removal`: `id` is the workspace identifier, `at` is `removedAt`, `by` is `actor`, `why` is `reason`, `state` is `lastState`, `saved` is `savedWorkRef`, and `lossConfirmed` is `true` if `confirmedLoss` is there.
6. Do not write the record here. `removeWorkspaceRecords` of the data model does it: one transaction deletes the workspace record with its records and writes the removal record.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-26: the answer is enough to read the files` | `src/controller/snapshot/removal-record.test.ts` | A bare repository has the reference `refs/mindhead/w1/snapshot` with the file `f`. With only the values of `removalAnswer`, `git -C <mirror> show <saved>snapshot:f` prints the file. |
| `SNP-27: the record keeps the reference and the omitted items` | same | Save a record with `omitted` `[{ path: "big", type: "large_file", size: 1000000001, cause: "limit" }]` through `removeWorkspaceRecords`. Close the store and open it again. `savedWorkRef` is `refs/mindhead/w1/` and `omitted` is the same list. |
| `SNP-28: a removal without saved work says so` | same | With `savedWork: null` and `confirmedLoss: "The snapshot failed: no space"`, the record has no field `savedWorkRef`. The answer has no field `saved` and `lossConfirmed: true`. |
| `SNP-27: the store has the workspace or the removal record` | same | Call `removeWorkspaceRecords` with `failAtWrite` 1, 2 and so on up to the count of writes. After each `failure`, the workspace record is there and the removal record is absent. |

**Acceptance**

```sh
bun test src/controller/snapshot/removal-record.test.ts
bun test src/controller/data-model/workspace-records.test.ts src/controller/data-model/remove.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `removeWorkspaceRecords` is the only function that deletes a workspace record together with its records.
- [ ] The build tree has one type for the source of a command: `Caller`.

**Out of scope.** The deletion of the containers and the volumes, and the command `mindhead rm` (M3-S12).

### M3-S11-T12 List, keep and delete saved work

- Size: medium
- Depends on: M3-S11-T11
- Implements: SNP-61, SNP-63, SNP-69
- Secondary: TST-7
- Read: docs/specs/workspaces/snapshot.md section 4.5; docs/specs/interfaces/data-model.md requirements DAT-37 and DAT-38
- Files: create `src/controller/snapshot/saved-work-list.ts`; create `src/controller/snapshot/saved-work-list.test.ts`; create `src/testing/run-with-answer.ts`; create `src/testing/run-with-answer.test.ts`
- Gives:
  - `listRemovals` in `src/controller/snapshot/saved-work-list.ts`: `listRemovals(deps: LifecycleDeps): Promise<(Removal & { bytes?: number })[]>`
  - `deleteRemoval` in `src/controller/snapshot/saved-work-list.ts`: `deleteRemoval(deps: LifecycleDeps, workspaceId: string, options: { work: boolean; loss: boolean }, caller: Caller): Promise<Outcome<true, "person_only" | "not_found" | "loss_not_confirmed" | "not_saved" | "git_refused">>`
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; directories: MindheadDirectories; locks: WorkspaceLocks; engine(hostId: string): HostEngine; link(workspaceId: string): WorkspaceLink; hostState(hostId: string): HostState }` (M2-S7-T01)
  - `Removal` in `src/shared/api/workspaces.ts`: `type Removal // zod, the fields of the row Removal of table 16 of docs/specs/interfaces/server-interface.md` (M3-S2-T11)
  - `removalAnswer` in `src/controller/snapshot/removal-record.ts`: `removalAnswer(workspaceId: string, record: RemovalRecord): Removal` (M3-S11-T11)
  - `removalRecord` in `src/shared/records/runs.ts`: `removalRecord [workspaceId]: { name; projectId; hostId; lastState; actor: string; reason; removedAt; taskId?; mirror: string; savedWorkRef?; omitted: OmittedItem[]; confirmedLoss?: string; hostLost: boolean; report?: SnapshotReport }` (M3-S11-T11)
  - `deleteRemovalRecord` in `src/controller/data-model/remove.ts`: `deleteRemovalRecord(store: Store, workspaceId: string, options: { work: boolean; lossConfirmed: boolean }, deleteSavedWork: (ref: string) => Promise<Outcome<true>>): Promise<Outcome<true, "loss_not_confirmed" | "not_saved">>` (M0-S3-T09)
  - `Caller` in `src/controller/caller.ts`: `type Caller = { kind: "person" } | { kind: "agent"; workspaceId: string } | { kind: "orchestrator"; workspaceId: string } | { kind: "automatic"; name: string }` (M3-S11-T11)
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: Caller, action: string): Outcome<true, "person_only">` (M1-S5-T07)
  - `runGit` in `src/controller/git/run-git.ts`: `runGit(clock: Clock, call: { directory?: string; args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; transfer?: boolean }): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `mirrorPath` in `src/controller/git/mirror.ts`: `mirrorPath(directories: MindheadDirectories, projectId: string): string` (M1-S5-T02)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: { script?: SupervisorScript; hosts?: number; steps?: StartStep[]; faults?: StoreFaults }): Promise<LifecycleBench>` (M2-S7-T01)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { deps: LifecycleDeps; clock: TestClock; engine: FakeEngine; supervisor(workspaceId: string): TestSupervisor; addWorkspace(state: StoredState): Promise<string>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void>; cleanup(): Promise<void> }` (M2-S7-T01)

**Goal.** The controller knows each saved work with its size, and only a command of a person deletes the selected one.

**Steps**
1. In `saved-work-list.ts`, export `listRemovals`. It gives `removalAnswer` for each removal record, the newest first, and `bytes`.
2. `bytes` is the output of `git rev-list --objects --disk-usage --glob='refs/mindhead/<id>/*' --not --exclude='refs/mindhead/<id>/*' --all` in the mirror, plus the sizes of `report.lfs`. Without saved work it is 0. If git gives no number, the field `bytes` is absent (addition to the specification).
3. Export `deleteRemoval`. It calls `onlyPerson` first, thus an agent, an orchestrator and an automatic operation get `failure("person_only", ...)` before a read of the mirror (SNP-63).
4. It calls `deleteRemovalRecord` with `work` and `loss`. Its function `deleteSavedWork` deletes all references below `refs/mindhead/<id>/` in one `git update-ref --stdin` transaction with `runGit`. The record goes away only after this `success`.
5. Create `src/testing/run-with-answer.ts` with `runWithAnswer`. It starts the program in a pseudo terminal with the option `terminal` of `Bun.spawn`. It types the next answer and Enter after each output that ends in `[y/N] ` or in the text `password: `. An absent program gives `not_found`, `timeoutMs` (default 30000) gives `unknown("timeout")`.
6. If the file is the main program, it reads `<answer> -- <program> <arguments>`, prints the output and ends with the exit code of the program, so that a shell script can use it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-61: saved work stays for a year` | `src/controller/snapshot/saved-work-list.test.ts` | Move the test clock 31536000000 ms, let the controller do one host check, and run `git gc --prune=now` in the mirror. `git show refs/mindhead/<id>/snapshot:f` still prints the file. |
| `SNP-61: the list has each saved work with its size` | same | Two removal records with saved files of 1000 and 100000 random bytes. The list has two entries with their names and times, and `bytes` of the second one is above 100000. |
| `SNP-63: only a person can delete saved work` | same | `deleteRemoval` with each of the kinds `agent`, `orchestrator` and `automatic` gives `failure` with the reason `person_only`, and `git for-each-ref` prints the same lines as before. |
| `SNP-69: a deletion removes only the selected saved work` | same | Delete the first of two with `{ work: true, loss: true }`. `git for-each-ref refs/mindhead/` prints only the references of the second one. |
| `SNP-69: a deletion without a loss confirmation is refused` | same | `{ work: true, loss: false }` gives `failure` with the reason `loss_not_confirmed`, and the references stay. |
| `TST-7: runWithAnswer types each answer after its question` | `src/testing/run-with-answer.test.ts` | `sh -c 'printf "A? [y/N] "; read a; printf "B? [y/N] "; read b; echo "$a-$b"; exit 3'` with the answers `y` and `n` gives the exit code 3, and `output` contains `y-n`. |

**Acceptance**

```sh
bun test src/controller/snapshot/saved-work-list.test.ts src/testing/run-with-answer.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No timer and no age limit deletes a reference below `refs/mindhead/`.
- [ ] `grep -rn 'refs/mindhead' src/controller/git` shows no deletion.

**Out of scope.** The Git LFS data of a deleted saved work stays beside the mirror.

### M3-S11-T12b Serve the list and the deletion of saved work

- Size: medium
- Depends on: M3-S11-T12
- Implements: none
- Secondary: SNP-62, SNP-69
- Read: docs/specs/interfaces/server-interface.md section 4 tables 7 and 20, the rows `removal.list`, `removal.delete` and `workspace.fromRemoval`
- Files: create `src/shared/api/removals.ts`; create `src/controller/snapshot/calls.ts`; create `src/controller/snapshot/calls.test.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `removal.list` in `src/shared/api/removals.ts`: `removal.list({}): { removals: (Removal & { bytes?: number })[] }`
  - `removal.delete` in `src/shared/api/removals.ts`: `removal.delete({ id: string; work?: boolean; effect: string; loss?: boolean }): null`
  - `workspace.fromRemoval` in `src/shared/api/removals.ts`: `workspace.fromRemoval({ removedId: string; prompt?: string; name?: string; hostId?: string; harness?: string; model?: string }): Workspace`
  - `removalHandlers` in `src/controller/snapshot/calls.ts`: `removalHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; lifecycle: LifecycleDeps; hosts: HostService; effects: Effects; stop(): Promise<void> }` (M0-S4-T01)
  - `Effects` in `src/controller/server-interface/effects.ts`: `class Effects { register(method: string, read: (params: unknown) => Promise<Outcome<{ items: EffectItem[]; losses: OmittedItem[]; failure?: string }, ErrorCode>>): void; check(method: string, params: unknown, effect: string): Promise<Outcome<true, ErrorCode>> }` (M3-S2-T09)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `listRemovals` in `src/controller/snapshot/saved-work-list.ts`: `listRemovals(deps: LifecycleDeps): Promise<(Removal & { bytes?: number })[]>` (M3-S11-T12)
  - `deleteRemoval` in `src/controller/snapshot/saved-work-list.ts`: `deleteRemoval(deps: LifecycleDeps, workspaceId: string, options: { work: boolean; loss: boolean }, caller: Caller): Promise<Outcome<true, "person_only" | "not_found" | "loss_not_confirmed" | "not_saved" | "git_refused">>` (M3-S11-T12)
  - `Removal` in `src/shared/api/workspaces.ts`: `type Removal // zod, the fields of the row Removal of table 16 of docs/specs/interfaces/server-interface.md` (M3-S2-T11)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: { script?: SupervisorScript; hosts?: number; steps?: StartStep[]; faults?: StoreFaults }): Promise<LifecycleBench>` (M2-S7-T01)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { deps: LifecycleDeps; clock: TestClock; engine: FakeEngine; supervisor(workspaceId: string): TestSupervisor; addWorkspace(state: StoredState): Promise<string>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void>; cleanup(): Promise<void> }` (M2-S7-T01)

**Goal.** A client gets the list of the removal records and deletes one after it saw the effect.

**Steps**
1. In `src/shared/api/removals.ts`, define the three methods of `Gives` with `defineMethod`. The classes are `read` for `removal.list`, `record` for `removal.delete` and `host` for `workspace.fromRemoval`.
2. In `calls.ts`, export `removalHandlers` with `removal.list` and `removal.delete`. `workspace.fromRemoval` gets its handler in T14c. Until then, the product answers `function-not-available`.
3. In `removalHandlers`, call `controller.effects.register("removal.delete", ...)`. The effect has one item `{ kind: "removal", id, name, action: "delete" }`. With `work: true`, it also has one item `{ kind: "reference", id: <reference>, name: <reference>, action: "delete" }` for each git reference below the prefix.
4. The handler of `removal.delete` first calls `controller.effects.check` with the parameters and `effect`, then `deleteRemoval` with the caller `{ kind: "person" }`.
5. Map the reasons: `not_found` gives `object-not-known`, `loss_not_confirmed` gives `loss-not-confirmed`, `not_saved` gives `store-not-writable`, and each other one gives `internal-error`.
6. Add `removalHandlers` to `productHandlers` in `src/controller/server-interface/state.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-62: removal.list gives the workspace, the time and the size` | `src/controller/snapshot/calls.test.ts` | One removal record with saved work. The answer has one entry with `name`, `at` and a `bytes` above 0. |
| `SNP-69: removal.delete needs the present effect` | same | Get the effect, add a second reference below the prefix, and call with the old effect. The result is `failure` with the reason `effect-changed`, and the references stay. |
| `SNP-69: removal.delete of the work needs the loss confirmation` | same | `work: true` with the present effect and without `loss` gives `failure` with the reason `loss-not-confirmed`. With `loss: true` it gives `success`, and `git for-each-ref refs/mindhead/<id>/` prints nothing. |

**Acceptance**

```sh
bun test src/controller/snapshot/calls.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/controller/snapshot/calls.ts` calculates no effect identifier itself.

### M3-S11-T12c Show and delete saved work from the command line

- Size: small
- Depends on: M3-S11-T12b
- Implements: SNP-62
- Secondary: SNP-69
- Read: docs/specs/interfaces/command-line.md section 4, the rows `removed` and `removed rm`
- Files: create `src/cli/commands/removed.ts`; create `src/cli/commands/removed.test.ts`; change `src/cli/command.ts`
- Gives:
  - `mindhead removed` in `src/cli/commands/removed.ts`: `mindhead removed`
  - `mindhead removed rm` in `src/cli/commands/removed.ts`: `mindhead removed rm <workspace> [--work]`
  - `REMOVED_COMMANDS` in `src/cli/commands/removed.ts`: `const REMOVED_COMMANDS: CommandSpec[]`
- Uses:
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `confirmEffect` in `src/cli/confirm.ts`: `confirmEffect(client: ApiClient, method: string, params: object, context: CliContext): Promise<Outcome<string, "refused" | "waits" | ErrorCode>>` (M3-S2-T09)
  - `confirmResult` in `src/cli/confirm.ts`: `confirmResult(outcome: Outcome<string, string>): CommandResult` (M3-S2-T09)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: { id: string; name: string }[]): Outcome<{ id: string; name: string }, "absent" | "ambiguous">` (M3-S2-T05)
  - `table` in `src/cli/output.ts`: `table(columns: string[], rows: string[][]): string` (M3-S2-T04)
  - `removal.list` in `src/shared/api/removals.ts`: `removal.list({}): { removals: (Removal & { bytes?: number })[] }` (M3-S11-T12b)
  - `removal.delete` in `src/shared/api/removals.ts`: `removal.delete({ id: string; work?: boolean; effect: string; loss?: boolean }): null` (M3-S11-T12b)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean }): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)

**Goal.** A person sees each saved work with its workspace, time and size, and deletes the selected one after a question.

**Steps**
1. In `removed.ts`, export `REMOVED_COMMANDS` with `removed` and `removed rm`, and add the list to `COMMANDS` in `src/cli/command.ts`.
2. `mindhead removed` calls `removal.list` and prints `table` with the columns `WORKSPACE`, `PROJECT`, `REMOVED`, `REFERENCE` and `SIZE`.
3. `PROJECT` is the name from the method `state`, or the identifier if the project is absent. `REMOVED` is the time in the ISO form in UTC. `REFERENCE` is `saved`, or `no saved work` if it is absent. `SIZE` is the number of bytes with the word `bytes`, or `not known` if `bytes` is absent.
4. `mindhead removed rm <workspace> [--work]` finds the removal record with `selectWorkspace` on the names of `removal.list`. If more than one record has the name, it prints each one with its time and its identifier and ends with a failure.
5. Call `confirmEffect` for `removal.delete`. After its `success`, send `removal.delete` with the effect, and with `loss: true` only if the option `--work` is there. For each other result, return `confirmResult`.
6. After a success, print `The removal record of <name> is deleted.` With `--work`, print `The removal record and the saved work of <name> are deleted.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-62: mindhead removed lists the saved work` | `src/cli/commands/removed.test.ts` | A real server on a store with two removal records, one without saved work. `mindhead removed` exits with 0, and its output has the two names, `bytes` in one row and `no saved work` in the other. |
| `SNP-62: a size that is not known has the words` | same | The mirror directory of one record is absent. Its row has `not known` in the column `SIZE`. |
| `SNP-69: the command deletes only after the answer yes` | same | `runWithAnswer` runs `mindhead removed rm red --work`. With the answer `n`, the references stay and the exit code is 1. With `y`, `git for-each-ref refs/mindhead/<id of red>/` prints nothing and the exit code is 0. |

**Acceptance**

```sh
bun test src/cli/commands/removed.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `loss: true` is sent only after `confirmEffect` gave `success`.

**Out of scope.** `mindhead removed --projects` (M3-S12).

### M3-S11-T13 Put saved work back into a repository

- Size: medium
- Depends on: M3-S11-T12c
- Implements: SNP-65
- Read: docs/specs/workspaces/snapshot.md section 4.5, the paragraphs about the recovery, and section 4.3
- Files: create `src/supervisor/snapshot/recover.ts`; create `src/supervisor/snapshot/recover.test.ts`
- Gives:
  - `RECOVERY_REFS` in `src/supervisor/snapshot/recover.ts`: `const RECOVERY_REFS = "refs/mindhead/recovery/"`
  - `recoverWork` in `src/supervisor/snapshot/recover.ts`: `recoverWork(repo: string, report: SnapshotReport, branch: string, options?: SnapshotOptions): Promise<Outcome<true, "git_failed" | "bad_report" | "not_empty">>`
- Uses:
  - `SnapshotReport` in `src/shared/snapshot-report.ts`: `type SnapshotReport // zod: result "complete" | "incomplete" | "failed"; branch, head, snapshot, index: string | null; refs: SnapshotRef[]; omitted: OmittedItem[]; ignored: IgnoredFiles; nested: NestedReport[]; lfs: LfsData[]; failure?: string` (M3-S11-T01)
  - `SnapshotOptions` in `src/supervisor/snapshot/snapshot.ts`: `type SnapshotOptions = { limitBytes?: number; env?: Record<string, string>; timeLimitMs?: number | null; lfsProgram?: string; known?: string[]; onProgress?: (bytes: { examined: number; saved: number }) => void }` (M3-S11-T01)
  - `takeSnapshot` in `src/supervisor/snapshot/snapshot.ts`: `takeSnapshot(repo: string, options?: SnapshotOptions): Promise<SnapshotReport>` (M3-S11-T01)
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { cwd: string; env?: Record<string, string>; stdin?: Uint8Array; timeLimitMs?: number | null; lfsProgram?: string }): Promise<Outcome<GitOutput, "git_failed">>` (M3-S11-T03)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** A function of the supervisor makes the files, the index, the commits, the stashes and the nested repositories of a saved report again.

**Steps**
1. In `recover.ts`, export `recoverWork`. Each commit of `report.refs` is already in the repository below `RECOVERY_REFS<name>`, and each one of a nested report below `RECOVERY_REFS` + `nested/<number>/<name>`. Refuse a repository that has files other than `.git` with `failure("not_empty", ...)`.
2. Set `refs/heads/<branch>` to `report.head` and make it the present branch with `git symbolic-ref HEAD`. If `head` is `null`, only do the second part: the branch has no commit.
3. Write the files of the tree of `report.snapshot` with `git read-tree` and `git checkout-index -a` through a temporary `GIT_INDEX_FILE`. For a Git LFS pointer, write the contents of `.git/lfs/objects`, if they are there.
4. Make the real index with `git read-tree` from the tree of `report.index`. If `index` is `null`, use the tree of `report.snapshot`: then the staged files were equal to the working tree.
5. Make each `branches/<name>` a local branch and each `tags/<name>` a tag. Make the stashes with `git stash store`, from the highest number down to 0, so that the sequence is the same.
6. For each nested entry, check the path as an untrusted text: an absolute path, a part `..` or `.git`, or a parent that is a symbolic link gives `failure("bad_report", ...)`. Then make the directory, run `git init`, fetch `RECOVERY_REFS` + `nested/<number>/*` from `repo`, and call `recoverWork` there with its report and the branch name of the report, or `main`.
7. Call `takeSnapshot` and compare the trees of its `snapshot` and `index` with those of `report`. A difference gives `failure("git_failed", "The recovered files differ from the saved work.")`. Then delete the references below `RECOVERY_REFS` and `refs/mindhead/snapshot/`.
8. A git command with `failure` gives `git_failed`, and `unknown` stays `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-65: the files, the index, the commits and the stashes are the same` | `src/supervisor/snapshot/recover.test.ts` | A repository with two commits, a staged file, a staged deletion, a file with two versions, an untracked file, the branch `b2` and two stashes. Fetch its references into an empty repository and call `recoverWork`. The output of `git status --porcelain` and of `git stash list --format=%H`, the commit of `b2` and the SHA-256 of each file are the same. |
| `SNP-65: fully staged files are staged again` | same | All changes are staged, thus `report.index` is `null`. `git status --porcelain` prints `A  f` after the recovery. |
| `SNP-65: a nested repository comes back with its commits` | same | `n1` has one commit and one changed file. After the recovery, `git -C n1 rev-parse HEAD` and `git -C n1 status --porcelain` print the same as before. |
| `SNP-65: a bad nested path is refused` | same | A report with the path `../x` gives `failure` with the reason `bad_report`, and no file `../x` exists. |
| `SNP-65: a git command that fails gives failure` | same | `report.snapshot` is a commit that is absent. The result is `failure` with the reason `git_failed`. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/recover.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The recovery uses the fields `head`, `index` and `snapshot` of the report and does not guess them from the parents of a commit.

**Common mistakes.** If the snapshot equals the last commit, there are no changes. Do not take the parent of that commit as the branch.

### M3-S11-T14 Recover the work in the repository step of the supervisor

- Size: medium
- Depends on: M3-S11-T13
- Implements: none
- Secondary: SNP-65, SNP-66
- Read: docs/specs/workspaces/snapshot.md section 4.5, the last paragraph
- Files: change `src/shared/link/catalog.ts`; change `src/supervisor/repository-init.ts`; change `src/supervisor/repository-init.test.ts`
- Gives:
  - `initRepository` in `src/supervisor/repository-init.ts`: `initRepository(input: { root: string; source: string; branch: string; base: string; authorName?: string; authorEmail?: string; originMain: string; recovery?: SnapshotReport }): Promise<Outcome<{ head: string; made: boolean }, "base_absent" | "git_failed" | "recovery_failed">>`
  - `repo.init` in `src/shared/link/catalog.ts`: `repo.init({ op: string; source: string; branch: string; base: string; authorName?: string; authorEmail?: string; originMain: string; prepare?: boolean; recovery?: SnapshotReport }): { head: string; made: boolean }`
- Uses:
  - `initRepository` in `src/supervisor/repository-init.ts`: `initRepository(input: { root: string; source: string; branch: string; base: string; authorName?: string; authorEmail?: string; originMain: string }): Promise<Outcome<{ head: string; made: boolean }, "base_absent" | "git_failed">>` (M2-S7-T07)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG // one entry for each row of the catalog: { sender, seconds, repeat, params: ZodType, answer: ZodType }` (M2-S5-T02)
  - `SnapshotReport` in `src/shared/snapshot-report.ts`: `type SnapshotReport // zod: result "complete" | "incomplete" | "failed"; branch, head, snapshot, index: string | null; refs: SnapshotRef[]; omitted: OmittedItem[]; ignored: IgnoredFiles; nested: NestedReport[]; lfs: LfsData[]; failure?: string` (M3-S11-T01)
  - `recoverWork` in `src/supervisor/snapshot/recover.ts`: `recoverWork(repo: string, report: SnapshotReport, branch: string, options?: SnapshotOptions): Promise<Outcome<true, "git_failed" | "bad_report" | "not_empty">>` (M3-S11-T13)
  - `RECOVERY_REFS` in `src/supervisor/snapshot/recover.ts`: `const RECOVERY_REFS = "refs/mindhead/recovery/"` (M3-S11-T13)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)

**Goal.** The link request that prepares the repository of a workspace can put saved work back in the place of the usual checkout.

**Steps**
1. In `src/shared/link/catalog.ts`, add the optional parameters `prepare` and `recovery` to the row `repo.init`.
2. With `prepare: true`, `initRepository` makes `.git`, the mark file, the alternates and the origin branches, but no branch and no file. It answers with `made: true` and an empty `head`. The controller then sends the saved commits into this repository.
3. With `recovery`, `initRepository` continues a prepared repository: it calls `recoverWork(root, recovery, branch)` in the place of the checkout of `base`. Then it sets `user.name` and `user.email` and deletes the mark file.
4. If `recoverWork` does not give `success`, return `failure("recovery_failed", <its message>)`, or its `unknown`. The mark file stays.
5. With the mark file and `prepare: true`, delete the contents of `root` and prepare again, as for an incomplete checkout. With `recovery` and without the mark file, change nothing and answer `made: false`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-65: a prepared repository gets the saved work` | `src/supervisor/repository-init.test.ts` | Prepare, fetch the references of a saved report below `refs/mindhead/recovery/`, then call with `recovery`. The answer has `head` equal to `recovery.head`, and `git symbolic-ref --short HEAD` prints the given branch. |
| `SNP-66: a recovery without its commits fails and stays open` | same | Call with `recovery`, but without the fetch. The result is `failure` with the reason `recovery_failed`, and `.git/mindhead-checkout-open` exists. |
| `SNP-65: a complete recovery is not done again` | same | A second call with `recovery` answers `made: false`, and a file that the test changed keeps its contents. |

**Acceptance**

```sh
bun test src/supervisor/repository-init.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `initRepository` without `prepare` and `recovery` has the same effect as before: the tests of M2-S7-T07 have no change.

### M3-S11-T14b Send saved work into a new workspace

- Size: medium
- Depends on: M3-S11-T14
- Implements: SNP-66
- Secondary: SNP-64
- Read: docs/specs/workspaces/snapshot.md section 4.5, the last paragraph
- Files: change `src/shared/records/projects.ts`; create `src/controller/snapshot/recover-work.ts`; create `src/controller/snapshot/recover-work.test.ts`; change `src/controller/lifecycle/start-steps.ts`; change `src/controller/git-flow/send-large-data.ts`
- Gives:
  - `createFromRemoval` in `src/controller/snapshot/recover-work.ts`: `createFromRemoval(deps: LifecycleDeps, removedId: string, input: { taskPrompt: string; name?: string; hostId?: string; harness?: string; model?: string }): Promise<Outcome<{ workspaceId: string }, "not_found" | "no_saved_work" | "project_absent" | "start_failed">>`
  - `sendRecovery` in `src/controller/snapshot/recover-work.ts`: `sendRecovery(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<true, "send_failed" | "recovery_failed">>`
- Uses:
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; directories: MindheadDirectories; locks: WorkspaceLocks; engine(hostId: string): HostEngine; link(workspaceId: string): WorkspaceLink; hostState(hostId: string): HostState }` (M2-S7-T01)
  - `createWorkspace` in `src/controller/lifecycle/start.ts`: `createWorkspace(deps: LifecycleDeps, input: CreateWorkspaceInput): Promise<Outcome<{ workspaceId: string }, string>>` (M2-S7-T01)
  - `makeStartSteps` in `src/controller/lifecycle/start-steps.ts`: `makeStartSteps(deps: LifecycleDeps): StartStep[]` (M2-S7-T01)
  - `removalRecord` in `src/shared/records/runs.ts`: `removalRecord [workspaceId]: { name; projectId; hostId; lastState; actor: string; reason; removedAt; taskId?; mirror: string; savedWorkRef?; omitted: OmittedItem[]; confirmedLoss?: string; hostLost: boolean; report?: SnapshotReport }` (M3-S11-T11)
  - `pushToWorkspace` in `src/controller/git-flow/engine-push.ts`: `pushToWorkspace(deps: LifecycleDeps, workspaceId: string, refs: { commit: string; target: string }[]): Promise<Outcome<true, "refused">>` (M2-S7-T08)
  - `sendLargeData` in `src/controller/git-flow/send-large-data.ts`: `sendLargeData(workspaceId: string): Promise<Outcome<{ absent: string[] }, "send_failed">>` (M3-S10-T05)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `repo.init` in `src/shared/link/catalog.ts`: `repo.init({ op: string; source: string; branch: string; base: string; authorName?: string; authorEmail?: string; originMain: string; prepare?: boolean; recovery?: SnapshotReport }): { head: string; made: boolean }` (M3-S11-T14)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: { script?: SupervisorScript; hosts?: number; steps?: StartStep[]; faults?: StoreFaults }): Promise<LifecycleBench>` (M2-S7-T01)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { deps: LifecycleDeps; clock: TestClock; engine: FakeEngine; supervisor(workspaceId: string): TestSupervisor; addWorkspace(state: StoredState): Promise<string>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void>; cleanup(): Promise<void> }` (M2-S7-T01)
  - `LfsData` in `src/shared/snapshot-report.ts`: `type LfsData = { oid: string; size: number; path: string }` (M3-S11-T01)
  - `mirrorPath` in `src/controller/git/mirror.ts`: `mirrorPath(directories: MindheadDirectories, projectId: string): string` (M1-S5-T02)

**Goal.** The start of a workspace that comes from saved work puts this work into its code volume, and a failure starts no agent.

**Steps**
1. In `projects.ts`, add the optional field `recoveryOf: string` to the workspace record. It is the identifier of the removed workspace.
2. In `recover-work.ts`, export `createFromRemoval`. An absent removal record gives `not_found`, one without `savedWorkRef` or `report` gives `no_saved_work`, and an absent project gives `project_absent`. No record is made in these cases.
3. Then call `createWorkspace` with the project of the removal record and with `recoveryOf`, which goes into the record in its first transaction. Add this optional field to `CreateWorkspaceInput`. The default host is the host of the removal record, if it is there and `online`.
4. In the step `checkout` of `makeStartSteps`, if the record has `recoveryOf`, call `sendRecovery` in the place of the request `repo.init`. The branch is `mindhead/<new workspace name>`.
5. `sendRecovery` sends `repo.init` with `prepare: true`. Then it pushes each reference below `refs/mindhead/<removed identifier>/`, other than `base` and `head`, with `pushToWorkspace` to `refs/mindhead/recovery/<name>`.
6. In `send-large-data.ts`, export `sendLfsObjects(deps, workspaceId, objects: LfsData[])` from the part of `sendLargeData` that sends the `tar` stream into `/workspace/.git/lfs/objects`. `sendRecovery` calls it for `report.lfs`. Nothing goes into the repository volume (GIT-17).
7. Then it sends `repo.init` with `recovery: report`. A `failure` of a send gives `send_failed`, one of the request gives `recovery_failed`, and `unknown` stays `unknown`. The start then ends as a failed start with this message, and the step `agent` does not run (SNP-66).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-66: a copy that stops shows its cause and starts no agent` | `src/controller/snapshot/recover-work.test.ts` | The engine rule for `git-receive-pack` ends with exit code 1 and `no space`. The workspace gets the state `error`, its `explanation.text` contains `no space`, and the supervisor received no `term.open`. |
| `SNP-66: a copy with a lost answer starts no agent` | same | The engine rule for `git-receive-pack` hangs until its limit. The supervisor received no `term.open`. |
| `SNP-66: a refused recovery starts no agent` | same | The supervisor answers `repo.init` with the error `recovery_failed`. The state is `error`, and no `term.open` was received. |
| `SNP-64: a removal record without saved work is refused` | same | The result is `failure` with the reason `no_saved_work`, and the store has no new workspace record. |
| `SNP-64: an interrupted start continues with the recovery` | same | Stop the controller after the first `repo.init` and call `restartController()`. The supervisor receives a `repo.init` with `recovery`, not one with only `base`. |

**Acceptance**

```sh
bun test src/controller/snapshot/recover-work.test.ts
bun test src/controller/lifecycle/start.test.ts src/controller/git-flow/send-large-data.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The recovery deletes no reference of the saved work in the mirror.
- [ ] `sendRecovery` reads the report from the removal record, not from a parameter of a client.

### M3-S11-T14c Start an agent on saved work from the command line

- Size: medium
- Depends on: M3-S11-T14b
- Implements: SNP-64
- Read: docs/specs/interfaces/command-line.md section 4, the row `new --from-removed`; docs/specs/interfaces/server-interface.md section 4 table 20, the row `workspace.fromRemoval`
- Files: change `src/controller/snapshot/calls.ts`; change `src/controller/snapshot/calls.test.ts`; change `src/cli/commands/workspaces.ts`; create `tests/e2e/recover-work.test.ts`
- Gives:
  - `mindhead new --from-removed` in `src/cli/commands/workspaces.ts`: `mindhead new --from-removed <workspace> "<task>" [--host <name>] [--harness <name>] [--model <name>] [--name <name>]`
- Uses:
  - `removalHandlers` in `src/controller/snapshot/calls.ts`: `removalHandlers(controller: Controller): Map<string, Handler>` (M3-S11-T12b)
  - `workspace.fromRemoval` in `src/shared/api/removals.ts`: `workspace.fromRemoval({ removedId: string; prompt?: string; name?: string; hostId?: string; harness?: string; model?: string }): Workspace` (M3-S11-T12b)
  - `removal.list` in `src/shared/api/removals.ts`: `removal.list({}): { removals: (Removal & { bytes?: number })[] }` (M3-S11-T12b)
  - `createFromRemoval` in `src/controller/snapshot/recover-work.ts`: `createFromRemoval(deps: LifecycleDeps, removedId: string, input: { taskPrompt: string; name?: string; hostId?: string; harness?: string; model?: string }): Promise<Outcome<{ workspaceId: string }, "not_found" | "no_saved_work" | "project_absent" | "start_failed">>` (M3-S11-T14b)
  - `saveWork` in `src/controller/snapshot/save-work.ts`: `saveWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed" | "not_permitted">>` (M3-S11-T09b)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `makeRemovalRecord` in `src/controller/snapshot/removal-record.ts`: `makeRemovalRecord(workspace: WorkspaceRecord, input: { by: Caller; reason?: string; at: number; savedWork: SavedWork | null; confirmedLoss?: string; hostLost: boolean; mirror: string }): RemovalRecord` (M3-S11-T11)
  - `removeWorkspaceRecords` in `src/controller/data-model/remove.ts`: `removeWorkspaceRecords(store: Store, workspaceId: string, removal: RemovalRecord): Promise<Outcome<true, "not_saved">>` (M0-S3-T09)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean }): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<ScriptedWorkspace>` (M3-S3-T03)

**Goal.** `mindhead new --from-removed <workspace> "<task>"` starts a new agent on the saved work of a removed workspace.

**Steps**
1. In `calls.ts`, add the handler of `workspace.fromRemoval` to `removalHandlers`. It calls `createFromRemoval` with the prompt as `taskPrompt` and answers with the workspace when its record is in the store.
2. Map `not_found` to `object-not-known`, `no_saved_work` and `project_absent` to `state-not-permitted`, and `start_failed` to `internal-error`. The message of `no_saved_work` is `The removed workspace <name> has no saved work.`
3. In `src/cli/commands/workspaces.ts`, add the option `--from-removed <workspace>` to `new`. Together with `--project` or `--base` it is a usage failure with the text `--from-removed gives the project and the base.`
4. Find the removal record in the answer of `removal.list` by its identifier or its full name. If more than one record has the name, print each one with its time and its identifier, end with a failure and start nothing.
5. After the answer, print the same text as `new` for a usual workspace.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-64: a command makes a new workspace from saved work` | `tests/e2e/recover-work.test.ts` | Serve the controller of `startScriptedWorkspace` with `serveController`. The workspace has one commit, the staged file `s`, the new file `u` and a stash. Call `saveWork`, then `removeWorkspaceRecords` with the record of `makeRemovalRecord`. Run `mindhead new --from-removed <name> "$ git status --porcelain && git stash list"`. The terminal shows `A  s`, `?? u` and `stash@{0}`, and `git for-each-ref refs/mindhead/<old id>/` prints the same lines as before. |
| `SNP-64: a removed workspace without saved work gives the text` | `src/controller/snapshot/calls.test.ts` | `workspace.fromRemoval` gives `failure` with the reason `state-not-permitted` and the message `The removed workspace red has no saved work.` |

**Acceptance**

```sh
bun test src/controller/snapshot/calls.test.ts
bun test tests/e2e/recover-work.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mindhead new --help` names `--from-removed`.

### M3-S11-T15 Show the snapshot in a demonstration

- Size: medium
- Depends on: M3-S11-T14c
- Implements: none
- Read: docs/build/conventions.md sections 7 and 8
- Files: create `scripts/dev/demo-m3-s11.ts`
- Gives:
  - `scripts/dev/demo-m3-s11.ts`: `bun scripts/dev/demo-m3-s11.ts`
- Uses:
  - `saveWork` in `src/controller/snapshot/save-work.ts`: `saveWork(deps: SnapshotDeps, workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "no_repository" | "snapshot_failed" | "copy_failed" | "container_failed" | "not_permitted">>` (M3-S11-T09b)
  - `makeSnapshotDeps` in `src/controller/snapshot/save-work.ts`: `makeSnapshotDeps(deps: LifecycleDeps): SnapshotDeps` (M3-S11-T02c)
  - `makeRemovalRecord` in `src/controller/snapshot/removal-record.ts`: `makeRemovalRecord(workspace: WorkspaceRecord, input: { by: Caller; reason?: string; at: number; savedWork: SavedWork | null; confirmedLoss?: string; hostLost: boolean; mirror: string }): RemovalRecord` (M3-S11-T11)
  - `removeWorkspaceRecords` in `src/controller/data-model/remove.ts`: `removeWorkspaceRecords(store: Store, workspaceId: string, removal: RemovalRecord): Promise<Outcome<true, "not_saved">>` (M0-S3-T09)
  - `parseTestTargets` in `src/testing/e2e-target.ts`: `parseTestTargets(text: string | undefined): Outcome<TestTarget[], "not_valid">` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: ControllerSettings; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<ScriptedWorkspace>` (M3-S3-T03)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean }): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `mindhead removed` in `src/cli/commands/removed.ts`: `mindhead removed` (M3-S11-T12c)
  - `mindhead new --from-removed` in `src/cli/commands/workspaces.ts`: `mindhead new --from-removed <workspace> "<task>" [--host <name>] [--harness <name>] [--model <name>] [--name <name>]` (M3-S11-T14c)
  - `mindhead stop` in `src/cli/commands/workspaces.ts`: `mindhead stop <workspace>` (M3-S2-T10)

**Goal.** One script shows a snapshot of a workspace, its report, the list of the saved work and a recovery.

**Steps**
1. Take the first target of `parseTestTargets("podman@local")`. The script calls functions of the controller, thus it runs the controller in its own process: `startScriptedWorkspace` makes it, and `serveController` serves it for the `mindhead` command (`runCli` with the `home` of the target).
2. Step 1: the prompt of the workspace makes a commit, the staged file `s`, the untracked file `u`, a stash, a nested repository `n1` and a file `locked` with the mode `000`.
3. Step 2: call `saveWork` on the running workspace. Print `result: incomplete`, the omitted item `locked`, and the lines of `git for-each-ref refs/mindhead/<id>/`.
4. Step 3: run `mindhead stop`, wait for the state `stopped`, then call `saveWork` again. Print `state: stopped` and `containers that run: 0`.
5. Step 4: call `removeWorkspaceRecords` with the record of `makeRemovalRecord`, then run `mindhead removed` and print its table.
6. Step 5: run `mindhead new --from-removed`, wait for `running`, and print `git status --porcelain` and `git stash list` of the new workspace.
7. Remove all engine objects with the controller label of the demonstration, also after a failure. Print `STEP <n> OK: <text>` for each step and `M3-S11 DEMO PASSED` as the last line. Exit with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s11.ts
bun run check
```

Expected: `STEP 1 OK` to `STEP 5 OK` and the last line `M3-S11 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The demonstration leaves no container, no volume and no directory behind.
- [ ] The script calls a controller function only for `saveWork`, `makeRemovalRecord` and `removeWorkspaceRecords`. M3-S12 gives the command for them.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| SNP-26 | `mindhead rm` prints the mirror path, the git reference and the omitted items after a real removal. The controller part has its test here. | M3-S16 |
| SNP-62 | The window shows each saved work with its workspace, its time and its size. | M4-S12 |
| SNP-63 | The agent command gives no way to delete saved work, and the controller refuses an agent request that tries it. | M5-S12 |
| SNP-27 | The removal of a workspace writes the git reference and the omitted items in the removal record. | M3-S12 |
| SNP-28 | A removal without saved work writes this fact in the removal record. | M3-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S11
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s11.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows `incomplete` with one unreadable file. Step 3 shows `stopped`. Step 5 shows the staged file, the untracked file and the stash in the new workspace. The last line is `M3-S11 DEMO PASSED`.
