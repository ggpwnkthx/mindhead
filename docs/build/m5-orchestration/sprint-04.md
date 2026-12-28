# M5-S4 Acceptance and task decisions

Milestone: M5 orchestration
Sprint: M5-S4
Depends on: M5-S3
Requirements: AGC 28-36, 52-53; SUP 34-39, 50-56; SNP 55-57
Specifications: docs/specs/interfaces/agent-command.md, docs/specs/orchestration/supervision.md, docs/specs/workspaces/snapshot.md
Tasks: 22
New dependencies: none

## Goal

The orchestrator gets the commits of a task, merges them, and marks the task as `done` only for a tested candidate.
It starts a task again, removes one, publishes a branch and gets new commits of the origin.
All commands of table 2 of Agent command then work in each role.

## Prerequisites

M5-S3 is complete: news, places and interruptions work. The review of the files has test runs (M4-S8).

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
python3 docs/build/tools/plan.py next
```

Expected: exit code 0; `true`; the line `TASK M5-S4-T01 ...`.

## Deliveries

- D1: An agent reports commits and task decisions with `take`, `accept`, `retry`, `rm`, `publish` and `sync` (M5-S4-T01, M5-S4-T01b, M5-S4-T03, M5-S4-T03b, M5-S4-T08, M5-S4-T10, M5-S4-T11, M5-S4-T11b, M5-S4-T11c, M5-S4-T12).
- D2: A task becomes `done` only with its commits in the branch, without open work, and with a passed result or a test exception (M5-S4-T01c, M5-S4-T01d, M5-S4-T02, M5-S4-T04, M5-S4-T05, M5-S4-T06, M5-S4-T06b, M5-S4-T07, M5-S4-T07b).
- D3: The replacement of a task workspace saves the work first and keeps a workspace that it cannot save (M5-S4-T09).
- D4: Each command of table 2 works in each permitted role (M5-S4-T13).
- D5: One script shows the acceptance of two tasks and a publication (M5-S4-T14).

## Tasks

### M5-S4-T01 Copy the commits of a task to the orchestrator

- Size: medium
- Depends on: none
- Implements: none
- Secondary: AGC-28, GIT-20
- Read: docs/specs/interfaces/agent-command.md section 4 "Commits and acceptance"; docs/specs/workspaces/git-flow.md table 1 and requirements GIT-19, GIT-20 and GIT-25
- Files: change `src/controller/agent-command/workspace-operations.ts`; create `src/controller/agent-command/take.ts`; change `src/controller/agent-command/dispatch.ts`; change `src/testing/agent-bench.ts`; create `src/controller/agent-command/take.test.ts`
- Gives:
  - `fetchHead` in `src/controller/agent-command/workspace-operations.ts`: `fetchHead(workspaceId: string): Promise<Outcome<{ commit: string }>> // a member of WorkspaceOperations; copies the head into the mirror and reads it there`
  - `handOverTo` in `src/controller/agent-command/workspace-operations.ts`: `handOverTo(actorId: string, senderId: string, receiverId: string): Promise<Outcome<{ reference: string; commit: string }>> // a member of WorkspaceOperations`
  - `mirrorGit` in `src/controller/agent-command/workspace-operations.ts`: `mirrorGit(projectId: string, args: string[]): Promise<Outcome<string>> // a member of WorkspaceOperations; standard output of one git read in the mirror`
  - `takeTask` in `src/controller/agent-command/take.ts`: `takeTask(ctx: AgentCommandContext, caller: AgentCaller, params: { name: string }): Promise<Outcome<{ reference: string; head: string; commits?: number }>> // an absent number is not known`
  - `commit` in `src/testing/agent-bench.ts`: `commit(workspace: string, files: Record<string, string>): Promise<string> // a member of AgentBench; the commit identifier`
  - `repositoryOf` in `src/testing/agent-bench.ts`: `repositoryOf(workspace: string): string // a member of AgentBench; the directory of its real git repository`
  - `gitResults` in `src/testing/agent-bench.ts`: `gitResults: { fetchHead?: Outcome<{ commit: string }>; handOverTo?: Outcome<{ reference: string; commit: string }>; mirrorGit?: Outcome<string> } // a member of AgentBench; a set value replaces the real git`
- Uses:
  - `WorkspaceOperations` in `src/controller/agent-command/workspace-operations.ts`: `interface WorkspaceOperations { start(input: StartInput): Promise<Outcome<{ id: string; name: string }>>; remove(workspaceId: string, by: string, reason?: string): Promise<Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }>> }` (M5-S1-T10)
  - `fetchWorkspaceHead` in `src/controller/git-flow/fetch-workspace.ts`: `fetchWorkspaceHead(controller: Controller, workspaceId: string): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>` (M3-S9-T01)
  - `handOver` in `src/controller/git-flow/handover.ts`: `handOver(deps: LifecycleDeps, actor: HandoverActor, senderId: string, receiverId: string): Promise<Outcome<{ reference: string; commit: string }, "no_relation" | "no_commits" | "refused">>` (M2-S7-T08)
  - `lifecycleDeps` in `src/controller/lifecycle/start.ts`: `lifecycleDeps(controller: Controller): LifecycleDeps` (M2-S7-T01)
  - `runGit` in `src/controller/git/run-git.ts`: `runGit(clock: Clock, call: { directory?: string; args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; transfer?: boolean }): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `mirrorPath` in `src/controller/git/mirror.ts`: `mirrorPath(directories: Directories, projectId: string): string` (M1-S5-T02)
  - `findTarget` in `src/controller/agent-command/look.ts`: `findTarget(ctx: AgentCommandContext, caller: AgentCaller, name: string): Outcome<{ workspaceId: string; label: string; taskId?: string }, "task_not_known" | "not_started" | "not_your_agent">` (M5-S2-T11)
  - `AGENT_HANDLERS` in `src/controller/agent-command/dispatch.ts`: `const AGENT_HANDLERS: Record<string, AgentHandler>` (M5-S1-T01)
  - `dispatchAgentRequest` in `src/controller/agent-command/dispatch.ts`: `dispatchAgentRequest(ctx: AgentCommandContext, workspaceId: string, request: AgentRequest): Promise<Outcome<unknown>>` (M5-S1-T01)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord> // key [workspaceId]` (M0-S3-T02)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)

**Goal.** The commits of a task get into the repository of the agent that started it, below `refs/remotes/mindhead/<name>`, and no branch changes.

**Steps**
1. In `workspace-operations.ts`, add three members. `fetchHead` calls `fetchWorkspaceHead`. `handOverTo` calls `handOver` with the actor `{ kind: "agent", workspaceId: actorId }`. `mirrorGit` calls `runGit` with the directory `mirrorPath` of the project and gives the text of the standard output.
2. In `take.ts`, export `takeTask`, the handler of `agent.take`. `findTarget` gives the workspace of `name`. Call `fetchHead` for it and then `handOverTo(caller.workspaceId, <its identifier>, caller.workspaceId)`.
3. The two `commit` values must be equal; else give `unknown("bad_answer", "The copied commit is not the commit of the mirror.")`. `reference` is the one of `handOver`.
4. Count with `mirrorGit(projectId, ["rev-list", "--count", "<base commit>..<head>"])`. The base commit is the one of the workspace record. A count without `success` leaves `commits` absent and never gives 0 (GIT-30).
5. Each `failure` and `unknown` of the copies is the answer of `takeTask`. Register the handler in `AGENT_HANDLERS`.
6. In the bench, each seeded workspace gets a real git repository in a temporary directory with one common first commit, and each project gets a bare mirror. The three members use these repositories with `git fetch` and `git push`. A workspace that `start` of the bench makes gets one too. Add `commit`, `repositoryOf` and `gitResults`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-28: take copies two commits and changes no branch` | `src/controller/agent-command/take.test.ts` | After two calls of `commit("api-1", ...)`, `agent.take` with `api` from `lead-shop` gives `commits` 2 and `refs/remotes/mindhead/api-1`. In `repositoryOf("lead-shop")`, this reference is the second commit, and `git rev-parse HEAD` and `git status --porcelain` are the same as before. |
| `AGC-28: a second take moves the reference` | same | One more commit and one more `agent.take`. The reference is the new commit, and `commits` is 3. |
| `AGC-28: a count that fails is not zero` | same | `gitResults.mirrorGit` is `unknown("bad_answer", ...)`. The answer is a `success` without the field `commits`. |
| `GIT-20: an agent without a relation gets no commits` | same | `agent.take` of `lead-blog` with `api` gives `failure`. `repositoryOf("lead-blog")` has no reference below `refs/remotes/mindhead/`. |

**Acceptance**

```sh
bun test src/controller/agent-command/take.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The commit identifier comes from the mirror (GIT-25).
- [ ] `take.ts` runs no `git merge` and no checkout.

**Out of scope.** The command (T01b). The merge and the acceptance (T02, T03).

**Common mistakes.** The last part of the reference is the workspace name of the sender and not the task name: use the value that `handOver` gives.

### M5-S4-T01b Print the command take

- Size: small
- Depends on: M5-S4-T01
- Implements: AGC-28
- Read: docs/specs/interfaces/agent-command.md section 4 "Commits and acceptance"
- Files: create `src/agentcmd/commands/take.ts`; change `src/agentcmd/run.ts`; create `src/agentcmd/commands/take.test.ts`
- Gives: none
- Uses:
  - `takeTask` in `src/controller/agent-command/take.ts`: `takeTask(ctx: AgentCommandContext, caller: AgentCaller, params: { name: string }): Promise<Outcome<{ reference: string; head: string; commits?: number }>> // an absent number is not known` (M5-S4-T01)
  - `AGENT_COMMAND_RUNNERS` in `src/agentcmd/run.ts`: `const AGENT_COMMAND_RUNNERS: Record<string, (args: string[], io: AgentCommandIo) => Promise<number>>` (M5-S1-T01b)
  - `parseAgentArguments` in `src/agentcmd/commands/spawn.ts`: `parseAgentArguments(command: string, args: string[]): Outcome<{ words: string[]; options: Record<string, string | true | string[]> }, "usage">` (M5-S1-T10b)
  - `sendAgentRequest` in `src/agentcmd/run.ts`: `sendAgentRequest(io: AgentCommandIo, method: string, params: unknown): Promise<Outcome<unknown>>` (M5-S1-T01b)
  - `printOutcome` in `src/agentcmd/run.ts`: `printOutcome(io: AgentCommandIo, outcome: Outcome<unknown>, text: (value: unknown) => string): number` (M5-S1-T04)
  - `commit` in `src/testing/agent-bench.ts`: `commit(workspace: string, files: Record<string, string>): Promise<string> // a member of AgentBench; the commit identifier` (M5-S4-T01)
  - `repositoryOf` in `src/testing/agent-bench.ts`: `repositoryOf(workspace: string): string // a member of AgentBench; the directory of its real git repository` (M5-S4-T01)
  - `gitResults` in `src/testing/agent-bench.ts`: `gitResults: { fetchHead?: Outcome<{ commit: string }>; handOverTo?: Outcome<{ reference: string; commit: string }>; mirrorGit?: Outcome<string> } // a member of AgentBench; a set value replaces the real git` (M5-S4-T01)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)

**Goal.** `mindhead take <name>` tells how many commits it copied, where they are, and that no branch changed.

**Steps**
1. In `take.ts`, add the entry `take`. It reads its arguments with `parseAgentArguments` and sends `agent.take` with `{ name }`.
2. Print `<n> commits of <name> are at <reference>. No branch changed.` and then `Next step: git merge <reference>`.
3. Without `commits`, the first line is `The commits of <name> are at <reference>. Their number is not known. No branch changed.`.
4. For 0 commits, print `<name> has no commits. No branch changed.` and no next step.
5. A `failure` and an `unknown` go to `printOutcome`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-28: take prints the number of commits and merges nothing` | `src/agentcmd/commands/take.test.ts` | After two commits in `api-1`, `runInProcess("lead-shop", ["take", "api"])` gives `exitCode` 0 and `2 commits of api are at refs/remotes/mindhead/api-1. No branch changed.`. The head of `repositoryOf("lead-shop")` is the same. |
| `AGC-28: a transfer that fails or is not known gives no receipt` | same | `gitResults.handOverTo` is `failure("refused", "no space")` and then `unknown("timeout", ...)`. The codes are 1 and 2, and `stdout` is `""` each time. |
| `AGC-28: a number that is not known is not zero` | same | `gitResults.mirrorGit` is `unknown("bad_answer", ...)`. `stdout` has `Their number is not known.` and not `0 commits`. |

**Acceptance**

```sh
bun test src/agentcmd/commands/take.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The reference in the output comes from the answer of the controller.

### M5-S4-T01c Read the files without a commit

- Size: medium
- Depends on: M5-S4-T01
- Implements: none
- Secondary: SUP-50
- Read: docs/specs/interfaces/link-messages.md section 4 "Repository", row `repo.status`; docs/build/conventions.md section 6
- Files: change `src/supervisor/repository-status.ts`; change `src/supervisor/supervisor.ts`; change `src/shared/link/catalog.ts`; change `src/supervisor/repository-status.test.ts`
- Gives:
  - `OpenFileEntry` in `src/shared/link/catalog.ts`: `type OpenFileEntry = { path: string; tracked: boolean; blob?: string } // blob is absent for a deleted file`
  - `listOpenFiles` in `src/supervisor/repository-status.ts`: `listOpenFiles(repository: string): Promise<Outcome<{ branch?: string; openFiles: OpenFileEntry[] }, "git_failed">>`
- Uses:
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { directory: string }): Promise<Outcome<GitOutput, "git_failed">>` (M3-S10-T09)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: { runDirectory: string; clock: Clock; ids: IdSource; kernelStatus: () => Promise<Outcome<KernelStatus>> }): Promise<Outcome<Supervisor>>` (M2-S5-T05)
  - `LinkHandlers` in `src/shared/link/session.ts`: `type LinkHandlers = Record<string, (params: unknown) => Promise<Outcome<unknown>>>` (M2-S5-T03)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Record<string, { sender: "controller" | "supervisor"; seconds: number | "event"; repeat: "read" | "change" | "session" | "delivery" | "state"; params: z.ZodType; answer: z.ZodType }>` (M2-S5-T02)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)

**Goal.** The supervisor tells which files of a workspace differ from its last commit, and the object identifier of their contents.

**Steps**
1. In `repository-status.ts`, export `listOpenFiles`. Read `git status --porcelain=v2 --branch --untracked-files=all -z` with `runSafeGit` in the directory `repository`. Ignored files are not in the result.
2. For each file that exists, `blob` is the output of `git hash-object --no-filters -- <path>`. For a rename, give the old path without `blob` and the new path with it. `branch` is absent for a detached head.
3. A command that ends with an error gives `failure("git_failed", <text of git>)`. Never give an empty list for it.
4. In `catalog.ts`, export `OpenFileEntry` and add the optional field `branch` and the field `openFiles` to the answer schema of `repo.status` (`blob` is an addition to the specification). The fields `dirty` and `files` of M3-S9-T07b stay.
5. In `supervisor.ts`, let the handler `repo.status` of the `LinkHandlers` also call `listOpenFiles("/workspace")` and add its two fields to the answer. If one of the two reads fails, its `failure` is the answer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-50: a changed, a new and a deleted file are in the list` | `src/supervisor/repository-status.test.ts` | In a repository of `makeGitRepository`, change `a.txt`, add `b.txt` and delete `c.txt`. `openFiles` has `a.txt` with `tracked: true`, `b.txt` with `tracked: false`, each with the output of `git hash-object`, and `c.txt` without `blob`. |
| `SUP-50: a repository without changes gives an empty list and an error does not` | same | `openFiles` is `[]` after a commit of all files. A directory without a repository gives `failure` with `git_failed`. |
| `SUP-50: an ignored file is not in the list` | same | `.gitignore` has `out/`, and `out/x` exists. `openFiles` is `[]`. |

**Acceptance**

```sh
bun test src/supervisor/repository-status.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `repository-status.ts` starts git only through `runSafeGit`.
- [ ] The index of the repository is not changed.

**Out of scope.** The read of the controller (T01d).

### M5-S4-T01d Give the files without a commit to the controller

- Size: small
- Depends on: M5-S4-T01c
- Implements: none
- Secondary: SUP-50
- Read: docs/build/conventions.md sections 5.1 and 6
- Files: change `src/controller/agent-command/workspace-operations.ts`; change `src/testing/agent-bench.ts`; create `src/controller/agent-command/open-files.test.ts`
- Gives:
  - `openFiles` in `src/controller/agent-command/workspace-operations.ts`: `openFiles(workspaceId: string): Promise<Outcome<OpenFileEntry[]>> // a member of WorkspaceOperations; the files that differ from the last commit`
  - `openFilesResult` in `src/testing/agent-bench.ts`: `openFilesResult?: Outcome<OpenFileEntry[]> // a member of AgentBench; replaces the answer of openFiles`
- Uses:
  - `OpenFileEntry` in `src/shared/link/catalog.ts`: `type OpenFileEntry = { path: string; tracked: boolean; blob?: string } // blob is absent for a deleted file` (M5-S4-T01c)
  - `openLink` in `src/controller/transport/workspace-link.ts`: `openLink(controller: Controller, workspaceId: string): Outcome<Found<WorkspaceLink>> // the link in the state "open"` (M2-S8-T10)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `WorkspaceOperations` in `src/controller/agent-command/workspace-operations.ts`: `interface WorkspaceOperations { start(input: StartInput): Promise<Outcome<{ id: string; name: string }>>; remove(workspaceId: string, by: string, reason?: string): Promise<Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }>> }` (M5-S1-T10)
  - `liveWorkspaceOperations` in `src/controller/agent-command/workspace-operations.ts`: `liveWorkspaceOperations(controller: Controller): WorkspaceOperations` (M5-S1-T10)
  - `repositoryOf` in `src/testing/agent-bench.ts`: `repositoryOf(workspace: string): string // a member of AgentBench; the directory of its real git repository` (M5-S4-T01)
  - `commit` in `src/testing/agent-bench.ts`: `commit(workspace: string, files: Record<string, string>): Promise<string> // a member of AgentBench; the commit identifier` (M5-S4-T01)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)
  - `listOpenFiles` in `src/supervisor/repository-status.ts`: `listOpenFiles(repository: string): Promise<Outcome<{ branch?: string; openFiles: OpenFileEntry[] }, "git_failed">>` (M5-S4-T01c)

**Goal.** The controller reads the files without a commit of a workspace, and a broken link is not an empty list.

**Steps**
1. In `workspace-operations.ts`, add `openFiles`. It calls `requestRead` with `repo.status` and 2 tries on the link of `openLink`. Without an open link, give `unknown("connection_lost", "Mindhead has no contact with this workspace.")`.
2. In the bench, `openFiles` calls `listOpenFiles(repositoryOf(<name>))`, or gives `openFilesResult`.
3. The answer of `openFiles` is the field `openFiles` of the answer of `repo.status`. A `failure` and an `unknown` of the request come back without a change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-50: a file without a commit is in the answer` | `src/controller/agent-command/open-files.test.ts` | The test writes `x.txt` into `repositoryOf("api-1")`. `openFiles(id("api-1"))` of the bench gives one file `x.txt` with `tracked: false`. After `commit` with this file, it gives `[]`. |
| `SUP-50: a workspace without a link gives no list` | same | `liveWorkspaceOperations(controller).openFiles(id("api-1"))` gives `unknown` with the cause `connection_lost`. |

**Acceptance**

```sh
bun test src/controller/agent-command/open-files.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No path of `openFiles` gives an empty list for a read that did not succeed.

### M5-S4-T02 Accept a merged task

- Size: medium
- Depends on: M5-S4-T01b, M5-S4-T01d
- Implements: SUP-34, SUP-38, SUP-39
- Read: docs/specs/orchestration/supervision.md section 4 "Acceptance"; docs/specs/interfaces/link-messages.md section 4, row `agent.accept`
- Files: create `src/controller/supervision/candidate.ts`; create `src/controller/supervision/accept.ts`; change `src/controller/agent-command/dispatch.ts`; create `src/agentcmd/commands/accept.ts`; change `src/agentcmd/run.ts`; create `src/controller/supervision/accept.test.ts`
- Gives:
  - `Candidate` in `src/controller/supervision/candidate.ts`: `type Candidate = { commit: string; taskHead: string; clean: boolean } // clean is false if the orchestrator has files without a commit`
  - `readCandidate` in `src/controller/supervision/candidate.ts`: `readCandidate(ctx: AgentCommandContext, projectId: string, taskId: string): Promise<Outcome<Candidate>>`
  - `missingCommits` in `src/controller/supervision/candidate.ts`: `missingCommits(ctx: AgentCommandContext, projectId: string, head: string, commit: string): Promise<Outcome<string[]>> // the commits of head that commit does not contain`
  - `AcceptAnswer` in `src/controller/supervision/accept.ts`: `type AcceptAnswer = { kind: "merge"; reference: string; head: string } | { kind: "tests_started"; run: string; candidate: string } | { kind: "done"; candidate: string; tests: string }`
  - `acceptTask` in `src/controller/supervision/accept.ts`: `acceptTask(ctx: AgentCommandContext, caller: AgentCaller, params: { name: string; merge: boolean }): Promise<Outcome<AcceptAnswer, "task_not_known" | "not_started" | "task_head_changed" | "open_work" | "tests_not_passed" | "not_merged">>`
- Uses:
  - `takeTask` in `src/controller/agent-command/take.ts`: `takeTask(ctx: AgentCommandContext, caller: AgentCaller, params: { name: string }): Promise<Outcome<{ reference: string; head: string; commits?: number }>> // an absent number is not known` (M5-S4-T01)
  - `findTask` in `src/controller/agent-command/change-task.ts`: `findTask(tx: { list: Transaction["list"] }, projectId: string, name: string): Outcome<{ id: string; record: TaskRecord }, "task_not_known">` (M5-S1-T14)
  - `AGENT_HANDLERS` in `src/controller/agent-command/dispatch.ts`: `const AGENT_HANDLERS: Record<string, AgentHandler>` (M5-S1-T01)
  - `onSupervisionEvent` in `src/controller/supervision/task-queue.ts`: `onSupervisionEvent(ctx: AgentCommandContext, projectId: string): Promise<void> // a place, a task or the crew changed` (M5-S2-T04)
  - `appendTaskEvent` in `src/controller/data-model/task-history.ts`: `appendTaskEvent(tx: Transaction, taskId: string, event: { time: number; actor: string; type: string; evidence?: unknown; testException: boolean }): number` (M0-S3-T10)
  - `AGENT_COMMAND_RUNNERS` in `src/agentcmd/run.ts`: `const AGENT_COMMAND_RUNNERS: Record<string, (args: string[], io: AgentCommandIo) => Promise<number>>` (M5-S1-T01b)
  - `sendAgentRequest` in `src/agentcmd/run.ts`: `sendAgentRequest(io: AgentCommandIo, method: string, params: unknown): Promise<Outcome<unknown>>` (M5-S1-T01b)
  - `printOutcome` in `src/agentcmd/run.ts`: `printOutcome(io: AgentCommandIo, outcome: Outcome<unknown>, text: (value: unknown) => string): number` (M5-S1-T04)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `fetchHead` in `src/controller/agent-command/workspace-operations.ts`: `fetchHead(workspaceId: string): Promise<Outcome<{ commit: string }>> // a member of WorkspaceOperations; copies the head into the mirror and reads it there` (M5-S4-T01)
  - `mirrorGit` in `src/controller/agent-command/workspace-operations.ts`: `mirrorGit(projectId: string, args: string[]): Promise<Outcome<string>> // a member of WorkspaceOperations; standard output of one git read in the mirror` (M5-S4-T01)
  - `openFiles` in `src/controller/agent-command/workspace-operations.ts`: `openFiles(workspaceId: string): Promise<Outcome<OpenFileEntry[]>> // a member of WorkspaceOperations; the files that differ from the last commit` (M5-S4-T01d)

**Goal.** `mindhead accept` marks a task as `done` only if the branch of the orchestrator contains the last commit of the task.

**Steps**
1. In `candidate.ts`, export `Candidate` and `readCandidate`. It calls `ctx.workspaces.fetchHead` for the orchestrator and for the workspace of the present attempt. `clean` is `true` if `openFiles` of the orchestrator gives an empty list. Each result that is not `success` is the answer.
2. Export `missingCommits`: the lines of `mirrorGit(projectId, ["rev-list", head, "^" + commit])`. An empty list shows that `head` is an ancestor of `commit`, also for equal heads. A read that is not `success` stays `unknown`.
3. In `accept.ts`, export `AcceptAnswer` and `acceptTask`, the handler of `agent.accept`. `findTask` gives the task. A `planned` task gives `failure("not_started", "The task <name> did not start.")`.
4. If a commit is missing: with `merge: true`, return `merge` with the result of `takeTask`; with `merge: false`, give `failure("not_merged", "Your branch lacks these commits of <name>: <first 12 digits of each>.")`. The controller merges nothing.
5. In this task, `tests` is `No test result: the project has no test command.` (SUP-38). T05 adds the test command.
6. Before the write, call `fetchHead` of the task again. A different commit gives `failure("task_head_changed", "The task <name> has a new commit. Run mindhead accept <name> again.")`.
7. Then, in one transaction, set the status `done` and add the event `done` with the evidence `{ candidate, tests }`. After it, call `onSupervisionEvent`. A write that fails gives its `failure` or `unknown` and no `done`.
8. In the command, print for `done` the text `tests` and then `<name> is done.`. For `merge`, print `Merge <reference> first.` to `io.err` and return 1. For `tests_started`, print `The tests of <first 12 digits> started.` and return 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-34: a task head outside the branch is refused` | `src/controller/supervision/accept.test.ts` | One commit in `api-1` and no merge. `runInProcess("lead-shop", ["accept", "api"])` gives `exitCode` 1, and the task stays `started`. After `git merge refs/remotes/mindhead/api-1` in `repositoryOf("lead-shop")`, it gives 0 and `api is done.`. |
| `SUP-34: equal heads are accepted` | same | The branch of the orchestrator goes forward to the task head with `git merge --ff-only`. The task is `done`. |
| `SUP-34: an ancestry check that is not known refuses` | same | `gitResults.mirrorGit` is `unknown("bad_answer", ...)`. `exitCode` is 2, and the task stays `started`. |
| `SUP-38: the absence of a test command is reported before done` | same | `stdout` has `No test result: the project has no test command.` as a line before `api is done.`. |
| `SUP-39: a new commit during the acceptance prevents the receipt` | same | The test replaces `ctx.workspaces.fetchHead` by one that adds a commit to `api-1` before its second call for this workspace. `exitCode` is 1 and `stdout` has no `is done`. After a new merge, the next `accept api` gives `api is done.`. |
| `SUP-39: the receipt follows the record` | same | The transaction of the store throws one time. `stdout` has no `is done`, and the task stays `started`. |

**Acceptance**

```sh
bun test src/controller/supervision/accept.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `acceptTask` sets the status `done`.
- [ ] No text of a commit message is a proof of a merge.

**Out of scope.** The merge by the command (T03, T03b). Open work (T04). Tests (T05, T06).

### M5-S4-T03 Merge the task during the acceptance

- Size: medium
- Depends on: M5-S4-T02
- Implements: none
- Secondary: AGC-30
- Read: docs/specs/interfaces/agent-command.md section 4 "Commits and acceptance"
- Files: create `src/agentcmd/git-merge.ts`; change `src/agentcmd/run.ts`; change `src/testing/agent-bench.ts`; create `src/agentcmd/git-merge.test.ts`
- Gives:
  - `MergeResult` in `src/agentcmd/git-merge.ts`: `type MergeResult = { kind: "merged"; head: string } | { kind: "conflict"; files: string[] }`
  - `mergeReference` in `src/agentcmd/git-merge.ts`: `mergeReference(directory: string, reference: string): Promise<Outcome<MergeResult, "local_changes" | "git_failed">>`
  - `AgentCommandIo` in `src/agentcmd/run.ts`: `type AgentCommandIo = { socketPath: string; env: Record<string, string | undefined>; clock: Clock; ids: IdSource; out(text: string): void; err(text: string): void; directory?: string } // an absent directory is "/workspace"`
- Uses:
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `repositoryOf` in `src/testing/agent-bench.ts`: `repositoryOf(workspace: string): string // a member of AgentBench; the directory of its real git repository` (M5-S4-T01)

**Goal.** One function merges a git reference in a given repository and tells a merge, a conflict, local changes and an error of git apart.

**Steps**
1. In `run.ts`, add `directory` to `AgentCommandIo`. The program of the product leaves it absent and needs no change. The bench gives `repositoryOf(<name of the workspace>)` in `runInProcess`.
2. In `git-merge.ts`, write a private function `git(directory, args)`. It starts `git -C <directory> <args>` with `Bun.spawn`, no shell and `GIT_TERMINAL_PROMPT=0`, and gives the exit code and the two outputs. A program that does not start gives `failure("git_failed", "git did not start.")`.
3. Export `mergeReference`. First run `git rev-parse --verify --quiet MERGE_HEAD`. Exit code 0 shows a merge in progress: go to step 5 without a new merge.
4. Run `git status --porcelain --untracked-files=no`. Output gives `failure("local_changes", "These files have changes without a commit: <paths>.")` and no merge. Untracked files do not prevent the merge: git itself refuses to overwrite one.
5. Run `git merge --no-edit <reference>`. For exit code 0, `head` is the output of `git rev-parse HEAD`. For each other code, and for a merge in progress, read `git diff --name-only --diff-filter=U -z`.
6. At least one path gives `conflict` with the paths. A merge in progress without such a path also gives `conflict` with an empty list: only `git commit --no-edit` is absent. Without a merge in progress, give `failure("git_failed", <standard error of git>)`.
7. A `git status`, `git diff` or `git rev-parse HEAD` that ends with a different code than 0 gives `failure("git_failed", <standard error of git>)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-30: a merge without a conflict gives the new head` | `src/agentcmd/git-merge.test.ts` | A repository with the branches `main` and `other`, each with one commit in a different file. `mergeReference(directory, "other")` gives `merged`, and `head` is the output of `git rev-parse HEAD`. |
| `AGC-30: the same line in the two branches gives a conflict with the file` | same | The two branches change line 1 of `a.txt`. The result is `conflict` with `["a.txt"]`, and `MERGE_HEAD` exists. A second call gives the same result. |
| `AGC-30: a changed tracked file prevents the merge` | same | `a.txt` has a change without a commit. The reason is `local_changes`, the message has `a.txt`, and the contents and the head are the same. |
| `AGC-30: an untracked file stays` | same | An untracked `n.txt` that the reference does not have: the result is `merged`. If the reference has `n.txt`, the reason is `git_failed`, and the file has its contents. |
| `AGC-30: an unknown reference is not a conflict` | same | `mergeReference(directory, "absent")` gives `git_failed` with the text of git. |

**Acceptance**

```sh
bun test src/agentcmd/git-merge.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No path uses `--force`, `reset`, `checkout` or `merge --abort`.
- [ ] `directory` is the only repository that the function touches.

**Out of scope.** The command `mindhead accept` (T03b).

### M5-S4-T03b Merge and accept with one command

- Size: small
- Depends on: M5-S4-T03
- Implements: AGC-29, AGC-30
- Read: docs/specs/interfaces/agent-command.md section 4 "Commits and acceptance"
- Files: change `src/agentcmd/commands/accept.ts`; create `src/agentcmd/commands/accept.test.ts`
- Gives: none
- Uses:
  - `mergeReference` in `src/agentcmd/git-merge.ts`: `mergeReference(directory: string, reference: string): Promise<Outcome<MergeResult, "local_changes" | "git_failed">>` (M5-S4-T03)
  - `MergeResult` in `src/agentcmd/git-merge.ts`: `type MergeResult = { kind: "merged"; head: string } | { kind: "conflict"; files: string[] }` (M5-S4-T03)
  - `AcceptAnswer` in `src/controller/supervision/accept.ts`: `type AcceptAnswer = { kind: "merge"; reference: string; head: string } | { kind: "tests_started"; run: string; candidate: string } | { kind: "done"; candidate: string; tests: string }` (M5-S4-T02)
  - `acceptTask` in `src/controller/supervision/accept.ts`: `acceptTask(ctx: AgentCommandContext, caller: AgentCaller, params: { name: string; merge: boolean }): Promise<Outcome<AcceptAnswer, "task_not_known" | "not_started" | "task_head_changed" | "open_work" | "tests_not_passed" | "not_merged">>` (M5-S4-T02)
  - `AgentCommandIo` in `src/agentcmd/run.ts`: `type AgentCommandIo = { socketPath: string; env: Record<string, string | undefined>; clock: Clock; ids: IdSource; out(text: string): void; err(text: string): void; directory?: string } // an absent directory is "/workspace"` (M5-S4-T03)
  - `sendAgentRequest` in `src/agentcmd/run.ts`: `sendAgentRequest(io: AgentCommandIo, method: string, params: unknown): Promise<Outcome<unknown>>` (M5-S1-T01b)
  - `printOutcome` in `src/agentcmd/run.ts`: `printOutcome(io: AgentCommandIo, outcome: Outcome<unknown>, text: (value: unknown) => string): number` (M5-S1-T04)
  - `parseAgentArguments` in `src/agentcmd/commands/spawn.ts`: `parseAgentArguments(command: string, args: string[]): Outcome<{ words: string[]; options: Record<string, string | true | string[]> }, "usage">` (M5-S1-T10b)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `commit` in `src/testing/agent-bench.ts`: `commit(workspace: string, files: Record<string, string>): Promise<string> // a member of AgentBench; the commit identifier` (M5-S4-T01)
  - `repositoryOf` in `src/testing/agent-bench.ts`: `repositoryOf(workspace: string): string // a member of AgentBench; the directory of its real git repository` (M5-S4-T01)

**Goal.** `mindhead accept <name>` merges the commits in the workspace of the orchestrator, or shows the conflict and the next step.

**Steps**
1. `mindhead accept <name>` sends `agent.accept` with `{ name, merge: true }`. `--no-merge` sends `merge: false` and never calls `mergeReference`.
2. For the answer `merge`, call `mergeReference(io.directory ?? "/workspace", reference)`. After `merged`, call `sendAgentRequest` for `agent.accept` one more time: it makes a new operation identifier for each call. Do this at most one time for each command.
3. A second answer `merge` prints `The task <name> has a new commit. Run mindhead accept <name> again.` to `io.err` and returns 1.
4. For `conflict`, print to `io.err` `Conflict in <file>` for each file, and then `Correct the files, then run: git add <files>, git commit --no-edit, mindhead accept <name>. To stop the merge: git merge --abort.`. Return 1 and leave the merge open.
5. For `local_changes`, print to `io.err` the message and `Next step: git commit, then mindhead accept <name>.`. For `git_failed`, print `The merge failed: <message>`. Return 1 for the two.
6. Each `failure` and `unknown` of `agent.accept` goes to `printOutcome`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-29: accept merges the commits of the task` | `src/agentcmd/commands/accept.test.ts` | One commit `c` in `api-1`. `runInProcess("lead-shop", ["accept", "api"])` gives `exitCode` 0 and `api is done.`. `git merge-base --is-ancestor <c> HEAD` in `repositoryOf("lead-shop")` ends with 0. |
| `AGC-29: accept --no-merge changes no branch` | same | `api-1` has no commit. `accept api --no-merge` gives `api is done.`, and the head of `lead-shop` is the same. |
| `AGC-30: a conflict names the file and the next step` | same | `commit` changes line 1 of `a.txt` in `api-1` and in `lead-shop`. `accept api` gives `exitCode` 1. `stderr` has `Conflict in a.txt` and `git merge --abort`, `stdout` has no `is done`, and the task is `started`. |
| `AGC-30: accept continues after the correction` | same | After the conflict, the test writes `a.txt` and runs `git add a.txt` and `git commit --no-edit`. The next `accept api` gives `api is done.`. |
| `AGC-30: local changes stay` | same | `a.txt` of `lead-shop` has a change without a commit, and `api-1` has a commit. `exitCode` is 1, `stderr` has `a.txt` and `git commit`, and the change and the head are the same. |

**Acceptance**

```sh
bun test src/agentcmd/commands/accept.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The merge runs in the workspace of the caller and never on the controller machine.

**Common mistakes.** Do not abort the merge automatically. The orchestrator decides.

### M5-S4-T04 Refuse an acceptance with open work

- Size: medium
- Depends on: M5-S4-T03b
- Implements: SUP-35, SUP-36
- Secondary: AGC-49, SUP-34
- Read: docs/specs/orchestration/supervision.md section 4 "Acceptance"; docs/specs/interfaces/agent-command.md section 4 "Commits and acceptance"
- Files: create `src/controller/supervision/open-work.ts`; change `src/controller/supervision/accept.ts`; create `src/controller/supervision/accept-refusals.test.ts`
- Gives:
  - `findOpenWork` in `src/controller/supervision/open-work.ts`: `findOpenWork(ctx: AgentCommandContext, projectId: string, taskId: string): Promise<Outcome<{ cause: string; nextStep: string }[]>>`
  - `filesNotInCandidate` in `src/controller/supervision/open-work.ts`: `filesNotInCandidate(ctx: AgentCommandContext, projectId: string, taskId: string, candidate: Candidate): Promise<Outcome<string[]>>`
- Uses:
  - `acceptTask` in `src/controller/supervision/accept.ts`: `acceptTask(ctx: AgentCommandContext, caller: AgentCaller, params: { name: string; merge: boolean }): Promise<Outcome<AcceptAnswer, "task_not_known" | "not_started" | "task_head_changed" | "open_work" | "tests_not_passed" | "not_merged">>` (M5-S4-T02)
  - `Candidate` in `src/controller/supervision/candidate.ts`: `type Candidate = { commit: string; taskHead: string; clean: boolean } // clean is false if the orchestrator has files without a commit` (M5-S4-T02)
  - `LiveStates` in `src/controller/agent-command/live-states.ts`: `interface LiveStates { shown(workspaceId: string): ShownState | undefined; agent(workspaceId: string): AgentView | undefined; onChange(run: () => void): () => void }` (M5-S1-T08)
  - `setLive` in `src/testing/agent-bench.ts`: `setLive(workspace: string, value: { shown?: Partial<ShownState>; agent?: Partial<AgentView> }): void // a member of AgentBench; makes one change of LiveStates` (M5-S1-T08)
  - `questionKind` in `src/shared/records/tasks.ts`: `const questionKind: RecordKind<QuestionRecord> // key [senderId, questionId]` (M0-S3-T06)
  - `publicationRequestKind` in `src/shared/records/tasks.ts`: `const publicationRequestKind: RecordKind<PublicationRequestRecord> // key [workspaceId, requestId]; commit, branch, title, body, decision?, actor?, reason?` (M0-S3-T06)
  - `queueEntryKind` in `src/shared/records/messages.ts`: `const queueEntryKind: RecordKind<QueueEntryRecord> // key [workspaceId, entryId]; text, source, position, time, sendNow, deliveryId?, deliveryStatus` (M0-S3-T06)
  - `agentMessageKind` in `src/shared/records/messages.ts`: `const agentMessageKind: RecordKind<AgentMessageRecord> // key [receiverId, messageId]; text, source, time, group?` (M0-S3-T06)
  - `openFiles` in `src/controller/agent-command/workspace-operations.ts`: `openFiles(workspaceId: string): Promise<Outcome<OpenFileEntry[]>> // a member of WorkspaceOperations; the files that differ from the last commit` (M5-S4-T01d)
  - `mirrorGit` in `src/controller/agent-command/workspace-operations.ts`: `mirrorGit(projectId: string, args: string[]): Promise<Outcome<string>> // a member of WorkspaceOperations; standard output of one git read in the mirror` (M5-S4-T01)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `findTask` in `src/controller/agent-command/change-task.ts`: `findTask(tx: { list: Transaction["list"] }, projectId: string, name: string): Outcome<{ id: string; record: TaskRecord }, "task_not_known">` (M5-S1-T14)

**Goal.** A task with an active turn, an open question, an open publication request or work outside the branch cannot become `done`.

**Steps**
1. In `open-work.ts`, export `findOpenWork`. `acceptTask` calls it after `findTask`. A list that is not empty gives `failure("open_work", ...)`: the message has each cause and its next step on a line of its own.
2. Active turn: the agent state of `ctx.live.agent` is `working`, `waiting`, `limited` or `failed`, or `background` is above 0. The cause is `The turn of <name> did not end (<state>).`, and the next step is `Wait for its report.`. The state `exited`, and a workspace with the stored state `stopped`, have no active turn.
3. The agent state `unknown` or absent gives `unknown("no_answer", "The state of <name> is not known.")` for the complete read, and `acceptTask` returns it. It is not "no open work".
4. A question of the task without an answer: `The question <id> of <name> has no answer.` and `mindhead answer <name> "<text>"`. A publication request without a decision: `The publication of <branch> waits for the person.` and `Wait for the decision.`.
5. A queue entry or an agent message for this workspace that is still in the store: `A message waits for <name>.` and `Wait for its delivery and its report.`. The message can start a turn.
6. Export `filesNotInCandidate`, which `acceptTask` calls for `merge: false`. For each entry of `openFiles` of the task, compare `blob` with the object identifier of `mirrorGit(projectId, ["ls-tree", "-z", commit, "--", path])`. A difference puts the path into the list. A deleted file is in order if the output is empty.
7. With paths, give `failure("open_work", "Your branch lacks these changed files of <name>: <paths>.")` (AGC-49). Missing commits already give `not_merged` (T02).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-35: an active turn refuses the acceptance` | `src/controller/supervision/accept-refusals.test.ts` | `setLive("api-1", { agent: { state: "working" } })`. `accept api` gives `exitCode` 1 and `The turn of api did not end (working).`. With `idle` and `background` 1 it is also refused. With `idle` and `background` 0 it gives `api is done.`. |
| `SUP-35: a state that is not known refuses the acceptance` | same | The state is `unknown`. `exitCode` is 2, and `stdout` has no `is done`. |
| `SUP-36: an open question and an open publication request refuse` | same | The test writes a question, and in a second bench a publication request with the branch `mindhead/api`. The outputs have the question identifier and `mindhead/api`. After the answer and after a decision, `accept api` gives `api is done.`. |
| `SUP-35: a message that waits refuses the acceptance` | same | A queue entry for `api-1` is in the store. The output has `A message waits for api.`. |
| `AGC-49 SUP-34: no-merge names the commit that the branch lacks` | same | One commit in `api-1`. `accept api --no-merge` gives `exitCode` 1 and the first 12 digits of the commit. After `git merge` it gives `api is done.`. |
| `AGC-49 SUP-34: no-merge names a changed file without a commit` | same | `b.txt` in `repositoryOf("api-1")` has no commit. The output has `b.txt`. After `commit("lead-shop", ...)` with the same contents, `accept api --no-merge` gives `api is done.`. |

**Acceptance**

```sh
bun test src/controller/supervision/accept-refusals.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `findOpenWork` gives all causes in one answer.

**Common mistakes.** Do not accept a task because its agent is silent. Read the state.

### M5-S4-T05 Accept only a candidate with a passed test result

- Size: medium
- Depends on: M5-S4-T04
- Implements: AGC-53, SUP-37, SUP-50, SUP-54
- Read: docs/specs/orchestration/supervision.md section 4 "Acceptance"; docs/specs/window/review.md table 1 "The states of a test run"
- Files: create `src/controller/supervision/test-gate.ts`; change `src/controller/supervision/accept.ts`; change `src/controller/agent-command/workspace-operations.ts`; change `src/testing/agent-bench.ts`; create `src/controller/supervision/test-gate.test.ts`
- Gives:
  - `testCommandOf` in `src/controller/agent-command/workspace-operations.ts`: `testCommandOf(workspaceId: string): Promise<Outcome<Found<string>>> // a member of WorkspaceOperations; the test command that the repository names`
  - `TestVerdict` in `src/controller/supervision/test-gate.ts`: `type TestVerdict = { kind: "no_command" } | { kind: "passed" | "failed" | "in_progress"; runId: string; run: TestRunRecord } | { kind: "absent"; command: string } | { kind: "not_clean" }`
  - `readTestVerdict` in `src/controller/supervision/test-gate.ts`: `readTestVerdict(ctx: AgentCommandContext, projectId: string, candidate: Candidate): Promise<Outcome<TestVerdict>>`
  - `testText` in `src/controller/supervision/test-gate.ts`: `testText(run: TestRunRecord): string // command, commit, state and names of failed tests`
  - `testRun` in `src/testing/agent-bench.ts`: `testRun(commit: string, state: string, options?: { uncommitted?: boolean; failedTests?: string[] }): Promise<string> // a member of AgentBench; writes a test run of lead-shop`
  - `testCommand` in `src/testing/agent-bench.ts`: `testCommand: Outcome<Found<string>> // a member of AgentBench; at the start success(ABSENT)`
- Uses:
  - `acceptTask` in `src/controller/supervision/accept.ts`: `acceptTask(ctx: AgentCommandContext, caller: AgentCaller, params: { name: string; merge: boolean }): Promise<Outcome<AcceptAnswer, "task_not_known" | "not_started" | "task_head_changed" | "open_work" | "tests_not_passed" | "not_merged">>` (M5-S4-T02)
  - `Candidate` in `src/controller/supervision/candidate.ts`: `type Candidate = { commit: string; taskHead: string; clean: boolean } // clean is false if the orchestrator has files without a commit` (M5-S4-T02)
  - `testRunKind` in `src/shared/records/messages.ts`: `const testRunKind: RecordKind<TestRunRecord> // key [workspaceId, runId]; command, commit, uncommitted, state, startedAt, endedAt?, failedTests, output` (M0-S3-T06)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord> // key [projectId]` (M0-S3-T02)
  - `quoteAgentText` in `src/shared/quote.ts`: `quoteAgentText(text: OutsideText): string` (M3-S5-T13)
  - `openLink` in `src/controller/transport/workspace-link.ts`: `openLink(controller: Controller, workspaceId: string): Outcome<Found<WorkspaceLink>> // the link in the state "open"` (M2-S8-T10)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `orchestratorOf` in `src/controller/supervision/orchestrator.ts`: `orchestratorOf(ctx: AgentCommandContext, projectId: string): string | undefined // the workspace of the orchestrator` (M5-S2-T01)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `commit` in `src/testing/agent-bench.ts`: `commit(workspace: string, files: Record<string, string>): Promise<string> // a member of AgentBench; the commit identifier` (M5-S4-T01)

**Goal.** The controller looks for a test result of exactly the candidate and refuses the acceptance without a passed one.

**Steps**
1. In `workspace-operations.ts`, add `testCommandOf`: `requestRead` with `tests.command` and 2 tries on the link of `openLink`. A `success` with a command gives it, and a `success` without one gives `ABSENT`. Without an open link, give `unknown("connection_lost", ...)`.
2. In `test-gate.ts`, export `TestVerdict` and `readTestVerdict`. The test command is the setting `testCommand` of the project, else `testCommandOf` of the orchestrator. `ABSENT` gives `no_command`. A `failure` or an `unknown` of the read is the answer, and `acceptTask` refuses with it (SUP-54).
3. If `candidate.clean` is `false`, give `not_clean`. Else take the newest run of `testRunKind` of the workspace of the orchestrator with the same command, the full commit of the candidate and `uncommitted: false`. The states are `in progress`, `passed` and `failed`. No run, `cancelled` and `not completed` give `absent`.
4. Export `testText`: `Tests: <command>`, `Commit: <first 12 digits>`, `Result: <state>`, and for failed tests `Failed tests:` with at most 20 names through `quoteAgentText`.
5. `acceptTask` calls `readTestVerdict` after the check of the commits. `no_command` keeps the text of T02. For `passed`, the field `tests` of `done` is `testText`, which the command prints before `is done.` (SUP-37).
6. `failed` gives `failure("tests_not_passed", ...)` with `testText` and `Next step: mindhead send <name> for a correction, or mindhead ask for a test exception of the person.`. `in_progress` has `The tests of this commit continue. Wait for the news.`.
7. `not_clean` has `Your workspace has files without a commit. Next step: commit or remove them.`. `absent` has `This commit has no test result. Run the tests first.` until T06. The reason of each is `tests_not_passed`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-37: the result is on the screen before the acceptance` | `src/controller/supervision/test-gate.test.ts` | `testCommand` is `success(found("sh test.sh"))`. `testRun(<head of lead-shop>, "passed")`, and `accept api` prints `Result: passed` before `api is done.`. |
| `SUP-50: only a passed clean run of the candidate counts` | same | No run, a `failed` run, a `passed` run of the commit before, and a `passed` run with `uncommitted: true`. Each `accept api` gives `exitCode` 1 and `stderr` with a next step or `Run the tests first.`. The task stays `started`. |
| `SUP-50: a file without a commit in the orchestrator refuses` | same | A `passed` run of the candidate, and an untracked `x.txt` in `repositoryOf("lead-shop")`. The output has `Your workspace has files without a commit.`. |
| `AGC-53: a failed result prints the refusal, the result and the next step` | same | A `failed` run with `failedTests` `["adds two"]`. `stderr` has `Result: failed`, `> adds two` and `mindhead send api`. The task is not `done`. |
| `SUP-54: a test command that cannot be read refuses` | same | `testCommand` is `failure("not_readable", "no access")`, then `unknown("timeout", ...)`. The codes are 1 and 2, `no access` is in the first output, and the task is not `done`. |

**Acceptance**

```sh
bun test src/controller/supervision/test-gate.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `no_command` comes only from a `success` of the read.
- [ ] The comparison of commits uses the full identifiers.

**Out of scope.** The start of the tests (T06). The test exception (T07).

**Common mistakes.** A run with an empty list of failed tests can still be `failed`. Use its state.

### M5-S4-T06 Start the tests of a candidate without a result

- Size: medium
- Depends on: M5-S4-T05
- Implements: AGC-52, SUP-55
- Read: docs/specs/orchestration/supervision.md section 4 "Acceptance"; docs/specs/interfaces/link-messages.md section 4, row `tests.run`
- Files: change `src/shared/records/tasks.ts`; create `src/controller/supervision/candidate-tests.ts`; change `src/controller/supervision/accept.ts`; change `src/controller/agent-command/workspace-operations.ts`; change `src/testing/agent-bench.ts`; create `src/controller/supervision/start-tests.test.ts`
- Gives:
  - `startCandidateTests` in `src/controller/supervision/candidate-tests.ts`: `startCandidateTests(ctx: AgentCommandContext, projectId: string, taskId: string, commit: string, command: string): Promise<Outcome<{ run: string }>>`
  - `startTests` in `src/controller/agent-command/workspace-operations.ts`: `startTests(workspaceId: string, command: string, operationId: string): Promise<Outcome<{ run: string }>> // a member of WorkspaceOperations`
  - `startTestsResult` in `src/testing/agent-bench.ts`: `startTestsResult?: Outcome<{ run: string }> // a member of AgentBench; replaces the answer of startTests`
  - `endTests` in `src/testing/agent-bench.ts`: `endTests(run: string, state: string): Promise<void> // a member of AgentBench; sets the end state of a run that startTests made`
- Uses:
  - `readTestVerdict` in `src/controller/supervision/test-gate.ts`: `readTestVerdict(ctx: AgentCommandContext, projectId: string, candidate: Candidate): Promise<Outcome<TestVerdict>>` (M5-S4-T05)
  - `acceptTask` in `src/controller/supervision/accept.ts`: `acceptTask(ctx: AgentCommandContext, caller: AgentCaller, params: { name: string; merge: boolean }): Promise<Outcome<AcceptAnswer, "task_not_known" | "not_started" | "task_head_changed" | "open_work" | "tests_not_passed" | "not_merged">>` (M5-S4-T02)
  - `startTestRun` in `src/controller/review/test-runs.ts`: `startTestRun(controller: Controller, workspaceId: string, command: string, operationId: string): Promise<Outcome<{ run: string }>>` (M4-S8-T09)
  - `testRunKind` in `src/shared/records/messages.ts`: `const testRunKind: RecordKind<TestRunRecord> // key [workspaceId, runId]; command, commit, uncommitted, state, startedAt, endedAt?, failedTests, output` (M0-S3-T06)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord> // key [projectId, taskId]` (M0-S3-T06)
  - `orchestratorOf` in `src/controller/supervision/orchestrator.ts`: `orchestratorOf(ctx: AgentCommandContext, projectId: string): string | undefined // the workspace of the orchestrator` (M5-S2-T01)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: unknown[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }> } // a member of AgentBench` (M5-S1-T10)
  - `commit` in `src/testing/agent-bench.ts`: `commit(workspace: string, files: Record<string, string>): Promise<string> // a member of AgentBench; the commit identifier` (M5-S4-T01)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `testCommand` in `src/testing/agent-bench.ts`: `testCommand: Outcome<Found<string>> // a member of AgentBench; at the start success(ABSENT)` (M5-S4-T05)

**Goal.** If the candidate has no result, `mindhead accept` starts the tests one time in the workspace of the orchestrator and tells the orchestrator to wait.

**Steps**
1. In `tasks.ts`, add `candidateTest?: { commit: string; operationId: string; run?: string }` and `acceptedAt?: number` to `TaskRecord` (additions to the specification). The first one is the intention of the test run. T07b writes the second one.
2. In `workspace-operations.ts`, add `startTests`, which calls `startTestRun(controller, workspaceId, command, operationId)`. This is the function of the server method `tests.run`: it writes the run record with `in progress` and starts the command in the main container.
3. In `candidate-tests.ts`, export `startCandidateTests`. In one transaction, look for a task of the project whose `candidateTest` has the same commit and no `run`. Use its `operationId`, else a new one of `newOperationId`. Write `candidateTest` of this task. Then call `startTests` for the orchestrator and write `run`.
4. A `failure` removes `candidateTest`, and `acceptTask` gives `failure("tests_not_passed", "The tests did not start: <cause>.")`. An `unknown` keeps it and is the answer. The next `accept` then uses the same `operationId`, which starts no second run.
5. For `absent`, `acceptTask` calls `startCandidateTests` and returns `tests_started`. Do not call it for `in_progress`.
6. In the bench, `startTests` records its call in `operations.calls` and writes a run with `in progress`. A repeat of an `operationId` gives the same run.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-52 SUP-55: accept starts the tests one time` | `src/controller/supervision/start-tests.test.ts` | `testCommand` is `sh test.sh`. `accept api` two times. `operations.calls` has one `startTests` for `lead-shop`. The first output has `The tests of` and no `is done`, and the second one has `The tests of this commit continue.`. The task is `started`. |
| `AGC-52 SUP-55: accept after a passed result gives done` | same | After `endTests(<run>, "passed")`, `accept api` gives `api is done.`, and there is still one `startTests`. |
| `SUP-55: the merge of accept makes a new candidate that gets its tests` | same | The head of `lead-shop` has a `passed` run, and `api-1` has a commit. `accept api` merges it, and `startTests` runs for the new head. The task is `started`. |
| `SUP-55: a start that is not known makes no second run` | same | `startTestsResult` is `unknown("timeout", ...)`, then absent. The two calls of `startTests` have the same `operationId`. The first `exitCode` is 2. |
| `SUP-55: a start that fails is not a started test` | same | `startTestsResult` is `failure("start_failed", "no shell")`. `exitCode` is 1, and `stderr` has `The tests did not start: no shell.`. |

**Acceptance**

```sh
bun test src/controller/supervision/start-tests.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The tests run in the main container of the orchestrator and never on the controller machine.

**Out of scope.** The news about the result (T06b).

### M5-S4-T06b Send the test result of a candidate as news

- Size: medium
- Depends on: M5-S4-T06
- Implements: SUP-56
- Secondary: AGC-52
- Read: docs/specs/orchestration/supervision.md section 4 "Acceptance"
- Files: change `src/controller/supervision/candidate-tests.ts`; change `src/controller/supervision/watch.ts`; change `src/agentcmd/commands/accept.ts`; create `src/controller/supervision/test-news.test.ts`
- Gives:
  - `tellTestResult` in `src/controller/supervision/candidate-tests.ts`: `tellTestResult(ctx: AgentCommandContext, change: SupervisionChange): Promise<void>`
- Uses:
  - `SupervisionChange` in `src/controller/supervision/watch.ts`: `type SupervisionChange = { projectId: string; workspaceId: string; taskId?: string; attempt?: number; shown?: ShownState; agent?: AgentView; turnEndedAt?: number } // turnEndedAt only for the first look after the end of a turn` (M5-S3-T01b)
  - `SUPERVISION_WATCHERS` in `src/controller/supervision/watch.ts`: `const SUPERVISION_WATCHERS: ((ctx: AgentCommandContext, change: SupervisionChange) => Promise<void>)[]` (M5-S3-T01b)
  - `postNews` in `src/controller/supervision/news.ts`: `postNews(ctx: AgentCommandContext, tx: Transaction, projectId: string, item: NewsItem): void` (M5-S3-T01)
  - `testRunKind` in `src/shared/records/messages.ts`: `const testRunKind: RecordKind<TestRunRecord> // key [workspaceId, runId]; command, commit, uncommitted, state, startedAt, endedAt?, failedTests, output` (M0-S3-T06)
  - `testText` in `src/controller/supervision/test-gate.ts`: `testText(run: TestRunRecord): string // command, commit, state and names of failed tests` (M5-S4-T05)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord> // key [projectId, taskId]` (M0-S3-T06)
  - `endTests` in `src/testing/agent-bench.ts`: `endTests(run: string, state: string): Promise<void> // a member of AgentBench; sets the end state of a run that startTests made` (M5-S4-T06)
  - `settleWatchers` in `src/testing/agent-bench.ts`: `settleWatchers(): Promise<void> // a member of AgentBench; resolves when each started watcher ended` (M5-S3-T01b)
  - `deliverNews` in `src/testing/agent-bench.ts`: `deliverNews(workspace: string): Promise<string | undefined> // a member of AgentBench; the text of the next batch, whose messages then are gone` (M5-S3-T01)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `restartController` in `src/testing/agent-bench.ts`: `restartController(): Promise<void> // a member of AgentBench; opens the same store and new links` (M5-S1-T04)

**Goal.** When the test run of a candidate ends, the orchestrator gets its result and the next step one time.

**Steps**
1. In `candidate-tests.ts`, export `tellTestResult` and add it to `SUPERVISION_WATCHERS`. For the change of an orchestrator, read each task of the project with `candidateTest.run`, and the record of this run.
2. A run with `in progress` changes nothing. For each end state, post one item with the key `tests:<run>` and remove `candidateTest`, in one transaction. An absent run record counts as `not completed` with the cause `the result is not in the store`.
3. The text is `The tests for <task> ended.`, `testText`, and the next step: `mindhead accept <task>` for `passed`; `mindhead send <task>` for `failed`; `mindhead accept <task>, which starts the tests again` for `cancelled` and `not completed`, with the cause in the output of the run.
4. In the command `accept`, print for `tests_started` the second line `Wait for the news, then run mindhead accept <name> again. The merge stays.`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-56: the result arrives as news` | `src/controller/supervision/test-news.test.ts` | After `accept api` and `endTests(<run>, "passed")`, call `advance(60000)` and `settleWatchers()`. One batch of `lead-shop` has `Result: passed` and `mindhead accept api`. `restartController()` and `settleWatchers()` add no second item. |
| `SUP-56: a run that did not complete is not a pass` | same | `endTests(<run>, "not completed")`. The batch has `Result: not completed` and `starts the tests again`. The next `accept api` adds a second `startTests` to `operations.calls`. |
| `AGC-52: accept tells the orchestrator to wait for the news` | same | `stdout` of the first `accept api` has `Wait for the news, then run mindhead accept api again. The merge stays.`, and `exitCode` is 0. |

**Acceptance**

```sh
bun test src/controller/supervision/test-news.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The removal of `candidateTest` and the news are in one transaction.

**Common mistakes.** Do not wait for the end of the tests in the handler of `agent.accept`.

### M5-S4-T07 Record a test exception of a person

- Size: medium
- Depends on: M5-S4-T06
- Implements: SUP-51, SUP-52, SUP-53
- Secondary: SUP-54
- Read: docs/specs/orchestration/supervision.md section 4 "Acceptance"; docs/specs/interfaces/command-line.md table 10, row `task except`; docs/specs/interfaces/server-interface.md table 24, row `task.except`
- Files: create `src/controller/supervision/test-exception.ts`; change `src/controller/supervision/accept.ts`; change `src/controller/supervision/calls.ts`; change `src/cli/commands/tasks.ts`; create `src/controller/supervision/test-exception.test.ts`
- Gives:
  - `recordTestException` in `src/controller/supervision/test-exception.ts`: `recordTestException(ctx: AgentCommandContext, projectId: string, taskId: string, commit: string, reason: string): Promise<Outcome<{ at: number }, "parameter-not-valid" | "state-not-permitted">>`
  - `testExceptionFor` in `src/controller/supervision/test-exception.ts`: `testExceptionFor(ctx: AgentCommandContext, taskId: string, commit: string): { reason: string; at: number } | undefined`
- Uses:
  - `readCandidate` in `src/controller/supervision/candidate.ts`: `readCandidate(ctx: AgentCommandContext, projectId: string, taskId: string): Promise<Outcome<Candidate>>` (M5-S4-T02)
  - `acceptTask` in `src/controller/supervision/accept.ts`: `acceptTask(ctx: AgentCommandContext, caller: AgentCaller, params: { name: string; merge: boolean }): Promise<Outcome<AcceptAnswer, "task_not_known" | "not_started" | "task_head_changed" | "open_work" | "tests_not_passed" | "not_merged">>` (M5-S4-T02)
  - `supervisionHandlers` in `src/controller/supervision/calls.ts`: `supervisionHandlers(controller: Controller): Map<string, Handler>` (M5-S2-T01b)
  - `findTaskId` in `src/controller/supervision/calls.ts`: `findTaskId(controller: Controller, id: string): Outcome<{ projectId: string; taskId: string }, "object-not-known"> // id is the task identifier of the call` (M5-S2-T09b)
  - `task.except` in `src/shared/api/tasks.ts`: `task.except({ id: string; commit: string; reason: string }): { at: number }` (M4-S1-T09)
  - `TASK_COMMANDS` in `src/cli/commands/tasks.ts`: `const TASK_COMMANDS: CommandSpec[]` (M5-S2-T09b)
  - `taskHistoryKind` in `src/shared/records/tasks.ts`: `const taskHistoryKind: RecordKind<TaskEventRecord> // key [taskId, number]; time, actor, type, evidence?, testException` (M0-S3-T10)
  - `appendTaskEvent` in `src/controller/data-model/task-history.ts`: `appendTaskEvent(tx: Transaction, taskId: string, event: { time: number; actor: string; type: string; evidence?: unknown; testException: boolean }): number` (M0-S3-T10)
  - `testCommand` in `src/testing/agent-bench.ts`: `testCommand: Outcome<Found<string>> // a member of AgentBench; at the start success(ABSENT)` (M5-S4-T05)
  - `dispatchAgentRequest` in `src/controller/agent-command/dispatch.ts`: `dispatchAgentRequest(ctx: AgentCommandContext, workspaceId: string, request: AgentRequest): Promise<Outcome<unknown>>` (M5-S1-T01)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)

**Goal.** A person can permit one exact candidate without a passed result, and the history keeps this decision.

**Steps**
1. In `test-exception.ts`, export `recordTestException`. An empty reason gives `parameter-not-valid`. `commit` must be the start of the candidate commit with at least 7 digits; else give `state-not-permitted` with `The present candidate is <commit>.`.
2. Write one event with `appendTaskEvent`: the type `test_exception`, the actor `person`, the time, `testException: true` and the evidence `{ commit, reason }` with the full commit. The limit of the history never deletes an event with this mark (M0-S3-T10).
3. Export `testExceptionFor`. It looks for the newest such event of the task with exactly this commit.
4. In `acceptTask`, read it if the verdict is not `passed` and not `no_command`, and also if the read of the verdict was not `success` (SUP-54). With an exception, `tests` is `Accepted with a test exception: <reason>`. All other checks stay: commits, open work and the last read of the task head.
5. In `calls.ts`, add the handler of `task.except`. It finds the task with `findTaskId`, calls `recordTestException` and gives `{ at }`.
6. Add `task except <task> <commit> "<reason>" [--project <name>]` to `TASK_COMMANDS`. It prints `The exception for <commit> of <task> is recorded.`.
7. No agent request can record an exception: the list of agent methods has no such method, and the strict schema of `agent.accept` refuses a field `exception`. Add no code for it, only the test.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-51: an exception permits exactly its candidate` | `src/controller/supervision/test-exception.test.ts` | A `failed` run of the head `c` of `lead-shop`. `recordTestException` for `api` with `c` and `needs a device`. `accept api` prints `Accepted with a test exception: needs a device` and `api is done.`. |
| `SUP-51: a new candidate needs its own result` | same | After the exception, `commit("lead-shop", ...)` and a `failed` run of the new head. `accept api` gives `exitCode` 1, and the task is `started`. |
| `SUP-53: the history has the candidate, the reason and the time` | same | After the exception, the test adds 10001 events with `appendTaskEvent`. The history of `api` still has one event `test_exception` with the full commit, the reason and the time of the clock. |
| `SUP-52: an agent cannot record an exception` | same | From `lead-shop` and `api-1`, `dispatchAgentRequest` with `task.except` and with `agent.accept` and the additional field `exception` gives `failure` each time. The history has no `test_exception`. |
| `SUP-51: a commit that is not the candidate is refused` | same | `recordTestException` with a different commit gives `state-not-permitted` and a message with the present commit. |
| `SUP-54: an exception permits a candidate whose test command cannot be read` | same | `testCommand` is `failure("not_readable", ...)`. After the exception, `accept api` gives `api is done.`. |

**Acceptance**

```sh
bun test src/controller/supervision/test-exception.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The only caller of `recordTestException` in the product is the handler of `task.except`.

**Out of scope.** The command `task accept` (T07b).

**Common mistakes.** An exception is for a commit and not for a task.

### M5-S4-T07b Tell the orchestrator that a person accepts a task

- Size: medium
- Depends on: M5-S4-T07
- Implements: none
- Secondary: NAV-34, API-45
- Read: docs/specs/window/navigation.md requirement NAV-34; docs/specs/interfaces/server-interface.md table 24, row `task.accept`; docs/specs/interfaces/command-line.md table 10
- Files: change `src/controller/supervision/calls.ts`; change `src/controller/supervision/board.ts`; change `src/cli/commands/tasks.ts`; create `src/controller/supervision/person-accepts.test.ts`
- Gives:
  - `StateTask` in `src/controller/supervision/board.ts`: `type StateTask = BoardRow & { id: string; projectId: string; problem?: string; acceptedAt?: number } // acceptedAt until the task is done`
- Uses:
  - `supervisionHandlers` in `src/controller/supervision/calls.ts`: `supervisionHandlers(controller: Controller): Map<string, Handler>` (M5-S2-T01b)
  - `task.accept` in `src/shared/api/tasks.ts`: `task.accept({ id: string }): Delivery` (M4-S1-T09)
  - `findTaskId` in `src/controller/supervision/calls.ts`: `findTaskId(controller: Controller, id: string): Outcome<{ projectId: string; taskId: string }, "object-not-known"> // id is the task identifier of the call` (M5-S2-T09b)
  - `orchestratorOf` in `src/controller/supervision/orchestrator.ts`: `orchestratorOf(ctx: AgentCommandContext, projectId: string): string | undefined // the workspace of the orchestrator` (M5-S2-T01)
  - `sendText` in `src/controller/agent-command/workspace-operations.ts`: `sendText(workspaceId: string, text: string, terminalId?: string): Promise<Outcome<{ status: "sent" | "waits" | "started"; cause?: string }>> // a member of WorkspaceOperations; terminalId is an input authorization` (M5-S2-T12)
  - `taskObjects` in `src/controller/supervision/board.ts`: `taskObjects(ctx: AgentCommandContext): StateTask[] // the state objects of the kind "task"` (M5-S2-T13b)
  - `TASK_COMMANDS` in `src/cli/commands/tasks.ts`: `const TASK_COMMANDS: CommandSpec[]` (M5-S2-T09b)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: unknown[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }> } // a member of AgentBench` (M5-S1-T10)
  - `TaskRecord` in `src/shared/records/tasks.ts`: `type TaskRecord = { projectId: string; id: string; name: string; prompt: string; status: string; position: number; dependencies: string[]; reasons: string[]; currentAttempt?: number; historyCut?: boolean; options?: TaskOptions; hold?: TaskHold; goalId?: string }` (M5-S2-T02)
  - `retryTask` in `src/controller/supervision/retry.ts`: `retryTask(ctx: AgentCommandContext, projectId: string, taskId: string, by: string, changes: RetryChanges): Promise<Outcome<{ state: "starts" | "waits_for_removal" | "waits"; oldWorkspace?: string }, "task_done">>` (M5-S2-T07)
  - `serveBench` in `src/testing/agent-bench.ts`: `serveBench(): Promise<{ bench: AgentBench; home: string; call(method: string, params: unknown): Promise<{ status: number; body: unknown }>; setLosses(workspace: string, causes: string[]): void; stop(): Promise<void> }> // the seeded bench behind a real server` (M5-S1-T08c)

**Goal.** The acceptance of a person goes to the orchestrator as a message, and the task shows that it waits until it is `done`.

**Steps**
1. In `calls.ts`, add the handler of `task.accept`. A task that is not `started` gives `state-not-permitted` with `The task <name> is <status>.`. A project without an orchestrator gives `state-not-permitted` with `The project has no orchestrator. Run mindhead orchestrate.`.
2. Send the orchestrator the text `The person accepts the task <name>. Run mindhead accept <name>.` with `ctx.workspaces.sendText`. The answer is the `Delivery` with its `status` and `cause`. After `sent`, `waits` and `started`, write the time into `acceptedAt` of the `TaskRecord`. A `failure` or an `unknown` writes nothing.
3. In `taskObjects`, give `acceptedAt` for a task that is not `done` and not `dropped`. A new attempt of the task removes the field: a retry needs a new acceptance.
4. Add `task accept <task> [--project <name>]` to `TASK_COMMANDS`. It prints `The orchestrator gets your acceptance of <task>. The task is done after its merge and its tests.`, and for `waits` also the cause.
5. The handler changes no status: only the acceptance of the orchestrator sets `done`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-34: an accepted task waits until it is done` | `src/controller/supervision/person-accepts.test.ts` | Each test of this card uses `serveBench` and gives its `home` to `runCli`. `runCli(["task", "accept", "api", "--project", "shop"])` gives the exit code 0. `operations.calls` has one `sendText` for `lead-shop` with `Run mindhead accept api.`. `taskObjects` has `api` with `acceptedAt` and the status `started`. After `accept api` of `lead-shop`, the field is absent and the status is `done`. |
| `NAV-34: a delivery that failed is not an acceptance` | same | `sendResult` is `failure("not_running", ...)`. The exit code is not 0, and `acceptedAt` is absent. |
| `NAV-34: a retry removes the acceptance` | same | After `task accept api` and `retryTask`, `taskObjects` has `api` without `acceptedAt`. |
| `API-45: each deletion of this specification needs its present effect` | same | With `call`, read the effects of `task.drop` for `api`, and of `orchestrator.reset` and `orchestrator.remove` for `shop`. Then `setLosses` gives `api-1` and `lead-shop` the cause `no space`. Each call with its earlier effect gives `effect-changed`, and the records of `api` and `lead-shop` stay. |

**Acceptance**

```sh
bun test src/controller/supervision/person-accepts.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `mindhead task accept` changes no status.

### M5-S4-T08 Add the command for a retry

- Size: medium
- Depends on: M5-S4-T01b
- Implements: AGC-31, AGC-32
- Read: docs/specs/interfaces/agent-command.md section 4 "Tasks and names", the paragraphs about a retry
- Files: create `src/controller/agent-command/retry.ts`; change `src/controller/agent-command/dispatch.ts`; create `src/agentcmd/commands/retry.ts`; change `src/agentcmd/run.ts`; create `src/controller/agent-command/retry.test.ts`
- Gives:
  - `RetryAnswer` in `src/controller/agent-command/retry.ts`: `type RetryAnswer = { state: "starts" | "waits_for_removal" | "waits"; attempt: number; skills: string[]; cause?: string; kept?: { name: string; cause: string; omitted: { path: string; cause: string }[] } }`
- Uses:
  - `retryTask` in `src/controller/supervision/retry.ts`: `retryTask(ctx: AgentCommandContext, projectId: string, taskId: string, by: string, changes: RetryChanges): Promise<Outcome<{ state: "starts" | "waits_for_removal" | "waits"; oldWorkspace?: string }, "task_done">>` (M5-S2-T07)
  - `RetryChanges` in `src/controller/supervision/retry.ts`: `type RetryChanges = { hostId?: string; harness?: string; model?: string; skills?: string[] }` (M5-S2-T07)
  - `checkCrewChoice` in `src/controller/supervision/crew.ts`: `checkCrewChoice(ctx: AgentCommandContext, projectId: string, choice: { hostId?: string; harness?: string; model?: string }): Outcome<true, "not_in_crew" | "harness_not_permitted">` (M5-S2-T04)
  - `findTask` in `src/controller/agent-command/change-task.ts`: `findTask(tx: { list: Transaction["list"] }, projectId: string, name: string): Outcome<{ id: string; record: TaskRecord }, "task_not_known">` (M5-S1-T14)
  - `TaskHold` in `src/shared/records/tasks.ts`: `type TaskHold = { cause: "start_failed" | "start_limit" | "host_full" | "host_not_known" | "removal" | "host_lost"; text: string; at: number }` (M5-S2-T02)
  - `AGENT_HANDLERS` in `src/controller/agent-command/dispatch.ts`: `const AGENT_HANDLERS: Record<string, AgentHandler>` (M5-S1-T01)
  - `AGENT_COMMAND_RUNNERS` in `src/agentcmd/run.ts`: `const AGENT_COMMAND_RUNNERS: Record<string, (args: string[], io: AgentCommandIo) => Promise<number>>` (M5-S1-T01b)
  - `parseAgentArguments` in `src/agentcmd/commands/spawn.ts`: `parseAgentArguments(command: string, args: string[]): Outcome<{ words: string[]; options: Record<string, string | true | string[]> }, "usage">` (M5-S1-T10b)
  - `printOutcome` in `src/agentcmd/run.ts`: `printOutcome(io: AgentCommandIo, outcome: Outcome<unknown>, text: (value: unknown) => string): number` (M5-S1-T04)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `dropNextAnswer` in `src/testing/agent-bench.ts`: `dropNextAnswer(workspace: string): void // a member of AgentBench; the controller does the next request, its answer is lost and a new link opens` (M5-S1-T04)
  - `continueRetry` in `src/controller/supervision/retry.ts`: `continueRetry(ctx: AgentCommandContext, projectId: string, taskId: string): Promise<void>` (M5-S2-T07)

**Goal.** The orchestrator starts a task again with the same prompt and, if it wants, with a different host, harness, model or skills.

**Steps**
1. In the controller file, export `RetryAnswer` and the handler of `agent.retry` with `{ name, host?, harness?, model?, skills?, noSkills? }`. `skills` together with `noSkills` gives `failure("parameter_not_valid", "Use --skill or --no-skills.")` before a change.
2. Examine host, harness and model with `checkCrewChoice`, and each skill with `ctx.skills` as `spawn` does. A refusal changes nothing. The host name becomes the host identifier.
3. Call `retryTask` with the changes. `skills` replaces the list of the task, `noSkills` gives `[]`, and without the two the field is absent, thus the list stays (AGC-32).
4. Fill `RetryAnswer`: `attempt` is the number of the new attempt or of the next one, `cause` the text of the hold, and `kept` the old workspace that `continueRetry` kept (M5-S2-T08). The handler answers after at most 20000 ms with the present state, also if the removal continues.
5. In the command, print `Attempt <n> of <name> starts.` for `starts`; `Attempt <n> of <name> starts after its old workspace is saved and removed.` for `waits_for_removal`; `Attempt <n> of <name> waits: <cause>.` for `waits`.
6. For `kept`, print `The old workspace <name> stays: <cause>.`, each omitted path as a line `> <path>: <cause>`, and `The attempt starts in a new workspace.`.
7. Print `Skills: <names>.` or `Skills: none.`. For the hold `start_limit`, print `Only the person can renew the start limit.` after the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-31: retry tells the wait and names the skills` | `src/controller/agent-command/retry.test.ts` | `removeResult` is `{ state: "continues" }`, and `api` has the skill `lint-rules`. `retry api --host b` prints `starts after its old workspace is saved and removed.` and `Skills: lint-rules.`. After the end of the removal, the `start` in `operations.calls` has the `hostId` of `b`. |
| `AGC-31: retry names an old workspace that stays` | same | `removeResult` is `{ state: "waits_for_person", cause: "no space" }`, and in a second bench also `omitted` with `big.bin`. The outputs have `The old workspace api-1 stays: no space.`, and the second one `> big.bin`. |
| `AGC-32: retry replaces and removes the skills` | same | `retry api --skill lint-rules` gives the task exactly this skill. `retry api --no-skills` then gives `[]`, and `Skills: none.`. The two options together give `exitCode` 1, and the task record is the same as before. |
| `AGC-31: a retry that is not known ends with code 2` | same | `dropNextAnswer("lead-shop")`, and the owner does not come back. `exitCode` is 2 and `stderr` starts with `The result is not known:`. The same request with its `operationId` after the reconnection makes no second event `retry_requested`. |

**Acceptance**

```sh
bun test src/controller/agent-command/retry.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The rules for the old workspace are in `src/controller/supervision/retry.ts` only.

### M5-S4-T09 Show the replacement of a workspace with real snapshots

- Size: medium
- Depends on: M5-S4-T08
- Implements: SNP-55, SNP-56, SNP-57
- Secondary: SUP-40, SUP-41, SUP-57
- Read: docs/specs/workspaces/snapshot.md sections 4.4 and 4.7
- Files: create `tests/e2e/replacement.test.ts`; change `src/controller/supervision/retry.ts`
- Gives: none
- Uses:
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `writeScriptedDefinition` in `src/testing/scripted-harness/definition.ts`: `writeScriptedDefinition(configDir: string): Promise<void>` (M3-S3-T02)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean }): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `continueRetry` in `src/controller/supervision/retry.ts`: `continueRetry(ctx: AgentCommandContext, projectId: string, taskId: string): Promise<void>` (M5-S2-T07)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `ORCHESTRATE_COMMANDS` in `src/cli/commands/orchestrate.ts`: `const ORCHESTRATE_COMMANDS: CommandSpec[]` (M5-S2-T01b)
  - `removalRecordKind` in `src/shared/records/runs.ts`: `const removalRecordKind: RecordKind<RemovalRecord> // key [workspaceId]; name, projectId, hostId, at, by, why?, mirror, saved?, omitted, lossConfirmed` (M3-S11-T11)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)

**Goal.** With a real engine, a snapshot that fails or is incomplete deletes nothing, and the task continues in a new workspace.

**Steps**
1. Use `forEachTarget("replacement", (target) => { ... })`, `serveController` and the harness `scripted`. The orchestrator plans the tasks `store` and `large` with `mindhead spawn`. Each one makes one commit and writes the file `open.txt` with the text `keep`, without a commit.
2. Case failed: the agent of `store` damages the object of its last commit: `$ o=$(git rev-parse HEAD); f=.git/objects/$(echo $o | cut -c1-2)/$(echo $o | cut -c3-); chmod u+w $f; echo x > $f`. Then the orchestrator runs `$ mindhead retry store`.
3. Case incomplete: the agent of `large` runs `$ truncate -s 1000000001 big.bin`, which is above the large-file limit of 1000000000 bytes (SNP-14, SNP-46). Then the orchestrator runs `$ mindhead retry large`.
4. After each retry, list the containers and volumes of the old workspace with the names of `workspaceNames` and `runProgram`. Read `open.txt` from the old code volume with `podman run --rm -v <volume>:/v:ro <helper image> cat /v/open.txt`, or `docker` for a Docker target.
5. Read the notices of the person with `mindhead inbox --json`, and the news in the terminal of the orchestrator with `mindhead read`.
6. After the first case, end the controller and start it again on the same `MINDHEAD_HOME`. Count the texts again.
7. If a case fails because of the product, correct only `continueRetry` in `retry.ts`: a failed and an incomplete snapshot both use `keepOld`, and the two messages have the key `kept:<workspace identifier>`. Else do not change this file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-55 SUP-57: a failed snapshot keeps the old workspace and its volumes` | `tests/e2e/replacement.test.ts` | The three volumes of the old workspace of `store` are in the volume list, `open.txt` has `keep`, and no container of it is in the state `running`. |
| `SNP-57 SUP-40: the task starts in a new workspace without a confirmation` | same | A second workspace of `store` gets the state `running`. The first workspace has no removal record, and no answer of a person was sent. |
| `SNP-56 SUP-41: the person and the orchestrator each get one message` | same | Each of the two has one text with `The old workspace`, the name, the cause and `mindhead rm`. After the restart, the numbers are the same. |
| `SNP-55 SNP-56: a large file has the same result and each message names it` | same | The two messages for `large` have `big.bin`, and the old volume has `big.bin` with 1000000001 bytes. |

**Acceptance**

```sh
bun test tests/e2e/replacement.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test removes the old workspaces at its end with a loss confirmation of the test as the person.
- [ ] No step of the product code deletes a volume in the two cases.

**Common mistakes.** `truncate` makes a sparse file. Do not write real gigabytes.

### M5-S4-T10 Tell the state of a removal by an agent

- Size: medium
- Depends on: M5-S4-T01b
- Implements: AGC-33
- Secondary: AGC-51
- Read: docs/specs/interfaces/agent-command.md section 4 "Removal by an agent"
- Files: change `src/controller/agent-command/workspace-operations.ts`; change `src/controller/supervision/drop.ts`; change `src/agentcmd/commands/rm.ts`; change `src/agentcmd/commands/show.ts`; create `src/controller/agent-command/remove-task.test.ts`
- Gives:
  - `RemovalEnd` in `src/controller/agent-command/workspace-operations.ts`: `type RemovalEnd = { state: "removed" | "continues" | "waits_for_person"; cause?: string; omitted?: { path: string; cause: string }[]; savedAs?: string } // the result of remove of WorkspaceOperations; savedAs is a git reference of the mirror`
  - `dropTask` in `src/controller/supervision/drop.ts`: `dropTask(ctx: AgentCommandContext, projectId: string, taskId: string, by: string, reason?: string): Promise<Outcome<{ removal: "none" | RemovalEnd["state"] | "not_known"; blocked: string[]; cause?: string; savedAs?: string }>> // by is a workspace identifier or "person"`
- Uses:
  - `postNews` in `src/controller/supervision/news.ts`: `postNews(ctx: AgentCommandContext, tx: Transaction, projectId: string, item: NewsItem): void` (M5-S3-T01)
  - `runRm` in `src/agentcmd/commands/rm.ts`: `runRm(args: string[], io: AgentCommandIo): Promise<number>` (M5-S1-T10b)
  - `removalRecordKind` in `src/shared/records/runs.ts`: `const removalRecordKind: RecordKind<RemovalRecord> // key [workspaceId]; name, projectId, hostId, at, by, why?, mirror, saved?, omitted, lossConfirmed` (M3-S11-T11)
  - `taskHistoryKind` in `src/shared/records/tasks.ts`: `const taskHistoryKind: RecordKind<TaskEventRecord> // key [taskId, number]; time, actor, type, evidence?, testException` (M0-S3-T10)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord> // key [workspaceId]` (M0-S3-T02)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: unknown[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }> } // a member of AgentBench` (M5-S1-T10)
  - `deliverNews` in `src/testing/agent-bench.ts`: `deliverNews(workspace: string): Promise<string | undefined> // a member of AgentBench; the text of the next batch, whose messages then are gone` (M5-S3-T01)
  - `findTask` in `src/controller/agent-command/change-task.ts`: `findTask(tx: { list: Transaction["list"] }, projectId: string, name: string): Outcome<{ id: string; record: TaskRecord }, "task_not_known">` (M5-S1-T14)
  - `markRemovalWaits` in `src/controller/agent-command/workspace-operations.ts`: `markRemovalWaits(tx: Transaction, workspaceId: string, wait: { cause: string; at: number; by: string }): void // the field removalWaits of the workspace record` (M5-S1-T10)
  - `setLive` in `src/testing/agent-bench.ts`: `setLive(workspace: string, value: { shown?: Partial<ShownState>; agent?: Partial<AgentView> }): void // a member of AgentBench; makes one change of LiveStates` (M5-S1-T08)

**Goal.** `mindhead rm` tells if the removal ended or continues, and the reason is in the history.

**Steps**
1. In `workspace-operations.ts`, `remove` gives `savedAs` for `removed`: `refs/mindhead/<workspace identifier>/head`, if the removal record has saved work. `dropTask` passes the field on.
2. `remove` already gives `continues` after 30000 ms (M5-S1-T10). In `dropTask`, after `continues`, look at the workspace record at each `ctx.live.onChange` until it is absent or has `removalWaits`. For `removalWaits`, call `postNews` with the key `removal:<workspace identifier>` and the text `The removal of the workspace of <task> did not end: <cause>.`.
3. In `runRm`, print after `<name> is removed.` the line `Saved work: <savedAs>` if the answer has it. All other texts stay as M5-S1-T10b and M5-S2-T09 made them.
4. The reason is in the evidence of the event `dropped`. In `show.ts`, print it with `--history` as `  Reason: <reason>` below the line of the event. `findTask` does not find a dropped task: for `--history`, `agent.show` of M5-S2-T10 gives the newest task with this name.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-33: rm during a start tells that the removal continues` | `src/controller/agent-command/remove-task.test.ts` | `api-1` has the stored state `creating`, and `removeResult` is `{ state: "continues" }`. `rm api "not necessary"` prints `api is dropped.` and `The removal of api continues.`. `show api --history` has `dropped` and `Reason: not necessary`. |
| `AGC-33: a fast removal tells that it ended` | same | `removeResult` is `{ state: "removed", savedAs: "refs/mindhead/x/head" }`. `stdout` has `api is removed.` and `Saved work: refs/mindhead/x/head`, and `exitCode` is 0. |
| `AGC-33 AGC-51: a removal that waits for the person does not end with success` | same | `removeResult` is `{ state: "waits_for_person", cause: "no space" }`. `exitCode` is 1, `stderr` has `A person decides about it in the Inbox.`, and the status of `api` is `dropped`. |
| `AGC-51: a removal that stops later is told` | same | After `continues`, the test calls `markRemovalWaits` for `api-1` with the cause `no space`, and then `setLive`. One batch of `lead-shop` has `The removal of the workspace of api did not end: no space.`. |

**Acceptance**

```sh
bun test src/controller/agent-command/remove-task.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `rm` has no option `--force`.

### M5-S4-T11 Request a publication from a workspace

- Size: medium
- Depends on: M5-S4-T01b
- Implements: none
- Secondary: AGC-34
- Read: docs/specs/interfaces/agent-command.md section 4 "Publication"; docs/specs/workspaces/git-flow.md section 4.8 and requirements GIT-31, GIT-32 and GIT-35
- Files: create `src/controller/agent-command/publish.ts`; change `src/controller/agent-command/dispatch.ts`; change `src/shared/link/catalog.ts`; change `src/controller/transport/supervisor-requests.ts`; change `src/testing/agent-bench.ts`; create `src/controller/agent-command/publish.test.ts`
- Gives:
  - `PublishAnswer` in `src/controller/agent-command/publish.ts`: `type PublishAnswer = { state: "open" | "published" | "refused"; branch: string; commit?: string; reason?: string; pullRequest?: string }`
  - `publishForAgent` in `src/controller/agent-command/publish.ts`: `publishForAgent(ctx: AgentCommandContext, caller: AgentCaller, params: { name?: string; branch?: string; title?: string; body?: string }): Promise<Outcome<PublishAnswer>>`
  - `publishResult` in `src/testing/agent-bench.ts`: `publishResult?: Outcome<{ state: "open"; requestId: string; branch: string } | { state: "published"; branch: string; commit: string }> // a member of AgentBench; replaces requestPublication`
- Uses:
  - `requestPublication` in `src/controller/git-flow/publication-request.ts`: `requestPublication(controller: Controller, workspaceId: string, input: { branch?: string; title?: string; body?: string }, actor: Actor): Promise<Outcome<{ state: "open"; requestId: string; branch: string } | { state: "published"; branch: string; commit: string }, "denied" | "not_valid">>` (M3-S9-T08)
  - `publicationRequestKind` in `src/shared/records/tasks.ts`: `const publicationRequestKind: RecordKind<PublicationRequestRecord> // key [workspaceId, requestId]; commit, branch, title, body, decision?, actor?, reason?` (M0-S3-T06)
  - `findTarget` in `src/controller/agent-command/look.ts`: `findTarget(ctx: AgentCommandContext, caller: AgentCaller, name: string): Outcome<{ workspaceId: string; label: string; taskId?: string }, "task_not_known" | "not_started" | "not_your_agent">` (M5-S2-T11)
  - `fetchHead` in `src/controller/agent-command/workspace-operations.ts`: `fetchHead(workspaceId: string): Promise<Outcome<{ commit: string }>> // a member of WorkspaceOperations; copies the head into the mirror and reads it there` (M5-S4-T01)
  - `AGENT_HANDLERS` in `src/controller/agent-command/dispatch.ts`: `const AGENT_HANDLERS: Record<string, AgentHandler>` (M5-S1-T01)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Record<string, { sender: "controller" | "supervisor"; seconds: number | "event"; repeat: "read" | "change" | "session" | "delivery" | "state"; params: z.ZodType; answer: z.ZodType }>` (M2-S5-T02)
  - `supervisorHandlers` in `src/controller/transport/supervisor-requests.ts`: `supervisorHandlers(workspaceId: string, handle: SupervisorRequestHandler): LinkHandlers` (M2-S5-T11)

**Goal.** An agent requests a publication for its workspace or for a task, and learns the decision, or that the request is open.

**Steps**
1. In `publish.ts`, export `PublishAnswer` and `publishForAgent`, the handler of `agent.publish`. Without `name`, the workspace is the one of the caller. With `name`, it is the target of `findTarget`; a task agent gets the refusal of `findTarget`.
2. Read the commit with `fetchHead`. If the newest record of `publicationRequestKind` of this workspace has the same commit and branch and a decision, return `published` with its commit or `refused` with its reason. Make no new request.
3. Else call `requestPublication(<workspace>, { branch, title, body }, { kind: "agent", workspaceId: caller.workspaceId })` and return its answer. It decides about the publication setting, the branch rules, the approval and an open request of the same branch (GIT-31, GIT-32, GIT-35). Do not repeat these rules here.
4. A `failure` with `denied` and each `unknown` is the answer. `pullRequest` has the result of the pull request, if the record has one (GIT-42).
5. Register the handler in `AGENT_HANDLERS`, so that the method gets the same role check, limits and operation record as the others. In `supervisor-requests.ts`, remove the entry `agent.publish` of M3-S9-T08, thus the prefix `agent.` takes it.
6. In `LINK_CATALOG`, give `agent.publish` the same two schemas that `agent.sync` has. T11b changes the sender.
7. In the bench, `requestPublication` writes a real request record with `ask`, or gives `publishResult`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-34: a publication of a task goes to its workspace` | `src/controller/agent-command/publish.test.ts` | `agent.publish` of `lead-shop` with the name `api` gives `open` and the branch. The request record has the `workspaceId` of `api-1`. |
| `AGC-34: the next request gives the decision` | same | The test writes the decision `approved` into the record, and in a second bench `refused` with `too large`. The next `agent.publish` gives `published` with the commit, and `refused` with `too large`. There is one request record each time. |
| `AGC-34: a new commit makes a new request after a decision` | same | After the decision, `commit("api-1", ...)`. `agent.publish` gives `open`. |
| `AGC-34: a task agent cannot publish a different workspace` | same | `agent.publish` of `api-1` with the name `web` gives `failure`, and there is no record. |

**Acceptance**

```sh
bun test src/controller/agent-command/publish.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `publish.ts` has no approval and reads no publication setting.

**Out of scope.** The command (T11b). The message about a later decision (T11c).

**Common mistakes.** The title and the body are text from outside. They never select the branch or the repository.

### M5-S4-T11b Print the command publish

- Size: medium
- Depends on: M5-S4-T11
- Implements: AGC-34
- Read: docs/specs/interfaces/agent-command.md section 4 "Publication"
- Files: change `src/agentcmd/commands/publish.ts`; change `src/agentcmd/run.ts`; change `src/supervisor/supervisor.ts`; change `src/agentcmd/commands/publish.test.ts`
- Gives: none
- Uses:
  - `PublishAnswer` in `src/controller/agent-command/publish.ts`: `type PublishAnswer = { state: "open" | "published" | "refused"; branch: string; commit?: string; reason?: string; pullRequest?: string }` (M5-S4-T11)
  - `sendAgentRequest` in `src/agentcmd/run.ts`: `sendAgentRequest(io: AgentCommandIo, method: string, params: unknown): Promise<Outcome<unknown>>` (M5-S1-T01b)
  - `publishResult` in `src/testing/agent-bench.ts`: `publishResult?: Outcome<{ state: "open"; requestId: string; branch: string } | { state: "published"; branch: string; commit: string }> // a member of AgentBench; replaces requestPublication` (M5-S4-T11)
  - `AGENT_COMMAND_RUNNERS` in `src/agentcmd/run.ts`: `const AGENT_COMMAND_RUNNERS: Record<string, (args: string[], io: AgentCommandIo) => Promise<number>>` (M5-S1-T01b)
  - `parseAgentArguments` in `src/agentcmd/commands/spawn.ts`: `parseAgentArguments(command: string, args: string[]): Outcome<{ words: string[]; options: Record<string, string | true | string[]> }, "usage">` (M5-S1-T10b)
  - `printOutcome` in `src/agentcmd/run.ts`: `printOutcome(io: AgentCommandIo, outcome: Outcome<unknown>, text: (value: unknown) => string): number` (M5-S1-T04)
  - `inboxEntries` in `src/controller/navigation/inbox-entries.ts`: `inboxEntries(facts: InboxFacts): InboxEntry[]` (M4-S4-T01)
  - `readInboxFacts` in `src/controller/navigation/inbox-entries.ts`: `readInboxFacts(controller: Controller): InboxFacts` (M4-S4-T01)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `AGENT_METHODS` in `src/shared/agent-requests.ts`: `const AGENT_METHODS: readonly string[]` (M5-S1-T01)
  - `answerAgentLine` in `src/supervisor/agent-relay.ts`: `answerAgentLine(line: string, link: OwnerLink, clock: Clock): Promise<string>` (M5-S1-T01b)
  - `runAgentCommand` in `src/agentcmd/run.ts`: `runAgentCommand(argv: string[], io: AgentCommandIo): Promise<number>` (M5-S1-T01b)

**Goal.** `mindhead publish` prints the branch and the decision, or that the request is open, with the same route as each other command.

**Steps**
1. In `commands/publish.ts`, replace the body of M3-S9-T10 by the entry `publish` of `AGENT_COMMAND_RUNNERS`: `mindhead publish [name] [--branch <name>] [--title <text>] [--body <text>]`. It sends `agent.publish` through `sendAgentRequest`.
2. In `supervisor.ts`, remove the special branch for `agent.publish`: `answerAgentLine` takes each method of `AGENT_METHODS`.
3. The program of the container gives each word of `AGENT_COMMAND_RUNNERS` to `runAgentCommand` (M5-S1-T02), thus only the new entry in `run.ts` is necessary.
4. Print `Branch: <branch>`, and then `Published: <commit>.` for `published`, `The request is open. A person decides.` for `open`, and `The person refused: <reason>` for `refused`. The codes are 0, 0 and 1. For `refused`, all lines go to `io.err`.
5. With `pullRequest`, print `Pull request: <text>` as a separate line, also if the pull request failed (GIT-42).
6. A `failure`, for example `denied`, and an `unknown` go to `printOutcome`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-34: publish prints the branch and that the request is open` | `src/agentcmd/commands/publish.test.ts` | `runInProcess("api-1", ["publish"])` and `runInProcess("lead-shop", ["publish", "api"])` each print `Branch: mindhead/` and `The request is open.`, with the code 0. The bare origin of the test has no new branch. |
| `AGC-34: the next publish tells the decision` | same | The test writes `approved`, and in a second bench `refused` with `too large`. `publish` prints `Published:` with the commit, and `The person refused: too large` with the code 1. |
| `AGC-34: the setting deny is a failure` | same | `publishResult` is `failure("denied", "The project permits no publication.")`. `exitCode` is 1, and `inboxEntries(readInboxFacts(controller))` has no entry `publication`. |
| `AGC-34: a push that is not known is not a publication` | same | `publishResult` is `unknown("timeout", ...)`. `exitCode` is 2, and `stdout` has no `Published`. |
| `AGC-34: publish goes through the common route` | same | `run("api-1", ["publish"])` as a real process gives `The request is open.`. |

**Acceptance**

```sh
bun test src/agentcmd/commands/publish.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/agentcmd/` has one path for the socket, which `sendAgentRequest` uses.

### M5-S4-T11c Tell the agent the decision about its publication

- Size: small
- Depends on: M5-S4-T11
- Implements: none
- Secondary: AGC-34
- Read: docs/specs/workspaces/git-flow.md section 4.8 and requirements GIT-34 to GIT-36
- Files: change `src/controller/git-flow/decide-request.ts`; create `src/controller/git-flow/decision-news.test.ts`
- Gives: none
- Uses:
  - `decideRequest` in `src/controller/git-flow/decide-request.ts`: `decideRequest(controller: Controller, requestId: string, input: { commit: string; approve: boolean; reason?: string }, actor: Actor): Promise<Outcome<{ approved: boolean; at: number }, "not_a_person" | "newer_commit" | "request_ended">>` (M3-S9-T09)
  - `liveAgentNews` in `src/controller/agent-command/answers.ts`: `liveAgentNews(controller: Controller): AgentNews` (M5-S1-T08)
  - `publicationRequestKind` in `src/shared/records/tasks.ts`: `const publicationRequestKind: RecordKind<PublicationRequestRecord> // key [workspaceId, requestId]; commit, branch, title, body, decision?, actor?, reason?` (M0-S3-T06)
  - `newsOf` in `src/testing/agent-bench.ts`: `newsOf(workspace: string): string[] // a member of AgentBench; the texts of the news that wait` (M5-S1-T08)
  - `publishForAgent` in `src/controller/agent-command/publish.ts`: `publishForAgent(ctx: AgentCommandContext, caller: AgentCaller, params: { name?: string; branch?: string; title?: string; body?: string }): Promise<Outcome<PublishAnswer>>` (M5-S4-T11)
  - `commit` in `src/testing/agent-bench.ts`: `commit(workspace: string, files: Record<string, string>): Promise<string> // a member of AgentBench; the commit identifier` (M5-S4-T01)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)
  - `AgentNews` in `src/controller/agent-command/answers.ts`: `interface AgentNews { send(tx: Transaction, workspaceId: string, key: string, text: string): void } // one Mindhead news message; a key is sent one time` (M5-S1-T08)

**Goal.** The agent that asked for a publication gets the decision of the person as one Mindhead news message.

**Steps**
1. In the transaction of `decideRequest` that writes the decision, call `send` of `liveAgentNews(controller)` for the workspace of the request. The key is `publication:<request identifier>:<commit>`.
2. The text for an approval is `The person approved the publication of <branch> with the commit <first 12 digits>. Run mindhead publish to see the result.`. For a refusal it is `The person refused the publication of <branch>: <reason>`. Without a reason, the second part is `no reason given`.
3. A `failure` of `decideRequest`, for example for a newer commit, writes no decision and sends nothing. The setting `allow` makes no decision of a person and sends nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-34: a refusal reaches the agent one time` | `src/controller/git-flow/decision-news.test.ts` | `agent.publish` of `api-1` gives `open`. `decideRequest` with `approve: false` and `too large` gives `newsOf("api-1")` one text with `too large`. A second call gives a `failure`, and there is still one text. |
| `AGC-34: an approval of an old commit tells nothing` | same | After `commit("api-1", ...)`, `decideRequest` with the earlier commit gives `failure`. `newsOf("api-1")` is `[]`. |

**Acceptance**

```sh
bun test src/controller/git-flow/decision-news.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The decision and the message are in one transaction.

### M5-S4-T12 Get new commits of the origin into a workspace

- Size: medium
- Depends on: M5-S4-T01b
- Implements: AGC-35, AGC-36
- Secondary: GIT-23, GIT-24
- Read: docs/specs/workspaces/git-flow.md requirements GIT-1 to GIT-4, GIT-23, GIT-24 and GIT-30
- Files: change `src/controller/agent-command/workspace-operations.ts`; change `src/controller/agent-command/dispatch.ts`; change `src/testing/agent-bench.ts`; create `src/agentcmd/commands/sync.ts`; change `src/agentcmd/run.ts`; create `src/agentcmd/commands/sync.test.ts`
- Gives:
  - `syncOrigin` in `src/controller/agent-command/workspace-operations.ts`: `syncOrigin(workspaceId: string): Promise<Outcome<SyncAnswer>> // a member of WorkspaceOperations`
  - `syncResult` in `src/testing/agent-bench.ts`: `syncResult?: Outcome<SyncAnswer> // a member of AgentBench; replaces the answer of syncOrigin`
- Uses:
  - `SyncAnswer` in `src/controller/git-flow/sync.ts`: `type SyncAnswer = { reference: string; commit: string; missing: Outcome<number>; refreshed: { ok: true } | { ok: false; cause: string; ageMs: number | "not_known" } }` (M2-S7-T09)
  - `syncWorkspace` in `src/controller/git-flow/sync.ts`: `syncWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<SyncAnswer, "refused">>` (M2-S7-T09)
  - `lifecycleDeps` in `src/controller/lifecycle/start.ts`: `lifecycleDeps(controller: Controller): LifecycleDeps` (M2-S7-T01)
  - `AGENT_HANDLERS` in `src/controller/agent-command/dispatch.ts`: `const AGENT_HANDLERS: Record<string, AgentHandler>` (M5-S1-T01)
  - `AGENT_COMMAND_RUNNERS` in `src/agentcmd/run.ts`: `const AGENT_COMMAND_RUNNERS: Record<string, (args: string[], io: AgentCommandIo) => Promise<number>>` (M5-S1-T01b)
  - `sendAgentRequest` in `src/agentcmd/run.ts`: `sendAgentRequest(io: AgentCommandIo, method: string, params: unknown): Promise<Outcome<unknown>>` (M5-S1-T01b)
  - `printOutcome` in `src/agentcmd/run.ts`: `printOutcome(io: AgentCommandIo, outcome: Outcome<unknown>, text: (value: unknown) => string): number` (M5-S1-T04)
  - `repositoryOf` in `src/testing/agent-bench.ts`: `repositoryOf(workspace: string): string // a member of AgentBench; the directory of its real git repository` (M5-S4-T01)
  - `commit` in `src/testing/agent-bench.ts`: `commit(workspace: string, files: Record<string, string>): Promise<string> // a member of AgentBench; the commit identifier` (M5-S4-T01)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)

**Goal.** `mindhead sync` updates `origin/<main branch>` in the workspace and tells how many commits the branch lacks.

**Steps**
1. In `workspace-operations.ts`, add `syncOrigin`, which calls `syncWorkspace(lifecycleDeps(controller), workspaceId)`. This function refreshes the mirror and changes only `refs/remotes/origin/<main branch>` in the workspace (GIT-23).
2. Add the handler of `agent.sync` to `AGENT_HANDLERS`. It takes no parameter and gives the `SyncAnswer` for the workspace of the caller.
3. In `sync.ts`, add the entry `sync`. For `refreshed.ok` `true`, print `origin/<main branch> is at <first 12 digits>.` and `Your branch lacks <n> commits.`. For `n` above 0, also print `Next step: git merge origin/<main branch>`.
4. If `missing` is not a `success`, print `It is not known how many commits your branch lacks.` and never 0 (GIT-30).
5. For `refreshed.ok` `false`, print to `io.err` `The origin gave no new commits: <cause>.` and `The commits of the origin that you have are <age> old.`, and return 1. The age has the form `2 h`, `12 min` or `40 s`; `not_known` prints `The age of the commits that you have is not known.`.
6. A `failure` and an `unknown` of the request go to `printOutcome`. The command runs no merge and no rebase.
7. In the bench, `syncOrigin` uses `git fetch` of a bare origin of each project, or gives `syncResult`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-35: sync prints the reference and the number of new commits` | `src/agentcmd/commands/sync.test.ts` | One new commit at the origin of the bench. `sync` of `api-1` prints `origin/main is at` with its first 12 digits and `Your branch lacks 1 commits.`. |
| `GIT-23: only one git reference changes` | same | The test compares `git for-each-ref`, `git rev-parse HEAD` and `git status --porcelain` in `repositoryOf("api-1")` before and after `sync`. Only `refs/remotes/origin/main` is different. |
| `AGC-36 GIT-24: a failed refresh tells the cause and the age` | same | `syncResult` has `refreshed: { ok: false, cause: "no connection", ageMs: 7200000 }`. `exitCode` is 1, and `stderr` has `no connection` and `2 h old`. |
| `AGC-36: an age that is not known is not zero` | same | `ageMs` is `not_known`. `stderr` has `is not known` and no `0 s`. |
| `AGC-35: a count that fails is not zero` | same | `missing` is `unknown("bad_answer", ...)`. `stdout` has `It is not known how many commits your branch lacks.` and no `lacks 0`. |

**Acceptance**

```sh
bun test src/agentcmd/commands/sync.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The rules of the refresh are in `src/controller/git-flow/sync.ts` only.

### M5-S4-T13 Run each command of table 2 in each role

- Size: medium
- Depends on: M5-S4-T06b, M5-S4-T07b, M5-S4-T08, M5-S4-T10, M5-S4-T11b, M5-S4-T11c, M5-S4-T12
- Implements: none
- Secondary: AGC-1, AGC-3, AGC-6
- Read: docs/specs/interfaces/agent-command.md section 4 table 2 and section 6, rows AGC-1, AGC-3 and AGC-6; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and members)
- Files: change `src/shared/agent-requests.ts`; change `src/controller/agent-command/dispatch.ts`; create `src/controller/agent-command/all-commands.test.ts`
- Gives:
  - `AGENT_HANDLERS` in `src/controller/agent-command/dispatch.ts`: `const AGENT_HANDLERS: Record<AgentMethod, AgentHandler>`
  - `AgentMethod` in `src/shared/agent-requests.ts`: `type AgentMethod = (typeof AGENT_METHODS)[number]`
- Uses:
  - `AGENT_COMMANDS` in `src/shared/agent-command-table.ts`: `const AGENT_COMMANDS: readonly AgentCommandRow[]` (M5-S1-T03)
  - `AGENT_COMMAND_RUNNERS` in `src/agentcmd/run.ts`: `const AGENT_COMMAND_RUNNERS: Record<string, (args: string[], io: AgentCommandIo) => Promise<number>>` (M5-S1-T01b)
  - `AGENT_METHODS` in `src/shared/agent-requests.ts`: `const AGENT_METHODS: readonly string[]` (M5-S1-T01)
  - `CHANGE_METHODS` in `src/controller/agent-command/dispatch.ts`: `const CHANGE_METHODS: ReadonlySet<string>` (M5-S1-T07)
  - `run` in `src/testing/agent-bench.ts`: `run(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench; a real process` (M5-S1-T04)
  - `runInProcess` in `src/testing/agent-bench.ts`: `runInProcess(workspace: string, argv: string[], env?: Record<string, string>): Promise<{ exitCode: number; stdout: string; stderr: string }> // a member of AgentBench` (M5-S1-T01b)
  - `dropNextAnswer` in `src/testing/agent-bench.ts`: `dropNextAnswer(workspace: string): void // a member of AgentBench; the controller does the next request, its answer is lost and a new link opens` (M5-S1-T04)
  - `commit` in `src/testing/agent-bench.ts`: `commit(workspace: string, files: Record<string, string>): Promise<string> // a member of AgentBench; the commit identifier` (M5-S4-T01)
  - `operations` in `src/testing/agent-bench.ts`: `operations: { calls: unknown[]; startResult?: Outcome<{ id: string; name: string }>; removeResult?: Outcome<{ state: "removed" | "continues" | "waits_for_person"; cause?: string }> } // a member of AgentBench` (M5-S1-T10)
  - `startAgentBench` in `src/testing/agent-bench.ts`: `startAgentBench(): Promise<AgentBench>` (M5-S1-T01)

**Goal.** One test shows that table 2 is complete: each permitted command succeeds, each other one is refused, and each change occurs one time.

**Steps**
1. In `all-commands.test.ts`, write table 2 as data: the command, a correct argument list, a function that prepares the bench, and `Yes` or `No` for each of the three roles. Do not import `AGENT_COMMANDS` for the values. The senders are `lead-shop`, `api-1` and `solo`.
2. The names of the commands in the data, the names in `AGENT_COMMANDS` and the keys of `AGENT_COMMAND_RUNNERS` are three equal sets. `spawn --wait` and `status --problems` are rows of their own with the command `spawn` and `status`.
3. For each `Yes`, prepare a new bench and call `run(<sender>, argv)`, which is a real process. For each `No`, count the records of the store before and after it.
4. Examples of a preparation: `accept` needs an idle `api-1` without open work; `take` a commit in `api-1`; `answer` a question of `api-1`; `wait` a report of `solo-child`; `change` a planned task `later`.
5. For each command whose method is in `CHANGE_METHODS`, call `dropNextAnswer(<sender>)` before a `runInProcess`, and compare the records with those of a bench without the lost answer.
6. In `agent-requests.ts`, export `AgentMethod`: declare `AGENT_METHODS` with `as const`. In `dispatch.ts`, type `AGENT_HANDLERS` with it, so that an absent handler is a compile error. A name that is no `AgentMethod` still gives `method_not_known`.
7. If a command has a fault, correct it in the file of this command and add its path to `git add`. Change no assertion of an earlier test.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-1: each command of table 2 succeeds or is refused by its role` | `src/controller/agent-command/all-commands.test.ts` | Each `Yes` has `exitCode` 0. Each `No` has `exitCode` 1 and a text on `stderr`, and the number of records of each kind is the same. The three sets of names are equal. |
| `AGC-3: each successful command prints only on standard output` | same | For each `Yes`, `stderr` is `""` and `stdout` is not `""`. For each `No`, `stdout` is `""`. |
| `AGC-6: a dropped answer gives one effect for each change` | same | For `spawn`, `change`, `retry`, `take`, `accept`, `rm`, `publish`, `sync`, `send`, `ask`, `answer` and `report`, the number of new records and of `operations.calls` is the same as without the lost answer, and `exitCode` is 0. |

**Acceptance**

```sh
bun test src/controller/agent-command/all-commands.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No command is in the test without a preparation that makes it succeed.
- [ ] `AGENT_HANDLERS` has one entry for each row of the table "Agent requests" of Link messages.

**Out of scope.** Real skills and assessments (M5-S8, M5-S9). The bench uses its stand-in catalog.

### M5-S4-T14 Accept two tasks end to end and add the demonstration

- Size: medium
- Depends on: M5-S4-T09, M5-S4-T13
- Implements: none
- Secondary: AGC-29, AGC-30, SUP-34, SUP-55, SUP-56
- Read: docs/build/conventions.md sections 6.4, 7 and 8
- Files: create `tests/e2e/acceptance.test.ts`; create `scripts/dev/demo-m5-s4.ts`
- Gives: none
- Uses:
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean }): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `writeScriptedDefinition` in `src/testing/scripted-harness/definition.ts`: `writeScriptedDefinition(configDir: string): Promise<void>` (M3-S3-T02)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `ORCHESTRATE_COMMANDS` in `src/cli/commands/orchestrate.ts`: `const ORCHESTRATE_COMMANDS: CommandSpec[]` (M5-S2-T01b)
  - `TASK_COMMANDS` in `src/cli/commands/tasks.ts`: `const TASK_COMMANDS: CommandSpec[]` (M5-S2-T09b)
  - `INBOX_COMMANDS` in `src/cli/commands/inbox.ts`: `const INBOX_COMMANDS: CommandSpec[]` (M3-S9-T12b)

**Goal.** A scripted orchestrator accepts the work of two tasks in real workspaces, with a test run and a conflict.

**Steps**
1. In `acceptance.test.ts`, use `forEachTarget("acceptance", (target) => { ... })`, `serveController` and the harness `scripted`. The project of `makeGitRepository` has the test command `sh test.sh`. This file has `test ! -e broken`.
2. Test 1: the orchestrator plans `one`, which commits `one.txt`. After its report, the orchestrator runs `$ mindhead accept one`, gets the news of the test run and runs it again.
3. Test 2: `two` and the orchestrator each commit a different line 1 of the file README. `$ mindhead accept two` shows the conflict. The orchestrator writes the file, runs `git add` for it and `git commit --no-edit`, and accepts again.
4. In `demo-m5-s4.ts`, start `dist/mindhead serve` on a temporary `MINDHEAD_HOME`. Step 1 plans two tasks. Step 2 prints `mindhead diff` and `mindhead take` of the first one. Step 3 accepts it and prints the message about the tests, the news and `is done.`.
5. Step 4: the second task commits the file `broken`. Print the refusal, run `mindhead task except <task> <commit> "known fault"` as the person, and print `is done.`. Step 5 prints `mindhead tasks` with two `done` tasks and `git log --oneline` of the orchestrator.
6. Step 6: the orchestrator removes `broken`, commits and runs `$ mindhead publish`. Answer `mindhead approve` through `runWithAnswer`, and print the log of the origin.
7. Print `STEP <n> OK: <text>` after each step and `M5-S4 DEMO PASSED` as the last line. Exit with 1 at the first step that fails. Remove all objects at the end, also after a failure.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-29 SUP-55 SUP-56: a task is done after the test run of its candidate` | `tests/e2e/acceptance.test.ts` | The terminal of the orchestrator has `The tests of`, then `Result: passed`, then `one is done.`. `git log` of its branch has the commit of `one`. |
| `AGC-30 SUP-34: a conflict stops the acceptance until its correction` | same | The terminal has `Conflict in README`. `mindhead tasks --json` has `two` with `started`, and after the merge commit and the tests with `done`. |

**Acceptance**

```sh
bun test tests/e2e/acceptance.test.ts
bun scripts/dev/demo-m5-s4.ts
bun run check
```

Expected: `2 pass`, `0 fail`; six lines `STEP <n> OK` and the last line `M5-S4 DEMO PASSED`; exit code 0.

**Done when**
- [ ] Each wait has a limit of 120 seconds and ends with the text or the state that it waits for.
- [ ] No container, volume or network of the demonstration stays.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M5-S4
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m5-s4.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 3 shows a started test run, its result and then `is done`. Step 4 shows a refusal and an acceptance with a test exception. Step 6 shows the commit at the origin. The last line is `M5-S4 DEMO PASSED`.
