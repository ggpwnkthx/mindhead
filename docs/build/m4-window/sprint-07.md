# M4-S7 Review: files, changes and notes

Milestone: M4 window
Sprint: M4-S7
Depends on: M4-S6
Requirements: CLS 28-35, 54-55; REV 1-26, 51-52, 58-59
Specifications: docs/specs/window/client-state.md, docs/specs/window/review.md
Tasks: 15
New dependencies: codemirror, @codemirror/state, @codemirror/view (the file editor, table of conventions.md section 2)

## Goal

A person opens the views Changes and Files of an agent and sees what the agent did.
They can undo one change without a loss of work, edit a file next to an agent that also edits it, and write notes that go to the agent as one message.
Before this sprint, the window shows the conversation and the terminal, but no file.

## Prerequisites

A Chromium browser and rootless Podman are on the machine.

The cards use these exported names of earlier sprints. The `grep` commands show that each one exists.

```sh
bun run check
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
grep -c "\bdeliverText\b" src/controller/delivery/deliver-text.ts
grep -c "\baddQueueEntry\b" src/controller/delivery/message-queue.ts
grep -c "\brequestSupervisor\b" src/controller/link-messages/requests.ts
grep -c "\bcatalog\b" src/server/catalog.ts
grep -c "\bdefineMethod\b" src/server/catalog.ts
grep -c "\bvisibleCharacters\b" src/shared/visible-characters.ts
grep -c "\bmakeCheckpoint\b" src/supervisor/checkpoints.ts
grep -c "\bsendEvent\b" src/supervisor/events.ts
grep -c "\bhandleRequest\b" src/supervisor/request-handlers.ts
grep -c "\bbrowserSuite\b" src/testing/browser.ts
grep -c "\bforEachTarget\b" src/testing/e2e-target.ts
grep -c "\brenderWindow\b" src/testing/render-window.tsx
grep -c "\bstartWindowServer\b" src/testing/window-server.ts
grep -c "\buseClientState\b" src/window/client-state/client-store.ts
grep -c "\bErrorMessage\b" src/window/client-state/error-message.tsx
grep -c "\bcallServer\b" src/window/client-state/server-call.ts
grep -c "\bStaleMark\b" src/window/client-state/stale-mark.tsx
grep -c "\bagentViews\b" src/window/navigation/agent-page.tsx
grep -c "\bDialog\b" src/window/navigation/dialog.tsx
grep -c "\bopenPage\b" src/window/navigation/router.ts
grep -c "\buseUnsentText\b" src/window/navigation/unsent-text.ts
grep -c "\breadPreference\b" src/window/navigation/view-preferences.ts
```

Expected: `bun run check` exits with 0; each `grep` prints a count above 0.

## Deliveries

- D1: The Changes view lists each changed file against the base and shows the diff of one file with its cut, its type of change and visible signs (M4-S7-T01, M4-S7-T02, M4-S7-T03, M4-S7-T04, M4-S7-T05).
- D2: A person can undo a hunk or a file. An undo point exists before the file changes, and the window names it (M4-S7-T06, M4-S7-T07).
- D3: A note is tied to a line and a side of the diff, stays in the store, and goes to the agent in one message with quoted text (M4-S7-T08, M4-S7-T09, M4-S7-T10, M4-S7-T11).
- D4: The Files view shows the tree and the files, with failures as failures (M4-S7-T12).
- D5: Open files stay open across a reload, follow each change of the agent, and never lose a file draft (M4-S7-T12, M4-S7-T13, M4-S7-T14).
- D6: `bun scripts/dev/demo-m4-s7.ts` shows an undo and a sent note in a real workspace (M4-S7-T15).

## Tasks

### M4-S7-T01 List the changed files of a workspace

- Size: medium
- Depends on: none
- Implements: REV-6, REV-7
- Read: docs/specs/window/review.md section 4.2 "The base and the diff"; docs/specs/interfaces/server-interface.md table 22 row `repo.diff` and table 16 row `ChangedFile`
- Files: create `src/supervisor/review/changes.ts`; create `src/supervisor/review/changes.test.ts`; create `src/server/review-methods.ts`; change `src/server/catalog.ts`; create `tests/e2e/review.test.ts`

**Goal.** The call `repo.diff` without a path gives the list of all changed files of a real workspace against its base.

**Steps**
1. In `changes.ts`, export `runGit(repository: string, args: string[]): Promise<Outcome<Uint8Array, "git_failed">>`. It runs `git --no-optional-locks -c core.fsmonitor=false -c core.hooksPath=/dev/null -c core.quotePath=false` with the working directory `repository`. A program that ends with an error gives `failure`. A run above 50 seconds ends and gives `unknown` with the cause `timeout`.
2. Export `findBase(repository: string, recorded: string, mainBranch: string): Promise<Outcome<string, "git_failed">>`. It takes `git merge-base HEAD refs/remotes/origin/<mainBranch>`. It returns that commit if `recorded` is an ancestor of it (`git merge-base --is-ancestor`, exit code 0), else `recorded`. If the reference is absent (`git show-ref --verify`, exit code 1), it returns `recorded`.
3. Export `listChanges(repository: string, base: string): Promise<Outcome<{ base: string; version: string; files: ChangedFile[]; cut: boolean }, "git_failed">>`. Tracked files come from `git diff --raw --numstat -z --find-renames --no-ext-diff --no-textconv <base> --`. Untracked files come from `git ls-files --others --exclude-standard -z` with the status `added`.
4. Fill `ChangedFile` with `path`, `oldPath` for a rename, `status`, `additions`, `deletions` and `binary`. `hash` is the SHA-256 in hexadecimal of the old mode, the new mode and the present bytes of the file. For a deleted file, use its old object identifier. `version` is the SHA-256 of `base` and all pairs of path and hash. Sort by path.
5. Register the request `repo.diff` with `handleRequest(name: string, params: ZodType, run)` of `src/supervisor/request-handlers.ts` (M2-S5), on the repository `/workspace`. The recorded base and the main branch are the values that the supervisor keeps from `repo.init` and `repo.base` (M2-S7).
6. Create `src/server/review-methods.ts` with `reviewMethods: readonly CatalogEntry[]`. Make the entry `repo.diff` with `defineMethod({ name, class, params, result, run })` of `src/server/catalog.ts` (M4-S1), class `Read`. It passes the request on with `requestSupervisor(workspaceId: string, name: string, params: object): Promise<Outcome<unknown, string>>` of `src/controller/link-messages/requests.ts` (M2-S5). Put `reviewMethods` into `catalog: readonly CatalogEntry[]` of `src/server/catalog.ts` (M4-S1).
7. In the end-to-end test, start one workspace in `forEachTarget(subject, tests)` of `src/testing/e2e-target.ts` (M1-S1). Its prompt makes a commit, stages a second file, changes a third file, adds a new file, and adds an ignored file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-6: the list has committed, staged and unstaged changes` | `src/supervisor/review/changes.test.ts` | In a real repository with one change of each type, the paths are the same as the ones that the test made. A second list has the same `version`. |
| `REV-7: the list has untracked files and no ignored files` | same | A new file is there with the status `added`. A file that `.gitignore` names is absent. |
| `REV-6: a failed or late git command is not an empty list` | same | A damaged `.git/HEAD` gives `failure`. A `git` stand-in in `PATH` that hangs gives `unknown` after the test sets the limit to 100 ms. |
| `REV-6 REV-7: repo.diff lists the work of the agent` | `tests/e2e/review.test.ts` | The call `repo.diff` gives the four changed files of the agent and not the ignored one. |

**Acceptance**

```sh
bun test src/supervisor/review/changes.test.ts
bun test tests/e2e/review.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `listChanges` does not change the index: the hash of `.git/index` is the same before and after.
- [ ] No function of `changes.ts` returns `[]` after a failed command.
- [ ] `catalog` has exactly one entry `repo.diff`.

**Out of scope.** The diff text of one file (M4-S7-T02). The view (M4-S7-T03).

**Common mistakes.** The paths come from an agent. Read the output with NUL separators and pass a path only after `--`. If M3-S10 already registered `repo.diff` for `mindhead diff`, replace its body and keep one handler.

### M4-S7-T02 Read the diff of one file

- Size: medium
- Depends on: M4-S7-T01
- Implements: REV-9, REV-11, REV-52
- Read: docs/specs/window/review.md section 4.2 "The base and the diff"
- Files: create `src/supervisor/review/file-diff.ts`; create `src/supervisor/review/file-diff.test.ts`; change `src/supervisor/review/changes.ts`; change `src/supervisor/review/changes.test.ts`; create `src/shared/diff.ts`; create `src/shared/diff.test.ts`

**Goal.** The call `repo.diff` with a path gives the diff of this file, its type of change and a mark for a cut.

**Steps**
1. In `changes.ts`, add `LISTED_FILES_LIMIT = 5000 // REV-52`. `listChanges` returns the first 5000 files, sets `cut: true`, and gives the number of all changed files in the additional field `total: number`.
2. In `listChanges`, give `status` one of these words: `added`, `deleted`, `modified`, `renamed`, `mode` (only the permission changed), `link` (git mode 120000 on one side) and `nested` (git mode 160000, or an untracked directory that has a `.git`).
3. In `file-diff.ts`, export `readFileDiff(repository: string, base: string, path: string): Promise<Outcome<{ text: string; size: number; cut: boolean }, "git_failed" | "not_changed">>`. Use `git diff --find-renames --no-ext-diff --no-textconv <base> -- <path>`. For an untracked file, use `git diff --no-index -- /dev/null <path>`, for which exit code 1 is a success.
4. Set `FILE_DIFF_LIMIT_BYTES = 4 * 1024 * 1024 // REV-11`. A larger diff ends at the last full line before the limit, with `cut: true`. `size` is always the number of bytes of the full diff.
5. Give `repo.diff` with `path` the fields `base`, `version`, `files` with the one file, `text`, `cut` and the additional field `size`. Without `path`, omit `text`.
6. In `src/shared/diff.ts`, export `parseFileDiff(text: string): DiffHunk[]` with `type DiffHunk = { header: string; oldStart: number; newStart: number; lines: { kind: "same" | "added" | "deleted"; oldLine?: number; newLine?: number; text: string }[] }`. The function has no other effect.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-9: each change without lines has its type` | `src/supervisor/review/file-diff.test.ts` | A renamed file, a new permission, a changed picture, a new link and a changed nested repository give `renamed`, `mode`, `modified` with `binary: true`, `link` and `nested`. |
| `REV-11: a diff of 4 MiB is full and a larger diff is cut` | same | A diff of exactly 4194304 bytes has `cut: false`. One line more gives `cut: true`, `size` with the real number, and a text that ends with a full line. |
| `REV-52: the list stops at 5000 files` | `src/supervisor/review/changes.test.ts` | 5001 new files give 5000 entries, `cut: true` and `total` 5001. |
| `REV-9 REV-11: parseFileDiff gives the line numbers of the two sides` | `src/shared/diff.test.ts` | A diff with two hunks gives each line its kind and the correct old and new number. A text without a hunk gives an empty list. |

**Acceptance**

```sh
bun test src/supervisor/review/file-diff.test.ts
bun test src/supervisor/review/changes.test.ts
bun test src/shared/diff.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two limits are named constants with their requirement.
- [ ] `src/shared/diff.ts` imports nothing.

**Common mistakes.** `git diff --no-index` exits with 1 for a difference. Only an exit code above 1 is a failure.

### M4-S7-T03 Show the changed files in the Changes view

- Size: medium
- Depends on: M4-S7-T02
- Implements: REV-8, REV-10, REV-51, REV-52
- Read: docs/specs/window/review.md section 4.2 "The base and the diff"
- Files: create `src/window/review/changes-view.tsx`; create `src/window/review/changes-view.test.tsx`; create `src/window/review/review.css`; change `src/window/navigation/agent-page.tsx`

**Goal.** The view Changes of an agent shows the base and the list of all changed files, and a failed read as a failure.

**Steps**
1. Create `ChangesView({ workspaceId })`. Put it into the table `agentViews` of `src/window/navigation/agent-page.tsx` (M4-S3) for the view `changes`, in the place of the empty part.
2. At its start, call `repo.diff` without a path, through `callServer(method: string, params: object): Promise<Outcome<unknown, string>>` of `src/window/client-state/server-call.ts` (M4-S2).
3. On `success`, show the branch of the workspace, the first 12 characters of `base` with the full commit identifier in the `title`, and one row for each file: status in a word, path, number of added and deleted lines.
4. On `failure`, show `ErrorMessage` of `src/window/client-state/error-message.tsx` (M4-S2) with the words of the error. On `unknown`, show the same with the words "Not known" and the cause. The two have a control "Try again". Never show "No changes" for them.
5. Show "No changes" only for a `success` with an empty list.
6. If `cut` is `true`, show below the list: "<total - 5000> more changed files are not in this list."
7. When the person opens a row, put the path into the page address as `#/agents/<workspace id>/changes?file=<path>` with `openPage(address: string): void` of `src/window/navigation/router.ts` (M4-S3), and call `repo.diff` with this path. Do not call it for a file that is not open.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-8: the view shows the branch and the base` | `src/window/review/changes-view.test.tsx` | With `renderWindow(element, options: { state: object; methods: Record<string, unknown> })` of `src/testing/render-window.tsx` (M4-S2) and a set answer, the branch and the commit identifier are on the page. After an answer with a new base, the new one is there. |
| `REV-10: a failed read is not an empty list` | same | An answer with `git-failed`, and then no answer, show the cause and "Try again". The text "No changes" is absent each time. |
| `REV-51: only the open file has a request for its diff` | same | With 20 files, the list has 20 rows. The record of the calls has one call without a path, and one call with a path after a click on one row. |
| `REV-52: the view gives the number of the absent files` | same | An answer with 5000 files, `cut` and `total: 5001` shows "1 more changed files are not in this list." |

**Acceptance**

```sh
bun test src/window/review/changes-view.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The path of the open file is in the page address, so that a reload opens the same file.
- [ ] `changes-view.tsx` has one `switch` on the kind of the result, with `assertNever`.

**Out of scope.** The lines of a diff (M4-S7-T04).

### M4-S7-T04 Draw the diff of a file

- Size: medium
- Depends on: M4-S7-T03
- Implements: REV-9, REV-11, REV-12
- Read: docs/specs/window/review.md section 4.2 "The base and the diff"
- Files: create `src/window/review/file-diff.tsx`; create `src/window/review/file-diff.test.tsx`; change `src/window/review/changes-view.tsx`; change `src/window/review/review.css`

**Goal.** The open file shows its changed lines with the real characters of the file, and the person sees each cut.

**Steps**
1. Create `FileDiff({ file, text, size, cut })`. It draws `parseFileDiff(text)` of `src/shared/diff.ts` as a table with the old line number, the new line number, the sign `+`, `-` or a space, and the text of the line.
2. Give each added row a hidden word "added" and each deleted row a hidden word "deleted" for a screen reader, with the class `only-screen-reader`.
3. Show each line and each file name through `visibleCharacters(text: string): string` of `src/shared/visible-characters.ts` (M4-S6). It gives a visible sign for each control character, for example `␛` for U+001B, and `[U+202E]` for a direction character. Use it also in the rows of the file list.
4. For a file without changed lines, show one sentence: "Renamed from <oldPath>", "Permission changed", "Link changed", "Nested repository changed", "Picture or program file changed" or "Empty file added".
5. If `cut` is `true`, show above and below the lines: "This diff is cut at 4 MiB. Its full size is <size> bytes."
6. Draw at most 2000 lines at one time, and 2000 more when the person comes near the end. Show the number of the lines that are not drawn, with a control "Show all lines".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-9: a file without changed lines shows its type of change` | `src/window/review/file-diff.test.tsx` | Each of the six cases shows its sentence. |
| `REV-11: a cut diff shows the cut and the size` | same | With `cut: true` and `size: 5000000`, the message has the number. With `cut: false` and a diff of 4 MiB, there is no message. |
| `REV-12: control and direction characters are visible signs` | same | A line and a file name with U+202E and U+001B show the two signs, and the page has neither character. |

**Acceptance**

```sh
bun test src/window/review/file-diff.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No line of a diff goes into the page as HTML.
- [ ] The added and the deleted lines differ by a sign and a word, not only by a color.

**Common mistakes.** Do not call `visibleCharacters` on the text that later goes to the server (notes, undo). Only the display uses it.

### M4-S7-T05 Mark old diffs and viewed files

- Size: medium
- Depends on: M4-S7-T04
- Implements: REV-13, REV-14
- Read: docs/specs/window/review.md section 4.3 "The viewed mark"; docs/specs/window/client-state.md section 4 "Stale mark"
- Files: create `src/window/review/viewed-marks.ts`; create `src/window/review/viewed-marks.test.ts`; create `src/supervisor/review/change-event.ts`; create `src/supervisor/review/change-event.test.ts`; change `src/window/review/changes-view.tsx`; change `src/window/review/changes-view.test.tsx`

**Goal.** The person sees when the shown diff is old, and a viewed mark applies only to the changes that the person saw.

**Steps**
1. In `change-event.ts`, export `watchChanges(clock: Clock, list: () => ReturnType<typeof listChanges>, send: (data: object) => void): () => void`. Each second it compares `git status --porcelain=v2 -z` and the change times of the changed files with the last look, and starts no look before the last one ended. After a difference it calls `list` and sends the event `changes`.
2. The event `changes` has `version`, `files` (the number), `additions`, `deletions` and `touched` (the paths with a new hash, at most 100). If more than 100 paths changed, omit `touched`. Send it with `sendEvent(name: string, data: object): void` of `src/supervisor/events.ts` (M2-S6). The server state of M4-S1 has the data of the newest event `changes` as the field `changes` of each `Workspace` object (table 4 of Server interface, "change summary").
3. In `ChangesView`, compare the `version` of the state, from `useClientState<T>(select: (state: ClientState) => T): T` of `src/window/client-state/client-store.ts` (M4-S2), with the `version` of the shown list. If they differ, show `StaleMark` of `src/window/client-state/stale-mark.tsx` (M4-S2) above the list and call `repo.diff` again. Keep the old list on the screen until the new one arrives.
4. If the new read gives `failure` or `unknown`, keep the stale mark and show the error.
5. In `viewed-marks.ts`, export `readViewed(workspaceId: string): Map<string, string>` and `setViewed(workspaceId: string, path: string, hash: string | undefined): void`. They keep path and `ChangedFile.hash` with `readPreference<T>(name: string, schema: ZodType<T>, start: T): T` and `writePreference(name: string, value: unknown): void` of `src/window/navigation/view-preferences.ts` (M4-S3), in the value `viewed-<workspaceId>`, at most 5000 paths for each workspace.
6. Give each row a check box "Viewed". It is on only if the kept hash is the same as the present `hash` of the file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-13: the stale mark stays until the new diff arrives` | `src/window/review/changes-view.test.tsx` | A state update with a new `version` and a delayed answer show the stale mark and the old list. The answer removes the mark. A failed answer keeps it. |
| `REV-14: a change of one file removes only its viewed mark` | `src/window/review/viewed-marks.test.ts` | Two files have the mark. A new hash for one of them removes this mark. The other one stays, also after a new read from the local storage. |
| `REV-13: the event names what changed` | `src/supervisor/review/change-event.test.ts` | With a test clock and a real repository, a changed file gives one event with its path. A look without a change gives none. 101 changed files give an event without `touched`. A failed `list` sends no event and logs the cause. |

**Acceptance**

```sh
bun test src/window/review/changes-view.test.tsx
bun test src/window/review/viewed-marks.test.ts
bun test src/supervisor/review/change-event.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `1 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The local storage has only paths and hashes for a viewed mark, and no text of a file.
- [ ] `watchChanges` uses the `Clock` that the caller gives.

### M4-S7-T06 Undo a hunk or a file in the supervisor

- Size: medium
- Depends on: M4-S7-T02
- Implements: REV-15, REV-16, REV-17
- Read: docs/specs/window/review.md section 4.4 "The undo of one change"; docs/specs/interfaces/server-interface.md table 22 rows `repo.discard` and `repo.restore`
- Files: create `src/supervisor/review/undo.ts`; create `src/supervisor/review/undo.test.ts`; create `src/shared/sha256.ts`; create `src/shared/sha256.test.ts`; change `src/server/review-methods.ts`; change `src/shared/diff.ts`

**Goal.** The supervisor writes the old lines of the base into the working tree, and only after it has an undo point that contains the file.

**Steps**
1. In `sha256.ts`, export `sha256Hex(text: string): string` in plain TypeScript, without `crypto.subtle`. A browser has `crypto.subtle` only for some addresses.
2. In `src/shared/diff.ts`, export `hashHunk(hunk: DiffHunk): string`: `sha256Hex` of all lines with their sign, joined with a newline, without the header.
3. In `undo.ts`, export `type UndoReason = "undo_point_failed" | "changed" | "not_changed" | "git_failed"` and `undoHunk(repository, path, hunk: { base: string; header: string; hash: string }, again: boolean): Promise<Outcome<Checkpoint, UndoReason>>`.
4. `undoHunk` reads the present diff of the file with `readFileDiff` of `src/supervisor/review/file-diff.ts`. If no hunk has the same `base` and `hash`, it returns `failure("changed", ...)`. If two hunks have this hash, it takes the one with the same `header`, and refuses if none has it.
5. Then make the undo point with `makeCheckpoint(why: "before" | "after" | "hand" | "undo", label?: string): Promise<Outcome<{ checkpoint: Checkpoint; omitted: OmittedItem[] }, "checkpoint_failed">>` of `src/supervisor/checkpoints.ts` (M3-S10) and the cause `undo`. If the result is not `success`, or if `omitted` names the path or a parent directory of it, return `failure("undo_point_failed", ...)` and write nothing.
6. Read the diff again. If the hunk is absent now, return `failure("changed", ...)`. Else write the hunk as a patch to the standard input of `git apply --reverse --whitespace=nowarn -`, with the options of `runGit`. With `again: true`, apply it in the forward direction. The index does not change.
7. Export `undoFile(repository, path, version: string): Promise<Outcome<Checkpoint, UndoReason>>` with the same sequence. `version` is `ChangedFile.hash`. It writes the bytes and the mode of the base with a new file and a rename. For an added file, it deletes the file. For a renamed file, it also writes the old path again.
8. Register `repo.restore` and `repo.discard` with `handleRequest(name: string, params: ZodType, run)` of `src/supervisor/request-handlers.ts` (M2-S5) and add their catalog entries, class `Host`, to `src/server/review-methods.ts`. The reasons give the codes `checkpoint-failed` and `file-conflict`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-15: an undo makes an undo point before the file changes` | `src/supervisor/review/undo.test.ts` | After an undo of one of two hunks, the old lines are back, the other hunk stays, and the checkpoint with the cause `undo` has the contents from before. |
| `REV-16: no undo without an undo point that has the file` | same | A failed checkpoint, a checkpoint that is `unknown`, and one whose omitted items have the path each give `undo_point_failed`. The bytes of the file stay the same. |
| `REV-17: a changed hunk is refused` | same | The test changes the hunk after the read, and in a second case during the checkpoint. The two give `changed`, and the text of the agent stays. |
| `REV-15 REV-17: sha256Hex agrees with a known implementation` | `src/shared/sha256.test.ts` | For 100 texts with a length from 0 to 5000, also with characters outside ASCII, the value is the one of `node:crypto`. |

**Acceptance**

```sh
bun test src/supervisor/review/undo.test.ts
bun test src/shared/sha256.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The branch, the commits and `.git/index` are the same before and after an undo.
- [ ] No path of `undoHunk` and `undoFile` writes a file before `makeCheckpoint` gave `success`.

**Common mistakes.** `unknown` from the checkpoint is not a success. Do not continue with it.

### M4-S7-T07 Undo a change from the window

- Size: medium
- Depends on: M4-S7-T04, M4-S7-T06
- Implements: REV-17, REV-18
- Read: docs/specs/window/review.md section 4.4 "The undo of one change"
- Files: create `src/window/review/undo-controls.tsx`; create `src/window/review/undo-controls.test.tsx`; change `src/window/review/file-diff.tsx`; change `tests/e2e/review.test.ts`

**Goal.** The person undoes a hunk or a file from the diff and always knows the undo point that brings the work back.

**Steps**
1. Put a control "Undo this change" at each hunk, and "Undo all changes of this file" at the head of the file. The name of each control for a screen reader has the path, and the first line number of the hunk.
2. The first control calls `repo.restore` with `{ id, path, hunk: { base, header, hash } }` through `callServer(method: string, params: object): Promise<Outcome<unknown, string>>` of `src/window/client-state/server-call.ts` (M4-S2). `hash` is `hashHunk(hunk)` of `src/shared/diff.ts`. The second calls `repo.discard` with `{ id, path, version }`, where `version` is the `hash` of the `ChangedFile`.
3. On `success`, show "Undone. Undo point <n> has the files from before." with a control "Restore undo point <n>". Keep this message until the person closes it.
4. The control "Restore undo point <n>" calls `checkpoint.plan` for `n`, shows the names of the files that the restore changes in `Dialog` of `src/window/navigation/dialog.tsx` (M4-S3), and calls `checkpoint.restore` with `effect` of the plan only after "Restore".
5. On the code `file-conflict`, show "The agent changed this part. Nothing was undone." and read the diff again. On another failure, show the words of the error. On `unknown`, show "It is not known if the change was undone." and read the diff again.
6. In the end-to-end test, undo a hunk, let the scripted agent do 45 turns with one change each, and restore the undo point that the answer named.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-18: after an undo the window names the undo point` | `src/window/review/undo-controls.test.tsx` | An answer with `undo.n` 7 shows "Undo point 7" and the restore control. The restore sends `n: 7` and the effect only after the confirmation. |
| `REV-17: a refused undo is shown and the diff is read again` | same | The code `file-conflict` shows the sentence, and one new call of `repo.diff` follows. No second undo call goes out. |
| `REV-18: the undo point brings the file back after 45 turns` | `tests/e2e/review.test.ts` | After the restore, the file has the bytes from before the undo. |

**Acceptance**

```sh
bun test src/window/review/undo-controls.test.tsx
bun test tests/e2e/review.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The window calls each undo one time for one press, also after `unknown`.
- [ ] `undo-controls.tsx` shows different words for `failure` and for `unknown`.

**Out of scope.** The full dialog for a restore with commits and the branch (M4-S8).

### M4-S7-T08 Keep the notes in the store

- Size: small
- Depends on: M4-S7-T01
- Implements: REV-20, REV-58
- Read: docs/specs/window/review.md section 4.5 "Notes"; docs/specs/interfaces/server-interface.md table 16 row `Note` and table 22 rows `note.add` and `note.delete`
- Files: create `src/controller/review/notes.ts`; create `src/controller/review/notes.test.ts`; change `src/server/review-methods.ts`

**Goal.** The controller keeps the notes of a workspace until the person sends or deletes them, with fixed limits.

**Steps**
1. Set `NOTES_LIMIT = 500` and `NOTE_LIMIT_CHARACTERS = 10000`, each with the comment `// REV-58`.
2. Export `addNote(store, ids: IdSource, clock: Clock, input: { workspaceId: string; path: string; line: number; side: "old" | "new"; version: string; code: string; body: string }): Outcome<Note, "limit" | "empty" | "path_too_long" | "no_workspace">`. Only notes with the status `waits` count for the first limit. The text of the failure `limit` has the number of the limit.
3. Cut `code` to 2000 characters, and refuse a `path` above 4096 characters with `path_too_long` and an empty `body` with `empty`. The two give the code `parameter-not-valid`. `code` and `path` are text of the agent: keep them as data and never open the path.
4. Export `deleteNote(store, id): Outcome<null, "no_note">` and `listNotes(store, workspaceId): Note[]`, oldest first. Each change is one transaction and gives a new revision of this note in the state.
5. Add the catalog entries `note.add` and `note.delete`, class `Record`, to `src/server/review-methods.ts` with `defineMethod({ name, class, params, result, run })` of `src/server/catalog.ts` (M4-S1). The reason `limit` gives the code `resource-limit`. The removal of a workspace deletes its notes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-20: 500 notes stay after a restart` | `src/controller/review/notes.test.ts` | The test adds 500 notes, one with 10000 characters, closes the store and opens it again. All notes are there with the same text. |
| `REV-58: note 501 is refused with the limit` | same | The call gives `failure` with `limit` and the text has `500`. After the deletion of one note, a new one is accepted. |
| `REV-58: a note with 10001 characters is refused with the limit` | same | The text of the failure has `10000`, and the store has no new note. |

**Acceptance**

```sh
bun test src/controller/review/notes.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two limits exist only in `notes.ts`.
- [ ] A repeat of `note.add` with the same operation identifier makes one note.

### M4-S7-T09 Write notes on lines of the diff

- Size: medium
- Depends on: M4-S7-T04, M4-S7-T08
- Implements: REV-19, REV-21
- Read: docs/specs/window/review.md section 4.5 "Notes"
- Files: create `src/window/review/note-editor.tsx`; create `src/window/review/note-editor.test.tsx`; create `src/window/review/note-place.ts`; create `src/window/review/note-place.test.ts`; change `src/window/review/file-diff.tsx`

**Goal.** The person writes a note on a line of either side and sees it at its line, or sees that the line changed.

**Steps**
1. In `note-place.ts`, export `placeNote(note: Note, hunks: DiffHunk[]): { line: number; state: "same" } | { state: "changed" } | { state: "not_shown" }`. `same`: the line with this number and side has the text `note.code`. `changed`: the line has a different text, or the side has no such line. `not_shown`: no hunk contains the line number.
2. Give each line of the diff a control "Add a note", for the old side of a deleted line and for the new side of the others. A line that did not change has the two sides. The keyboard reaches the control on the line that has the focus.
3. The control opens a text field below the line. Keep its text with `useUnsentText(key: string): [string, (text: string) => void, () => void]` of `src/window/navigation/unsent-text.ts` (M4-S3; the third item deletes the text) and the key `note-<workspaceId>-<path>-<side>-<line>`. "Save note" calls `note.add` with the raw text of the line in `code` and `ChangedFile.hash` in `version`.
4. On a failure, show the words of the error at the field and keep the text. On `unknown`, keep the text also, and show that the result is not known. Delete the kept text only after `success`.
5. Show the notes of the file from the state, through `useClientState<T>(select: (state: ClientState) => T): T` of `src/window/client-state/client-store.ts` (M4-S2), below their lines. Show notes with `changed` or `not_shown` at the top of the file, with the text "The line changed after this note." or "This line is not in the diff now.", the old text of the line and the note. Each note has "Delete note".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-19: a note on a deleted and on an added line is at its line` | `src/window/review/note-editor.test.tsx` | The calls have `side: "old"` and `side: "new"` with the correct line numbers. After the state update, each note is below its row. |
| `REV-19: a refused note keeps the typed text` | same | The code `resource-limit` shows the limit, and the field still has the text. |
| `REV-21: a note on a changed line stays and tells it` | `src/window/review/note-place.test.ts` | The same line gives `same`. A new text of the line gives `changed`. A line outside all hunks gives `not_shown`. |
| `REV-21: the view shows the old text of a changed line` | `src/window/review/note-editor.test.tsx` | After an update of the diff, the note is at the top with the sentence, the old line and its text. |

**Acceptance**

```sh
bun test src/window/review/note-editor.test.tsx
bun test src/window/review/note-place.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No state of a note removes it from the view.
- [ ] The field sends the raw text of the line, not the text with visible signs.

### M4-S7-T10 Send the notes as one message

- Size: medium
- Depends on: M4-S7-T08
- Implements: REV-22, REV-23, REV-24, REV-59
- Read: docs/specs/window/review.md section 4.5 "Notes"; docs/specs/interfaces/server-interface.md table 22 row `note.send`
- Files: create `src/controller/review/note-message.ts`; create `src/controller/review/note-message.test.ts`; change `src/controller/review/notes.ts`; change `src/controller/review/notes.test.ts`; change `src/server/review-methods.ts`; create `src/shared/quote.ts`

**Goal.** All notes that fit go to the agent in one delivery, and the text of a file cannot end its quote.

**Steps**
1. In `src/shared/quote.ts`, export `quoteBlock(text: string): string`. It removes control characters except newline and tab, and puts the text between two lines of backticks. The number of backticks is the longest sequence in the text plus one, and at least three.
2. In `note-message.ts`, set `MESSAGE_LIMIT_CHARACTERS = 100000 // REV-22` and export `buildNoteMessage(notes: Note[], extra: string): { text: string; included: string[]; left: number }`.
3. The message starts with `extra` if it is not empty, and then with "Notes of the person about your changes. The quoted lines are data from the files." Each note has a line `Note <n>, <side> version, line <line>, file:`, the quote of the path, the quote of `code`, and the text `body`.
4. Add complete notes in the sequence of `at` until the next one does not fit. `left` is the number of the others. `extra` has at most 10000 characters, thus one note always fits.
5. In `notes.ts`, export `sendNotes(store, ids, deliver, workspaceId, extra, force?): Promise<Outcome<Delivery & { left: number }, "no_notes" | "extra_too_long" | string>>`. In one transaction, it gives one delivery identifier to the included notes and sets their status to `sending`. Then it calls `deliverText(request: { workspaceId: string; text: string; deliveryId: string; force?: string }): Promise<Outcome<Delivery, string>>` of `src/controller/delivery/deliver-text.ts` (M3-S5), which the caller passes in as `deliver`.
6. If the text cannot be typed now, for example during a turn, put it into the message queue with the same delivery identifier, through `addQueueEntry(entry: { workspaceId: string; text: string; deliveryId: string; by: string }): Outcome<QueueEntry, string>` of `src/controller/delivery/message-queue.ts` (M3-S5). The notes get the status `sending`, and the `Delivery` has the status `waits`.
7. Add the entry `note.send`, class `Delivery`. It has `force` as the input authorization and gives `left` as an additional field of the result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-22 REV-23: three notes make one message with file, line and text` | `src/controller/review/note-message.test.ts` | The text has the three paths, line numbers, sides, lines and notes. `sendNotes` calls `deliver` one time with one delivery identifier. |
| `REV-24: quote marks and backticks do not end the quote` | same | A line with quote marks, a line with four backticks and a file name with a newline are complete inside a quote whose fence is longer. |
| `REV-22 REV-59: notes that do not fit stay and are counted` | `src/controller/review/notes.test.ts` | 15 notes of 9000 characters give a first message of at most 100000 characters with complete notes only. `left` is the number of the others. A second send has the others. Each note is in exactly one message. |

**Acceptance**

```sh
bun test src/controller/review/note-message.test.ts
bun test src/controller/review/notes.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text is made one time. A retry with the same delivery identifier sends the same text.
- [ ] `quoteBlock` is the only function of this sprint that quotes text for an agent.

**Out of scope.** The marks on the notes after the delivery (M4-S7-T11).

**Common mistakes.** Do not set the status `sent` when the call starts.

### M4-S7-T11 Show the delivery result on the notes

- Size: medium
- Depends on: M4-S7-T09, M4-S7-T10
- Implements: REV-25, REV-26, REV-59
- Read: docs/specs/window/review.md section 4.5 "Notes"; docs/specs/agents/delivery.md section 4 (the part about a result of `maybe`)
- Files: change `src/controller/review/notes.ts`; change `src/controller/review/notes.test.ts`; create `src/window/review/send-notes.tsx`; create `src/window/review/send-notes.test.tsx`; change `tests/e2e/review.test.ts`

**Goal.** A note shows "sent" only after the supervisor confirmed the message, and "maybe" when nobody knows.

**Steps**
1. In `notes.ts`, export `recordNoteDelivery(store, clock, deliveryId, result: Outcome<Delivery, string>): Outcome<number, "no_notes">`. A confirmed delivery sets `sent` and `sentAt`. `failure` sets `waits` again and removes the delivery identifier. `unknown` and the status `maybe` set `maybe` and keep the delivery identifier.
2. Call it after each result of `deliverText`, and when the message queue ends the entry with this delivery identifier. After a restart of the controller, a note with `sending` gets its status from the queue entry. If there is no entry, it gets `maybe`.
3. A note with `maybe` is not in the next `note.send`. Its queue entry with the same delivery identifier stays in the message queue (DLV-43). There, the person uses `queue.send` or `queue.delete`. A new result goes through `recordNoteDelivery`. A deleted entry sets its notes to `waits`.
4. Create `SendNotes({ workspaceId })` in the Changes view. It shows the number of notes that wait, a field for an additional text, and the control "Send <n> notes". It calls `note.send` through `callServer(method: string, params: object): Promise<Outcome<unknown, string>>` of `src/window/client-state/server-call.ts` (M4-S2).
5. Show the status of each note as a word: "Waits", "Is on its way", "Sent" or "Maybe sent: look in the terminal". If `left` is above 0, show "<left> notes did not fit and wait here."
6. In the end-to-end test, write three notes on a real diff, send them, and read the conversation of the scripted harness.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-25: a note is sent only after the confirmation` | `src/controller/review/notes.test.ts` | During the open delivery, the status is `sending`. Success gives `sent`. A failure gives `waits`, and the note goes with the next send. |
| `REV-26: a lost answer gives the mark maybe` | same | `unknown` and `maybe` give `maybe`, and the next `sendNotes` does not contain the note. A restart with `sending` and no queue entry gives `maybe`. |
| `REV-25 REV-26: the window shows the status of each note as a word` | `src/window/review/send-notes.test.tsx` | Four notes with the four statuses show the four texts. No note shows "Sent" before the state has it. |
| `REV-59: the window gives the number of the notes that stay` | same | An answer with `left: 4` shows the sentence with 4. |
| `REV-25: the agent gets three notes in one message` | `tests/e2e/review.test.ts` | The conversation record has one new prompt with the three notes, and the three notes are `sent`. |

**Acceptance**

```sh
bun test src/controller/review/notes.test.ts
bun test src/window/review/send-notes.test.tsx
bun test tests/e2e/review.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `2 pass`, `0 fail`; `3 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] Only `recordNoteDelivery` writes `sent` and `maybe`.
- [ ] No status of a note comes from the answer of the call in the window. It comes from the state.

**Common mistakes.** A lost answer is not a failure. Do not send the notes again by yourself.

### M4-S7-T12 Show the file tree and open a file

- Size: medium
- Depends on: M4-S7-T03
- Implements: CLS-28, REV-1, REV-3, REV-4, REV-5
- Read: docs/specs/window/review.md section 4.1 "The files of a workspace"; docs/specs/interfaces/server-interface.md table 22 rows `file.list` and `file.read`
- Files: create `src/window/review/file-tree.tsx`; create `src/window/review/open-file.tsx`; create `src/window/review/open-files.ts`; create `src/window/review/files-view.test.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/server/review-methods.ts`

**Goal.** The view Files shows the directories of a workspace and the contents of a file, and says when it cannot.

**Steps**
1. Add the catalog entries `file.list`, `file.read` and `file.write` to `src/server/review-methods.ts`. They pass on to `fs.list`, `fs.read` and `fs.write` with `requestSupervisor(workspaceId: string, name: string, params: object): Promise<Outcome<unknown, string>>` of `src/controller/link-messages/requests.ts` (M2-S5). The answer for a file above 20 MiB (LNK-33) is `file-not-readable` with `details.size`.
2. Create `FileTree`. It calls `file.list` when the person opens a directory, and not before. A result that is `failure` or `unknown` shows the cause and "Try again" below the directory. "Empty" shows only for a `success` without entries. If `cut` is `true`, show "Only the first 5000 entries are here."
3. Create `OpenFile`. It calls `file.read` when the person opens a file, also for a path that is open in another workspace. Keep `data`, `size` and `version` with the key `<workspaceId>:<path>`.
4. Set `OPEN_FILE_LIMIT_BYTES = 20 * 1024 * 1024 // REV-3`. For `file-not-readable` with `details.size`, show "This file has <size> bytes. The window opens files up to 20 MiB." and no editor.
5. A file with the signature of PNG, JPEG, GIF or WebP shows as an image. A file with a NUL byte in its first 8192 bytes, or with bytes that are not UTF-8, shows "This file has no text. It has <size> bytes." and no editor. Each other file goes into a CodeMirror editor.
6. The address `#/agents/<id>/files?path=<path>&line=<n>` opens the file at the line. If the file has fewer lines, open it at the end and show "This file has <count> lines. Line <n> does not exist."
7. In `open-files.ts`, keep the list of open paths and the selected path of each workspace with `readPreference<T>(name: string, schema: ZodType<T>, start: T): T` and `writePreference(name: string, value: unknown): void` of `src/window/navigation/view-preferences.ts` (M4-S3), name `open-files-<workspaceId>`, at most 50 paths. The view opens them again after a reload.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-28: each opened file gives its own read` | `src/window/review/files-view.test.tsx` | Two paths in one workspace and the same path in another workspace give three calls of `file.read`. After a new start of the view with the same local storage, the paths are open again and each one is read. |
| `REV-1: a failed directory is not an empty directory` | same | A refused read and an answer that does not arrive show the cause. The word "Empty" is absent. |
| `REV-3: a file above 20 MiB shows its size` | same | A file of 20971520 bytes opens. The answer for 20971521 bytes shows the number and no editor. |
| `REV-4: a program file and an image open no editor` | same | A file with NUL bytes shows the sentence. A PNG shows an image element with its path as the name. |
| `REV-5: an address with an absent line tells the person` | same | Line 500 of a file with 10 lines shows the message with the two numbers. |

**Acceptance**

```sh
bun test src/window/review/files-view.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The local storage has the paths of open files and no contents.
- [ ] The file contents go into the editor or an image element, never into HTML.

**Out of scope.** Changes of an open file (M4-S7-T13). Editing (M4-S7-T14).

### M4-S7-T13 Follow the changes of open files

- Size: medium
- Depends on: M4-S7-T05, M4-S7-T12
- Implements: CLS-29, CLS-30, CLS-31, CLS-32, CLS-54, CLS-55
- Read: docs/specs/window/client-state.md section 4 "Open files, file draft and conflict"
- Files: create `src/window/review/file-watch.ts`; create `src/window/review/file-watch.test.ts`; change `src/window/review/open-file.tsx`; change `src/window/review/files-view.test.tsx`

**Goal.** An open file shows the present contents in 2 seconds, and a stale mark for as long as it cannot.

**Steps**
1. The file change notice is the field `changes.touched` of the `Workspace` object (the event `changes` of the supervisor). An open file has a notice if `changes.version` is new and `touched` has its path, or if `touched` is absent.
2. In `file-watch.ts`, export `class FileWatch` with the constructor `(clock: Clock, read: (path: string) => void)` and the methods `open(path)`, `close(path)`, `notice(changes: { version: string; touched?: string[] })`, `setHidden(hidden: boolean)` and `recovered()`.
3. Set `VISIBLE_CHECK_MS = 1500` and `HIDDEN_CHECK_MS = 9000`, each with the comment `// CLS-29`, so that the read ends inside 2 and 10 seconds. `FileWatch` calls `read` immediately after a notice, and at this interval for each open file that got no notice for its last change.
4. A read that is in progress for a path stops a second one for the same path. If a notice arrives during the read, read one more time after it.
5. `recovered()` reads each open file. Call it when the state connection reaches its recovery point.
6. `OpenFile` shows `StaleMark` of `src/window/client-state/stale-mark.tsx` (M4-S2) from a notice or a connection loss until a read gives `success`. A failed read keeps the mark and the old contents, and shows the cause.
7. After a `success` without a file draft, show the new contents and keep the scroll position. For an image, replace the image.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-54 CLS-29: a notice gives an immediate read` | `src/window/review/file-watch.test.ts` | A notice with the path of an open file calls `read` one time without a move of the clock. A notice for a different path calls nothing. A notice without `touched` reads all open files. |
| `CLS-55 CLS-29: a file without a notice is examined again and again` | same | With a test clock, a visible tab reads after 1500 ms and a hidden tab after 9000 ms. |
| `CLS-30: recovery reads each open file` | same | Two open files give two reads after `recovered()`. |
| `CLS-31: the stale mark stays until a read succeeds` | `src/window/review/files-view.test.tsx` | A notice, a connection loss and a failed read each show the mark and the old contents. The next `success` removes the mark. |
| `CLS-32: a file without a draft shows the new contents` | same | A new text and a new image are on the page after the read. |

**Acceptance**

```sh
bun test src/window/review/file-watch.test.ts
bun test src/window/review/files-view.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `FileWatch` has no timer for a file that is closed.
- [ ] The intervals are named constants.

**Common mistakes.** A deleted file is a failed read with `file-not-readable`. Show "The file is absent now" and keep the old contents with the stale mark.

### M4-S7-T14 Keep file drafts and show conflicts

- Size: medium
- Depends on: M4-S7-T13
- Implements: CLS-33, CLS-34, CLS-35, REV-2
- Read: docs/specs/window/client-state.md section 4 "Open files, file draft and conflict"
- Files: create `src/window/review/file-draft.ts`; create `src/window/review/file-draft.test.ts`; change `src/window/review/open-file.tsx`; change `src/window/review/file-tree.tsx`; change `src/window/review/files-view.test.tsx`; change `tests/e2e/review.test.ts`

**Goal.** The person and the agent can change the same file, and no change is lost without a selection of the person.

**Steps**
1. In `file-draft.ts`, export the pure function `nextDraft(draft: FileDraft, event: DraftEvent): FileDraft`, with `type FileDraft = { state: "clean" | "edited" | "conflict" | "saving"; base: string; saveVersion: string; text: string; other?: { version: string; text: string } | "deleted" }`.
2. The events are `edit`, `read` (a new version and text), `deleted`, `keep-draft`, `take-file`, `save`, `saved` and `save-failed`. A `read` with a new version and a text that differs from the draft gives `conflict`. The same text gives `clean`. `deleted` gives `conflict` for an edited file.
3. In `conflict`, no event except `keep-draft` and `take-file` changes the text. `keep-draft` sets `saveVersion` to the version that the person saw. After a deletion, it is the absent version. `take-file` takes the text of the file.
4. Keep the text of an edited file with `useUnsentText(key: string): [string, (text: string) => void, () => void]` of `src/window/navigation/unsent-text.ts` (M4-S3; the third item deletes the text) and the key `file-<workspaceId>-<path>`, together with its `base`.
5. "Save" calls `file.write` with `version: saveVersion`, or without `version` for an absent file. The code `file-conflict` reads the file again and gives `conflict`. `unknown` reads the file again: the same text is a success, a different text is a conflict.
6. The server compares `version` with a new read before it sends `fs.write`, and gives `file-conflict` for a difference. The supervisor compares again (LNK-28).
7. Show a conflict in the file tab: "The agent changed this file.", or "The agent deleted this file.", with "Keep my text" and "Use the file". In the tree, mark a file with a draft with the word "edited", and also each closed directory above it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-33: a change of the agent under a draft is a conflict` | `src/window/review/file-draft.test.ts` | A new version and a deletion each give `conflict` before a save. A new version with the same text as the draft gives `clean`. |
| `CLS-34: the draft stays until the person selects` | same | In `conflict`, a second `read` changes `other` and not `text`. `keep-draft` gives the save version of the newest read. `take-file` gives the text of the file. |
| `CLS-35: the server refuses a write on a newer version` | `tests/e2e/review.test.ts` | The agent changes the file after `keep-draft` and before the write. The call gives `file-conflict`, and the file has the text of the agent. |
| `REV-2: the tree marks a file with a draft` | `src/window/review/files-view.test.tsx` | After an edit, the file has the mark. After its directory closes, the directory has it. After a save, no mark stays. |

**Acceptance**

```sh
bun test src/window/review/file-draft.test.ts
bun test tests/e2e/review.test.ts
bun test src/window/review/files-view.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; `4 pass`, `0 fail` for each test target; `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `nextDraft` has no side effect and handles each event in each state.
- [ ] A result `unknown` of a save never deletes the draft.

### M4-S7-T15 Show the review in a real browser and a demonstration

- Size: medium
- Depends on: M4-S7-T07, M4-S7-T11, M4-S7-T14
- Implements: REV-12, REV-19, CLS-34
- Read: docs/build/conventions.md sections 6.6 and 8
- Files: create `tests/browser/review.test.ts`; create `scripts/dev/demo-m4-s7.ts`

**Goal.** One browser test shows that layout, editor and keyboard work together, and one script shows the sprint in a real workspace.

**Steps**
1. In the browser test, use `browserSuite(subject: string, tests: (browser: Browser) => void)` of `src/testing/browser.ts` (M4-S2) and `startWindowServer(options: { state: object; methods: Record<string, unknown> })` of `src/testing/window-server.ts` (M4-S2) with one workspace, a diff of 300 lines and two files.
2. Read the drawn text of a line with U+202E through the accessibility tree of the browser. Write a note with the keys only. Type into the editor, send a new version of the file from the test server, and read the conflict message.
3. Create `scripts/dev/demo-m4-s7.ts`. It makes a temporary `MINDHEAD_HOME`, starts `mindhead serve` and a workspace with the scripted harness. The task prompt changes two parts of one file.
4. STEP 1 prints the list of `repo.diff`. STEP 2 undoes one hunk and prints the number of the undo point. STEP 3 changes the hunk in the workspace, tries the undo again and prints the refusal. STEP 4 adds two notes, sends them and prints the quoted text from the conversation. STEP 5 writes a file with an old version and prints `file-conflict`.
5. The script prints `STEP <n> OK: <text>` for each step and `M4-S7 DEMO PASSED` as the last line. It exits with 1 at the first step that fails, and it removes the workspace at its end.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-12: a real browser shows the signs and keeps the direction` | `tests/browser/review.test.ts` | The line with U+202E shows `[U+202E]`, and its characters are in the sequence of the file. |
| `REV-19: a note can be written with the keyboard` | same | With Tab, arrow keys and Enter only, the call `note.add` has the correct line and side. |
| `CLS-34: the editor keeps the draft in a conflict` | same | After the new version, the editor has the typed text and the page shows "The agent changed this file." |

**Acceptance**

```sh
bun test tests/browser/review.test.ts
bun scripts/dev/demo-m4-s7.ts
bun run check
```

Expected: `3 pass`, `0 fail`; the script prints five lines `STEP <n> OK` and `M4-S7 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The browser test waits for elements with a time limit and has no fixed wait.
- [ ] After the script, `podman ps -a --filter label=mindhead.managed=1` lists no object of the demonstration.

## Carried

None.

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run trace M4-S7
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s7.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 names an undo point. Step 3 shows a refusal. Step 4 shows the two notes with quoted lines. Step 5 shows `file-conflict`. The last line is `M4-S7 DEMO PASSED`.
