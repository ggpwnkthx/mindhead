# M4-S3 Pages and addresses

Milestone: M4 window
Sprint: M4-S3
Depends on: M4-S2
Requirements: CLS 16-18; NAV 7-9, 30-49, 57-61
Specifications: docs/specs/window/client-state.md, docs/specs/window/navigation.md
Tasks: 15
New dependencies: none

## Goal

The window has its navigation and its pages, and each page, view and item has an address that a reload and "Back" keep.
A person can filter the agents, see the tasks of a project on a board and in a graph, change each setting at one place and start a new agent.
Unsent text survives a reload, and one part that fails does not stop the others.

## Prerequisites

```sh
bun run check
bun run trace M4-S2
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
```

Expected: exit code 0 for each; the trace prints `0 requirements without a test`.

## Deliveries

- D1: The navigation, the Agents page with the board view and the task graph, and the page of an agent exist (M4-S3-T01, M4-S3-T02, M4-S3-T03, M4-S3-T04, M4-S3-T08, M4-S3-T09, M4-S3-T10).
- D2: Each page has an address, and a reload shows the same page (M4-S3-T01, M4-S3-T05).
- D3: The settings pages show and change the settings, and absent data is shown as absent (M4-S3-T05, M4-S3-T06, M4-S3-T11, M4-S3-T12, M4-S3-T13).
- D4: The window keeps unsent text across a reload (M4-S3-T07).
- D5: The pages work on a touch screen and at each width of table 5 of Navigation (M4-S3-T14).

## Tasks

### M4-S3-T01 Give each page its address

- Size: medium
- Depends on: none
- Implements: NAV-39, NAV-40, NAV-41
- Read: docs/specs/window/navigation.md sections 4.1 and 4.9, tables 1 and 4
- Files: create `src/window/navigation/addresses.ts`; create `src/window/navigation/shell.tsx`; change `src/window/main.tsx`; create `src/window/navigation/addresses.test.tsx`; create `tests/browser/navigation.test.ts`

**Goal.** The window has a navigation and one page, and the address in the browser decides which page it is. This is the thin slice.

**Steps**
1. In `addresses.ts`, export `type Address` with these members: `{page:"overview"}`, `{page:"inbox",entry?}`, `{page:"usage"}`, `{page:"agents",filter}`, `{page:"projects"}`, `{page:"project",id,view,item?}`, `{page:"agent",id,view,item}`, `{page:"settings",part}`, `{page:"new",item}` and `{page:"unknown",text}`.
2. The texts are `#/overview`, `#/inbox/<entry>`, `#/usage`, `#/agents?state=&project=&harness=&host=&sort=`, `#/projects/<id>/<view>`, `#/agents/<id>/<view>`, `#/settings/<part>` and `#/new?project=&removed=&issue=`. The views of a project are `board`, `graph`, `issues`, `compare` and `settings`. The views of an agent are `chat`, `terminal`, `timeline`, `tasks`, `changes`, `tests`, `preview`, `files`, `shell` and `environment`.
3. The selected item is in the query of the address, as `item: Record<string, string>`: `file`, `line`, `terminal`, `run`, `port`, `checkpoint`, and `at` with `find` for a hit. Keep a name that is not known in `item`.
4. Export `parseAddress(hash: string): Address` and `formatAddress(a: Address): string`. The two are inverse. An empty hash is `overview`. Each part goes through `encodeURIComponent`. A bad escape gives `unknown`.
5. Export `useAddress(env)` and `go(env, a: Address, options?: { replace?: boolean })`. A page, a view, an entry or an item that the person selects makes a new history entry. A filter that the person types replaces the present one.
6. In `shell.tsx`, export `Shell`: a `<nav>` with links to the six sections of table 1, a link to `#/new`, `<main>` with one `<h1>`, and the short list of agents. For now, each page shows its name. The page `unknown` shows "Mindhead does not know this address." and links to the six sections.
7. `main.tsx` draws `Shell` in the place of `FirstPage` after the sign-in. `#/overview` shows `FirstPage` until M4-S3-T04.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-39: each page, view and entry has its own address` | `src/window/navigation/addresses.test.tsx` | For a list with each member of `Address` and each view, all texts are different, and `parseAddress(formatAddress(a))` is `a`, also for an identifier with `/`, `?` and `%`. |
| `NAV-41: an unknown address tells the person and gives links` | same | `#/zz` and `#/agents/a/zz` show the message and six links. |
| `NAV-39: a selected item is in the address` | same | `#/agents/a1/files?file=src%2Fa.ts` gives the item `file` `src/a.ts`. |
| `NAV-40: back shows the previous page with its view and item` | `tests/browser/navigation.test.ts` | Go through ten addresses by clicks. "Back" ten times shows each one in the opposite sequence. A copy of each address in a new page of the same session shows the same. |

**Acceptance**

```sh
bun test src/window/navigation/addresses.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/navigation.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `addresses.ts` is the only file that contains `#/`.
- [ ] No page reads `location` directly.

**Common mistakes.** Do not put the sign-in code into this table. `takeCode` removes it before.

### M4-S3-T02 Show the agents in a table

- Size: medium
- Depends on: M4-S3-T01
- Implements: NAV-30, CLS-16, CLS-17, CLS-18
- Read: docs/specs/window/client-state.md section 4 "The Agents page"; docs/specs/window/navigation.md section 4.6, first paragraph
- Files: create `src/window/navigation/agent-rows.ts`; create `src/window/navigation/agents-page.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/agents-page.test.tsx`

**Goal.** The Agents page lists all agents with filters and a sort key, and an update changes only its own row.

**Steps**
1. In `agent-rows.ts`, export `type RowFilter = { state?: string; project?: string; harness?: string; host?: string; text?: string }` and `type SortKey = "name" | "project" | "state" | "since" | "host" | "harness"`.
2. Export `class AgentRows` with `constructor(onSort?: () => void)` and `rows(workspaces, filter, sort): Workspace[]`. It keeps the last list. If the members and the sort keys of all members are equal to the last call, it returns the same sequence without a sort. `onSort` runs at each sort, for the test.
3. Agents with a pin come first in each sequence. Equal keys use the identifier as the second key, so that the sequence is always the same.
4. In `agents-page.tsx`, export `AgentsPage`. It is a real `<table>` with the columns Agent, State, Project, Host, Harness and Since. Each column heading is a button that selects the sort key and has `aria-sort`.
5. Each row is a `memo` component that gets only its workspace object. The ages come from a component of their own with a timer, so that a tick does not render the row.
6. The filters are four `<select>` fields and one text field. Their values are in the address (`filter` of `{page:"agents"}`). Without a match, show "No agent matches this filter." and a control that clears the filter.
7. Use `WorkspaceState` of `src/window/client-state/workspace-state.tsx` for the state. The filter for the state uses the word of the sign.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-30: each filter selects the correct rows` | `src/window/navigation/agents-page.test.tsx` | Six agents in two projects, two harnesses and two hosts. Each filter and one combination of two give the rows of the state. |
| `CLS-16: a change of a different value does not sort` | same | Sort by name and change an agent state. `onSort` ran one time in total. |
| `CLS-16: a new member or a new key sorts` | same | Add an agent, then rename one. Each one sorts one time. |
| `CLS-17: an update of one row renders only this row` | same | Count the renders with a `Profiler`. One change renders one row. |
| `CLS-18: the rows after updates equal those of a full state` | same | Apply 50 changes with a filter and a sort key. A second store with the equal full state shows the same rows and cells. |

**Acceptance**

```sh
bun test src/window/navigation/agents-page.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The page has no second copy of the workspaces in a component state.
- [ ] An archived agent is in the table only if the state filter selects "Archived".

### M4-S3-T03 Give an agent its page with views

- Size: medium
- Depends on: M4-S3-T01
- Implements: NAV-36, NAV-37
- Read: docs/specs/window/navigation.md section 4.8 with table 4
- Files: create `src/window/navigation/agent-page.tsx`; create `src/window/navigation/agent-views.ts`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/agent-page.test.tsx`

**Goal.** The page of an agent has the views of table 4, and a view that needs a running workspace tells why it is empty.

**Steps**
1. In `agent-views.ts`, export `AGENT_VIEWS: { view: string; name: string; needsRunning: boolean; orchestratorOnly: boolean }[]` from table 4, and `registerView(view: string, component: (props: { workspace: Workspace; item: Record<string, string> }) => ReactNode)`. A later sprint registers its view here. A view without a component shows "This view comes in a later version."
2. Export `viewCondition(view, workspace): { ok: true } | { ok: false; cause: string; next: "start" | "wait" | "takeover" | "none" }`. For a view with `needsRunning`, only `running` with a controlled workspace is `ok`.
3. The cause for `stopped` is "The workspace is stopped." with the control "Start". For `error`, it has the cause of the workspace and "Start". For `creating`, `stopping` and `removing`, it has the state and no control. For `unreachable`, it is "The workspace cannot be reached." with the cause and no claim about the agent. For an adopted workspace, it is "A different controller controls this workspace." with the command `mindhead takeover`.
4. In `agent-page.tsx`, export `AgentPage`. It shows the name, `WorkspaceState`, the project, the host, the branch, a set of tabs with `role="tablist"`, and one view. The Tasks view is there only for `role: "orchestrator"`.
5. The view Conversation has the three parts Chat, Terminal and Timeline, each with its own address.
6. Below the name, show the actions Stop, Start, Archive, Pin, Rename and Remove. Use `useAction` of `src/window/client-state/use-action.tsx`. Remove first reads `effect.get` and shows the items and the losses in a `<dialog>`. It sends `loss: true` only after a separate check mark.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-36: the views are those of table 4` | `src/window/navigation/agent-page.test.tsx` | Read table 4 of the specification file. An orchestrator has each view. A different agent has all except Tasks. |
| `NAV-37: a stopped workspace shows the cause and a start in each view that needs it` | same | Open each view with "No" in table 4. Each has the cause and "Start". The Chat, Timeline and Tests views do not have it. |
| `NAV-37: an unreachable workspace shows a different cause and no start` | same | Each of these views says "cannot be reached" and does not say "stopped". |
| `NAV-37: a removal shows its effect before it starts` | same | The dialog names each loss of the answer. Without the check mark no `workspace.remove` is sent. |

**Acceptance**

```sh
bun test src/window/navigation/agent-page.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `AGENT_VIEWS` is the only list of views. The address table takes its view names from it.
- [ ] No view of a stopped workspace shows an empty list as its contents.

**Out of scope.** The contents of Chat (M4-S6), Terminal and Shell (M4-S5), Files and Changes (M4-S7), Tests (M4-S8), Preview (M4-S9) and Timeline (M4-S10).

### M4-S3-T04 Show counts, waits and open entries

- Size: medium
- Depends on: M4-S3-T03
- Implements: NAV-8, NAV-9, NAV-38
- Read: docs/specs/window/navigation.md section 4.3, the paragraphs after table 2, and section 4.1 table 1
- Files: create `src/shared/inbox.ts`; create `src/window/navigation/overview-page.tsx`; create `src/window/navigation/needs.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/overview-page.test.tsx`

**Goal.** Overview shows each project with its agents and waits, and one function gives the number of entries that the window shows at three places.

**Steps**
1. In `src/shared/inbox.ts`, export the zod schema and the type `InboxEntry`: `{ id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number }` with unknown fields kept. `countsFrom` is the time from which an entry of a loss of contact counts.
2. In the same file, export `countNeeds(entries: InboxEntry[], now: number): number`. It counts each entry without `countsFrom`, and each one whose `countsFrom` is not later than `now`.
3. In `inbox.ts`, also export `type SeenMark = { id: string; seenTurn: number; completedTurn: number; completedAt?: number }` (the objects of the kind `seenMark`, with the workspace as the `id`) and `hasUnseenResult(mark: SeenMark | undefined): boolean`. `WorkspaceState` gets its `unseenResult` from it.
4. In `needs.tsx`, export `useNeedsCount()`. The navigation, the tab title `(<n>) Mindhead` and Overview use only this hook. It renders again when the next `countsFrom` is reached, through `clock.after`.
5. Export `OpenEntries({ workspaceId })`. It lists the entries of one agent, oldest first, each with a link to `#/inbox/<entry>`. `AgentPage` shows it above the view, on each view.
6. In `overview-page.tsx`, export `OverviewPage`. For each project it shows the name, the goal, the number of tasks of each status, the agents with `WorkspaceState`, and each task in the task queue with the cause of its wait.
7. A task that waits without a cause shows "The cause is not known." It never shows nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-8: the three numbers are equal after each change` | `src/window/navigation/overview-page.test.tsx` | Add and end entries of four kinds. After each change, the navigation, the title and Overview have the same number. |
| `NAV-8: an entry with a later countsFrom does not count yet` | same | With `countsFrom` 5 minutes later, the number stays. After `advance(300000)` it increases by one at the three places. |
| `NAV-9: each waiting task shows its cause` | same | Tasks that wait for a dependency, a full host, an `offline` host and a usage limit show their causes. A task without a cause shows "The cause is not known." |
| `NAV-38: each view of an agent shows its open entries` | same | With one question of the agent, each view of table 4 shows it, also a view that fails or needs a start. |

**Acceptance**

```sh
bun test src/window/navigation/overview-page.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other code computes the number of entries.
- [ ] Overview shows `FirstPage` of `src/window/client-state/first-page.tsx` as its last part, with the heading "Hosts and workspaces".

### M4-S3-T05 Separate absent, removed and stale items

- Size: small
- Depends on: M4-S3-T03
- Implements: NAV-42, NAV-43
- Read: docs/specs/window/navigation.md section 4.9
- Files: create `src/window/navigation/absent-item.tsx`; change `src/window/navigation/agent-page.tsx`; create `src/window/navigation/absent-item.test.tsx`

**Goal.** An old address tells exactly what the window knows about the item.

**Steps**
1. In `absent-item.tsx`, export `itemCondition(store, kind: "workspace" | "project" | "task" | "entry", id): "there" | "removed" | "not-current" | "not-in-state"`. `removed` needs an object of the kind `removal` with this identifier. `not-current` applies if the item is absent and the state connection is not `current`.
2. Export `AbsentItem({ kind, id })`. For `not-in-state`, it shows "Mindhead has no <kind> with this address." It does not use the word "removed".
3. For `not-current`, it shows "This data can be old. Mindhead looks for the <kind> after the contact comes back." It changes by itself when the state is current.
4. For `removed`, it shows the data of the removal record: name, project, host, who removed it, the time, the reason, the reference of the saved work, the mirror, each omitted item, and if the host is lost.
5. For `removed` with saved work, show a control "Start an agent on this work", which opens `#/new` with the identifier in the item `removed`.
6. Use `AbsentItem` in `AgentPage`. The pages of a project (M4-S3-T08) and of an Inbox entry (M4-S4) use the same component.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-42: an unknown identifier is not called removed` | `src/window/navigation/absent-item.test.tsx` | The address of an identifier without an object shows the text of step 2, without "removed" or "deleted". |
| `NAV-42: a missing item in an old state is not called absent` | same | With a lost connection, the text of step 3 is there. After recovery with the item, the page of the item is there. |
| `NAV-43: a removal record shows its data` | same | With a `removal` object, the page shows each field of step 4 and compares with the record. |

**Acceptance**

```sh
bun test src/window/navigation/absent-item.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The three cases have three different texts.
- [ ] A page uses `itemCondition` and not its own search for a removal record.

### M4-S3-T06 Keep a failure in its own view

- Size: medium
- Depends on: M4-S3-T03
- Implements: NAV-46, NAV-48
- Read: docs/specs/window/navigation.md section 4.10; docs/specs/README.md "Design rules" 1 and 12
- Files: create `src/window/client-state/use-read.tsx`; create `src/window/navigation/view-boundary.tsx`; change `src/window/navigation/shell.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/window/client-state/client-store.ts`; create `src/window/navigation/view-boundary.test.tsx`

**Goal.** A read that fails shows its cause in the place of its data, and a view with a fault does not stop the window.

**Steps**
1. In `use-read.tsx`, export `useRead(name, params): { state: ReadState<Result>; again(): void }` with `ReadState` = `loading`, `there` with the value and its time, `failed` with the `ApiError`, `not-known` with the cause. It uses `ServerCalls.call` and drops an answer of earlier parameters.
2. Export `ReadView({ read, children })`. It calls `children(value)` only for `there`. For `failed` and `not-known` it shows the cause, the next step and "Try again". For `loading` longer than 300 ms it shows "Loading".
3. A later read that fails after a good one keeps the old value with its time, and adds the failure above it.
4. In `view-boundary.tsx`, export `class ViewBoundary extends Component` with `getDerivedStateFromError`. It shows "This view failed." with the text of the error and "Try again". It resets when the address changes.
5. Put one `ViewBoundary` around each page in `Shell`, around each view in `AgentPage`, around the navigation list, and around each row of a list of outside data.
6. An object that fails the schema in the client store goes to a list `badObjects` with kind, identifier and cause. The other objects stay. `Shell` shows the number of bad objects above the page, with their causes in a list that a person can open.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-46: a failed read is not an empty list or zero` | `src/window/navigation/view-boundary.test.tsx` | For each page with a `useRead`, answer each method with `host-no-answer`, then drop the answer. The page shows the cause and none of the texts "No ", "0" of its empty state. |
| `NAV-46: a second failed read keeps the value with its time` | same | The value of the first read stays, with its time and the failure. |
| `NAV-48: a view with a fault leaves the navigation and the other views` | same | A registered view throws. The navigation, the open entries and a second view operate. |
| `NAV-48: one bad object does not hide the others` | same | A project with a number as its name is in the bad objects. The other projects are there. |

**Acceptance**

```sh
bun test src/window/navigation/view-boundary.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No component calls `ServerCalls.call` for a read except through `useRead`.
- [ ] The first test goes through a list `PAGES_WITH_READS`, to which each later page adds itself.

**Common mistakes.** Do not write `read.value ?? []`. The type of `ReadView` makes this unnecessary.

### M4-S3-T07 Save text that is not sent

- Size: medium
- Depends on: M4-S3-T01
- Implements: NAV-47, NAV-57, NAV-58, NAV-59, NAV-60, NAV-61
- Read: docs/specs/window/navigation.md section 4.11; docs/specs/interfaces/data-model.md section 4 "Values that the controller can read again", the paragraph after table 7
- Files: create `src/window/navigation/drafts.ts`; create `src/window/navigation/draft-field.tsx`; create `src/window/navigation/secret-field.tsx`; create `src/window/navigation/drafts.test.tsx`; create `tests/browser/drafts.test.ts`

**Goal.** Each text that a person types stays until the person sends or deletes it, and a secret value never goes into the browser storage.

**Steps**
1. In `drafts.ts`, export `class Drafts` with `constructor(env: WindowEnvironment)`, `read(key: string): string`, `write(key: string, text: string): void`, `remove(key: string): void` and `unsaved(): boolean`. The storage key is `mindhead.draft.<key>`.
2. A key names the use and the object: `message:<workspace>`, `answer:<entry>`, `note:<workspace>:<path>:<line>`, `commit:<workspace>`, `new-agent:<project>`, `refusal:<entry>`. M4-S7 uses the third and the fourth.
3. `write` saves at most `DRAFT_DELAY_MS = 500 // NAV-57: below 1 second` after the first change that is not saved. An event `pagehide` or `visibilitychange` saves at once.
4. A storage error, for example a full storage, keeps the text in memory and makes `unsaved()` true. While it is true, a `beforeunload` handler asks the person, and the field shows "This text is not saved in the browser."
5. In `draft-field.tsx`, export `DraftField({ draftKey, label, onSend })`, a `<textarea>` that uses `Drafts`. `onSend(text)` returns an `Outcome`. On `success`, remove the draft. On `failure` and `unknown`, keep the text and show the result with `ActionResult`.
6. In `secret-field.tsx`, export `SecretField`, an `<input type="password" autocomplete="off">` that has no draft key and no connection to `Drafts`. Each field for a password, a token or a key uses it.
7. After a refusal of the token, `SignInScreen` is alone on the page, so no draft is visible. Do not delete the drafts.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-57 NAV-47: a typed text is saved in 1 second and comes back` | `src/window/navigation/drafts.test.tsx` | Type a message. After `advance(1000)` the storage has it. A new page with the same storage shows it. |
| `NAV-58: a sent or deleted text has no copy` | same | Send with `success`, and in a second case delete the text. The key is absent. After `failure`, the key is there. |
| `NAV-59: a text that cannot be saved asks before the page closes` | same | A storage that throws makes `beforeunload` call `preventDefault`, and the field shows the warning. |
| `NAV-60: a secret value is not in the storage` | same | Type into a `SecretField` and wait. No value of the storage contains it. |
| `NAV-61: a draft is visible only after a new sign-in` | same | Type a message and refuse the token. The sign-in screen does not contain it. After the sign-in it is there. |
| `NAV-47: a text survives the end of the browser` | `tests/browser/drafts.test.ts` | Type a message, end the browser process, start it again with the same profile, sign in. The text is there. |

**Acceptance**

```sh
bun test src/window/navigation/drafts.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/drafts.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/window/` writes to the local storage only in `drafts.ts` and in the view preferences.
- [ ] No test waits for real time in the unit suite.

### M4-S3-T08 Sort the work of a project into columns

- Size: medium
- Depends on: M4-S3-T04
- Implements: NAV-31, NAV-32
- Read: docs/specs/window/navigation.md section 4.6 with table 3
- Files: create `src/window/navigation/board.ts`; create `src/window/navigation/board-view.tsx`; create `src/window/navigation/project-page.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/board.test.tsx`

**Goal.** The page of a project has its views, and the board shows each task and each agent in exactly one column.

**Steps**
1. In `board.ts`, export `type Column = "planned" | "working" | "needs-you" | "to-check" | "idle" | "done"` and `type Card = { id: string; taskId?: string; workspaceId?: string }`. `boardCards(tasks, workspaces)` joins a task and the workspace of its present attempt into one card.
2. Export `columnOf(card, facts): Column` with these rules in sequence: (1) archived mark, or a task that is `done` or dropped: `done`. (2) an open needs list entry names the task or the workspace: `needs-you`. (3) `unreachable`: `needs-you`. (4) a task that waits in the queue: `planned`. (5) a task with a report, or an agent with `hasUnseenResult(mark)` of `src/shared/inbox.ts`: `to-check`. (6) `creating`, `starting` or `working`, or a task that is not complete: `working`. (7) all others: `idle`.
3. A `Card` for an agent state `unknown` is never in `idle`: rule 6 also applies to it, and the card shows "Agent state not known".
4. In `board-view.tsx`, export `BoardView`. Each column is a `<section>` with a heading, the number of cards and a list. A card shows the name, `WorkspaceState`, the status of the task and, in `planned`, the cause of the wait.
5. In `project-page.tsx`, export `ProjectPage` with the views `board`, `graph`, `issues`, `compare` and `settings`. The view `issues` reads `project.issues` with `ReadView`, shows one page and "More", and tells if the list is incomplete. The title and the body of an issue are characters without a format.
6. Export `ProjectsPage`: all projects with their source, the condition of the last refresh, and the form "Add a project" with source, name, host, harness and network mode, which sends `project.add`. An absent project uses `AbsentItem` of `src/window/navigation/absent-item.tsx`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-31: each card is in exactly one column` | `src/window/navigation/board.test.tsx` | Make a card for each combination of task status, agent state, workspace state, open entry, seen mark and archived mark. Each one is in one column of the drawn board. |
| `NAV-31: the rules decide a card that fits two columns` | same | A task with a report and a question is in "Needs you". The same with the archived mark is in "Done". |
| `NAV-32: an unreachable workspace is not idle` | same | A workspace without a task becomes `unreachable`. Its card is not in "Idle". |
| `NAV-31: an unknown agent state is not idle` | same | The card is in "Working" with "Agent state not known". |

**Acceptance**

```sh
bun test src/window/navigation/board.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `columnOf` is a pure function with one `return` for each rule.
- [ ] The board and the Agents page use the same objects of the client store.

### M4-S3-T09 Move a card on the board

- Size: medium
- Depends on: M4-S3-T08
- Implements: NAV-33, NAV-34
- Read: docs/specs/window/navigation.md section 4.6, the last two paragraphs
- Files: create `src/window/navigation/board-moves.ts`; change `src/window/navigation/board-view.tsx`; create `src/window/navigation/board-moves.test.tsx`

**Goal.** A person starts, stops, archives or accepts through a card, and a move that is not possible tells its cause.

**Steps**
1. In `board-moves.ts`, export `moveCard(card, from: Column, to: Column, facts): { kind: "do"; method: MethodName; params: object; words: string } | { kind: "refuse"; cause: string }`.
2. To `working`: a stopped workspace gives `workspace.start`. To `idle`: a running agent without a task gives `workspace.stop`. To `done`: an agent without a task gives `workspace.archive`; a task in `to-check` gives `task.accept`.
3. Each other move gives `refuse` with a cause that names the object and the reason, for example "The task `<name>` is not complete. Only a task with a result can be accepted."
4. In `board-view.tsx`, each card has a menu button "Move" with the six columns, and the card can also be moved with a pointer (`draggable`). The two use `moveCard`. The refused cause stays at the card until the person closes it.
5. A move changes no column by itself. The card stays until the state of the server changes it. During the call, the card shows the words of the move, for example "Stops".
6. After `task.accept` with success, the card shows "Accepted. The orchestrator merges the work." This comes from the state: the task object has the acceptance of the person and a status that is not `done`. If the state has no such field, use the field `acceptedAt` of the task record.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-33: a refused move shows the cause and changes nothing` | `src/window/navigation/board-moves.test.tsx` | Move a task that is not complete to "Done". The cause is at the card, no call goes out, and the card stays in its column. |
| `NAV-33: each pair of columns gives a call or a cause` | same | For each card kind and each pair, `moveCard` gives `do` or a `refuse` with a text that is not empty. |
| `NAV-34: an accepted task waits for the orchestrator` | same | Accept a task. The card says that the acceptance waits, and is not in "Done". When the state says `done`, the card is in "Done". |
| `NAV-33: the menu and the pointer do the same` | same | The two ways send the same call. |

**Acceptance**

```sh
bun test src/window/navigation/board-moves.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each move has a way without a drag.
- [ ] The board never moves a card before the state does.

**Common mistakes.** `task.accept` is a method of M5-S4. Until then the server answers `method-not-known`, and the card shows this error. The tests use `StandInServer`.

### M4-S3-T10 Draw the task graph and its list

- Size: medium
- Depends on: M4-S3-T08
- Implements: NAV-35
- Read: docs/specs/window/navigation.md section 4.7
- Files: create `src/window/navigation/task-graph.ts`; create `src/window/navigation/task-graph-view.tsx`; change `src/window/navigation/project-page.tsx`; create `src/window/navigation/task-graph.test.tsx`

**Goal.** A person sees the tasks with their dependencies, the relations from a report, and the longest chain that is not complete.

**Steps**
1. In `task-graph.ts`, export `buildGraph(tasks): { items: GraphItem[]; dependencies: Line[]; reports: Line[]; longest: string[]; absent: Line[] }`. A dependency on a task that is not in the state goes to `absent`, not away.
2. The layer of an item is one more than the largest layer of its dependencies. A cycle, which a damaged record can cause, puts its items into one layer and does not hang.
3. `longest` is the longest chain of tasks that are not `done` and not dropped. If two chains are equal, the one with the smaller first identifier wins.
4. In `task-graph-view.tsx`, export `TaskGraphView`. It draws an SVG with a rectangle for each task (name and status word) and a full line with an arrow for each dependency. A relation from a report has a dashed line. The longest chain has a wider line and the word "longest chain".
5. Export `TaskList`: a nested `<ul>` with each task, its status, "Waits for: <names>" and "From the report of: <name>". A dependency that is absent has the text "a task that Mindhead does not know: <identifier>".
6. The view shows the graph and the list. At 760 pixels or less it shows only the list. The SVG has `aria-hidden="true"`, because the list has the same information.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-35: the graph has each dependency one time` | `src/window/navigation/task-graph.test.tsx` | Ten tasks with known dependencies. The lines of `buildGraph` and the lines in the SVG are equal to them. |
| `NAV-35: the list has the same tasks and relations` | same | The texts of `TaskList` name the same pairs. |
| `NAV-35: the longest chain has no completed task` | same | With a chain of four, of which two are `done`, `longest` has the other two or a longer open chain. |
| `NAV-35: a cycle and an absent task do not stop the view` | same | Two tasks that depend on each other and one on an unknown task are drawn, and the list names the unknown one. |

**Acceptance**

```sh
bun test src/window/navigation/task-graph.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `buildGraph` is pure and has no dependency on the size of the screen.
- [ ] A relation from a report never changes a layer.

### M4-S3-T11 Show and change settings at one place

- Size: medium
- Depends on: M4-S3-T06
- Implements: NAV-44
- Read: docs/specs/window/navigation.md section 4.10; docs/specs/controller/projects.md section 4.2 table 1 and section 4.4 table 2
- Files: create `src/window/navigation/setting-places.ts`; create `src/window/navigation/settings-page.tsx`; change `src/server/handlers.ts`; create `src/window/navigation/settings-page.test.tsx`; change `src/server/handlers.test.ts`

**Goal.** Each setting has exactly one place for each level, and the pages save it through the server.

**Steps**
1. In `setting-places.ts`, export `SETTING_PLACES: { setting: string; level: "mindhead" | "project" | "agent" | "window"; address: string; method: MethodName | null }[]`. It has each row of table 2 of Projects at the level `mindhead`, each row of table 1 at `project`, the values of a workspace at `agent`, and the view preferences at `window`.
2. Export `SETTINGS_PARTS`: `window`, `mindhead`, `hosts`, `logins`, `secrets`, `harnesses`, `models`, `skills`, `templates`, `schedules` and `notifications`. A part of a later sprint shows "This part comes in a later version." and registers with `registerSettingsPart(part, component)`.
3. Add the handler `setting.put` to `HANDLERS` in `src/server/handlers.ts`. It calls the function of M1-S5 that checks and writes one global setting (`grep -rn "PRJ-28" src/controller/projects`). Remove `setting.put` from `LATER_METHODS`.
4. In `settings-page.tsx`, export `SettingsPage` and `GlobalSettings`: one field for each row of table 2, with the stored value, the default and "Save". An incorrect value shows the cause of the server at its field. A setting that the file has wrong shows the problem and its cause.
5. In the same file, export `ProjectSettings` for the view `settings` of a project, with one field for each row of table 1. It sends `project.update` with only the changed fields. A value that the state does not have shows "not known".
6. In the part `window`, show the theme (dark, light, as the system) and the width preference. They are view preferences in the local storage with the key `mindhead.preferences`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-44: each setting has one place at each level` | `src/window/navigation/settings-page.test.tsx` | Each row of tables 1 and 2 of `docs/specs/controller/projects.md` is one time in `SETTING_PLACES` at its level. No pair of setting and level is there two times. |
| `NAV-44: only the place of a setting has a field for it` | same | Draw each settings page and the page of a project. Each field has the attribute `data-setting="<level>:<setting>"`, and each value of it occurs one time. |
| `NAV-44: a refused value stays in its field with the cause` | same | `setting.put` answers `parameter-not-valid`. The field has the typed value and the cause, and the stored value is still shown. |
| `NAV-44: setting.put stores a correct value and refuses an unknown name` | `src/server/handlers.test.ts` | `keptTextDays` 30 is stored and in the state. `alow` gives `parameter-not-valid`. |

**Acceptance**

```sh
bun test src/window/navigation/settings-page.test.tsx src/server/handlers.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `SETTING_PLACES` is the only list of settings in the window.
- [ ] A page never sends a field that the person did not change.

### M4-S3-T12 Manage hosts, logins and secrets

- Size: medium
- Depends on: M4-S3-T11, M4-S3-T07
- Implements: NAV-44, NAV-60
- Read: docs/specs/interfaces/server-interface.md section 4, tables 6 and 13; docs/specs/hosts/hosts.md section 4.1
- Files: create `src/window/navigation/host-settings.tsx`; create `src/window/navigation/login-settings.tsx`; create `src/window/navigation/secret-settings.tsx`; create `src/window/navigation/account-settings.test.tsx`

**Goal.** A person adds and examines hosts, sees the logins and stores tokens and secrets in the window, at one place each.

**Steps**
1. In `host-settings.tsx`, export `HostSettings` and register it for the part `hosts`. It lists each host with its state, engine, version, mode and load values with their time. A fact that is absent shows "not known" and the cause.
2. Add the form "Add a host" with target, name, port, identity file, engine and the question if account logins can go to the host. It sends `host.add`. Each host has "Examine" (`host.probe`), "Save" (`host.update`), "Remove" (`host.remove`) and "This host does not come back" (`host.lost`, after `effect.get` and a check mark for the loss).
3. For a host whose login `ssh` refused, show the command `mindhead host login <host>`.
4. In `login-settings.tsx`, export `LoginSettings` for the part `logins`. It lists each login with its name, account, end time, projects, copies and problem. It has "Renew" (`login.renew`), "Sign out" (`login.out`, which names the workspaces with a copy), the projects (`login.update`), and a `SecretField` for a token or a key (`login.token`, `git.login`).
5. For a sign-in that needs a terminal, show the command `mindhead login <provider>`. The window does not open a room in this version.
6. In `secret-settings.tsx`, export `SecretSettings` for the part `secrets`. It lists name, range and change time, and never a value. It has `secret.set` with a `SecretField` and `secret.delete`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-44: hosts, logins and secrets have one place` | `src/window/navigation/account-settings.test.tsx` | Each method of steps 2, 4 and 6 is sent by exactly one page of the window: search the source of `src/window/` for the name of the method. |
| `NAV-60: a token, a key and a secret are not in the storage` | same | Type a value into each secret field, save it and wait 2 seconds of the test clock. No storage value and no address contains it. |
| `NAV-44: an unknown host fact is not shown as a fact` | same | A host without `facts` shows "not known" for each one, and no `0`. |

**Acceptance**

```sh
bun test src/window/navigation/account-settings.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each field for a secret value is a `SecretField`.
- [ ] After a successful save, a secret field is empty.

### M4-S3-T13 Start a new agent in the window

- Size: medium
- Depends on: M4-S3-T11
- Implements: NAV-45
- Read: docs/specs/window/navigation.md section 4.10; docs/specs/controller/projects.md section 4.2, the paragraphs after table 1
- Files: create `src/window/navigation/agent-values.ts`; create `src/window/navigation/new-agent-page.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/new-agent-page.test.tsx`

**Goal.** A person starts an agent with a task prompt and sees for each value which level gives it.

**Steps**
1. In `agent-values.ts`, export `agentValues(own: Partial<AgentValues>, project: Project): { [K in keyof AgentValues]: { value: AgentValues[K]; level: "agent" | "project" | "mindhead" } }`. `AgentValues` has host, harness, model, nested engine, network mode, allowlist, memory, processors and processes.
2. The level is `agent` if the person set the value on this page, `project` if the project has a value of its own, and `mindhead` if it is the default of table 1 of Projects. A model without a value has the value "the harness selects".
3. In `new-agent-page.tsx`, export `NewAgentPage` for `#/new`. It has the project, a `DraftField` with the key `new-agent:<project>` for the task prompt, the name, the base branch (`project.branches`), and a part "Values" with a field for each value.
4. Adjacent to each value, show "from this agent", "from the project" with a link to the place of `SETTING_PLACES`, or "from Mindhead". A control removes the own value again.
5. "Start" sends `workspace.create` with only the values of the level `agent`. After success, open the page of the new agent. An error at a field shows the cause at the field.
6. With the item `removed=<identifier>`, send `workspace.fromRemoval`. With `issue=<number>`, send `workspace.fromIssue`, and show the title of the issue as characters.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-45: each value shows its level` | `src/window/navigation/new-agent-page.test.tsx` | Set a different value at each level for each field. The text adjacent to each field names the nearest level that has a value. |
| `NAV-45: a value of the project is not sent` | same | Start with one own value. `workspace.create` has only this one, the project and the prompt. |
| `NAV-45: an own value can go back to the project` | same | Remove the own value. The value and the level of the project are there. |
| `NAV-45: a failed start keeps the prompt` | same | The server refuses the name. The prompt stays and the cause is at the name. |

**Acceptance**

```sh
bun test src/window/navigation/new-agent-page.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `agentValues` is pure and covers each value that a workspace keeps from its start.
- [ ] The page never shows a default value as a value of the project.

### M4-S3-T14 Fit each width and touch screens

- Size: medium
- Depends on: M4-S3-T02, M4-S3-T10, M4-S3-T12, M4-S3-T13
- Implements: NAV-7, NAV-49
- Read: docs/specs/window/navigation.md section 4.12 with table 5
- Files: create `src/window/navigation/layout.css`; create `src/window/navigation/touch-keys.tsx`; change `src/window/navigation/shell.tsx`; change `src/window/navigation/agent-page.tsx`; create `src/window/navigation/touch-keys.test.tsx`; create `tests/browser/widths.test.ts`

**Goal.** Each page and view can be reached at each width, and a touch screen has the keys that a terminal needs.

**Steps**
1. In `layout.css`, use two breakpoints: `max-width: 760px` (the navigation is a bar at the bottom, one part at a time) and `max-width: 1099px` (the navigation shows signs without text, and each link keeps its accessible name).
2. At 1100 pixels or more, the page of an agent can keep the conversation adjacent to a different view. A control "Conversation adjacent" switches it, and `mindhead.preferences` keeps it.
3. At 760 pixels or less, the bar shows Overview, Inbox, Agents and "More", which opens a list with all other sections and the search. The views of an agent are a list that scrolls sideways in its own area.
4. The Agents page shows each row as a card at 760 pixels or less. Each value has the name of its column adjacent to it.
5. In `touch-keys.tsx`, export `TouchKeys({ disabled, onBytes }: { disabled: boolean; onBytes: (bytes: Uint8Array) => void })`: buttons with these bytes: Escape `1b`, Tab `09`, Ctrl+C `03`, Up `1b 5b 41`, Down `1b 5b 42`, Right `1b 5b 43`, Left `1b 5b 44`, Enter `0d`. The buttons do not take the focus from the terminal (`onPointerDown` with `preventDefault`).
6. Show `TouchKeys` for `(pointer: coarse)`. If `applicationCursor` is `true` (a third property), send the arrow keys with `1b 4f` in the place of `1b 5b`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-49: each control gives its bytes` | `src/window/navigation/touch-keys.test.tsx` | Press each button. `onBytes` gets the bytes of step 5, and with `applicationCursor` those of step 6. With `disabled`, it gets nothing. |
| `NAV-7: each page and view can be reached at each width` | `tests/browser/widths.test.ts` | At 320, 760, 761, 1099 and 1100 pixels, go from the navigation to each page of table 1 and each view of table 4 by clicks. Each control that is clicked is visible in the area of the window. |
| `NAV-7: the layout changes at the limits of table 5` | same | At 760, the navigation is at the bottom. At 761, the links have no visible text. At 1100, the conversation is adjacent to the Changes view. |
| `NAV-49: a touch screen shows the keys` | same | With `touch: true`, the terminal view area shows eight buttons. Without it, none is visible. |

**Acceptance**

```sh
bun test src/window/navigation/touch-keys.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/widths.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The page of an agent shows `TouchKeys` below the view `terminal` and the view `shell`, with `disabled` until M4-S5 connects them.
- [ ] No page has a fixed width.

### M4-S3-T15 Demonstrate the pages

- Size: small
- Depends on: M4-S3-T05, M4-S3-T07, M4-S3-T09, M4-S3-T14
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m4-s3.ts`; create `tests/browser/reload.test.ts`

**Goal.** One script walks through the pages of a real server and keeps a picture of each one.

**Steps**
1. Start `dist/mindhead serve` on a temporary `MINDHEAD_HOME`, add a project from a local repository, and put three workspace records and one removal record into the store before the start.
2. Step 1: open each of the six sections and print its heading. Step 2: filter the Agents page by state and print the rows and the address. Step 3: load the page again and print the same address and rows. Step 4: open the address of the removed workspace and print who removed it. Step 5: type a task prompt, load the page again and print the text. Step 6: change `keptTextDays` in the window and print the global settings file.
3. Write a picture of each page at 1280 and 400 pixels to the directory of the argument `--pictures <directory>`, if it is there.
4. Print `STEP <n> OK: <text>` for each step and `M4-S3 DEMO PASSED` as the last line.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-39 NAV-40: a reload shows the same page, view and item` | `tests/browser/reload.test.ts` | Open an agent with the view `files` and an item, and load the page again. The address, the view and the item are the same. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/reload.test.ts
bun scripts/dev/demo-m4-s3.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `STEP 1 OK` to `STEP 6 OK` and the last line `M4-S3 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The demonstration leaves no process and no directory, except the pictures that a person requested.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| NAV-49 | The touch keys send their bytes to a program in a real terminal, and the bytes are compared. | M4-S5 |
| NAV-47 | A review note and a commit message use `DraftField` and come back after a reload. | M4-S13 |
| NAV-9 | The causes of waits come from real tasks that wait for a dependency, a full host and an `offline` host. | M5-S12 |
| NAV-34 | The acceptance waits for a real orchestrator, through `task.accept`. | M5-S4 |
| NAV-44 | The Usage page and the usage preferences have their one place in the window. | M5-S12 |
| NAV-44 | The settings parts for models and custom harnesses exist. | M5-S7 |
| NAV-44 | The settings part for skills exists. | M5-S12 |
| NAV-44 | The settings part for templates and saved commands exists. | M5-S10 |
| NAV-44 | The settings part for schedules exists. | M5-S11 |
| NAV-36 | The Environment view shows the devices of the workspace (the panel of M6-S2-T14). | M6-S8b |
| NAV-36 | The Environment view exists and shows the network and the isolation. | M4-S12 |
| NAV-36 | The Environment view shows the skills of the agent. | M5-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run trace M4-S3
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s3.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 3 shows the same address and rows as step 2. Step 5 shows the typed prompt after the reload. The last line is `M4-S3 DEMO PASSED`.
