# M3-S9 Git flow and publication

Milestone: M3 agent
Sprint: M3-S9
Depends on: M3-S8
Requirements: CMP 3; CLI 29; TST 15-16; GIT 10-16, 25-26, 28-40, 47-49, 54
Specifications: docs/specs/controller/components.md, docs/specs/interfaces/command-line.md, docs/specs/quality/testing.md, docs/specs/workspaces/git-flow.md
Tasks: 14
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

- D1: The controller fetches from a workspace without the run of a hook or a setting from the agent (M3-S9-T01, M3-S9-T03).
- D2: Git credentials stay on the machine of the person (M3-S9-T04, M3-S9-T05).
- D3: With the publication setting `ask`, a push occurs only after a person approves it, and the approval covers only the commit and the branch of the request (M3-S9-T08, M3-S9-T09, M3-S9-T10, M3-S9-T11).
- D4: The push goes from the mirror to the origin (M3-S9-T02), and its result is a fact also after a lost answer (M3-S9-T06, M3-S9-T07).
- D5: `mindhead` publishes, shows and answers a publication request, and copies a branch to a repository of the person (M3-S9-T12, M3-S9-T13).

## Tasks

### M3-S9-T01 Copy commits from a workspace into the mirror

- Size: medium
- Depends on: none
- Implements: GIT-25
- Read: docs/specs/workspaces/git-flow.md sections 4.1, 4.2 and 4.4
- Files: create `src/controller/git-flow/fetch-workspace.ts`; create `tests/e2e/git-flow.test.ts`; create `src/controller/git-flow/fetch-workspace.test.ts`

**Goal.** The controller gets the commits of a workspace branch into the mirror and reads the commit identifier there.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the git runner for the mirror with its clean environment, object checks and three results (M1-S5, `src/controller/git-flow/`); the engine command with standard input and output (M1-S1, `src/controller/engine-results/`).
2. Export `fetchWorkspaceHead(workspaceId): Promise<Outcome<{ commit: string }, "no_branch" | "bad_object" | "git_failed">>`.
3. Start `git upload-pack /workspace` in the main container through `<engine> exec -i` with the user 59000, and connect it to `git fetch` of the mirror through an `ext::` transport that only this one git process may use: `GIT_ALLOW_PROTOCOL=ext` in its environment. Use the engine command of the transport as one argument list, quoted by one function with its own test.
4. Fetch only `+refs/heads/mindhead/<workspace name>:refs/mindhead/<workspace identifier>/incoming`, with `--no-tags`, `--no-write-fetch-head`, `--no-recurse-submodules` and the object check of GIT-6.
5. Read the commit with `git rev-parse` in the mirror (GIT-25). Then set `refs/mindhead/<workspace identifier>/head` with `git update-ref` to this commit and delete `incoming`.
6. Do not use a commit identifier from an answer of the supervisor. If the supervisor reported a different one, write a log line and use the mirror.
7. An absent branch gives `no_branch`. A refused object gives `bad_object`, and `head` stays. A broken connection gives `unknown`; then compare the mirror with the workspace before a repeat.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-25: the commit comes from the mirror` | `tests/e2e/git-flow.test.ts` | Let the scripted agent make a commit. `fetchWorkspaceHead` returns the identifier that `git -C <mirror> rev-parse refs/mindhead/<id>/head` prints, and its parent is the base commit. |
| `GIT-25: a false report of the supervisor has no effect` | `src/controller/git-flow/fetch-workspace.test.ts` | A test supervisor reports 40 zeros as its head. The result has the commit of the mirror. |
| `GIT-25: an incorrect object changes no git reference` | same | A repository with a tree that has an entry `.git` gives `bad_object`, and `head` is the same as before. |

**Acceptance**

```sh
bun test src/controller/git-flow/fetch-workspace.test.ts
bun test tests/e2e/git-flow.test.ts
bun run check
```

Expected: the 2 tests of the table pass, with `0 fail`; the test of the table passes on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The mirror gets no reference outside `refs/mindhead/<workspace identifier>/`.
- [ ] No checkout and no working tree exist on the machine of the person.

**Common mistakes.** Do not permit the `ext` protocol in a git process that reads an address from a repository.

### M3-S9-T02 Push one commit from the mirror to the origin

- Size: medium
- Depends on: M3-S9-T01
- Implements: CMP-3, GIT-37
- Read: docs/specs/workspaces/git-flow.md sections 4.4 and 4.8
- Files: create `src/controller/git-flow/push.ts`; create `src/controller/git-flow/publish.ts`; create `src/server/calls/publish.ts`; create `tests/e2e/publish.test.ts`; create `src/controller/git-flow/publish.test.ts`

**Goal.** A person publishes the branch of a workspace, and the push goes from the mirror to a branch of the origin that is not a main branch.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the refresh of the mirror and the default branch of the origin (M1-S5, `src/controller/git-flow/`); the project record (M1-S5, `src/controller/projects/`); the published branch record (M0-S3, `src/shared/records/`).
2. Export `pushCommit(project, commit, branch, expected: string | null): Promise<Outcome<true, "rejected" | "refused_by_origin" | "auth">>`. It runs `git push --porcelain --no-verify <origin> <commit>:refs/heads/<branch>` in the mirror, without `--force`. The commit is the full identifier.
3. The origin is the source address. For a directory with its own remote, it is the address of this remote. For a directory without a remote, it is the directory: the push makes a branch in it, and a checked-out branch there is refused.
4. Export `checkTargetBranch(project, branch): Promise<Outcome<true, "main_branch" | "bad_name">>`. Refuse the main branch of the project and the default branch of the origin (GIT-37). Compare full reference names. If the default branch is not known, ask the origin; if it stays not known, refuse.
5. Export `publishAsPerson(workspaceId, commit, options)`. It calls `fetchWorkspaceHead`, compares with `commit`, checks the branch (default `mindhead/<workspace name>`), pushes through `runOperation`, and stores the published branch record.
6. Add the call `workspace.publish` with the parameters `id`, `commit`, `branch`, `title`, `body`, `pr` and `replaces` to `src/server/calls/publish.ts`. In this sprint, `pr: true` returns `prError` with the cause that no git host interface is available for the origin.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-3: a publication goes from the mirror to the origin` | `tests/e2e/publish.test.ts` | With a bare repository as the origin, publish the commit of an agent. The origin has `mindhead/<workspace name>` with this commit, and the recorded git process of the push has the mirror as its repository. |
| `GIT-37: the main branch and the default branch are refused` | `src/controller/git-flow/publish.test.ts` | The main branch is `next` and the default branch is `main`. A publication to each gives `main_branch`, also as `refs/heads/main`, and the origin is the same. |
| `CMP-3: a refusal of the origin is a failure` | same | An origin with a `pre-receive` hook that refuses gives `refused_by_origin` with its text as `OutsideText`. |

**Acceptance**

```sh
bun test src/controller/git-flow/publish.test.ts
bun test tests/e2e/publish.test.ts
bun run check
```

Expected: the 2 tests of the table pass, with `0 fail`; the test of the table passes on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The references below `refs/mindhead/` are never in a push.
- [ ] The word `--force` is not in `push.ts`.

**Out of scope.** The approval of an agent request (M3-S9-T08). A branch that another source made and force (M3-S9-T11). The pull request (M3-S10).

### M3-S9-T03 Show that no program of the agent runs

- Size: medium
- Depends on: M3-S9-T02
- Implements: TST-15
- Read: docs/specs/workspaces/git-flow.md section 4.5; docs/specs/quality/testing.md section 4 "What the lifecycle tests prove"
- Files: change `src/controller/git-flow/fetch-workspace.ts`; create `src/testing/marker-programs.ts`; create `tests/e2e/hostile-repository.test.ts`; create `src/testing/marker-programs.test.ts`

**Goal.** A lifecycle test shows that hooks, settings, filters and attributes of the agent start nothing on the machine of the person during a copy and a publication.

**Steps**
1. In `marker-programs.ts`, export `hostileCommands(marker: string): string[]`: command lines for the scripted harness that add each program below. Each program would create a file with the path `marker`.
2. Hooks in `.git/hooks`: `pre-push`, `post-update`, `pre-receive`, `reference-transaction`, `post-checkout`, `pre-upload-pack`. Also `core.hooksPath` to a directory in the working tree.
3. Settings in `.git/config`: `core.fsmonitor`, `core.sshCommand`, `core.gitProxy`, `core.pager`, `credential.helper`, `uploadpack.packObjectsHook`, `remote.origin.uploadpack`, `diff.external`, `gpg.program`, `url.<x>.insteadOf` and `include.path`.
4. Attributes in `.gitattributes` with a filter `clean`, `smudge` and `process`, a `textconv` and a merge driver, and a `.gitmodules` with the address `ext::sh -c "touch <marker>"`.
5. Use two paths for the marker: one that exists on the machine of the person only, and one in the workspace. The second one can appear, because a program of the agent may run in its own workspace.
6. If a marker appears on the machine, correct `fetch-workspace.ts` or `push.ts` so that git does not read this setting. Do not remove a line from `hostileCommands`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-15: no program from the repository runs on the controller machine` | `tests/e2e/hostile-repository.test.ts` | The scripted agent runs `hostileCommands`, commits and ends its turn. Then copy the commits, publish, and make a diff. The origin has the commit, and the marker file is absent on the machine of the person. |
| `TST-15: a hook of the person does not run` | same | With a global `core.hooksPath` of the test user whose `pre-push` makes a marker, the publication succeeds and the marker is absent. |
| `TST-15: the hostile commands operate in a usual git` | `src/testing/marker-programs.test.ts` | In a temporary repository, a usual `git push` and `git diff` make the marker file. This shows that the test can fail. |

**Acceptance**

```sh
bun test src/testing/marker-programs.test.ts
bun test tests/e2e/hostile-repository.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] Each program of `hostileCommands` has a name in the output of a failed test.
- [ ] The mirror has the same configuration file after the test as before.

### M3-S9-T04 Give a git login only to one process

- Size: medium
- Depends on: M3-S9-T02
- Implements: GIT-10, GIT-11, GIT-12, GIT-14
- Read: docs/specs/workspaces/git-flow.md section 4.6; docs/specs/agents/logins.md, LGN-13 and LGN-16
- Files: create `src/controller/git-flow/git-credentials.ts`; create `src/testing/git-http-server.ts`; change `src/server/calls/login.ts`; change `src/cli/commands/login.ts`; create `tests/e2e/git-credentials.test.ts`; create `src/controller/git-flow/git-credentials.test.ts`

**Goal.** The controller uses a stored token for a git address without a trace in arguments, files, hosts or workspaces.

**Steps**
1. `git-http-server.ts` serves bare repositories with `git http-backend` through `Bun.serve` on `127.0.0.1`. It wants basic authentication with one user name and one token, records each request with and without a login, and has the modes `ok`, `hang-after-push`, `redirect:<url>` and `refuse`.
2. Add the call `git.login` with `url`, `token` and `user`. Store the login with the host and the port of the address and the group `git`. `mindhead login <address>` asks for the token without a display.
3. Export `gitCredentialEnvironment(url: string): Promise<Outcome<Record<string, string>, "insecure" | "unreadable">>`. If there is a login for this host, it returns `GIT_CONFIG_COUNT` with two entries: an empty `credential.helper`, and `credential.<scheme>://<host>.helper` with an inline shell function that prints the user name and the token from two other environment variables.
4. The two variables are only in the environment of this one git process (GIT-12). Do not write a file and do not put the token into the address.
5. An `http` address with a login gives `insecure`, except for `127.0.0.1`, `::1` and `localhost` (GIT-14). Start no git process then.
6. Use it in the refresh, the first copy and the push. All three run on the machine of the person (GIT-10). No function for a host or a workspace takes a git login (GIT-11), except `sendLogins` for a login that the person shared.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-10 GIT-11: no host and no workspace gets the login` | `tests/e2e/git-credentials.test.ts` | Do a start, a refresh and a publication with a login. Search the volumes, `podman inspect` and the environments of all containers for the token. It is absent. |
| `GIT-12: the login is in no argument and no file` | `src/controller/git-flow/git-credentials.test.ts` | A wrapper of `git` records its arguments and those of its children during a push. The token is absent there and in all files of `MINDHEAD_HOME` except the login file. |
| `GIT-14: a connection without encryption gets no login` | same | An `http` address of `git.example` with a login gives `insecure`, and no process starts. The loopback server gets the login. |

**Acceptance**

```sh
bun test src/controller/git-flow/git-credentials.test.ts
bun test tests/e2e/git-credentials.test.ts
bun run check
```

Expected: the 2 tests of the table pass, with `0 fail`; the test of the table passes on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The error text of git goes through one function that removes a text that is equal to the token.
- [ ] The stand-in makes a random token at each start.

**Out of scope.** Pull requests and issues of a git host: the stand-in `git-host-server` of M3-S10 extends `git-http-server.ts`.

### M3-S9-T05 Protect a login from redirects and fall back

- Size: medium
- Depends on: M3-S9-T04
- Implements: GIT-13, GIT-15, GIT-16
- Read: docs/specs/workspaces/git-flow.md section 4.6
- Files: change `src/controller/git-flow/git-credentials.ts`; create `src/controller/git-flow/origin-command.ts`; create `src/controller/git-flow/origin-command.test.ts`

**Goal.** A login goes only to its own git host, and a refused login leads to the git configuration of the person and then to a clear message.

**Steps**
1. Export `runOriginCommand(project, args: string[], limits): Promise<Outcome<GitOutput, "auth" | "rejected" | "git_failed">>`. All git commands with the origin use it.
2. Set `http.followRedirects=false` for the first request. If the answer is a redirect to a different host, scheme or port, stop with `failure("rejected", ...)` that names the two hosts. Do not follow it, also not without the login (GIT-13).
3. Let the helper of `git-credentials.ts` read the host that git asks for. It prints the login only if the scheme, the host and the port are those of the login.
4. If the git host refuses the login, or if there is no login, run the command one more time with the git configuration of the person (GIT-15): no `GIT_CONFIG_GLOBAL` override for `credential.*`, `url.*`, `http.*` and `core.sshCommand`, but still without hooks (`core.hooksPath=/dev/null`).
5. For both tries, set `GIT_TERMINAL_PROMPT=0` and an `SSH_ASKPASS` that fails, so that git asks nothing.
6. If the second try is also refused, give `failure("auth", ...)` with the name of the git host and the command `mindhead login <address>` (GIT-16). A result that is not known in the first try starts no second one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-13: a redirect to a second server does not get the login` | `src/controller/git-flow/origin-command.test.ts` | The first `git-http-server` answers with a redirect to a second one. The second server has no request with a login, and the result names the two hosts. |
| `GIT-15: the git configuration of the person is the second try` | same | Mindhead has a wrong token, and the global git configuration of the test has a helper with the correct one. The refresh succeeds. |
| `GIT-16: the message names the host and the command` | same | Without the second login, the message has the host and `mindhead login http://127.0.0.1:<port>`. |
| `GIT-15: a timeout starts no second try` | same | In the mode `hang-after-push`, the server gets one push and the result is `unknown`. |

**Acceptance**

```sh
bun test src/controller/git-flow/origin-command.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] Only `origin-command.ts` starts a git process with an address of the origin.
- [ ] No request log of the second server contains an authorization header.

### M3-S9-T06 Stop a git transfer without progress

- Size: small
- Depends on: M3-S9-T05
- Implements: GIT-28
- Read: docs/specs/hosts/transport.md, the requirement TRN-22
- Files: create `src/controller/git-flow/progress-limit.ts`; change `src/controller/git-flow/fetch-workspace.ts`; change `src/controller/git-flow/origin-command.ts`; create `src/controller/git-flow/progress-limit.test.ts`

**Goal.** A copy, a refresh or a push that stops to move ends after 3 minutes with a result that is not known.

**Steps**
1. Export `GIT_IDLE_LIMIT_MS = 180_000 // GIT-28` and `watchProgress(process, clock, limitMs): Promise<"ended" | "idle">`.
2. Progress is a new byte on standard output or standard error of the git process, or on the stream between the container and git. Run git with `--progress` so that it writes during a long transfer.
3. Each new byte sets the timer again. A transfer that continues has no total limit.
4. At the limit, end the git process and its children with `SIGTERM`, and with `SIGKILL` after 5 seconds. End also the engine command and the program in the container.
5. Return `unknown("timeout", ...)` with the operation and the time. The references of the mirror stay the same, because the `update-ref` is the last step.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-28: a copy from a workspace without progress ends after 3 minutes` | `src/controller/git-flow/progress-limit.test.ts` | A fake `upload-pack` sends one packet and then nothing. After `advance(180_000)` the result is `unknown` `timeout`, no process is left, and the mirror is the same. |
| `GIT-28: a refresh without progress ends after 3 minutes` | same | A `git-http-server` that stops in the middle of an answer gives the same result. |
| `GIT-28: a slow transfer with progress continues` | same | A source that sends one byte each 60 seconds of the test clock is not stopped after 10 minutes. |

**Acceptance**

```sh
bun test src/controller/git-flow/progress-limit.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The two callers use the same function.
- [ ] No test waits for a real minute.

### M3-S9-T07 Find the truth after an unknown git result

- Size: medium
- Depends on: M3-S9-T06
- Implements: GIT-29, GIT-30
- Read: docs/specs/workspaces/git-flow.md section 4.7 with table 2
- Files: create `src/controller/git-flow/verify-operation.ts`; change `src/controller/git-flow/publish.ts`; create `src/controller/git-flow/count-commits.ts`; create `src/controller/git-flow/verify-operation.test.ts`

**Goal.** After a lost answer the controller reads the real condition before it repeats, and a number that it cannot calculate is shown as not known.

**Steps**
1. Export `verifyPush(project, commit, branch): Promise<Outcome<"done" | "not_done">>`. It reads the branch at the origin with `git ls-remote`. If the branch leads to the commit, the publication was a success.
2. Export `verifyFetch(workspaceId): Promise<Outcome<"done" | "not_done">>`. It compares the commit in the mirror with the commit that `git ls-remote` gives through the container.
3. In `publish.ts`, call `verifyPush` after an `unknown` push. `done` stores the success. `not_done` permits one more push. `unknown` stores the operation as not known and tells the person to look at the branch. Do no second push then.
4. At the controller start, run the same check for each open publication in the operation record before a new push.
5. Export `countCommits(mirror, from, to): Promise<Outcome<number>>` with `git rev-list --count`. An error gives `failure` or `unknown`, never 0.
6. In the repository status of the clients, `ahead` is a number or the text `not known` with its cause (GIT-30).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-29: a push with a lost answer is found and not repeated` | `src/controller/git-flow/verify-operation.test.ts` | In the mode `hang-after-push`, the server gets the push and closes the connection. The result is `success`, and the server got one push. |
| `GIT-29: an origin that does not answer the check stays not known` | same | If the check also gets no answer, the result is `unknown`, and after a restart of the controller the check comes before any push. |
| `GIT-30: a damaged base reference gives not known and not 0` | same | Write a wrong identifier into `refs/mindhead/<id>/base`. `countCommits` is not `success`, and the status shows `not known`. |

**Acceptance**

```sh
bun test src/controller/git-flow/verify-operation.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] `count-commits.ts` contains no default number.
- [ ] Table 2 of Git flow has one function for the push and one for the copy.

### M3-S9-T08 Record a publication request of an agent

- Size: medium
- Depends on: M3-S9-T07
- Implements: GIT-31, GIT-32, GIT-38, GIT-54
- Read: docs/specs/workspaces/git-flow.md section 4.8
- Files: create `src/controller/git-flow/publication-request.ts`; change `src/controller/git-flow/publish.ts`; create `src/controller/git-flow/publication-request.test.ts`

**Goal.** The publication setting decides what a request of an agent does: it waits for a person, it is refused, or it publishes within the limits.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the publication request record (M0-S3, `src/shared/records/`); the project settings (M1-S5, `src/controller/projects/`); the list of agent requests that the controller accepts from the link (M2-S5, `src/controller/link-messages/`).
2. Export `requestPublication(workspaceId, input: { branch?: string; title?: string; body?: string }, actor)`. The answer is `{ state: "open", requestId, branch }`, `{ state: "published", branch, commit }` or a `failure`.
3. Read the setting at each request. `deny` gives `failure("denied", ...)` and makes no entry for the person (GIT-32). A setting that cannot be read counts as `deny`.
4. The branch of an agent must be below `mindhead/` and pass `checkTargetBranch`, for each value of the setting (GIT-38). Refuse `mindhead/../x` and each name that `git check-ref-format` refuses.
5. For `ask`, call `fetchWorkspaceHead`, store the request with the commit of the mirror, and answer `open`. Do not push (GIT-31). An open request of the same workspace and branch is updated and not made two times.
6. For `allow`, publish at once through the same functions, and store a request with the decision `allowed by the setting` (GIT-54).
7. Accept the link message `agent.publish`. The workspace comes from the link and never from the message. The title and the body are `OutsideText`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-31: with ask nothing goes to the origin` | `src/controller/git-flow/publication-request.test.ts` | A request gives the state `open`, and `git ls-remote` of the origin has no new branch. |
| `GIT-32: with deny the answer is an error and no entry exists` | same | The result is `failure` `denied`, and the store has no open request. |
| `GIT-54: with allow the commit is at the origin at once` | same | The origin has the commit without a decision of a person. Requests for `main`, `next` and `release` are refused. |
| `GIT-38: an agent publishes only below mindhead/` | same | `release`, `mindhead` and `mindhead/../release` are refused with the three settings, and the origin has no change. |

**Acceptance**

```sh
bun test src/controller/git-flow/publication-request.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The three settings use one function for the branch check.
- [ ] `agent.publish` has no field that selects a different workspace.

**Out of scope.** The branch of a task for an orchestrator (M5-S4). Force: an agent cannot use it.

### M3-S9-T09 Decide about a publication request

- Size: medium
- Depends on: M3-S9-T08
- Implements: GIT-33, GIT-34, GIT-35, GIT-36
- Read: docs/specs/workspaces/git-flow.md section 4.8
- Files: create `src/controller/git-flow/decide-request.ts`; create `src/server/calls/inbox.ts`; change `src/server/calls/publish.ts`; create `src/controller/git-flow/decide-request.test.ts`

**Goal.** The approval of a person publishes exactly the commit and the branch that the person saw, and nobody else can approve.

**Steps**
1. Export `readRequestView(requestId): Promise<Outcome<RequestView>>`. It has the commits since the base, the changed files with their sizes, the branch, the title, the body and `dirty`. If one of the first four is not known, the view is `unknown`, and no approval is possible (GIT-33).
2. Export `decideRequest(requestId, { commit, approve, reason? }, actor)`. The parameter `commit` is the commit that the client showed.
3. Refuse an actor that is not a person with `failure("not_a_person", ...)` (GIT-36). The kind of the actor comes from the connection: a call with the server token is a person, a message of a link is an agent, a timer is an automatic operation.
4. For an approval, call `fetchWorkspaceHead` first. If the workspace has a different commit, or `commit` is not the commit of the request, update the request to the newest commit and give `failure("newer_commit", ...)` (GIT-35). Publish nothing. If the workspace does not answer, compare with the request and continue, because the approved commit is in the mirror.
5. Push the commit identifier of the request to the branch of the request (GIT-34). Store the decision with the actor and the time before the push. After a restart, an approved request without a result continues with `verifyPush`.
6. A refusal stores the reason. Each decision answers the agent through the open request state.
7. Add the call `inbox.publish` with `id`, `commit`, `approve` and `reason` to `src/server/calls/inbox.ts`, and the open requests to the state object "Inbox entry".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-33: the view has the commits, the files, the branch and the title` | `src/controller/git-flow/decide-request.test.ts` | For two commits and three files, the view has all of them. With a damaged base reference the view is `unknown`, and an approval is refused. |
| `GIT-34 GIT-35: an old approval publishes nothing and shows the new commit` | same | Make a new commit after the request and approve the old one. The origin is the same, the result is `newer_commit`, and the request has the new commit. An approval of the new one publishes exactly this commit. |
| `GIT-36: only a person can approve` | same | The actors agent, orchestrator, automatic operation and an absent kind get `not_a_person`, and the request stays open. |

**Acceptance**

```sh
bun test src/controller/git-flow/decide-request.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] `decideRequest` never pushes a branch name in the place of a commit identifier.
- [ ] A second approval of the same request has no second effect.

### M3-S9-T10 Let an agent ask for a publication

- Size: medium
- Depends on: M3-S9-T09
- Implements: TST-16
- Read: docs/specs/interfaces/agent-command.md, the requirement AGC-34; docs/specs/interfaces/link-messages.md section 4 "Agent requests"
- Files: create `src/agentcmd/commands/publish.ts`; change `src/agentcmd/main.ts`; change `src/supervisor/agent-requests.ts`; create `tests/e2e/publish-approval.test.ts`

**Goal.** The command `mindhead publish` in a workspace makes the request, and a lifecycle test shows the full path from the agent to the origin.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the entry of the agent command and its Unix socket (M2-S5 and M3-S3, `src/agentcmd/` and `src/supervisor/`); requests from the supervisor to the controller (M2-S5).
2. Add `mindhead publish [--title t] [--body b]` to the agent command. It sends the request through the socket `/run/mindhead/guest.sock` to the supervisor.
3. The supervisor sends `agent.publish` with an operation identifier and the time limit of 600 seconds. A repeat with the same identifier makes no second request.
4. Print for `open`: `Branch <branch>: the request is open. A person must approve it.` and exit with 0. Print for `published` the branch and the commit. Print a refusal with its cause on standard error and exit with 1.
5. Without an answer, print that the result is not known and exit with 2.
6. Do not wait for the decision. Do not add a command to approve: the agent command refuses `approve` as an unknown command.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-16: an agent publishes only after a person approves` | `tests/e2e/publish-approval.test.ts` | The scripted agent makes a commit and runs `mindhead publish --title T`. The origin has no branch. `inbox.publish` with the approval of a person follows. The origin then has `mindhead/<workspace name>` with the commit. |
| `TST-16: a commit after the request needs a new approval` | same | A second prompt makes one more commit before the approval. The approval is refused, and the origin has no branch. |
| `TST-16: the agent cannot approve by itself` | same | `mindhead approve <id>` and a raw message `inbox.publish` on the socket get an error, and the origin is the same. |

**Acceptance**

```sh
bun test tests/e2e/publish-approval.test.ts
bun run check
```

Expected: the 3 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The agent command prints no address of the origin with a credential.
- [ ] The request has no parameter for the workspace.

**Out of scope.** The other agent commands (M5-S1) and `publish <task>` (M5-S4). They extend this file.

### M3-S9-T11 Ask before a foreign branch and replace it safely

- Size: medium
- Depends on: M3-S9-T09
- Implements: GIT-39, GIT-40
- Read: docs/specs/workspaces/git-flow.md section 4.8
- Files: create `src/controller/git-flow/target-branch.ts`; change `src/controller/git-flow/push.ts`; change `src/controller/git-flow/publish.ts`; create `src/controller/git-flow/target-branch.test.ts`

**Goal.** Mindhead never writes to a branch of another source without a question, and force never removes a commit that the person did not see.

**Steps**
1. Export `examineTarget(project, workspaceId, branch): Promise<Outcome<{ exists: boolean; commit?: string; madeByMindhead: boolean; missing: Commit[] | "not known" }>>`. It reads the branch at the origin and compares it with the published branch record.
2. If the branch exists and the record of this workspace does not have it, or its commit is not the commit of the record, the source is different. Give `failure("foreign_branch", ...)` with the commit at the origin (GIT-39).
3. The person confirms with the parameter `replaces`: the commit that the client showed. Without it nothing is pushed. A request of an agent for such a branch stays open and shows the question to the person, also with the setting `allow`.
4. If the commits of the workspace contain the commit at the origin, a usual push is sufficient after the confirmation.
5. Else the push uses `--force-with-lease=refs/heads/<branch>:<replaces>` (GIT-40). Never use `--force` and never a lease without an expected commit.
6. A refused lease gives `failure("branch_moved", ...)` with the new commit at the origin. Repeat nothing.
7. Only a person can use `replaces`. `requestPublication` has no such parameter.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-39: a branch of another tool gives a question` | `src/controller/git-flow/target-branch.test.ts` | Make `mindhead/x` at the origin with git. A publication of the workspace `x` gives `foreign_branch`, and the origin is the same. With `replaces` and a usual push it succeeds. |
| `GIT-40: a commit that the person did not see stays` | same | Read the target, then add a commit to the branch at the origin, then publish with force and the old `replaces`. The result is `branch_moved`, and the new commit is still there. |
| `GIT-40: force replaces the commit that the person saw` | same | With the present commit in `replaces`, the branch leads to the new commit. |
| `GIT-39: an unknown branch state is not absent` | same | If the origin does not answer, the result is `unknown`, and no push starts. |

**Acceptance**

```sh
bun test src/controller/git-flow/target-branch.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] `--force` alone is in no file below `src/`.
- [ ] The published branch record changes only after a success.

### M3-S9-T12 Publish and answer requests from the command line

- Size: medium
- Depends on: M3-S9-T10, M3-S9-T11
- Implements: GIT-26, CLI-29
- Read: docs/specs/interfaces/command-line.md section 4 table 5 and "Confirmation and force"
- Files: create `src/cli/commands/publish.ts`; create `src/cli/commands/inbox.ts`; create `tests/e2e/cli-publish.test.ts`; create `src/cli/commands/inbox.test.ts`

**Goal.** A person publishes a branch, sees each open request with its contents, and approves or refuses it.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the output, the exit codes and the quote of text from outside (M3-S2, `src/cli/`).
2. `mindhead publish <workspace> [--title] [--body] [--branch] [--no-pr] [--force]` reads the repository status, prints the commits, the files and the branch, and sends `workspace.publish` with the commit that it printed.
3. If the working tree has changes without a commit, print: `<n> files have changes that are not in a commit. They are not published.` (GIT-26). If the status is not known, print that. The call `workspace.publish` and the request view have the same fact in `dirty`.
4. For `foreign_branch`, print the commits at the origin and ask. With `--force`, print them also and send `replaces` with the shown commit. Without a terminal, end with the code 3 after a confirmation request.
5. `mindhead inbox` lists the open publication requests with their identifiers. `mindhead approve <entry>` prints the commits, the files, the branch and the title, asks, and sends the commit that it printed. `mindhead refuse <entry> [--reason]` sends the refusal.
6. For `newer_commit`, print the new contents and ask again. Do not approve by itself.
7. Print the push and the pull request as two lines. Without a git host interface, the second line tells the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-29: publish without a pull request puts the branch at the origin` | `tests/e2e/cli-publish.test.ts` | `publish <workspace> --no-pr` ends with the code 0. The origin has the branch, and the output has no line about a pull request. |
| `GIT-26: a change without a commit is told with each publication` | same | Change a file without a commit. The outputs of `publish`, of `approve` and of `inbox` tell the number of files. |
| `CLI-29: approve sends only the contents that it printed` | `src/cli/commands/inbox.test.ts` | The recorded call has the printed commit. If the server answers `newer_commit`, the command prints the new commits and sends nothing without an answer. |

**Acceptance**

```sh
bun test src/cli/commands/inbox.test.ts
bun test tests/e2e/cli-publish.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The title and the body of an agent are printed as a quote without control characters.
- [ ] `approve` has no option that omits the output of the contents.

**Out of scope.** The other entries of the needs list and their decisions (M4-S4 and M5-S3). They extend `inbox.ts`.

### M3-S9-T13 Copy a branch to a repository of the person

- Size: medium
- Depends on: M3-S9-T12
- Implements: GIT-47, GIT-48, GIT-49, CLI-29, GIT-26
- Read: docs/specs/workspaces/git-flow.md section 4.9
- Files: create `src/controller/git-flow/pull.ts`; create `src/cli/commands/pull.ts`; change `src/server/calls/publish.ts`; create `src/controller/git-flow/pull.test.ts`; create `tests/e2e/cli-pull.test.ts`

**Goal.** `mindhead pull` gives the person the commits of an agent as a branch in a local repository and changes nothing else there.

**Steps**
1. Export `pullToDirectory(workspaceId, folder, everything): Promise<Outcome<{ branches: { name: string; head: string }[]; leftOut: boolean }, PullReason>>`. `PullReason` is `not_a_repository`, `branch_in_use`, `has_other_commits` or `git_failed`.
2. Call `fetchWorkspaceHead`. Then run `git fetch --no-tags --no-write-fetch-head --no-recurse-submodules <mirror> <commit>:refs/heads/mindhead/<workspace name>` in the directory, without a `+`. Use a clean environment and `core.hooksPath=/dev/null`.
3. Before the fetch, read all worktrees of the directory with `git worktree list --porcelain`. If one uses the branch, give `branch_in_use` with its path (GIT-49).
4. If the branch has commits that the workspace does not have, git refuses the update. Give `has_other_commits` with their number, or `not known` (GIT-48).
5. The command changes one branch: no other reference, no index, no file, no setting (GIT-47). With `everything`, it copies the other branches of the workspace to `mindhead/<workspace name>/<branch>`, each with the same rules.
6. Add the call `workspace.pull` with `id`, `folder` and `everything`. `leftOut` is true if the working tree has changes without a commit.
7. `mindhead pull <workspace> [--into directory] [--all]` uses the repository of the present directory without `--into`. It prints the branch, its commit, the command `git switch <branch>` and the text of GIT-26.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-47: a pull changes one branch and nothing else` | `src/controller/git-flow/pull.test.ts` | The checksums of all files, of the index and of the configuration are the same, and `git for-each-ref` has one new line. |
| `GIT-48: a commit of the person on the branch stays` | same | Add a commit to the branch in the directory and pull again. The result is `has_other_commits`, and the commit is there. |
| `GIT-49: a branch in use is refused` | same | With a checkout of the branch in the directory, and then in a second worktree, the result is `branch_in_use` and names the path. |
| `CLI-29 GIT-26: pull gives the branch and does not change the origin` | `tests/e2e/cli-pull.test.ts` | `pull --into <directory>` makes the branch, the origin has no new reference, and the output tells about a change without a commit. |

**Acceptance**

```sh
bun test src/controller/git-flow/pull.test.ts
bun test tests/e2e/cli-pull.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; the test of the table passes on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The directory is a parameter of a person. No request of an agent reaches this function.
- [ ] The working tree of the directory is never read.

**Out of scope.** The work without a commit in the branch of `--all`: it needs the snapshot of M3-S11, and until then the output tells that it is left out.

### M3-S9-T14 Show the git flow in one script

- Size: small
- Depends on: M3-S9-T12, M3-S9-T13
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m3-s9.ts`; create `scripts/dev/demo-m3-s9.test.ts`

**Goal.** One script shows the way of a commit from the agent to the origin with the `mindhead` command.

**Steps**
1. Make a temporary `MINDHEAD_HOME`, a bare repository as the origin, and a project with the publication setting `ask`.
2. Step 1: start a workspace with the scripted harness and the prompt `$ echo hi > hi.txt && git add hi.txt && git commit -m hi`, then `$ mindhead publish --title hi`. Print the open request with `mindhead inbox` and the unchanged log of the origin.
3. Step 2: run `mindhead approve <entry>` and print the log of the origin.
4. Step 3: send a second prompt that makes a commit and asks again, then one more commit. Show that the approval of the old contents is refused.
5. Step 4: set `deny` and show the error in the terminal of the agent. Set `allow` and show the commit at the origin.
6. Step 5: run `mindhead pull --into` a second repository and print its branches. Step 6: start an agent with the `hostileCommands` of `src/testing/marker-programs.ts`, publish, and show that no marker file exists.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the demonstration uses only local repositories` | `scripts/dev/demo-m3-s9.test.ts` | Read the script as text: it has no address other than a path of its temporary directory. |

**Acceptance**

```sh
bun test scripts/dev/demo-m3-s9.test.ts
bun scripts/dev/demo-m3-s9.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; six lines `STEP <n> OK` and the last line `M3-S9 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script leaves no container, volume or network of its controller.
- [ ] The script exits with 1 at the first step that fails.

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
