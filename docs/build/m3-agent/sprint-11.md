# M3-S11 Snapshot

Milestone: M3 agent
Sprint: M3-S11
Depends on: M3-S10
Requirements: SNP 1-16, 25-29, 38-41, 45-47, 50-52, 61-66, 69
Specifications: docs/specs/workspaces/snapshot.md
Tasks: 15
New dependencies: none

## Goal

The controller saves all work of a workspace in the mirror, also from a workspace that does not run.
The report names each item that the snapshot does not contain.
A person can list the saved work, delete it, and make a new workspace from it.

## Prerequisites

The checkpoints of M3-S10 give the capture of the working tree, and M3-S9 gives the fetch from a workspace.
The second command looks for the names of earlier sprints that the cards of this sprint use.
If it prints a name, a person corrects the name in this file before the first task.

```sh
bun run check
for n in captureWorkingTree fetchFromWorkspace copyLfsFromWorkspace requestOnLink onLinkEvent auditWorkspace createWorkspaceObjects startWorkspace stopWorkspace runOperation runHostCommand forEachTarget runProgram makeGitRepository effectIdentifier; do grep -rqE "export (async )?(function|const) $n\b" src || echo "missing $n"; done
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: exit code 0; the second command prints nothing; `true`.

## Deliveries

- D1: A snapshot contains the items of SNP-1 to SNP-6 and SNP-38, with the special items of SNP-11 to SNP-16 and SNP-45 to SNP-47 (M3-S11-T01, M3-S11-T03, M3-S11-T05, M3-S11-T06, M3-S11-T07, M3-S11-T08).
- D2: The snapshot run is store-first and can run again after an interruption (M3-S11-T09, M3-S11-T10).
- D3: The report of a snapshot tells what it saved and what it did not save (M3-S11-T04, M3-S11-T05).
- D4: The saved work is in the mirror at the location of SNP-25 to SNP-30 (M3-S11-T02, M3-S11-T11).
- D5: A person can list, delete and recover the saved work (M3-S11-T12, M3-S11-T13, M3-S11-T14).
- D6: One script shows a snapshot, its report and its recovery (M3-S11-T15).

## Tasks

### M3-S11-T01 Make a snapshot of a simple repository

- Size: medium
- Depends on: none
- Implements: SNP-1, SNP-2, SNP-3, SNP-6
- Read: docs/specs/workspaces/snapshot.md sections 4.2 and 4.3
- Files: create `src/shared/snapshot-report.ts`; create `src/supervisor/snapshot/snapshot.ts`; create `src/supervisor/snapshot/snapshot.test.ts`

**Goal.** One function of the supervisor makes a snapshot of a repository without nested repositories, and the repository of the agent stays the same.

**Steps**
1. In `src/shared/snapshot-report.ts`, export the zod schemas and types `OmittedItem = { path: string; type: string; size?: number; cause: string }` and `SnapshotRef = { name: string; commit: string }`. If M3-S10 has an `OmittedItem` in `src/shared/`, export that one again from here and make no second type.
2. In the same file, export `SnapshotReport = { result: "complete" | "incomplete" | "failed"; branch: string | null; head: string | null; snapshot: string | null; index: string | null; refs: SnapshotRef[]; omitted: OmittedItem[]; ignored: { paths: string[]; bytes: number }; failure?: string }`. `head` is the last commit of the branch, `index` is the commit of the staged files, or `null` if they are equal to the working tree.
3. In `snapshot.ts`, export `takeSnapshot(repo: string): Promise<Outcome<SnapshotReport, "git_failed">>`.
4. Call `captureWorkingTree(repo, ...)` of `src/supervisor/snapshot/capture.ts` (M3-S10). It works on a temporary copy of the index and returns the tree of the working tree and the tree of the staged files. Do not write a second capture.
5. If the captured tree and the staged tree are both equal to the tree of `HEAD`, set `snapshot` to the commit of `HEAD`. Else make a commit with `git commit-tree` whose first parent is `HEAD`. A repository without a commit gives a commit without a parent and `head: null`.
6. Set the git reference `refs/mindhead/snapshot/snapshot` to that commit with `git update-ref`, and put it into `refs` with the name `snapshot`.
7. A git command with a wrong exit code gives `failure("git_failed", ...)`. A git command that does not end gives `unknown("timeout", ...)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-1: the snapshot leads to all commits of the branch` | `src/supervisor/snapshot/snapshot.test.ts` | Three commits, then a snapshot: `git rev-list <snapshot>` contains the three identifiers. |
| `SNP-2: the snapshot has the present contents of tracked files` | same | After a change, a rename and a deletion, the files of the snapshot tree are the same as the working tree. |
| `SNP-3: the snapshot has each untracked file` | same | New files in two new directories are in the tree with the same contents. |
| `SNP-6: a snapshot changes no branch, index or file` | same | A checksum of `git show-ref --heads`, of `.git/index` and of all files is the same before and after. |
| `SNP-1: a snapshot without changes is the last commit` | same | With a clean working tree, `snapshot` equals `head`. |
| `SNP-2: a git command that fails gives failure or unknown` | same | A `git` that exits with 128 gives `failure`, one that does not end gives `unknown`. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/snapshot.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/supervisor/` has one capture function. The checkpoints and the snapshot use it.
- [ ] No git command of `snapshot.ts` has `add`, `commit`, `stash` or `checkout` on the real index.

**Out of scope.** The comparison with the disk (T04), other branches (T06), nested repositories (T07).

### M3-S11-T02 Copy the snapshot into the mirror

- Size: medium
- Depends on: M3-S11-T01
- Implements: SNP-25, SNP-29
- Read: docs/specs/workspaces/snapshot.md section 4.5; docs/specs/interfaces/link-messages.md section 4 "A snapshot with much data"
- Files: create `src/supervisor/snapshot/snapshot-request.ts`; create `src/controller/snapshot/save-work.ts`; create `src/controller/snapshot/save-work.test.ts`; create `tests/e2e/snapshot.test.ts`; change the request table of the supervisor

**Goal.** The controller requests a snapshot of a running workspace through the link and gets it into the mirror, and earlier saved work stays until the new one is complete.

**Steps**
1. In `snapshot-request.ts`, handle the link request `repo.snapshot`. It starts `takeSnapshot("/workspace")` and answers at once with a receipt `{ snapshotId }`. A repeat with the same identifier gives the progress or the result and starts nothing.
2. Send the event `snapshot` with `{ snapshotId, examined, saved }` at least every 30 seconds, and one last event with the `SnapshotReport`.
3. In `save-work.ts`, export `type SavedWork = { mirror: string; prefix: string; report: SnapshotReport; at: number }` and `saveRunningWork(workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "snapshot_failed" | "copy_failed">>`.
4. `saveRunningWork` sends the request with `requestOnLink` (M2-S5) and waits for the last event with `onLinkEvent` (M2-S6). If the number of bytes does not change for `SNAPSHOT_IDLE_LIMIT_MS = 180000`, return `failure("snapshot_failed", ...)`. Use the `Clock`.
5. Copy each entry of `report.refs` with `fetchFromWorkspace` (M3-S9, `src/controller/git-flow/`) from `refs/mindhead/snapshot/<name>` to `refs/mindhead/<workspace identifier>/incoming/<operation identifier>/<name>` in the mirror.
6. Read the commit of each new reference from the mirror. If one is absent or differs from the report, delete the incoming references and return `failure("copy_failed", ...)`. If the copy gives `unknown`, return that `unknown`.
7. In one `git update-ref --stdin` transaction, set `refs/mindhead/<workspace identifier>/<name>` for each name, delete the older `snapshot`, `branches/`, `tags/`, `stash/` and `nested/` names that the report does not have, and delete the incoming names. Keep each other name below the prefix.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-25: the saved work of a running workspace is below its prefix` | `tests/e2e/snapshot.test.ts` | The scripted harness writes a file. After `saveRunningWork`, `git -C <mirror> for-each-ref refs/mindhead/<id>/` lists `snapshot`, and `git show` prints the file. |
| `SNP-29: a second copy that stops keeps the first saved work` | `src/controller/snapshot/save-work.test.ts` | The fetch of the second copy ends in the middle. The reference `snapshot` is still the first commit, and no incoming name stays. |
| `SNP-29: a copy with a lost answer is unknown` | same | The fetch gives `unknown`. The result is `unknown` and the old references stay. |
| `SNP-25: a false commit in the report is refused` | same | The test supervisor reports a commit that the fetch does not bring. The result is `failure` `copy_failed`. |
| `SNP-25: a snapshot without progress for 3 minutes fails` | same | The test clock moves 180 seconds with the same byte count. The result is `failure` `snapshot_failed`. |

**Acceptance**

```sh
bun test src/controller/snapshot/save-work.test.ts
bun test tests/e2e/snapshot.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The references of the saved work change in one transaction of git.
- [ ] The commits in `SavedWork` come from the mirror and not from the message of the supervisor.

**Common mistakes.** The mirror has more references of a workspace, for example for its base commit (GIT-5). Delete only the five kinds of names of step 7.

### M3-S11-T03 Keep the two versions and start no program of the repository

- Size: medium
- Depends on: M3-S11-T02
- Implements: SNP-4, SNP-5, SNP-38
- Read: docs/specs/workspaces/snapshot.md section 4.3 "The time of the index" and "The settings of the repository"
- Files: change `src/supervisor/snapshot/snapshot.ts`; change `src/supervisor/snapshot/capture.ts`; create `src/supervisor/snapshot/hostile-repository.test.ts`

**Goal.** A snapshot has the staged and the unstaged version of a file, has the correct contents after a change in the same moment, and starts no hook, file monitor or filter.

**Steps**
1. If the tree of the staged files differs from the tree of the working tree, make a commit with `git commit-tree <staged tree> -p <HEAD>` and the message `index`. Give it to the snapshot commit as its last parent, and put it into `report.index`.
2. In `capture.ts`, make sure that the temporary index gets the access time and the modification time of the real index (`utimes` after the copy).
3. In `capture.ts`, export `safeGitArguments(repo: string): Promise<Outcome<string[], "git_failed">>`. It returns `-c core.hooksPath=/dev/null -c core.fsmonitor=false -c core.untrackedCache=false`, and for each filter name of `git config --name-only --get-regexp '^filter\.'` the values `-c filter.<name>.clean= -c filter.<name>.smudge= -c filter.<name>.process= -c filter.<name>.required=false`. If M3-S10 has this function with a different name, use that one.
4. For the filter name `lfs`, set `clean` to the Git LFS program of the image by its absolute path, not to the value of the repository.
5. Each git command of `capture.ts` and `snapshot.ts` uses `safeGitArguments` and the environment `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_CONFIG_SYSTEM=/dev/null`, `GIT_TERMINAL_PROMPT=0`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-4: the staged and the unstaged version are in the snapshot` | `src/supervisor/snapshot/hostile-repository.test.ts` | Stage `one`, then write `two`. `git show <snapshot>:f` prints `two`, and `git show <index commit>:f` prints `one`. |
| `SNP-5: a change in the moment of the index is in the snapshot` | same | Stage a file, write other contents of the same size, and set the same time on the file and on `.git/index` with `utimes`. The snapshot has the new contents. |
| `SNP-38: no hook, file monitor or filter starts` | same | A `post-commit` and a `reference-transaction` hook, a `core.fsmonitor` program and a `clean` filter each write a marker file. After the snapshot, no marker exists. |
| `SNP-38: the snapshot has the contents of the disk` | same | The filter of the case before changes the text. The snapshot has the text of the disk. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/hostile-repository.test.ts
bun test src/supervisor/snapshot
bun run check
```

Expected: `4 pass`, `0 fail`; `0 fail`; exit code 0.

**Done when**
- [ ] No git command of `src/supervisor/snapshot/` runs without `safeGitArguments`.
- [ ] A snapshot without staged differences has `index: null`.

**Common mistakes.** A copy of the index with a newer time hides a change (SNP-5). Do not use `cp` without the time.

### M3-S11-T04 Compare the snapshot with the disk

- Size: medium
- Depends on: M3-S11-T03
- Implements: SNP-7, SNP-8, SNP-9, SNP-10
- Read: docs/specs/workspaces/snapshot.md section 4.4, the last three paragraphs
- Files: create `src/supervisor/snapshot/compare.ts`; create `src/supervisor/snapshot/compare.test.ts`; change `src/supervisor/snapshot/snapshot.ts`

**Goal.** The report is `complete` only after a comparison with the disk. The exit code of git alone never gives `complete`.

**Steps**
1. In `compare.ts`, export `listDisk(repo: string): Promise<{ files: string[]; unreadable: OmittedItem[] }>`. It walks the working tree with `readdir`, skips `.git`, does not follow links, and gives an entry in `unreadable` for each directory that it cannot open.
2. Export `compareSnapshot(repo: string, commit: string): Promise<Outcome<OmittedItem[], "git_failed">>`. It reads the ignored paths with `git ls-files -o -i --exclude-standard --directory -z` and the tree with `git ls-tree -r -z <commit>`.
3. Each file of the disk that is not ignored and not in the tree is an `OmittedItem` with its path, a type and a cause. Each path of the tree that is not on the disk is a failure of the comparison.
4. In `takeSnapshot`, merge these items with the omitted items of the capture by path. Set `result` to `incomplete` if the list is not empty, else to `complete`.
5. If the capture, the commit or the comparison gives `failure`, return a report with `result: "failed"`, `snapshot: null` and the `failure` text of git. Do not return an empty list of changes.
6. If the addition of all files fails, add the files again one directory at a time, so that one bad item does not stop the others (SNP-9).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-7: the report is complete, incomplete or failed` | `src/supervisor/snapshot/compare.test.ts` | A normal repository, one with an unreadable file, and one with a truncated object file give the three results. |
| `SNP-8: each omitted item has its path and its cause` | same | A repository with an unreadable file and an unreadable directory gives two items with a path and a cause that is not empty. |
| `SNP-9: a new file beside bad items is saved` | same | A new file adjacent to an unreadable file and to a nested repository without a commit is in the tree. |
| `SNP-10: a git command that fails never reads as no changes` | same | A `git` wrapper in `PATH` fails at command number `n`, for each `n` up to the number of commands. Each report is `failed`, or `incomplete`, or `complete` with the changed file in the tree. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/compare.test.ts
bun test src/supervisor/snapshot
bun run check
```

Expected: `4 pass`, `0 fail`; `0 fail`; exit code 0.

**Done when**
- [ ] `result: "complete"` is set at one place, after `compareSnapshot` gave `success` with an empty list.
- [ ] The test for SNP-10 counts the git commands and does not have a fixed number.

**Common mistakes.** Git ends with exit code 0 when it cannot read a directory. Only the walk of step 1 finds this.

### M3-S11-T05 Report unreadable, large and ignored files

- Size: medium
- Depends on: M3-S11-T04
- Implements: SNP-13, SNP-14, SNP-15, SNP-46
- Read: docs/specs/workspaces/snapshot.md section 4.4, the items "Unreadable file", "Unreadable directory" and "Large file"
- Files: create `src/supervisor/snapshot/special-files.ts`; create `src/supervisor/snapshot/special-files.test.ts`; change `src/supervisor/snapshot/snapshot.ts`; change `tests/e2e/snapshot.test.ts`

**Goal.** The report names the unreadable and the large files as omitted items, and the ignored files separately with their size.

**Steps**
1. In `special-files.ts`, export `LARGE_FILE_LIMIT_BYTES = 1000000000 // SNP-14, SNP-46`. `takeSnapshot` takes an optional limit, so that a unit test can use a small one. The product always uses the constant.
2. Export `findSpecialFiles(repo: string, limitBytes: number): Promise<{ skip: string[]; omitted: OmittedItem[] }>`. A file above the limit gives the type `large file` with `size`. A file that cannot be opened for reading gives the type `unreadable file`. A directory gives `unreadable directory`.
3. Give `skip` to the capture, so that git does not add these paths. If a skipped tracked file has an older version in the index, the tree keeps that version, and the item is still in `omitted`.
4. Export `measureIgnored(repo: string): Promise<{ paths: string[]; bytes: number }>`. It uses `git ls-files -o -i --exclude-standard --directory -z` and adds the sizes of all files below each path. Put the result into `report.ignored`.
5. An ignored file is never in `omitted`, also if it is large or unreadable.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-13: an unreadable file and directory are omitted items` | `src/supervisor/snapshot/special-files.test.ts` | After `chmod 000` on a file and on a directory, the report names the two, and the modes are still `000`. |
| `SNP-14 SNP-46: the limit divides saved from omitted files` | same | With a limit of 1000 bytes, a file of 1000 bytes is in the tree, and one of 1001 bytes is an omitted item with `size: 1001`. |
| `SNP-15: ignored files have their own list and size` | same | Two ignored files of 300 and 700 bytes, one in an ignored directory, give their paths and `bytes: 1000`, and no omitted item. |
| `SNP-14 SNP-46: the limit is 1000000000 bytes` | `tests/e2e/snapshot.test.ts` | In a workspace, `truncate -s 1000000000 a` and `truncate -s 1000000001 b`. The saved work has `a` with its size. The report names `b` with its size. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/special-files.test.ts
bun test tests/e2e/snapshot.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number 1000000000 is in one constant of the product code.
- [ ] No code of `src/supervisor/snapshot/` changes a permission of a file.

**Common mistakes.** The tests must not run as `root`, because `root` can read each file. Fail the test with a clear message if `process.getuid()` is 0.

### M3-S11-T06 Save other branches, tags and stashes

- Size: small
- Depends on: M3-S11-T05
- Implements: SNP-16
- Read: docs/specs/workspaces/snapshot.md section 4.5 with table 1
- Files: create `src/supervisor/snapshot/other-commits.ts`; create `src/supervisor/snapshot/other-commits.test.ts`; change `src/supervisor/snapshot/snapshot.ts`; change `tests/e2e/snapshot.test.ts`

**Goal.** A commit that only a different branch, a tag or a stash leads to is in the saved work.

**Steps**
1. In `other-commits.ts`, export `listOtherCommits(repo: string, known: string[]): Promise<Outcome<SnapshotRef[], "git_failed">>`. `known` has the commits that the mirror gave to the workspace: the base commit and `refs/remotes/origin/*`.
2. For each branch other than the present one with a commit outside `known` (`git rev-list -1 <branch> --not <known>` prints a line), return the name `branches/<branch>`.
3. For each tag with such a commit, return `tags/<tag>`. An annotated tag keeps its tag object. A tag of a tree or a file is saved also.
4. For each entry of `git stash list`, return `stash/<number>`, with the number 0 for the newest one.
5. In `takeSnapshot`, set `refs/mindhead/snapshot/<name>` for each of them in the workspace and add them to `report.refs`. Delete the names of an earlier snapshot that are not in the new list.
6. If the list gives `failure`, the report is `failed`. An empty list is correct only after a success.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-16: a second branch, a tag and a stash are in the references` | `src/supervisor/snapshot/other-commits.test.ts` | One commit on a second branch, one that only a tag leads to, and one stash give `branches/b2`, `tags/t1` and `stash/0`. |
| `SNP-16: a detached commit with a tag object is kept` | same | An annotated tag on a commit outside each branch gives a reference to the tag object. |
| `SNP-16: a branch without new commits is not sent` | same | A branch at the base commit gives no reference. |
| `SNP-16: the saved work has the three commits` | `tests/e2e/snapshot.test.ts` | After `saveRunningWork`, `git -C <mirror> cat-file -t` finds the three commits below the prefix of the workspace. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/other-commits.test.ts
bun test tests/e2e/snapshot.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The names agree with table 1 of the specification.
- [ ] A branch name with a slash, for example `feature/a`, keeps its slash.

### M3-S11-T07 Save nested repositories

- Size: medium
- Depends on: M3-S11-T06
- Implements: SNP-11, SNP-12, SNP-45
- Read: docs/specs/workspaces/snapshot.md section 4.4, the items "Nested repository with commits" and "Nested repository without a commit"
- Files: create `src/supervisor/snapshot/nested.ts`; create `src/supervisor/snapshot/nested.test.ts`; change `src/shared/snapshot-report.ts`; change `src/supervisor/snapshot/snapshot.ts`; change `src/controller/snapshot/save-work.ts`; change `tests/e2e/snapshot.test.ts`

**Goal.** The files and the commits of each nested repository and submodule go into the saved work, or the report names the repository as an omitted item.

**Steps**
1. In `nested.ts`, export `findNested(repo: string): Promise<string[]>`. It walks the working tree and returns each directory that has a `.git` file or directory, at each depth, sorted by path. Ignored directories are not in the list.
2. Add `nested: { number: number; path: string; report: SnapshotReport }[]` to `SnapshotReport`. The numbers start at 1. The list is flat: a nested repository in a nested repository has its own number.
3. For each nested path, call `takeSnapshot` in that directory with the same limit. `known` is empty, because the mirror does not have these commits.
4. Give the path of each nested repository to the capture as a path to skip if the repository has no commit. Its files come from its own snapshot.
5. If the report of a nested repository is `failed`, add an `OmittedItem` with its path, the type `nested repository` and its cause. If it is `incomplete`, add its omitted items with the path in front.
6. If the tree has a commit identifier (mode `160000`) at a path without a successful nested report, add an omitted item with the cause `only the commit identifier is saved` (SNP-12).
7. In `save-work.ts`, copy the references of the nested repository from its directory in the workspace to `nested/<number>/<name>`, with the same incoming and transaction steps. `fetchFromWorkspace` takes the directory as a parameter.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-11: nested repositories with and without a commit are saved` | `src/supervisor/snapshot/nested.test.ts` | A nested repository without a commit, one with two commits and a submodule each give a complete nested report with the file contents and the commits. |
| `SNP-12: a repository with only its identifier is an omitted item` | same | The nested snapshot is made to fail for a repository with one commit. The report names its path. |
| `SNP-45: a damaged nested repository is an omitted item` | same | The object directory of a nested repository is damaged. The report gives the path and the cause, the other files are saved, and the result is `incomplete`. |
| `SNP-11: the mirror has the files and commits of each nested repository` | `tests/e2e/snapshot.test.ts` | The three forms of the first test in a workspace. `git -C <mirror> show refs/mindhead/<id>/nested/<n>/snapshot:<file>` prints each file. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/nested.test.ts
bun test tests/e2e/snapshot.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A checkpoint still reports each nested repository as an omitted item (SNP-67). The tests of M3-S10 pass without a change.
- [ ] The controller uses the nested path only as an argument of git in the container, never as a path on its own machine.

**Common mistakes.** The path comes from the agent. A nested path that leads out of `/workspace` through a link is refused, not followed.

### M3-S11-T08 Save the data of Git LFS files

- Size: medium
- Depends on: M3-S11-T07
- Implements: SNP-47
- Read: docs/specs/workspaces/snapshot.md section 4.4, the item "Git LFS file"
- Files: create `src/supervisor/snapshot/lfs-list.ts`; create `src/supervisor/snapshot/lfs-list.test.ts`; change `src/shared/snapshot-report.ts`; change `src/controller/snapshot/save-work.ts`; change `tests/e2e/snapshot.test.ts`

**Goal.** The contents of a Git LFS file that only the workspace has are beside the mirror before the saved work counts as complete.

**Steps**
1. In `lfs-list.ts`, export `listLfsData(repo: string, refs: SnapshotRef[], known: string[], limitBytes: number): Promise<Outcome<{ objects: { oid: string; size: number; path: string }[]; omitted: OmittedItem[] }, "git_failed">>`.
2. Find the pointers in each commit of `refs` that is not in `known`: list the objects with `git rev-list --objects`, read each blob of at most 1024 bytes with `git cat-file --batch`, and parse the pointer format (`version https://git-lfs.github.com/spec/v1`, `oid sha256:<64 hex>`, `size <n>`).
3. If the data of a pointer is not in `.git/lfs/objects/<2>/<2>/<oid>`, add an omitted item with the type `Git LFS file` and the cause `its data is not in the workspace`, but only if the commit is new in the workspace.
4. If the size is above the large-file limit, add an omitted item with its size.
5. Add `lfs: { oid: string; size: number }[]` to `SnapshotReport`, also for nested reports.
6. In `save-work.ts`, before the reference transaction, call `copyLfsFromWorkspace(workspaceId, objects)` of `src/controller/git-flow/lfs.ts` (M3-S10). It reads the data with `<engine> exec`, checks the hash of each file, and stores it beside the mirror. It sends only the objects that are absent there.
7. A wrong hash or a missing object gives `failure("copy_failed", ...)`. A lost answer gives `unknown`. In the two cases, the old saved work stays.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-47: the list has the new Git LFS data` | `src/supervisor/snapshot/lfs-list.test.ts` | A commit with a new pointer and its data in `.git/lfs/objects` gives one object. A pointer that is in `known` gives none. |
| `SNP-47: absent and large data are omitted items` | same | A new pointer without data, and one above a small limit, give two omitted items with the paths. |
| `SNP-47: the full contents are beside the mirror` | `tests/e2e/snapshot.test.ts` | The agent commits a Git LFS file of 2 MiB. After `saveRunningWork`, the object store of the project has a file with the same SHA-256. |
| `SNP-47: data with a wrong hash is refused` | `src/controller/snapshot/save-work.test.ts` | The test engine returns other bytes. The result is `failure` `copy_failed` and the references do not change. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/lfs-list.test.ts src/controller/snapshot/save-work.test.ts
bun test tests/e2e/snapshot.test.ts
bun run check
```

Expected: `0 fail` in the two runs; exit code 0.

**Done when**
- [ ] The Git LFS data has one store beside the mirror, the one of M3-S10.
- [ ] The controller starts no Git LFS program that a repository names.

**Common mistakes.** The object identifier comes from the agent. Examine it with `^[0-9a-f]{64}$` before it becomes a part of a path.

### M3-S11-T09 Do a snapshot run of a stopped workspace

- Size: medium
- Depends on: M3-S11-T08
- Implements: SNP-39, SNP-40, SNP-41, SNP-50
- Read: docs/specs/workspaces/snapshot.md section 4.6, the paragraphs about the snapshot run; docs/specs/workspaces/lifecycle.md section 5 "States and transitions", the last three paragraphs before LFC-1
- Files: create `src/controller/snapshot/snapshot-run.ts`; create `src/controller/snapshot/snapshot-run.test.ts`; change `src/shared/records/workspace.ts`; change `src/controller/snapshot/save-work.ts`; create `tests/e2e/snapshot-run.test.ts`

**Goal.** The controller saves the work of a workspace in `stopped` or `error`. It runs the main container for a short time, starts no agent, and stops the container again.

**Steps**
1. Add two optional fields to the workspace record: `snapshotRun?: { operationId: string; startedAt: number }` and `savedWork?: SavedWork & { valid: boolean }`.
2. In `snapshot-run.ts`, export `runForSnapshot(workspaceId: string, operationId: string): Promise<Outcome<SavedWork, "snapshot_failed" | "copy_failed" | "container_failed">>`. It works as an operation of `runOperation` (M0-S2).
3. Store `snapshotRun` first (SNP-50). Do not change the stored state.
4. If the engine says that the main container is absent, make it again with `createWorkspaceObjects` (M2-S1) and the same volumes. Start only the main container: no gate and no engine container.
5. Call `auditWorkspace` (M2-S2). Continue only on `success`. Then open the link and call `saveRunningWork` of `src/controller/snapshot/save-work.ts`. Send no `term.open`.
6. In each case, also after a failure, stop the main container, read that it does not run, then delete `snapshotRun`. If the stop gives `unknown`, keep `snapshotRun` and return `unknown`.
7. In `save-work.ts`, export `saveWork(workspaceId, operationId)`. It calls `saveRunningWork` for `running`, and `runForSnapshot` for `stopped` and `error`. After a success it stores `savedWork` with `valid: true`. `startWorkspace` (M2-S7) sets `valid: false` before it starts a main container.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-39 SNP-40: a stopped workspace is saved without an agent` | `tests/e2e/snapshot-run.test.ts` | Write a file without a commit, stop the workspace, call `saveWork`. The mirror has the file, and the list of terminals of the run was empty. |
| `SNP-39: a workspace whose main container is absent is saved` | same | Remove the container with the engine, then call `saveWork`. The mirror has the file. |
| `SNP-39: a workspace in error is saved` | `src/controller/snapshot/snapshot-run.test.ts` | A workspace in `error` gets a run, and the stored state stays `error`. |
| `SNP-41: the container is stopped again after the run` | same | After a complete and after an incomplete snapshot, the test engine shows no container that runs, and the stored state is `stopped`. |
| `SNP-50: the mark is in the store before the first engine command` | same | The test engine reads the store at its first command. The record has `snapshotRun`. |

**Acceptance**

```sh
bun test src/controller/snapshot/snapshot-run.test.ts
bun test tests/e2e/snapshot-run.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code path of `runForSnapshot` calls `term.open` or changes the agent-start mark.
- [ ] The reconciliation ignores a main container whose record has `snapshotRun`.

**Out of scope.** The audit that fails and the interrupted run (T10).

### M3-S11-T10 End a snapshot run that fails or is interrupted

- Size: small
- Depends on: M3-S11-T09
- Implements: SNP-51, SNP-52
- Read: docs/specs/workspaces/snapshot.md section 5 "Snapshot run"; docs/specs/workspaces/lifecycle.md section 4.8
- Files: change `src/controller/snapshot/snapshot-run.ts`; change `src/controller/snapshot/snapshot-run.test.ts`; change the start sequence of the controller; change `tests/e2e/snapshot-run.test.ts`

**Goal.** A main container that failed the audit does not continue, and a new controller stops the run that an old one left.

**Steps**
1. If `auditWorkspace` gives `failure` or `unknown`, stop the main container before any other request, and return `failure("snapshot_failed", ...)` with the failed checks in the message.
2. Export `endInterruptedRuns(hostId: string): Promise<Outcome<string[], "container_failed">>`. For each workspace record of the host with `snapshotRun`, it stops the main container, reads that it does not run, then deletes `snapshotRun`. It returns the workspace identifiers.
3. Call `endInterruptedRuns` when a host becomes `online`, before the reconciliation of that host. Thus the reconciliation does not see the container as a workspace that runs.
4. Make the operation of an interrupted run end with the result `unknown` in the store. Do not start the run again: the removal needs a new request.
5. If the host does not answer, keep `snapshotRun` and try again at the next successful host check.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-52: an audit that fails stops the container and fails the snapshot` | `src/controller/snapshot/snapshot-run.test.ts` | The test engine reports an added capability. The result is `failure`, the container does not run, and no `repo.snapshot` was sent. |
| `SNP-52: an audit without an answer also fails the snapshot` | same | The audit data is not known. The result is `failure` and the container is stopped. |
| `SNP-51: a host without an answer keeps the mark` | same | `endInterruptedRuns` with an engine that does not answer gives `unknown`, and the record keeps `snapshotRun`. |
| `SNP-51: a new controller stops the run of the old one` | `tests/e2e/snapshot-run.test.ts` | End the controller process with `SIGKILL` during the run and start a new one. The main container does not run, the stored state is `stopped`, and no agent process started. |

**Acceptance**

```sh
bun test src/controller/snapshot/snapshot-run.test.ts
bun test tests/e2e/snapshot-run.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `endInterruptedRuns` runs before the reconciliation of the same host.
- [ ] The stored state is the same before and after an interrupted run.

### M3-S11-T11 Write the removal record

- Size: medium
- Depends on: M3-S11-T10
- Implements: SNP-26, SNP-27, SNP-28
- Read: docs/specs/workspaces/snapshot.md section 4.5; docs/specs/interfaces/server-interface.md section 5 table row `Removal`
- Files: change `src/shared/records/removal.ts`; create `src/shared/actor.ts`; create `src/controller/snapshot/removal-record.ts`; create `src/controller/snapshot/removal-record.test.ts`

**Goal.** One function replaces the records of a workspace by a removal record that tells where the saved work is or what is lost.

**Steps**
1. Make sure that the removal record has these fields, and add the absent ones as optional: `id`, `name`, `projectId`, `hostId`, `taskId`, `at`, `by`, `why`, `state`, `hostLost`, `mirror`, `saved` (the prefix `refs/mindhead/<id>/`), `omitted`, `lossConfirmed`, `failure`, and `report` (the `SnapshotReport`, which a recovery needs).
2. In `src/shared/actor.ts`, export `type Actor = { kind: "person"; via: "cli" | "window" } | { kind: "agent" | "orchestrator"; workspaceId: string } | { kind: "automatic"; name: string }`, if no earlier sprint has this type. In `removal-record.ts`, export `makeRemovalRecord(workspace: WorkspaceRecord, input: { by: Actor; why?: string; at: number; savedWork: SavedWork | null; failure?: string; lossConfirmed: boolean; hostLost: boolean; mirror: string }): RemovalRecord`. The function is pure.
3. With `savedWork: null`, `saved` is absent and `report` is absent. The record then tells that there is no saved work (SNP-28). `failure` has the cause, if there is one.
4. Export `replaceWorkspaceByRemoval(store, record: RemovalRecord): Outcome<true, "not_found" | "write_failed">`. In one store transaction, it deletes the workspace record and each record that belongs to the workspace (table 8 of `docs/specs/interfaces/data-model.md`, row Workspace), and writes the removal record.
5. Export `removalAnswer(record: RemovalRecord): Removal` with the fields of the type `Removal` of the server interface. `mirror` is the absolute path of the mirror.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-26: the answer is enough to read the files` | `src/controller/snapshot/removal-record.test.ts` | With a real mirror, `git -C <mirror> show <saved>snapshot:<file>` prints the file. Only the values of `removalAnswer` are used. |
| `SNP-27: the record keeps the reference and the omitted items` | same | Save a record with one omitted item, close the store and open it again. The two values are the same. |
| `SNP-28: a removal without saved work says so` | same | With `savedWork: null` and a failure, the record has no `saved`, has the failure and `lossConfirmed: true`. |
| `SNP-27: the store has the workspace or the removal record` | same | A write that fails at each step of the transaction leaves all old records and no removal record. |

**Acceptance**

```sh
bun test src/controller/snapshot/removal-record.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `replaceWorkspaceByRemoval` is the only place that deletes a workspace record together with its records.
- [ ] A removal record of an older schema, without the new fields, still loads.

**Out of scope.** The deletion of the containers and the volumes, and the command `mindhead rm` (M3-S12).

### M3-S11-T12 List, keep and delete saved work

- Size: medium
- Depends on: M3-S11-T11
- Implements: SNP-61, SNP-62, SNP-63, SNP-69
- Read: docs/specs/workspaces/snapshot.md section 4.5; docs/specs/interfaces/command-line.md section 4, the rows `removed` and `removed rm`
- Files: create `src/controller/snapshot/saved-work-list.ts`; create `src/controller/snapshot/saved-work-list.test.ts`; create `src/server/methods/removal.ts`; create `src/cli/commands/removed.ts`; create `src/cli/commands/removed.test.ts`; create `src/testing/run-with-answer.ts`

**Goal.** A person sees each saved work with its size and deletes the selected one. Nothing else deletes it.

**Steps**
1. In `saved-work-list.ts`, export `listRemovals(): Promise<Outcome<(Removal & { bytes: number | null })[], "store_failed">>`. The size comes from `git rev-list --objects --disk-usage <references below the prefix> --not <all other references>` in the mirror, plus the Git LFS data of the report. A size that cannot be read is `null`, and the client shows `not known`.
2. Use `effectIdentifier(effect)` of `src/shared/effect.ts` (M3-S2) for the effect of a deletion: one item for the removal record and one for each git reference.
3. Create `src/testing/run-with-answer.ts` with `runWithAnswer(argv: string[], answers: string[], options?): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>`, if M3-S2 has no such helper. It runs a program in a pseudo terminal of `Bun.spawn` and types one answer after each question that ends in `[y/N]`. Its main part takes `<answer> -- <program> <arguments>`, so that a shell script can use it.
4. Export `deleteRemoval(id: string, options: { work: boolean; loss: boolean; effect: string }, actor: Actor)`. Refuse each actor that is not a `person` with `failure("not_a_person")`. With `work` and without `loss`, give `failure("loss-not-confirmed")`. With a different effect identifier, give `failure("effect-changed")`.
5. With `work`, delete all references below `refs/mindhead/<id>/` in one `git update-ref --stdin` transaction, then the record. Without `work`, delete only the record.
6. Add the server methods `removal.list` and `removal.delete`, and the commands `mindhead removed` (columns: workspace, project, time, git reference, size) and `mindhead removed rm <workspace> [--work]`. The command shows the effect and asks before it sends `loss: true`.
7. Make sure that no cleanup of the mirror names `refs/mindhead/`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-61: saved work stays for a year` | `src/controller/snapshot/saved-work-list.test.ts` | Set the test clock one year later, start the controller tasks, and run `git gc --prune=now` in the mirror. The file can still be read. |
| `SNP-62: the list has the workspace, the time and the size` | same | Two saved works of different sizes give two rows with the name, the time and a size above 0. |
| `SNP-63: only a person can delete saved work` | same | `deleteRemoval` from an agent, an orchestrator and an automatic operation gives `failure`, and the references stay. |
| `SNP-69: a deletion removes only the selected saved work` | same | Delete one of two. Its references are absent and the other ones stay. |
| `SNP-62 SNP-69: the command lists and deletes` | `src/cli/commands/removed.test.ts` | In a real process, `mindhead removed` prints the two rows. `mindhead removed rm <name> --work` through `runWithAnswer` with the answer `n` deletes nothing, and with `y` deletes the references. |

**Acceptance**

```sh
bun test src/controller/snapshot/saved-work-list.test.ts src/cli/commands/removed.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The build tree has one `effectIdentifier`, and `deleteRemoval` takes the `Actor` of `src/shared/actor.ts`.
- [ ] No timer and no age limit deletes a reference below `refs/mindhead/`.

### M3-S11-T13 Put saved work back into a repository

- Size: medium
- Depends on: M3-S11-T12
- Implements: SNP-65
- Read: docs/specs/workspaces/snapshot.md section 4.5, the paragraphs about the recovery, and section 4.3
- Files: create `src/supervisor/snapshot/recover.ts`; create `src/supervisor/snapshot/recover.test.ts`

**Goal.** A function of the supervisor makes the files, the index, the commits, the stashes and the nested repositories of a saved report again.

**Steps**
1. In `recover.ts`, export `recoverWork(repo: string, report: SnapshotReport, branch: string): Promise<Outcome<true, "git_failed" | "bad_report" | "not_empty">>`. The commits of the report are already in the repository below `refs/mindhead/recovery/<name>`.
2. Refuse a repository that has files other than `.git`, with `failure("not_empty", ...)`.
3. Set the branch `branch` to `report.head` and make it the present branch. If `head` is `null`, the branch has no commit.
4. Write the files of the tree of `report.snapshot` with `git read-tree` and `git checkout-index -a` through a temporary index. Then make the real index from the tree of `report.index`, or from the tree of `report.head` if there are no staged differences. Files that were not in a commit are thus again without a commit.
5. Make each `branches/<name>` a local branch and each `tags/<name>` a tag. Make the stashes with `git stash store`, from the highest number down to 0, so that the sequence is the same.
6. For each nested entry, make the directory, run `git init`, and call the same function there with its own report. Refuse a path that is absolute, contains `..`, or goes through a link.
7. Use `safeGitArguments` of `src/supervisor/snapshot/capture.ts` for each git command. For Git LFS files, write the contents of `.git/lfs/objects`.
8. Compare at the end: call `takeSnapshot` and compare its trees with the report. A difference gives `failure("git_failed", ...)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-65: the files, the index, the commits and the stashes are the same` | `src/supervisor/snapshot/recover.test.ts` | A repository with two commits, a staged file, a file with two versions, an untracked file, a second branch and two stashes. After the recovery, `git status --porcelain`, `git stash list` contents and all file checksums are the same. |
| `SNP-65: a nested repository comes back with its commits` | same | A nested repository with one commit and one changed file is the same after the recovery. |
| `SNP-65: a bad nested path is refused` | same | A report with the path `../x` gives `failure` `bad_report`, and no file exists outside the repository. |
| `SNP-65: a git command that fails gives failure` | same | A missing commit gives `failure` `git_failed`. |

**Acceptance**

```sh
bun test src/supervisor/snapshot/recover.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The recovery uses the fields `head`, `index` and `snapshot` of the report and does not guess them from the parents of a commit.
- [ ] A staged deletion is staged again after the recovery.

**Common mistakes.** If the snapshot equals the last commit, there are no changes. Do not take the parent of that commit as the branch.

### M3-S11-T14 Make a new workspace from saved work

- Size: medium
- Depends on: M3-S11-T13
- Implements: SNP-64, SNP-66
- Read: docs/specs/workspaces/snapshot.md section 4.5, the last paragraph; docs/specs/interfaces/server-interface.md section 5, the row `workspace.fromRemoval`
- Files: create `src/controller/snapshot/recover-work.ts`; create `src/controller/snapshot/recover-work.test.ts`; create `tests/e2e/recover-work.test.ts`; change `src/controller/lifecycle/` (the checkout step of the start); change `src/server/methods/removal.ts`; change `src/cli/commands/new.ts`

**Goal.** `mindhead new --from-removed <workspace> "<task>"` starts a new agent on the saved work of a removed workspace.

**Steps**
1. In `recover-work.ts`, export `createFromRemoval(removedId: string, input: CreateWorkspaceInput, actor: Actor): Promise<Outcome<WorkspaceRecord, "not_found" | "no_saved_work" | "project_absent">>`. The project comes from the removal record. Store `recoveryOf: removedId` in the new workspace record before the start.
2. In the checkout step of `startWorkspace` (M2-S7), if the record has `recoveryOf`, do the recovery in the place of the usual checkout. The branch has the name `mindhead/<new workspace name>` and starts at `report.head`.
3. Send the commits of the saved references from the mirror directly into the code volume, below `refs/mindhead/recovery/`, with the handover transfer of M3-S9. Send the Git LFS data with the transfer of M3-S10. Never put them into the repository volume (GIT-17).
4. Send the report to the supervisor as a parameter of `repo.init`. The supervisor calls `recoverWork` of `src/supervisor/snapshot/recover.ts`.
5. If the transfer or `recoverWork` gives `failure` or `unknown`, end the start as a failed start with the cause. Do not open the agent terminal (SNP-66).
6. Add the server method `workspace.fromRemoval` and the option `--from-removed <workspace>` of `mindhead new`. If more than one removal record has the name, print each one with its time and identifier and start nothing.
7. The recovery deletes no reference of the saved work.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SNP-64: a command makes a new workspace from saved work` | `tests/e2e/recover-work.test.ts` | Save a workspace with a commit, a staged file, a new file, a stash and a nested repository. Replace its records with `replaceWorkspaceByRemoval`. Run `mindhead new --from-removed <name> "$ git status --porcelain"`. The new workspace is `running` with the same items, and the saved references stay. |
| `SNP-66: a copy that stops shows its cause and starts no agent` | `src/controller/snapshot/recover-work.test.ts` | The transfer ends in the middle. The start fails, the explanation has the cause, and no `term.open` was sent. |
| `SNP-66: a copy with a lost answer starts no agent` | same | The transfer gives `unknown`. No `term.open` was sent. |
| `SNP-64: a removal record without saved work is refused` | same | The result is `failure` `no_saved_work`, and no workspace record exists. |

**Acceptance**

```sh
bun test src/controller/snapshot/recover-work.test.ts
bun test tests/e2e/recover-work.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An interrupted start of such a workspace continues with the recovery, because `recoveryOf` is in the store.
- [ ] `mindhead new --help` names `--from-removed`.

### M3-S11-T15 Show the snapshot in a demonstration

- Size: small
- Depends on: M3-S11-T14
- Implements: none
- Read: docs/build/conventions.md sections 7 and 8
- Files: create `scripts/dev/demo-m3-s11.ts`

**Goal.** One script shows a snapshot of a workspace, its report, the list of the saved work and a recovery.

**Steps**
1. Start `mindhead serve` on a temporary `MINDHEAD_HOME`, add the local host and a project from a temporary bare repository. Use the `mindhead` command for each step that has one.
2. Step 1: start a workspace with the scripted harness. Its prompt makes a commit, a staged file, an untracked file, a stash, a nested repository and a file with the mode `000`.
3. Step 2: call `saveWork` on the running workspace. Print the result `incomplete` and the omitted item. Print the references of `git for-each-ref refs/mindhead/<id>/`.
4. Step 3: run `mindhead stop`, then call `saveWork` again. Print that the stored state is `stopped` and that no container of the workspace runs.
5. Step 4: call `replaceWorkspaceByRemoval`, then run `mindhead removed` and print its table.
6. Step 5: run `mindhead new --from-removed`, wait for `running`, and print `git status --porcelain` and `git stash list` of the new workspace.
7. Remove all engine objects with the controller label of the demonstration. Print `STEP <n> OK: <text>` for each step and `M3-S11 DEMO PASSED` as the last line. Exit with 1 at the first step that fails.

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
- [ ] The script calls a controller function only for `saveWork` and `replaceWorkspaceByRemoval`. M3-S12 gives the command for them.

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
