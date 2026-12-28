# M2-S7 Workspace start

Milestone: M2 workspace
Sprint: M2-S7
Depends on: M2-S6
Requirements: ENG 21, 23; GIT 17-24; LFC 1-24, 37-40, 42, 44-46, 52, 54-57
Specifications: docs/specs/hosts/engine-results.md, docs/specs/workspaces/git-flow.md, docs/specs/workspaces/lifecycle.md
Tasks: 15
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

- D1: `startWorkspace` writes its intention to the store, makes the objects, runs the audit, opens the link and reaches the state `running` (LFC-10 to LFC-16, LFC-42, LFC-44) (M2-S7-T01, M2-S7-T02, M2-S7-T03, M2-S7-T04, M2-S7-T11)
- D2: The repository of the project is in `/workspace` on the workspace branch (GIT-17 to GIT-24) (M2-S7-T06, M2-S7-T07, M2-S7-T08, M2-S7-T09)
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
- Files: create `src/controller/lifecycle/start.ts`; create `src/controller/lifecycle/start-steps.ts`; create `src/controller/lifecycle/start.test.ts`; create `src/testing/lifecycle-bench.ts`; create `src/testing/test-agent.sh`; create `tests/e2e/start.test.ts`

**Goal.** One function makes the record and the containers of a workspace, runs the audit, opens the link and stores `running`.

**Steps**
1. In `start.ts`, export `type StepName = "images" | "repository" | "containers" | "audit" | "checkout" | "nested_engine" | "setup" | "agent"` and `type StartStep = { name: StepName; run(context: StartContext): Promise<Outcome<true>> }`.
2. Export `createWorkspace(deps: LifecycleDeps, input: { projectId; hostId; name?; taskPrompt }): Promise<Outcome<{ workspaceId: string }, string>>`. It does a refresh of the mirror (GIT-1), stores the record with the base commit and the state `creating` in one transaction, writes the base git reference (GIT-5), then calls `startWorkspace`.
3. Export `startWorkspace(deps, workspaceId, command: { by: "person" | "agent" | "controller" }): Promise<Outcome<{ state: "running" }, string>>`. It stores `creating` before the first engine command, runs the steps in sequence, and stores `running` after the last one.
4. In `start-steps.ts`, export `makeStartSteps(deps): StartStep[]`. This file is the only place that calls the parts of earlier sprints: the image check and build (M1-S3), `createWorkspaceObjects` (M2-S1), the audit (M2-S2), the network and the gate (M2-S3), and the link (M2-S5).
5. Give the list the steps `images`, `containers` and `audit` now. The step `containers` ends when `hello` has its answer. A `failure` or an `unknown` of a step ends the list and goes back to the caller with the step name.
6. In `lifecycle-bench.ts`, export `makeLifecycleBench(options)`. It has a store in a temporary directory, the stand-in `fake-engine`, the test supervisor of M2-S5, a `TestClock`, and the list of engine commands with their times. Also export `runControllerChild(script)`, which runs a script in a child process that the test can end with `SIGKILL`.
7. `test-agent.sh` is the stand-in for an agent program until M3-S3. It appends its arguments to `/home/agent/test-agent.log`. With `--continue` it exits with 1 if `/home/agent/test-agent.conversation` is absent. Else it makes that file and waits for input.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-3: the store has creating before the first engine command` | `src/controller/lifecycle/start.test.ts` | The test engine holds its first command. The test ends the controller child with `SIGKILL` and opens the store: the state is `creating`. |
| `LFC-3: a step that is not known does not give running` | same | For each step, `failure` and then `unknown` in turn. The result names the step, and the stored state is not `running`. |
| `LFC-3: a workspace of a project reaches running on a real engine` | `tests/e2e/start.test.ts` | `createWorkspace` with a local project gives `success`. The store has `running`, the audit result is stored, and `hello` answers. |

**Acceptance**

```sh
bun test src/controller/lifecycle/start.test.ts
bun test tests/e2e/start.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `start.ts` imports no engine code: it knows only `StartStep`.
- [ ] The bench has no wait for real time.

**Out of scope.** The guard of the transitions (T02), the failed start (T04), the checkout (T07) and the agent (T11).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T02 Guard each change of the stored state

- Size: medium
- Depends on: M2-S7-T01
- Implements: LFC-1, LFC-2, LFC-5, LFC-6
- Read: docs/specs/workspaces/lifecycle.md section 4.4 with table 1, and section 5 table 3 with the text below it
- Files: create `src/controller/lifecycle/transitions.ts`; create `src/controller/lifecycle/transitions.test.ts`; create `src/controller/lifecycle/workspace-lock.ts`; create `src/controller/lifecycle/workspace-lock.test.ts`; change `src/controller/lifecycle/start.ts`; change the workspace record below `src/shared/records/`

**Goal.** The stored state changes only through a row of table 3, and one workspace has one sequence at a time.

**Steps**
1. In `transitions.ts`, export `STORED_STATES` with the six stored values of table 1, and `TRANSITIONS`, a constant with one entry for each of T1 to T18: `{ id, from, to }`. `from` is a list; `none` stands for "No record".
2. Export `changeState(store, workspaceId, transition: TransitionId, more: Partial<WorkspaceStateData>): Promise<Outcome<true, "not_permitted" | "not_saved">>`. It reads the record and writes the new state in one transaction. A stored state that is not in `from` gives `failure("not_permitted", ...)` and changes nothing.
3. Make `changeState` the only writer of the field for the stored state. The record writer of the store refuses a change of this field from other code: remove the field from the type of the general update.
4. In `workspace-lock.ts`, export `class WorkspaceLocks` with `run<T>(workspaceId, sequence: string, work: (signal: AbortSignal) => Promise<T>): Promise<T>`. Work for the same workspace waits in sequence. Different workspaces do not wait for each other. A `throw` in the work frees the lock.
5. Let `startWorkspace` run inside the lock. After it has the lock, it reads the record again.
6. Before the first engine command, refuse a start with `failure("archived", ...)` for the archived mark and `failure("removing", ...)` for the state `removing` (LFC-6).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-1: a workspace has one stored state of table 1` | `src/controller/lifecycle/transitions.test.ts` | The schema of the record refuses `unreachable`, an absent state and an unknown word. |
| `LFC-2: only the rows of table 3 change the state` | same | For each pair of `from` and transition, 6 states and `none` by 18 rows: a permitted pair succeeds, each other pair gives `not_permitted` and the record stays the same. |
| `LFC-5: two sequences of one workspace do not mix` | `src/controller/lifecycle/workspace-lock.test.ts` | Two starts come at the same moment. All engine commands of the first come before those of the second. A start of a different workspace runs at the same time. |
| `LFC-5: a fault in one sequence frees the lock` | same | The first work throws. The second one runs. |
| `LFC-6: an archived workspace and a removal refuse a start` | same | The two starts give an error, and the engine got no command. |

**Acceptance**

```sh
bun test src/controller/lifecycle/transitions.test.ts src/controller/lifecycle/workspace-lock.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `grep -rn 'storedState' src/controller` shows writes only in `transitions.ts`.
- [ ] `TRANSITIONS` has 18 entries in the sequence of the table.

**Common mistakes.** T14 has all states but `removing` in `from`, and T18 has all states. Do not add a row that table 3 does not have. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T03 Read the main container before a start

- Size: medium
- Depends on: M2-S7-T02
- Implements: LFC-10, LFC-11, LFC-12, LFC-13
- Read: docs/specs/workspaces/lifecycle.md sections 4.1 and 4.2; docs/specs/hosts/engine-results.md section 4 "Why not known is not absent"
- Files: create `src/controller/lifecycle/read-before-start.ts`; create `src/controller/lifecycle/read-before-start.test.ts`; change `src/controller/lifecycle/start.ts`; change `src/controller/lifecycle/start-steps.ts`

**Goal.** A start never removes containers whose agent works, and never acts on a read that gave no answer.

**Steps**
1. In `read-before-start.ts`, export `readBeforeStart(deps, workspaceId): Promise<Outcome<BeforeStart>>` with `type BeforeStart = { main: "absent" | "stopped" } | { main: "running"; agent: "running" | "none"; supervisorInstance: string }`.
2. Read the main container with `inspect`. If it runs, open the link and read the terminals of the `hello` answer. An agent terminal whose process did not end gives `agent: "running"`.
3. A read that gives `failure` or `unknown`, or a container that runs without an answer to `hello`, gives `unknown`. `startWorkspace` then returns an error with the cause before it changes the stored state (LFC-11).
4. For `agent: "running"` and a start command, do T11 or T12 and then T4, and connect the link. Send no engine command that changes an object (LFC-12).
5. For each other answer, do T11 or T12. The step `containers` then removes the old containers of the workspace and makes new ones. The volumes and the network stay.
6. Put the removal of containers into one function `replaceContainers(deps, workspaceId, reason: "start" | "stop" | "restart" | "removal")`. For `start` it demands the `BeforeStart` value as an argument, and throws a `Bug` for an agent that runs.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-10: a read comes before the first removal` | `src/controller/lifecycle/read-before-start.test.ts` | A start from `stopped`. In the list of engine commands, `inspect` of the main container comes before the first `rm`. |
| `LFC-11: no answer to the read changes nothing` | same | The engine gives no answer to `inspect`. The start gives an error, no `rm` and no `create` went out, and the state is still `stopped`. |
| `LFC-11: a container that runs without an answer of its supervisor is not known` | same | `inspect` shows a container that runs, and the link gets no answer. The start gives an error and changes no object. |
| `LFC-12 LFC-13: a start keeps a container with an agent that runs` | same | The store has `stopped`, and the test supervisor has an agent terminal. After the start, the engine got only reads, the agent process stays, and the state is `running`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/read-before-start.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `replaceContainers` is the only function of `lifecycle/` that removes a container.
- [ ] The stored state does not change when the read gives `unknown`.

**Common mistakes.** An error text of `inspect` that the code does not know is `unknown`, not `absent`. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T04 End a failed start

- Size: medium
- Depends on: M2-S7-T02, M2-S7-T03
- Implements: LFC-4, LFC-44
- Read: docs/specs/workspaces/lifecycle.md section 5 table 3, rows T5, T9 and T10
- Files: create `src/controller/lifecycle/stop-containers.ts`; create `src/controller/lifecycle/failed-start.ts`; create `src/controller/lifecycle/failed-start.test.ts`; change `src/controller/lifecycle/start.ts`; change the workspace record below `src/shared/records/`

**Goal.** A start whose step failed or gave no answer stops its containers, and the store gets `error` only after the engine showed that none runs.

**Steps**
1. In `stop-containers.ts`, export `stopContainers(deps, workspaceId): Promise<Outcome<{ allStopped: true }, "still_running">>`. It sends `stop` with 10 seconds of grace to the engine container, the main container and the gate, in this sequence. An absent container counts as stopped.
2. After each `stop` that gave `failure` or `unknown`, read this container. Only a read that shows that it does not run or is absent counts. A container that runs gives `failure("still_running", <text of the engine>)`. A read without an answer gives `unknown`.
3. In `failed-start.ts`, export `endFailedStart(deps, workspaceId, failed: { step: StepName; cause: Outcome<never> })`. It does T5 with the cause of the stop `failed_start` in the record, calls `stopContainers`, and does T10 only after `success`.
4. If `stopContainers` gives `failure` or `unknown`, the state stays `stopping`. Export `continueStopping(deps, workspaceId)`, which calls `stopContainers` again and then does T10 for the stored cause `failed_start`, or T9 for the causes `stop_command` and `removal_command`.
5. Let `startWorkspace` call `endFailedStart` for a `failure` and for an `unknown` of each step (LFC-44). The caller gets the error text of the step.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-44: a create without an answer ends the start` | `src/controller/lifecycle/failed-start.test.ts` | The engine gives no answer to `create`. The start ends, and the state is `stopping`. Then the engine answers, and `continueStopping` gives the state `error`. |
| `LFC-4: a stop without an answer does not give error or stopped` | same | `stop` and all reads give no answer. The state is `stopping` after three calls of `continueStopping`. |
| `LFC-4: a container that still runs keeps stopping` | same | `stop` gives an error, and the read shows a container that runs. The result is `failure` `still_running`, and the state stays `stopping`. |
| `LFC-4: running comes only after the last step` | same | The test holds the last step. The state is `creating`. After its success the state is `running`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/failed-start.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] No volume and no network goes away in a failed start.
- [ ] The cause of a stop is a stored field with the three values `failed_start`, `stop_command` and `removal_command`.

**Out of scope.** The stop command (M2-S8). The host check that calls `continueStopping` (M2-S8).

**Common mistakes.** Do not store `error` first and stop the containers later. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T05 Explain a failed start

- Size: medium
- Depends on: M2-S7-T04
- Implements: LFC-37, LFC-38, LFC-39, LFC-40
- Read: docs/specs/workspaces/lifecycle.md section 4.11 and section 5 table 4
- Files: create `src/controller/lifecycle/explanation.ts`; create `src/controller/lifecycle/explanation.test.ts`; change `src/controller/lifecycle/failed-start.ts`

**Goal.** A person gets the cause of a failed start with the facts of that moment.

**Steps**
1. In `explanation.ts`, export the constants `EXPLANATION_LIMIT_MS = 8000 // LFC-38`, `READS_LIMIT_MS = 6000`, `OUTPUT_LINES = 40`, `OUTPUT_LINE_LENGTH = 300` and `OUTPUT_LENGTH = 6000`.
2. Export `collectFacts(deps, workspaceId, failed): Promise<StartFacts>`. It reads the container state, the last output of the container, the number of starts in progress, the load, the free memory and the free space for volumes, all at the same time. Each read is an `Outcome`. At `READS_LIMIT_MS`, each read without an answer becomes `unknown` with the cause `timeout`.
3. Export the pure function `writeExplanation(facts: StartFacts): string` with the parts of table 4 in their sequence. A container state that is `unknown` gives the line `The state of the container is not known: <cause>`. A load value that is `unknown` gives no line.
4. Cut the output of part 7 to the newest `OUTPUT_LINES` lines, each line to `OUTPUT_LINE_LENGTH` characters, and the whole to `OUTPUT_LENGTH`. Remove control characters with `stripControlCharacters` of `src/shared/outside-text.ts`, because the output is text from outside.
5. In `endFailedStart` of `failed-start.ts`, collect the facts before `stopContainers`. Keep the text in the record with T5, and store it together with `error` in the transaction of T10 (LFC-40).
6. If `collectFacts` or `writeExplanation` throws, catch it at this one place, log it, and use the error text of the failed step as the explanation (LFC-39).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-37: the explanation has the parts of table 4` | `src/controller/lifecycle/explanation.test.ts` | The main container exits at the start with 100 lines of output, one of them with 1000 characters. The parts come in sequence, part 7 has at most 40 lines, 300 characters for a line and 6000 characters. |
| `LFC-37: part 3 is absent if part 1 contains it` | same | The error text is equal to the text of part 1. It is there one time. |
| `LFC-38: reads without an answer do not hold the explanation` | same | All reads hang. After less than 8 seconds of the test clock, the text is there and says that the state is not known. |
| `LFC-39: a fault in the explanation gives the error text` | same | A stand-in for `writeExplanation` throws. The stored text is the error text of the failed step. |
| `LFC-40: the explanation stays with the state error` | same | After a failed start, a new controller on the same store reads `error` and the same text. |

**Acceptance**

```sh
bun test src/controller/lifecycle/explanation.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The facts are read before the first `stop`.
- [ ] `writeExplanation` reads no clock, no file and no engine.

**Common mistakes.** Do not write `0` or an empty list for a value without an answer. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T06 Copy the commits of the origin to the host

- Size: medium
- Depends on: M2-S7-T01
- Implements: GIT-17, GIT-18
- Read: docs/specs/workspaces/git-flow.md sections 4.1, 4.3 and 4.4, and section 4.7 table 2
- Files: create `src/controller/git-flow/repository-volume.ts`; create `src/controller/git-flow/repository-volume.test.ts`; change `src/controller/lifecycle/start-steps.ts`; create `tests/e2e/repository-volume.test.ts`

**Goal.** The repository volume of a project has the branches and tags of the origin, and nothing of an agent.

**Steps**
1. In `repository-volume.ts`, export `updateRepositoryVolume(deps, projectId, hostId): Promise<Outcome<{ references: number }, "refused">>`.
2. Make the volume `mindhead-repo-<project identifier>` with its labels if it is absent. Start the helper container of M2-S1 with this volume at `/mindhead/repo`, and run `git init --bare /mindhead/repo` in it if there is no repository. Set `gc.auto=0` and `receive.autogc=false` there: workspaces use its objects, thus git must delete none.
3. Push from the mirror through the standard input and output of `<engine> exec -i <helper> git-receive-pack /mindhead/repo`. Use the `ext::` transport of git, with `-c protocol.ext.allow=always` for this one command.
4. The references are exactly `+refs/heads/*:refs/heads/*` and `+refs/tags/*:refs/tags/*`, with `--prune`. Never use `--mirror` or `--all`: the mirror has the work of agents below `refs/mindhead/`.
5. After an `unknown` result, compare the output of `git ls-remote` for the two sides. Equal lists are a `success`. Lists that differ, or a read that fails, stay `unknown`.
6. Remove the helper container in each case. Two updates of one volume wait for each other.
7. Add the step `repository` between `images` and `containers` in `makeStartSteps`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-17: only the branches and tags of the origin go to the volume` | `src/controller/git-flow/repository-volume.test.ts` | The stand-in engine runs `git-receive-pack` on a local directory. The mirror also has a commit below `refs/mindhead/x/head`. After the update, `git cat-file -e` for this commit fails in the target, and the branches agree. |
| `GIT-17: a branch that the origin deleted goes away in the volume` | same | A second update without the branch removes its git reference. |
| `GIT-17: a lost answer is examined` | same | The push ends without an answer. Equal references give `success`; different ones give `unknown`. |
| `GIT-18: the main container cannot write to the repository volume` | `tests/e2e/repository-volume.test.ts` | `touch /mindhead/repo/x` in the main container fails. `git -C /mindhead/repo log -1` shows the commit of the origin. |

**Acceptance**

```sh
bun test src/controller/git-flow/repository-volume.test.ts
bun test tests/e2e/repository-volume.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The two reference patterns are constants with `// GIT-17`.
- [ ] No program of the repository runs on the controller machine.

**Out of scope.** Git LFS data and submodules (M3-S10).

**Common mistakes.** The words of an `ext::` address are cut at spaces. Write a space in a word as `% ` and a percent sign as `%%`. An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T07 Make the checkout on the workspace branch

- Size: medium
- Depends on: M2-S7-T06
- Implements: GIT-21, GIT-22, LFC-24
- Read: docs/specs/workspaces/git-flow.md section 4.4; docs/specs/workspaces/lifecycle.md section 4.5 item 5; docs/specs/interfaces/link-messages.md table "Repository and checkpoints" row `repo.init`
- Files: create `src/supervisor/repository-init.ts`; create `src/supervisor/repository-init.test.ts`; change the method table of the supervisor below `src/supervisor/`; change `src/controller/lifecycle/start-steps.ts`; change `tests/e2e/start.test.ts`

**Goal.** The repository of the project is in `/workspace` on the branch `mindhead/<workspace name>`, and a second start does not make it again.

**Steps**
1. In `src/supervisor/repository-init.ts`, export `initRepository(input: { root; source; branch; base; authorName; authorEmail; originMain }): Promise<Outcome<{ head: string; made: boolean }, "base_absent" | "git_failed">>`. The product passes `/workspace` and `/mindhead/repo`.
2. Write the mark file `<root>/.git/mindhead-checkout-open` before the first change and delete it after the last one. If the mark is there at the start, delete all contents of `<root>` and make the checkout again. If `.git` is there without the mark, change nothing and answer `made: false` (LFC-24).
3. If `<root>` has files but no `.git`, answer `git_failed` with the cause and delete nothing: the files can be work.
4. Make the repository with `git init`, write `<source>/objects` to `.git/objects/info/alternates`, and copy the branches of the source to `refs/remotes/origin/<branch>`. Copy the tags.
5. Make the branch `mindhead/<workspace name>` at the base commit and check it out. A base commit that is absent gives `base_absent`.
6. Set `user.name` and `user.email` in the configuration of this repository with the values of the request (GIT-22). The controller reads them with `git config --get` from the git configuration of the person. If one is absent, omit it and add a line to the start result.
7. Register the method `repo.init` through `runChange` of `src/supervisor/run-change.ts`, with the time limit of 1200 seconds. Its `examine` finds the effect if `.git` is there without the mark and the branch exists.
8. Add the step `checkout` after `audit` in `makeStartSteps`. An `unknown` of the request ends the start.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-21: the branch starts at the base commit` | `src/supervisor/repository-init.test.ts` | A source with 3 commits and the second one as base. `git symbolic-ref HEAD` is `refs/heads/mindhead/<name>`, and `HEAD` is the base commit. |
| `GIT-22: a new commit has the author of the person` | same | A commit in the checkout has the name and the address of the request. |
| `LFC-24: a complete checkout stays` | same | The test changes a file and calls the function again. The change is there, and the answer has `made: false`. |
| `LFC-24: an incomplete checkout is made again` | same | The mark file is there with half of the files. After the call, `git status --porcelain` is empty and the mark is absent. |
| `GIT-21: files without a repository are not deleted` | same | A file in an empty root without `.git` stays, and the result is `git_failed`. |
| `GIT-21: a started workspace has its branch` | `tests/e2e/start.test.ts` | After `createWorkspace`, `git branch --show-current` in `/workspace` prints `mindhead/<name>`. |

**Acceptance**

```sh
bun test src/supervisor/repository-init.test.ts
bun test tests/e2e/start.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The workspace has its own objects only for new commits: `.git/objects` has no pack of the origin after the first checkout.
- [ ] `initRepository` runs git with a clean environment and no hook of the source.

**Out of scope.** The recovery of saved work (M3-S11).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T08 Hand commits over to a second workspace

- Size: medium
- Depends on: M2-S7-T07
- Implements: GIT-19, GIT-20
- Read: docs/specs/workspaces/git-flow.md section 4.3 and table 1
- Files: create `src/controller/git-flow/handover.ts`; create `src/controller/git-flow/handover.test.ts`; create `src/controller/git-flow/engine-push.ts`; change `src/controller/git-flow/repository-volume.ts`

**Goal.** Commits of one workspace go from the mirror into the code volume of exactly one other workspace, and only for somebody who has the relation.

**Steps**
1. In `handover.ts`, export `type HandoverActor = { kind: "person" } | { kind: "agent"; workspaceId: string }` and the pure function `mayHandOver(actor, sender: WorkspaceRecord, receiver: WorkspaceRecord): Outcome<true, "no_relation">`.
2. A person has permission. An agent has it if its workspace is the orchestrator of the project of the two workspaces, or the parent workspace of the sender and also the receiver or the parent of the receiver. Each other case, and an actor whose record is absent, gives `failure("no_relation", ...)`.
3. Export `handOver(deps, actor, senderId, receiverId): Promise<Outcome<{ reference: string; commit: string }, "no_relation" | "no_commits" | "refused">>`. It takes the commit of `refs/mindhead/<sender identifier>/head` in the mirror. An absent git reference gives `failure("no_commits", ...)`.
4. Push this one commit through `<engine> exec -i <main container of the receiver> git-receive-pack /workspace` to `refs/remotes/mindhead/<sender name>`. Use the same push function as `src/controller/git-flow/repository-volume.ts`; move it to `src/controller/git-flow/engine-push.ts`.
5. After an `unknown` push, read the git reference in the receiver with an engine command. The same commit is a `success`; a different answer stays `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-19: only the receiver gets the commits` | `src/controller/git-flow/handover.test.ts` | Three local directories stand for the code volumes of two workspaces and the repository volume. After the handover, `git cat-file -e` finds the commit in the receiver only. |
| `GIT-20: an agent without a relation is refused` | same | An agent of the same project that is not the parent and not the orchestrator gets `no_relation`, and no push started. |
| `GIT-20: the person, the parent and the orchestrator can hand over` | same | One case for each of the three gives `success`. |
| `GIT-19: a lost answer is examined` | same | The push ends without an answer. The commit in the receiver gives `success`, an unreadable git reference gives `unknown`. |

**Acceptance**

```sh
bun test src/controller/git-flow/handover.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `mayHandOver` runs before each push.
- [ ] The repository volume is not in the code path of a handover.

**Out of scope.** The copy of the commits of a workspace into the mirror (M3-S9). The agent command `take` (M5-S4).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T09 Refresh the main branch in a workspace

- Size: small
- Depends on: M2-S7-T08
- Implements: GIT-23, GIT-24
- Read: docs/specs/workspaces/git-flow.md sections 4.2 and 4.3
- Files: create `src/controller/git-flow/sync.ts`; create `src/controller/git-flow/sync.test.ts`

**Goal.** A workspace gets the newest commit of the main branch, and a failed refresh tells the age of the commits.

**Steps**
1. In `sync.ts`, export `syncWorkspace(deps, workspaceId): Promise<Outcome<SyncAnswer, "refused">>` with `type SyncAnswer = { reference: string; commit: string; missing: Outcome<number>; refreshed: { ok: true } | { ok: false; cause: string; ageMs: number | "not_known" } }`.
2. Do a refresh of the mirror with the function of M1-S5. Continue after a refresh that gave `failure` or `unknown`, and put its cause and the age into `refreshed`. The age is the present time minus the time of the last successful refresh of the project record. Without such a time it is `not_known`.
3. Update the repository volume with `updateRepositoryVolume`, then push the main branch of the mirror to `refs/remotes/origin/<main branch>` in `/workspace` with the push function of `src/controller/git-flow/engine-push.ts`. Push no other git reference.
4. Calculate `missing` with `git rev-list --count HEAD..refs/remotes/origin/<main branch>` in the workspace. A command that fails gives `unknown`, never the number 0.
5. Wait for a different sync of the same workspace, and then use its result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-23: only the git reference of the main branch changes` | `src/controller/git-flow/sync.test.ts` | The origin gets a commit on the main branch and one on a second branch. The workspace has a changed file. After the sync, `git for-each-ref` differs in one line, and `git status --porcelain` is the same. |
| `GIT-24: a failed refresh gives the cause and the age` | same | The origin is not available, and the last refresh was 10 minutes before on the test clock. The answer has the cause and `ageMs` 600000. |
| `GIT-24: a count that git cannot make is not known` | same | The `rev-list` command fails. `missing` is `unknown`. |

**Acceptance**

```sh
bun test src/controller/git-flow/sync.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The answer has the condition of the refresh in each case.
- [ ] No branch and no file of the agent changes.

**Out of scope.** The agent command `mindhead sync` (M5-S4).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T10 Run the setup command one time

- Size: medium
- Depends on: M2-S7-T07
- Implements: none
- Read: docs/specs/workspaces/lifecycle.md section 4.5 item 7; docs/specs/controller/projects.md requirements PRJ-20 and PRJ-21
- Files: create `src/controller/lifecycle/setup-command.ts`; create `src/controller/lifecycle/setup-command.test.ts`; change `src/controller/lifecycle/start-steps.ts`; change the workspace record below `src/shared/records/`

**Goal.** The setup command of a project prepares a new workspace before its agent starts, and a failure of it reaches a person.

**Steps**
1. In `setup-command.ts`, export `SETUP_LIMIT_MS = 900000` (15 minutes, Lifecycle section 4.5) and `runSetupCommand(context): Promise<Outcome<SetupResult>>` with `type SetupResult = { ran: false } | { ran: true; exitCode: number } | { ran: true; exitCode: "still_running" }`.
2. Skip the step if the project has no setup command, or if the workspace record has a value in the field `setupResult`. Store `setupResult: "started"` before the command and the result after it. A start that continues with `started` looks for the terminal `setup` in the `hello` answer and does not open a second one.
3. Open the terminal `setup` with `term.open`, the program `bash`, the arguments `-c <setup command>` and the directory `/workspace`. Read its end with `term.state`.
4. At `SETUP_LIMIT_MS`, continue the start and let the command run. An exit code other than 0 does not end the start: add a problem with the exit code to the record, and keep the text for the agent in `setupNotice`.
5. An `unknown` answer to `term.open` ends the start as a failed start. Add the step `setup` after `nested_engine`, which is a step without work until M2-S10.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-20: the setup command runs with bash in the workspace directory` | `src/controller/lifecycle/setup-command.test.ts` | The command `pwd; echo $BASH_VERSION` in a real process prints the directory of the workspace and a version. |
| `PRJ-21: the exit code reaches the person and the agent` | same | The command `exit 3` gives a problem in the record with the number 3, and `setupNotice` contains it. The start continues. |
| `the setup command runs only at the first start` | same | After a second start, a counter file has one line. A start that continues with `started` opens no second terminal. |
| `the start continues after 15 minutes` | same | The command does not end. After 900 seconds of the test clock the next step starts, and the process still runs. |

**Acceptance**

```sh
bun test src/controller/lifecycle/setup-command.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] The command text comes from the project settings and goes to `bash` as one argument.
- [ ] The step has no effect on the state other than its own fields.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T11 Start the agent with its mark

- Size: medium
- Depends on: M2-S7-T07, M2-S7-T10
- Implements: LFC-14, LFC-15, LFC-16, LFC-42
- Read: docs/specs/workspaces/lifecycle.md sections 4.3, 4.6 and 4.7
- Files: create `src/controller/lifecycle/agent-start.ts`; create `src/controller/lifecycle/agent-start.test.ts`; change `src/controller/lifecycle/start-steps.ts`; change `tests/e2e/start.test.ts`; change the workspace record below `src/shared/records/`

**Goal.** The store shows at each moment if the command that starts the agent went out, and the agent gets its task prompt one time.

**Steps**
1. In `agent-start.ts`, export `type AgentCommands = { first(taskPrompt: string): string[]; resume(): string[]; promptRoute: "argument" | "terminal" }`. A sprint with harness definitions gives this value later. The tests use `src/testing/test-agent.sh` with the prompt as its argument and `--continue`.
2. Export `startAgent(context, commands: AgentCommands): Promise<Outcome<{ started: true }>>`. Read the terminals of the last `hello` answer. If there is an agent terminal, only store `started`.
3. Before the request, store the supervisor instance and the agent-start mark `asked` in one transaction, unless the mark is `started`. If this write fails, do not send the request.
4. Send `term.open` for the terminal `agent` with `requestChange` of the link and a stored operation identifier. The program is `first(taskPrompt)` for the mark `none`, and `resume()` for the mark `started`.
5. After the answer, store `started` (LFC-15). A `failure` and an `unknown` end the start and leave the mark as it is.
6. Write the mark only through `setAgentStartMark(store, workspaceId, mark: "asked" | "started")` of this file. Its type has no `none`, and `asked` after `started` gives a `Bug` (LFC-42).
7. Add the step `agent` as the last one in `makeStartSteps`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-14: the store has asked and the instance before the command` | `src/controller/lifecycle/agent-start.test.ts` | The test ends the controller child at the `term.open` of the agent. The store has `asked`, the supervisor instance and the operation identifier. With the mark `started` before, it stays `started`. |
| `LFC-16: a later start tells the program to continue` | same | With the mark `started`, the arguments of `term.open` are those of `resume()` and do not contain the task prompt. |
| `LFC-42: the mark never goes back to none` | same | A first start, a stopped container, a start that fails and a second start. After each one, the mark is `asked` or `started`. |
| `LFC-14: a mark that the store refuses stops the start` | same | The store refuses the write. The supervisor got no `term.open`. |
| `LFC-15: a full start on a real engine gives started` | `tests/e2e/start.test.ts` | The store has the mark `started` and the state `running`. `/home/agent/test-agent.log` has one line with the task prompt. |

**Acceptance**

```sh
bun test src/controller/lifecycle/agent-start.test.ts
bun test tests/e2e/start.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `agent-start.ts` names no harness.
- [ ] Only `setAgentStartMark` writes the mark after the record was made with `none`.

**Out of scope.** The harness definitions and the agent state (M3-S3). Text that the supervisor types into the terminal (M3-S5).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T12 Continue an interrupted start

- Size: medium
- Depends on: M2-S7-T11
- Implements: LFC-17, LFC-18, LFC-45, LFC-46
- Read: docs/specs/workspaces/lifecycle.md section 4.7
- Files: create `src/controller/lifecycle/interrupted-start.ts`; create `src/controller/lifecycle/interrupted-start.test.ts`; change `src/controller/lifecycle/start.ts`; change the start sequence of the controller of M0-S4; change the workspace record below `src/shared/records/`

**Goal.** A new controller process continues each start that the end of the last one interrupted, without a command and without a new attempt.

**Steps**
1. In `interrupted-start.ts`, export `continueInterruptedStarts(deps): Promise<void>`. The controller calls it one time at its start. It takes each workspace with the stored state `creating`.
2. For each of them, wait until the state of its host is `online`, then run the steps again inside the lock of the workspace. Do not store `creating` a second time and do not write a new attempt number.
3. The step `containers` first reads the main container. If it runs and its supervisor answers, keep it and go to the next step. If it does not run or is absent, make the containers again. A read without an answer goes back to the wait for the host (LFC-45).
4. Store the times of the steps `images` and `audit` in the record, but do an audit again in each continued start: a stored result can be from different containers.
5. When the controller ends by itself with a stop signal, abort the start without `endFailedStart` (LFC-18). A start that a new controller continues has the field `continued: true` in its log lines.
6. A step that fails for a cause other than a host without an answer ends the continued start as a failed start.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-17: a new controller continues a start` | `src/controller/lifecycle/interrupted-start.test.ts` | The store has a workspace in `creating` with the mark `none`. After the start of a controller, the test agent has the task prompt, and the state is `running`. |
| `LFC-18: the end of the controller records no failed start` | same | The test ends the controller child at each step in separate trials and starts a new one. The number of failed starts is 0, and the state never was `error`. |
| `LFC-45: a host without an answer holds the start` | same | The host gives no answer for 5 minutes of the test clock. The state stays `creating`, and nothing failed. Then the host answers, and the start ends with `running`. |
| `LFC-46: a continued start is the same attempt` | same | The attempt number in the record is the same before and after. |

**Acceptance**

```sh
bun test src/controller/lifecycle/interrupted-start.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] One workspace whose continuation fails does not stop the continuation of the others.
- [ ] No timer other than `Clock` waits for the host.

**Out of scope.** The answer that the supervisor gives after a lost answer (T13).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T13 Decide a lost answer of the agent start

- Size: medium
- Depends on: M2-S7-T12
- Implements: LFC-19, LFC-20, LFC-21, LFC-22, LFC-23
- Read: docs/specs/workspaces/lifecycle.md sections 4.6 and 4.7 with table 2
- Files: create `src/controller/lifecycle/lost-answer.ts`; create `src/controller/lifecycle/lost-answer.test.ts`; change `src/controller/lifecycle/agent-start.ts`; change `tests/e2e/start.test.ts`

**Goal.** A start after a lost answer never gives two agents and never leaves a task without an agent.

**Steps**
1. In `lost-answer.ts`, export the pure function `decideAgentStart(input: { mark; storedInstance: string | null; instance: string; agentTerminal: boolean; promptTyped: boolean }): AgentStartDecision` with `type AgentStartDecision = "already_started" | "first" | "resume_then_first" | "resume_then_lost_text"`.
2. The rules, in sequence: an agent terminal gives `already_started`. The mark `none` gives `first`. The mark `asked` with the stored instance gives `first`, but `resume_then_lost_text` if `promptTyped` is `true`. The mark `asked` with a new or an absent stored instance gives `resume_then_first`, or `resume_then_lost_text` if `promptTyped` is `true`. The mark `started` follows the same two values as a new instance.
3. Export `NO_CONVERSATION_LIMIT_MS = 10000`. After `resume()`, watch the agent terminal. An end in this time with an exit code other than 0 means that there is no conversation (LFC-22).
4. For `resume_then_first`, then open the agent terminal with `first(taskPrompt)`, with a new operation identifier that is stored first. For `resume_then_lost_text`, open it with `first(LOST_CONVERSATION_TEXT)` (LFC-23).
5. Export `LOST_CONVERSATION_TEXT`. It tells the agent that its conversation is lost, that it must read the history of its branch with `git log`, and that it can ask a question if the rest of the work is not clear.
6. An exit code of 0, and an end after the limit, start nothing more. A second end of the program in the limit ends the start as a failed start.
7. Let `startAgent` use `decideAgentStart`. Keep the decision in the log line of the start.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-19: an agent terminal means started` | `src/controller/lifecycle/lost-answer.test.ts` | The mark is `asked`, and the test supervisor has an agent terminal. The mark becomes `started`, and no `term.open` went out. The same with the mark `started`. |
| `LFC-20: the stored instance without a terminal gets the task prompt` | same | The first `term.open` has the task prompt. |
| `LFC-21: a new instance first gets the command to continue` | same | The first `term.open` has the arguments of `resume()`. |
| `LFC-22: a program without a conversation then gets the task prompt` | same | The resumed program exits with 1 after 2 seconds. The next `term.open` has the task prompt. An exit after 11 seconds opens nothing. |
| `LFC-23: a typed task prompt is not given again` | same | The same with `promptTyped: true`. The next `term.open` has `LOST_CONVERSATION_TEXT` and not the task prompt. |
| `LFC-22: a real container without a conversation gets the task prompt` | `tests/e2e/start.test.ts` | The test ends the controller child after `asked` and restarts the main container with the engine. A new controller continues. The log of the test agent has `--continue` and then the task prompt. |

**Acceptance**

```sh
bun test src/controller/lifecycle/lost-answer.test.ts
bun test tests/e2e/start.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `decideAgentStart` has a test case for each combination of its inputs that the rules name.
- [ ] An answer of the supervisor that is `unknown` leads to no decision: the start waits or fails.

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T14 Calculate the shown state

- Size: medium
- Depends on: M2-S7-T02
- Implements: LFC-7, LFC-8, LFC-9, LFC-52, LFC-55, ENG-21, ENG-23
- Read: docs/specs/workspaces/lifecycle.md sections 4.4, 4.9 and 4.14; docs/specs/hosts/engine-results.md section 4 "Host checks"
- Files: create `src/shared/shown-state.ts`; create `src/shared/shown-state.test.ts`; create `src/controller/lifecycle/workspace-view.ts`; create `src/controller/lifecycle/workspace-view.test.ts`

**Goal.** One function gives each client the state of a workspace, and a read without an answer never looks like a stop.

**Steps**
1. In `src/shared/shown-state.ts`, export the pure function `shownState(input: ShownStateInput): ShownState`. The input has `stored`, `controlled: boolean`, `main: Outcome<"running" | "stopped" | "absent">`, `mainReadAt: number | null`, `link: "open" | "down"`, `linkCause: string | null` and `networkFault: { cause: string } | null`.
2. The result is `{ state: StoredState | "unreachable"; stored: StoredState; cause: string | null; lastAnswerAt: number | null; adopted: boolean; networkFault: { cause: string } | null }`.
3. `main` with `failure` or `unknown` gives `unreachable` with the text of the cause (LFC-7). For a controlled workspace with the stored state `running` whose main container runs, a link that is down gives `unreachable` (LFC-8).
4. An adopted workspace gives `adopted: true` and the state of its main container: `running` or `stopped`. A link that is down has no effect on it (LFC-52).
5. The network fault is a separate field and never changes `state` (LFC-55).
6. In `workspace-view.ts`, export `readWorkspaceViews(deps): WorkspaceView[]`. It joins the record, the last container list of the host with its time, and the link. Each client uses this function.
7. A container list that is `unknown` makes `main` of each workspace of this host `unknown` and keeps `mainReadAt` of the last answer. It writes nothing to the store (ENG-21).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-7 ENG-23: a list that is not known gives unreachable` | `src/controller/lifecycle/workspace-view.test.ts` | Two workspaces are `running`. The engine gives not known for the list. The two views have `unreachable`, and none has `stopped`. |
| `ENG-21: a list that is not known changes no stored state` | same | The store file has the same two records before and after the host check. |
| `LFC-8: a link that is down gives unreachable` | `src/shared/shown-state.test.ts` | A controlled workspace with a container that runs and a link that is down. |
| `LFC-9: unreachable has the stored state, the cause and the time` | same | The result has `stored`, a `cause` that is not empty, and the time of the last answer. |
| `LFC-52: an adopted workspace shows its container` | same | A container that runs gives `running` and `adopted: true` without a link. A read without an answer gives `unreachable`. |
| `LFC-55: a network fault is separate` | same | The state is `running`, and `networkFault` has the cause. |

**Acceptance**

```sh
bun test src/controller/lifecycle/workspace-view.test.ts src/shared/shown-state.test.ts
bun run check
```

Expected: each test of the table passes with `0 fail`; `bun run check` exits with 0.

**Done when**
- [ ] `shownState` has a table test over all stored states and the three kinds of `main`.
- [ ] No other code compares a stored state with a container state for a client.

**Out of scope.** The texts, signs and colors (M3-S2 and M4-S2).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

### M2-S7-T15 Set the archived mark and show the start

- Size: medium
- Depends on: M2-S7-T13, M2-S7-T14
- Implements: LFC-54, LFC-56, LFC-57
- Read: docs/specs/workspaces/lifecycle.md sections 4.10 and 4.14; docs/build/conventions.md section 8
- Files: create `src/controller/lifecycle/marks.ts`; create `src/controller/lifecycle/marks.test.ts`; create `scripts/dev/demo-m2-s7.ts`; change the report of the gate below `src/controller/network-access/`

**Goal.** The two marks of a workspace change nothing in its stored state, and one script shows the deliveries of the sprint.

**Steps**
1. In `marks.ts`, export `setNetworkFault(store, workspaceId, fault: { cause: string } | null)`. Connect it to the report of the gate of M2-S4 for a workspace without a route. It never writes the stored state (LFC-54).
2. Export `archiveWorkspace(deps, workspaceId): Promise<Outcome<{ archived: true; stopped: Outcome<true> }>>`. It sets the mark first. If the host is not `online`, it sends no engine command and keeps the stored state (LFC-57). Else it calls `stopContainers` of `src/controller/lifecycle/stop-containers.ts` with T7 and T9.
3. Export `unarchiveWorkspace(store, workspaceId)`. It removes only the mark and sends no engine command (LFC-56).
4. Create `scripts/dev/demo-m2-s7.ts` with a temporary `MINDHEAD_HOME`, a local git repository as the project and `src/testing/test-agent.sh` as the agent. Step 1 makes a workspace and prints each stored state with its time.
5. Step 2 prints the branch and the last commit in `/workspace`. Step 3 prints the log of the test agent with one task prompt. Step 4 ends a controller child during a second start, starts a new one, and prints `running` and the attempt number.
6. Step 5 starts a workspace with an image whose main program exits, and prints the state `error` and the explanation. Step 6 archives the first workspace, prints `stopped`, and removes the mark.
7. Print `STEP <n> OK: <text>` for each step and `M2-S7 DEMO PASSED` at the end. Remove all engine objects in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `LFC-54: a network fault keeps the state running` | `src/controller/lifecycle/marks.test.ts` | The gate report says that there is no route. The stored state is `running`, and the fault with its cause is in the store. A gate that answers removes the fault. |
| `LFC-56: the removal of the mark starts nothing` | same | The state is `stopped`, and the engine got no command. |
| `LFC-57: an archive on a host without an answer sets only the mark` | same | The mark is set, and the stored state is still `running`. |

**Acceptance**

```sh
bun test src/controller/lifecycle/marks.test.ts
bun scripts/dev/demo-m2-s7.ts
bun run trace M2-S7
bun run check
```

Expected: each test of the table passes with `0 fail`; six lines `STEP <n> OK` and the last line `M2-S7 DEMO PASSED`; the trace prints `0 requirements without a test`; `bun run check` exits with 0.

**Done when**
- [ ] The archived mark is a field of its own and not a value of the stored state.
- [ ] The demonstration leaves no container, volume or network.

**Out of scope.** The stop of an archived workspace when its host answers again (M2-S8).

**Common mistakes.** An earlier sprint made some files that this card names. If a name is different there, find it with `grep -rn '^export' src/controller src/supervisor src/shared src/testing`, use it, and do not make a second one.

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
