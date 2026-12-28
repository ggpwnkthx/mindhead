# M4-S7 Review: files, changes and notes

Milestone: M4 window
Sprint: M4-S7
Depends on: M4-S6
Requirements: CLS 28-35, 54-55; REV 1-26, 51-52, 58-59
Specifications: docs/specs/window/client-state.md, docs/specs/window/review.md
Tasks: 24
New dependencies: codemirror, @codemirror/state, @codemirror/view (the file editor, table of conventions.md section 2)

## Goal

A person opens the views Changes and Files of an agent and sees what the agent did.
They can undo one change without a loss of work, edit a file next to an agent that also edits it, and write notes that go to the agent as one message.
Before this sprint, the window shows the conversation and the terminal, but no file.

## Prerequisites

A Chromium browser and rootless Podman are on the machine. The `grep` commands show that the main names of earlier sprints exist.

```sh
bun run check
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
grep -c "export function requestRead" src/controller/transport/workspace-link.ts
grep -c "makeUndoPoint" src/supervisor/snapshot/checkpoint.ts
grep -c "sendNow" src/controller/delivery/send-now.ts
grep -c "registerView" src/window/navigation/agent-views.ts
grep -c "visibleParts" src/shared/visible-text.ts
grep -c "class StandInServer" src/testing/stand-in-server.ts
```

Expected: the first two commands exit with 0; each `grep` prints a count above 0.

## Deliveries

- D1: The Changes view lists each changed file against the base and shows the diff of one file with its cut, its type of change and visible signs (M4-S7-T01, M4-S7-T01b, M4-S7-T02, M4-S7-T03, M4-S7-T04, M4-S7-T05, M4-S7-T05b).
- D2: A person can undo a hunk or a file. An undo point exists before the file changes, and the window names it (M4-S7-T06, M4-S7-T06b, M4-S7-T06c, M4-S7-T07).
- D3: A note is tied to a line and a side of the diff, stays in the store, and goes to the agent in one message with quoted text (M4-S7-T08, M4-S7-T09, M4-S7-T10, M4-S7-T10b, M4-S7-T11, M4-S7-T11b).
- D4: The Files view shows the tree and the files, with failures as failures (M4-S7-T12, M4-S7-T12b, M4-S7-T12c).
- D5: Open files stay open across a reload, follow each change of the agent, and never lose a file draft (M4-S7-T12c, M4-S7-T13, M4-S7-T14, M4-S7-T14b).
- D6: `bun scripts/dev/demo-m4-s7.ts` shows an undo and a sent note in a real workspace (M4-S7-T15).

## Tasks

### M4-S7-T01 List the changed files of a workspace

- Size: medium
- Depends on: none
- Implements: REV-7
- Secondary: REV-6
- Read: docs/specs/window/review.md section 4.2 "The base and the diff"; docs/specs/interfaces/server-interface.md table 16 row `ChangedFile`
- Files: create `src/supervisor/review/changes.ts`; change `src/shared/link/catalog.ts`; change `src/supervisor/supervisor.ts`; change `src/shared/api/repository.ts`; create `src/supervisor/review/changes.test.ts`
- Gives:
  - `findBase` in `src/supervisor/review/changes.ts`: `findBase(repo: string, recorded: string, mainBranch: string): Promise<Outcome<string, "git_failed">>`
  - `ChangeList` in `src/shared/api/repository.ts`: `type ChangeList = { base: string; version: string; files: ChangedFile[]; cut: boolean }`
  - `listChanges` in `src/supervisor/review/changes.ts`: `listChanges(repo: string, base: string, options?: { timeoutMs?: number }): Promise<Outcome<ChangeList, "git_failed">>`
- Uses:
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { cwd: string; stdin?: Uint8Array; exitCodes?: readonly number[]; env?: Record<string, string>; timeoutMs?: number | null; lfsProgram?: string }): Promise<Outcome<GitOutput, "git_failed">>` (M3-S10-T09)
  - `GitOutput` in `src/supervisor/snapshot/safe-git.ts`: `type GitOutput = { exitCode: number; stdout: Uint8Array; stderr: string }` (M3-S10-T09)
  - `ChangedFile` in `src/shared/api/repository.ts`: `type ChangedFile = { path: string; oldPath?: string; status: string; additions: number; deletions: number; binary: boolean; hash: string }` (M3-S9-T02b)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `LinkHandlers` in `src/shared/link/session.ts`: `type LinkHandlers = Record<string, (params: unknown) => Promise<Outcome<unknown, string>>>` (M2-S5-T03)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `workingDiff` in `src/supervisor/repository-diff.ts`: `workingDiff(repository: string, base: string, path?: string): Promise<Outcome<{ base: string; version: string; files: ChangedFile[]; text: string; cut: boolean }, "git_failed">>` (M3-S10-T14)

**Goal.** The supervisor gives the list of all changed files of its repository against the base, and a failed command as a failure.

**Steps**
1. In `changes.ts`, export `findBase`. Run `git merge-base HEAD refs/remotes/origin/<mainBranch>`. If `git merge-base --is-ancestor <recorded> <result>` exits with 0, give the result, else `recorded`. If `git show-ref --verify --quiet refs/remotes/origin/<mainBranch>` exits with 1, give `recorded`. For the last two commands, give `runSafeGit` the option `exitCodes: [0, 1]`.
2. Export the type `ChangeList` in `src/shared/api/repository.ts`, because the window reads it also, and `listChanges` in `changes.ts`. Tracked files come from `git diff --raw --numstat -z --find-renames --no-ext-diff --no-textconv <base> --`. Untracked files come from `git ls-files --others --exclude-standard -z` with the status `added`. Read the output at the NUL characters.
3. Give each `ChangedFile` its `path`, `oldPath` for a rename, `status`, `additions`, `deletions` and `binary`. `hash` is the SHA-256 in hexadecimal of the old mode, the new mode and the present bytes of the file. For a deleted file, use its old object identifier in place of the bytes.
4. `version` is the SHA-256 of `base` and all pairs of path and hash. Sort the files by path. `cut` is `false` in this card.
5. Give each git command the `timeoutMs` of `options`, or 50000. Another exit code gives `git_failed` from `runSafeGit`, and a command that reaches the limit gives `unknown` with the cause `timeout`. Return the two as they are. Never give an empty list for them.
6. In `LINK_CATALOG`, replace the thin schemas of `repo.diff` by the parameters `{ base: string; mainBranch: string; path?: string }` and the answer `ChangeList` with the optional fields `text: string`, `size: number` and `total: number`.
7. In `supervisor.ts`, replace the handler `repo.diff` of M3-S10-T14 in the `LinkHandlers` that `startSupervisor` makes. It calls `findBase("/workspace", base, mainBranch)` and then `listChanges("/workspace", <found base>)`. The field `text` is the `text` of `workingDiff("/workspace", <found base>)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-6: the list has committed, staged and unstaged changes` | `src/supervisor/review/changes.test.ts` | A real repository has one committed, one staged and one unstaged change: `files` has exactly the three paths. A second call gives the same `version`, and the hash of `.git/index` is the same before and after. |
| `REV-7: the list has untracked files and no ignored files` | same | The file `new.txt` is there with the status `added`. The file `skip.log`, which `.gitignore` names, is absent. |
| `REV-6: a failed git command is not an empty list` | same | A `.git/HEAD` with the text `x` gives `kind: "failure"` with `git_failed`. |
| `REV-6: a late git command is not known` | same | A program `git` first in `PATH` never ends. `listChanges(repo, base, { timeoutMs: 100 })` gives `kind: "unknown"` with the cause `timeout`. |
| `REV-6: the base follows a merge of the origin` | same | After a merge of a new commit of `refs/remotes/origin/main`, `findBase` gives that commit. Without this reference it gives `recorded`. |

**Acceptance**

```sh
bun test src/supervisor/review/changes.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `listChanges` does not change the index of the repository.
- [ ] No function of `changes.ts` returns an empty list after a failed command.
- [ ] The link handler `repo.diff` exists one time in `src/supervisor/supervisor.ts`.

**Out of scope.** The server method `repo.diff` (M4-S7-T01b). The diff text of one file (M4-S7-T02).

**Common mistakes.** The paths come from an agent. Pass a path only after `--`. The command `mindhead diff` of M3-S10-T14 reads the field `text`: keep the call of `workingDiff` for this field, until the card of CLI-25 in M4-S13 changes the command.

### M4-S7-T01b Give the list of the changed files to the clients

- Size: small
- Depends on: M4-S7-T01
- Implements: REV-6
- Secondary: REV-7
- Read: docs/specs/interfaces/server-interface.md table 22 row `repo.diff`
- Files: create `src/controller/review/calls.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/review/calls.test.ts`; create `tests/e2e/review.test.ts`
- Gives:
  - `askWorkspace` in `src/controller/review/calls.ts`: `askWorkspace(controller: Controller, workspaceId: string, method: string, params: object, refused: ErrorCode): Promise<Outcome<unknown, ErrorCode>>`
  - `reviewHandlers` in `src/controller/review/calls.ts`: `reviewHandlers(controller: Controller): Map<string, Handler>`
  - `readChanges` in `src/controller/review/calls.ts`: `readChanges(controller: Controller, workspaceId: string, path?: string): Promise<Outcome<ChangeList & { text?: string; size?: number }, ErrorCode>>`
- Uses:
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `viewHandlers` in `src/controller/agent-status/view-calls.ts`: `viewHandlers(controller: Controller): Map<string, Handler>` (M3-S10-T14b)
  - `ChangeList` in `src/shared/api/repository.ts`: `type ChangeList = { base: string; version: string; files: ChangedFile[]; cut: boolean }` (M4-S7-T01)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)

**Goal.** The call `repo.diff` without a path gives the changed files of a real workspace against its base.

**Steps**
1. In `src/controller/review/calls.ts`, export `askWorkspace`. Take the link with `linkToWorkspace`. A failure of it goes back as it is. Send the request with `requestRead(link, method, params, 2)`. A `failure` becomes `failure(refused, <message>)`. An `unknown` stays `unknown` with its cause. Import the types of the signatures from the same files as `state.ts` does.
2. Export `readChanges`. It reads `baseCommit` and `projectId` from the record `workspaceKind`, and the setting `mainBranch` of the project from `projectKind`. It calls `askWorkspace` with `repo.diff`, `{ base, mainBranch, path }` and the code `git-failed`. Export `reviewHandlers` with the handler `repo.diff`, which gives the result of `readChanges`.
3. A workspace that is not in the store gives `failure("object-not-known", "The workspace is not known.")`.
4. In `productHandlers` of `state.ts`, join `reviewHandlers(controller)`. Omit the thin entry `repo.diff` of `viewHandlers` when joining its map. Preserve the duplicate-name check for the other entries.
5. In the end-to-end test, use `forEachTarget("review", ...)` and start one workspace with `startScriptedWorkspace`. Its prompt commits `a.txt`, stages `b.txt`, changes the tracked file `c.txt`, makes `d.txt`, adds the pattern "e.log" to the ignore file in the first commit and makes `e.log`. Wait for marker 1, then call `repo.diff` through the field `client` of the workspace.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-6: repo.diff asks the supervisor with the base of the record` | `src/controller/review/calls.test.ts` | `startTestController`, `seed()`, and `connect` with a supervisor of `startTestSupervisor`. `received()` has one request `repo.diff` with `base` and `mainBranch` of the two records, and the answer of the supervisor is the result. |
| `REV-6: a refused and a lost request are two different results` | same | An error answer of the test supervisor gives `kind: "failure"` with `git-failed`. A supervisor that ends after it got the request gives `kind: "unknown"` with the cause `connection_lost`. |
| `REV-6 REV-7: repo.diff lists the work of the agent` | `tests/e2e/review.test.ts` | `files` has the paths `.gitignore`, `a.txt`, `b.txt`, `c.txt` and `d.txt`, and not `e.log`. |

**Acceptance**

```sh
bun test src/controller/review/calls.test.ts
bun test tests/e2e/review.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `productHandlers` has exactly one entry `repo.diff`.
- [ ] `askWorkspace` is the only function of `src/controller/review/` that calls `requestRead`.

**Common mistakes.** Do not turn `unknown` into `git-failed`: the window has different words for the two.

### M4-S7-T02 Read the diff of one file

- Size: medium
- Depends on: M4-S7-T01
- Implements: REV-9, REV-11
- Secondary: REV-52
- Read: docs/specs/window/review.md section 4.2 "The base and the diff"
- Files: create `src/shared/diff.ts`; create `src/supervisor/review/file-diff.ts`; change `src/supervisor/review/changes.ts`; change `src/supervisor/supervisor.ts`; change `src/shared/api/repository.ts`; create `src/supervisor/review/file-diff.test.ts`; change `src/supervisor/review/changes.test.ts`; create `src/shared/diff.test.ts`
- Gives:
  - `DiffLine` in `src/shared/diff.ts`: `type DiffLine = { kind: "same" | "added" | "deleted"; oldLine?: number; newLine?: number; text: string }`
  - `DiffHunk` in `src/shared/diff.ts`: `type DiffHunk = { header: string; oldStart: number; newStart: number; lines: DiffLine[] }`
  - `parseFileDiff` in `src/shared/diff.ts`: `parseFileDiff(text: string): DiffHunk[]`
  - `readFileDiff` in `src/supervisor/review/file-diff.ts`: `readFileDiff(repo: string, base: string, path: string): Promise<Outcome<{ text: string; size: number; cut: boolean }, "git_failed" | "not_changed">>`
  - `ChangeList` in `src/shared/api/repository.ts`: `type ChangeList = { base: string; version: string; files: ChangedFile[]; cut: boolean; total: number }`
- Uses:
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { cwd: string; stdin?: Uint8Array; exitCodes?: readonly number[]; env?: Record<string, string>; timeoutMs?: number | null; lfsProgram?: string }): Promise<Outcome<GitOutput, "git_failed">>` (M3-S10-T09)
  - `listChanges` in `src/supervisor/review/changes.ts`: `listChanges(repo: string, base: string, options?: { timeoutMs?: number }): Promise<Outcome<ChangeList, "git_failed">>` (M4-S7-T01)
  - `findBase` in `src/supervisor/review/changes.ts`: `findBase(repo: string, recorded: string, mainBranch: string): Promise<Outcome<string, "git_failed">>` (M4-S7-T01)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `ChangeList` in `src/shared/api/repository.ts`: `type ChangeList = { base: string; version: string; files: ChangedFile[]; cut: boolean }` (M4-S7-T01)

**Goal.** The call `repo.diff` with a path gives the diff of this file, its type of change and a mark for a cut.

**Steps**
1. In `changes.ts`, set `LISTED_FILES_LIMIT = 5000 // REV-52`. `listChanges` gives the first 5000 files. With more files, `cut` is `true`. `total` is the number of all changed files: add this field to `ChangeList` (addition to the specification).
2. In `listChanges`, give `status` one of these words: `added`, `deleted`, `modified`, `renamed`, `mode` (only the permission changed), `link` (git mode 120000 on one side) and `nested` (git mode 160000, or an untracked directory that has a `.git`).
3. In `file-diff.ts`, export `readFileDiff`. Run `git diff --find-renames --no-ext-diff --no-textconv <base> -- <path>` with `runSafeGit`. For an untracked file, run `git diff --no-index -- /dev/null <path>`, with the option `exitCodes: [0, 1]`. A path without a change gives `failure("not_changed", ...)`.
4. Set `FILE_DIFF_LIMIT_BYTES = 4 * 1024 * 1024 // REV-11`. A larger diff ends at the last full line before the limit, with `cut: true`. `size` is always the number of bytes of the full diff.
5. In `src/shared/diff.ts`, export `DiffLine`, `DiffHunk` and `parseFileDiff`. A line that starts with `@@` starts a hunk, and `header` is that line. The text of a line has no sign `+`, `-` or space at its start. A text without a hunk gives `[]`.
6. In the handler `repo.diff` of `startSupervisor`, a request with `path` gives `base`, `version`, `files` with the one file, `text`, `cut` and `size` of `readFileDiff` (addition to the specification: `size`). A request without `path` stays as it is.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-9: each change without lines has its type` | `src/supervisor/review/file-diff.test.ts` | A renamed file, a new permission, a changed picture, a new link and a changed nested repository give `renamed`, `mode`, `modified` with `binary: true`, `link` and `nested`. |
| `REV-11: a diff of 4 MiB is full and a larger diff is cut` | same | A diff of exactly 4194304 bytes has `cut: false`. One line more gives `cut: true`, `size` with the real number, and a text that ends with a full line. |
| `REV-52: the list stops at 5000 files` | `src/supervisor/review/changes.test.ts` | 5001 new files give 5000 entries, `cut: true` and `total: 5001`. 5000 new files give `cut: false`. |
| `REV-9: parseFileDiff gives the line numbers of the two sides` | `src/shared/diff.test.ts` | A diff with `@@ -1,2 +1,3 @@` and `@@ -10,1 +11,1 @@` gives two hunks with `oldStart` 1 and 10 and `newStart` 1 and 11. A deleted line has only `oldLine`, an added line has only `newLine`. The text `Binary files differ` gives `[]`. |

**Acceptance**

```sh
bun test src/supervisor/review/file-diff.test.ts src/supervisor/review/changes.test.ts src/shared/diff.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two limits are named constants with their requirement.
- [ ] `src/shared/diff.ts` imports nothing.

**Common mistakes.** `git diff --no-index` exits with 1 for a difference. Only an exit code above 1 is a failure.

### M4-S7-T03 Show the changed files in the Changes view

- Size: small
- Depends on: M4-S7-T02
- Implements: REV-8, REV-10, REV-51, REV-52
- Read: docs/specs/window/review.md section 4.2 "The base and the diff"
- Files: create `src/window/review/changes-view.tsx`; create `src/window/review/review.css`; change `src/window/main.tsx`; create `src/window/review/changes-view.test.tsx`
- Gives:
  - `ChangesView` in `src/window/review/changes-view.tsx`: `ChangesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode`
- Uses:
  - `registerView` in `src/window/navigation/agent-views.ts`: `registerView(view: string, component: (props: AgentViewProps) => ReactNode): void` (M4-S3-T03)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `ChangedFile` in `src/shared/api/repository.ts`: `type ChangedFile = { path: string; oldPath?: string; status: string; additions: number; deletions: number; binary: boolean; hash: string }` (M3-S9-T02b)
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment extends FrameParts { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }` (M4-S5-T05)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `ChangeList` in `src/shared/api/repository.ts`: `type ChangeList = { base: string; version: string; files: ChangedFile[]; cut: boolean; total: number }` (M4-S7-T02)

**Goal.** The view Changes of an agent shows the base and the list of all changed files, and a failed read as a failure.

**Steps**
1. In `changes-view.tsx`, export `ChangesView` and call `registerView("changes", ChangesView)` at the end of the file. Import the file in `src/window/main.tsx`.
2. Read the list with `useRead("repo.diff", { id: workspace.id })` and draw it inside `ReadView`. `ReadView` shows a failure and a result that is not known with the cause and "Try again".
3. For a value, show `workspace.branch`, the first 12 characters of `base` with the full commit identifier in the attribute `title`, and one row for each file: the word of `status`, the path, `+<additions>` and `-<deletions>`.
4. Show the text "No changes" only for a value with an empty list.
5. If `cut` is `true`, show below the list: "<total - 5000> more changed files are not in this list."
6. A click on a row calls `go` with the address of the view `changes` and `item: { file: <path> }`. If `item.file` has a value, call `useRead("repo.diff", { id, path: item.file })` for this one file and show its `text` below the row in a `<pre>`. Make no such call for a different file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-8: the view shows the branch and the base` | `src/window/review/changes-view.test.tsx` | The `StandInServer` answers `repo.diff` with a base of 40 characters. The page has the branch, the first 12 characters and the `title` with all 40. After "Try again" with a new base in the answer, the page has the new one. |
| `REV-10: a failed read is not an empty list` | same | An answer with the code `git-failed` shows its cause and the button "Try again". An answer that is not known shows its cause and the same button. The text "No changes" is absent in the two cases. |
| `REV-51: only the open file has a request for its diff` | same | With 20 files, the list has 20 rows and `requests` has one `repo.diff` without `path`. After a click on row 3, there is exactly one `repo.diff` with a `path`, the path of row 3. |
| `REV-52: the view gives the number of the absent files` | same | An answer with 5000 files, `cut: true` and `total: 5001` shows "1 more changed files are not in this list." |

**Acceptance**

```sh
bun test src/window/review/changes-view.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The path of the open file is in the page address, so that a reload opens the same file.
- [ ] `changes-view.tsx` has no `fetch` and no second way to read data.

**Out of scope.** The lines of a diff as a table (M4-S7-T04). A new read after a change (M4-S7-T05b).

**Common mistakes.** Do not write "No changes" while the read is `loading`, `failed` or `not-known`.

### M4-S7-T04 Draw the diff of a file

- Size: medium
- Depends on: M4-S7-T03
- Implements: REV-12
- Secondary: REV-9, REV-11
- Read: docs/specs/window/review.md section 4.2 "The base and the diff"
- Files: create `src/window/review/file-diff.tsx`; change `src/window/review/changes-view.tsx`; change `src/window/review/review.css`; create `src/window/review/file-diff.test.tsx`
- Gives:
  - `FileDiff` in `src/window/review/file-diff.tsx`: `FileDiff(props: { workspace: Workspace; file: ChangedFile; text: string; size: number; cut: boolean }): ReactNode`
- Uses:
  - `parseFileDiff` in `src/shared/diff.ts`: `parseFileDiff(text: string): DiffHunk[]` (M4-S7-T02)
  - `DiffHunk` in `src/shared/diff.ts`: `type DiffHunk = { header: string; oldStart: number; newStart: number; lines: DiffLine[] }` (M4-S7-T02)
  - `visibleParts` in `src/shared/visible-text.ts`: `visibleParts(text: string): ({ text: string } | { mark: string })[]` (M4-S6-T10)
  - `ChangedFile` in `src/shared/api/repository.ts`: `type ChangedFile = { path: string; oldPath?: string; status: string; additions: number; deletions: number; binary: boolean; hash: string }` (M3-S9-T02b)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `ChangesView` in `src/window/review/changes-view.tsx`: `ChangesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S7-T03)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)

**Goal.** The open file shows its changed lines with the real characters of the file, and the person sees each cut.

**Steps**
1. Reuse `VisibleText` from chat for control-character marks such as `[U+202E]`.
2. In `file-diff.tsx`, export `FileDiff`. It draws the hunks of `parseFileDiff(text)` as a `<table>`. Each row has the old line number, the new line number, the sign `+`, `-` or a space, and the text of the line through `VisibleText`.
3. Give each added row the hidden word "added" and each deleted row the hidden word "deleted" in a `<span class="only-screen-reader">`. Define this class in `review.css`: 1 pixel wide and high, `position: absolute`, `overflow: hidden`.
4. If `parseFileDiff` gives no hunk, show one sentence: for `renamed` "Renamed from <oldPath>", for `mode` "Permission changed", for `link` "Link changed", for `nested` "Nested repository changed", for `binary: true` "Picture or program file changed", and for each other file "Empty file added".
5. If `cut` is `true`, show above and below the lines: "This diff is cut at 4 MiB. Its full size is <size> bytes."
6. Draw at most 2000 lines. If there are more, show "<n> lines are not shown" and a button "Show 2000 more lines", which draws the next 2000.
7. In `ChangesView`, draw the open file with `FileDiff` in the place of the `<pre>`, and draw each path of the list with `VisibleText`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-9: a file without changed lines shows its type of change` | `src/window/review/file-diff.test.tsx` | The six files of step 4 show exactly the six sentences. |
| `REV-11: a cut diff shows the cut and the size` | same | With `cut: true` and `size: 5000000`, the page has "Its full size is 5000000 bytes." two times. With `cut: false`, the page has no text "This diff is cut". |
| `REV-12: control and direction characters are visible signs` | same | A line and a path with U+202E and U+001B show `[U+202E]` and `[U+001B]`. `textContent` of the page contains neither character. |

**Acceptance**

```sh
bun test src/window/review/file-diff.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No line of a diff goes into the page as HTML: `file-diff.tsx` does not contain `dangerouslySetInnerHTML`.
- [ ] The added and the deleted lines differ by a sign and a word, not only by a color.

**Common mistakes.** Use `VisibleText` only for the display. A note and an undo send the raw text.

### M4-S7-T05 Send an event when the working tree changes

- Size: medium
- Depends on: M4-S7-T02
- Implements: none
- Secondary: REV-13
- Read: docs/specs/interfaces/link-messages.md table "Repository and checkpoints" row `changes`; docs/specs/interfaces/server-interface.md table 4 row Workspace
- Files: create `src/supervisor/review/change-event.ts`; change `src/shared/api/types.ts`; change `src/supervisor/supervisor.ts`; create `src/supervisor/review/change-event.test.ts`
- Gives:
  - `watchChanges` in `src/supervisor/review/change-event.ts`: `watchChanges(deps: { repo: string; clock: Clock; list: () => Promise<Outcome<ChangeList, "git_failed">>; publish: (summary: ChangeSummary) => void }): () => void`
  - `ChangeSummary` in `src/shared/api/types.ts`: `type ChangeSummary = { version: string; files: number; additions: number; deletions: number; touched?: string[] }`
- Uses:
  - `listChanges` in `src/supervisor/review/changes.ts`: `listChanges(repo: string, base: string, options?: { timeoutMs?: number }): Promise<Outcome<ChangeList, "git_failed">>` (M4-S7-T01)
  - `ChangeList` in `src/shared/api/repository.ts`: `type ChangeList = { base: string; version: string; files: ChangedFile[]; cut: boolean; total: number }` (M4-S7-T02)
  - `StateEvents` in `src/supervisor/state-events.ts`: `class StateEvents { constructor(instance: string, send: (name: string, data: StateEventData) => void); publish(name: string, values: ReadonlyMap<string, unknown>): void; announce(name: string, fields: Record<string, unknown>): void; revision(): number }` (M2-S6-T08)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { cwd: string; stdin?: Uint8Array; exitCodes?: readonly number[]; env?: Record<string, string>; timeoutMs?: number | null; lfsProgram?: string }): Promise<Outcome<GitOutput, "git_failed">>` (M3-S10-T09)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `findBase` in `src/supervisor/review/changes.ts`: `findBase(repo: string, recorded: string, mainBranch: string): Promise<Outcome<string, "git_failed">>` (M4-S7-T01)

**Goal.** The supervisor sends one event `changes` with a summary after each change of the working tree.

**Steps**
1. In `src/shared/api/types.ts`, export `ChangeSummary` with its schema, and add the optional field `changes: ChangeSummary` to `workspaceSchema` (addition to the specification: `touched`).
2. In `change-event.ts`, export `watchChanges`. Each 1000 ms of `clock` it runs `git status --porcelain=v2 -z` with `runSafeGit` and reads the change times of the named files. It starts no new look before the last one ended. The returned function stops it.
3. If the result differs from the last look, call `list`. A `success` calls `publish` with the summary. `touched` has the paths with a new or absent hash since the last list. With more than 100 such paths, omit `touched`.
4. A `list` that is not `success` calls `publish` for nothing, and the next look calls `list` again.
5. In the handler `repo.diff`, keep the `base` and `mainBranch` of the newest request. In `startSupervisor`, start `watchChanges` for `/workspace`. `list` calls `findBase` and `listChanges` with the kept values. `publish` calls `StateEvents.publish("changes", new Map([["summary", summary]]))`: one item, thus each event is complete. Before the first request, start no look.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-13: the event names what changed` | `src/supervisor/review/change-event.test.ts` | With a `TestClock` and a real repository, a change of `a.txt` and `advance(1000)` give one call of `publish` with `touched: ["a.txt"]`. A second `advance(1000)` gives none. |
| `REV-13: many changes have no list of paths` | same | 101 new files give one summary with `files: 101` and without the field `touched`. |
| `REV-13: a failed list is tried again and tells nothing` | same | `list` gives `failure` one time: `publish` has 0 calls. After the next `advance(1000)` it has 1 call. |

**Acceptance**

```sh
bun test src/supervisor/review/change-event.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `watchChanges` uses only the `Clock` of its parameter.
- [ ] A stopped watch starts no git command.

**Common mistakes.** `StateEvents.publish` sends only the items that differ. Do not make one item of each field of the summary: the controller would get an event without the equal fields.

### M4-S7-T05b Mark old diffs and viewed files

- Size: medium
- Depends on: M4-S7-T01b, M4-S7-T03, M4-S7-T05
- Implements: REV-13, REV-14
- Read: docs/specs/window/review.md section 4.3 "The viewed mark"; docs/specs/window/client-state.md section 4 "Stale mark"
- Files: create `src/controller/review/change-summary.ts`; create `src/window/review/viewed-marks.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/components/start-controller.ts`; change `src/window/review/changes-view.tsx`; create `src/controller/review/change-summary.test.ts`; change `src/window/review/changes-view.test.tsx`; create `src/window/review/viewed-marks.test.ts`
- Gives:
  - `changeSummary` in `src/controller/review/change-summary.ts`: `changeSummary(controller: Controller, workspaceId: string): Found<ChangeSummary>`
  - `readViewed` in `src/window/review/viewed-marks.ts`: `readViewed(workspaceId: string): Map<string, string>`
  - `setViewed` in `src/window/review/viewed-marks.ts`: `setViewed(workspaceId: string, path: string, hash: string | undefined): void`
  - `connectChangeSummaries` in `src/controller/review/change-summary.ts`: `connectChangeSummaries(controller: Controller): void`
- Uses:
  - `onStateEvent` in `src/controller/lifecycle/control.ts`: `onStateEvent(controller: Pick<Controller, "lifecycle">, name: string, listener: (workspaceId: string, changes: StateChanges) => void): () => void` (M2-S8-T10)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `ChangesView` in `src/window/review/changes-view.tsx`: `ChangesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S7-T03)
  - `ChangeSummary` in `src/shared/api/types.ts`: `type ChangeSummary = { version: string; files: number; additions: number; deletions: number; touched?: string[] }` (M4-S7-T05)
  - `readPreference` in `src/window/navigation/view-preferences.ts`: `readPreference<T>(name: string, schema: ZodType<T>, start: T): T` (M4-S3-T11)
  - `writePreference` in `src/window/navigation/view-preferences.ts`: `writePreference(name: string, value: unknown): void` (M4-S3-T11)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `onLinkOpen` in `src/controller/lifecycle/control.ts`: `onLinkOpen(controller: Pick<Controller, "lifecycle">, listener: (workspaceId: string, link: WorkspaceLink) => void): () => void` (M2-S8-T10)
  - `readChanges` in `src/controller/review/calls.ts`: `readChanges(controller: Controller, workspaceId: string, path?: string): Promise<Outcome<ChangeList & { text?: string; size?: number }, ErrorCode>>` (M4-S7-T01b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)

**Goal.** The person sees when the shown diff is old, and a viewed mark applies only to the changes that the person saw.

**Steps**
1. In `change-summary.ts`, export `connectChangeSummaries`. It calls `onStateEvent(controller, "changes", ...)` and keeps `set.summary` of each event for its workspace in one map. For each `onLinkOpen(controller, ...)` it calls `readChanges` and makes the summary from the answer: an unchanged tree sends no event. In `start-controller.ts`, call it one time, before the first host check.
2. Export `changeSummary`. It checks the value with the schema of `ChangeSummary`. A value that does not agree, and a workspace without a value, give `ABSENT`.
3. In `state.ts`, the reader `STATE_READERS.workspace` puts a found summary into the field `changes` of the `Workspace`. If it is absent, the field is absent. Never write a summary with 0 files for it.
4. In `ChangesView`, compare `workspace.changes.version` with the `version` of the shown list. If the two differ, draw a `<p role="status">` (the stale mark) with "The files changed. This list is old." above the list, and call `again()` of `useRead` one time for this version.
5. Keep the old list on the screen until the new value arrives. If the new read is `failed` or `not-known`, keep the stale mark; `ReadView` shows `cause` of `later` (`ReadState`) above the old list.
6. The same comparison applies to the diff of the open file: a new `hash` of its row reads the diff again.
7. In `viewed-marks.ts`, export `readViewed` and `setViewed`. They keep the path and `ChangedFile.hash` with `readPreference` and `writePreference` under the name `viewed-<workspaceId>`. Keep the newest 5000 paths. An `undefined` hash removes the path.
8. Give each row a check box with the label "Viewed". It is on only if the kept hash is equal to the present `hash` of the file. A click calls `setViewed`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-13: the workspace object has the summary` | `src/controller/review/change-summary.test.ts` | `startTestController` and `connect` with a supervisor of `startTestSupervisor`. It sends the event `changes` with `set: { summary: { version: "v2", files: 3, additions: 4, deletions: 0 } }`. The workspace that `STATE_READERS.workspace` gives has `changes.version` `v2` and `changes.files` 3. |
| `REV-13: a workspace without a link has no summary, and a new link gives one` | same | The field `changes` is not in the object, and `changeSummary` gives `found: false`. After `connect` with a supervisor that answers `repo.diff` with one file, `files` is 1 without an event. |
| `REV-13: the stale mark stays until the new diff arrives` | `src/window/review/changes-view.test.tsx` | `sendChange` gives a new `changes.version`, and the answer is held. The page has "The files changed. This list is old." and the old rows. After `releaseAnswers` the text is absent and the new rows are there. |
| `REV-13: a failed new read keeps the stale mark` | same | The answer with the code `git-failed` leaves the text "This list is old." and the old rows, and shows the `message` of the answer. |
| `REV-14: a change of one file removes only its viewed mark` | same | The check boxes of `a.ts` and `b.ts` are on. After a new list with a different `hash` of `a.ts`, the box of `a.ts` is off and that of `b.ts` is on. |
| `REV-14: the viewed marks stay in the storage` | `src/window/review/viewed-marks.test.ts` | `setPreferenceStorage` of "view-preferences.ts" gets a storage in memory. After `setViewed` for two paths, a new call of `readViewed` with the same storage gives the two hashes. `setViewed` with `undefined` removes one. Path 5001 removes the oldest. |

**Acceptance**

```sh
bun test src/controller/review/change-summary.test.ts src/window/review/changes-view.test.tsx src/window/review/viewed-marks.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The summary is only in memory: no record of the store has it.
- [ ] The local storage has only paths and hashes for a viewed mark, and no text of a file.
- [ ] One new version causes one read, not one read for each draw.

### M4-S7-T06 Undo a hunk in the supervisor

- Size: medium
- Depends on: M4-S7-T02
- Implements: REV-15, REV-16, REV-17
- Read: docs/specs/window/review.md section 4.4 "The undo of one change"
- Files: create `src/shared/sha256.ts`; change `src/shared/diff.ts`; create `src/supervisor/review/undo.ts`; create `src/supervisor/review/undo.test.ts`; create `src/shared/sha256.test.ts`
- Gives:
  - `sha256Hex` in `src/shared/sha256.ts`: `sha256Hex(text: string): string`
  - `hashHunk` in `src/shared/diff.ts`: `hashHunk(hunk: DiffHunk): string`
  - `UndoReason` in `src/supervisor/review/undo.ts`: `type UndoReason = "undo_point_failed" | "changed" | "git_failed"`
  - `UndoDeps` in `src/supervisor/review/undo.ts`: `type UndoDeps = { repo: string; takeUndoPoint: () => Promise<Outcome<CheckpointResult, "git_failed">> }`
  - `HunkChoice` in `src/supervisor/review/undo.ts`: `type HunkChoice = { base: string; header: string; hash: string }`
  - `undoHunk` in `src/supervisor/review/undo.ts`: `undoHunk(deps: UndoDeps, path: string, hunk: HunkChoice, again: boolean): Promise<Outcome<Checkpoint, UndoReason>>`
- Uses:
  - `readFileDiff` in `src/supervisor/review/file-diff.ts`: `readFileDiff(repo: string, base: string, path: string): Promise<Outcome<{ text: string; size: number; cut: boolean }, "git_failed" | "not_changed">>` (M4-S7-T02)
  - `parseFileDiff` in `src/shared/diff.ts`: `parseFileDiff(text: string): DiffHunk[]` (M4-S7-T02)
  - `DiffHunk` in `src/shared/diff.ts`: `type DiffHunk = { header: string; oldStart: number; newStart: number; lines: DiffLine[] }` (M4-S7-T02)
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { cwd: string; stdin?: Uint8Array; exitCodes?: readonly number[]; env?: Record<string, string>; timeoutMs?: number | null; lfsProgram?: string }): Promise<Outcome<GitOutput, "git_failed">>` (M3-S10-T09)
  - `CheckpointResult` in `src/shared/checkpoint.ts`: `type CheckpointResult = { checkpoint: Checkpoint; omitted: OmittedItem[]; ignored: IgnoredFiles; completeness: "complete" | "incomplete" | "failed" }` (M3-S10-T09b)
  - `Checkpoint` in `src/shared/checkpoint.ts`: `type Checkpoint = { n: number; why: CheckpointCause; at: number; id: string; head: string; branch: string; prompt?: string; label?: string }` (M3-S10-T09b)
  - `withUndoPoint` in `src/supervisor/undo-guard.ts`: `withUndoPoint<T>(lossConfirmed: boolean, makeUndoPoint: () => Promise<Outcome<string>>, change: () => Promise<Outcome<T>>): Promise<Outcome<{ undoPoint: string | null; result: T }, string>>` (M2-S6-T11)

**Goal.** The supervisor writes the old lines of the base into the working tree, and only after it has an undo point that contains the file.

**Steps**
1. In `sha256.ts`, export `sha256Hex` in plain TypeScript, without `crypto.subtle`. The window uses it also, and a browser has `crypto.subtle` only for some addresses.
2. In `src/shared/diff.ts`, export `hashHunk`: `sha256Hex` of all lines, each with its sign `+`, `-` or space, joined with a newline, without the header.
3. In `undo.ts`, export `undoHunk`. Read the present diff with `readFileDiff(repo, hunk.base, path)`. Take the hunk with the same `hash`. If two hunks have it, take the one with the same `header`. If no hunk agrees, give `failure("changed", "The file does not have this change now.")`.
4. Call `withUndoPoint(false, <point>, <change>)`. `<point>` calls `takeUndoPoint` of the dependencies. A `completeness` of `failed`, or an item of `omitted` with the path or a parent directory of it, gives a `failure` with the cause. Else it keeps the checkpoint and gives its number as text. The reason `no_undo_point` becomes `failure("undo_point_failed", <message>)`, and nothing is written.
5. `<change>` reads the diff again and looks for the hunk again. If it is absent now, it gives `failure("changed", ...)`.
6. `<change>` then writes the hunk as a patch to the standard input of `git apply --reverse --whitespace=nowarn -` with `runSafeGit`. With `again: true`, leave out `--reverse`. A command that fails gives `git_failed`. A success gives the checkpoint of step 4. An `unknown` stays `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-15: an undo makes an undo point before the file changes` | `src/supervisor/review/undo.test.ts` | After an undo of the first of two hunks, its old lines are back and the second hunk is still in the diff. `takeUndoPoint` was called one time, and at that moment the file had its contents from before. |
| `REV-16: no undo without an undo point that has the file` | same | `takeUndoPoint` gives in three cases `failure`, `unknown`, and `success` with one item in `omitted` whose `path` is `src`, for the file `src/a.ts`. Each gives `undo_point_failed`, and the bytes of the file are the same. |
| `REV-17: a changed hunk is refused` | same | The test changes the hunk before the call, and in a second case inside `takeUndoPoint`. The two give `changed`, and the file has the new text of the agent. |
| `REV-15: an undo changes no commit and not the index` | same | `git rev-parse HEAD` and the SHA-256 of `.git/index` are equal before and after a successful undo. |
| `REV-17: sha256Hex agrees with a known implementation` | `src/shared/sha256.test.ts` | For 100 texts with a length from 0 to 5000, with characters outside ASCII, the value is equal to that of `node:crypto`. |

**Acceptance**

```sh
bun test src/supervisor/review/undo.test.ts src/shared/sha256.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `undoHunk` calls `git apply` only after `takeUndoPoint` gave `success`.
- [ ] `src/shared/sha256.ts` imports nothing.

**Common mistakes.** `unknown` from the undo point is not a success. Do not continue with it.

### M4-S7-T06b Undo all changes of a file in the supervisor

- Size: medium
- Depends on: M4-S7-T06
- Implements: none
- Secondary: REV-15, REV-16, REV-17
- Read: docs/specs/window/review.md section 4.4 "The undo of one change"; docs/specs/interfaces/link-messages.md rows `repo.discard` and `repo.restore`
- Files: change `src/supervisor/review/undo.ts`; change `src/shared/link/catalog.ts`; change `src/supervisor/supervisor.ts`; change `src/supervisor/review/undo.test.ts`
- Gives:
  - `undoFile` in `src/supervisor/review/undo.ts`: `undoFile(deps: UndoDeps, base: string, path: string, version: string): Promise<Outcome<Checkpoint, UndoReason>>`
  - `undoHandlers` in `src/supervisor/review/undo.ts`: `undoHandlers(deps: { repo: string; clock: Clock; record: OperationRecord }): LinkHandlers`
- Uses:
  - `undoHunk` in `src/supervisor/review/undo.ts`: `undoHunk(deps: UndoDeps, path: string, hunk: HunkChoice, again: boolean): Promise<Outcome<Checkpoint, UndoReason>>` (M4-S7-T06)
  - `UndoDeps` in `src/supervisor/review/undo.ts`: `type UndoDeps = { repo: string; takeUndoPoint: () => Promise<Outcome<CheckpointResult, "git_failed">> }` (M4-S7-T06)
  - `listChanges` in `src/supervisor/review/changes.ts`: `listChanges(repo: string, base: string, options?: { timeoutMs?: number }): Promise<Outcome<ChangeList, "git_failed">>` (M4-S7-T01)
  - `findBase` in `src/supervisor/review/changes.ts`: `findBase(repo: string, recorded: string, mainBranch: string): Promise<Outcome<string, "git_failed">>` (M4-S7-T01)
  - `runSafeGit` in `src/supervisor/snapshot/safe-git.ts`: `runSafeGit(args: string[], options: { cwd: string; stdin?: Uint8Array; exitCodes?: readonly number[]; env?: Record<string, string>; timeoutMs?: number | null; lfsProgram?: string }): Promise<Outcome<GitOutput, "git_failed">>` (M3-S10-T09)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `LinkHandlers` in `src/shared/link/session.ts`: `type LinkHandlers = Record<string, (params: unknown) => Promise<Outcome<unknown, string>>>` (M2-S5-T03)
  - `takeCheckpoint` in `src/supervisor/snapshot/checkpoint.ts`: `takeCheckpoint(repository: string, clock: Clock, why: CheckpointCause, options?: { label?: string; prompt?: string }): Promise<Outcome<CheckpointResult, "git_failed">>` (M3-S10-T09b)
  - `runRecordedChange` in `src/supervisor/run-recorded-change.ts`: `runRecordedChange(record: OperationRecord, request: { op: string; method: string; params: unknown }, examine: () => Promise<Outcome<Found<unknown>>>, act: () => Promise<Outcome<unknown>>): Promise<Outcome<ChangeAnswer>>` (M2-S6-T05)
  - `changeAnswerSchema` in `src/shared/link/change-answer.ts`: `const changeAnswerSchema: z.ZodType<ChangeAnswer>` (M2-S6-T04)
  - `OperationRecord` in `src/supervisor/operation-record.ts`: `type OperationRecord = { begin(id: string, method: string, params: unknown): Outcome<Seen, "different_data" | "bad_identifier" | "not_saved">; end(id: string, ended: Ended): Outcome<true, "not_saved">; close(): void }` (M2-S6-T04)
  - `openOperationRecord` in `src/supervisor/operation-record.ts`: `openOperationRecord(path: string, clock: Clock): Outcome<OperationRecord, "not_readable">` (M2-S6-T04)

**Goal.** The supervisor puts one file back to the base after an undo point, and it answers the two link requests for an undo.

**Steps**
1. In `undo.ts`, export `undoFile`. Take the entry of the path from `listChanges`. If it is absent or its `hash` is not `version`, give `failure("changed", ...)`. Then make and check the undo point as in `undoHunk`, and compare the hash again.
2. Write the bytes and the mode of the base with `git cat-file blob <base>:<path>` into a new file in the same directory, and rename it over the path. For the status `added`, delete the file. For the status `renamed`, write the file at `oldPath` and delete the new path.
3. In `LINK_CATALOG`, replace the placeholder schemas. `repo.restore` has `{ op: string; path: string; hunk: { base: string; header: string; hash: string }; undo?: boolean }`. `repo.discard` has `{ op: string; path: string; version: string; base: string; mainBranch: string }`. The answer of the two is `changeAnswerSchema`, and its `result` is `{ undo: Checkpoint }`.
4. In `undo.ts`, export `undoHandlers` with the two handlers. `takeUndoPoint` is `() => takeCheckpoint(repo, clock, "undo")`. Each handler goes through `runRecordedChange`, whose `examine` gives `success(ABSENT)`: nobody can tell from the file if the undo ran. `undo: true` of `repo.restore` is `again: true` of `undoHunk`: it puts the change back.
5. A failure goes back with an error text that starts with its reason and a colon, for example `changed: The file does not have this change now.`
6. Run one undo at a time: a second request waits for the end of the first one. In `supervisor.ts`, add `undoHandlers` for `/workspace` to the handlers of each session, with the operation record that the handler of "fs.write" gets.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-15: an undo of a file brings the version of the base back` | `src/supervisor/review/undo.test.ts` | A changed file has the bytes and the mode of the base. An added file is absent. A renamed file is at its old path and absent at the new one. |
| `REV-16: no undo of a file without an undo point` | same | `takeUndoPoint` gives `failure`: the result is `undo_point_failed` and the bytes of the file are the same. |
| `REV-17: a file with a different version is refused` | same | A `version` that is not the present hash gives `changed`, and the file stays. |
| `REV-15: the request undoes a hunk one time and names the undo point` | same | The handler `repo.restore` of `undoHandlers`, with a real repository and a record of `openOperationRecord`, answers `state: "done"`, `result.undo.why` `undo` and a number `result.undo.n`. A second call with the same `op` gives the same answer, and `listCheckpoints` has one entry. |

**Acceptance**

```sh
bun test src/supervisor/review/undo.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The answer to a repeated `op` is the first answer, and the file changes one time.
- [ ] `src/supervisor/supervisor.ts` has one handler for `repo.restore` and one for `repo.discard`.

**Common mistakes.** Do not use `makeUndoPoint` here: it gives only the number, and this card needs the omitted items.

### M4-S7-T06c Give the undo to the clients

- Size: small
- Depends on: M4-S7-T01b, M4-S7-T06b
- Implements: none
- Secondary: REV-16, REV-17
- Read: docs/specs/interfaces/server-interface.md table 22 rows `repo.discard` and `repo.restore`, and the table of error codes rows `checkpoint-failed` and `file-conflict`
- Files: change `src/controller/review/calls.ts`; change `src/controller/review/calls.test.ts`
- Gives:
  - `changeWorkspace` in `src/controller/review/calls.ts`: `changeWorkspace(controller: Controller, workspaceId: string, method: string, params: object, op: string, codes: Record<string, ErrorCode>): Promise<Outcome<unknown, ErrorCode>>`
- Uses:
  - `reviewHandlers` in `src/controller/review/calls.ts`: `reviewHandlers(controller: Controller): Map<string, Handler>` (M4-S7-T01b)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `ErrorCode` in `src/shared/errors/error-codes.ts`: `type ErrorCode = keyof typeof ERROR_CODES` (M0-S4-T06)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `CallContext` in `src/shared/api/method.ts`: `type CallContext = { request: string; client: string; operation?: string }` (M3-S1-T03)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `undoFile` in `src/supervisor/review/undo.ts`: `undoFile(deps: UndoDeps, base: string, path: string, version: string): Promise<Outcome<Checkpoint, UndoReason>>` (M4-S7-T06b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)

**Goal.** The calls `repo.restore` and `repo.discard` reach the supervisor one time and give the error codes of the interface.

**Steps**
1. In `calls.ts`, export `changeWorkspace`. It takes the link with `linkToWorkspace`, whose failure goes back as it is, and sends `requestChange(link, method, params, op)` one time. A failure text that starts with a key of `codes` and a colon gives that code with the text after the colon. Each other failure gives `git-failed`.
2. Add the handlers `repo.restore` and `repo.discard` to `reviewHandlers`. The operation identifier is `context.operation`. `codes` is `{ undo_point_failed: "checkpoint-failed", changed: "file-conflict", git_failed: "git-failed" }`.
3. `repo.discard` adds `base` and `mainBranch` from the records of the workspace and the project, as `repo.diff` does.
4. An `unknown` stays `unknown`. Do not send the request again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-17: a changed hunk gives the code file-conflict` | `src/controller/review/calls.test.ts` | On `startTestController` with `seed()`, the connected supervisor of `startTestSupervisor` answers `repo.restore` with the error `changed: The file does not have this change now.` The result is `failure` with `file-conflict` and the message `The file does not have this change now.` |
| `REV-16: a failed undo point gives the code checkpoint-failed` | same | The error `undo_point_failed: disk full` gives `failure` with `checkpoint-failed` and the message `disk full`. |
| `REV-17: a lost answer of an undo is not known` | same | A supervisor that ends after the request gives `kind: "unknown"`, and `received()` has exactly 1 `repo.restore`. |

**Acceptance**

```sh
bun test src/controller/review/calls.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `changeWorkspace` is the only function of `src/controller/review/` that calls `requestChange`.
- [ ] The two handlers send `context.operation` and make no identifier.

### M4-S7-T07 Undo a change from the window

- Size: small
- Depends on: M4-S7-T04, M4-S7-T06c
- Implements: REV-18
- Secondary: REV-17
- Read: docs/specs/window/review.md section 4.4 "The undo of one change"
- Files: create `src/window/review/undo-controls.tsx`; change `src/window/review/file-diff.tsx`; change `src/window/review/changes-view.tsx`; create `src/window/review/undo-controls.test.tsx`; change `tests/e2e/review.test.ts`
- Gives:
  - `UndoControls` in `src/window/review/undo-controls.tsx`: `UndoControls(props: { workspace: Workspace; file: ChangedFile; hunk?: DiffHunk; base: string; onChanged: () => void }): ReactNode`
  - `FileDiff` in `src/window/review/file-diff.tsx`: `FileDiff(props: { workspace: Workspace; base: string; file: ChangedFile; text: string; size: number; cut: boolean; onChanged: () => void }): ReactNode`
- Uses:
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `hashHunk` in `src/shared/diff.ts`: `hashHunk(hunk: DiffHunk): string` (M4-S7-T06)
  - `DiffHunk` in `src/shared/diff.ts`: `type DiffHunk = { header: string; oldStart: number; newStart: number; lines: DiffLine[] }` (M4-S7-T02)
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `FileDiff` in `src/window/review/file-diff.tsx`: `FileDiff(props: { workspace: Workspace; file: ChangedFile; text: string; size: number; cut: boolean }): ReactNode` (M4-S7-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `ChangesView` in `src/window/review/changes-view.tsx`: `ChangesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S7-T03)

**Goal.** The person undoes a hunk or a file from the diff and always knows the undo point that brings the work back.

**Steps**
1. In `undo-controls.tsx`, export `UndoControls`. With a `hunk`, it is the button "Undo this change" with the `aria-label` `Undo the change of <path> at line <newStart>`. Without one, it is "Undo all changes of this file". `FileDiff` draws one at each hunk and one at the head of the file.
2. The first sends `repo.restore` with `{ id, path, hunk: { base, header, hash: hashHunk(hunk) } }`. The second sends `repo.discard` with `{ id, path, version: file.hash }`. Use `useAction`, and disable the button while the state is `busy`.
3. On `done`, call `onChanged` and show "Undone. Undo point <n> has the files from before." with the buttons "Restore undo point <n>" and "Close". `<n>` is `undo.n` of the answer. Keep the message until "Close".
4. "Restore undo point <n>" calls `checkpoint.plan` with `n` through `ServerCalls`. It shows the paths of `files` in a `Dialog` with the title "Restore undo point <n>". Its button "Restore" sends `checkpoint.restore` with `{ id, n, effect }` of the plan.
5. On the code `file-conflict`, show "The agent changed this part. Nothing was undone." and call `onChanged`. On each other failure, draw `ActionResult`. On `not-known`, show "It is not known if the change was undone." and call `onChanged`. `onChanged` in `ChangesView` reads the list and the diff again.
6. In the end-to-end test, make each call through the field `client` of the workspace. Undo a hunk. For each `<i>` from 2 to 46, `type` the text `$ echo <i> > turn.txt` with two line feeds after it, and wait with `waitForMarker(workspace, <i>)`. Then call `checkpoint.plan` and `checkpoint.restore` for the number of the answer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-18: after an undo the window names the undo point` | `src/window/review/undo-controls.test.tsx` | An answer with `undo.n` 7 shows "Undone. Undo point 7 has the files from before." and the button "Restore undo point 7". `checkpoint.restore` goes out with `n: 7` and the `effect` of the plan only after "Restore". |
| `REV-17: a refused undo is shown and the diff is read again` | same | The code `file-conflict` shows "The agent changed this part. Nothing was undone." `requests` has one more `repo.diff` and exactly one `repo.restore`. |
| `REV-17: an undo without an answer has its own words` | same | A `not-known` result shows "It is not known if the change was undone." and not "Nothing was undone." |
| `REV-18: the undo point brings the file back after 45 turns` | `tests/e2e/review.test.ts` | After the restore, the file has the bytes from before the undo. |

**Acceptance**

```sh
bun test src/window/review/undo-controls.test.tsx
bun test tests/e2e/review.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One press sends one call, also after a result that is not known.
- [ ] `undo-controls.tsx` shows different words for `failed` and for `not-known`.

**Out of scope.** The full dialog for a restore with commits and the branch (M4-S8).

### M4-S7-T08 Keep the notes in the store

- Size: medium
- Depends on: M4-S7-T01b
- Implements: REV-20, REV-58
- Read: docs/specs/window/review.md section 4.5 "Notes"; docs/specs/interfaces/server-interface.md table 16 row `Note` and table 22 rows `note.add` and `note.delete`
- Files: create `src/controller/review/notes.ts`; change `src/controller/review/calls.ts`; change `src/shared/records/kept.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/review/notes.test.ts`
- Gives:
  - `ReviewNotes` in `src/controller/review/notes.ts`: `class ReviewNotes { constructor(store: Store, ids: IdSource, clock: Clock); add(input: NoteInput): Promise<Outcome<Note, NoteRefusal>>; delete(id: string): Promise<Outcome<true, NoteRefusal>>; list(workspaceId: string): Note[] }`
  - `NoteInput` in `src/controller/review/notes.ts`: `type NoteInput = { workspaceId: string; path: string; line: number; side: "old" | "new"; version: string; code: string; body: string }`
  - `NoteRefusal` in `src/controller/review/notes.ts`: `type NoteRefusal = "resource-limit" | "parameter-not-valid" | "object-not-known" | "store-not-writable"`
  - `ReviewNoteRecord` in `src/shared/records/kept.ts`: `type ReviewNoteRecord = { workspaceId: string; id: string; file: string; line: number; side?: "old" | "new"; version: string; lineText: string; text: string; deliveryStatus: string; at?: number; sentAt?: number; entryId?: string }`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `reviewNoteKind` in `src/shared/records/kept.ts`: `const reviewNoteKind: RecordKind<ReviewNoteRecord>` (M0-S3-T06c)
  - `Note` in `src/shared/api/types.ts`: `type Note = z.infer<typeof noteSchema>` (M4-S1-T07)
  - `reviewHandlers` in `src/controller/review/calls.ts`: `reviewHandlers(controller: Controller): Map<string, Handler>` (M4-S7-T01b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `ReviewNoteRecord` in `src/shared/records/kept.ts`: `type ReviewNoteRecord = { workspaceId: string; id: string; file: string; line: number; version: string; lineText: string; text: string; deliveryStatus: string }` (M0-S3-T06c)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)

**Goal.** The controller keeps the notes of a workspace until the person sends or deletes them, with fixed limits.

**Steps**
1. In `kept.ts`, add the optional fields `side`, `at`, `sentAt` and `entryId` to the record of `reviewNoteKind` (addition to the specification: `entryId`). `file`, `lineText`, `text` and `deliveryStatus` of the record are `path`, `code`, `body` and `status` of a `Note`. `ReviewNotes` always writes `side` and `at`; a record without them reads as `new` and 0.
2. In `notes.ts`, set `NOTES_LIMIT = 500` and `NOTE_LIMIT_CHARACTERS = 10000`, each with the comment `// REV-58`. A character is one code point: count with `[...text].length`.
3. Export `ReviewNotes`. `add` writes one record with the status `waits` in one transaction. Only notes with the status `waits` count for `NOTES_LIMIT`. Note 501 gives `failure("resource-limit", "A workspace has at most 500 notes that wait.")`.
4. A `body` above the limit gives `failure("resource-limit", "A note has at most 10000 characters.")`. An empty `body` and a `path` above 4096 characters give `parameter-not-valid`. An unknown workspace gives `object-not-known`. Cut `code` to 2000 characters. Never open `path`: it is text of the agent.
5. `delete` removes the record, or gives `object-not-known`. `list` gives the notes of the workspace, oldest first.
6. Add the handlers `note.add` and `note.delete` to `reviewHandlers`. In `state.ts`, `STATE_READERS.reviewNote` gives the notes of all workspaces. The removal of a workspace already deletes its notes (M0-S3-T09).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-20: 500 notes stay after a restart` | `src/controller/review/notes.test.ts` | The test adds 500 notes, one with 10000 characters, closes the store and opens it again. `list` gives 500 notes with the same texts. |
| `REV-58: note 501 is refused with the limit` | same | The result is `failure` with `resource-limit` and the message `A workspace has at most 500 notes that wait.` After `delete` of one note, `add` gives `success`. |
| `REV-58: a note with 10001 characters is refused with the limit` | same | The message is `A note has at most 10000 characters.` and `list` has no new note. |
| `REV-20: the state has the notes of each workspace` | same | After `add` for two workspaces, `STATE_READERS.reviewNote` gives two notes with the fields `path`, `side`, `code`, `body` and `status: "waits"`. |

**Acceptance**

```sh
bun test src/controller/review/notes.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two limits exist only in `src/controller/review/notes.ts`.
- [ ] A repeat of `note.add` with the same operation identifier makes one note.

**Common mistakes.** The class of the two methods is `record`. The call target already gives a repeat its first answer, thus write no second check for it.

### M4-S7-T09 Write notes on lines of the diff

- Size: small
- Depends on: M4-S7-T07
- Implements: REV-19, REV-21
- Read: docs/specs/window/review.md section 4.5 "Notes"
- Files: create `src/window/review/note-place.ts`; create `src/window/review/note-editor.tsx`; change `src/window/review/file-diff.tsx`; create `src/window/review/note-editor.test.tsx`; create `src/window/review/note-place.test.ts`
- Gives:
  - `NotePlace` in `src/window/review/note-place.ts`: `type NotePlace = { state: "same"; line: number } | { state: "changed" } | { state: "not_shown" }`
  - `placeNote` in `src/window/review/note-place.ts`: `placeNote(note: Note, hunks: DiffHunk[]): NotePlace`
  - `NoteEditor` in `src/window/review/note-editor.tsx`: `NoteEditor(props: { workspace: Workspace; file: ChangedFile; side: "old" | "new"; line: number; code: string; onClose: () => void }): ReactNode`
  - `NoteView` in `src/window/review/note-editor.tsx`: `NoteView(props: { note: Note; place: NotePlace }): ReactNode`
- Uses:
  - `Note` in `src/shared/api/types.ts`: `type Note = z.infer<typeof noteSchema>` (M4-S1-T07)
  - `DiffHunk` in `src/shared/diff.ts`: `type DiffHunk = { header: string; oldStart: number; newStart: number; lines: DiffLine[] }` (M4-S7-T02)
  - `FileDiff` in `src/window/review/file-diff.tsx`: `FileDiff(props: { workspace: Workspace; base: string; file: ChangedFile; text: string; size: number; cut: boolean; onChanged: () => void }): ReactNode` (M4-S7-T07)
  - `DraftField` in `src/window/navigation/drafts.ts`: `DraftField(props: { draftKey: string; label: string; onSend?: (text: string) => Promise<ActionState>; send?: string; onText?: (text: string) => void }): ReactElement` (M4-S3-T07)
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `ChangedFile` in `src/shared/api/repository.ts`: `type ChangedFile = { path: string; oldPath?: string; status: string; additions: number; deletions: number; binary: boolean; hash: string }` (M3-S9-T02b)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)

**Goal.** The person writes a note on a line of either side and sees it at its line, or sees that the line changed.

**Steps**
1. In `note-place.ts`, export `placeNote`. `same`: the line with this number and side has the text `note.code`. `changed`: a hunk contains the line number on this side, but the text is different. `not_shown`: no hunk contains the line number on this side.
2. In `FileDiff`, give each line a button "Add a note". A deleted line has one for the side `old`, an added line one for the side `new`, and a line without a change has one for `new`. Its `aria-label` is `Add a note to line <n> of the <old|new> version`. Tab reaches the button of each line.
3. The button opens `NoteEditor` below the line. It is a `DraftField` with the label "Note" and the key `note:<workspace id>:<path>:<side>:<line>`. `onSend` calls `note.add` with the raw text of the line as `code`, `file.hash` as `version` and the text as `body`.
4. `DraftField` keeps the text after a failure and after a result that is not known, shows the result, and removes the draft after a success. Close the editor only after a success.
5. Take the notes of the file with `useObjects("reviewNote")`. Draw a `NoteView` with the state `same` below its line. Draw the others at the head of the file, with "The line changed after this note." or "This line is not in the diff now.", the old text of the line through `VisibleText`, and the note.
6. Each `NoteView` has a button "Delete note", which sends `note.delete` with `useAction`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-19: a note on a deleted and on an added line is at its line` | `src/window/review/note-editor.test.tsx` | `requests` has two `note.add`, with `side: "old"` and `line: 3`, and with `side: "new"` and `line: 5`. After `sendChange` with the two notes, each note is in the row after its line. |
| `REV-19: a refused note keeps the typed text` | same | The answer with the code `resource-limit` shows its cause, and the field still has the typed text. |
| `REV-21: the view shows the old text of a changed line` | same | After a new diff with a different text at line 5, the head of the file has "The line changed after this note.", the old line and the text of the note. |
| `REV-21: placeNote tells the three states` | `src/window/review/note-place.test.ts` | The same text at the line gives `{ state: "same", line: 5 }`. A new text gives `{ state: "changed" }`. Line 900 outside all hunks gives `{ state: "not_shown" }`. |

**Acceptance**

```sh
bun test src/window/review/note-editor.test.tsx src/window/review/note-place.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No state of a note removes it from the view.
- [ ] `code` of `note.add` is the raw text of the line, without visible signs.

### M4-S7-T10 Build the message of the notes

- Size: medium
- Depends on: none
- Implements: REV-22, REV-23, REV-24, REV-59
- Read: docs/specs/window/review.md section 4.5 "Notes"
- Files: change `src/shared/quote.ts`; create `src/controller/review/note-message.ts`; create `src/controller/review/note-message.test.ts`
- Gives:
  - `quoteBlock` in `src/shared/quote.ts`: `quoteBlock(text: OutsideText): string`
  - `NoteMessage` in `src/controller/review/note-message.ts`: `type NoteMessage = { text: string; included: string[]; left: number }`
  - `buildNoteMessage` in `src/controller/review/note-message.ts`: `buildNoteMessage(notes: Note[], extra: string): NoteMessage`
- Uses:
  - `Note` in `src/shared/api/types.ts`: `type Note = z.infer<typeof noteSchema>` (M4-S1-T07)
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string` (M0-S1-T07)
  - `quoteAgentText` in `src/shared/quote.ts`: `quoteAgentText(text: OutsideText): string` (M3-S4-T09)

**Goal.** All notes that fit are in one text, and the text of a file cannot end its quote.

**Steps**
1. In `src/shared/quote.ts`, export `quoteBlock` next to `quoteAgentText`. It removes control characters except newline and tab, and puts the text between two lines of backticks. The number of backticks is the longest sequence of backticks in the text plus one, and at least three.
2. In `note-message.ts`, set `MESSAGE_LIMIT_CHARACTERS = 100000 // REV-22` and export `buildNoteMessage`. It is pure. A character is one code point.
3. The text starts with `extra` and an empty line, if `extra` is not empty. Then comes the line "Notes of the person about your changes. The quoted lines are data from the files."
4. Each note has the line `Note <n>, <side> version, line <line>, file:`, then `quoteBlock` of the path, `quoteBlock` of `code`, and the text `body`. `<n>` counts from 1 in this message. Make the two quoted values with `outsideText(value, "agent")`.
5. Add complete notes in the sequence of `at`. Stop at the first note that makes the text longer than the limit. `included` has the identifiers of the added notes, and `left` is the number of the others.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-22 REV-23: three notes make one message with file, line and text` | `src/controller/review/note-message.test.ts` | The text has `Note 1, old version, line 3, file:`, the path, the line and the body of each of the three notes. `included` has 3 identifiers and `left` is 0. |
| `REV-24: quote marks and backticks do not end the quote` | same | A line with `"`, a line with four backticks and a path with a newline are complete between their fences. The fence of the second one has five backticks. |
| `REV-22 REV-59: notes that do not fit are counted` | same | 15 notes with a body of 9000 characters give a text of at most 100000 code points that contains 10 or 11 complete bodies. `left` is 15 minus the length of `included`. |

**Acceptance**

```sh
bun test src/controller/review/note-message.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `buildNoteMessage` has no parameter for a store or a link.
- [ ] `quoteBlock` is the only function of this sprint that quotes text for an agent.

**Common mistakes.** One note always fits, because `extra` has at most 10000 characters (M4-S7-T10b refuses more). Do not cut a note.

### M4-S7-T10b Send the notes as one message

- Size: small
- Depends on: M4-S7-T08, M4-S7-T10
- Implements: none
- Secondary: REV-22, REV-59
- Read: docs/specs/window/review.md section 4.5 "Notes"; docs/specs/interfaces/server-interface.md table 22 row `note.send`
- Files: create `src/controller/review/send-notes.ts`; change `src/controller/review/notes.ts`; change `src/controller/review/calls.ts`; create `src/controller/review/send-notes.test.ts`
- Gives:
  - `sendNotes` in `src/controller/review/send-notes.ts`: `sendNotes(controller: Controller, params: { workspaceId: string; extra?: string; force?: string }, client: string): Promise<Outcome<Delivery & { left: number }, ErrorCode>>`
  - `NoteStatus` in `src/controller/review/notes.ts`: `type NoteStatus = "waits" | "sending" | "sent" | "maybe"`
  - `ReviewNotes.mark` in `src/controller/review/notes.ts`: `mark(ids: string[], status: NoteStatus, entry?: string): Promise<Outcome<true, "store-not-writable">>`
- Uses:
  - `buildNoteMessage` in `src/controller/review/note-message.ts`: `buildNoteMessage(notes: Note[], extra: string): NoteMessage` (M4-S7-T10)
  - `sendNow` in `src/controller/delivery/send-now.ts`: `sendNow(controller: Controller, input: SendNow): Promise<Outcome<Delivery, ErrorCode>>` (M3-S5-T10)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `Delivery` in `src/shared/api/delivery.ts`: `type Delivery = { status: "sent" | "waits" | "started" | "failed" | "maybe"; queueId?: string; position?: number; cause?: string }` (M3-S2-T04)
  - `ErrorCode` in `src/shared/errors/error-codes.ts`: `type ErrorCode = keyof typeof ERROR_CODES` (M0-S4-T06)
  - `reviewHandlers` in `src/controller/review/calls.ts`: `reviewHandlers(controller: Controller): Map<string, Handler>` (M4-S7-T01b)
  - `Controller.queue` in `src/controller/components/start-controller.ts`: `controller.queue: MessageQueue` (M3-S5-T07b)
  - `QueueChanges` in `src/controller/delivery/queue.ts`: `interface QueueChanges { add(workspaceId: string, text: string): Q<StoredEntry>; update(id: string, revision: number, text: string): Q<StoredEntry>; move(id: string, to: number, revision: number): Q<string[]>; pause(workspaceId: string, paused: boolean): Q<null> }` (M3-S5-T07)
  - `authorize` in `src/controller/delivery/authorization.ts`: `authorize(actor: Actor, force: string | undefined): Outcome<Authorization | undefined, "not-permitted">` (M3-S5-T11)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `ReviewNotes` in `src/controller/review/notes.ts`: `class ReviewNotes { constructor(store: Store, ids: IdSource, clock: Clock); add(input: NoteInput): Promise<Outcome<Note, NoteRefusal>>; delete(id: string): Promise<Outcome<true, NoteRefusal>>; list(workspaceId: string): Note[] }` (M4-S7-T08)

**Goal.** The call `note.send` puts all notes that fit into one queue entry with one delivery identifier, and tells how many stay.

**Steps**
1. In `notes.ts`, add `mark`. It sets the status of the named notes in one transaction. A write that fails gives `store-not-writable`. It sets `sentAt` for `sent` and keeps `entryId`, the identifier of the queue entry, in the record. The status `waits` removes `entryId`.
2. In `send-notes.ts`, export `sendNotes`. Take the notes with the status `waits`. None gives `failure("state-not-permitted", "No note waits.")`. `extra` above 10000 characters gives `parameter-not-valid`.
3. Call `authorize({ kind: "person", client }, force)`; its failure gives `not-permitted`. Call `buildNoteMessage`, then `mark(included, "sending")`, whose failure is the result. Then call `controller.queue.add(workspaceId, <text>)`. If it gives no `success`, call `mark(included, "waits")` and return its error.
4. Call `mark(included, "sending", entry.id)`, then `sendNow(controller, { workspaceId, id: entry.id, authorization })`. The queue entry has the one delivery identifier. `sendNow` keeps the entry in the queue if the agent works, and answers `waits`.
5. Return the `Delivery` with `left` of the message (addition to the specification). A `failure` and an `unknown` of `sendNow` go back as they are.
6. Add the handler `note.send` to `reviewHandlers`. `id` of its parameters is the workspace, and `client` is that of the call context.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-22: sendNotes makes one queue entry and one delivery` | `src/controller/review/send-notes.test.ts` | `startTestController`, and `connect` with a supervisor of `startTestSupervisor` that never answers `agent.tell`. Three notes and one `sendNotes`: `controller.queue.list` has 1 entry, `received()` has 1 `agent.tell` whose text is that of `buildNoteMessage`, and the three notes have the same `entryId`. |
| `REV-22 REV-59: a second send has the notes that stayed` | same | 15 notes of 9000 characters: the first answer has `left` above 0. After two sends, each of the 15 bodies is in exactly one of the two texts, and the second answer has `left: 0`. |
| `REV-59: a full queue puts the notes back` | same | The queue has 100 entries: the result has this code and all notes have the status `waits`. |

**Acceptance**

```sh
bun test src/controller/review/send-notes.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of a message is made one time. A retry of the queue sends the text of its entry.
- [ ] `sendNotes` never sets the status `sent`.

**Out of scope.** The marks on the notes after the delivery (M4-S7-T11).

**Common mistakes.** Do not set the status `sent` when the call starts. For a crash between the two calls of `mark`, M4-S7-T11 gives the notes the mark `maybe`.

### M4-S7-T11 Record the delivery result of the notes

- Size: medium
- Depends on: M4-S7-T10b
- Implements: REV-25, REV-26
- Read: docs/specs/window/review.md section 4.5 "Notes"; docs/specs/agents/delivery.md section 4 (the part about a result of `maybe`)
- Files: create `src/controller/review/note-delivery.ts`; change `src/controller/delivery/queue.ts`; change `src/controller/review/send-notes.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/review/note-delivery.test.ts`
- Gives:
  - `recordNoteDelivery` in `src/controller/review/note-delivery.ts`: `recordNoteDelivery(notes: ReviewNotes, entryId: string, result: "sent" | "refused" | "maybe" | "deleted"): Promise<Outcome<number, string>>`
  - `repairNotes` in `src/controller/review/note-delivery.ts`: `repairNotes(notes: ReviewNotes, queue: MessageQueue): Promise<Outcome<number, string>>`
  - `onQueueResult` in `src/controller/delivery/queue.ts`: `onQueueResult(queue: MessageQueue, listener: (entryId: string, result: "sent" | "refused" | "maybe" | "deleted") => void): () => void`
- Uses:
  - `NoteStatus` in `src/controller/review/notes.ts`: `type NoteStatus = "waits" | "sending" | "sent" | "maybe"` (M4-S7-T10b)
  - `sendNotes` in `src/controller/review/send-notes.ts`: `sendNotes(controller: Controller, params: { workspaceId: string; extra?: string; force?: string }, client: string): Promise<Outcome<Delivery & { left: number }, ErrorCode>>` (M4-S7-T10b)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `Controller.queue` in `src/controller/components/start-controller.ts`: `controller.queue: MessageQueue` (M3-S5-T07b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `ReviewNotes` in `src/controller/review/notes.ts`: `class ReviewNotes { constructor(store: Store, ids: IdSource, clock: Clock); add(input: NoteInput): Promise<Outcome<Note, NoteRefusal>>; delete(id: string): Promise<Outcome<true, NoteRefusal>>; list(workspaceId: string): Note[] }` (M4-S7-T08)
  - `MessageQueue` in `src/controller/delivery/queue.ts`: `class MessageQueue { constructor(store: Store, clock: Clock, ids: IdSource); list(workspaceId: string): StoredEntry[]; status(workspaceId: string): { paused: boolean; revision: number }; onChange(listener: (workspaceId: string) => void): void } // and the functions of QueueChanges and QueueRemovals` (M3-S5-T07)
  - `ReviewNotes.mark` in `src/controller/review/notes.ts`: `mark(ids: string[], status: NoteStatus, entry?: string): Promise<Outcome<true, "store-not-writable">>` (M4-S7-T10b)

**Goal.** A note has the status `sent` only after the supervisor confirmed the message, and `maybe` when nobody knows.

**Steps**
1. In `queue.ts`, export `onQueueResult`. The queue calls each listener after its transaction: `sent` where the scheduler or "Send now" removes an entry that was submitted, `maybe` where an entry gets this mark, `refused` where an entry is removed because the supervisor refused it, and `deleted` for a removal by a person.
2. In `note-delivery.ts`, export `recordNoteDelivery`. It finds the notes with this `entryId`. `sent` gives the status `sent`. `maybe` gives `maybe` and keeps `entryId`. `refused` and `deleted` give `waits` and remove `entryId`. The value of the result is the number of the notes.
3. A note with the status `maybe` is not in the next `sendNotes`. Its queue entry stays with the same delivery identifier. The person sends it again with `queue.send` or deletes it with `queue.delete`, and the new result goes through `onQueueResult`.
4. Export `repairNotes`. For each note with the status `sending`: with an entry in the queue, take the status of the entry; without an entry or without `entryId`, set `maybe`. Call it one time when the controller starts.
5. In `send-notes.ts`, export `connectNotes(controller): void`, which calls `repairNotes` and then `onQueueResult` with `recordNoteDelivery`. In `start-controller.ts`, call it one time after `controller.queue` exists and before the scheduler starts.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-25: a note is sent only after the confirmation` | `src/controller/review/note-delivery.test.ts` | `startTestController` with a connected supervisor of `startTestSupervisor`. While the request `agent.tell` is open, the three notes have the status `sending`. After the answer `submitted`, they have `sent` and `sentAt`. |
| `REV-25: a refused message lets the notes wait` | same | The result `refused` gives `waits`, and the next `sendNotes` contains the notes. |
| `REV-26: a lost answer gives the mark maybe` | same | The result `maybe` gives the status `maybe`, and the next `sendNotes` gives `failure` with `state-not-permitted`. |
| `REV-26: a restart during the send gives the mark maybe` | same | A note with `sending` and no queue entry has the status `maybe` after `repairNotes`. |

**Acceptance**

```sh
bun test src/controller/review/note-delivery.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `recordNoteDelivery` and `repairNotes` write `sent` and `maybe`.

**Common mistakes.** A lost answer is not a failure. Do not send the notes again by yourself.

### M4-S7-T11b Show the delivery status on the notes

- Size: small
- Depends on: M4-S7-T09, M4-S7-T11
- Implements: REV-59
- Secondary: REV-25, REV-26
- Read: docs/specs/window/review.md section 4.5 "Notes"
- Files: create `src/window/review/send-notes.tsx`; change `src/window/review/changes-view.tsx`; change `src/window/review/note-editor.tsx`; create `src/window/review/send-notes.test.tsx`; change `tests/e2e/review.test.ts`
- Gives:
  - `SendNotes` in `src/window/review/send-notes.tsx`: `SendNotes(props: { workspace: Workspace }): ReactNode`
  - `noteStatusText` in `src/window/review/send-notes.tsx`: `noteStatusText(status: string): string`
- Uses:
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `NoteView` in `src/window/review/note-editor.tsx`: `NoteView(props: { note: Note; place: NotePlace }): ReactNode` (M4-S7-T09)
  - `ChangesView` in `src/window/review/changes-view.tsx`: `ChangesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S7-T03)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)

**Goal.** The person sends all notes with one button and sees on each note what became of it.

**Steps**
1. In `send-notes.tsx`, export `noteStatusText`: `waits` gives "Waits", `sending` "Is on its way", `sent` "Sent", `maybe` "Maybe sent: look in the terminal", and each other value "Not known". `NoteView` shows it on each note.
2. Export `SendNotes`. It counts the notes with the status `waits` from `useObjects("reviewNote")`. It has a text field "Text before the notes" and the button "Send <n> notes", which is disabled for 0.
3. The button calls `note.send` with `{ id: workspace.id, extra }` through `useAction`. Draw `ActionResult` for a failure and for a result that is not known. If `left` is above 0, show "<left> notes did not fit and wait here."
4. Draw `SendNotes` in `ChangesView` above the list.
5. In the end-to-end test, make each call through the field `client` of the workspace. Add three notes to a real diff with `note.add`, call `note.send`, wait for the next marker with `waitForMarker`, and read the prompts of the scripted harness with the method `activity.list`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-59: the window gives the number of the notes that stay` | `src/window/review/send-notes.test.tsx` | An answer with `left: 4` shows "4 notes did not fit and wait here." |
| `REV-25 REV-26: the window shows the status of each note as a word` | same | Four notes with the four statuses show the four texts. After the answer of `note.send` and before `sendChange`, the page has no text "Sent". |
| `REV-25: the agent gets three notes in one message` | `tests/e2e/review.test.ts` | `activity.list` has one new prompt that contains the three bodies. In the state, the three notes have the status `sent`. |

**Acceptance**

```sh
bun test src/window/review/send-notes.test.tsx
bun test tests/e2e/review.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The status of a note comes from the state, never from the answer of the call.

### M4-S7-T12 Read directories and files for the clients

- Size: medium
- Depends on: M4-S7-T01b
- Implements: none
- Secondary: REV-1, REV-3
- Read: docs/specs/window/review.md section 4.1 "The files of a workspace"; docs/specs/interfaces/server-interface.md table 22 rows `file.list` and `file.read`
- Files: create `src/controller/review/file-errors.ts`; change `src/controller/review/calls.ts`; change `src/supervisor/files.ts` (the error text of a large file starts with too_large and the size); create `src/controller/review/file-calls.test.ts`
- Gives:
  - `fileErrorDetails` in `src/controller/review/file-errors.ts`: `fileErrorDetails(message: string): { reason: "absent" | "not_readable" | "outside" | "too_large"; size?: number }`
- Uses:
  - `askWorkspace` in `src/controller/review/calls.ts`: `askWorkspace(controller: Controller, workspaceId: string, method: string, params: object, refused: ErrorCode): Promise<Outcome<unknown, ErrorCode>>` (M4-S7-T01b)
  - `reviewHandlers` in `src/controller/review/calls.ts`: `reviewHandlers(controller: Controller): Map<string, Handler>` (M4-S7-T01b)
  - `READ_LIMIT_BYTES` in `src/supervisor/files.ts`: `const READ_LIMIT_BYTES = 20971520` (M2-S6-T10)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)

**Goal.** The calls `file.list` and `file.read` give the entries of a directory and the contents of a file, and each cause of a failure is exact.

**Steps**
1. Add the handlers `file.list` and `file.read` to `reviewHandlers`. They send `fs.list` and `fs.read` with `{ path }` through `askWorkspace` and the code `file-not-readable`. The thin handler of `file.write` stays active until M4-S7-T14b.
2. `file.list` maps `items` to `entries` with `name`, `type` (the value `kind`) and `size`, and keeps `cut`.
3. `file.read` maps `contents` to `data`, adds `size` (the number of bytes after the base64 form) and keeps `version`.
4. In `files.ts`, let the error text of a file above `READ_LIMIT_BYTES` start with `too_large: <size>`. In `file-errors.ts`, export `fileErrorDetails`. It reads the reason before the colon of the error text. `too_large` gets `size`. A text that it cannot read, also "The path is not a file.", gives `not_readable`. Do not import the constant into the controller.
5. A failure of `file.read` has the message `The file has <size> bytes. The limit is 20971520 bytes.` for `too_large`, `The file is absent.` for `absent`, `The path leads out of the workspace.` with the code `path-not-permitted` for `outside`, and `The file cannot be read.` for `not_readable`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-1: a refused directory is a failure` | `src/controller/review/file-calls.test.ts` | On `startTestController`, the connected supervisor of `startTestSupervisor` answers `fs.list` with the error `not_readable: /workspace/a`. The result is `failure` with `file-not-readable`, and no entry list is in it. |
| `REV-1: a directory without an answer is not known` | same | A supervisor that ends after the request gives `kind: "unknown"` with the cause `connection_lost`. |
| `REV-3: a file above the limit gives its size` | same | The error `too_large: 20971521` gives `failure` with `file-not-readable` and the message `The file has 20971521 bytes. The limit is 20971520 bytes.` |
| `REV-3: a file of exactly the limit is read` | same | An answer with 20971520 bytes gives `success` with `size: 20971520`. |

**Acceptance**

```sh
bun test src/controller/review/file-calls.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No handler gives an empty list after a failure.

### M4-S7-T12b Show the file tree

- Size: small
- Depends on: M4-S7-T12
- Implements: REV-1
- Read: docs/specs/window/review.md section 4.1 "The files of a workspace"
- Files: create `src/window/review/files-view.tsx`; create `src/window/review/file-tree.tsx`; change `src/window/main.tsx`; create `src/window/review/files-view.test.tsx`
- Gives:
  - `FilesView` in `src/window/review/files-view.tsx`: `FilesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode`
  - `FileTree` in `src/window/review/file-tree.tsx`: `FileTree(props: { workspace: Workspace; onOpen: (path: string) => void }): ReactNode`
- Uses:
  - `registerView` in `src/window/navigation/agent-views.ts`: `registerView(view: string, component: (props: AgentViewProps) => ReactNode): void` (M4-S3-T03)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** The view Files shows one directory at a time, and a directory that cannot be read as a failure.

**Steps**
1. In `files-view.tsx`, export `FilesView` and call `registerView("files", FilesView)`. Import the file in `src/window/main.tsx`. It draws `FileTree` on the left and an empty area on the right. `onOpen` calls `go` with the view `files` and `item: { file: <path> }`.
2. `FileTree` calls `useRead("file.list", { id, path })` for a directory only when the person opens it. The first directory is `/workspace`, and it is open at the start.
3. Draw the entries in a list with the role `tree`. Directories come first. An entry has its name, and for a `link` the word "link". A click on a directory opens or closes it. A click on another entry calls `onOpen` with its full path.
4. Draw each directory inside `ReadView`, so that a failure is below its directory with the cause and "Try again". Show "Empty" only for a value without entries.
5. If `cut` is `true`, show "Only the first 5000 entries are here." below the entries.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-1: a failed directory is not an empty directory` | `src/window/review/files-view.test.tsx` | An answer with the code `file-not-readable` and an answer that is not known each show their cause below the directory. The page has no text "Empty". |
| `REV-1: an empty directory is shown as empty` | same | An answer with `entries: []` and `cut: false` shows "Empty". |
| `REV-1: only an open directory is read` | same | At the start there is one request `file.list`, for `/workspace`. After a click on `src`, there is a second one for `/workspace/src`. |

**Acceptance**

```sh
bun test src/window/review/files-view.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The state of the tree is not in the local storage.

**Out of scope.** The contents of a file (M4-S7-T12c).

### M4-S7-T12c Open a file

- Size: medium
- Depends on: M4-S7-T12b
- Implements: CLS-28, REV-3, REV-4, REV-5
- Read: docs/specs/window/review.md section 4.1 "The files of a workspace"; docs/specs/window/client-state.md section 4 "Open files, file draft and conflict"
- Files: create `src/window/review/open-file.tsx`; create `src/window/review/open-files.ts`; change `package.json`; change `bun.lock`; change `src/window/review/files-view.tsx`; change `src/window/review/files-view.test.tsx`
- Gives:
  - `OpenFileView` in `src/window/review/open-file.tsx`: `OpenFileView(props: { workspace: Workspace; path: string; line?: number }): ReactNode`
  - `contentKind` in `src/window/review/open-files.ts`: `contentKind(bytes: Uint8Array): "image" | "text" | "other"`
  - `readOpenFiles` in `src/window/review/open-files.ts`: `readOpenFiles(workspaceId: string): { paths: string[]; selected?: string }`
  - `writeOpenFiles` in `src/window/review/open-files.ts`: `writeOpenFiles(workspaceId: string, files: { paths: string[]; selected?: string }): void`
- Uses:
  - `FilesView` in `src/window/review/files-view.tsx`: `FilesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S7-T12b)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `readPreference` in `src/window/navigation/view-preferences.ts`: `readPreference<T>(name: string, schema: ZodType<T>, start: T): T` (M4-S3-T11)
  - `writePreference` in `src/window/navigation/view-preferences.ts`: `writePreference(name: string, value: unknown): void` (M4-S3-T11)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A file opens as text, as an image or with a sentence that says why it does not open.

**Steps**
1. Run `bun add --exact codemirror @codemirror/state @codemirror/view`. `FilesView` draws one tab for each open path and one `OpenFileView` for the selected one. The item `file` of the address is the selected path, and the item `line` its line.
2. In `open-files.ts`, export `readOpenFiles` and `writeOpenFiles`. They use the preference `open-files-<workspace id>` with at most 50 paths. A new page draws the same tabs and reads each file again.
3. `OpenFileView` calls `useRead("file.read", { id, path })`. `ReadView` shows a failure with the message of the server, for example "The file has 20971521 bytes. The limit is 20971520 bytes.", and no editor.
4. Export `contentKind`. The signatures of PNG, JPEG, GIF and WebP give `image`. A NUL byte in the first 8192 bytes, or bytes that are not UTF-8, give `other`. All else is `text`.
5. Show `image` as an `<img>` with a `blob:` address and the path as `alt`, and `other` as "This file has no text. It has <size> bytes." Put `text` into a CodeMirror editor that is read-only, with the `aria-label` `Editor for <path>`.
6. Go to the line of `line`. If the file has fewer lines, go to its end and show "This file has <count> lines. Line <n> does not exist."

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-28: each opened file gives its own read` | `src/window/review/files-view.test.tsx` | Two paths in one workspace and the same path in another workspace give three requests `file.read`. A new page with the same storage has the tabs again and sends one new `file.read` for each. |
| `REV-3: a file above 20 MiB shows its size` | same | The failure with 20971521 bytes shows that number, and the page has no element with the role `textbox`. An answer with `size: 20971520` opens. |
| `REV-4: a program file and an image open no editor` | same | A file with a NUL byte shows "This file has no text." A PNG shows an `<img>` whose `alt` is the path. Neither has an element with the role `textbox`. |
| `REV-5: an address with an absent line tells the person` | same | The item `line` with `500` and a file of 10 lines show "This file has 10 lines. Line 500 does not exist." |

**Acceptance**

```sh
bun test src/window/review/files-view.test.tsx
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The local storage has the paths of open files and no contents.
- [ ] The contents of a file go into the editor or an `<img>`, never into HTML.

**Out of scope.** Changes of an open file (M4-S7-T13). Editing (M4-S7-T14b).

### M4-S7-T13 Follow the changes of open files

- Size: medium
- Depends on: M4-S7-T05, M4-S7-T12c
- Implements: CLS-29, CLS-30, CLS-31, CLS-32, CLS-54, CLS-55
- Read: docs/specs/window/client-state.md section 4 "Open files, file draft and conflict"
- Files: create `src/window/review/file-watch.ts`; change `src/window/review/open-file.tsx`; change `src/window/review/files-view.tsx`; create `src/window/review/file-watch.test.ts`; change `src/window/review/files-view.test.tsx`
- Gives:
  - `FileWatch` in `src/window/review/file-watch.ts`: `class FileWatch { constructor(clock: Clock, read: (path: string) => Promise<void>); open(path: string): void; close(path: string): void; notice(changes: { version: string; touched?: string[] }): void; setHidden(hidden: boolean): void; recovered(): void }`
- Uses:
  - `ChangeSummary` in `src/shared/api/types.ts`: `type ChangeSummary = { version: string; files: number; additions: number; deletions: number; touched?: string[] }` (M4-S7-T05)
  - `OpenFileView` in `src/window/review/open-file.tsx`: `OpenFileView(props: { workspace: Workspace; path: string; line?: number }): ReactNode` (M4-S7-T12c)
  - `FilesView` in `src/window/review/files-view.tsx`: `FilesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S7-T12b)
  - `useConnection` in `src/window/client-state/client-store.ts`: `useConnection(): ConnectionStatus` (M4-S2-T04)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)

**Goal.** An open file shows the present contents in 2 seconds, and a stale mark for as long as it cannot.

**Steps**
1. In `file-watch.ts`, export `FileWatch`. `notice` calls `read` immediately for each open path in `touched`, or for all open paths if `touched` is absent. The same `version` two times has no effect. `touched` has paths below `/workspace` without this start: add it before the comparison.
2. Set `VISIBLE_CHECK_MS = 1500` and `HIDDEN_CHECK_MS = 9000`, each with the comment `// CLS-29`. `FileWatch` also reads each open file when this time passed since its last read, because an ignored file has no notice.
3. Only one read of a path runs at a time. A notice during a read causes one more read after it.
4. `FilesView` makes one `FileWatch` for its workspace. It calls `notice` with `workspace.changes`, `setHidden` with `document.hidden` at the event `visibilitychange`, and `recovered` when the status of `useConnection` becomes `current` after a loss. `recovered` reads each open file.
5. `OpenFileView` draws a `<p role="status">` with the text "This file can be old." (the stale mark) from a notice or a connection loss until a read gives a value. A failed read keeps the mark and the old contents, and shows the `message` of the result below the mark.
6. After a new value, show the new contents and keep the scroll position. Give an image a new `blob:` address and release the old one. For the message "The file is absent.", show "The file is absent now." and keep the old contents with the stale mark.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-54 CLS-29: a notice gives an immediate read` | `src/window/review/file-watch.test.ts` | `notice({ version: "2", touched: ["a.ts"] })` calls `read` one time with `/workspace/a.ts` and without a move of the clock. A notice for `b.ts`, which is not open, calls nothing. A notice without `touched` reads each open file. |
| `CLS-55 CLS-29: a file without a notice is examined again and again` | same | `advance(1500)` gives 1 read for a visible tab. After `setHidden(true)`, `advance(8999)` gives 0 reads and `advance(1)` gives 1. |
| `CLS-30: recovery reads each open file` | same | Two open files give two reads after `recovered()`, and a closed one gives none. |
| `CLS-31: the stale mark stays until a read succeeds` | `src/window/review/files-view.test.tsx` | A notice with held answers, `closeSockets` and a failed read each show "This file can be old." and the old contents. The next value removes the text. |
| `CLS-32: a file without a draft shows the new contents` | same | After the new read, the editor has the new text, and the `<img>` has a new `src`. |

**Acceptance**

```sh
bun test src/window/review/file-watch.test.ts src/window/review/files-view.test.tsx
bun run check
```

Expected: `12 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `FileWatch` has no timer for a file that is closed.
- [ ] The intervals are named constants.

**Common mistakes.** A deleted file is a failed read. Do not close its tab.

### M4-S7-T14 Keep file drafts and find conflicts

- Size: small
- Depends on: M4-S7-T13
- Implements: CLS-33, CLS-34
- Read: docs/specs/window/client-state.md section 4 "Open files, file draft and conflict"
- Files: create `src/window/review/file-draft.ts`; create `src/window/review/file-draft.test.ts`
- Gives:
  - `FileDraft` in `src/window/review/file-draft.ts`: `type FileDraft = { state: "clean" | "edited" | "conflict" | "saving"; base: string; saveVersion: string; text: string; other?: { version: string; text: string } | "deleted" }`
  - `DraftEvent` in `src/window/review/file-draft.ts`: `type DraftEvent = { kind: "edit"; text: string } | { kind: "read"; version: string; text: string } | { kind: "deleted" | "keep-draft" | "take-file" | "save" | "save-failed" } | { kind: "saved"; version: string }`
  - `nextDraft` in `src/window/review/file-draft.ts`: `nextDraft(draft: FileDraft, event: DraftEvent): FileDraft`
  - `ABSENT_VERSION` in `src/window/review/file-draft.ts`: `const ABSENT_VERSION = "absent"`
- Uses:
  - `FileWatch` in `src/window/review/file-watch.ts`: `class FileWatch { constructor(clock: Clock, read: (path: string) => Promise<void>); open(path: string): void; close(path: string): void; notice(changes: { version: string; touched?: string[] }): void; setHidden(hidden: boolean): void; recovered(): void }` (M4-S7-T13)

**Goal.** One pure function decides what a change of the agent and a change of the person do to the text, and it never loses the text of the person.

**Steps**
1. In `file-draft.ts`, export the types `FileDraft` and `DraftEvent` and the pure function `nextDraft`. `base` is the version that the draft started from. `saveVersion` is the version that a save sends.
2. `edit` sets `text` and gives `edited`, also from `clean`. In `conflict`, `edit` changes `text` and keeps `conflict`.
3. `read` in `clean` takes the new text and version. `read` in `edited` or `conflict` with the same text as the draft gives `clean`. With the version `base` it changes nothing. Each other `read` gives `conflict` with `other`.
4. `deleted` gives `conflict` with `other: "deleted"` for `edited`, `saving` and `conflict`. In `clean` it changes nothing.
5. In `conflict`, `keep-draft` gives `edited` and sets `base` and `saveVersion` to `other.version`, or to `ABSENT_VERSION` after a deletion. `take-file` gives `clean` with the text of `other`. After a deletion, `take-file` gives `clean` with an empty text and `ABSENT_VERSION`.
6. `save` gives `saving` from `edited` and changes nothing in each other state. `saved` gives `clean` with its version. `save-failed` gives `edited`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-33: a change of the agent under a draft is a conflict` | `src/window/review/file-draft.test.ts` | In `edited`, a `read` with a new version and a different text gives `conflict`, and `deleted` gives `conflict` with `other: "deleted"`. A `read` with the text of the draft gives `clean`. |
| `CLS-34: the draft stays until the person selects` | same | In `conflict`, a second `read` changes `other` and not `text`. `save` changes nothing. |
| `CLS-34: each selection uses the correct version` | same | `keep-draft` gives `saveVersion` of the newest `read`, and `absent` after a deletion. `take-file` gives the text of the file and the state `clean`. |

**Acceptance**

```sh
bun test src/window/review/file-draft.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `nextDraft` has no side effect and handles each event in each state, with `assertNever` at its end.

### M4-S7-T14b Edit a file and show its conflict

- Size: medium
- Depends on: M4-S7-T06c, M4-S7-T14
- Implements: CLS-35, REV-2
- Secondary: CLS-33, CLS-34
- Read: docs/specs/window/client-state.md section 4 "Open files, file draft and conflict"
- Files: change `src/window/review/file-tree.tsx`; change `src/window/review/open-file.tsx`; change `src/window/review/files-view.tsx`; change `src/controller/review/calls.ts`; change `src/controller/server-interface/state.ts`; change `tests/e2e/review.test.ts`; change `src/window/review/files-view.test.tsx`
- Gives:
  - `FileTree` in `src/window/review/file-tree.tsx`: `FileTree(props: { workspace: Workspace; onOpen: (path: string) => void; edited: ReadonlySet<string> }): ReactNode`
- Uses:
  - `nextDraft` in `src/window/review/file-draft.ts`: `nextDraft(draft: FileDraft, event: DraftEvent): FileDraft` (M4-S7-T14)
  - `FileDraft` in `src/window/review/file-draft.ts`: `type FileDraft = { state: "clean" | "edited" | "conflict" | "saving"; base: string; saveVersion: string; text: string; other?: { version: string; text: string } | "deleted" }` (M4-S7-T14)
  - `DraftEvent` in `src/window/review/file-draft.ts`: `type DraftEvent = { kind: "edit"; text: string } | { kind: "read"; version: string; text: string } | { kind: "deleted" | "keep-draft" | "take-file" | "save" | "save-failed" } | { kind: "saved"; version: string }` (M4-S7-T14)
  - `ABSENT_VERSION` in `src/window/review/file-draft.ts`: `const ABSENT_VERSION = "absent"` (M4-S7-T14)
  - `OpenFileView` in `src/window/review/open-file.tsx`: `OpenFileView(props: { workspace: Workspace; path: string; line?: number }): ReactNode` (M4-S7-T12c)
  - `FilesView` in `src/window/review/files-view.tsx`: `FilesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S7-T12b)
  - `Drafts` in `src/window/navigation/drafts.ts`: `class Drafts { constructor(env: WindowEnvironment); read(key: string): string; write(key: string, text: string): void; remove(key: string): void; unsaved(): boolean }` (M4-S3-T07)
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `changeWorkspace` in `src/controller/review/calls.ts`: `changeWorkspace(controller: Controller, workspaceId: string, method: string, params: object, op: string, codes: Record<string, ErrorCode>): Promise<Outcome<unknown, ErrorCode>>` (M4-S7-T06c)
  - `reviewHandlers` in `src/controller/review/calls.ts`: `reviewHandlers(controller: Controller): Map<string, Handler>` (M4-S7-T01b)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `controllerFileHandlers` in `src/controller/files/calls.ts`: `controllerFileHandlers(controller: Controller): Map<string, Handler>` (M4-S5-T09b)

**Goal.** The person and the agent can change the same file, and no change is lost without a selection of the person.

**Steps**
1. `OpenFileView` keeps a `FileDraft` and calls `nextDraft` for each event. Each change in the editor gives `edit`, and each read gives `read` or `deleted`.
2. Keep the text of an edited file in `Drafts` with the key `file:<workspace id>:<path>`, as JSON of `base` and `text`. Remove it for `clean`. A new page takes it from there.
3. The button "Save" calls `file.write` through `ServerCalls` with `version: saveVersion`, or without `version` for `ABSENT_VERSION`. The code `file-conflict` and a result that is not known read the file again and give the event `read`. Then the same text is `clean`, and a different text is a conflict.
4. In a conflict, show "The agent changed this file." or "The agent deleted this file." in the tab, with the buttons "Keep my text" (`keep-draft`) and "Use the file" (`take-file`).
5. In the tree, show the word "edited" at each path of `edited`, and at each closed directory that contains one. `FilesView` gives the set of the paths that are not `clean`.
6. In `reviewHandlers`, add `file.write`; in `state.ts`, do not join the thin `file.write` of `controllerFileHandlers`. It sends `fs.write` with `{ path, contents: data, saveVersion: version ?? "absent" }` through `changeWorkspace`. `version_changed` gives the code `file-conflict` with the message `The file changed after you read it.` The supervisor compares the version (LNK-28).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLS-35: the server refuses a write on a newer version` | `tests/e2e/review.test.ts` | The agent changes the file after the read of the client. `file.write` with the old `version` gives the code `file-conflict`, and the file has the text of the agent. |
| `REV-2: the tree marks a file with a draft` | `src/window/review/files-view.test.tsx` | After an edit of `src/a.ts`, its row has the word "edited". After the directory `src` closes, the row of `src` has it. After "Save" with a success, no row has it. |
| `CLS-33 CLS-34: the tab shows the conflict and keeps the text` | same | An edit and a new version from the server show "The agent changed this file." before a save. The editor has the typed text until "Use the file". |

**Acceptance**

```sh
bun test src/window/review/files-view.test.tsx
bun test tests/e2e/review.test.ts
bun run check
```

Expected: `11 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A result of a save that is not known never deletes the draft.
- [ ] `src/window/review/open-file.tsx` changes the text only through `nextDraft`.

### M4-S7-T15 Show the review in a real browser and a demonstration

- Size: small
- Depends on: M4-S7-T11b, M4-S7-T14b
- Implements: none
- Secondary: REV-12, REV-19, CLS-34
- Read: docs/build/conventions.md sections 6.6 and 8
- Files: create `scripts/dev/demo-m4-s7.ts`; create `tests/browser/review.test.ts`
- Gives: none
- Uses:
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `FilesView` in `src/window/review/files-view.tsx`: `FilesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S7-T12b)
  - `NoteEditor` in `src/window/review/note-editor.tsx`: `NoteEditor(props: { workspace: Workspace; file: ChangedFile; side: "old" | "new"; line: number; code: string; onClose: () => void }): ReactNode` (M4-S7-T09)

**Goal.** One browser test shows that layout, editor and keyboard work together, and one script shows the sprint in a real workspace.

**Steps**
1. In the browser test, use `describeBrowser("review", ...)` and `open({ path, parts: { target } })` with a `RecordingTarget`. Its `answers` give one workspace, a `repo.diff` of 300 lines with one line that contains U+202E, and two files.
2. Read the text of that line from the page. Write a note with the keys Tab, Enter and letters only. Type into the editor, change the answer of `file.read` to a new version, and wait for the conflict message.
3. Create `scripts/dev/demo-m4-s7.ts`. It makes a temporary `MINDHEAD_HOME`, starts `mindhead serve` and a workspace with the scripted harness, whose prompt changes two parts of one file. It uses `createApiClient` for each call.
4. STEP 1 prints the files of `repo.diff`. STEP 2 undoes one hunk and prints the number of the undo point. STEP 3 changes the other hunk in the workspace, sends its undo with the old hash and prints `file-conflict`.
5. STEP 4 adds two notes, sends them and prints the prompt from `activity.list`. STEP 5 writes a file with an old version and prints `file-conflict`.
6. The script prints `STEP <n> OK: <text>` for each step and `M4-S7 DEMO PASSED` as the last line. It exits with 1 at the first step that fails. At its end, also after a failure, it removes the workspace and the directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `REV-12: a real browser shows the signs and keeps the direction` | `tests/browser/review.test.ts` | The line with U+202E has the text `[U+202E]`, and its other characters are in the sequence of the file. |
| `REV-19: a note can be written with the keyboard` | same | With Tab, Enter and letters only, the target got `note.add` with `line: 12` and `side: "new"`. |
| `CLS-34: the editor keeps the draft in a conflict` | same | After the new version, the editor has the typed text and the page shows "The agent changed this file." |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/review.test.ts
bun scripts/dev/demo-m4-s7.ts
bun run check
```

Expected: `3 pass`, `0 fail`; the script prints `STEP 1 OK` to `STEP 5 OK` and `M4-S7 DEMO PASSED`; exit code 0.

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
