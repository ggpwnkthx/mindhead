# M5-S4 Acceptance and task decisions

Milestone: M5 orchestration
Sprint: M5-S4
Depends on: M5-S3
Requirements: AGC 28-36, 52-53; SUP 34-39, 50-56; SNP 55-57
Specifications: docs/specs/interfaces/agent-command.md, docs/specs/orchestration/supervision.md, docs/specs/workspaces/snapshot.md
Tasks: 14
New dependencies: none

## Goal

The orchestrator gets the commits of a task, merges them, and marks the task as `done` only for a tested candidate.
It starts a task again, removes one, publishes a branch and gets new commits of the origin.
All commands of table 2 of Agent command then work in each role.

## Prerequisites

M5-S3 is complete: news, places and interruptions work. The review of the files has test runs (M4-S8).
The cards name code of earlier sprints by its requirement:
`bun run trace <ID>` prints the test of that requirement, and the source file is adjacent to the test.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
python3 docs/build/tools/plan.py next
```

Expected: exit code 0; `true`; the line `TASK M5-S4-T01 ...`.

## Deliveries

- D1: An agent reports commits and task decisions with `take`, `accept`, `retry`, `rm`, `publish` and `sync` (M5-S4-T01, M5-S4-T03, M5-S4-T08, M5-S4-T10, M5-S4-T11, M5-S4-T12).
- D2: A task becomes `done` only with its commits in the branch, without open work, and with a passed result or a test exception (M5-S4-T02, M5-S4-T04, M5-S4-T05, M5-S4-T06, M5-S4-T07).
- D3: The replacement of a task workspace saves the work first and keeps a workspace that it cannot save (M5-S4-T09).
- D4: Each command of table 2 works in each permitted role (M5-S4-T13).
- D5: One script shows the acceptance of two tasks and a publication (M5-S4-T14).

## Tasks

### M5-S4-T01 Copy the commits of a task to the orchestrator

- Size: medium
- Depends on: none
- Implements: AGC-28
- Read: docs/specs/interfaces/agent-command.md section 4 "Commits and acceptance"; docs/specs/workspaces/git-flow.md table 1 and requirements GIT-19, GIT-20 and GIT-25; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/agent-command/take.ts`; change `src/controller/agent-command/workspace-operations.ts`; create `src/agentcmd/commands/take.ts`; change `src/testing/agent-bench.ts`; create `src/controller/agent-command/take.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** `mindhead take <name>` puts the commits of a task below `refs/remotes/mindhead/<name>` in the repository of the orchestrator and changes no branch.

**Steps**
1. Add to `WorkspaceOperations`: `fetchToMirror(workspaceId): Promise<Outcome<{ head: string }>>` (`bun run trace GIT-25`) and `handover(fromId: string, toId: string, reference: string): Promise<Outcome<{ head: string }>>` (`bun run trace GIT-19`).
2. In `take.ts`, export `takeTask(ctx, caller, params: { name: string }): Promise<Outcome<{ reference: string; head: string; commits: number | "not known" }>>`, the handler of `agent.take`. It finds the workspace with `findTarget(ctx, caller, name)` of `src/controller/agent-command/look.ts`.
3. First call `fetchToMirror` for the task, then `handover` with `refs/remotes/mindhead/<name>`. `<name>` is the task name. Compare the two `head` values: a difference gives `unknown("bad_answer", ...)`.
4. Count the commits between the base commit of the task and `head` in the mirror with `git rev-list --count`. A failure of the count gives `not known` and not 0 (GIT-30).
5. `mindhead take <name>` prints `<n> commits of <name> are at refs/remotes/mindhead/<name>. No branch changed.` and the next step `git merge refs/remotes/mindhead/<name>`.
6. If the task has changes without a commit, print this as a second line, with `mindhead send <name>` as the next step.
7. Give each seeded workspace of the bench a real git repository in a temporary directory, with one mirror for each project. Add `commit(workspace: string, files: Record<string, string>): Promise<string>` and `repositoryOf(workspace: string): string`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-28: take prints the number of commits and merges nothing` | `src/controller/agent-command/take.test.ts` | Two commits in `api-1`. The output has 2 and the reference. The branch and the files of `lead-shop` are the same, and the reference leads to the last commit. |
| `AGC-28: a second take moves the reference to the new head` | same | One more commit and a second `take`. The reference has the new commit. |
| `AGC-28: a transfer that fails or is not known gives no receipt` | same | `handover` gives `failure` and then `unknown`. The codes are 1 and 2, and the output has no number of commits. |

**Acceptance**

```sh
bun test src/controller/agent-command/take.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The commit identifier comes from the mirror.
- [ ] `take.ts` runs no `git merge` and no checkout.

**Out of scope.** The merge and the acceptance (T02, T03).

### M5-S4-T02 Accept a merged task

- Size: medium
- Depends on: M5-S4-T01
- Implements: SUP-34, SUP-38, SUP-39
- Read: docs/specs/orchestration/supervision.md section 4 "Acceptance"; docs/specs/interfaces/link-messages.md section 4, row `agent.accept`; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/candidate.ts`; create `src/controller/supervision/accept.ts`; create `src/agentcmd/commands/accept.ts`; create `src/controller/supervision/accept.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** `mindhead accept` marks a task as `done` only if the branch of the orchestrator contains the last commit of the task.

**Steps**
1. In `candidate.ts`, export `type Candidate = { commit: string; taskHead: string; clean: boolean }` and `readCandidate(ctx, projectId, taskId): Promise<Outcome<Candidate>>`. It copies the heads of the orchestrator and of the task into the mirror with `fetchToMirror` and reads the two identifiers there. `clean` is `false` if the working tree of the orchestrator has changes.
2. Export `isAncestor(ctx, projectId, ancestor: string, commit: string): Promise<Outcome<boolean>>` with `git merge-base --is-ancestor` in the mirror. Exit code 0 is `true`, 1 is `false`, each other code is `unknown`.
3. In `accept.ts`, export `type AcceptAnswer = { kind: "merge"; reference: string; head: string } | { kind: "tests_started"; run: string; candidate: string } | { kind: "done"; candidate?: string; tests: string }` and `acceptTask(ctx, caller, params: { name: string; merge: boolean }): Promise<Outcome<AcceptAnswer>>`, the handler of `agent.accept`.
4. If the task head is not an ancestor of the candidate, call `takeTask` of `src/controller/agent-command/take.ts` and return `merge`. The controller merges nothing (section 4.5 of Git flow).
5. For a project without a test command (`tests.command` gives `success` with no command, `bun run trace REV-34`), `tests` is `No test result: the project has no test command.` (SUP-38).
6. Immediately before the write, read the task head again. If it changed, give `failure("task_head_changed", ...)`. Then write in one transaction: status `done`, the candidate, the test text and a history event. After it, call `onSupervisionEvent` of `src/controller/supervision/task-queue.ts`.
7. In the command, `done` prints the test text and then `<name> is done.` For `merge`, print in this task `Merge <reference> first.` and end with 1. T03 adds the merge.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-34: a task head outside the branch is refused` | `src/controller/supervision/accept.test.ts` | One commit in the task and no merge. The task stays `started`. After `git merge` in the repository of `lead-shop`, `accept api` gives `done`. |
| `SUP-34: equal heads are accepted` | same | The branch of the orchestrator was moved forward to the task head without a merge commit. The task is `done`. |
| `SUP-34: an ancestry check that is not known refuses` | same | The git program in the mirror ends with 128. The code is 2 and the task stays `started`. |
| `SUP-38: the absence of a test command is reported before done` | same | A project without tests. The output has the sentence of step 5 and then `api is done.` |
| `SUP-39: a new commit during the acceptance prevents the receipt` | same | The bench makes a commit in `api-1` between the first and the second read of the head. The output has no `is done`. After a new merge, the next `accept` succeeds. |
| `SUP-39: the receipt follows the record` | same | The write to the store fails. The command ends with 1 and prints no receipt. |

**Acceptance**

```sh
bun test src/controller/supervision/accept.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `acceptTask` sets the status `done`.
- [ ] `isAncestor` handles exit code 1 and exit code 128 in different ways.

**Out of scope.** The merge by the command (T03). Tests (T05, T06).

**Common mistakes.** A merge message is no proof. Use the ancestry check only.

### M5-S4-T03 Merge the task during the acceptance

- Size: medium
- Depends on: M5-S4-T02
- Implements: AGC-29, AGC-30
- Read: docs/specs/interfaces/agent-command.md section 4 "Commits and acceptance"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: change `src/agentcmd/commands/accept.ts`; create `src/agentcmd/git-merge.ts`; create `src/agentcmd/commands/accept.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** `mindhead accept <name>` merges the commits in the workspace of the orchestrator, or shows the conflict and the next step.

**Steps**
1. In `git-merge.ts`, export `mergeReference(directory: string, reference: string): Promise<Outcome<{ kind: "merged"; head: string } | { kind: "conflict"; files: string[] }, "local_changes" | "git_failed">>`. It runs `git merge --no-edit <reference>` with `Bun.spawn` in `/workspace`.
2. Before the merge, run `git status --porcelain`. Changes in tracked files give `failure("local_changes", ...)` with the next step `git commit`. A merge in progress (`MERGE_HEAD` exists) gives `conflict` with the files of `git diff --name-only --diff-filter=U`.
3. After an exit code that is not 0, read the files in conflict. With at least one file the result is `conflict`. Without one it is `git_failed` with the text of git.
4. The command calls `agent.accept`. For `merge` it calls `mergeReference`, then sends `agent.accept` again with a new operation identifier. It repeats this at most one time.
5. For `conflict`, print each file and the next step: correct the files, `git add <files>`, `git commit --no-edit`, then `mindhead accept <name>` again, or `git merge --abort`. End with 1 and leave the merge open.
6. `--no-merge` sends `merge: false` and never calls `mergeReference`.
7. The directory comes from `AgentCommandIo`: add `directory: string` with the value `/workspace` in `src/agentcmd/main.ts` and the repository of the bench in tests.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-29: accept merges the commits of the task` | `src/agentcmd/commands/accept.test.ts` | One task with commits and a project without a test command. After `accept api`, the branch has the commits and the task is `done`. |
| `AGC-29: accept --no-merge changes no branch` | same | A task without a change. After `accept api --no-merge`, the branch is the same and the task is `done`. |
| `AGC-30: a conflict names the file and the next step` | same | The same line is different in the task and in the branch. The output has the file, `git merge --abort` and no `is done`. The code is 1 and the task is `started`. |
| `AGC-30: accept continues after the correction` | same | The test corrects the file and commits. The next `accept api` gives `done`. |
| `AGC-30: local changes stay` | same | A changed tracked file. The command does no merge, names the cause, and the file has its change. |

**Acceptance**

```sh
bun test src/agentcmd/commands/accept.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The merge runs in the workspace and never on the controller machine.
- [ ] No path of the command uses `--force`, `reset` or `checkout`.

**Common mistakes.** Do not abort the merge automatically. The orchestrator decides.

### M5-S4-T04 Refuse an acceptance with open work

- Size: medium
- Depends on: M5-S4-T03
- Implements: SUP-35, SUP-36
- Read: docs/specs/orchestration/supervision.md section 4 "Acceptance"; docs/specs/interfaces/agent-command.md section 4 "Commits and acceptance"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/open-work.ts`; change `src/controller/supervision/accept.ts`; create `src/controller/supervision/accept-refusals.test.ts`

**Goal.** A task with an active turn, an open question, an open publication request or work outside the branch cannot become `done`.

**Steps**
1. In `open-work.ts`, export `findOpenWork(ctx, taskId): Promise<Outcome<{ cause: string; nextStep: string }[]>>`. `acceptTask` calls it first. Each found item gives `failure("open_work", ...)` with all causes.
2. Active turn: the agent state is `working`, `waiting` or `unknown`, or a number of commands in the background is above 0. `limited` and `failed` also refuse, because the turn did not end. A stopped container with a known state has no turn.
3. An open question of the task: name its identifier and `mindhead answer`. An open publication request: name its branch, and tell that the person decides.
4. Also examine these two points: a message for the task that waits for delivery refuses the acceptance, because it can start a turn.
5. For `merge: false`, read the task head and the changed files of the task without a commit. If the head is not an ancestor of the candidate, name each commit that the branch lacks (AGC-49).
6. If a changed file of the task has other contents in the candidate, or is absent there, name the file (AGC-49). Compare the contents of the snapshot tree in the workspace of the task with the candidate.
7. A read that is `unknown` refuses with the cause. It is not "no open work".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-35: an active turn refuses the acceptance` | `src/controller/supervision/accept-refusals.test.ts` | The agent of `api` runs a command. `accept api` is refused. After the end of the turn it succeeds. |
| `SUP-35: a state that is not known refuses the acceptance` | same | The state read gives `unknown`. The command does not print `is done`. |
| `SUP-36: an open question and an open publication request refuse` | same | Each one alone gives a refusal with its identifier. After the answer and the refusal by the person, the acceptance succeeds. |
| `AGC-49 SUP-34: no-merge names the commit that the branch lacks` | same | One commit in the task. `accept api --no-merge` is refused with the commit. After the merge it succeeds. |
| `AGC-49 SUP-34: no-merge names a changed file without a commit` | same | One changed file in the task. The refusal names it. The same contents in the branch permit the acceptance. |

**Acceptance**

```sh
bun test src/controller/supervision/accept-refusals.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `findOpenWork` gives all causes in one answer.

**Common mistakes.** Do not accept a task because its agent is silent. Read the state.

### M5-S4-T05 Accept only a candidate with a passed test result

- Size: medium
- Depends on: M5-S4-T04
- Implements: AGC-53, SUP-37, SUP-50, SUP-54
- Read: docs/specs/orchestration/supervision.md section 4 "Acceptance"; docs/specs/window/review.md table 1 "The states of a test run"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/test-gate.ts`; change `src/controller/supervision/accept.ts`; change `src/agentcmd/commands/accept.ts`; change `src/testing/agent-bench.ts`; create `src/controller/supervision/test-gate.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** The controller looks for a test result of exactly the candidate and refuses the acceptance without a passed one.

**Steps**
1. In `test-gate.ts`, export `type TestVerdict = { kind: "no_command" } | { kind: "passed"; run: TestRunRecord } | { kind: "failed"; run: TestRunRecord } | { kind: "in_progress"; run: TestRunRecord } | { kind: "absent" } | { kind: "not_clean" }` and `readTestVerdict(ctx, projectId, candidate: Candidate): Promise<Outcome<TestVerdict>>`.
2. Read the test command: the project setting, else `tests.command` of the supervisor of the orchestrator. If this read is not `success`, return its `failure` or `unknown`. `acceptTask` then refuses with the cause (SUP-54).
3. A run counts only if it is in the workspace of the orchestrator, has the same command, the commit of the candidate and no changes without a commit. Take the newest such run. The state `not completed` and `cancelled` count as `absent`.
4. `not_clean`: the working tree of the orchestrator has changes. The next step is to commit them or to remove them, because a run now gives no result for a commit.
5. `acceptTask` continues for `no_command` and `passed`. For `failed`, `in_progress` and `not_clean` it gives `failure("tests_not_passed", ...)`. For `absent`, it refuses in this task with `Run the tests first.` T06 starts them.
6. The answer has the test text: command, commit, state, counts, and up to 20 names of failed tests as a quote. The command prints this text before `is done` or before the refusal (SUP-37, AGC-53).
7. The next step after `failed`: `mindhead send <name>` for a correction, or `mindhead ask` for a test exception of the person.
8. Add `testRun(commit: string, state: string, options?: { dirty?: boolean })` to the bench, which writes a Test run record for `lead-shop`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-37: the result is on the screen before the acceptance` | `src/controller/supervision/test-gate.test.ts` | A passed run of the candidate gives the counts and then `is done`. A failed run gives the counts and the refusal. |
| `SUP-50: only a passed clean run of the candidate counts` | same | No run, a failed run, a passed run of an earlier commit and a passed run with an uncommitted file. Each `accept` is refused with a next step. |
| `AGC-53: a failed result prints the refusal, the result and the next step` | same | The output has the three parts, the names of the failed tests as a quote, and the task is not `done`. |
| `SUP-54: a test command that cannot be read refuses` | same | `tests.command` gives `failure`, then `unknown`. Each `accept` is refused with the cause, and `readTestVerdict` never gives `no_command`. |

**Acceptance**

```sh
bun test src/controller/supervision/test-gate.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `no_command` comes only from a `success` of the read.
- [ ] The compare of commits uses the full identifiers.

**Out of scope.** The start of the tests (T06). The test exception (T07).

**Common mistakes.** A run with 0 failed tests can still be `failed`. Use its state and not its counts.

### M5-S4-T06 Start the tests of a candidate without a result

- Size: medium
- Depends on: M5-S4-T05
- Implements: AGC-52, SUP-55, SUP-56
- Read: docs/specs/orchestration/supervision.md section 4 "Acceptance"; docs/specs/interfaces/link-messages.md section 4 "Tests"; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/candidate-tests.ts`; change `src/controller/supervision/accept.ts`; change `src/agentcmd/commands/accept.ts`; create `src/controller/supervision/start-tests.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** If the candidate has no result, `mindhead accept` starts the tests one time, and the result comes later as news.

**Steps**
1. In `candidate-tests.ts`, export `startCandidateTests(ctx, projectId, taskId, candidate: Candidate): Promise<Outcome<{ run: string }>>`. It writes the intention with the candidate and the task, then starts the test run in the workspace of the orchestrator (`bun run trace REV-35`).
2. The operation identifier comes from the project, the commit and the number of earlier runs of this commit. Thus two `accept` commands for one candidate start one run.
3. `acceptTask` calls it for `absent` and returns `tests_started`. `not completed` or `cancelled` of an earlier run starts a new one.
4. The command prints `The tests of <commit> started. Wait for the news and then run mindhead accept <name> again. The merge stays.` It prints no receipt. The code is 0.
5. Export `onTestRunEnd(ctx, run: TestRunRecord)`. If an intention names this run, post one item with `postNews` of `src/controller/supervision/news.ts`: kind `tests`, key `tests:<run>`, the test text of `src/controller/supervision/test-gate.ts`, and the next step.
6. The next step is `mindhead accept <name>` for `passed`, and `mindhead send <name>` for `failed`. For `not completed`, tell the cause.
7. If the start of the run gives `failure`, refuse with the cause. If it gives `unknown`, answer `not known`. A repeat with the same operation identifier then examines the effect.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-52 SUP-55: accept starts the tests one time` | `src/controller/supervision/start-tests.test.ts` | `accept api` two times for a candidate without a result. One run started in `lead-shop`, the output tells to wait, and the task is not `done`. |
| `SUP-56: the result arrives as news` | same | The run ends with `passed`. One batch has the result and `mindhead accept api`. A restart adds no second item. |
| `AGC-52 SUP-55: accept after a passed result gives done` | same | The next `accept api` gives `done` without a new run. |
| `SUP-55: the merge of accept makes a new candidate that gets its tests` | same | `accept` merges a commit. An earlier result does not count, and a run starts for the new commit. |
| `SUP-56: a run that did not complete is not a pass` | same | The run ends with `not completed`. The news tells the cause, and the next `accept` starts a new run. |

**Acceptance**

```sh
bun test src/controller/supervision/start-tests.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The tests run in the main container of the orchestrator and never on the controller machine.

### M5-S4-T07 Record a test exception of a person

- Size: medium
- Depends on: M5-S4-T06
- Implements: SUP-51, SUP-52, SUP-53
- Read: docs/specs/orchestration/supervision.md section 4 "Acceptance"; docs/specs/interfaces/command-line.md table 10, rows `task accept` and `task except`; docs/specs/interfaces/server-interface.md table 24; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/supervision/test-exception.ts`; change `src/controller/supervision/accept.ts`; change the method catalog of the server; change the CLI command `task`; create `src/controller/supervision/test-exception.test.ts`

**Goal.** A person can permit one exact candidate without a passed result, and the history keeps this decision.

**Steps**
1. In `test-exception.ts`, export `recordTestException(ctx, taskId, commit: string, reason: string): Promise<Outcome<{ at: number }>>`. It writes one history event of the type `test_exception` with the task, the full commit, the reason, the time and the actor `person`.
2. Refuse an empty reason, and a commit that is not the present candidate of the project, with the present commit in the message. A short form of the commit is accepted by the CLI only if one commit agrees.
3. Export `hasTestException(ctx, taskId, commit): Outcome<boolean>`. `acceptTask` reads it if the verdict is not `passed` or `no_command`, and also if the read of the test command failed (SUP-54).
4. With an exception, `acceptTask` accepts and prints `Accepted with a test exception: <reason>.` All other checks stay: ancestry, active turn, open questions.
5. Add the server methods `task.except` and `task.accept` with table 24, and the CLI commands `mindhead task except <task> <commit> "<reason>"` and `mindhead task accept <task>`. `task accept` only sends the orchestrator a message: `[Mindhead] The person accepts <task>. Run mindhead accept <task>.`
6. No `agent.*` method records an exception. A link request `task.except` and a field `exception` in `agent.accept` are refused.
7. The limit of the history (DAT-43) never deletes an event of this type.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SUP-51: an exception permits exactly its candidate` | `src/controller/supervision/test-exception.test.ts` | A failed run. After `task except api <commit> "needs a device"`, `accept api` gives `done`. |
| `SUP-51: a new candidate needs its own result` | same | After the exception, one more commit goes into the branch. `accept api` is refused. |
| `SUP-53: the history has the candidate, the reason and the time` | same | `show api --history` prints the three values. After 10001 events, the exception is still there. |
| `SUP-52: an agent cannot record an exception` | same | `task.except` through the link and `agent.accept` with `exception` from `lead-shop` and from `api-1` are refused. The history is the same. |
| `SUP-54: an exception permits a candidate whose test command cannot be read` | same | The read fails. With the exception the task is `done`. |

**Acceptance**

```sh
bun test src/controller/supervision/test-exception.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The only caller of `recordTestException` is the server method.
- [ ] `mindhead task accept` changes no status.

**Common mistakes.** An exception is for a commit and not for a task. Compare the full commit identifier.

### M5-S4-T08 Add the command for a retry

- Size: medium
- Depends on: M5-S4-T01
- Implements: AGC-31, AGC-32
- Read: docs/specs/interfaces/agent-command.md section 4 "Tasks and names", the paragraphs about a retry; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/agentcmd/commands/retry.ts`; create `src/controller/agent-command/retry.ts`; create `src/controller/agent-command/retry.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** The orchestrator starts a task again with the same prompt and, if it wants, with a different host, harness, model or skills.

**Steps**
1. In the controller file, export the handler of `agent.retry` with `{ name, host?, harness?, model?, skills?: string[], noSkills?: boolean }`. It calls `retryTask(ctx, by, taskId, changes)` of `src/controller/supervision/retry.ts`.
2. `skills` replaces the list of the task. `noSkills` makes it empty. The two together give `failure("parameter_not_valid", ...)` before a change. Without one of them, the skills stay the same (AGC-32).
3. Check host, harness and model against the crew with the function that `planTask` uses in `src/controller/supervision/crew.ts`. A refusal changes nothing.
4. The answer has the state of the new attempt, its number, the skills and `oldWorkspace` if this workspace stays.
5. `starts` prints `Attempt <n> of <name> starts.` `waits_for_removal` prints that the old workspace is saved and removed first. `waits` prints the hold cause.
6. If the old workspace stays, print its name, the cause and each omitted path as a quote, and that the attempt starts in a new workspace.
7. Print `Skills: <names>.` or `Skills: none.` At the start limit, print the cause and that only the person can renew the limit.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-31: retry tells the wait and names the skills` | `src/controller/agent-command/retry.test.ts` | The removal of the bench is slow. `retry api --host b` for a task with the skill `lint-rules` tells the wait and the skill. The new workspace is on `b`. |
| `AGC-31: retry names an old workspace that stays` | same | A failed snapshot and an incomplete one. Each output has `api-1` and the cause, the second one also the omitted path. |
| `AGC-32: retry replaces and removes the skills` | same | `--skill lint-rules` gives only this skill. `--no-skills` gives none. The two together are refused and the task does not change. |
| `AGC-31: a retry that is not known ends with code 2` | same | The link breaks after the request and the owner does not come back. The output has `not known`. A repeat with the same identifier makes no second attempt. |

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
- Read: docs/specs/workspaces/snapshot.md sections 4.4 and 4.7
- Files: create `tests/e2e/replacement.test.ts`; change `src/controller/supervision/retry.ts` if a test finds a fault

**Goal.** With a real engine, a snapshot that fails or is incomplete deletes nothing, and the task continues in a new workspace.

**Steps**
1. Use `forEachTarget("replacement", (target) => { ... })` of `src/testing/e2e-target.ts` and the harness `scripted`. The orchestrator plans one task `store`, which makes one commit and one file without a commit.
2. Case failed: damage the object of the last commit with the scripted agent: `$ o=$(git rev-parse HEAD); f=.git/objects/$(echo $o | cut -c1-2)/$(echo $o | cut -c3-); chmod u+w $f; echo x > $f`. Then the orchestrator runs `mindhead retry store`.
3. Case incomplete: in a second task, make a file above the large-file limit of 1000000000 bytes (SNP-14, SNP-46) with `$ truncate -s 1000000001 big.bin`. Then the orchestrator runs `mindhead retry` for this task.
4. After each retry, list the volumes and the containers with the engine program. Read the file without a commit from the old code volume through a short container of the test.
5. Read the notices to the person and the terminal of the orchestrator.
6. Restart the controller after the first case and count the messages again.
7. If a case fails, correct `src/controller/supervision/retry.ts`: `keep_old` holds for a failed and for an incomplete snapshot, and the two messages have the key `kept:<workspace identifier>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-55 SUP-57: a failed snapshot keeps the old workspace and its volumes` | `tests/e2e/replacement.test.ts` | The three volumes of the old workspace exist with the file, and its containers do not run. |
| `SNP-57 SUP-40: the task starts in a new workspace without a confirmation` | same | A second workspace of `store` gets `running`, and no loss confirmation is in the store. |
| `SNP-56 SUP-41: the person and the orchestrator each get one message` | same | Each message has the name, the cause and the next step. The numbers stay the same after the restart. |
| `SNP-55 SNP-56: a large file has the same result and each message names it` | same | The messages have `big.bin`, and the old volume has the file. |

**Acceptance**

```sh
bun test tests/e2e/replacement.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test removes the old workspace at its end with a loss confirmation of the test as the person.
- [ ] No step of the product code deletes a volume in the two cases.

**Common mistakes.** `truncate` makes a sparse file. Do not write real gigabytes.

### M5-S4-T10 Tell the state of a removal by an agent

- Size: small
- Depends on: M5-S4-T01
- Implements: AGC-33
- Read: docs/specs/interfaces/agent-command.md section 4 "Removal by an agent"
- Files: change `src/agentcmd/commands/rm.ts`; change `src/controller/agent-command/workspace-operations.ts`; create `src/controller/agent-command/remove-task.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** `mindhead rm` tells if the removal ended or continues, and the reason is in the history.

**Steps**
1. The handler of `agent.rm` for an orchestrator calls `dropTask(ctx, caller, taskId, reason)` of `src/controller/supervision/drop.ts`. It answers after at most `REMOVAL_ANSWER_MS = 20000`, also if the removal continues.
2. `remove` of `WorkspaceOperations` gives `continues` if the removal did not end in this time. The removal goes on without the request.
3. Print `The workspace of <name> is removed. Saved work: <git reference>.` for `removed`, and `<name> left the board. The removal of its workspace continues.` for `continues`.
4. For `none`, print `<name> left the board. It had no workspace.` For `waits_for_person`, print the wait and the cause.
5. If a removal that continues ends later with a failure, post one item with `postNews(ctx, projectId, item)` of `src/controller/supervision/news.ts` with the kind `problem`.
6. The reason has at most 2000 characters and is in the event `dropped` of the history.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-33: rm during a start tells that the removal continues` | `src/controller/agent-command/remove-task.test.ts` | `rm api "not necessary"` during the start with a slow removal. The output tells that it continues, and `show api --history` has the reason. |
| `AGC-33: a fast removal tells that it ended` | same | The output has the git reference of the saved work. |
| `AGC-33 AGC-51: a removal that waits for the person does not end with success` | same | `waits_for_person` gives code 1, and the task is not on the board. |

**Acceptance**

```sh
bun test src/controller/agent-command/remove-task.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `rm` has no option `--force`.

### M5-S4-T11 Request a publication from a workspace

- Size: medium
- Depends on: M5-S4-T01
- Implements: AGC-34
- Read: docs/specs/interfaces/agent-command.md section 4 "Publication"; docs/specs/workspaces/git-flow.md section 4.8 and requirements GIT-31 to GIT-40 and GIT-54; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/agent-command/publish.ts`; create `src/agentcmd/commands/publish.ts`; create `src/controller/agent-command/publish.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** An agent requests a publication and learns the branch and the decision, or that the request is open.

**Steps**
1. In the controller file, export the handler of `agent.publish` with `{ name?, branch?, title?, body? }`. Without `name` it is the workspace of the caller. With `name` it is a target of `findTarget` of `src/controller/agent-command/look.ts`.
2. Call the publication function for an agent request (`bun run trace GIT-31`). This handler decides nothing about the publication setting, the branch rules or the approval.
3. If there is an open request for the same branch and the same commit, return this request and make no second one. If the commit is different, the rules of GIT-35 update the request.
4. If the person decided about the same commit and branch before, return this decision with its reason.
5. `mindhead publish [name] [--branch] [--title] [--body]` prints `Branch: <branch>` and one of: `Published: <commit>.`, `The request is open. The person decides.`, `The person refused: <reason>.`
6. Print the result of a pull request separately (GIT-42). A push that is not known prints `not known` and ends with 2.
7. When the person decides later, send one message with `ctx.news.send` to the workspace that made the request, with the branch and the decision. The key is the request identifier.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-34: publish prints the branch and that the request is open` | `src/controller/agent-command/publish.test.ts` | With `ask`, `publish` in `api-1` and `publish api` in `lead-shop` print the branch and the open request. The origin has no new branch. |
| `AGC-34: the next publish tells the decision` | same | The person approves one request. The next `publish` prints the published commit. A refusal prints its reason. |
| `AGC-34: the setting deny is a failure` | same | With `deny`, the code is 1 and no entry goes to the needs list. |
| `AGC-34: a push that is not known is not a publication` | same | The origin gives no answer. The output has `not known` and not `Published`. |

**Acceptance**

```sh
bun test src/controller/agent-command/publish.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `publish.ts` has no approval and reads no publication setting.

**Common mistakes.** The title and the body are text from outside. They never select the branch or the repository.

### M5-S4-T12 Get new commits of the origin into a workspace

- Size: small
- Depends on: M5-S4-T01
- Implements: AGC-35, AGC-36
- Read: docs/specs/workspaces/git-flow.md requirements GIT-1 to GIT-4, GIT-23, GIT-24 and GIT-30
- Files: create `src/controller/agent-command/sync.ts`; create `src/agentcmd/commands/sync.ts`; create `src/controller/agent-command/sync.test.ts`; change `src/agentcmd/run.ts` (register the command); change `src/controller/agent-command/dispatch.ts` (register the handler)

**Goal.** `mindhead sync` updates `origin/<main branch>` in the workspace and tells how many commits the branch lacks.

**Steps**
1. In the controller file, export the handler of `agent.sync`: refresh the mirror, then update only `refs/remotes/origin/<main branch>` in the workspace of the caller (`bun run trace GIT-23`). Return the reference, its commit and the number of commits that the branch lacks.
2. Calculate the number in the workspace after the update with `git rev-list --count HEAD..<reference>` through the supervisor. A failure gives `not known` and not 0.
3. If the refresh fails, return `failure("origin_no_answer", ...)` or `failure("origin_refused", ...)` with the time of the last good refresh. If the update of the workspace has no answer, return `unknown`.
4. Print `origin/<main branch> is at <commit>. Your branch lacks <n> commits.` and, for `n` above 0, the next step `git merge origin/<main branch>`.
5. On a failure, print the cause and `The commits of the origin that you have are <age> old.` End with 1.
6. The command runs no merge and no rebase.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-35: sync prints the reference and the number of new commits` | `src/controller/agent-command/sync.test.ts` | One new commit at the origin. The output has `origin/main` and 1, the reference moved, and the branch and the files are the same. |
| `AGC-36: a failed refresh tells the age of the old commits` | same | The origin is absent and the last refresh was 2 hours ago. The code is 1 and the output has `2 hours`. |
| `AGC-36: a count that fails is not zero` | same | The count gives `unknown`. The output has `not known` in the place of the number. |

**Acceptance**

```sh
bun test src/controller/agent-command/sync.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only one git reference of the workspace changes.

### M5-S4-T13 Run each command of table 2 in each role

- Size: medium
- Depends on: M5-S4-T07, M5-S4-T08, M5-S4-T10, M5-S4-T11, M5-S4-T12
- Implements: none
- Read: docs/specs/interfaces/agent-command.md section 4 table 2 and section 6, rows AGC-1, AGC-3 and AGC-6; the comment at the top of `src/testing/agent-bench.ts` (seeded objects and functions)
- Files: create `src/controller/agent-command/all-commands.test.ts`; change `src/controller/agent-command/dispatch.ts`; change `src/agentcmd/outcomes.test.ts`

**Goal.** One test shows that table 2 is complete: each permitted command succeeds, each other one is refused, and each change occurs one time.

**Steps**
1. In the test, write table 2 as data: command, a correct argument list, the necessary preparation, and the three values Yes or No. Do not import `AGENT_COMMANDS` for the values.
2. Compare the set of commands with `AGENT_COMMANDS` of `src/shared/agent-command-table.ts` and with the keys of `AGENT_COMMAND_RUNNERS` of `src/agentcmd/run.ts`. The three sets are equal.
3. For each Yes, prepare the bench and run the command with `run(workspace, argv)` as a real process. For each No, run it and count the records of the store before and after it.
4. For each method of `CHANGE_METHODS` of `dispatch.ts`, call `dropNextAnswer(workspace)` before the command and compare the effect with one call.
5. In `dispatch.ts`, make the type of `AGENT_HANDLERS` a record of all method names, so that an absent handler is a compile error. Remove the reason `not_available` for a method without a handler.
6. Correct each fault that the loop finds in the file of its command.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-1: each command of table 2 succeeds or is refused by its role` | `src/controller/agent-command/all-commands.test.ts` | Each Yes has code 0. Each No has code 1 with the cause, and the store does not change. |
| `AGC-3: each successful command prints only on standard output` | same | For each Yes, standard error is empty and standard output is not empty. |
| `AGC-6: a dropped answer gives one effect for each change` | same | For `spawn`, `change`, `retry`, `take`, `accept`, `rm`, `publish`, `sync`, `send`, `answer` and `report`, there is one effect and the output has the first result. |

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
- Read: docs/build/conventions.md sections 6.4, 7 and 8
- Files: create `tests/e2e/acceptance.test.ts`; create `scripts/dev/demo-m5-s4.ts`

**Goal.** A scripted orchestrator accepts the work of two tasks in real workspaces, with a test run and a conflict.

**Steps**
1. Use `forEachTarget("acceptance", (target) => { ... })` of `src/testing/e2e-target.ts` and the harness `scripted`. The project has the test command `sh test.sh`, which fails if the file `broken` exists.
2. Test 1: two tasks each commit one file. The orchestrator runs `mindhead accept` for the first one, gets the news of the test run, and runs it again.
3. Test 2: the second task changes the same line as the orchestrator branch. `accept` shows the conflict. The orchestrator corrects the file, commits and accepts.
4. Create `scripts/dev/demo-m5-s4.ts`. Step 1 plans the two tasks. Step 2 prints `mindhead diff` and `mindhead take` of the first. Step 3 accepts it and prints the message about the tests, the news and the receipt.
5. Step 4 makes the tests fail for the second task, prints the refusal, records `mindhead task except` as the person, and prints the receipt. Step 5 prints `mindhead tasks` with two `done` tasks and the log of the orchestrator branch.
6. Step 6 runs `mindhead publish` in the orchestrator, `mindhead approve` as the person, and prints the log of the origin.
7. Print `STEP <n> OK: <text>` after each step and `M5-S4 DEMO PASSED` as the last line. Exit with 1 at the first step that fails. Remove all objects at the end.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AGC-29 SUP-55 SUP-56: a task is done after the test run of its candidate` | `tests/e2e/acceptance.test.ts` | The first `accept` starts one run, the news has `passed`, and the second `accept` gives `done`. The branch has the commit. |
| `AGC-30 SUP-34: a conflict stops the acceptance until its correction` | same | The task is `started` during the conflict and `done` after the merge commit. |

**Acceptance**

```sh
bun test tests/e2e/acceptance.test.ts
bun scripts/dev/demo-m5-s4.ts
bun run check
```

Expected: `2 pass`, `0 fail`; six lines `STEP <n> OK` and the last line `M5-S4 DEMO PASSED`; exit code 0.

**Done when**
- [ ] No test waits a fixed time.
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
