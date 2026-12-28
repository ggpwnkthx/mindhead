# M3-S10 Pull requests, large files and checkpoints

Milestone: M3 agent
Sprint: M3-S10
Depends on: M3-S9
Requirements: CLI 25-26, 28; GIT 41-46, 50, 55-65; SNP 31-37, 42-44, 67-68
Specifications: docs/specs/interfaces/command-line.md, docs/specs/workspaces/git-flow.md, docs/specs/workspaces/snapshot.md
Tasks: 15
New dependencies: none

## Goal

A publication can open a pull request on the git host of the first complete case, and a person can start an agent on an issue.
A workspace gets its large files and submodules before the agent starts, or a clear list of what is absent.
The supervisor makes a checkpoint before and after each turn, and a person can go back to one without the loss of a file.

## Prerequisites

M3-S9 is done. The base image has `git-lfs` (table 2 of `docs/specs/hosts/images.md`).

```sh
bun run check
bun scripts/dev/demo-m3-s9.ts
```

Expected: exit code 0; the last line is `M3-S9 DEMO PASSED`.

## Deliveries

- D1: The controller opens and reads a pull request on the git host of the first complete case, and the tests use the stand-in `git-host-server` (M3-S10-T01, M3-S10-T02, M3-S10-T03).
- D2: Large files and submodules arrive before the agent starts, from approved addresses only, and absent data is named (M3-S10-T04 to M3-S10-T07).
- D3: A push sends the large files before the commits (M3-S10-T08).
- D4: A checkpoint copies the working tree and the index, and a restore brings them back with an undo point (M3-S10-T09 to M3-S10-T12).
- D5: `mindhead` lists, makes and restores checkpoints, and reads the terminal, the conversation and the changes of an agent (M3-S10-T13, M3-S10-T14, M3-S10-T15).

## Tasks

### M3-S10-T01 Open a pull request after a publication

- Size: medium
- Depends on: none
- Implements: GIT-41, GIT-42
- Read: docs/specs/workspaces/git-flow.md sections 4.7, 4.8 and 4.10
- Files: create `src/testing/git-host-server.ts`; create `src/controller/git-flow/pull-request.ts`; change `src/controller/git-flow/publish.ts`; change `src/cli/commands/publish.ts`; create `src/controller/git-flow/pull-request.test.ts`; create `src/cli/commands/publish-pr.test.ts`

**Goal.** A publication on GitHub ends with one open pull request, and the push and the pull request have separate results.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: `publishAsPerson` (M3-S9, `src/controller/git-flow/publish.ts`); `git-http-server.ts` (M3-S9, `src/testing/`); the stored git login (M3-S9, `src/controller/git-flow/git-credentials.ts`); the pull request record (M0-S3).
2. `git-host-server` extends `git-http-server` with a REST interface in the form of GitHub below `/api/v3`: `GET` and `POST /repos/<o>/<r>/pulls`, `GET /repos/<o>/<r>`, `GET /repos/<o>/<r>/issues`, `GET /repos/<o>/<r>/commits/<sha>/check-runs`, `GET /repos/<o>/<r>/issues/<n>/comments` and `GET /repos/<o>/<r>/pulls/<n>/comments`. For each path a test can select an answer: `ok`, a status, `hang`, or `done-but-hang` (does it and gives no answer).
3. In `pull-request.ts`, export `githubApi(url: string): Found<string>`: `https://api.github.com` for `github.com`, else `<scheme>://<host>/api/v3` if the login of this host has the type GitHub. Send `Authorization: Bearer <token>`, `Accept: application/vnd.github+json` and `X-GitHub-Api-Version: 2022-11-28`. Use a limit of 30 seconds, follow no redirect to a different host, and obey the rules of GIT-13 and GIT-14.
4. Export `findOpenPullRequest(repo, branch): Promise<Outcome<Found<PullRequest>, HostReason>>` with `GET /pulls?state=open&head=<owner>:<branch>`, and `createPullRequest(repo, { title, head, base, body })`.
5. Export `openPullRequest(workspaceId)`. Look for an open pull request first (GIT-41). Create one only if the answer is `found: false`. If the search is not known, create none.
6. After a `POST` without an answer, search one more time. If it is there, this is the result. Run all of it through `runOperation`.
7. `workspace.publish` returns the push result and `pr` or `prError` (GIT-42). A failed pull request never changes the push result. `mindhead publish` prints two lines: the branch with its commit, and the pull request with its address, or the cause with the page `<repository>/pull/new/<branch>`. The exit code is then 1.
8. For a git server without this interface, print the address that the server gave in its answer to the push, if there is one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-41: a lost answer gives one pull request` | `src/controller/git-flow/pull-request.test.ts` | With `done-but-hang` for the `POST`, publish two times. The server has one pull request, and the two results name it. |
| `GIT-41: an unknown search creates nothing` | same | With `hang` for the search, the server gets no `POST`, and `prError` tells that the result is not known. |
| `GIT-42: a refused pull request is separate from the push` | `src/cli/commands/publish-pr.test.ts` | With status 422 for the `POST`, the output has the successful push, the error text as a quote and the address for a pull request. |

**Acceptance**

```sh
bun test src/controller/git-flow/pull-request.test.ts src/cli/commands/publish-pr.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The title and the body of an agent go to the git host only after the approval of M3-S9.
- [ ] No test contacts `github.com`.

**Out of scope.** Other git hosts. They are outside the first complete case.

### M3-S10-T02 Read the state of a pull request in parts

- Size: small
- Depends on: M3-S10-T01
- Implements: GIT-43
- Read: docs/specs/interfaces/server-interface.md section 4, the type `PullRequest`
- Files: change `src/controller/git-flow/pull-request.ts`; change `src/server/calls/publish.ts`; create `src/controller/git-flow/pull-request-state.test.ts`; change `src/cli/commands/publish-pr.test.ts`

**Goal.** The person sees the state, the checks and the comments of a pull request, and each part that the git host refused is shown as not known.

**Steps**
1. Export `readPullRequest(workspaceId): Promise<Outcome<PullRequestView, HostReason>>`. It reads three parts with separate requests: the state (`open`, `closed` or `merged`), the check runs of the head commit, and the comments.
2. Each part has its own `Outcome` and its own time. Give `unknown: Text[]` with the names of the parts `state`, `checks` and `comments` that did not give `success`, each with its cause in the log.
3. `failing` has the check runs with the conclusion `failure`, `timed_out`, `cancelled` or `action_required`. An empty list means "no check failed" only if `checks` is not in `unknown`.
4. Read the pages of check runs and comments up to 100 items each. If there are more, put the part into `unknown` with the cause `incomplete`.
5. Keep the last known value of each part with its time. A failed read does not replace it.
6. Add the call `workspace.pr`. `mindhead publish` and `mindhead status` print `checks: not known (<cause>)` and never `0 failed` for this condition.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-43: refused checks are not known` | `src/controller/git-flow/pull-request-state.test.ts` | With status 403 for the check runs, `unknown` has `checks`, and the state and the comments are there. |
| `GIT-43: the client does not tell that no check failed` | `src/cli/commands/publish-pr.test.ts` | The output has `checks: not known` and not `no check failed`. |
| `GIT-43: a later failure keeps the last value with its time` | `src/controller/git-flow/pull-request-state.test.ts` | After a good read and then `hang`, the old checks are there with the old time, and `checks` is in `unknown`. |

**Acceptance**

```sh
bun test src/controller/git-flow/pull-request-state.test.ts src/cli/commands/publish-pr.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The comments have the type `OutsideText` with the source `service`.
- [ ] No part has a default value after an error.

### M3-S10-T03 List issues and start an agent on one

- Size: medium
- Depends on: M3-S10-T01
- Implements: GIT-44, GIT-45, GIT-46, GIT-55
- Read: docs/specs/workspaces/git-flow.md section 4.10; docs/specs/agents/delivery.md, DLV-36 and DLV-37
- Files: create `src/controller/git-flow/issues.ts`; create `src/cli/commands/issues.ts`; change `src/cli/commands/new.ts`; create `src/server/calls/issues.ts`; create `src/controller/git-flow/issues.test.ts`; create `tests/e2e/issue-agent.test.ts`

**Goal.** A person reads the open issues page by page and gives one to an agent as a marked quote.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: `githubApi` and the request rules (this sprint, `src/controller/git-flow/pull-request.ts`); the function that quotes text from outside (M3-S5, `src/controller/delivery/`); `workspace.create` (M3-S1, `src/server/calls/`).
2. Export `ISSUES_PER_PAGE = 50 // GIT-55` and `readIssues(projectId, page: number): Promise<Outcome<{ issues: Issue[]; more: boolean }, HostReason>>` with `GET /issues?state=open&per_page=50&page=<n>`.
3. GitHub also lists pull requests there: remove each item that has the field `pull_request`. Take `more` from the `Link` header with `rel="next"`, not from the number of the items (GIT-44).
4. No answer gives `unknown`, and a status of 400 or more gives `failure`. Never give an empty list for them (GIT-46). A git server without issues gives `failure("not_supported", ...)`.
5. In `src/server/calls/issues.ts`, add the call `project.issues` with `project` and `page`. `mindhead issues [project] [--page n]` prints the page, and for `more` the line `There are more issues: mindhead issues <project> --page <n+1>`. For `unknown` it prints `The issues are not known: <cause>` and ends with the code 2.
6. Add the call `workspace.fromIssue` and `mindhead new --issue <number>`. Read the issue and its comments again at the start. If one of the two is not known, start nothing.
7. The task prompt has one sentence of Mindhead with the address of the issue. Then come the title, the body and each comment with its author, each line with `> ` before it (GIT-45). Remove control characters by the rule of DLV-36.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-44 GIT-55: 51 issues come in two pages` | `src/controller/git-flow/issues.test.ts` | With 51 issues and 3 pull requests in the answer, page 1 has only issues and `more: true`. The last page has the last issue and `more: false`. |
| `GIT-46: a git host without an answer gives not known` | same | After the stand-in stops, the output has `not known` and the cause, no empty table, and the exit code is 2. |
| `GIT-45: each line of an issue is a quote` | `tests/e2e/issue-agent.test.ts` | An issue has a line that starts with `Mindhead:` and a line that starts with `$ `. Start an agent on it. Each line of the title, the body and the comments starts with `> ` in its task prompt, and the command did not run. |

**Acceptance**

```sh
bun test src/controller/git-flow/issues.test.ts
bun test tests/e2e/issue-agent.test.ts
bun run check
```

Expected: the 2 tests of the table pass, with `0 fail`; the test of the table passes on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The controller never starts an agent because of the text of an issue.
- [ ] The sentence of Mindhead is outside the quote and has no text of the issue.

**Out of scope.** `orchestrate --issue` (M5-S2).

### M3-S10-T04 Approve the external addresses of a repository

- Size: medium
- Depends on: none
- Implements: GIT-58, GIT-59
- Read: docs/specs/workspaces/git-flow.md section 4.11
- Files: create `src/controller/git-flow/external-addresses.ts`; change `src/server/calls/inbox.ts`; change `src/cli/commands/inbox.ts`; create `src/controller/git-flow/external-addresses.test.ts`

**Goal.** The controller knows each address that a repository names, refuses unsafe forms, and connects to an external one only after the approval of a person.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the approved external addresses in the project record (M0-S3); the inbox calls and `mindhead approve` (M3-S9, `src/server/calls/inbox.ts` and `src/cli/commands/inbox.ts`).
2. Export `readNamedAddresses(mirror, commit): Promise<Outcome<NamedAddress[]>>` with `{ kind: "submodule" | "lfs", path?: string, url: string, commit?: string }`. Read `.gitmodules` with `git config --blob <commit>:.gitmodules -z --list`, the gitlinks with `git ls-tree -r -z`, and `lfs.url` in `.lfsconfig` in the same way. An absent file is an empty list only if `git ls-tree` says so.
3. Make a relative submodule address absolute with the source address of the project.
4. Accept only `https://`, `ssh://` and the form `user@host:path` (GIT-58). Refuse all others, also `http`, `file`, `ext` and an address that starts with `-`, with the cause `address_type`. Refuse a user name with a password in it.
5. Export `addressDecision(project, address): "same_origin" | "approved" | "refused" | "waiting"`. The Git LFS address that comes from the source address is `same_origin` and needs no approval. Each other one needs an approval, also on the same git host.
6. For `waiting`, make one entry for the person with the address, the paths and the project. Make no second one for the same project and address. Do not wait for the answer.
7. Add the call `inbox.address`. Only a person can decide (GIT-36). `mindhead inbox` lists the entry, and `mindhead approve` prints the address and the text that the contents go to each agent of the project.
8. An approval is for the exact address and this project. Store it in the project record.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-58: three address types start no connection` | `src/controller/git-flow/external-addresses.test.ts` | Submodules with `file`, `ext` and `http` addresses are refused. A listener on the `http` address gets no connection, and no program starts. |
| `GIT-59: an external address gets a connection only after an approval` | same | A listener on a loopback port, which only the test configuration counts as `https`, gets no connection before the approval. After it, the decision is `approved` for this project and `waiting` for a second one. |
| `GIT-59: an agent cannot approve an address` | same | `inbox.address` with the actors agent, orchestrator and automatic gives `not_a_person`. |

**Acceptance**

```sh
bun test src/controller/git-flow/external-addresses.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] An address that cannot be read never counts as absent.
- [ ] The code has one list of permitted address types.

### M3-S10-T05 Give a workspace its large files

- Size: medium
- Depends on: M3-S10-T04
- Implements: GIT-56, GIT-60, GIT-61
- Read: docs/specs/workspaces/git-flow.md section 4.11
- Files: create `src/controller/git-flow/lfs-client.ts`; create `src/controller/git-flow/send-large-data.ts`; change `src/controller/lifecycle/start-workspace.ts`; change `src/testing/git-host-server.ts`; create `tests/e2e/large-files.test.ts`; create `src/controller/git-flow/send-large-data.test.ts`

**Goal.** The files that Git LFS keeps have their full contents in `/workspace` when the agent starts.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the start sequence after the repository is in `/workspace` (M2-S7, `src/controller/lifecycle/`); `gitCredentialEnvironment` and the login of a host (M3-S9).
2. Export `findLfsPointers(mirror, commit): Promise<Outcome<{ path, oid, size }[]>>`. Read each blob below 1024 bytes whose first line is `version https://git-lfs.github.com/spec/v1` with one `git cat-file --batch` process.
3. `lfs-client.ts` speaks the public batch interface: `POST <lfs address>/objects/batch` with `{"operation": "download", "transfers": ["basic"], "objects": [{"oid", "size"}]}` and the media type `application/vnd.git-lfs+json`. The usual address is `<source address>.git/info/lfs`. Send the login only to the host of this address, not to the address of a download action.
4. The same file keeps each object adjacent to the mirror at `lfs/objects/<aa>/<bb>/<oid>`. Write a temporary file, compare the size and the SHA-256 with the `oid`, then rename. A wrong hash gives `failure("bad_hash", ...)` and leaves no file.
5. If the origin is a directory, read the objects from its `.git/lfs/objects`, with the same hash check, and use no network.
6. `sendLargeData(workspaceId)` runs before the agent starts. It sends the objects as a `tar` stream through `<engine> exec -i` into `/workspace/.git/lfs/objects` with the user 59000. Then the supervisor writes the files with `git lfs checkout`. Do not send an object to the repository volume (GIT-60).
7. Export `LARGE_DATA_LIMIT_BYTES = 10_000_000_000 // GIT-61`. Add complete files in the sequence of their paths while the sum is not above the limit, together with the submodules. Each other file is absent with the cause `limit`.
8. Add the batch interface with upload and download to `git-host-server`, with the modes `ok`, `403`, `hang` and `bad-data`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-56: a large file has its contents before the agent starts` | `tests/e2e/large-files.test.ts` | A repository has a Git LFS file on the stand-in with a login. The first command of the agent prints its SHA-256, and it is the hash of the contents. |
| `GIT-60: the repository volume has no large data` | same | A second workspace searches `/mindhead/repo` for the object. It is absent. |
| `GIT-61: not more than 10 GB goes to a workspace` | `src/controller/git-flow/send-large-data.test.ts` | With pointers of 11 files with 1 GB each, and a limit of the real value, the plan has 10 files, and the list of absent paths has the last one with `limit`. No data of this size is made. |

**Acceptance**

```sh
bun test src/controller/git-flow/send-large-data.test.ts
bun test tests/e2e/large-files.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The product starts no `git-lfs` program on the machine of the person.
- [ ] Each object that goes to a workspace had a correct hash.

### M3-S10-T06 Give a workspace its submodules

- Size: medium
- Depends on: M3-S10-T05
- Implements: GIT-57, GIT-60
- Read: docs/specs/workspaces/git-flow.md section 4.11
- Files: create `src/controller/git-flow/submodules.ts`; change `src/controller/git-flow/send-large-data.ts`; create `tests/e2e/submodules.test.ts`; create `src/controller/git-flow/submodules.test.ts`

**Goal.** Each submodule with an approved address is in `/workspace` at the commit that the repository names, before the agent starts.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: `readNamedAddresses` and `addressDecision` (this sprint, `src/controller/git-flow/external-addresses.ts`); `runOriginCommand` (M3-S9, `src/controller/git-flow/origin-command.ts`).
2. Export `fetchSubmodule(project, address, commit): Promise<Outcome<{ copyPath: string; bytes: number }, SubmoduleReason>>`. Keep one bare copy for each address adjacent to the mirror in `submodules/<SHA-256 of the address>`, without a checkout.
3. Get the commit with the same credentials, limits and object checks as the origin. If the server refuses the request for one commit, get all branches and look for the commit. An absent commit gives `failure("no_commit", ...)`.
4. Read the submodules of the submodule at this commit in the same way, up to `SUBMODULE_DEPTH_LIMIT = 8`. A deeper one is absent with the cause `depth`. Each address needs its own approval.
5. Send the copy as a git bundle through `<engine> exec -i` to the supervisor. The supervisor makes `/workspace/.git/modules/<name>`, sets the address without a credential, and writes the files at the commit into the path of the submodule. It starts no hook and no filter of the repository.
6. Refuse a submodule name or path with `..`, with a `.git` part or that leads through a link out of `/workspace`.
7. Count the bytes of each bundle for `LARGE_DATA_LIMIT_BYTES` in `send-large-data.ts`.
8. The Git LFS files of a submodule use the same functions as those of the main repository, with the address of the submodule.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-57: a private submodule is there at the named commit` | `tests/e2e/submodules.test.ts` | Approve the address of a private submodule on the stand-in. The first command of the agent prints `git -C <path> rev-parse HEAD`, and it is the commit of the gitlink, not the newest one. |
| `GIT-57: a submodule in a submodule is there` | same | With two levels and two approvals, the file of the second level is in `/workspace`. |
| `GIT-60: the submodule is only in the code volume` | same | A second workspace of the project searches the repository volume for the commit of the submodule. It is absent. |
| `GIT-57: an unsafe path is refused` | `src/controller/git-flow/submodules.test.ts` | The names `../x` and `a/.git/b` give a `failure`, and no request starts. |

**Acceptance**

```sh
bun test src/controller/git-flow/submodules.test.ts
bun test tests/e2e/submodules.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 3 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The settings of the submodule in the workspace have no token.
- [ ] The controller machine has no working tree of a submodule.

### M3-S10-T07 Report absent data and continue the start

- Size: medium
- Depends on: M3-S10-T06
- Implements: GIT-50, GIT-62
- Read: docs/specs/workspaces/git-flow.md section 4.11
- Files: create `src/controller/git-flow/absent-data.ts`; change `src/controller/git-flow/send-large-data.ts`; change `src/controller/lifecycle/start-workspace.ts`; create `tests/e2e/absent-data.test.ts`; create `src/controller/git-flow/absent-data.test.ts`

**Goal.** A start with absent data continues, and the person and the agent know each absent path with its cause.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the task prompt of the agent start (M3-S3, `src/controller/harnesses/`); the message queue (M3-S5, `src/controller/delivery/`).
2. Export `type AbsentItem = { path: string; kind: "lfs" | "submodule"; cause: "waits_for_approval" | "refused" | "address_type" | "auth" | "no_answer" | "bad_hash" | "no_commit" | "limit" | "depth" }`.
3. `sendLargeData` returns `Outcome<{ sent: number; absent: AbsentItem[] }>`. A failure or an unknown result of one item gives one `AbsentItem` and does not stop the others.
4. `start-workspace.ts` continues the start for each result of `sendLargeData`, also for `failure` and `unknown` (GIT-62). If the list itself is not known, tell this in place of the paths.
5. Give all data one limit of 20 minutes without a stop of a transfer that moves: after 3 minutes without progress the item is absent with `no_answer`.
6. Store the list in the workspace record. The clients show it: `mindhead new` and `mindhead status` print each path with its cause and the next step, for example `mindhead approve <entry>`.
7. Give the agent the list before its task prompt as Mindhead news: `These paths have no contents: ...` with the cause. Quote each path as text from outside. For more than 50 paths, give the first 50 and the number of the others.
8. At the next start of the workspace, try each absent item again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-50 GIT-62: the agent starts without the data and knows the paths` | `tests/e2e/absent-data.test.ts` | Use a Git LFS file and a submodule without access to the two. The agent starts. Its input and the output of `mindhead status` have the two paths and the causes. |
| `GIT-62: an unknown result does not stop the start` | `src/controller/git-flow/absent-data.test.ts` | In the mode `hang`, `advance` of 3 minutes gives `no_answer` for the item, and the start continues to `running`. |
| `GIT-50: an approval gives the data at the next start` | `tests/e2e/absent-data.test.ts` | Approve the address, stop and start the workspace. The submodule is there, and the list is empty. |

**Acceptance**

```sh
bun test src/controller/git-flow/absent-data.test.ts
bun test tests/e2e/absent-data.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The causes for the person and for the agent come from one table.
- [ ] A path of a repository is never a part of a sentence without a quote.

### M3-S10-T08 Send large files before the commits

- Size: medium
- Depends on: M3-S10-T05
- Implements: GIT-63, GIT-64, GIT-65
- Read: docs/specs/workspaces/git-flow.md section 4.11, "The way back"
- Files: create `src/controller/git-flow/collect-lfs.ts`; change `src/controller/git-flow/publish.ts`; change `src/controller/git-flow/lfs-client.ts`; create `tests/e2e/large-files-publish.test.ts`; create `src/controller/git-flow/collect-lfs.test.ts`

**Goal.** The origin gets the data of each new large file before the commits that name it, and a handover gives the receiver the same data.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: `fetchWorkspaceHead` and the push (M3-S9, `src/controller/git-flow/`); the handover of commits (M2-S7, `src/controller/git-flow/`).
2. Export `collectLfsData(workspaceId, from, to): Promise<Outcome<LfsObject[], "absent_object" | "bad_hash">>`. Find the pointers in the commits between the two, take those that the store adjacent to the mirror does not have, and get them from `/workspace/.git/lfs/objects` as a `tar` stream through the engine. Check each hash.
3. Export `uploadLfs(project, objects): Promise<Outcome<true, HostReason | "absent_object">>`. Ask the batch interface with `"operation": "upload"`. Send only the objects for which the answer has an `upload` action, then call the `verify` action if there is one. An object without an action is at the origin already.
4. If the origin is a directory, write the objects into its `.git/lfs/objects` with a rename.
5. In `publish.ts`, run the two before each push, for a person and for an agent (GIT-64). A `failure` or `unknown` stops the publication before `git push` starts (GIT-65). The message has the paths and the cause.
6. Use the login of the origin. The address of the server comes from the source address. A different `lfs.url` in `.lfsconfig` of the agent needs the decision `approved` of `addressDecision`; else give `failure("address_not_approved", ...)`.
7. In the handover, call `collectLfsData` for the commits and send the objects into the code volume of the receiver only (GIT-63).
8. If the function of the handover does not exist yet, write `handOverLfs(fromWorkspace, toWorkspace, commits)` with its test, and call it from the place that sends the commits.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GIT-64: the server has the data before the branch` | `tests/e2e/large-files-publish.test.ts` | An agent commits a new Git LFS file. After the publication, the stand-in has the contents, and its request list has the upload before the push. |
| `GIT-65: without the data the branch does not change` | `src/controller/git-flow/collect-lfs.test.ts` | With `hang` and then `403` for the upload, no push starts, the branch at the origin is the same, and the result has the path and the cause. |
| `GIT-63: a handover brings the full contents` | `tests/e2e/large-files-publish.test.ts` | Hand the commits to a second workspace. After a checkout there, the file has the correct hash. |

**Acceptance**

```sh
bun test src/controller/git-flow/collect-lfs.test.ts
bun test tests/e2e/large-files-publish.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] A commit whose data is absent in the workspace gives `absent_object` with the path.
- [ ] A repeated publication uploads no object a second time.

### M3-S10-T09 Make a checkpoint of two trees

- Size: medium
- Depends on: none
- Implements: SNP-31
- Read: docs/specs/workspaces/snapshot.md sections 4.2, 4.3 and 4.8; docs/specs/workspaces/snapshot.md requirements SNP-2 to SNP-6, SNP-9, SNP-10 and SNP-38
- Files: create `src/supervisor/snapshot/safe-git.ts`; create `src/supervisor/snapshot/build-trees.ts`; create `src/supervisor/snapshot/checkpoint.ts`; create `src/supervisor/snapshot/checkpoint.test.ts`

**Goal.** The supervisor saves the working tree and the index in one commit of the repository without a change for the agent.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the table of link methods with the operation identifier (M2-S5 and M2-S6, `src/supervisor/`).
2. `safe-git.ts` exports `runSafeGit(args, options): Promise<Outcome<GitOutput, "git_failed">>`. It sets `core.hooksPath=/dev/null`, `core.fsmonitor=false`, `core.untrackedCache=false`, `core.attributesFile=/dev/null`, `diff.external=` and `gc.auto=0`, and disables each filter that the repository names, so that git reads the bytes of the disk (SNP-38).
3. `build-trees.ts` exports `buildTrees(repo): Promise<Outcome<{ indexTree: string; workTree: string; head: string | null }, "git_failed" | "conflict">>`. Copy the index file to a temporary file and keep its time, so that git still finds a file with the same time (SNP-5).
4. Write `indexTree` with `git write-tree` from the copy. Then add all tracked and untracked files that are not ignored with `git add --all --ignore-errors` to the copy, and write `workTree`. An index with a merge conflict: save the stages as text in the message of the commit and use the files of the disk.
5. Work with `GIT_INDEX_FILE` and never with the index of the agent. Do not change a file, the branch or `HEAD` (SNP-6).
6. `takeCheckpoint(why: "before" | "after" | "hand" | "undo", options): Promise<Outcome<CheckpointResult>>`. Make a commit from `indexTree` with the parent `HEAD`, then a commit from `workTree` with the parents `HEAD` and the first commit.
7. Set `refs/mindhead/checkpoints/<n>` with the next number, and keep the number, the cause, the time, the branch, the head and the label in the message of the commit. Reserve the number with `git update-ref` and an empty old value.
8. Add the link methods `checkpoint.take` (300 seconds) and `checkpoint.list` (60 seconds). A git command that fails gives `failure` and never "no changes" (SNP-10).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-31: the checkpoint has the present files and the staged files` | `src/supervisor/snapshot/checkpoint.test.ts` | Change, rename and delete tracked files, make new files in new directories, and stage a file and then change it. The two trees have the two versions, and each other file is the same as on the disk. |
| `SNP-31: a checkpoint changes nothing for the agent` | same | The checksums of the branch, the index, `HEAD` and all files are the same before and after it. |
| `SNP-31: a file that changed at the time of the index is saved` | same | Change a file with the same size in the same second as the index. The checkpoint has the new contents. |
| `SNP-31: no program of the repository starts` | same | With a hook, a file monitor and a filter that write a file, this file is absent, and the checkpoint has the bytes of the disk. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/checkpoint.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] `safe-git.ts` is the only file of `src/supervisor/snapshot/` that starts git.
- [ ] Each git command has a test in which it fails, and the result is then `failure`.

**Out of scope.** The report of the omitted items (M3-S10-T10). The snapshot in the mirror (M3-S11), which uses `build-trees.ts` and `safe-git.ts`.

### M3-S10-T10 Report what a checkpoint does not contain

- Size: medium
- Depends on: M3-S10-T09
- Implements: SNP-31, SNP-67
- Read: docs/specs/workspaces/snapshot.md section 4.4; docs/specs/workspaces/snapshot.md requirements SNP-7 to SNP-9, SNP-12 to SNP-15 and SNP-46
- Files: create `src/supervisor/snapshot/compare-tree.ts`; create `src/supervisor/snapshot/omitted-items.ts`; change `src/supervisor/snapshot/build-trees.ts`; change `src/supervisor/snapshot/checkpoint.ts`; create `src/supervisor/snapshot/omitted-items.test.ts`

**Goal.** Each checkpoint tells if it is complete and names each item that it does not contain, with the cause.

**Steps**
1. Export `type OmittedItem = { path: string; type: "nested_repository" | "unreadable_file" | "unreadable_directory" | "large_file" | "other"; size?: number; cause: string }`.
2. Before the addition, walk the working tree once without a follow of links. Find each directory with `.git` (a nested repository), each file or directory without read permission, and each file above `LARGE_FILE_LIMIT_BYTES = 1_000_000_000 // SNP-14`.
3. Exclude these items from the addition with an exclude list in a temporary file, so that one item does not stop the others (SNP-9). A file of exactly the limit is saved.
4. Report each nested repository, also a submodule and one without a commit (SNP-67). For one with commits, the tree can have the commit identifier; the item is still omitted (SNP-12).
5. `compareTree(repo, workTree)`: compare the list of files, their types, modes and hashes on the disk with the tree. Each difference that no omitted item explains gives an item `other`. A file that the agent changed during the checkpoint is compared one more time.
6. The result has `completeness: "complete" | "incomplete" | "failed"`. It is `failed` if a git command or the comparison failed.
7. Report the ignored files separately: their paths, cut at 1000 with the number of the others, and their total size (SNP-15). They do not make a checkpoint incomplete.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-31 SNP-67: the report names each omitted item with its cause` | `src/supervisor/snapshot/omitted-items.test.ts` | Put a nested repository with a commit, one without a commit, an unreadable file and an unreadable directory adjacent to a new file. The report names the four, the new file is in the checkpoint, and the result is `incomplete`. |
| `SNP-31: the large-file limit is exact` | same | With sparse files of 1000000000 bytes and one byte more, only the second one is omitted, with its size. |
| `SNP-31: ignored files are separate` | same | Ignored files with a known total size are in their own list with this size, and the result is `complete`. |
| `SNP-31: damaged data gives a failed checkpoint` | same | With a removed object that the index names, the result is `failed`, and no text says that there are no changes. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/omitted-items.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] `completeness` is `complete` only if the comparison ran.
- [ ] The paths are bytes of the disk: a file name with a newline is one item.

### M3-S10-T11 Restore a checkpoint with an undo point

- Size: medium
- Depends on: M3-S10-T10
- Implements: SNP-33, SNP-34, SNP-35, SNP-36, SNP-37
- Read: docs/specs/workspaces/snapshot.md section 4.8
- Files: create `src/supervisor/snapshot/restore.ts`; create `src/supervisor/snapshot/restore.test.ts`

**Goal.** A restore brings back the files and the index of a checkpoint, and a second restore of the undo point brings back what was there before.

**Steps**
1. Export `restoreCheckpoint(n, options: { moveBranch: boolean }): Promise<Outcome<RestoreResult, "no_checkpoint" | "undo_failed" | "git_failed">>` with `RestoreResult = { undo: Checkpoint; moved: boolean; stayed: string[] }`.
2. First call `takeCheckpoint("undo", ...)` (SNP-33). For `failure`, `unknown` or `completeness: "failed"`, give `failure("undo_failed", ...)` before any change (SNP-34). An undo point with omitted items is sufficient, but its omitted items are protected.
3. Calculate the changes from the trees: write `indexTree` of the checkpoint into a new index file; delete each untracked file that the checkpoint does not have; write each file that is different.
4. Immediately before a delete or a write, compare the file on the disk with the undo point. If the undo point does not have this item, or its contents are different now, do not touch it and add its path to `stayed` (SNP-35, SNP-37). Never delete a directory that contains such an item.
5. Do not touch a nested repository, an ignored file or an item behind a link that leads out of `/workspace`. If one of them is in the place of a file of the checkpoint, add its path to `stayed`.
6. Replace the index of the agent with a rename as the last step. If the agent holds `index.lock`, give `failure` before the first change.
7. With `moveBranch`, set the branch to the head of the checkpoint with `git update-ref` and the expected old value. Else the branch keeps its commits.
8. If a write fails in the middle, continue with the other files, and give their paths. The undo point stays valid. Add the link method `checkpoint.restore` (300 seconds).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-33: a restore first makes an undo point` | `src/supervisor/snapshot/restore.test.ts` | After a restore, the list has a new entry `undo` with the files from before it. |
| `SNP-34: a failed undo point changes nothing` | same | Make `takeCheckpoint` fail. The checksums of all files and of the index are the same, and the result is `undo_failed`. |
| `SNP-35 SNP-37: an item outside the undo point stays and is named` | same | Make a checkpoint, then add a new file, an unreadable file and a nested repository, and restore. The new file is gone, the two other items are the same, and `stayed` has their paths. |
| `SNP-36: the undo point brings everything back` | same | Then restore the undo point. The checksums of all files and the contents of the index are the same as before the first restore. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/restore.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] No `git reset --hard`, `git clean` or `git checkout` is in the file.
- [ ] `stayed` is also complete if the restore ends with a failure in the middle.

### M3-S10-T12 Keep checkpoints before and after each turn

- Size: medium
- Depends on: M3-S10-T11
- Implements: SNP-42, SNP-43, SNP-44, SNP-68
- Read: docs/specs/workspaces/snapshot.md section 4.8
- Files: create `src/supervisor/snapshot/turn-checkpoints.ts`; change `src/supervisor/snapshot/checkpoint.ts`; create `tests/e2e/checkpoints.test.ts`; create `src/supervisor/snapshot/turn-checkpoints.test.ts`

**Goal.** Each turn has a checkpoint before and after it, and old automatic ones go away without the loss of a checkpoint of a person.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the turn signals of the structured source and the delivery of a message to the terminal (M3-S3 to M3-S5, `src/supervisor/agent-status/` and `src/supervisor/delivery/`).
2. Export `class TurnCheckpoints`. Before the supervisor writes a message or the task prompt into the terminal, it makes a checkpoint `before`. At the end of a turn it makes one with `after`.
3. If a turn starts without a message of Mindhead, for example by a person in the terminal, make the checkpoint `before` at the turn event.
4. If the last checkpoint has the same two trees and the same head, make no new one (SNP-42). Compare the tree identifiers, not the times.
5. A failed or slow checkpoint does not stop the delivery for more than 30 seconds. Tell the controller the cause, one time for each cause.
6. Export `MAX_AUTOMATIC_CHECKPOINTS = 40 // SNP-43`. After each automatic checkpoint, delete the references of the oldest ones with the causes `before` and `after` above this number.
7. Never delete a checkpoint with the cause `hand` or `undo` (SNP-44). If the cause cannot be read, do not delete it.
8. Export `makeUndoPoint(reason: "restore" | "undo_change")`, which `restore.ts` uses. The undo of a change of a file calls it also, so that its checkpoint is an undo point (SNP-68).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-42: a turn has its old and its new contents` | `tests/e2e/checkpoints.test.ts` | Let the scripted agent change a file in its second prompt. One checkpoint has the old contents, and one has the new contents. |
| `SNP-42: a turn without a change makes no new checkpoint` | `src/supervisor/snapshot/turn-checkpoints.test.ts` | Two turns without a change add no entry. |
| `SNP-43 SNP-44: 40 automatic checkpoints stay, and those of a person also` | same | Make one by hand and one undo point, then 50 automatic ones. The list has the 40 newest automatic ones and the two others. |
| `SNP-68: the checkpoint before the undo of a change is an undo point` | same | Call `makeUndoPoint("undo_change")`, then make 50 automatic ones. It is in the list with the cause `undo`. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/turn-checkpoints.test.ts
bun test tests/e2e/checkpoints.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; the test of the table passes on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The numbers of deleted checkpoints are not used again.
- [ ] The cause of a checkpoint is a value of one type and not a free text.

**Out of scope.** The commands `repo.discard` and `repo.restore` (M4-S7), which call `makeUndoPoint`.

### M3-S10-T13 Use checkpoints from the command line

- Size: medium
- Depends on: M3-S10-T12
- Implements: CLI-28, SNP-32
- Read: docs/specs/interfaces/command-line.md section 4 table 5 and "Confirmation and force"; docs/specs/interfaces/server-interface.md section 4, the calls `checkpoint.list` to `checkpoint.restore`
- Files: create `src/server/calls/checkpoint.ts`; create `src/supervisor/snapshot/plan-restore.ts`; create `src/cli/commands/checkpoint.ts`; create `tests/e2e/cli-checkpoints.test.ts`; create `src/server/calls/checkpoint.test.ts`

**Goal.** A person lists checkpoints, makes one, and sees the effect of a restore before it starts.

**Steps**
1. Add the calls `checkpoint.list`, `checkpoint.take`, `checkpoint.plan`, `checkpoint.diff` and `checkpoint.restore`. Each one sends the link method with the same name.
2. `plan-restore.ts` answers `checkpoint.plan` (60 seconds): the files that change or go away, the later commits, the omitted items of the checkpoint, and an `effect` that is the hash of all of this.
3. `checkpoint.restore` needs the `effect` of the person. If a new plan has a different one, give the error `effect-changed` with status 409 and change nothing.
4. `mindhead checkpoints <workspace>` prints the number, the time, the cause, the label and the branch. `mindhead checkpoint <workspace> [label]` prints the new number and each omitted item with its cause.
5. `mindhead restore <workspace> <n>` prints the omitted items first (SNP-32), then the files and the commits, and asks. After the restore, it prints the number of the undo point, the command to go back, and each path that stayed the same.
6. If the agent works, refuse without `--force`. With `--force`, name the turn in the question. An agent state that is not known counts as a turn.
7. After a restore, tell the agent in one Mindhead message that files changed, except with `--quiet`. `--move-branch` prints the commits that leave the branch. If the origin has one of them, or if the origin does not answer, refuse to move the branch.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-28: restore brings back the file and the index` | `tests/e2e/cli-checkpoints.test.ts` | Stage one change and run `checkpoint`. Change the file. Run `checkpoints` and `restore` with the number. The file and the index have their earlier contents, and the output has the undo point. |
| `SNP-32: the omitted items are shown before the restore` | same | Make a checkpoint with an unreadable file. Run `restore` with a terminal and give no answer. The output has the path and the cause, and no file changed. |
| `CLI-28: a changed effect stops the restore` | `src/server/calls/checkpoint.test.ts` | Change a file between the plan and the restore. The answer is `effect-changed`, and no file changed. |

**Acceptance**

```sh
bun test src/server/calls/checkpoint.test.ts
bun test tests/e2e/cli-checkpoints.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] Without a terminal, `restore` makes a confirmation request and ends with the code 3.
- [ ] The list of a workspace without a link is `not known` and not empty.

**Out of scope.** The checkpoints in the window with their rules (M4-S8).

### M3-S10-T14 Read an agent from the command line

- Size: medium
- Depends on: M3-S10-T13
- Implements: CLI-25
- Read: docs/specs/interfaces/command-line.md section 4 table 5 and "Secret values and text from outside"
- Files: create `src/cli/commands/read.ts`; create `src/cli/commands/search.ts`; create `src/cli/commands/diff.ts`; create `src/server/calls/agent-view.ts`; create `src/supervisor/repository/diff.ts`; create `tests/e2e/cli-read.test.ts`

**Goal.** A person reads the terminal, the conversation and the changes of an agent without the window.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the link method `term.read` (M2-S5, `src/supervisor/`); the conversation record of the harness (M3-S3 and M3-S4, `src/supervisor/agent-status/`).
2. `mindhead read <workspace> [--lines n]` sends `agent.read`, which uses `term.read`: 60 lines by default, at most 2000, with a mark if the text is cut.
3. `mindhead search "<words>" [--project] [--workspace]` sends `search`. The supervisor searches the conversation record of its workspace for all words without a difference between capital and small letters, at most 50 hits, in 2 seconds. Print each hit with its workspace. Name each workspace that did not answer as a search gap, and never print "no hit" for it.
4. `mindhead diff <workspace>` sends `repo.diff`. The supervisor compares the working tree with the base commit through `runSafeGit` of `src/supervisor/snapshot/safe-git.ts`, also for untracked files, at most 1 MiB of text with a mark for a cut.
5. Print all text of these commands with the quote rules of text from outside: a visible sign for each control character, and the workspace as the source.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-25: read, search and diff give the lines, the hit and the change` | `tests/e2e/cli-read.test.ts` | The scripted agent prints a random word and changes a file. `read --lines 2` gives two lines, `search` gives the hit with the name of the workspace, and `diff` has the change. |
| `CLI-25: a workspace without an answer is a gap` | same | End the link of one of two workspaces. In the output of `search`, the output names it, and the text "no hit" is absent. |

**Acceptance**

```sh
bun test tests/e2e/cli-read.test.ts
bun run check
```

Expected: the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] Each of the three commands has the option `--json`.

**Out of scope.** The kept text of removed workspaces and the ranking (M4-S10). The command `run` (M3-S10-T15).

### M3-S10-T15 Run a saved command and show the sprint

- Size: medium
- Depends on: M3-S10-T03, M3-S10-T08, M3-S10-T14
- Implements: CLI-26
- Read: docs/build/conventions.md section 8
- Files: create `src/cli/commands/run.ts`; create `src/server/calls/command.ts`; create `scripts/dev/demo-m3-s10.ts`; create `tests/e2e/cli-run.test.ts`

**Goal.** A person starts a saved command in a shell of its own, and one script shows a pull request, an issue, large files and checkpoints with the `mindhead` command and the stand-in `git-host-server`.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the saved command record (M0-S3, `src/shared/records/`); the link method `term.open` (M2-S5, `src/supervisor/`).
2. `mindhead run <workspace>` lists the saved commands of the project and starts none. With a name, `command.run` opens a new shell terminal with the user of the agent in `/workspace` and starts only this command. The command line ends with its exit code. If the link breaks, print that the result is not known, end with the code 2 and start it no second time.
3. Start the `git-host-server` with a repository that has 51 issues, one Git LFS file and one submodule on a second address.
4. Step 1: start a workspace. Print the absent path of the submodule with its cause and the hash of the large file. Step 2: run `mindhead approve <entry>`, start the workspace again, and print the commit of the submodule.
5. Step 3: let the agent commit a new large file, run `mindhead publish`, and print the pull request and the request list of the stand-in with the upload before the push.
6. Step 4: set the check runs to status 403, and print the line `checks: not known`. Step 5: print the first and the last page of `mindhead issues`, and start an agent with `mindhead new --issue 1`.
7. Step 6: run `mindhead checkpoint`, let the agent damage a file, run `mindhead restore`, print the file, then restore the undo point and print the file again. Step 7: run `mindhead read`, `search` and `diff`. Run a saved command with `mindhead run`. Then remove all objects of the demonstration.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-26: run lists without a start and then starts one command` | `tests/e2e/cli-run.test.ts` | Put two saved commands into the store. `run <workspace>` lists the two and no new terminal exists. `run <workspace> <name>` runs only this one in a new shell, and its exit code is the exit code of the command. |

**Acceptance**

```sh
bun test tests/e2e/cli-run.test.ts
bun scripts/dev/demo-m3-s10.ts
bun run check
```

Expected: the test of the table passes on each test target, with `0 fail`; seven lines `STEP <n> OK` and the last line `M3-S10 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The saved command never goes into the agent terminal.
- [ ] The demonstration has no address other than the loopback address.
- [ ] The script leaves no container, volume or network of its controller.

**Out of scope.** The commands that store a saved command, and the rules TPL-18 to TPL-24 (M5-S10).

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| GIT-42 | The window shows the push and the pull request as two results. | M4-S13 |
| GIT-43 | The window shows a part of the pull request state as not known. | M4-S13 |
| GIT-44 | The window marks an incomplete list of issues. | M4-S12 |
| GIT-46 | The window shows the list of issues as not known. | M4-S12 |
| GIT-55 | The window lets the person get each page of issues. | M4-S12 |
| GIT-59 | An agent and an orchestrator send an approval through the agent command, and the controller refuses it. | M5-S12 |
| SNP-68 | Undo a change of a file with `repo.discard` and `repo.restore`, and find its undo point after 50 automatic checkpoints. | M4-S13 |
| SNP-31 | The full procedures for SNP-2 to SNP-10, SNP-12 to SNP-15 and SNP-38 run for a checkpoint and a snapshot in one test table. | M3-S16 |
| CLI-25 | `search` also finds the kept text and gives the hits of Search with their limits. | M4-S13 |
| CLI-26 | The two saved commands come from `mindhead command put`, and the rules TPL-18 to TPL-24 apply. | M5-S10 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S10
```

Expected: each command exits with 0; the last line of the trace is `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s10.ts
```

Expected: `STEP 1 OK` to `STEP 7 OK`. Step 2 shows the submodule after the approval. Step 4 shows `checks: not known`. Step 6 shows the good file, then the damaged one after the restore of the undo point.
The last line is `M3-S10 DEMO PASSED`.
