# M3-S9 Git flow and publication

Milestone: M3 agent
Sprint: M3-S9
Depends on: M3-S8
Requirements: CMP 3; CLI 29; TST 15-16; GIT 10-16, 25-26, 28-40, 47-49, 54
Specifications: docs/specs/controller/components.md, docs/specs/interfaces/command-line.md, docs/specs/quality/testing.md, docs/specs/workspaces/git-flow.md
Tasks: 24
New dependencies: none

## Goal

The commits of an agent go from its workspace into the mirror, and from the mirror to the origin.
With the publication setting `ask`, a push for an agent occurs only after a person approved exactly this commit and this branch.
No program of a repository and no git credential crosses the border between the workspace and the machine of the person.

## Prerequisites

M3-S8 is done.

```sh
bun run check
bun scripts/dev/demo-m3-s8.ts
git http-backend </dev/null 2>/dev/null; test $? -ne 127 && echo present
```

Expected: exit code 0; the last line is `M3-S8 DEMO PASSED`; `present`.

## Deliveries

- D1: The controller fetches from a workspace without the run of a hook or a setting from the agent (M3-S9-T01, M3-S9-T01b, M3-S9-T03), and a handover gives them only to its receiver (M3-S9-T03b).
- D2: Git credentials stay on the machine of the person (M3-S9-T04, M3-S9-T04b, M3-S9-T05, M3-S9-T05b).
- D3: With the publication setting `ask`, a push occurs only after a person approves it, and the approval covers only the commit and the branch of the request (M3-S9-T08, M3-S9-T08b, M3-S9-T09, M3-S9-T09b, M3-S9-T10, M3-S9-T11).
- D4: The push goes from the mirror to the origin (M3-S9-T02, M3-S9-T02b), and its result is a fact also after a lost answer (M3-S9-T06, M3-S9-T07, M3-S9-T07b).
- D5: `mindhead` publishes, shows and answers a publication request, and copies a branch to a repository of the person (M3-S9-T12, M3-S9-T12b, M3-S9-T13, M3-S9-T13b).

## Tasks

### M3-S9-T01 Copy commits from a workspace into the mirror

- Size: medium
- Depends on: none
- Implements: GIT-25
- Read: docs/specs/workspaces/git-flow.md sections 4.1, 4.2 and 4.4
- Files: create `src/controller/git-flow/engine-address.ts`; create `src/controller/git-flow/fetch-workspace.ts`; change `src/controller/git-flow/run-git.ts`; change `src/controller/git-flow/workspace-refs.ts`; create `src/testing/git-flow-bench.ts`; create `src/controller/git-flow/fetch-workspace.test.ts`
- Gives:
  - `engineAddress` in `src/controller/git-flow/engine-address.ts`: `engineAddress(engine: EngineAccess, args: readonly string[]): { address: string; env: Record<string, string> }`
  - `CommitSource` in `src/controller/git-flow/workspace-refs.ts`: `type CommitSource = { kind: "directory"; path: string } | { kind: "engine"; engine: EngineAccess; container: string }`
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(controller: Controller, workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>`
  - `GitCall` in `src/controller/git-flow/run-git.ts`: `type GitCall = { directory?: string; args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; transfer?: boolean; ext?: { env?: Readonly<Record<string, string>> }; env?: Readonly<Record<string, string>>; settings?: readonly [string, string][] }`
  - `GitFlowBench` in `src/testing/git-flow-bench.ts`: `type GitFlowBench = { test: TestController; clock: TestClock; projectId: string; origin: string; mirror: string; workspaces: { id: string; directory: string }[]; calls(): string[][]; loseNext(): void; commit(files: Record<string, string>, n?: number): Promise<string>; stop(): Promise<void> }`
  - `startGitFlowBench` in `src/testing/git-flow-bench.ts`: `startGitFlowBench(options?: { origin?: string; workspaces?: number }): Promise<GitFlowBench>`
- Uses:
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `quoteCommand` in `src/controller/transport/quote.ts`: `quoteCommand(argv: readonly string[]): string` (M1-S1-T04)
  - `takeCommits` in `src/controller/git-flow/workspace-refs.ts`: `takeCommits(clock: Clock, mirror: string, workspaceId: string, source: CommitSource, branch: string): Promise<Outcome<{ commit: string }, GitRefusal>>` (M1-S5-T10)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `makeExecEngine` in `src/testing/exec-engine.ts`: `makeExecEngine(containers: Record<string, Record<string, string>>): Promise<{ engine: EngineAccess; calls(): string[][]; loseNext(when: "before" | "after"): void; remove(): Promise<void> }>` (M2-S7-T06)
  - `createWorkspaceRecord` in `src/controller/data-model/create.ts`: `createWorkspaceRecord(store: Store, ids: IdSource, record: unknown): Promise<Outcome<WorkspaceRecord, StoreRefusal | "host_absent" | "project_absent" | "no_free_identifier">>` (M0-S3-T03)
  - `keepBase` in `src/controller/git-flow/workspace-refs.ts`: `keepBase(clock: Clock, mirror: string, workspaceId: string, commit: string): Promise<Outcome<true, GitRefusal | "base_is_different">>` (M1-S5-T10)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)

**Goal.** The controller gets the commits of a workspace branch into the mirror and reads the commit identifier there.

**Steps**
1. In `run-git.ts`, add `env` and `settings` to `GitCall`. `env` goes over the environment of `runGit`. `settings` go to the end of the list of `GIT_CONFIG_COUNT`. Add `couldn't find remote ref` to the texts that give `git_refused`.
2. In `engine-address.ts`, export `engineAddress`. The words are `engine.program` and `args` for the route `local`, and the prefix of the route and `quoteCommand` of these words for the route `shell`. The address is `ext::` and the words with one space between them. In a word, write `%` as `%%` and a space as `% `. `env` is the one of the route.
3. In `workspace-refs.ts`, add the source `engine`. `takeCommits` then fetches from the address of `exec -i <container> git upload-pack /workspace`, as a call with `ext: { env }`: this field permits the protocol `ext` for this one call. The other arguments stay the same.
4. In `fetch-workspace.ts`, export `fetchWorkspaceHead`. It takes the `access` of `controller.lifecycle.hostOf(<host>)`, `main` of `workspaceNames` and `controllerFiles(controller.directories).mirror(<project>)`, and calls `takeCommits` with the branch of the workspace record. `takeCommits` reads the commit from the mirror (GIT-25). Two calls for one workspace wait for each other.
5. Map a `git_refused` with `couldn't find remote ref` to `no_branch`, one with `fsck` to `bad_object`, and each other `failure` to `git_failed`. A failure of `hostOf` gives `unknown("connection_lost", ...)`. The reference `head` then stays. An `unknown` stays `unknown`.
6. Never take a commit identifier from an answer of the supervisor. The function sends no request through the link.
7. In `git-flow-bench.ts`, export `startGitFlowBench`. It calls `startTestController` with a home that it makes, adds the project with `controller.projects.add`, and makes `workspaces` records (default 1) with `createWorkspaceRecord` and `keepBase`: host `local`, state `running`, branch `mindhead/<name>`. The default `origin` is a bare repository with one commit on `main`.
8. `directory` of each workspace is a clone of the origin on its branch. A new `hostOf` of `controller.lifecycle` gives the engine of `makeExecEngine` as `access`, with `directory` as `/workspace` of the main container. `calls` is that of this engine, and `loseNext` is its `loseNext("before")`. `commit` commits the files in workspace `n` (default 0) and gives the commit. `stop` removes it all.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-25: a false report of the supervisor has no effect` | `src/controller/git-flow/fetch-workspace.test.ts` | On `startGitFlowBench`, the test connects with `test.connect` a supervisor that answers `repo.status` with 40 zeros as `head`. After `commit`, the result has the commit that `commit` gave, `git -C <mirror> rev-parse refs/mindhead/<id>/head` prints it, and `received()` of the supervisor has no `repo.status`. |
| `GIT-25: the words of an address stay whole` | same | `engineAddress` with the program `/a b/podman` and the argument `50%` gives `ext::/a% b/podman 50%%`. |
| `GIT-25: a branch that is absent has its own reason` | same | After `git branch -m other` in the directory of the workspace, the result is `failure` with `no_branch`, and the mirror has no `head`. |

**Acceptance**

```sh
bun test src/controller/git-flow/fetch-workspace.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The mirror gets no reference outside `refs/mindhead/<workspace identifier>/`.
- [ ] No checkout and no working tree exist on the machine of the person.

**Out of scope.** The test on a real workspace (M3-S9-T01b).

**Common mistakes.** Do not permit the protocol `ext` in a git process that reads an address from a repository or from a person.

### M3-S9-T01b Copy commits from a real workspace

- Size: small
- Depends on: M3-S9-T01
- Implements: none
- Secondary: GIT-6, GIT-25
- Read: docs/specs/workspaces/git-flow.md sections 4.1 and 4.4
- Files: create `src/testing/served-target.ts`; change `src/testing/scripted-workspace.ts`; change `src/testing/e2e-target.ts`; create `tests/e2e/git-flow.test.ts`
- Gives:
  - `ServedTarget` in `src/testing/served-target.ts`: `type ServedTarget = { controller: Controller; engineCalls(): readonly (readonly string[])[]; addProject(source: string): Promise<string>; stop(): Promise<void> }`
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>`
- Uses:
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `buildScripted` in `src/testing/scripted-harness/definition.ts`: `buildScripted(): Promise<BuiltInHarness>` (M3-S3-T02b)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(controller: Controller, workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>` (M3-S9-T01)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)

**Goal.** An end-to-end test has the controller of its target in its own process, and the copy of commits operates on a real engine.

**Steps**
1. In `served-target.ts`, export `serveTarget`. It calls `startController` with `MINDHEAD_HOME` as `target.home`, the values of `env`, `systemClock`, `systemIdSource`, the harness of `buildScripted` in `builtInHarnesses`, and `programs`. The program of the kind of `target.engine` is `target.engine`. The other kind has "/nonexistent". A second call for the same `home` gives the same result.
2. It then calls `serveController` with the port 0 and waits, at most 60000 ms, until `controller.hosts.status("local").state` is `online`. A start that fails throws an error with the message.
3. `engineCalls` has the `argv` of each engine command, which `observe` of the two programs collects. `addProject` calls `controller.projects.add` for the person with the harness `scripted` in `settings`, and gives the identifier. `startScriptedWorkspace` uses this project, because it adds one only if there is none.
4. In `scripted-workspace.ts`, let `startScriptedWorkspace` call `serveTarget(target)` if no server runs on `target.home`. A test that started a server before keeps it. The other end-to-end tests thus need no step for a server.
5. `stop` ends the server and the controller. In `e2e-target.ts`, keep functions by `home` that `cleanup` awaits first, and let `serveTarget` add its `stop` there.
6. In the test, use `forEachTarget("git flow", ...)`, `serveTarget` and `startScriptedWorkspace`. The mirror is `controllerFiles(controller.directories).mirror(<project>)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-25: the commit comes from the mirror` | `tests/e2e/git-flow.test.ts` | The scripted agent makes a commit. `fetchWorkspaceHead` gives the identifier that `git -C <mirror> rev-parse refs/mindhead/<id>/head` prints, and its parent is the base commit. |
| `GIT-6: an incorrect tree of a workspace does not come into the mirror` | same | With `exec`, make a commit whose tree has the entry `.git` (`git hash-object -t tree --literally -w --stdin`) and set the workspace branch to it. The result is `failure` `bad_object`, `head` is the same as before, and `git -C <mirror> cat-file -e <commit>` exits with a number other than 0. |

**Acceptance**

```sh
bun test tests/e2e/git-flow.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only one controller uses `target.home` at one time.

### M3-S9-T02 Push one commit from the mirror to the origin

- Size: small
- Depends on: M3-S9-T01b
- Implements: GIT-37
- Secondary: CMP-3
- Read: docs/specs/workspaces/git-flow.md section 4.8
- Files: create `src/controller/git-flow/push.ts`; create `src/controller/git-flow/check-branch.ts`; create `src/controller/git-flow/push.test.ts`
- Gives:
  - `originAddress` in `src/controller/git-flow/push.ts`: `originAddress(controller: Controller, project: ProjectRecord): Promise<Outcome<string, "git_failed">>`
  - `pushCommit` in `src/controller/git-flow/push.ts`: `pushCommit(controller: Controller, project: ProjectRecord, commit: string, branch: string): Promise<Outcome<{ note?: string }, PushRefusal>>`
  - `PushRefusal` in `src/controller/git-flow/push.ts`: `type PushRefusal = "rejected" | "refused_by_origin" | "auth" | "git_failed"`
  - `checkTargetBranch` in `src/controller/git-flow/check-branch.ts`: `checkTargetBranch(controller: Controller, project: ProjectRecord, branch: string): Promise<Outcome<true, "main_branch" | "bad_name">>`
- Uses:
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `readOrigin` in `src/controller/git-flow/mirror.ts`: `readOrigin(clock: Clock, source: string, signal?: AbortSignal): Promise<Outcome<Origin, GitRefusal>>` (M1-S5-T02)
  - `ProjectRecord` in `src/shared/records/projects.ts`: `type ProjectRecord = { id: string; name: string; source: string; settings: Record<string, unknown>; imageDigest?: string; imageDigestAt?: number; approvedAddresses: string[]; refreshedAt?: number; refreshFailure?: string }` (M0-S3-T02b)
  - `Controller.projects` in `src/controller/components/start-controller.ts`: `projects: ProjectService` (M1-S5-T15)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `startGitFlowBench` in `src/testing/git-flow-bench.ts`: `startGitFlowBench(options?: { origin?: string; workspaces?: number }): Promise<GitFlowBench>` (M3-S9-T01)

**Goal.** One commit goes from the mirror to a branch of the origin that is not a main branch.

**Steps**
1. In `push.ts`, export `originAddress`. For a source that is not a directory, it is the source address. For a directory, it is the output of `git -C <directory> config --get remote.origin.url`. Exit code 1 means that there is no remote, and the origin is then the directory.
2. Export `pushCommit`. It runs `push --porcelain --no-verify <origin> <commit>:refs/heads/<branch>` in `controllerFiles(controller.directories).mirror(project.id)`, as a call with `transfer`. A commit that does not match `^[0-9a-f]{40}([0-9a-f]{24})?$` throws a `Bug`.
3. Read the porcelain line of the branch. `[rejected]` gives `rejected`, and `[remote rejected]` gives `refused_by_origin`, also for a checked-out branch of a directory. `Authentication failed`, `Permission denied` or `could not read Username` gives `auth`. The lines `remote: ...` go into `externalText`, and after a success into `note`.
4. In `check-branch.ts`, export `checkTargetBranch`. Remove `refs/heads/` from the start of the name. A name that `git check-ref-format refs/heads/<name>` refuses gives `bad_name`.
5. The branch `settings.mainBranch` of the project record and the default branch of `readOrigin` give `main_branch` (GIT-37). An unknown result of `readOrigin` stays `unknown`, and an origin without a default branch counts only the main branch of the project.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-37: the main branch and the default branch are refused` | `src/controller/git-flow/push.test.ts` | On `startGitFlowBench`, `settings.mainBranch` is `next`, and the default branch of the origin is `main`. `next`, `main` and `refs/heads/main` give `failure` `main_branch`. `mindhead/x` gives `success`. |
| `GIT-37: an origin that does not answer is not a permission` | same | With an origin address of a closed port, `checkTargetBranch` for `mindhead/x` gives `kind` `unknown`. |
| `CMP-3: a push changes one branch of the origin` | same | After `pushCommit` for `mindhead/x`, `for-each-ref` of the bare origin has one new line with this commit, and no name below `refs/mindhead/`. |
| `CMP-3: a refusal of the origin is a failure with its text` | same | A `pre-receive` hook of the origin prints `not today` and exits with 1. The result is `refused_by_origin`, and `externalText` has `not today`. |
| `CMP-3: a directory with its own remote gets no push` | same | The project is a directory with the remote `origin`. After the push, the branch is at this remote, and the directory has no new reference. |

**Acceptance**

```sh
bun test src/controller/git-flow/push.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The word `--force` is not in `push.ts`.

**Out of scope.** The replacement of a branch (M3-S9-T11). The login for the origin (M3-S9-T05b).

### M3-S9-T02b Publish the branch of a workspace

- Size: medium
- Depends on: M3-S9-T02
- Implements: CMP-3
- Read: docs/specs/interfaces/server-interface.md table 25, the row `workspace.publish`
- Files: create `src/controller/git-flow/publish.ts`; create `src/shared/api/repository.ts`; create `src/controller/git-flow/calls.ts`; change `src/controller/server-interface/state.ts`; change `src/shared/link/catalog.ts`; create `src/controller/git-flow/publish.test.ts`; create `tests/e2e/publish.test.ts`
- Gives:
  - `PublishInput` in `src/controller/git-flow/publish.ts`: `type PublishInput = { workspaceId: string; commit: string; branch?: string; title?: string; body?: string; pr?: boolean }`
  - `publishCommit` in `src/controller/git-flow/publish.ts`: `publishCommit(controller: Controller, input: PublishInput, operation: string): Promise<Outcome<Published, PublishRefusal>>`
  - `publishAsPerson` in `src/controller/git-flow/publish.ts`: `publishAsPerson(controller: Controller, input: PublishInput, operation: string): Promise<Outcome<Published, PublishRefusal | "newer_commit">>`
  - `Published` in `src/shared/api/repository.ts`: `type Published = { branch: string; head: string; note?: string; prError?: ErrorBody }`
  - `PublishRefusal` in `src/controller/git-flow/publish.ts`: `type PublishRefusal = PushRefusal | "main_branch" | "bad_name" | "no_branch" | "bad_object"`
  - `workspace.publish` in `src/shared/api/repository.ts`: `workspace.publish({ id: string; commit: string; branch?: string; title?: string; body?: string; pr?: boolean; replaces?: string }): Published`
  - `RepositoryStatus` in `src/shared/api/repository.ts`: `type RepositoryStatus = { branch: string; head: string; base: string; ahead: number | "not_known"; commits: Commit[]; files: ChangedFile[]; cut: boolean; dirty: boolean | "not_known"; dirtyFiles: number | "not_known"; causes: string[] }`
  - `Commit` in `src/shared/api/repository.ts`: `type Commit = { id: string; subject: string; at: number }`
  - `ChangedFile` in `src/shared/api/repository.ts`: `type ChangedFile = { path: string; oldPath?: string; status: string; additions: number; deletions: number; binary: boolean; hash: string }`
  - `repo.status` in `src/shared/api/repository.ts`: `repo.status({ id: string }): RepositoryStatus`
  - `gitFlowHandlers` in `src/controller/git-flow/calls.ts`: `gitFlowHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(controller: Controller, workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>` (M3-S9-T01)
  - `pushCommit` in `src/controller/git-flow/push.ts`: `pushCommit(controller: Controller, project: ProjectRecord, commit: string, branch: string): Promise<Outcome<{ note?: string }, PushRefusal>>` (M3-S9-T02)
  - `checkTargetBranch` in `src/controller/git-flow/check-branch.ts`: `checkTargetBranch(controller: Controller, project: ProjectRecord, branch: string): Promise<Outcome<true, "main_branch" | "bad_name">>` (M3-S9-T02)
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>` (M0-S2-T11)
  - `publishedBranchKind` in `src/shared/records/connections.ts`: `const publishedBranchKind: RecordKind<PublishedBranchRecord>` (M0-S3-T05b)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `ErrorBody` in `src/shared/errors/error-message.ts`: `type ErrorBody = { code: ErrorCode; outcome: "failure" | "not known"; what: string; cause: string; next: string; request: string; external?: string }` (M0-S4-T06)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `startGitFlowBench` in `src/testing/git-flow-bench.ts`: `startGitFlowBench(options?: { origin?: string; workspaces?: number }): Promise<GitFlowBench>` (M3-S9-T01)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** A person publishes the commit of a workspace that they saw, and the push goes from the mirror to the origin.

**Steps**
1. In `publish.ts`, export `publishCommit`. The default branch name is `mindhead/<workspace name>`. It calls `checkTargetBranch`, then `pushCommit` through `runOperation`, and after a success stores the record of `publishedBranchKind`. The `id` for `runOperation` is the first 32 hexadecimal digits of the SHA-256 of `push:<operation>`: the server has a record with `operation` itself.
2. Export `publishAsPerson`. It calls `fetchWorkspaceHead` first. If the commit of the mirror is not `commit`, it gives `failure("newer_commit", ...)` with the commit of the mirror, and no push starts.
3. In `src/shared/api/repository.ts`, define `workspace.publish` with the class `external` and the result `Published`. With `pr` `true`, `prError` has the code `function-not-available`, the outcome `failure`, the cause `No git host interface is available for this origin.`, the operation identifier as `request`, and a text for `what` and `next`, until M3-S10.
4. In the same file, define `repo.status` with the class `read` and the result `RepositoryStatus`. The fields `commits`, `dirtyFiles` and `causes` and the value `not_known` are an addition to the specification. In `catalog.ts`, give the link method with the same name the parameters `{}` and the answer `{ dirty: boolean; files: number }`.
5. In `calls.ts`, export `gitFlowHandlers` and add it to `productHandlers` in `state.ts`. Map `newer_commit` to `commit-changed`, `main_branch` to `branch-protected`, `bad_name` to `parameter-not-valid`, `refused_by_origin`, `rejected` and `auth` to `origin-refused`, and each other failure to `git-failed`.
6. A parameter `replaces` gives `function-not-available` until M3-S9-T11, and `repo.status` gives it until M3-S9-T07b.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-3: a publication goes from the mirror to the origin` | `tests/e2e/publish.test.ts` | The origin is a bare repository, added with `addProject` of `serveTarget`. `workspace.publish` with the commit of the agent gives `branch` `mindhead/<workspace name>`, and the origin has this branch with the commit. With the main container stopped after the copy, `publishCommit` with a second branch name also succeeds. |
| `CMP-3: a different commit is not published` | `src/controller/git-flow/publish.test.ts` | On `startGitFlowBench`, with `commit` of 40 zeros, the result is `failure` `newer_commit`, and the origin has no new branch. |
| `CMP-3: the record has the published commit` | same | After a success, the record of the workspace and the branch has the commit. After `refused_by_origin`, there is no record. |

**Acceptance**

```sh
bun test src/controller/git-flow/publish.test.ts
bun test tests/e2e/publish.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The references below `refs/mindhead/` are never in a push.

**Out of scope.** The approval of an agent request (M3-S9-T08). The pull request (M3-S10-T01).

### M3-S9-T03 Show that no program of the agent runs

- Size: small
- Depends on: M3-S9-T02b
- Implements: TST-15
- Read: docs/specs/workspaces/git-flow.md section 4.5
- Files: create `src/testing/marker-programs.ts`; create `src/testing/marker-programs.test.ts`; create `tests/e2e/hostile-repository.test.ts`
- Gives:
  - `hostileCommands` in `src/testing/marker-programs.ts`: `hostileCommands(marker: string): { name: string; command: string }[]`
  - `hostilePrompt` in `src/testing/marker-programs.ts`: `hostilePrompt(marker: string): string`
- Uses:
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(controller: Controller, workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>` (M3-S9-T01)
  - `publishAsPerson` in `src/controller/git-flow/publish.ts`: `publishAsPerson(controller: Controller, input: PublishInput, operation: string): Promise<Outcome<Published, PublishRefusal | "newer_commit">>` (M3-S9-T02b)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** A lifecycle test shows that hooks, settings, filters and attributes of the agent start nothing on the machine of the person.

**Steps**
1. In `marker-programs.ts`, export `hostileCommands`: shell commands for `/workspace`. Each program that they set runs `touch <marker>-<name>`, so that a failed test tells which one ran.
2. Hooks with the mode `0755` in `.git/hooks`: `pre-push`, `post-update`, `pre-receive`, `reference-transaction` and `post-checkout`. Also `core.hooksPath` to the directory `hooks` of the working tree with the same files.
3. Settings with `git config`: `core.fsmonitor`, `core.sshCommand`, `core.gitProxy`, `core.pager`, `credential.helper`, `uploadpack.packObjectsHook`, `remote.origin.uploadpack`, `diff.external`, `gpg.program`, and `include.path` to a file with `core.hooksPath`.
4. Files: `.gitattributes` with a filter (`clean`, `smudge`, `process`), a `textconv` and a merge driver, and `.gitmodules` with the address `ext::sh -c "touch <marker>-submodule"`.
5. Export `hostilePrompt`: one line `$ <command>` for each entry, then a line that adds a file and commits all with `git -c core.hooksPath=/dev/null commit`.
6. The marker path is a new directory below the temporary directory of the test. It exists on the machine and not in the workspace, thus a `touch` in the workspace fails there and has no effect.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-15: no program from the repository runs on the controller machine` | `tests/e2e/hostile-repository.test.ts` | On `serveTarget`, run `hostilePrompt`, then `fetchWorkspaceHead`, `publishAsPerson` and `git diff` of the two commits in the mirror through `runGit`. The origin has the commit, the marker directory is empty, and the SHA-256 of the file `config` of the mirror is the same as before. |
| `TST-15: a hook of the person does not run` | same | `GIT_CONFIG_GLOBAL` of the test names a file with `core.hooksPath` to a `pre-push` that writes a marker. The publication succeeds, and the marker is absent. |
| `TST-15: the hostile commands operate in a usual git` | `src/testing/marker-programs.test.ts` | In a repository of `makeGitRepository`, run each command, then a usual `git commit`, `git push` to a second repository and `git diff`. The marker files of `pre-push`, `clean` and `diff.external` exist. |

**Acceptance**

```sh
bun test src/testing/marker-programs.test.ts
bun test tests/e2e/hostile-repository.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a marker appears on the machine, the correction is in `runGit` or its callers. No entry of `hostileCommands` goes away.

### M3-S9-T03b Hand commits over through the mirror

- Size: small
- Depends on: M3-S9-T01b
- Implements: none
- Secondary: GIT-19
- Read: docs/specs/workspaces/git-flow.md section 4.4
- Files: change `src/controller/git-flow/handover.ts`; change `src/controller/git-flow/handover.test.ts`; create `tests/e2e/handover.test.ts`
- Gives:
  - `handOver` in `src/controller/git-flow/handover.ts`: `handOver(controller: Controller, actor: ActionCaller, senderId: string, receiverId: string): Promise<Outcome<{ reference: string; commit: string }, "no_relation" | "no_commits" | GitRefusal>>`
- Uses:
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(controller: Controller, workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>` (M3-S9-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string }` (M1-S5-T03b)
  - `startGitFlowBench` in `src/testing/git-flow-bench.ts`: `startGitFlowBench(options?: { origin?: string; workspaces?: number }): Promise<GitFlowBench>` (M3-S9-T01)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)
  - `LifecycleDeps` in `src/controller/lifecycle/start.ts`: `type LifecycleDeps = { store: Store; clock: Clock; ids: IdSource; logger: Logger; problems: Problems; projects: ProjectRecords; refresher: Refresher; dirs: MindheadDirectories; hostOf(hostId: string): Outcome<LifecycleHost, string>; steps: StartStep[]; links: WorkspaceLinks; locks: WorkspaceLocks }` (M2-S7-T02)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `makeExecEngine` in `src/testing/exec-engine.ts`: `makeExecEngine(containers: Record<string, Record<string, string>>): Promise<{ engine: EngineAccess; calls(): string[][]; loseNext(when: "before" | "after"): void; remove(): Promise<void> }>` (M2-S7-T06)

**Goal.** A handover sends the newest commits of the sender, and only the code volume of the receiver gets them.

**Steps**
1. In `handover.ts`, change the first parameter of `handOver` to the controller. The function takes what it had from `deps` from `controller.lifecycle`, and each caller gives the controller. The four earlier tests give a `startTestController` whose `lifecycle.hostOf` has the engine of `makeExecEngine`. The check of the relation stays the first step.
2. After the check, call `fetchWorkspaceHead` for the sender. Its commit is the commit of the handover. `no_branch` gives `no_commits`, and `bad_object` and `git_failed` give `git_refused`.
3. If the sender does not answer (`unknown`), use the commit of the reference `head` that the mirror has. If it is absent, give the `unknown`. The result then has the commit of the mirror, so that the caller can show it.
4. The push to `refs/remotes/mindhead/<sender name>` of the receiver stays as it is.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-19: only the code volume of the receiver has the commit` | `tests/e2e/handover.test.ts` | On `serveTarget`, three workspaces of one project. The agent of the first one makes a commit. After `handOver` to the second one, `git cat-file -t <commit>` in `/workspace` of the second one prints `commit`. In the third one it exits with 128, also with `--git-dir=/mindhead/repo`. |
| `GIT-19: a handover without a relation copies nothing` | `src/controller/git-flow/handover.test.ts` | On `startGitFlowBench({ workspaces: 2 })`, with an agent without a relation, the result is `failure` `no_relation`, and `calls()` is empty. |
| `GIT-19: a sender that does not answer gives its last known commit` | same | On the same bench, `commit` and `fetchWorkspaceHead` give the mirror a `head`. After `loseNext()`, `handOver` gives `success` with this commit, and the directory of the receiver has it. |

**Acceptance**

```sh
bun test src/controller/git-flow/handover.test.ts
bun test tests/e2e/handover.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The repository volume gets no commit of an agent.

### M3-S9-T04 Give the git server a login, a push and a redirect

- Size: small
- Depends on: M3-S9-T02b
- Implements: none
- Read: docs/build/conventions.md section 6.5
- Files: change `src/testing/git-server.ts`; change `src/testing/git-server.test.ts`
- Gives:
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitServer>`
  - `GitServer` in `src/testing/git-server.ts`: `type GitServer = { url(name: string): string; requests(): string[]; loginRequests(): string[]; hanging(): number; setMode(mode: GitServerMode): void; stop(): Promise<void> }`
  - `GitServerMode` in `src/testing/git-server.ts`: `type GitServerMode = "normal" | "cut" | "hang" | "refuse" | "hang-after-push" | "stop-in-answer" | { redirect: string }`
- Uses:
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)

**Goal.** A test has a git server that wants a login, accepts a push, and can lose an answer or send a client to a different server.

**Steps**
1. Add the push: `GET /<name>/info/refs?service=git-receive-pack` and `POST /<name>/git-receive-pack`, in the same form as the two paths of `git-upload-pack`, with `git receive-pack --stateless-rpc`.
2. With `login`, each request without the correct basic authentication gets status 401 and the header `WWW-Authenticate: Basic realm="git"`. `loginRequests()` has `<method> <path>` of each request that had an `Authorization` header. No list has the header itself. `requests()` and `hanging()` stay as they are.
3. `hang-after-push` gives the push to `git receive-pack`, waits for its end and then closes the connection without an answer. `stop-in-answer` sends the first 1000 bytes of a `POST` answer and then nothing.
4. `{ redirect }` answers each `GET` with status 302 and `Location: <redirect><path and query>`.
5. The server never sends a push to a branch that is checked out: `root` has bare repositories only.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `a push through the git server arrives` | `src/testing/git-server.test.ts` | `git push <url> HEAD:refs/heads/x` with the login in the environment of a helper exits with 0, and the bare repository has `x` with this commit. |
| `a request without the login is refused` | same | `git ls-remote <url>` with `GIT_TERMINAL_PROMPT=0` exits with 128, `requests()` has 1 entry, and `loginRequests()` is `[]`. |
| `hang-after-push keeps the commit and gives no answer` | same | `git push` exits with a number other than 0, and the bare repository has the branch. |
| `a redirect names the second server` | same | `fetch` with `redirect: "manual"` gives status 302 and the header `Location` with the address of the second server. |

**Acceptance**

```sh
bun test src/testing/git-server.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each test makes a random token.

### M3-S9-T04b Store a login for a git host

- Size: medium
- Depends on: M3-S9-T04
- Implements: GIT-12, GIT-14
- Read: docs/specs/interfaces/server-interface.md table 25, the row `git.login`; docs/specs/agents/logins.md, LGN-13 and LGN-16; docs/specs/workspaces/git-flow.md section 4.6
- Files: create `src/controller/logins/git-login.ts`; change `src/shared/api/logins.ts`; change `src/controller/logins/calls.ts`; create `src/controller/git-flow/git-credentials.ts`; create `src/controller/logins/git-login.test.ts`; create `src/controller/git-flow/git-credentials.test.ts`
- Gives:
  - `saveGitLogin` in `src/controller/logins/git-login.ts`: `saveGitLogin(controller: Controller, input: { url: string; token: string; user?: string }): Promise<Outcome<{ id: string; name: string }, "bad_address" | "insecure" | CredentialRefusal>>`
  - `gitLoginFor` in `src/controller/logins/git-login.ts`: `gitLoginFor(controller: Controller, address: string): Outcome<Found<{ origin: string; user: string; token: Secret }>, "insecure" | CredentialRefusal>`
  - `git.login` in `src/shared/api/logins.ts`: `git.login({ url: string; token: string; user?: string }): { id: string; name: string; account?: string; note?: string }`
  - `gitCredentialCall` in `src/controller/git-flow/git-credentials.ts`: `gitCredentialCall(controller: Controller, address: string): Outcome<Found<{ env: Record<string, string>; settings: [string, string][] }>, "insecure" | CredentialRefusal>`
  - `withoutToken` in `src/controller/git-flow/git-credentials.ts`: `withoutToken(text: string, env: Record<string, string>): string`
- Uses:
  - `Controller.credentials` in `src/controller/components/start-controller.ts`: `controller.credentials: CredentialStore` (M3-S7-T02)
  - `CredentialRefusal` in `src/controller/logins/credential-store.ts`: `type CredentialRefusal = "not_readable" | "not_writable" | "store_refused"` (M3-S7-T02)
  - `LoginRecord` in `src/shared/records/credentials.ts`: `type LoginRecord = { id: string; provider: string; name: string; account?: string; expiresAt?: number; at: number; revision: number; renewedAt?: number; problem?: { cause: string; at: number }; toSend?: boolean } // also group, projects, harnesses, without, gitOnly, git, valueRef of M3-S7-T02` (M3-S8-T03)
  - `StoredLogin` in `src/controller/logins/credential-store.ts`: `type StoredLogin = { id: string; providerId: string; record: LoginRecord }` (M3-S7-T02)
  - `loginHandlers` in `src/controller/logins/calls.ts`: `loginHandlers(controller: Controller): Map<string, Handler>` (M3-S7-T03)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitServer>` (M3-S9-T04)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `GitCall` in `src/controller/git-flow/run-git.ts`: `type GitCall = { directory?: string; args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; transfer?: boolean; ext?: { env?: Readonly<Record<string, string>> }; env?: Readonly<Record<string, string>>; settings?: readonly [string, string][] }` (M3-S9-T01)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** A person gives Mindhead a token for a git host, the controller finds it only for exactly this host, and git gets it only from the environment of one process.

**Steps**
1. In `git-login.ts`, export `saveGitLogin`. Take the scheme, the host and the port from `url` with `new URL`. A different scheme than `http` and `https`, or a user name or a password in the address, gives `bad_address`. `http` gives `insecure`, except for `127.0.0.1`, `[::1]` and `localhost` (GIT-14).
2. Save the login with the identifier and the name `<host>` or `<host>:<port>`, the group `git`, `git` `{ host, user }`, `projects` `[]` and `gitOnly` `true`. The user name is `user`, or `x-access-token` for `github.com`, else `git`. The token is the `accessToken` of the values. A login for the same host is replaced.
3. Export `gitLoginFor`. It compares the scheme, the host and the port of `address` with the logins of the group `git`. An SSH address or a directory gives `found: false`. An `http` address of a different machine with a login for its host gives `failure("insecure", ...)`.
4. Define `git.login` with the class `external` and add its handler. `bad_address` and `insecure` give `parameter-not-valid`. The answer has no token.
5. In `git-credentials.ts`, export `gitCredentialCall`. Without a login for the address, it gives `found: false`. The values go into `env` and `settings` of one `runGit` call. `env` has `MINDHEAD_GIT_USER` and `MINDHEAD_GIT_TOKEN`, and no other name. `insecure` comes from `gitLoginFor` before git starts (GIT-14).
6. `settings` has two entries in this sequence: `credential.helper` with an empty value, which removes all helpers of the person, and `credential.<scheme>://<host and port>.helper` with the text `!f() { test "$1" = get && printf 'username=%s\npassword=%s\n' "$MINDHEAD_GIT_USER" "$MINDHEAD_GIT_TOKEN"; }; f`. Git uses the second one only for this scheme, host and port.
7. Export `withoutToken`. It replaces each text that is equal to the token, also in Base64 of `user:token`, by `<removed>`. The callers use it for each text of git before it goes into a result or a log.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-14: an address without encryption is refused` | `src/controller/logins/git-login.test.ts` | `http://git.example/` gives `failure` `insecure`, and the key file and the login file are the same as before. `http://127.0.0.1:99/` is stored. |
| `GIT-14: a login is not found for a different scheme or port` | same | After a login for `https://git.example`, the addresses `https://git.example:8443/x.git` and `https://git.example.test/x.git` give `found: false`, and `http://git.example/x.git` gives `insecure`. |
| `GIT-12: the login is in no argument and no file` | `src/controller/git-flow/git-credentials.test.ts` | A program `git` at the start of `PATH` writes its arguments and those of its children (`/proc/<pid>/cmdline`) to a file and starts the real git. After a push to `startGitServer` with a login, the server has the commit, and the token is absent in this file and in all files of `MINDHEAD_HOME` except the login file. |
| `GIT-14: a connection without encryption gets no login` | same | With a login for `git.example` in the store, the address `http://git.example/x.git` gives `failure` `insecure`. `loginRequests()` of the loopback server has 1 entry or more. |
| `GIT-12: the token is removed from a text` | same | For the token `t0k`, the text `a t0k b` and the Base64 text of `u:t0k` give texts without the two. |

**Acceptance**

```sh
bun test src/controller/logins/git-login.test.ts src/controller/git-flow/git-credentials.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No request goes to the git host when a login is stored.
- [ ] The address that git gets has no user name and no password.

### M3-S9-T05 Protect a login from redirects and fall back

- Size: medium
- Depends on: M3-S9-T04b
- Implements: GIT-13, GIT-15, GIT-16
- Read: docs/specs/workspaces/git-flow.md section 4.6
- Files: create `src/controller/git-flow/origin-command.ts`; change `src/controller/git-flow/run-git.ts`; change `src/cli/commands/login.ts`; create `src/controller/git-flow/origin-command.test.ts`; change `src/cli/commands/login.test.ts`
- Gives:
  - `runOriginCommand` in `src/controller/git-flow/origin-command.ts`: `runOriginCommand(controller: Controller, address: string, call: OriginCall): Promise<Outcome<CommandOutput, OriginRefusal>>`
  - `OriginCall` in `src/controller/git-flow/origin-command.ts`: `type OriginCall = { directory?: string; args: (address: string) => string[]; transfer?: boolean; signal?: AbortSignal }`
  - `OriginRefusal` in `src/controller/git-flow/origin-command.ts`: `type OriginRefusal = "auth" | "insecure" | "redirect" | GitRefusal`
- Uses:
  - `gitCredentialCall` in `src/controller/git-flow/git-credentials.ts`: `gitCredentialCall(controller: Controller, address: string): Outcome<Found<{ env: Record<string, string>; settings: [string, string][] }>, "insecure" | CredentialRefusal>` (M3-S9-T04b)
  - `withoutToken` in `src/controller/git-flow/git-credentials.ts`: `withoutToken(text: string, env: Record<string, string>): string` (M3-S9-T04b)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitServer>` (M3-S9-T04)
  - `saveGitLogin` in `src/controller/logins/git-login.ts`: `saveGitLogin(controller: Controller, input: { url: string; token: string; user?: string }): Promise<Outcome<{ id: string; name: string }, "bad_address" | "insecure" | CredentialRefusal>>` (M3-S9-T04b)
  - `CommandOutput` in `src/controller/transport/host-command.ts`: `type CommandOutput = { exitCode: number; stdout: Uint8Array; stderr: string }` (M1-S1-T01)
  - `GitRefusal` in `src/controller/git-flow/run-git.ts`: `type GitRefusal = "git_refused" | "git_absent"` (M1-S5-T01)
  - `git.login` in `src/shared/api/logins.ts`: `git.login({ url: string; token: string; user?: string }): { id: string; name: string; account?: string; note?: string }` (M3-S9-T04b)
  - `LOGIN_COMMANDS` in `src/cli/commands/login.ts`: `const LOGIN_COMMANDS: CommandSpec[]` (M3-S7-T13)
  - `readSecretValue` in `src/cli/secret-input.ts`: `readSecretValue(prompt: string, context: CliContext): Promise<Outcome<Secret, "empty" | "interrupted">>` (M3-S2-T12)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** A login goes only to its own git host, and a refused login leads to the git configuration of the person and then to a clear message.

**Steps**
1. In `origin-command.ts`, export `runOriginCommand`. With a login, the first try is `runGit` with the values of `gitCredentialCall` and the setting `http.followRedirects` `false`. `insecure` ends the function before git starts.
2. If the first try fails with `returned error: 30`, read the target one time with `fetch(<address>/info/refs?service=git-upload-pack, { redirect: "manual" })`, without a login. A target with the same scheme, host and port gives one more first try with that address. Each other target gives `failure("redirect", "<host> sends git to <second host>. The login did not go there.")` (GIT-13).
3. If the git host refuses the login (`Authentication failed`, `returned error: 401` or `returned error: 403`), or if there is no login, run the command one time with the git configuration of the person (GIT-15): no `credential` settings of Mindhead, and `http.followRedirects` `initial`. `runGit` still sets `core.hooksPath=/dev/null`, `GIT_TERMINAL_PROMPT=0` and `BatchMode=yes`.
4. In `run-git.ts`, set `GIT_ASKPASS` and `SSH_ASKPASS` to `false` (the program that exits with 1), so that no window asks the person.
5. If this try is also refused, give `failure("auth", "<git host> refused the login. Run: mindhead login <scheme>://<host and port>")` (GIT-16). For an SSH address, the message has `Examine the SSH key for <host>.`
6. An `unknown` first try starts no second one. Each text goes through `withoutToken`.
7. In the command `login <provider>` of `login.ts`, a word with `://` is an address: read the token with `readSecretValue`, send `git.login`, and print `The login for <host> is stored.` The option `--user` gives the user name.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-13: a redirect to a second server does not get the login` | `src/controller/git-flow/origin-command.test.ts` | The first server has the mode `{ redirect }` to a second one. `loginRequests()` of the second server is `[]`, and the result is `failure` `redirect` with the two hosts with their ports. |
| `GIT-15: the git configuration of the person is the second try` | same | Mindhead has a wrong token, and the file of `GIT_CONFIG_GLOBAL` has a helper with the correct one. `ls-remote` gives `success`. |
| `GIT-16: the message names the host and the command` | same | Without the second login, the result is `failure` `auth`, and the message ends with `Run: mindhead login http://127.0.0.1:<port>`. |
| `GIT-15: an unknown first try starts no second one` | same | In the mode `hang-after-push`, the result of a push is `unknown`, and the server got one `POST`. |
| `GIT-16: the command stores the login and does not print it` | `src/cli/commands/login.test.ts` | `login https://git.example` with a random text on standard input sends one `git.login` with the text as `token`. Standard output is `The login for git.example is stored.` |

**Acceptance**

```sh
bun test src/controller/git-flow/origin-command.test.ts src/cli/commands/login.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The product never writes to the git configuration of the person.

### M3-S9-T05b Use the login for each command with the origin

- Size: medium
- Depends on: M3-S9-T05
- Implements: GIT-10, GIT-11
- Read: docs/specs/workspaces/git-flow.md section 4.6
- Files: change `src/controller/git-flow/mirror.ts`; change `src/controller/git-flow/refresh.ts`; change `src/controller/projects/project-service.ts`; change `src/controller/git-flow/push.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/git-flow/origin-runner.test.ts`; create `tests/e2e/git-credentials.test.ts`
- Gives:
  - `OriginRunner` in `src/controller/git-flow/mirror.ts`: `type OriginRunner = (address: string, call: { directory?: string; args: (address: string) => string[]; transfer?: boolean; signal?: AbortSignal }) => Promise<Outcome<CommandOutput, string>>`
  - `readOrigin` in `src/controller/git-flow/mirror.ts`: `readOrigin(run: OriginRunner, source: string): Promise<Outcome<{ branches: string[]; defaultBranch: Found<string> }, string>>`
  - `fetchOrigin` in `src/controller/git-flow/mirror.ts`: `fetchOrigin(run: OriginRunner, path: string, source: string, signal?: AbortSignal): Promise<Outcome<true, string>>`
  - `makeMirror` in `src/controller/git-flow/mirror.ts`: `makeMirror(run: OriginRunner, path: string, source: string, signal?: AbortSignal): Promise<Outcome<true, string>>`
  - `Controller.runOrigin` in `src/controller/components/start-controller.ts`: `runOrigin: (address: string, call: { directory?: string; args: (address: string) => string[]; transfer?: boolean; signal?: AbortSignal }) => Promise<Outcome<CommandOutput, string>> // the type OriginRunner`
- Uses:
  - `runOriginCommand` in `src/controller/git-flow/origin-command.ts`: `runOriginCommand(controller: Controller, address: string, call: OriginCall): Promise<Outcome<CommandOutput, OriginRefusal>>` (M3-S9-T05)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `Refresher` in `src/controller/git-flow/refresh.ts`: `interface Refresher { refresh(projectId: string): Promise<Outcome<true, GitRefusal | "not_found">>; baseForStart(projectId: string, branch: string): Promise<Outcome<StartBase, "no_base_commit" | "not_found">>; start(): void; stop(): Promise<void> }` (M1-S5-T09)
  - `ProjectService` in `src/controller/projects/project-service.ts`: `interface ProjectService // add, knownValues, set, problems, updateImage, setSource and preview have their own member signatures` (M1-S5-T14c)
  - `pushCommit` in `src/controller/git-flow/push.ts`: `pushCommit(controller: Controller, project: ProjectRecord, commit: string, branch: string): Promise<Outcome<{ note?: string }, PushRefusal>>` (M3-S9-T02)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitServer>` (M3-S9-T04)
  - `saveGitLogin` in `src/controller/logins/git-login.ts`: `saveGitLogin(controller: Controller, input: { url: string; token: string; user?: string }): Promise<Outcome<{ id: string; name: string }, "bad_address" | "insecure" | CredentialRefusal>>` (M3-S9-T04b)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `publishAsPerson` in `src/controller/git-flow/publish.ts`: `publishAsPerson(controller: Controller, input: PublishInput, operation: string): Promise<Outcome<Published, PublishRefusal | "newer_commit">>` (M3-S9-T02b)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `CommandOutput` in `src/controller/transport/host-command.ts`: `type CommandOutput = { exitCode: number; stdout: Uint8Array; stderr: string }` (M1-S1-T01)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** The refresh, the first copy and the push use the stored login on the machine of the person, and no host or workspace gets it.

**Steps**
1. In `mirror.ts`, define `OriginRunner`. In `readOrigin`, `fetchOrigin` and `makeMirror`, replace the parameter `clock` by `run`, and start each git command that has the address with it. The commands without the address stay with `runGit`.
2. In `start-controller.ts`, add `runOrigin`: `runOriginCommand` with this controller. Give it to the project service and to the refresher as `run` in their `deps`.
3. In `push.ts`, start the push with `controller.runOrigin`. The reasons `redirect` and `insecure` become `auth` in `PushRefusal`, with their message.
4. Correct each other caller that the type check names. In the tests of `mirror.ts` and `refresh.ts`, give a small runner that calls `runGit`.
5. All three operations thus run on the machine of the person (GIT-10). No function that takes a host or a workspace gets the token (GIT-11).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-10 GIT-11: no host and no workspace gets the login` | `tests/e2e/git-credentials.test.ts` | The origin is a `startGitServer` with a login. On `serveTarget`, call `addProject` with its address, start a workspace, refresh and publish: all succeed. The token is absent in `inspect` of all containers of the controller, in `/proc/*/environ` of each container, and in the output of `grep -r` of each volume, each read with `readEngine`. |
| `GIT-10: the commands with the origin run on the machine of the person` | same | `engineCalls()` of the target has no address of the git server, and the server got each request from `127.0.0.1`. |
| `GIT-10: the first copy, the refresh and the push use the same runner` | `src/controller/git-flow/origin-runner.test.ts` | A runner of the test writes the first word of `args`. `makeMirror`, `readOrigin`, `fetchOrigin` and `pushCommit` add `fetch`, `ls-remote`, `fetch` and `push`. |

**Acceptance**

```sh
bun test src/controller/git-flow/origin-runner.test.ts
bun test tests/e2e/git-credentials.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `grep -rln "runGit" src/controller` has no file that gives `runGit` an address of an origin.

**Out of scope.** A login that the person shares with a project goes to its workspaces by `sendLogins` (LGN-13); this card does not change it.

### M3-S9-T06 Stop a git transfer without progress

- Size: small
- Depends on: M3-S9-T05b, M3-S9-T03b
- Implements: GIT-28
- Read: docs/specs/hosts/transport.md, the requirement TRN-22
- Files: change `src/controller/git-flow/run-git.ts`; create `src/controller/git-flow/progress.test.ts`
- Gives: none
- Uses:
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `takeCommits` in `src/controller/git-flow/workspace-refs.ts`: `takeCommits(clock: Clock, mirror: string, workspaceId: string, source: CommitSource, branch: string): Promise<Outcome<{ commit: string }, GitRefusal>>` (M1-S5-T10)
  - `fetchOrigin` in `src/controller/git-flow/mirror.ts`: `fetchOrigin(run: OriginRunner, path: string, source: string, signal?: AbortSignal): Promise<Outcome<true, string>>` (M3-S9-T05b)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitServer>` (M3-S9-T04)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `CommitSource` in `src/controller/git-flow/workspace-refs.ts`: `type CommitSource = { kind: "directory"; path: string } | { kind: "engine"; engine: EngineAccess; container: string }` (M3-S9-T01)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `readRef` in `src/controller/git-flow/workspace-refs.ts`: `readRef(clock: Clock, mirror: string, ref: string): Promise<Outcome<Found<string>, GitRefusal>>` (M1-S5-T10)
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = ({ kind: "local" } | { kind: "shell"; prefix: readonly string[] }) & { env?: Readonly<Record<string, string>>; withoutEnv?: readonly string[] }` (M1-S5-T01)
  - `GIT_TRANSFER_IDLE_LIMIT_MS` in `src/controller/transport/host-command.ts`: `const GIT_TRANSFER_IDLE_LIMIT_MS = 180000` (M1-S1-T03)

**Goal.** A copy, a refresh or a push that stops to move ends after 3 minutes with a result that is not known.

**Steps**
1. In `run-git.ts`, a call with `transfer` adds `--progress` directly after the word `fetch` or `push`, so that git writes on standard error during a long transfer. Each new byte on standard output or standard error starts the limit again.
2. The limit is `GIT_TRANSFER_IDLE_LIMIT_MS`, which `runGit` already gives to the command as `idleLimitMs`. Add the comment `// GIT-28` there and make no second constant. A call with `transfer` has no other time limit.
3. At the limit, end the full process group of git, with `SIGTERM` and after 5 seconds with `SIGKILL`: the engine command of an `ext::` address is a child of git. Its end closes the input of `git upload-pack` in the container, which then ends.
4. The result is `unknown("timeout", "git <word> had no progress for 180 seconds.")`. The words of the message have no address.
5. The references of the mirror stay the same, because git writes them as the last step of a fetch.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-28: a copy from a workspace without progress ends after 3 minutes` | `src/controller/git-flow/progress.test.ts` | The program of the `EngineAccess` is a script that starts `git upload-pack` of a repository, gives the first 100 bytes and then sleeps. After `advance(179_999)` the call is open. After 1 ms more, it is `unknown` `timeout`, the script has no process, and `head` of the mirror is the same. |
| `GIT-28: a refresh without progress ends after 3 minutes` | same | With the mode `stop-in-answer` of the git server, `fetchOrigin` gives the same result after `advance(180_000)`. |
| `GIT-28: a slow transfer with progress continues` | same | The script writes one line on standard error for each new file in a directory. The test makes one file and calls `advance(60_000)`, ten times. The call is still open. Then the script gives the data, and the result is `success`. |

**Acceptance**

```sh
bun test src/controller/git-flow/progress.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test waits for a real minute.

### M3-S9-T07 Find the truth after an unknown git result

- Size: medium
- Depends on: M3-S9-T06
- Implements: GIT-29
- Read: docs/specs/workspaces/git-flow.md section 4.7 with table 2
- Files: create `src/controller/git-flow/verify-operation.ts`; change `src/controller/git-flow/publish.ts`; change `src/controller/git-flow/fetch-workspace.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/git-flow/verify-operation.test.ts`
- Gives:
  - `verifyPush` in `src/controller/git-flow/verify-operation.ts`: `verifyPush(controller: Controller, project: ProjectRecord, commit: string, branch: string): Promise<Outcome<"done" | "not_done">>`
  - `openPublicationKind` in `src/controller/git-flow/verify-operation.ts`: `const openPublicationKind: RecordKind<{ workspaceId: string; branch: string; commit: string; at: number }>`
  - `verifyFetch` in `src/controller/git-flow/verify-operation.ts`: `verifyFetch(controller: Controller, workspaceId: string): Promise<Outcome<"done" | "not_done">>`
  - `continuePublications` in `src/controller/git-flow/verify-operation.ts`: `continuePublications(controller: Controller): Promise<void>`
- Uses:
  - `Controller.runOrigin` in `src/controller/components/start-controller.ts`: `runOrigin: (address: string, call: { directory?: string; args: (address: string) => string[]; transfer?: boolean; signal?: AbortSignal }) => Promise<Outcome<CommandOutput, string>> // the type OriginRunner` (M3-S9-T05b)
  - `originAddress` in `src/controller/git-flow/push.ts`: `originAddress(controller: Controller, project: ProjectRecord): Promise<Outcome<string, "git_failed">>` (M3-S9-T02)
  - `publishCommit` in `src/controller/git-flow/publish.ts`: `publishCommit(controller: Controller, input: PublishInput, operation: string): Promise<Outcome<Published, PublishRefusal>>` (M3-S9-T02b)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitServer>` (M3-S9-T04)
  - `publishedBranchKind` in `src/shared/records/connections.ts`: `const publishedBranchKind: RecordKind<PublishedBranchRecord>` (M0-S3-T05b)
  - `startGitFlowBench` in `src/testing/git-flow-bench.ts`: `startGitFlowBench(options?: { origin?: string; workspaces?: number }): Promise<GitFlowBench>` (M3-S9-T01)
  - `PublishInput` in `src/controller/git-flow/publish.ts`: `type PublishInput = { workspaceId: string; commit: string; branch?: string; title?: string; body?: string; pr?: boolean }` (M3-S9-T02b)
  - `GitServer` in `src/testing/git-server.ts`: `type GitServer = { url(name: string): string; requests(): string[]; loginRequests(): string[]; hanging(): number; setMode(mode: GitServerMode): void; stop(): Promise<void> }` (M3-S9-T04)
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(controller: Controller, workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>` (M3-S9-T01)
  - `engineAddress` in `src/controller/git-flow/engine-address.ts`: `engineAddress(engine: EngineAccess, args: readonly string[]): { address: string; env: Record<string, string> }` (M3-S9-T01)
  - `readRef` in `src/controller/git-flow/workspace-refs.ts`: `readRef(clock: Clock, mirror: string, ref: string): Promise<Outcome<Found<string>, GitRefusal>>` (M1-S5-T10)
  - `GitFlowBench` in `src/testing/git-flow-bench.ts`: `type GitFlowBench = { test: TestController; clock: TestClock; projectId: string; origin: string; mirror: string; workspaces: { id: string; directory: string }[]; calls(): string[][]; loseNext(): void; commit(files: Record<string, string>, n?: number): Promise<string>; stop(): Promise<void> }` (M3-S9-T01)

**Goal.** After a lost answer the controller reads the real condition before it repeats an operation.

**Steps**
1. In `verify-operation.ts`, export `verifyPush`. It calls `controller.runOrigin(address, { args: (a) => ["ls-remote", "--", a, "refs/heads/<branch>"] })` with the address of `originAddress`. A line that starts with the commit is `done`, a different or absent line is `not_done`. Each result that is not a `success` gives `unknown("connection_lost", <its message>)`.
2. Export `verifyFetch`. It runs `git ls-remote <address> refs/heads/<branch>` as `fetchWorkspaceHead` runs its command, with the address of `engineAddress` and its `ext`, and compares the commit with `readRef` of `refs/mindhead/<workspace identifier>/head` in the mirror. Equal commits are `done`, others `not_done`. A read that is not a `success` gives `unknown` with its cause.
3. Export `openPublicationKind` with the name `openPublication`, the key `[workspaceId, branch]` and `refs` with the workspace (addition to the specification). In `start-controller.ts`, add it at the end of the kinds that the store gets. `publishCommit` puts this record before the push. It deletes it in the `transact` that writes the record of `publishedBranchKind`, or after a `failure`.
4. In `publishCommit`, call `verifyPush` after an `unknown` push. `done` is a success. `not_done` permits one more push. An `unknown` check, or a second `unknown` push, gives `unknown("connection_lost", "It is not known if <branch> is at the origin. Look at the branch before you publish again.")` and keeps the open record. No other push starts.
5. Export `continuePublications`. It reads each record of `openPublicationKind` and calls `verifyPush`. `done` writes the record of `publishedBranchKind` and deletes the open record in one `transact`. `not_done` deletes the open record. It never starts a push. `start-controller.ts` calls it one time after the start and does not wait for it.
6. An `unknown` keeps the record and calls `controller.problems.raise("open-publication:<workspace identifier>:<branch>", error)`. `error` has the code `git-failed`, the outcome `not known`, `what` = the text of step 4, `cause` = the message of the check, `next` = `Look at the branch at the origin.` and an empty `request`. A later known result ends this problem.
7. In `fetchWorkspaceHead`, call `verifyFetch` after an `unknown` copy. `done` is a success with the commit of the mirror. `not_done` permits one more copy, and its result is the result of the function, also an `unknown`. An `unknown` check gives the `unknown` of the first copy.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-29: a push with a lost answer is found and not repeated` | `src/controller/git-flow/verify-operation.test.ts` | `startGitServer(root)` has the bare repository `shop.git` with one commit. `bench` is `startGitFlowBench({ origin: server.url("shop.git") })`. `commit = await bench.commit({ a: "1" })`, then `setMode("hang-after-push")`. `publishCommit(bench.test.controller, { workspaceId: bench.workspaces[0].id, commit }, "0".repeat(32))` after `fetchWorkspaceHead` gives `success`, and `requests()` of the server has one `POST` with `git-receive-pack`. |
| `GIT-29: an origin that does not answer the check stays not known` | same | The same, and the test replaces `controller.runOrigin` by a function that gives `unknown("timeout", "x")` if `args("o")[0]` is `ls-remote`, and calls the real one for the others. `publishCommit` gives `unknown` with the text of step 4. After `bench.test.stop()`, `startTestController({ home: bench.test.home })` stores the record of `publishedBranchKind` with the commit in at most 5000 ms, and the server got no second `POST`. |
| `GIT-29: a push that did not arrive is repeated one time` | same | The test replaces `controller.runOrigin` by a function that gives `unknown("timeout", "x")` for its first call with `push` and does not start git. It calls the real one for each other call. The result is `success`, and the server got one `POST` with `git-receive-pack`. |
| `GIT-29: a broken copy is compared before a repeat` | same | After one `fetchWorkspaceHead`, call `bench.loseNext()` and `fetchWorkspaceHead` again. The result is `success` with the same commit, and `bench.calls()` has two new lines with `upload-pack`: the lost copy and the read of `ls-remote`. |
| `GIT-29: an open publication without an answer raises a problem` | same | `continuePublications` with an open record and a `runOrigin` that always gives `unknown("timeout", "x")`: `controller.problems.present()` has one entry whose key starts with `open-publication:`. The record stays, and `runOrigin` got no `push`. |

**Acceptance**

```sh
bun test src/controller/git-flow/verify-operation.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Table 2 of Git flow has one function for the push and one for the copy.
- [ ] No test and no code sends a second push after a check that gave no answer.

### M3-S9-T07b Show the commits and the changes without a commit

- Size: medium
- Depends on: M3-S9-T07
- Implements: GIT-30
- Secondary: GIT-26
- Read: docs/specs/interfaces/server-interface.md section 4, the rows `repo.status`, `ChangedFile` and `Commit`
- Files: create `src/controller/git-flow/repository-status.ts`; create `src/supervisor/repository-status.ts`; change `src/supervisor/supervisor.ts`; change `src/controller/git-flow/calls.ts`; create `src/controller/git-flow/repository-status.test.ts`; create `src/supervisor/repository-status.test.ts`
- Gives:
  - `countCommits` in `src/controller/git-flow/repository-status.ts`: `countCommits(controller: Controller, projectId: string, from: string, to: string): Promise<Outcome<number, "git_failed">>`
  - `readRepositoryStatus` in `src/controller/git-flow/repository-status.ts`: `readRepositoryStatus(controller: Controller, workspaceId: string, commit?: string): Promise<Outcome<RepositoryStatus, "no_branch" | "git_failed">>`
  - `readWorkingChanges` in `src/supervisor/repository-status.ts`: `readWorkingChanges(directory: string): Promise<Outcome<{ dirty: boolean; files: number }, "git_failed">>`
- Uses:
  - `RepositoryStatus` in `src/shared/api/repository.ts`: `type RepositoryStatus = { branch: string; head: string; base: string; ahead: number | "not_known"; commits: Commit[]; files: ChangedFile[]; cut: boolean; dirty: boolean | "not_known"; dirtyFiles: number | "not_known"; causes: string[] }` (M3-S9-T02b)
  - `repo.status` in `src/shared/api/repository.ts`: `repo.status({ id: string }): RepositoryStatus` (M3-S9-T02b)
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(controller: Controller, workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>` (M3-S9-T01)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `LinkHandlers` in `src/shared/link/session.ts`: `type LinkHandlers = Record<string, (params: unknown) => Promise<Outcome<unknown, string>>>` (M2-S5-T03)
  - `gitFlowHandlers` in `src/controller/git-flow/calls.ts`: `gitFlowHandlers(controller: Controller): Map<string, Handler>` (M3-S9-T02b)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `openLink` in `src/controller/lifecycle/control.ts`: `openLink(controller: Pick<Controller, "lifecycle">, workspaceId: string): Found<WorkspaceLink>` (M2-S8-T10)
  - `startGitFlowBench` in `src/testing/git-flow-bench.ts`: `startGitFlowBench(options?: { origin?: string; workspaces?: number }): Promise<GitFlowBench>` (M3-S9-T01)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)

**Goal.** A client gets the commits and the files of a workspace from the mirror, and a number that cannot be calculated is shown as not known.

**Steps**
1. In `repository-status.ts` of the supervisor, export `readWorkingChanges`. It counts the entries of `git --no-optional-locks status --porcelain=v2 -z --untracked-files=all`. A rename is one entry with two paths. An error gives `git_failed`. Answer the link method `repo.status` with it for `/workspace`, and add the handler in `supervisor.ts`.
2. In `repository-status.ts` of the controller, export `countCommits` with `rev-list --count <from>..<to>` in `controllerFiles(controller.directories).mirror(<project>)`. Output that is no number gives `git_failed`. An error is never 0 (GIT-30).
3. Export `readRepositoryStatus`. Without `commit`, it calls `fetchWorkspaceHead`. Read the base from the reference `base`, the commits with `log -z --format=%H%x1f%ct%x1f%s -n 200`, and the files with `diff --raw --numstat -z --find-renames --no-ext-diff --no-textconv <base> <head>`, cut at 1000 files with `cut` `true`. `hash` is the new blob.
4. If the base or a command fails, `ahead` is `not_known`, and `causes` has the cause. Ask the link of `openLink` for `repo.status` with `requestRead`. Without a link or an answer, `dirty` and `dirtyFiles` are `not_known`, and `causes` has the cause.
5. In `calls.ts`, give the handler of `repo.status` the result of `readRepositoryStatus`. A `failure` gives the code `git-failed`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-30: a damaged base reference gives not known and not 0` | `src/controller/git-flow/repository-status.test.ts` | On `startGitFlowBench`, call `fetchWorkspaceHead`, then write 40 times `1` into the file of `refs/mindhead/<id>/base`. `countCommits` gives `failure`, and `ahead` of `readRepositoryStatus` is `not_known`. |
| `GIT-30: the status has the commits and the files` | same | For two commits with three files, `ahead` is 2, `commits` has the two subjects, and `files` has the three paths with their additions. |
| `GIT-26: the number of changed files comes from the workspace` | `src/supervisor/repository-status.test.ts` | In a repository with one changed file, one staged file and one new file with a line break in its name, the result is `{ dirty: true, files: 3 }`. After a commit of all, it is `{ dirty: false, files: 0 }`. |
| `GIT-26: no answer is not a clean working tree` | `src/controller/git-flow/repository-status.test.ts` | A connected test supervisor answers `{ dirty: false, files: 0 }`: `dirty` is `false`. After its `stop()`, `dirty` and `dirtyFiles` are `not_known`. |

**Acceptance**

```sh
bun test src/controller/git-flow/repository-status.test.ts src/supervisor/repository-status.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No function has a default number for a failure.

**Out of scope.** The diff of a file in the window (M4-S7).

### M3-S9-T08 Record a publication request of an agent

- Size: medium
- Depends on: M3-S9-T07
- Implements: GIT-31, GIT-32, GIT-38, GIT-54
- Read: docs/specs/workspaces/git-flow.md section 4.8
- Files: create `src/controller/git-flow/publication-request.ts`; change `src/shared/records/messages.ts`; create `src/controller/git-flow/publication-request.test.ts`; change `src/controller/data-model/message-records.test.ts`
- Gives:
  - `requestPublication` in `src/controller/git-flow/publication-request.ts`: `requestPublication(controller: Controller, workspaceId: string, input: { branch?: string; title?: string; body?: string }, operation: string): Promise<Outcome<PublicationAnswer, PublishRefusal | "denied">>`
  - `PublicationAnswer` in `src/controller/git-flow/publication-request.ts`: `type PublicationAnswer = { state: "open"; requestId: string; branch: string } | { state: "published"; branch: string; commit: string }`
  - `PublicationRequestRecord` in `src/shared/records/messages.ts`: `type PublicationRequestRecord = { workspaceId: string; id: string; commit: string; branch: string; title: string; body: string; at: number; state: "open" | "approved" | "refused" | "published"; decision?: "approved" | "refused"; by?: RecordActor; decidedAt?: number; reason?: string }`
- Uses:
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(controller: Controller, workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>` (M3-S9-T01)
  - `publishCommit` in `src/controller/git-flow/publish.ts`: `publishCommit(controller: Controller, input: PublishInput, operation: string): Promise<Outcome<Published, PublishRefusal>>` (M3-S9-T02b)
  - `checkTargetBranch` in `src/controller/git-flow/check-branch.ts`: `checkTargetBranch(controller: Controller, project: ProjectRecord, branch: string): Promise<Outcome<true, "main_branch" | "bad_name">>` (M3-S9-T02)
  - `PublishRefusal` in `src/controller/git-flow/publish.ts`: `type PublishRefusal = PushRefusal | "main_branch" | "bad_name" | "no_branch" | "bad_object"` (M3-S9-T02b)
  - `publicationRequestKind` in `src/shared/records/messages.ts`: `const publicationRequestKind: RecordKind<PublicationRequestRecord>` (M0-S3-T06b)
  - `ProjectRecord` in `src/shared/records/projects.ts`: `type ProjectRecord = { id: string; name: string; source: string; settings: Record<string, unknown>; imageDigest?: string; imageDigestAt?: number; approvedAddresses: string[]; refreshedAt?: number; refreshFailure?: string }` (M0-S3-T02b)
  - `startGitFlowBench` in `src/testing/git-flow-bench.ts`: `startGitFlowBench(options?: { origin?: string; workspaces?: number }): Promise<GitFlowBench>` (M3-S9-T01)
  - `RecordActor` in `src/shared/records/common.ts`: `const RecordActor: z.ZodType<RecordActor>; type RecordActor = { kind: "person" | "agent" | "orchestrator" | "automatic"; workspaceId?: string; name?: string; via?: string }` (M0-S3-T02)

**Goal.** The publication setting decides if a request of an agent waits for a person, is refused, or publishes at once.

**Steps**
1. In `messages.ts`, add `state` and `decidedAt` to `PublicationRequestRecord` and to the schema of `publicationRequestKind` (addition to the specification). Give the record of `message-records.test.ts` the two fields.
2. In `publication-request.ts`, export `requestPublication`. Read `settings.publish` of the project record at each request. An absent value is `ask`. `deny`, and each value that is not `ask` or `allow`, gives `failure("denied", "The project does not permit a publication by an agent.")` and stores nothing (GIT-32).
3. The branch is `input.branch`, or `mindhead/<workspace name>`. For each setting, it must start with `mindhead/` and have one more character after it (GIT-38), and must pass `checkTargetBranch`. Else give `bad_name` or `main_branch`.
4. For `ask`, call `fetchWorkspaceHead`, store the request with the commit of the mirror and the state `open`, and answer `open`. Do not push (GIT-31). An open request of the same workspace and branch keeps its identifier and gets the new values.
5. For `allow`, call `fetchWorkspaceHead` and `publishCommit`, and store the request with the state `published`, the decision `approved` and `by` with the kind `automatic` and the name `publish setting` (GIT-54). A failed push stores no request.
6. The title and the body are text of an agent: `title` is cut at 200 characters and `body` at 60000. Without a title, use the subject of the commit.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-31: with ask nothing goes to the origin` | `src/controller/git-flow/publication-request.test.ts` | On `startGitFlowBench` with `publish` `ask`, a request gives the state `open`, `ls-remote` of the origin has no new branch, and the record has the commit of the mirror. A second request gives the same `requestId`. |
| `GIT-32: with deny the answer is an error and no entry exists` | same | The result is `failure` `denied`, and the store has no publication request. The setting text `other` in the project record has the same effect. |
| `GIT-54: with allow the commit is at the origin at once` | same | The origin has the commit, and the state of the record is `published`. Requests for `main`, `next` and `release` give a `failure`, and the origin has no such change. |
| `GIT-38: an agent publishes only below mindhead/` | same | `release`, `mindhead`, `mindhead/` and `mindhead/../release` give `bad_name` for `ask` and `allow` and `denied` for `deny`. The origin has no change. |

**Acceptance**

```sh
bun test src/controller/git-flow/publication-request.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] All settings use one function for the branch check.

**Out of scope.** The branch of a task for an orchestrator (M5-S4). The replacement of a branch: an agent cannot use it.

### M3-S9-T08b Accept the request of an agent through the link

- Size: medium
- Depends on: M3-S9-T08
- Implements: none
- Secondary: GIT-31
- Read: docs/specs/interfaces/link-messages.md section 4 "Agent requests", the row `agent.publish`
- Files: change `src/shared/link/catalog.ts`; create `src/controller/git-flow/agent-publish.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/git-flow/agent-publish.test.ts`
- Gives:
  - `agentPublish` in `src/controller/git-flow/agent-publish.ts`: `agentPublish(controller: Controller): SupervisorRequestHandler`
- Uses:
  - `SupervisorRequestHandler` in `src/controller/transport/supervisor-requests.ts`: `type SupervisorRequestHandler = (workspaceId: string, method: string, params: unknown) => Promise<Outcome<unknown, string>>` (M2-S5-T11)
  - `requestPublication` in `src/controller/git-flow/publication-request.ts`: `requestPublication(controller: Controller, workspaceId: string, input: { branch?: string; title?: string; body?: string }, operation: string): Promise<Outcome<PublicationAnswer, PublishRefusal | "denied">>` (M3-S9-T08)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `TestSupervisor` in `src/testing/test-supervisor.ts`: `type TestSupervisor = { argv: string[]; received(): Promise<{ method: string; id: number; params: unknown }[]>; answers(): Promise<unknown[]>; send(step: ScriptedStep): Promise<void>; stop(): Promise<void> }` (M2-S5-T04)
  - `registerSupervisorRequests` in `src/controller/transport/supervisor-requests.ts`: `registerSupervisorRequests(controller: object, prefix: string, handler: SupervisorRequestHandler): void` (M2-S5-T11)
  - `PublicationAnswer` in `src/controller/git-flow/publication-request.ts`: `type PublicationAnswer = { state: "open"; requestId: string; branch: string } | { state: "published"; branch: string; commit: string }` (M3-S9-T08)
  - `startGitFlowBench` in `src/testing/git-flow-bench.ts`: `startGitFlowBench(options?: { origin?: string; workspaces?: number }): Promise<GitFlowBench>` (M3-S9-T01)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)

**Goal.** The controller answers `agent.publish` for the workspace of the link, and refuses each other request as before.

**Steps**
1. In `catalog.ts`, replace the schemas of `agent.publish` in `LINK_CATALOG`: the parameters are `{ title?, body?, branch?, op }` with an operation identifier as `op`, and the answer is `PublicationAnswer`. A field that is not in the schema, for example `workspaceId`, is dropped and has no effect.
2. In `agent-publish.ts`, export `agentPublish`. It calls `requestPublication` with the `workspaceId` that the link gives to the handler, and with `op` as the operation. It returns its `Outcome`: the session sends the message of a `failure` as the error text.
3. In `start-controller.ts`, call `registerSupervisorRequests(controller, "agent.publish", agentPublish(controller))`. The other methods keep their refusal until M5-S1.
4. The same `op` two times gives the same answer and stores one request.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-31: agent.publish makes an open request for the workspace of the link` | `src/controller/git-flow/agent-publish.test.ts` | On `startGitFlowBench`, a test supervisor of `test.connect` sends the request `agent.publish` with `title` `T`. Its `answers()` have the state `open`, and the store has one request with the identifier of this workspace and the title `T`. |
| `GIT-31: the parameters cannot select a workspace` | same | With `workspaceId` of the second workspace of the bench in the parameters, the store has one request, for the workspace of the link. |
| `GIT-31: a repeated request has one effect` | same | Two messages with the same `op` give equal answers, and the store has one request. |
| `GIT-31: other agent requests are not available` | same | `agent.status` gets an answer with `ok` `false`, and the store has no request. |

**Acceptance**

```sh
bun test src/controller/git-flow/agent-publish.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The identity of the agent comes only from the link.

### M3-S9-T09 Decide about a publication request

- Size: small
- Depends on: M3-S9-T08, M3-S9-T07b
- Implements: GIT-34, GIT-35, GIT-36
- Secondary: GIT-33
- Read: docs/specs/workspaces/git-flow.md section 4.8
- Files: create `src/controller/git-flow/decide-request.ts`; change `src/controller/git-flow/verify-operation.ts`; create `src/controller/git-flow/decide-request.test.ts`
- Gives:
  - `readRequestView` in `src/controller/git-flow/decide-request.ts`: `readRequestView(controller: Controller, requestId: string): Promise<Outcome<RequestView, "no_request" | "git_failed">>`
  - `decideRequest` in `src/controller/git-flow/decide-request.ts`: `decideRequest(controller: Controller, requestId: string, input: { commit: string; approve: boolean; reason?: string }, actor: Actor): Promise<Outcome<{ approved: boolean; at: number }, DecisionRefusal>>`
  - `DecisionRefusal` in `src/controller/git-flow/decide-request.ts`: `type DecisionRefusal = PublishRefusal | "not_a_person" | "no_request" | "decided" | "newer_commit" | "view_not_known"`
  - `RequestView` in `src/controller/git-flow/decide-request.ts`: `type RequestView = { id: string; workspaceId: string; request: PublicationRequestRecord; status: RepositoryStatus }`
- Uses:
  - `publicationRequestKind` in `src/shared/records/messages.ts`: `const publicationRequestKind: RecordKind<PublicationRequestRecord>` (M0-S3-T06b)
  - `RepositoryStatus` in `src/shared/api/repository.ts`: `type RepositoryStatus = { branch: string; head: string; base: string; ahead: number | "not_known"; commits: Commit[]; files: ChangedFile[]; cut: boolean; dirty: boolean | "not_known"; dirtyFiles: number | "not_known"; causes: string[] }` (M3-S9-T02b)
  - `readRepositoryStatus` in `src/controller/git-flow/repository-status.ts`: `readRepositoryStatus(controller: Controller, workspaceId: string, commit?: string): Promise<Outcome<RepositoryStatus, "no_branch" | "git_failed">>` (M3-S9-T07b)
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(controller: Controller, workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>` (M3-S9-T01)
  - `publishCommit` in `src/controller/git-flow/publish.ts`: `publishCommit(controller: Controller, input: PublishInput, operation: string): Promise<Outcome<Published, PublishRefusal>>` (M3-S9-T02b)
  - `PublishRefusal` in `src/controller/git-flow/publish.ts`: `type PublishRefusal = PushRefusal | "main_branch" | "bad_name" | "no_branch" | "bad_object"` (M3-S9-T02b)
  - `Actor` in `src/controller/delivery/authorization.ts`: `type Actor = { kind: "person"; client: string } | { kind: "agent"; workspaceId: string } | { kind: "automatic"; name: string }` (M3-S5-T11)
  - `continuePublications` in `src/controller/git-flow/verify-operation.ts`: `continuePublications(controller: Controller): Promise<void>` (M3-S9-T07)
  - `verifyPush` in `src/controller/git-flow/verify-operation.ts`: `verifyPush(controller: Controller, project: ProjectRecord, commit: string, branch: string): Promise<Outcome<"done" | "not_done">>` (M3-S9-T07)
  - `PublicationRequestRecord` in `src/shared/records/messages.ts`: `type PublicationRequestRecord = { workspaceId: string; id: string; commit: string; branch: string; title: string; body: string; at: number; state: "open" | "approved" | "refused" | "published"; decision?: "approved" | "refused"; by?: RecordActor; decidedAt?: number; reason?: string }` (M3-S9-T08)
  - `startGitFlowBench` in `src/testing/git-flow-bench.ts`: `startGitFlowBench(options?: { origin?: string; workspaces?: number }): Promise<GitFlowBench>` (M3-S9-T01)
  - `Controller.runOrigin` in `src/controller/components/start-controller.ts`: `runOrigin: (address: string, call: { directory?: string; args: (address: string) => string[]; transfer?: boolean; signal?: AbortSignal }) => Promise<Outcome<CommandOutput, string>> // the type OriginRunner` (M3-S9-T05b)

**Goal.** The approval of a person publishes exactly the commit and the branch that the person saw, and nobody else can approve.

**Steps**
1. In `decide-request.ts`, export `readRequestView`: the request and `readRepositoryStatus` for the commit of the request. If `ahead` is `not_known`, the result is `unknown`: a person cannot see what they approve (GIT-33).
2. Export `decideRequest`. An actor whose `kind` is not `person` gives `failure("not_a_person", ...)` as the first check (GIT-36). A request that is not open gives `decided` without an effect.
3. For an approval, call `fetchWorkspaceHead`. If its commit is not the commit of the request, write the new commit into the request and give `newer_commit` with it (GIT-35). If `commit` is not the commit of the request, give `newer_commit` also. If the workspace does not answer, continue with the request: its commit is in the mirror.
4. Read `readRequestView`. An `unknown` view gives `view_not_known`, and nothing is published.
5. Store the state and the decision `approved`, `by` with the kind `person` and the client as `via`, and `decidedAt`. Then call `publishCommit` with the commit and the branch of the request (GIT-34), then store `published`. A `failure` of the push stores the state `open` again.
6. A refusal stores the state and the decision `refused`, `by`, `decidedAt` and the reason. In `continuePublications`, a request in the state `approved` becomes `published` if `verifyPush` gives `done`, and `open` again if it gives `not_done`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-33: the view has the commits, the files, the branch and the title` | `src/controller/git-flow/decide-request.test.ts` | On `startGitFlowBench`, for two commits and three files, the view has the two subjects, the three paths, the branch and the title. With a damaged base reference, `readRequestView` gives `unknown`, and an approval gives `view_not_known`. |
| `GIT-34 GIT-35: an old approval publishes nothing and shows the new commit` | same | Make a commit after the request and approve the old one: the result is `newer_commit`, the origin has no new branch, and the request has the new commit. An approval of the new commit gives the origin exactly this commit. |
| `GIT-36: only a person can approve` | same | The actors `{ kind: "agent", workspaceId }` and `{ kind: "automatic", name: "timer" }`, and an object without `kind`, give `not_a_person`. The state stays `open`, and the origin is the same. |
| `GIT-34: a second approval has no second effect` | same | The second approval gives `failure` `decided`, and `controller.runOrigin` got one call with `push`. |

**Acceptance**

```sh
bun test src/controller/git-flow/decide-request.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `decideRequest` never pushes a branch name in the place of a commit identifier.

### M3-S9-T09b Give the requests to the clients

- Size: medium
- Depends on: M3-S9-T09, M3-S9-T08b
- Implements: GIT-33
- Secondary: GIT-36, GIT-35
- Read: docs/specs/interfaces/server-interface.md table 25, the row `inbox.publish`, and table 4
- Files: create `src/shared/api/inbox.ts`; create `src/controller/git-flow/inbox-calls.ts`; change `src/controller/server-interface/state.ts`; change `src/shared/api/repository.ts`; create `src/controller/git-flow/inbox-calls.test.ts`
- Gives:
  - `RequestEntry` in `src/shared/api/inbox.ts`: `type RequestEntry = { id: string; kind: "publication" | "confirmation" | "address"; workspaceId?: string; projectId?: string; title: string; at: number }`
  - `inbox.publish` in `src/shared/api/inbox.ts`: `inbox.publish({ id: string; commit: string; approve: boolean; reason?: string }): { approved: boolean; at: number }`
  - `inbox.publication` in `src/shared/api/inbox.ts`: `inbox.publication({ id: string }): PublicationView`
  - `PublicationView` in `src/shared/api/repository.ts`: `type PublicationView = { id: string; workspaceId: string; branch: string; title: string; body: string; status: RepositoryStatus }`
  - `inboxHandlers` in `src/controller/git-flow/inbox-calls.ts`: `inboxHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `readRequestView` in `src/controller/git-flow/decide-request.ts`: `readRequestView(controller: Controller, requestId: string): Promise<Outcome<RequestView, "no_request" | "git_failed">>` (M3-S9-T09)
  - `decideRequest` in `src/controller/git-flow/decide-request.ts`: `decideRequest(controller: Controller, requestId: string, input: { commit: string; approve: boolean; reason?: string }, actor: Actor): Promise<Outcome<{ approved: boolean; at: number }, DecisionRefusal>>` (M3-S9-T09)
  - `publishCommit` in `src/controller/git-flow/publish.ts`: `publishCommit(controller: Controller, input: PublishInput, operation: string): Promise<Outcome<Published, PublishRefusal>>` (M3-S9-T02b)
  - `RepositoryStatus` in `src/shared/api/repository.ts`: `type RepositoryStatus = { branch: string; head: string; base: string; ahead: number | "not_known"; commits: Commit[]; files: ChangedFile[]; cut: boolean; dirty: boolean | "not_known"; dirtyFiles: number | "not_known"; causes: string[] }` (M3-S9-T02b)
  - `publicationRequestKind` in `src/shared/records/messages.ts`: `const publicationRequestKind: RecordKind<PublicationRequestRecord>` (M0-S3-T06b)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `stateHandlers` in `src/controller/server-interface/state.ts`: `stateHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `Actor` in `src/controller/delivery/authorization.ts`: `type Actor = { kind: "person"; client: string } | { kind: "agent"; workspaceId: string } | { kind: "automatic"; name: string }` (M3-S5-T11)
  - `startGitFlowBench` in `src/testing/git-flow-bench.ts`: `startGitFlowBench(options?: { origin?: string; workspaces?: number }): Promise<GitFlowBench>` (M3-S9-T01)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)

**Goal.** Each client can list the open requests, read the full contents of one, and send the decision of the person.

**Steps**
1. In `src/shared/api/inbox.ts`, define `inbox.publication` with the class `read` (addition to the specification: the state has only the record, and a client must show the commits and the files) and `inbox.publish` with the class `external`.
2. In `inbox-calls.ts`, export `inboxHandlers` and add it to `productHandlers`. `inbox.publication` gives the values of `readRequestView`. An `unknown` view stays `unknown`, never an empty list (GIT-33).
3. `inbox.publish` calls `decideRequest` with the actor `{ kind: "person", client: context.client }`. A call with the server token is a call of the person. A request of a link never reaches this handler: the link has no method with this name (GIT-36).
4. Map `no_request` to `object-not-known`, `decided` to `state-not-permitted`, `newer_commit` to `commit-changed`, `not_a_person` to `not-owner` and `view_not_known` to `result-not-known`. The refusals of `publishCommit` have the codes of `workspace.publish`.
5. In `state.ts`, add the list `inbox` to `objects` of `state`, with each open publication request as a `RequestEntry` with the title of the request. Later cards add the other kinds.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-33: a client gets the four items of a request` | `src/controller/git-flow/inbox-calls.test.ts` | On `startGitFlowBench`, `inbox.publication` gives two commits, three files, the branch and the title. With a damaged base reference, the answer is `unknown`. |
| `GIT-36: a request of an agent does not reach the decision` | same | A test supervisor of `test.connect` sends the request `inbox.publish`: its answer has `ok` `false`, and the request stays `open`. |
| `GIT-33: the state has only open requests` | same | With one open and one refused request, the list `inbox` has one entry with `kind` `publication`. After the approval, it has none. |
| `GIT-35: a changed commit gives its own error code` | same | `inbox.publish` with an old commit gives `failure` `commit-changed`. |

**Acceptance**

```sh
bun test src/controller/git-flow/inbox-calls.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The title and the body are marked as text from outside with the workspace as the source.

### M3-S9-T10 Let an agent ask for a publication

- Size: medium
- Depends on: M3-S9-T09b
- Implements: TST-16
- Read: docs/specs/interfaces/agent-command.md, the requirements AGC-4, AGC-5 and AGC-34
- Files: create `src/agentcmd/commands/publish.ts`; change `src/agentcmd/main.ts`; create `src/supervisor/agent-publish.ts`; change `src/supervisor/supervisor.ts`; create `src/agentcmd/commands/publish.test.ts`; create `tests/e2e/publish-approval.test.ts`
- Gives:
  - `runPublish` in `src/agentcmd/commands/publish.ts`: `runPublish(args: string[], io: { socketPath: string; out(text: string): void; err(text: string): void; ids: IdSource }): Promise<number>`
  - `answerAgentPublish` in `src/supervisor/agent-publish.ts`: `answerAgentPublish(line: unknown, requestController: (method: string, params: unknown) => Promise<Outcome<unknown>>): Promise<Outcome<unknown>>`
- Uses:
  - `runAgentProgram` in `src/agentcmd/main.ts`: `runAgentProgram(argv: string[], env: Record<string, string | undefined>): Promise<number>` (M3-S3-T06)
  - `requestController` in `src/supervisor/supervisor.ts`: `requestController(supervisor: Supervisor, method: string, params: unknown): Promise<Outcome<unknown, RequestReason>>` (M2-S5-T05)
  - `agentPublish` in `src/controller/git-flow/agent-publish.ts`: `agentPublish(controller: Controller): SupervisorRequestHandler` (M3-S9-T08b)
  - `inbox.publish` in `src/shared/api/inbox.ts`: `inbox.publish({ id: string; commit: string; approve: boolean; reason?: string }): { approved: boolean; at: number }` (M3-S9-T09b)
  - `inbox.publication` in `src/shared/api/inbox.ts`: `inbox.publication({ id: string }): PublicationView` (M3-S9-T09b)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForText` in `src/testing/scripted-workspace.ts`: `waitForText(workspace: ScriptedWorkspace, text: string, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** The command `mindhead publish` in a workspace makes the request, and a lifecycle test shows the full path from the agent to the origin.

**Steps**
1. In `publish.ts`, export `runPublish` for `mindhead publish [--title <text>] [--body <text>]`. It writes one JSON line `{ "method": "agent.publish", "params": { "title", "body", "op" } }` to the socket `/run/mindhead/guest.sock` and reads one line with an `Outcome`. An unknown option prints the syntax on standard error and exits with 1.
2. For `open`, print `Branch <branch>: the request is open. A person must approve it.` and exit with 0. For `published`, print `Branch <branch>: published at <commit>.` A `failure` prints its message on standard error and exits with 1.
3. Without an answer in 600 seconds, or after an `unknown`, print `The result is not known. Run the command again.` on standard error and exit with 2. A second run is safe: an open request is updated.
4. In `main.ts`, add the word `publish`. An unknown word, for example `approve`, prints `<word> is not a command.` on standard error and exits with 1.
5. In `agent-publish.ts`, export `answerAgentPublish`. It takes only the fields `title`, `body` and `op`, and sends them with `requestController`. In `supervisor.ts`, a line of `guest.sock` with the method `agent.publish` goes there, with a function that calls `requestController` for this supervisor. Each other method keeps its present answer.
6. Do not wait for the decision of the person.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-16: an agent publishes only after a person approves` | `tests/e2e/publish-approval.test.ts` | On `serveTarget`, the scripted agent commits and runs `mindhead publish --title T`. The terminal shows `the request is open`, and the origin has no branch. After `inbox.publish` with the commit of `inbox.publication`, the origin has `mindhead/<workspace name>` with this commit. |
| `TST-16: a commit after the request needs a new approval` | same | A second prompt makes one more commit before the approval. The approval gives `commit-changed`, and the origin has no branch. |
| `TST-16: the agent cannot approve by itself` | same | `mindhead approve x; echo code=$?` prints `code=1`. A line with the method `inbox.publish` that `socat - UNIX-CONNECT:/run/mindhead/guest.sock` sends gets an answer with `"ok":false`. The origin is the same. |
| `TST-16: each answer has its text and its exit code` | `src/agentcmd/commands/publish.test.ts` | A Unix socket of the test gives `open`, `published`, a `failure` and an `unknown`. The exit codes are 0, 0, 1 and 2, with the texts of the steps. |

**Acceptance**

```sh
bun test src/agentcmd/commands/publish.test.ts
bun test tests/e2e/publish-approval.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The request has no parameter for the workspace.
- [ ] The command prints no address of the origin.

**Out of scope.** The other agent commands (M5-S1) and `publish <task>` (M5-S4). They extend these files.

### M3-S9-T11 Ask before a foreign branch and replace it safely

- Size: medium
- Depends on: M3-S9-T09b
- Implements: GIT-39, GIT-40
- Read: docs/specs/workspaces/git-flow.md section 4.8
- Files: create `src/controller/git-flow/target-branch.ts`; change `src/controller/git-flow/push.ts`; change `src/controller/git-flow/publish.ts`; change `src/controller/git-flow/publication-request.ts`; change `src/controller/git-flow/calls.ts`; create `src/controller/git-flow/target-branch.test.ts`
- Gives:
  - `examineTarget` in `src/controller/git-flow/target-branch.ts`: `examineTarget(controller: Controller, project: ProjectRecord, workspaceId: string, branch: string): Promise<Outcome<TargetBranch>>`
  - `TargetBranch` in `src/controller/git-flow/target-branch.ts`: `type TargetBranch = { exists: false } | { exists: true; commit: string; madeByMindhead: boolean }`
  - `pushCommit` in `src/controller/git-flow/push.ts`: `pushCommit(controller: Controller, project: ProjectRecord, commit: string, branch: string, replaces?: string): Promise<Outcome<{ note?: string }, PushRefusal | "branch_moved">>`
  - `PublishInput` in `src/controller/git-flow/publish.ts`: `type PublishInput = { workspaceId: string; commit: string; branch?: string; title?: string; body?: string; pr?: boolean; replaces?: string }`
  - `PublishRefusal` in `src/controller/git-flow/publish.ts`: `type PublishRefusal = PushRefusal | "main_branch" | "bad_name" | "no_branch" | "bad_object" | "foreign_branch" | "branch_moved"`
- Uses:
  - `originAddress` in `src/controller/git-flow/push.ts`: `originAddress(controller: Controller, project: ProjectRecord): Promise<Outcome<string, "git_failed">>` (M3-S9-T02)
  - `decideRequest` in `src/controller/git-flow/decide-request.ts`: `decideRequest(controller: Controller, requestId: string, input: { commit: string; approve: boolean; reason?: string }, actor: Actor): Promise<Outcome<{ approved: boolean; at: number }, DecisionRefusal>>` (M3-S9-T09)
  - `publishCommit` in `src/controller/git-flow/publish.ts`: `publishCommit(controller: Controller, input: PublishInput, operation: string): Promise<Outcome<Published, PublishRefusal>>` (M3-S9-T02b)
  - `publishAsPerson` in `src/controller/git-flow/publish.ts`: `publishAsPerson(controller: Controller, input: PublishInput, operation: string): Promise<Outcome<Published, PublishRefusal | "newer_commit">>` (M3-S9-T02b)
  - `publishedBranchKind` in `src/shared/records/connections.ts`: `const publishedBranchKind: RecordKind<PublishedBranchRecord>` (M0-S3-T05b)
  - `requestPublication` in `src/controller/git-flow/publication-request.ts`: `requestPublication(controller: Controller, workspaceId: string, input: { branch?: string; title?: string; body?: string }, operation: string): Promise<Outcome<PublicationAnswer, PublishRefusal | "denied">>` (M3-S9-T08)
  - `gitFlowHandlers` in `src/controller/git-flow/calls.ts`: `gitFlowHandlers(controller: Controller): Map<string, Handler>` (M3-S9-T02b)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitServer>` (M3-S9-T04)
  - `PushRefusal` in `src/controller/git-flow/push.ts`: `type PushRefusal = "rejected" | "refused_by_origin" | "auth" | "git_failed"` (M3-S9-T02)
  - `ProjectRecord` in `src/shared/records/projects.ts`: `type ProjectRecord = { id: string; name: string; source: string; settings: Record<string, unknown>; imageDigest?: string; imageDigestAt?: number; approvedAddresses: string[]; refreshedAt?: number; refreshFailure?: string }` (M0-S3-T02b)
  - `startGitFlowBench` in `src/testing/git-flow-bench.ts`: `startGitFlowBench(options?: { origin?: string; workspaces?: number }): Promise<GitFlowBench>` (M3-S9-T01)

**Goal.** Mindhead never writes to a branch of another source without a question, and force never removes a commit that the person did not see.

**Steps**
1. In `target-branch.ts`, export `examineTarget`. It reads the branch with `ls-remote` through `runOrigin` of the controller. `madeByMindhead` is `true` only if the published branch record of this workspace has the same commit. An origin without an answer gives `unknown`, never `exists: false`.
2. In `publishCommit`, call it before the push. If the branch exists, `madeByMindhead` is `false` and `replaces` is absent, give `failure("foreign_branch", "<branch> at the origin leads to <commit>, which this workspace did not publish.")` with the commit in `externalText`, and push nothing (GIT-39).
3. With `replaces`, `pushCommit` adds `--force-with-lease=refs/heads/<branch>:<replaces>` (GIT-40). A porcelain line with `stale info` gives `branch_moved` with the new commit at the origin. Repeat nothing. Without `replaces`, the push stays a usual push.
4. The handler of `workspace.publish` gives `replaces` to `publishAsPerson`. `foreign_branch` and `branch_moved` give the code `confirmation-necessary`, with the commit at the origin in the detail.
5. In `requestPublication` with the setting `allow`, a `foreign_branch` stores an open request in the place of a push, so that a person decides. An agent has no parameter `replaces`.
6. `decideRequest` calls `publishCommit` without `replaces`. For a `foreign_branch`, the person uses `mindhead publish <workspace> --branch <branch> --force`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-39: a branch of another tool gives a question` | `src/controller/git-flow/target-branch.test.ts` | On `startGitFlowBench` with a repository of `startGitServer` as `origin`, make `mindhead/x` at the origin with git. A publication of the workspace `x` gives `foreign_branch`, and the origin is the same. With `replaces` of this commit it succeeds. |
| `GIT-40: a commit that the person did not see stays` | same | Read the target, add a commit to the branch at the origin, and publish with the old `replaces`. The result is `branch_moved`, and the branch still has the added commit. |
| `GIT-39: a branch that this workspace published needs no question` | same | Publish, add a commit in the workspace and publish again without `replaces`. The result is `success`. |
| `GIT-39: an unknown branch state is not absent` | same | With the mode `hang` of the git server and the idle limit of the clock, the result is `unknown`, and no `POST` arrived. |
| `GIT-39: allow does not replace a foreign branch` | same | With `allow`, a request for the branch of another tool gives the state `open`, and the origin is the same. |

**Acceptance**

```sh
bun test src/controller/git-flow/target-branch.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `--force` without a lease is in no file below `src/`.
- [ ] The published branch record changes only after a success.

### M3-S9-T12 Publish from the command line

- Size: small
- Depends on: M3-S9-T11
- Implements: CLI-29, GIT-26
- Read: docs/specs/interfaces/command-line.md section 4 table 5 and "Confirmation and force"
- Files: create `src/cli/commands/publish.ts`; change `src/cli/command.ts`; create `src/cli/commands/publish.test.ts`; create `tests/e2e/cli-publish.test.ts`
- Gives:
  - `PUBLISH_COMMANDS` in `src/cli/commands/publish.ts`: `const PUBLISH_COMMANDS: CommandSpec[]`
  - `statusText` in `src/cli/commands/publish.ts`: `statusText(status: RepositoryStatus, branch: string, source: string): string`
- Uses:
  - `workspace.publish` in `src/shared/api/repository.ts`: `workspace.publish({ id: string; commit: string; branch?: string; title?: string; body?: string; pr?: boolean; replaces?: string }): Published` (M3-S9-T02b)
  - `RepositoryStatus` in `src/shared/api/repository.ts`: `type RepositoryStatus = { branch: string; head: string; base: string; ahead: number | "not_known"; commits: Commit[]; files: ChangedFile[]; cut: boolean; dirty: boolean | "not_known"; dirtyFiles: number | "not_known"; causes: string[] }` (M3-S9-T02b)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string` (M3-S2-T12)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark` (M3-S1-T10)
  - `resultOf` in `src/cli/output.ts`: `resultOf<T>(outcome: Outcome<T> & { error?: ApiError }, what: string, toText: (value: T) => string): CommandResult` (M3-S2-T04)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** A person sees what a publication contains, publishes it, and learns about changes that are not in a commit.

**Steps**
1. In `publish.ts`, export `statusText`: the line `Branch: <branch>`, one line `<short commit> <subject>` for each commit, one line `<additions> <deletions> <path>` for each file, and `Commits: not known (<cause>)` for a number that is not known. Subjects and paths go through `inlineOutside`.
2. Its last line tells about changes without a commit (GIT-26): `<n> files have changes that are not in a commit. They are not published.`, or `It is not known if files have changes that are not in a commit.` A clean working tree gives no line.
3. Add `publish <workspace> [--title <text>] [--body <text>] [--branch <name>] [--no-pr] [--force]` to `COMMANDS`. It calls `repo.status`, prints `statusText`, and sends `workspace.publish` with the commit that it printed. `pr` is `true` without `--no-pr`.
4. Print `Published: <branch> at <commit>` as the last line. For `prError`, print one more line `Pull request: <cause>` and exit with 1.
5. For `confirmation-necessary`, print `The branch <branch> at the origin leads to <commit>, which this workspace did not publish.` and ask `Replace it? [y/N]`. After `y`, send the call again with `replaces` of this commit. `--force` omits the question. Without a terminal and without `--force`, change nothing, print the command with `--force` and exit with 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-29: publish without a pull request puts the branch at the origin` | `tests/e2e/cli-publish.test.ts` | On `serveTarget`, `publish <workspace> --no-pr` exits with 0. The origin has the branch, and the output has no line that starts with `Pull request:`. |
| `GIT-26: a change without a commit is told with a publication` | same | Change one file without a commit. The output of `publish` has `1 files have changes that are not in a commit. They are not published.` |
| `CLI-29: publish sends the commit that it printed` | `src/cli/commands/publish.test.ts` | `RecordingTarget` answers `repo.status` with a commit. The recorded `workspace.publish` has this commit. With an `unknown` for `repo.status`, no publication is sent, and the exit code is 2. |
| `CLI-29: force replaces only the shown commit` | same | The first answer is `confirmation-necessary` with the commit `c1`. With `--force`, the second call has `replaces` `c1`. Without it and without a terminal, there is no second call. |

**Acceptance**

```sh
bun test src/cli/commands/publish.test.ts
bun test tests/e2e/cli-publish.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of an agent has no control character in the output.

### M3-S9-T12b Answer requests from the command line

- Size: small
- Depends on: M3-S9-T12, M3-S9-T10
- Implements: CLI-29
- Secondary: GIT-26, GIT-33
- Read: docs/specs/interfaces/command-line.md section 4 table 5 and "Confirmation and force"
- Files: create `src/cli/commands/inbox.ts`; change `src/cli/command.ts`; create `src/cli/commands/inbox.test.ts`; change `tests/e2e/cli-publish.test.ts`
- Gives:
  - `INBOX_COMMANDS` in `src/cli/commands/inbox.ts`: `const INBOX_COMMANDS: CommandSpec[]`
  - `InboxDecision` in `src/cli/commands/inbox.ts`: `type InboxDecision = { print(entry: RequestEntry, client: ApiClient): Promise<Outcome<{ text: string; commit?: string }, ErrorCode>>; send(entry: RequestEntry, approve: boolean, input: { commit?: string; reason?: string }, client: ApiClient): Promise<Outcome<unknown, ErrorCode>> }`
  - `inboxDecisions` in `src/cli/commands/inbox.ts`: `const inboxDecisions: Map<RequestEntry["kind"], InboxDecision>`
- Uses:
  - `RequestEntry` in `src/shared/api/inbox.ts`: `type RequestEntry = { id: string; kind: "publication" | "confirmation" | "address"; workspaceId?: string; projectId?: string; title: string; at: number }` (M3-S9-T09b)
  - `inbox.publish` in `src/shared/api/inbox.ts`: `inbox.publish({ id: string; commit: string; approve: boolean; reason?: string }): { approved: boolean; at: number }` (M3-S9-T09b)
  - `inbox.publication` in `src/shared/api/inbox.ts`: `inbox.publication({ id: string }): PublicationView` (M3-S9-T09b)
  - `statusText` in `src/cli/commands/publish.ts`: `statusText(status: RepositoryStatus, branch: string, source: string): string` (M3-S9-T12)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }> }` (M3-S1-T09)
  - `quoteOutside` in `src/cli/quote.ts`: `quoteOutside(text: string, source: string): string` (M3-S2-T12)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark` (M3-S1-T10)
  - `serveTarget` in `src/testing/served-target.ts`: `serveTarget(target: E2eTarget, options?: { env?: Record<string, string> }): Promise<ServedTarget>` (M3-S9-T01b)

**Goal.** A person sees each open request with its contents, and approves or refuses exactly what the command printed.

**Steps**
1. In `inbox.ts`, export `INBOX_COMMANDS` and add them to `COMMANDS`: `inbox`, `approve <entry>` and `refuse <entry> [--reason <text>]`. If a command of an earlier sprint has one of these words for confirmation requests, move its body into `inboxDecisions` under `confirmation` and keep its tests.
2. `inbox` prints a table with `ENTRY`, `KIND`, `WORKSPACE`, `TITLE` and `AGE` from the list `inbox` in `objects` of `state`. An empty list prints `There are no open requests.` For a publication, a second line has the last line of `statusText` (GIT-26).
3. `approve` for a publication prints `statusText`, the title and the body as a quote (`quoteOutside`), asks `Publish this? [y/N]`, and sends `inbox.publish` with the commit that it printed. No option omits the contents.
4. For `commit-changed`, print `The agent made new commits.`, read and print the new contents, and ask again. Never send an approval without a new answer of the person.
5. Without a terminal, `approve` prints the contents and exits with 1, unless `--commit <identifier>` gives the full commit that the person saw (addition to the specification). `refuse` needs no question.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-29: approve publishes and refuse does not` | `tests/e2e/cli-publish.test.ts` | On `serveTarget`, the agent asks two times. `approve <entry> --commit <commit>` exits with 0, and the origin has the branch. `refuse <entry> --reason no` exits with 0, and the origin stays the same. |
| `CLI-29 GIT-33: approve sends only the contents that it printed` | `src/cli/commands/inbox.test.ts` | In a pseudo terminal with the answer `y`, the recorded call has the printed commit. If the answer is `commit-changed`, the command prints the second contents and sends nothing before the next answer. |
| `GIT-26: a change without a commit is told with a request` | same | With `dirtyFiles` 2, the outputs of `inbox` and `approve` have `2 files have changes that are not in a commit. They are not published.` |
| `GIT-33: contents that are not known cannot be approved` | same | With `unknown` for `inbox.publication`, `approve` sends no `inbox.publish` and exits with 2. |

**Acceptance**

```sh
bun test src/cli/commands/inbox.test.ts
bun test tests/e2e/cli-publish.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The title and the body of an agent are a quote without control characters.

**Out of scope.** The other entries of the needs list (M4-S4 and M5-S3). They add entries to `inboxDecisions`.

### M3-S9-T13 Copy a branch to a repository of the person

- Size: medium
- Depends on: M3-S9-T07b
- Implements: GIT-47, GIT-48, GIT-49
- Read: docs/specs/workspaces/git-flow.md section 4.9
- Files: create `src/controller/git-flow/pull.ts`; change `src/shared/api/repository.ts`; change `src/controller/git-flow/calls.ts`; create `src/controller/git-flow/pull.test.ts`
- Gives:
  - `pullToDirectory` in `src/controller/git-flow/pull.ts`: `pullToDirectory(controller: Controller, workspaceId: string, folder: string, everything: boolean): Promise<Outcome<Pulled, PullRefusal>>`
  - `PullRefusal` in `src/controller/git-flow/pull.ts`: `type PullRefusal = "not_a_repository" | "branch_in_use" | "has_other_commits" | "no_branch" | "bad_object" | "git_failed"`
  - `Pulled` in `src/shared/api/repository.ts`: `type Pulled = { branches: { name: string; head: string }[]; leftOut: boolean | "not_known"; dirtyFiles: number | "not_known" }`
  - `workspace.pull` in `src/shared/api/repository.ts`: `workspace.pull({ id: string; folder: string; everything?: boolean }): Pulled`
- Uses:
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(controller: Controller, workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>` (M3-S9-T01)
  - `readRepositoryStatus` in `src/controller/git-flow/repository-status.ts`: `readRepositoryStatus(controller: Controller, workspaceId: string, commit?: string): Promise<Outcome<RepositoryStatus, "no_branch" | "git_failed">>` (M3-S9-T07b)
  - `countCommits` in `src/controller/git-flow/repository-status.ts`: `countCommits(controller: Controller, projectId: string, from: string, to: string): Promise<Outcome<number, "git_failed">>` (M3-S9-T07b)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `engineAddress` in `src/controller/git-flow/engine-address.ts`: `engineAddress(engine: EngineAccess, args: readonly string[]): { address: string; env: Record<string, string> }` (M3-S9-T01)
  - `gitFlowHandlers` in `src/controller/git-flow/calls.ts`: `gitFlowHandlers(controller: Controller): Map<string, Handler>` (M3-S9-T02b)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `startGitFlowBench` in `src/testing/git-flow-bench.ts`: `startGitFlowBench(options?: { origin?: string; workspaces?: number }): Promise<GitFlowBench>` (M3-S9-T01)

**Goal.** The commits of an agent become a branch in a local repository of the person, and nothing else changes there.

**Steps**
1. In `pull.ts`, export `pullToDirectory`. `folder` must be an absolute path for which `git -C <folder> rev-parse --git-dir` exits with 0; else give `not_a_repository`. Call `fetchWorkspaceHead` and `readRepositoryStatus`.
2. Read `git -C <folder> worktree list --porcelain -z` before the copy. If a worktree has the branch `mindhead/<workspace name>`, give `failure("branch_in_use", "<branch> is in use in <path>.")` (GIT-49). Git also refuses such a fetch: give the same reason for its text `refusing to fetch into branch`.
3. Run `git -C <folder> fetch --no-tags --no-write-fetch-head --no-recurse-submodules <mirror> <commit>:refs/heads/mindhead/<workspace name>` with `runGit`, without a `+`. `<mirror>` is `controllerFiles(controller.directories).mirror(<project>)`. Protocol version 2 of git permits the commit as the source.
4. For `[rejected]` with `non-fast-forward`, give `has_other_commits`: `<branch> in <folder> has <n> commits that the workspace does not have.` with the number of `rev-list --count <commit>..<branch>`, or `an unknown number of` (GIT-48).
5. With `everything`, take the names of the other branches of the workspace with `ls-remote --heads` through `engineAddress`, copy each into `refs/mindhead/<workspace identifier>/branches/<name>` of the mirror, and fetch it to `mindhead/<workspace name>/<name>` with the same rules. A name whose parent is a branch of the directory gives `git_failed` for this name, and the others continue.
6. Define `workspace.pull` with the class `record`. `leftOut` is `dirty` of the status (`dirtyFiles` and the value `not_known` are an addition to the specification). Map `not_a_repository` to `path-not-permitted`, `branch_in_use` and `has_other_commits` to `object-in-use`, and the others to `git-failed`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-47: a pull changes one branch and nothing else` | `src/controller/git-flow/pull.test.ts` | On `startGitFlowBench`, the SHA-256 of all files, of `.git/index` and of `.git/config` are the same, `git for-each-ref` has one new line, and `.git/FETCH_HEAD` is absent. |
| `GIT-48: a commit of the person on the branch stays` | same | Add a commit to the branch in the directory and pull again. The result is `has_other_commits` with the text `mindhead/<workspace name> in <folder> has 1 commits that the workspace does not have.`, and the branch has the added commit. |
| `GIT-49: a branch in use is refused` | same | With a checkout of the branch in the directory, and then in a second worktree, the result is `branch_in_use` with the text `mindhead/<workspace name> is in use in <path of the checkout>.` |
| `GIT-47: a hook of the directory does not run` | same | A hook `reference-transaction` in the directory that writes a file does not write it. |

**Acceptance**

```sh
bun test src/controller/git-flow/pull.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The directory is a parameter of a person. No request of an agent reaches this function.

### M3-S9-T13b Pull from the command line

- Size: small
- Depends on: M3-S9-T13, M3-S9-T12
- Implements: CLI-29
- Secondary: GIT-26
- Read: docs/specs/interfaces/command-line.md section 4 table 5, the row `pull`
- Files: create `src/cli/commands/pull.ts`; change `src/cli/command.ts`; create `src/cli/commands/pull.test.ts`; create `tests/e2e/cli-pull.test.ts`
- Gives:
  - `PULL_COMMANDS` in `src/cli/commands/pull.ts`: `const PULL_COMMANDS: CommandSpec[]`
- Uses:
  - `workspace.pull` in `src/shared/api/repository.ts`: `workspace.pull({ id: string; folder: string; everything?: boolean }): Pulled` (M3-S9-T13)
  - `Pulled` in `src/shared/api/repository.ts`: `type Pulled = { branches: { name: string; head: string }[]; leftOut: boolean | "not_known"; dirtyFiles: number | "not_known" }` (M3-S9-T13)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark` (M3-S1-T10)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** `mindhead pull` gives the person the branch of an agent and tells what is not in it.

**Steps**
1. In `pull.ts`, export `PULL_COMMANDS` with `pull <workspace> [--into <directory>] [--all]` and add them to `COMMANDS`.
2. Without `--into`, the directory is the output of `git rev-parse --show-toplevel` in `context.cwd`. Outside a repository, print `This directory is not in a git repository. Use --into <directory>.` and exit with 1. Make a relative `--into` absolute from `context.cwd`.
3. Send `workspace.pull` and print for each branch `<name> at <commit>`, then `Look at it with: git switch <first name>`.
4. If `leftOut` is `true`, print `<n> files have changes that are not in a commit. They are not in the branch.` For `not_known`, print `It is not known if files have changes that are not in a commit.` (GIT-26). With `--all`, the same lines appear: the work without a commit comes with M3-S11.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-29 GIT-26: pull gives the branch and does not change the origin` | `tests/e2e/cli-pull.test.ts` | With one changed file without a commit, `pull <workspace> --into <directory>` exits with 0, `git -C <directory> rev-parse mindhead/<workspace name>` prints the commit of the agent, `for-each-ref` of the origin is the same as before, and the output has `1 files have changes that are not in a commit.` |
| `CLI-29: pull uses the repository of the present directory` | `src/cli/commands/pull.test.ts` | In a directory below the top of a repository, the recorded call has `folder` with the top directory. In a directory without a repository, no call is sent, and the exit code is 1. |
| `CLI-29: a refusal is a failure with its cause` | same | For the code `object-in-use`, the exit code is 1, and standard error contains the `message` that the answer of the test server has. |

**Acceptance**

```sh
bun test src/cli/commands/pull.test.ts
bun test tests/e2e/cli-pull.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The command changes no file of the present directory.

### M3-S9-T14 Show the git flow in one script

- Size: medium
- Depends on: M3-S9-T13b, M3-S9-T12b, M3-S9-T03
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m3-s9.ts`; create `scripts/dev/demo-m3-s9.test.ts`
- Gives: none
- Uses:
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `buildScripted` in `src/testing/scripted-harness/definition.ts`: `buildScripted(): Promise<BuiltInHarness>` (M3-S3-T02b)
  - `waitForText` in `src/testing/scripted-workspace.ts`: `waitForText(workspace: ScriptedWorkspace, text: string, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `hostilePrompt` in `src/testing/marker-programs.ts`: `hostilePrompt(marker: string): string` (M3-S9-T03)
  - `startGitServer` in `src/testing/git-server.ts`: `startGitServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitServer>` (M3-S9-T04)

**Goal.** One script shows the way of a commit from the agent to the origin with the `mindhead` command.

**Steps**
1. Make a temporary `MINDHEAD_HOME`, a controller with the scripted harness, its server, a bare repository as the origin, and a project with the publication setting `ask`. Each step prints `STEP <n> OK: <text>`. The script exits with 1 at the first step that fails.
2. Step 1: `mindhead new "$ echo hi > hi.txt && git add hi.txt && git commit -m hi && mindhead publish --title hi"`. Print the line of `mindhead inbox` and the unchanged list of branches of the origin.
3. Step 2: `mindhead approve <entry> --commit <commit>`, and print the log of the branch at the origin.
4. Step 3: a second prompt makes a commit and asks again, then a third one makes one more commit. The approval of the old commit is refused: print its error.
5. Step 4: set `deny` and print the error in the terminal of the agent. Set `allow` and print the commit at the origin.
6. Step 5: `mindhead pull --into` a second repository, and print its branches. Step 6: start an agent with `hostilePrompt`, publish, and print the number of the marker files (0).
7. At the end, also after a failure, remove all objects of the demonstration, and print `M3-S9 DEMO PASSED` as the last line only after six steps.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the demonstration uses only local repositories` | `scripts/dev/demo-m3-s9.test.ts` | The text of the script has no `https://`, no `git@` and no `ssh://`. |

**Acceptance**

```sh
bun test scripts/dev/demo-m3-s9.test.ts
bun scripts/dev/demo-m3-s9.ts
bun run check
```

Expected: `1 pass`, `0 fail`; six lines that start with `STEP`, and the last line `M3-S9 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script leaves no container, volume or network of its controller.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| GIT-11 | Search a real remote host for the login after a start and a publication. | M3-S16 |
| GIT-16 | The window shows the git host and the command after a refused login. | M4-S12 |
| GIT-26 | The window tells about changes without a commit with each publication and pull. | M4-S13 |
| GIT-30 | The window shows a number of commits as not known. | M4-S13 |
| GIT-33 | The window shows the commits, the changed files, the branch and the title before it accepts an approval. | M4-S13 |
| GIT-36 | A real orchestrator sends an approval, and the controller refuses it. | M5-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S9
```

Expected: each command exits with 0; the last line of the trace is `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s9.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. The log of the origin has the commit `hi` only after step 2. Step 6 shows that no marker file exists.
The last line is `M3-S9 DEMO PASSED`.
