# M4-S3 Pages and addresses

Milestone: M4 window
Sprint: M4-S3
Depends on: M4-S2
Requirements: CLS 16-18; NAV 7-9, 30-49, 57-61
Specifications: docs/specs/window/client-state.md, docs/specs/window/navigation.md
Tasks: 24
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

- D1: The navigation, the Agents page with the board view and the task graph, and the page of an agent exist (M4-S3-T01, M4-S3-T02, M4-S3-T03, M4-S3-T03b, M4-S3-T04, M4-S3-T04b, M4-S3-T04c, M4-S3-T08, M4-S3-T08b, M4-S3-T09, M4-S3-T10).
- D2: Each page has an address, and a reload shows the same page (M4-S3-T01, M4-S3-T05).
- D3: The settings pages show and change the settings, and absent data is shown as absent (M4-S3-T05, M4-S3-T06, M4-S3-T06b, M4-S3-T11, M4-S3-T11b, M4-S3-T11c, M4-S3-T12, M4-S3-T12b, M4-S3-T13).
- D4: The window keeps unsent text across a reload (M4-S3-T07).
- D5: The pages work on a touch screen and at each width of table 5 of Navigation (M4-S3-T14, M4-S3-T14b, M4-S3-T15).

## Tasks

### M4-S3-T01 Give each page its address

- Size: medium
- Depends on: none
- Implements: NAV-39, NAV-40, NAV-41
- Read: docs/specs/window/navigation.md sections 4.1 and 4.9, tables 1 and 4
- Files: create `src/window/navigation/addresses.ts`; create `src/window/navigation/shell.tsx`; change `src/window/app.tsx`; create `src/window/navigation/addresses.test.tsx`; create `tests/browser/navigation.test.ts`
- Gives:
  - `Address` in `src/window/navigation/addresses.ts`: `type Address = { page: "overview" | "usage" | "projects" } | { page: "inbox"; entry?: string } | { page: "agents"; filter: Item } | { page: "project" | "agent"; id: string; view: string; item: Item } | { page: "settings"; part: string } | { page: "new"; item: Item } | { page: "unknown" }`
  - `PAGES` in `src/window/navigation/addresses.ts`: `const PAGES: readonly string[]`
  - `parseAddress` in `src/window/navigation/addresses.ts`: `parseAddress(hash: string): Address`
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string`
  - `useAddress` in `src/window/navigation/addresses.ts`: `useAddress(env: WindowEnvironment): Address`
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void`
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement`
- Uses:
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `FirstPage` in `src/window/client-state/first-page.tsx`: `FirstPage(): ReactElement` (M4-S2-T09)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** The window has a navigation and one page, and the address in the browser decides which page it is. This is the thin slice.

**Steps**
1. In `addresses.ts`, export `Address` with `type Item = Record<string, string>`, and `PAGES`: the values of `page` without `unknown`.
2. The texts are `#/overview`, `#/inbox/<entry>`, `#/usage`, `#/agents?state=&project=&harness=&host=&sort=`, `#/projects`, `#/projects/<id>/<view>`, `#/agents/<id>/<view>`, `#/settings/<part>` and `#/new?project=&removed=&issue=`.
3. Export `PROJECT_VIEWS`: `board`, `graph`, `issues`, `compare` and `settings`. Export `AGENT_VIEW_NAMES`: `chat`, `terminal`, `timeline`, `tasks`, `changes`, `tests`, `preview`, `files`, `shell` and `environment`.
4. The selected item and the filter are in the query of the address: `file`, `line`, `terminal`, `run`, `port`, `checkpoint`, and `at` with `find` for a hit. Keep a name that is not known. An address without a view gets the first view, and one without a part gets `window`.
5. Export `parseAddress` and `formatAddress`. The two are inverse. An empty text is `overview`. Each part goes through `encodeURIComponent`. A bad escape, an unknown page or an unknown view gives `unknown`.
6. Export `useAddress` and `go`. `go` calls `history.pushState`, or `replaceState` with `replace: true`, and then tells each `useAddress`. The event `popstate` tells them too. A page, a view, an entry or an item that the person selects makes a new history entry. A filter replaces the present one.
7. In `shell.tsx`, export `Shell`: a `<nav>` with links to the six sections of table 1 and a link "New agent" to `#/new`, and `<main>` with one `<h1>`, the name of the page. Below the links, the short list has the open agent, then the pinned agents, then those with the agent state `working`, each one time.
8. The page `unknown` shows "Mindhead does not know this address." and links to the six sections. `#/overview` shows `FirstPage` until M4-S3-T04b. `app.tsx` draws `Shell` in the place of `FirstPage`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-39: each page, view and entry has its own address` | `src/window/navigation/addresses.test.tsx` | Make a list with one `Address` for each page of `PAGES`, each view and an entry, with the identifier `a/b?c%d`. All texts of `formatAddress` are different, and `parseAddress` of each text equals the address. |
| `NAV-41: an unknown address tells the person and gives links` | same | `#/zz` and `#/agents/a/zz` show "Mindhead does not know this address." and six links in `<main>`. |
| `NAV-39: a selected item is in the address` | same | `parseAddress("#/agents/a1/files?file=src%2Fa.ts")` gives the page `agent`, the view `files` and the item `{ file: "src/a.ts" }`. |
| `NAV-40: back shows the previous page with its view and item` | `tests/browser/navigation.test.ts` | Click the six links and "New agent", then set two addresses of an agent with a different view and item. "Back" eight times shows each `location.hash` in the opposite sequence, and the `<h1>` of its page. |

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
- Gives:
  - `AgentRows` in `src/window/navigation/agent-rows.ts`: `class AgentRows { constructor(onSort?: () => void); rows(workspaces: readonly Workspace[], filter: RowFilter, sort: SortKey): Workspace[] }`
  - `AgentsPage` in `src/window/navigation/agents-page.tsx`: `AgentsPage(props: { filter: Record<string, string>; onSort?: () => void }): ReactElement`
- Uses:
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `WorkspaceState` in `src/window/client-state/workspace-state.tsx`: `WorkspaceState(props: { workspace: Workspace; unseenResult?: boolean }): ReactElement` (M4-S2-T09)
  - `workspaceSigns` in `src/window/client-state/workspace-state.tsx`: `workspaceSigns(workspace: Workspace, unseenResult: boolean): { sign: Sign; cause?: string }[]` (M4-S2-T09)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** The Agents page lists all agents with filters and a sort key, and an update changes only its own row.

**Steps**
1. In `agent-rows.ts`, export `type RowFilter = { state?: string; project?: string; harness?: string; host?: string; text?: string }` and `type SortKey = "name" | "project" | "state" | "since" | "host" | "harness"`.
2. Export `AgentRows`. It keeps the last list. If the members and the sort keys of all members are equal to those of the last call, it returns the same sequence without a sort (CLS-16). `onSort` runs at each sort.
3. Agents with `pinnedAt` come first in each sequence. Equal keys use the identifier as the second key, so that the sequence is always the same.
4. In `agents-page.tsx`, export `AgentsPage`: a `<table>` with the columns Agent, State, Project, Host, Harness and Since. Each column heading is a button that selects the sort key, and its cell has `aria-sort`.
5. Each row is a `memo` component that gets only its workspace object and the names of its project and host. The age is in a component of its own with a timer, so that a tick does not render the row (CLS-17).
6. The filters are four `<select>` fields and one text field, which looks in the name. Their values are in the address, with `go` and `replace: true`. Without a match, show "No agent matches this filter." and the button "Clear the filter".
7. Use `WorkspaceState` for the state. The state filter has the words of the first sign of `workspaceSigns`. Hide a workspace with `archivedAt`, except if the filter is "Archived".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-30: each filter selects its rows` | `src/window/navigation/agents-page.test.tsx` | Six agents in two projects, two harnesses and two hosts. The filter `project`, `harness`, `host` and `state`, one after the other, and `project` with `host` give the names of the agents with these values, and no other row. |
| `CLS-16: a change of a different value does not sort` | same | Sort by name. `sendChange` changes the agent state of one workspace. `onSort` ran one time in total. |
| `CLS-16: a new member or a new key sorts` | same | Add an agent, then rename one. `onSort` ran three times in total. |
| `CLS-17: an update of one row renders only this row` | same | Each row is in a `Profiler`. A change of the state of one of six agents gives one commit for its row and none for the five others. |
| `CLS-18: the rows after updates equal those of a full state` | same | Apply 50 changes with a filter and a sort key. A second store with the equal full state shows the same rows and cells. |

**Acceptance**

```sh
bun test src/window/navigation/agents-page.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The page has no second copy of the workspaces in a component state.

### M4-S3-T03 Give an agent its page with views

- Size: medium
- Depends on: M4-S3-T01
- Implements: NAV-36, NAV-37
- Read: docs/specs/window/navigation.md section 4.8 with table 4
- Files: create `src/window/navigation/agent-views.ts`; create `src/window/navigation/agent-page.tsx`; create `src/window/navigation/dialog.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/agent-page.test.tsx`
- Gives:
  - `AGENT_VIEWS` in `src/window/navigation/agent-views.ts`: `const AGENT_VIEWS: readonly { view: string; name: string; needsRunning: boolean; orchestratorOnly: boolean }[]`
  - `AgentViewProps` in `src/window/navigation/agent-views.ts`: `type AgentViewProps = { workspace: Workspace; item: Record<string, string> }`
  - `registerView` in `src/window/navigation/agent-views.ts`: `registerView(view: string, component: (props: AgentViewProps) => ReactNode): void`
  - `viewCondition` in `src/window/navigation/agent-views.ts`: `viewCondition(view: string, workspace: Workspace): { ok: true } | { ok: false; cause: string; next: "start" | "wait" | "takeover" | "none" }`
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement`
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement`
- Uses:
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `useObject` in `src/window/client-state/client-store.ts`: `useObject<T extends { id: string }>(kind: StateKind, id: string): T | undefined` (M4-S2-T04)
  - `WorkspaceState` in `src/window/client-state/workspace-state.tsx`: `WorkspaceState(props: { workspace: Workspace; unseenResult?: boolean }): ReactElement` (M4-S2-T09)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `parseAddress` in `src/window/navigation/addresses.ts`: `parseAddress(hash: string): Address` (M4-S3-T01)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)

**Goal.** The page of an agent has the views of table 4, and a view that needs a running workspace tells why it is empty.

**Steps**
1. In `agent-views.ts`, export `AGENT_VIEWS`: one entry for each name of `AGENT_VIEW_NAMES` of `src/window/navigation/addresses.ts`, with the values of table 4. `needsRunning` is `true` for `terminal`, `changes`, `preview`, `files`, `shell` and `environment`. `orchestratorOnly` is `true` for `tasks`.
2. Export `AgentViewProps` and `registerView`. A later sprint registers its view here. A view without a component shows "This view comes in a later version."
3. Export `viewCondition`. A view without `needsRunning` is `ok`. A view with it is `ok` only for a controlled workspace with the shown state `running`.
4. The causes are: `stopped` "The workspace is stopped." with `start`; `error` the cause of the workspace with `start`; `creating`, `stopping` and `removing` "The workspace is in the state <state>." with `wait`; `unreachable` "The workspace cannot be reached." and its cause with `none`; an adopted workspace "A different controller controls this workspace." with `takeover`.
5. For `start`, the view shows the button "Start", which sends `workspace.start` with `useAction`. For `takeover`, it shows the command `mindhead takeover`.
6. In `agent-page.tsx`, export `AgentPage`: the name, `WorkspaceState`, the project, the host, the branch, tabs with `role="tablist"`, and one view. The tab Tasks is there only for `role: "orchestrator"`. The tab Conversation has the three parts Chat, Terminal and Timeline, each with its own address.
7. In `dialog.tsx`, export `Dialog`, a `<dialog>` with a heading and the button "Close". Escape and "Close" call `onClose`, and the focus goes back to the element that had it. `Shell` shows `AgentPage` for the page `agent`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-36: the views are those of table 4` | `src/window/navigation/agent-page.test.tsx` | Read table 4 of the specification file. For an orchestrator, the names of the tabs are the first column of table 4 in its sequence. For a different agent, they are the same without "Tasks". |
| `NAV-37: a stopped workspace shows the cause and a start in each view that needs it` | same | `terminal`, `changes`, `preview`, `files`, `shell` and `environment` show "The workspace is stopped." and "Start". `chat`, `timeline` and `tests` show neither. |
| `NAV-37: an unreachable workspace shows a different cause and no start` | same | Each of these six views shows "The workspace cannot be reached.", and has no text "stopped" and no button "Start". |
| `NAV-36: a dialog gives the focus back` | same | Open a `Dialog` from a button. "Close" calls `onClose` one time, and `document.activeElement` is the button. |

**Acceptance**

```sh
bun test src/window/navigation/agent-page.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A test compares the names of `AGENT_VIEWS` with `AGENT_VIEW_NAMES`, in the first test.
- [ ] No view of a stopped workspace shows an empty list as its contents.

**Out of scope.** The contents of Chat (M4-S6), Terminal and Shell (M4-S5), Files and Changes (M4-S7), Tests (M4-S8), Preview (M4-S9), Timeline (M4-S10) and Environment (M4-S12). The actions (M4-S3-T03b).

### M4-S3-T03b Act on an agent from its page

- Size: small
- Depends on: M4-S3-T03
- Implements: none
- Secondary: NAV-37
- Read: docs/specs/interfaces/server-interface.md section 4 "Effects and confirmations"; docs/specs/interfaces/server-interface.md tables 8 and 20
- Files: create `src/window/navigation/agent-actions.tsx`; change `src/window/navigation/agent-page.tsx`; create `src/window/navigation/agent-actions.test.tsx`
- Gives:
  - `AgentActions` in `src/window/navigation/agent-actions.tsx`: `AgentActions(props: { workspace: Workspace }): ReactElement`
  - `EffectDialog` in `src/window/navigation/agent-actions.tsx`: `EffectDialog(props: { title: string; method: string; params: object; confirm: string; onClose(): void }): ReactElement`
- Uses:
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement` (M4-S3-T03)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person stops, starts, archives, pins, renames and removes an agent on its page, and sees what a removal deletes before it starts.

**Steps**
1. In `agent-actions.tsx`, export `AgentActions` with the buttons "Stop" or "Start", "Archive" or "Take out of the archive", "Pin" or "Remove the pin", "Rename" and "Remove". Each one uses `useAction` and shows `ActionResult` below the buttons.
2. The methods are `workspace.stop`, `workspace.start`, `workspace.archive` with `archived`, `workspace.pin` with `pinned`, `workspace.rename` with `name` from a field, and `workspace.remove`.
3. Export `EffectDialog`. It calls `effect.get` with `method` and `params`, and shows each item with its action and each loss with its path and cause. A failure shows its cause and no confirm button.
4. With losses, the confirm button is off until the person sets the check mark "Delete this work". The dialog then sends the method with `params`, `effect` of the answer and `loss: true`. Without losses, it sends no `loss`.
5. "Remove" opens `EffectDialog` for `workspace.remove`. `AgentPage` shows `AgentActions` below the name for a controlled workspace.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-37: a removal shows its effect before it starts` | `src/window/navigation/agent-actions.test.tsx` | `effect.get` answers two items and the loss `notes.txt`. The dialog has the three names. `requests` has no `workspace.remove`, and the confirm button is off. |
| `NAV-37: the confirmed loss is in the call` | same | Set the check mark and confirm. `requests` has one `workspace.remove` with the `effect` of the answer and `loss: true`. |
| `NAV-37: an effect that is not known gives no confirm button` | same | `answerError("effect.get", ...)` with the cause `C`. The dialog shows `C` and has no confirm button. |

**Acceptance**

```sh
bun test src/window/navigation/agent-actions.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each later page that needs a confirmed effect uses `EffectDialog`.

### M4-S3-T04 Show counts, waits and open entries

- Size: medium
- Depends on: M4-S3-T03
- Implements: NAV-8, NAV-38
- Read: docs/specs/window/navigation.md section 4.3, the paragraphs after table 2, and section 4.4
- Files: create `src/shared/inbox.ts`; create `src/window/navigation/needs.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/needs.test.tsx`
- Gives:
  - `inboxEntrySchema` in `src/shared/inbox.ts`: `const inboxEntrySchema: z.ZodType<InboxEntry>`
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }`
  - `countNeeds` in `src/shared/inbox.ts`: `countNeeds(entries: readonly InboxEntry[], now: number): number`
  - `SeenMark` in `src/shared/inbox.ts`: `type SeenMark = { id: string; seenTurn: number; completedTurn: number; completedAt?: number }`
  - `hasUnseenResult` in `src/shared/inbox.ts`: `hasUnseenResult(mark: SeenMark | undefined): boolean`
  - `useNeedsCount` in `src/window/navigation/needs.tsx`: `useNeedsCount(): number`
  - `OpenEntries` in `src/window/navigation/needs.tsx`: `OpenEntries(props: { workspaceId: string }): ReactElement | null`
- Uses:
  - `AGENT_VIEWS` in `src/window/navigation/agent-views.ts`: `const AGENT_VIEWS: readonly { view: string; name: string; needsRunning: boolean; orchestratorOnly: boolean }[]` (M4-S3-T03)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `WorkspaceState` in `src/window/client-state/workspace-state.tsx`: `WorkspaceState(props: { workspace: Workspace; unseenResult?: boolean }): ReactElement` (M4-S2-T09)
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement` (M4-S3-T03)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)

**Goal.** One function gives the number of entries that wait for the person, and each view of an agent shows its open entries.

**Steps**
1. In `inbox.ts`, export `inboxEntrySchema` and `InboxEntry`. The schema keeps unknown fields. An absent `group` becomes 2, and absent `workspaceIds` and `taskIds` become `[]`, because the confirmation requests of M4-S1 have none. `countsFrom` is the time from which an entry of a loss of contact counts.
2. Export `countNeeds`. It counts each entry without `countsFrom`, and each one whose `countsFrom` is not later than `now`.
3. Export `SeenMark` and `hasUnseenResult`: `completedTurn` is larger than `seenTurn`. An absent mark gives `false`. An object of the kind `seenMark` without `completedTurn` counts as absent until M4-S4 adds the field.
4. In `needs.tsx`, export `useNeedsCount`. It reads the kind `inboxEntry` through `inboxEntrySchema`, and renders again at the next `countsFrom` through `clock.after`.
5. `Shell` shows the number at the link "Inbox", and sets the tab title to `(<n>) Mindhead`, or `Mindhead` for 0. The page Inbox shows only its name until M4-S4.
6. Export `OpenEntries`. It lists the entries with this workspace in `workspaceIds`, oldest first, each with `kind`, `cause` and a link to its address `#/inbox/<entry>`. `AgentPage` shows it above the view, on each view, and gives `WorkspaceState` its `unseenResult`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-8: the navigation and the title have the same number` | `src/window/navigation/needs.test.tsx` | Add one entry of each group, then end them one by one. After each change, the navigation has the number of entries and the title has the same number: 1, 2, 3, 4, 3, 2, 1, then `Mindhead`. |
| `NAV-8: an entry with a later countsFrom does not count yet` | same | With `countsFrom` 300000 ms later, the navigation shows 0. After `clock.advance(300000)`, it shows 1. |
| `NAV-38: each view of an agent shows its open entries` | same | With one entry of the agent with the cause `Q1`, each view of `AGENT_VIEWS` shows `Q1`, for a running and for a stopped workspace. |
| `NAV-38: a result is new after a completed turn` | same | `hasUnseenResult` is `false` for `undefined` and for the turns 2 and 2, and `true` for `seenTurn` 1 and `completedTurn` 2. |

**Acceptance**

```sh
bun test src/window/navigation/needs.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other code computes the number of entries.

### M4-S3-T04b Give each task its state object

- Size: medium
- Depends on: M4-S3-T04
- Implements: none
- Read: docs/specs/interfaces/data-model.md section 4, table 4, row "Task"; docs/specs/interfaces/server-interface.md section 4, table 4, row "Task"
- Files: create `src/shared/task-object.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/server-interface/task-objects.test.ts`
- Gives:
  - `TaskObject` in `src/shared/task-object.ts`: `type TaskObject = { id: string; taskId: string; projectId: string; name: string; status: "planned" | "started" | "done" | "dropped"; position: number; dependencies: string[]; reasons: string[]; workspaceId?: string; waits?: string; reported?: boolean; acceptedAt?: number }`
  - `taskObjectSchema` in `src/shared/task-object.ts`: `const taskObjectSchema: z.ZodType<TaskObject>`
- Uses:
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `objectId` in `src/controller/server-interface/record-objects.ts`: `objectId(parts: readonly string[]): string` (M4-S1-T12)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `createProjectRecord` in `src/controller/data-model/create.ts`: `createProjectRecord(store: Store, ids: IdSource, record: Omit<ProjectRecord, "id">): Promise<Outcome<ProjectRecord, StoreRefusal | "no_free_identifier">>` (M0-S3-T03)
  - `taskKind` in `src/shared/records/tasks.ts`: `const taskKind: RecordKind<TaskRecord>` (M0-S3-T06)
  - `TaskRecord` in `src/shared/records/tasks.ts`: `type TaskRecord = { projectId: string; id: string; name: string; prompt: string; status: string; position: number; dependencies: string[]; reasons: string[]; currentAttempt?: number; historyCut?: boolean }` (M0-S3-T10)
  - `attemptKind` in `src/shared/records/tasks.ts`: `const attemptKind: RecordKind<AttemptRecord>` (M0-S3-T06)
  - `AttemptRecord` in `src/shared/records/tasks.ts`: `type AttemptRecord = { projectId: string; taskId: string; number: number; hostId: string; harness: string; model?: string; skills: string[]; result?: string; workspaceId?: string }` (M0-S3-T06)
  - `reportKind` in `src/shared/records/messages.ts`: `const reportKind: RecordKind<ReportRecord>` (M0-S3-T06b)
  - `ReportRecord` in `src/shared/records/messages.ts`: `type ReportRecord = { senderId: string; number: number; text: SourcedText; receiverId: string; at: number; received: boolean }` (M0-S3-T08)
  - `seedWorkspaces` in `src/testing/test-server.ts`: `seedWorkspaces(server: TestServer, names: string[]): Promise<{ projectId: string; workspaceIds: string[] }>` (M4-S1-T01)

**Goal.** The window gets each task with its project, its relations and the workspace of its present attempt.

**Steps**
1. In `task-object.ts`, export `TaskObject` and `taskObjectSchema`. `dependencies` and `reasons` have values of `taskId`. `waits` is the cause of a wait, `reported` tells that the task has a report, and `acceptedAt` is the time at which a person accepted it.
2. In `state.ts`, write the reader of the kind `task` from the records of `taskKind`. `id` stays `objectId` of the key, `taskId` is the field `id` of the record, and `workspaceId` comes from the record of `attemptKind` with the number `currentAttempt`. `prompt` and `currentAttempt` stay out of the object.
3. `reported` is `true` if the `senderId` of a record of `reportKind` is the workspace of the attempt. `waits` and `acceptedAt` stay absent until M5-S2 and M5-S4 give them. Do not write a value for them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `a task object has its project and its workspace` | `src/controller/server-interface/task-objects.test.ts` | Store a task with one dependency and an attempt in a workspace of `seedWorkspaces`. `call("state")` has one `task` with `projectId`, `taskId`, `dependencies` with one entry and the `workspaceId`, and `taskObjectSchema` accepts it. |
| `a wait without a known cause has no field` | same | For a task with the status `planned` and no attempt, the object has no `waits` and no `workspaceId`. |

**Acceptance**

```sh
bun test src/controller/server-interface/task-objects.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The object has no field `prompt`: the prompt of a task can be large.

### M4-S3-T04c Show each project with its waits

- Size: small
- Depends on: M4-S3-T04b
- Implements: NAV-9
- Secondary: NAV-8
- Read: docs/specs/window/navigation.md section 4.1 table 1 and section 5 "The navigation"
- Files: create `src/window/navigation/overview-page.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/overview-page.test.tsx`
- Gives:
  - `OverviewPage` in `src/window/navigation/overview-page.tsx`: `OverviewPage(): ReactElement`
  - `WaitCause` in `src/window/navigation/overview-page.tsx`: `WaitCause(props: { task: TaskObject }): ReactElement`
- Uses:
  - `TaskObject` in `src/shared/task-object.ts`: `type TaskObject = { id: string; taskId: string; projectId: string; name: string; status: "planned" | "started" | "done" | "dropped"; position: number; dependencies: string[]; reasons: string[]; workspaceId?: string; waits?: string; reported?: boolean; acceptedAt?: number }` (M4-S3-T04b)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useNeedsCount` in `src/window/navigation/needs.tsx`: `useNeedsCount(): number` (M4-S3-T04)
  - `WorkspaceState` in `src/window/client-state/workspace-state.tsx`: `WorkspaceState(props: { workspace: Workspace; unseenResult?: boolean }): ReactElement` (M4-S2-T09)
  - `FirstPage` in `src/window/client-state/first-page.tsx`: `FirstPage(): ReactElement` (M4-S2-T09)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)

**Goal.** Overview shows each project with its agents, its tasks and the cause of each wait.

**Steps**
1. In `overview-page.tsx`, export `OverviewPage`. Its first line is "<n> entries need you" with `useNeedsCount` and a link to the Inbox.
2. For each project, show the name, the number of tasks of each status, and the agents of the project with `WorkspaceState`. If the project object has the field `goal`, show its text.
3. Below that, list each task with the status `planned` with its name and `WaitCause`. Export `WaitCause`: the text `waits`, or "The cause is not known." if it is absent. It never shows nothing.
4. The last part has the heading "Hosts and workspaces" and `FirstPage`. `Shell` shows `OverviewPage` for `#/overview`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-9: each waiting task shows its cause` | `src/window/navigation/overview-page.test.tsx` | Four tasks have the `waits` `waits for api`, `the host is full`, `the host is offline` and `usage limit`, and one has none. Each row has its text, and the fifth has "The cause is not known." |
| `NAV-8: Overview has the number of the navigation` | same | Add and end an entry. After each change, the first line of Overview and the link "Inbox" have the same number: 1, then 0. |

**Acceptance**

```sh
bun test src/window/navigation/overview-page.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Overview has no count of its own: the number comes from `useNeedsCount`.

### M4-S3-T05 Separate absent, removed and stale items

- Size: small
- Depends on: M4-S3-T03b
- Implements: NAV-42, NAV-43
- Read: docs/specs/window/navigation.md section 4.9
- Files: create `src/window/navigation/absent-item.tsx`; change `src/window/navigation/agent-page.tsx`; create `src/window/navigation/absent-item.test.tsx`
- Gives:
  - `itemCondition` in `src/window/navigation/absent-item.tsx`: `itemCondition(store: ClientStore, kind: "workspace" | "project" | "task" | "entry", id: string): "there" | "removed" | "not-current" | "not-in-state"`
  - `AbsentItemView` in `src/window/navigation/absent-item.tsx`: `AbsentItemView(props: { kind: "workspace" | "project" | "task" | "entry"; id: string }): ReactElement | null`
- Uses:
  - `ClientStore` in `src/window/client-state/client-store.ts`: `class ClientStore { constructor(clock: Clock); state: { objects: StateObjects; revision: string | null; connection: ConnectionStatus }; subscribe(run: () => void): () => void; apply(message: ServerMessage): Accepted; setConnection(status: ConnectionStatus["status"], cause?: string): void }` (M4-S2-T04)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `useObject` in `src/window/client-state/client-store.ts`: `useObject<T extends { id: string }>(kind: StateKind, id: string): T | undefined` (M4-S2-T04)
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement` (M4-S3-T03)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `StandInFaults` in `src/testing/stand-in-server.ts`: `interface StandInFaults { holdAnswers(): void; releaseAnswers(): void; closeSockets(): void; refuseToken(): void; acceptToken(): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** An old address tells exactly what the window knows about the item.

**Steps**
1. In `absent-item.tsx`, export `itemCondition`. `removed` needs an object of the kind `removal` with this identifier. `not-current` applies if the item is absent and the status of the connection is not `current`. A project, a task or an entry has no removal record.
2. Export `AbsentItemView`. For `there`, it is `null`. For `not-in-state`, it shows "Mindhead has no <kind> with this address." It does not use the word "removed".
3. For `not-current`, it shows "This data can be old. Mindhead looks for the <kind> after the contact comes back." It changes by itself when the state is current.
4. For `removed`, show the fields of `Removal`: `name`, the project, the host, `by`, `at`, `why`, `saved`, `mirror`, the path and the cause of each entry of `omitted`, and "The host is lost." for `hostLost`. An absent `why` or `saved` shows "not known" or "No saved work".
5. For a removal with `saved`, show the link "Start an agent on this work" to `#/new` with the identifier in the item `removed`.
6. Use `AbsentItemView` in `AgentPage`. The pages of a project (M4-S3-T08b) and of an Inbox entry (M4-S4) use the same component.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-42: an unknown identifier is not called removed` | `src/window/navigation/absent-item.test.tsx` | `#/agents/none/chat` shows "Mindhead has no workspace with this address.", and the text of `<main>` contains neither "removed" nor "deleted". |
| `NAV-42: a missing item in an old state is not called absent` | same | After `closeSockets()`, the page of an unknown workspace shows "This data can be old." After a new full state with this workspace, its name is the heading. |
| `NAV-43: a removal record shows its data` | same | With a `removal` object with a different text in each field, the page contains each of these texts, the path and the cause of its omitted item, and the link of step 5. |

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

- Size: small
- Depends on: M4-S3-T03b
- Implements: NAV-46
- Read: docs/specs/window/navigation.md section 4.10; docs/specs/README.md "Design rules" 1 and 12
- Files: create `src/window/client-state/use-read.tsx`; create `src/window/client-state/use-read.test.tsx`
- Gives:
  - `ReadState` in `src/window/client-state/use-read.tsx`: `type ReadState<T> = { kind: "loading"; since: number } | { kind: "there"; value: T; at: number; later?: { cause: string; error?: ApiError } } | { kind: "failed"; error: ApiError } | { kind: "not-known"; cause: string }`
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }`
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement`
- Uses:
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `StandInFaults` in `src/testing/stand-in-server.ts`: `interface StandInFaults { holdAnswers(): void; releaseAnswers(): void; closeSockets(): void; refuseToken(): void; acceptToken(): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A read that fails shows its cause in the place of its data.

**Steps**
1. In `use-read.tsx`, export `ReadState` and `useRead`. It calls `ServerCalls.call` when the method or the parameters change, and drops an answer of earlier parameters. Compare the parameters as JSON text.
2. A `failure` gives `failed`, an `unknown` gives `not-known`. A later read that fails after a good one keeps `there` with the old `value` and `at`, and puts the failure into `later`.
3. Export `ReadView`. It calls `children` only for `there`, and shows "From <time>" and the cause above it if `later` is there. For `failed`, it shows `what`, `cause` and `next`; for `not-known` the cause. These have the button "Try again".
4. For `loading` that is longer than 300 ms, it shows "Loading".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-46: a failed read is not an empty list or zero` | `src/window/client-state/use-read.test.tsx` | A component shows `<n> files` of a list. For `answerError` with the cause `C`, the page has `C` and "Try again" and no text "files". For a `fetch` that rejects, it has the cause and no text "files". |
| `NAV-46: a second failed read keeps the value with its time` | same | The first read gives 3 files, `again()` fails with the cause `C`. The page has "3 files", `C` and "From". |
| `NAV-46: an answer of earlier parameters is dropped` | same | `holdAnswers()`, change the parameters, then release the two answers with the second one first. The page shows the value of the second call. |

**Acceptance**

```sh
bun test src/window/client-state/use-read.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No component of a later card calls a method of the class `read` except through `useRead`. `effect.get` in a dialog is the one exception.

**Common mistakes.** Do not write `read.value ?? []`. The type of `ReadView` makes this unnecessary.

### M4-S3-T06b Keep a fault in its own view

- Size: medium
- Depends on: M4-S3-T06, M4-S3-T04
- Implements: NAV-48
- Secondary: NAV-46
- Read: docs/specs/window/navigation.md section 5 "Settings, absent data and text", NAV-46 and NAV-48
- Files: create `src/window/navigation/view-boundary.tsx`; change `src/window/navigation/shell.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/window/client-state/client-store.ts`; create `src/window/navigation/view-boundary.test.tsx`
- Gives:
  - `ViewBoundary` in `src/window/navigation/view-boundary.tsx`: `class ViewBoundary extends Component<{ resetKey: string; children: ReactNode }>`
  - `BadObject` in `src/window/client-state/client-store.ts`: `type BadObject = { kind: StateKind; id: string; cause: string }`
- Uses:
  - `ClientStore` in `src/window/client-state/client-store.ts`: `class ClientStore { constructor(clock: Clock); state: { objects: StateObjects; revision: string | null; connection: ConnectionStatus }; subscribe(run: () => void): () => void; apply(message: ServerMessage): Accepted; setConnection(status: ConnectionStatus["status"], cause?: string): void }` (M4-S2-T04)
  - `registerView` in `src/window/navigation/agent-views.ts`: `registerView(view: string, component: (props: AgentViewProps) => ReactNode): void` (M4-S3-T03)
  - `AGENT_VIEWS` in `src/window/navigation/agent-views.ts`: `const AGENT_VIEWS: readonly { view: string; name: string; needsRunning: boolean; orchestratorOnly: boolean }[]` (M4-S3-T03)
  - `API_TYPES` in `src/shared/api/types.ts`: `const API_TYPES: ReadonlyMap<string, z.ZodType>` (M4-S1-T07)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement` (M4-S3-T03)

**Goal.** A view with a fault does not stop the window, and one bad object does not hide the others.

**Steps**
1. In `view-boundary.tsx`, export `ViewBoundary` with `getDerivedStateFromError`. It shows "This view failed.", the text of the error and "Try again". It resets when `resetKey` changes.
2. Put one `ViewBoundary` around the page in `Shell`, one around the short list of the navigation, and one around the view in `AgentPage`, each with the address as `resetKey`.
3. In `client-store.ts`, check each object of the kinds `host`, `project`, `workspace`, `removal`, `login` and `queueEntry` with its schema of `API_TYPES`. An object that fails goes to the list `badObjects: BadObject[]` of `state` and not to `objects`. A later good object with the same identifier removes it from the list.
4. `Shell` shows "<n> objects are not correct." above the page if the list is not empty, in a `<details>` with the kind, the identifier and the cause of each one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-48: a view with a fault leaves the navigation and the other views` | `src/window/navigation/view-boundary.test.tsx` | Register a view `files` that throws `broken-7`. The page shows "This view failed." and `broken-7`; the navigation and the open entries are there. After a change to `chat`, "This view failed." is gone. |
| `NAV-48: one bad object does not hide the others` | same | A full state has two projects, one with the number 7 as its name. The page shows "1 objects are not correct.", and the store has the other project. |
| `NAV-46: a bad object is not shown as absent data` | same | The `<details>` has the text `project` and the identifier of the bad project. |

**Acceptance**

```sh
bun test src/window/navigation/view-boundary.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `App` stays on the page after an error of a page, a view and the short list.

### M4-S3-T07 Save text that is not sent

- Size: medium
- Depends on: M4-S3-T06b
- Implements: NAV-47, NAV-57, NAV-58, NAV-59, NAV-60, NAV-61
- Read: docs/specs/window/navigation.md section 4.11; docs/specs/interfaces/data-model.md section 4 "Values that the controller can read again", the paragraph after table 7
- Files: change `src/shared/client-storage.ts`; create `src/window/navigation/drafts.ts`; create `src/window/navigation/secret-field.tsx`; create `src/window/navigation/drafts.test.tsx`
- Gives:
  - `ClientStorage` in `src/shared/client-storage.ts`: `interface ClientStorage { setViewPreference(name: string, value: string): void; viewPreference(name: string): Found<string>; setUnsentText(field: string, text: string): void; unsentText(field: string): Found<string>; removeUnsentText(field: string): void; clear(): void }`
  - `Drafts` in `src/window/navigation/drafts.ts`: `class Drafts { constructor(env: WindowEnvironment); read(key: string): string; write(key: string, text: string): void; remove(key: string): void; unsaved(): boolean }`
  - `DraftField` in `src/window/navigation/drafts.ts`: `DraftField(props: { draftKey: string; label: string; onSend?: (text: string) => Promise<ActionState>; send?: string; onText?: (text: string) => void }): ReactElement`
  - `SecretField` in `src/window/navigation/secret-field.tsx`: `SecretField(props: { label: string; value: string; onValue(value: string): void }): ReactElement`
- Uses:
  - `createClientStorage` in `src/shared/client-storage.ts`: `createClientStorage(backend: StorageBackend): ClientStorage` (M0-S3-T14)
  - `ActionState` in `src/window/client-state/use-action.tsx`: `type ActionState = { kind: "idle" } | { kind: "busy" } | { kind: "done"; result: unknown } | { kind: "failed"; error: ApiError } | { kind: "not-known"; cause: string; error?: ApiError }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `App` in `src/window/app.tsx`: `App(props: { env: WindowEnvironment; code: string | null }): ReactElement` (M4-S2-T03)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `StandInFaults` in `src/testing/stand-in-server.ts`: `interface StandInFaults { holdAnswers(): void; releaseAnswers(): void; closeSockets(): void; refuseToken(): void; acceptToken(): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** Each text that a person types stays until the person sends or deletes it, and a secret value never goes into the browser storage.

**Steps**
1. In `client-storage.ts`, add `removeUnsentText`, which removes the key `draft.<field>`.
2. In `drafts.ts`, export `Drafts` with `createClientStorage(env.local)`. A key names the use and the object: `message:<workspace>`, `answer:<entry>`, `refusal:<entry>`, `note:<workspace>:<path>:<line>`, `commit:<workspace>`, `new-agent:<project>`.
3. `write` saves at most `DRAFT_DELAY_MS = 500 // NAV-57: below 1 second` after the first change that is not saved. The events `pagehide` and `visibilitychange` save at once. An empty text removes the key.
4. A storage that throws, for example a full one, keeps the text in memory and makes `unsaved()` `true`. While it is `true`, a `beforeunload` handler calls `preventDefault`, and the field shows "This text is not saved in the browser."
5. Export `DraftField`, a `<textarea>` with the label and the button `send`, "Send" by default. The file is `.ts`: use `createElement`. `onSend` returns an `ActionState`. For `done`, remove the draft and empty the field. For `failed` and `not-known`, keep the text and show `ActionResult`. Without `onSend`, there is no button and `onText` gets each text.
6. In `secret-field.tsx`, export `SecretField`, an `<input type="password" autocomplete="off">` without a draft key and without `Drafts`. Each field for a password, a token or a key uses it.
7. Do not delete drafts after a refusal of the token: `SignInScreen` is then alone on the page.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-57 NAV-47: a typed text is saved in 1 second and comes back` | `src/window/navigation/drafts.test.tsx` | Type `abc` into a `DraftField` with the key `message:w1`. After `clock.advance(1000)`, the local storage has `draft.message:w1` with `abc`. A new page with the same storage shows `abc`. |
| `NAV-58: a sent or deleted text has no copy` | same | Send with `done`, and in a second case delete the text and advance 1000 ms. The key is absent. After `failed`, the key has the text. |
| `NAV-59: a text that cannot be saved asks before the page closes` | same | With a storage whose `setItem` throws, a `beforeunload` event has `defaultPrevented` `true`, and the field shows "This text is not saved in the browser." |
| `NAV-60: a secret value is not in the storage` | same | Type `tok-7` into a `SecretField` and advance 2000 ms. No value of the local and the session storage contains `tok-7`. |
| `NAV-61: a draft is visible only after a new sign-in` | same | Type `abc` and cause a refusal of the token. The page does not contain `abc`. After a sign-in, a `DraftField` with the same key has `abc`. |

**Acceptance**

```sh
bun test src/window/navigation/drafts.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/window/` writes to the local storage only through `createClientStorage`.

### M4-S3-T08 Sort the work of a project into columns

- Size: medium
- Depends on: M4-S3-T04c, M4-S3-T05
- Implements: NAV-31, NAV-32
- Read: docs/specs/window/navigation.md section 4.6 with table 3
- Files: create `src/window/navigation/board.ts`; create `src/window/navigation/board-view.tsx`; create `src/window/navigation/board.test.tsx`
- Gives:
  - `Column` in `src/window/navigation/board.ts`: `type Column = "planned" | "working" | "needs-you" | "to-check" | "idle" | "done"`
  - `BoardCard` in `src/window/navigation/board.ts`: `type BoardCard = { id: string; task?: TaskObject; workspace?: Workspace; needsPerson: boolean; unseenResult: boolean }`
  - `boardCards` in `src/window/navigation/board.ts`: `boardCards(projectId: string, objects: StateObjects): BoardCard[]`
  - `columnOf` in `src/window/navigation/board.ts`: `columnOf(card: BoardCard): Column`
  - `BoardView` in `src/window/navigation/board-view.tsx`: `BoardView(props: { projectId: string }): ReactElement`
- Uses:
  - `TaskObject` in `src/shared/task-object.ts`: `type TaskObject = { id: string; taskId: string; projectId: string; name: string; status: "planned" | "started" | "done" | "dropped"; position: number; dependencies: string[]; reasons: string[]; workspaceId?: string; waits?: string; reported?: boolean; acceptedAt?: number }` (M4-S3-T04b)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `StateObjects` in `src/shared/api/state.ts`: `type StateObjects = Record<StateKind, { id: string }[]>` (M4-S1-T01)
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `hasUnseenResult` in `src/shared/inbox.ts`: `hasUnseenResult(mark: SeenMark | undefined): boolean` (M4-S3-T04)
  - `WaitCause` in `src/window/navigation/overview-page.tsx`: `WaitCause(props: { task: TaskObject }): ReactElement` (M4-S3-T04c)
  - `WorkspaceState` in `src/window/client-state/workspace-state.tsx`: `WorkspaceState(props: { workspace: Workspace; unseenResult?: boolean }): ReactElement` (M4-S2-T09)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `AGENT_STATES` in `src/shared/agent-status.ts`: `const AGENT_STATES: readonly ["starting", "working", "idle", "waiting", "signed-out", "limited", "failed", "exited", "unknown"]` (M2-S5-T13b)

**Goal.** The board shows each task and each agent of a project in exactly one column.

**Steps**
1. In `board.ts`, export `Column`, `BoardCard` and `boardCards`. It joins a task and the workspace of its field `workspaceId` into one card, and gives each other workspace of the project a card of its own. The field needsPerson is `true` if an `InboxEntry` has the workspace or the task in its lists.
2. Export `columnOf`. The first rule that applies decides. (1) `archivedAt`, or a task that is `done` or `dropped`: `done`. (2) A card whose field needsPerson is `true`: `needs-you`. (3) The shown state `unreachable`: `needs-you`. (4) A task that is `planned`: `planned`.
3. (5) `task.reported`, or `unseenResult`: `to-check`. (6) The shown state `creating`, the agent state `starting`, `working` or `unknown`, or a task that is `started`: `working`. (7) All others: `idle`.
4. In `board-view.tsx`, export `BoardView`. Each column is a `<section>` with the heading of table 3, the number of cards and a list.
5. A card shows the name, `WorkspaceState`, the status of the task and, in `planned`, `WaitCause`. The name is a link to the page of the agent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-31: each card is in exactly one column` | `src/window/navigation/board.test.tsx` | Make one project with a card for each combination of the four task statuses and no task, the agent states of `AGENT_STATES`, the seven shown states, an open entry or none, and an archived mark or none. Each identifier is one time on the drawn board. |
| `NAV-31: the rules decide a card that fits two columns` | same | A task with `reported` and an open entry is in "Needs you". The same with `archivedAt` is in "Done". |
| `NAV-32: an unreachable workspace is not idle` | same | A workspace without a task and with the shown state `unreachable` is in "Needs you". |
| `NAV-31: an unknown agent state is not idle` | same | A running workspace with the agent state `unknown` is in "Working" and shows "Agent state not known". |

**Acceptance**

```sh
bun test src/window/navigation/board.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `columnOf` is a pure function with one `return` for each rule.

### M4-S3-T08b Give a project its page

- Size: medium
- Depends on: M4-S3-T08, M4-S3-T07
- Implements: none
- Secondary: NAV-31, NAV-46
- Read: docs/specs/window/navigation.md section 4.1 table 1, row "Projects"; docs/specs/interfaces/server-interface.md tables 7 and 19
- Files: create `src/window/navigation/project-page.tsx`; create `src/window/navigation/projects-page.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/project-page.test.tsx`
- Gives:
  - `registerProjectView` in `src/window/navigation/project-page.tsx`: `registerProjectView(view: string, component: (props: { projectId: string }) => ReactNode): void`
  - `ProjectPage` in `src/window/navigation/project-page.tsx`: `ProjectPage(props: { id: string; view: string }): ReactElement`
  - `ProjectsPage` in `src/window/navigation/projects-page.tsx`: `ProjectsPage(): ReactElement`
- Uses:
  - `BoardView` in `src/window/navigation/board-view.tsx`: `BoardView(props: { projectId: string }): ReactElement` (M4-S3-T08)
  - `AbsentItemView` in `src/window/navigation/absent-item.tsx`: `AbsentItemView(props: { kind: "workspace" | "project" | "task" | "entry"; id: string }): ReactElement | null` (M4-S3-T05)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useObject` in `src/window/client-state/client-store.ts`: `useObject<T extends { id: string }>(kind: StateKind, id: string): T | undefined` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)

**Goal.** A person sees all projects, adds one, and opens the board and the issues of one project.

**Steps**
1. In `project-page.tsx`, export `ProjectPage` with one tab for each view: Board, Task graph, Issues, Comparison and Settings. Export `registerProjectView`. A view without a component shows "This view comes in a later version." An absent project shows `AbsentItemView`.
2. The view `board` is `BoardView`. The view `issues` reads `project.issues` with `useRead`, shows one page and the button "More" if `more` is `true`. "More" reads the next `page` and adds its issues.
3. Show the title and the body of an issue as characters, without a format and without a link in the text.
4. In `projects-page.tsx`, export `ProjectsPage`: each project with its name, its source and the link to its board, and the form "Add a project" with source, name, host, harness and network mode, which sends `project.add`. The field "Network mode" starts with `public`, and the option `allowlist` has the text "Safer. Only the names of a list can be reached."
5. `Shell` shows the two pages.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-31: the page of a project opens with its board` | `src/window/navigation/project-page.test.tsx` | `#/projects/p1` shows the six column headings of table 3. |
| `NAV-46: a failed read of the issues is not an empty list` | same | `answerError("project.issues", ...)` with the cause `C`. The view shows `C` and no text "No issues". |
| `NAV-46: an issue is shown as characters` | same | An issue with the title `<b>x</b>` gives this text on the page and no element `b`. With `more: true`, "More" sends `page` 2. |
| `NAV-46: a refused project keeps the form` | same | `answerError("project.add", ...)` with the cause `C`. The form shows `C`, and the source field has the typed text. |

**Acceptance**

```sh
bun test src/window/navigation/project-page.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] M4-S3-T10 and M4-S3-T11c register their views with `registerProjectView`.

### M4-S3-T09 Move a card on the board

- Size: small
- Depends on: M4-S3-T08b
- Implements: NAV-33, NAV-34
- Read: docs/specs/window/navigation.md section 4.6, the last two paragraphs
- Files: create `src/window/navigation/board-moves.ts`; change `src/window/navigation/board-view.tsx`; create `src/window/navigation/board-moves.test.tsx`
- Gives:
  - `moveCard` in `src/window/navigation/board-moves.ts`: `moveCard(card: BoardCard, to: Column): { kind: "do"; method: string; params: object; words: string } | { kind: "refuse"; cause: string }`
- Uses:
  - `BoardCard` in `src/window/navigation/board.ts`: `type BoardCard = { id: string; task?: TaskObject; workspace?: Workspace; needsPerson: boolean; unseenResult: boolean }` (M4-S3-T08)
  - `columnOf` in `src/window/navigation/board.ts`: `columnOf(card: BoardCard): Column` (M4-S3-T08)
  - `BoardView` in `src/window/navigation/board-view.tsx`: `BoardView(props: { projectId: string }): ReactElement` (M4-S3-T08)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `TaskObject` in `src/shared/task-object.ts`: `type TaskObject = { id: string; taskId: string; projectId: string; name: string; status: "planned" | "started" | "done" | "dropped"; position: number; dependencies: string[]; reasons: string[]; workspaceId?: string; waits?: string; reported?: boolean; acceptedAt?: number }` (M4-S3-T04b)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person starts, stops, archives or accepts through a card, and a move that is not possible tells its cause.

**Steps**
1. In `board-moves.ts`, export `moveCard`. To `working`: a stopped workspace gives `workspace.start` with the words "Starts". To `idle`: a running workspace without a task gives `workspace.stop` with "Stops". To `done`: a workspace without a task gives `workspace.archive` with "Goes to the archive"; a task whose column is `to-check` gives `task.accept` with its `taskId` and "Accepted".
2. Each other move gives `refuse` with a cause that names the card and the reason, for example "The task api is not complete. Only a task with a result can be accepted." The present column gives "The card is in this column."
3. In `board-view.tsx`, each card has the menu button "Move" with the six columns, and is `draggable`. The two ways use `moveCard`. A cause stays at the card until the person selects "Close".
4. A move changes no column by itself. During the call, the card shows the words of the move. After a failure, it shows `ActionResult`. The card stays until the state of the server changes it.
5. A task with `acceptedAt` and a status that is not `done` shows "Accepted. The orchestrator merges the work." The same text is there after a `task.accept` with success, until the state changes the status.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-33: a refused move shows the cause and changes nothing` | `src/window/navigation/board-moves.test.tsx` | Move the started task `api` to "Done". The card shows "The task api is not complete. Only a task with a result can be accepted.", `requests` is empty, and the card is in "Working". |
| `NAV-33: each pair of columns gives a call or a cause` | same | For one card in each column, with and without a task, and each target column, `moveCard` gives `do` or a `refuse` whose cause is not empty. |
| `NAV-34: an accepted task waits for the orchestrator` | same | Accept a task with `answer("task.accept", { status: "sent" })`. The card shows "Accepted. The orchestrator merges the work." and is not in "Done". When the state says `done`, the card is in "Done". |
| `NAV-33: the menu and the pointer do the same` | same | Move a card with the menu, and an equal card with the events `dragstart` and `drop`. The two entries of `requests` have the same method and parameters. |

**Acceptance**

```sh
bun test src/window/navigation/board-moves.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each move has a way without a drag.
- [ ] The board never moves a card before the state does.

**Common mistakes.** `task.accept` is a method of M5-S4. Until then the server answers `function-not-available`, and the card shows this error. The tests use `StandInServer`.

### M4-S3-T10 Draw the task graph and its list

- Size: medium
- Depends on: M4-S3-T08b
- Implements: NAV-35
- Read: docs/specs/window/navigation.md section 4.7
- Files: create `src/window/navigation/task-graph.ts`; create `src/window/navigation/task-graph-view.tsx`; create `src/window/navigation/task-graph.test.tsx`
- Gives:
  - `buildGraph` in `src/window/navigation/task-graph.ts`: `buildGraph(tasks: readonly TaskObject[]): { items: { task: TaskObject; layer: number }[]; dependencies: TaskLine[]; reports: TaskLine[]; longest: string[]; absent: TaskLine[] }`
  - `TaskGraphView` in `src/window/navigation/task-graph-view.tsx`: `TaskGraphView(props: { projectId: string }): ReactElement`
  - `TaskList` in `src/window/navigation/task-graph-view.tsx`: `TaskList(props: { projectId: string }): ReactElement`
- Uses:
  - `TaskObject` in `src/shared/task-object.ts`: `type TaskObject = { id: string; taskId: string; projectId: string; name: string; status: "planned" | "started" | "done" | "dropped"; position: number; dependencies: string[]; reasons: string[]; workspaceId?: string; waits?: string; reported?: boolean; acceptedAt?: number }` (M4-S3-T04b)
  - `registerProjectView` in `src/window/navigation/project-page.tsx`: `registerProjectView(view: string, component: (props: { projectId: string }) => ReactNode): void` (M4-S3-T08b)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person sees the tasks with their dependencies, the relations from a report, and the longest chain that is not complete.

**Steps**
1. In `task-graph.ts`, export `type TaskLine = { from: string; to: string }`, with values of `taskId`: `to` waits for `from`. Export `buildGraph`. `dependencies` comes from the field `dependencies`, `reports` from `reasons`. A relation to a task that is not in the state goes to `absent`.
2. The layer of an item is one more than the largest layer of its dependencies. A cycle, which a damaged record can cause, puts its items into one layer and does not hang.
3. `longest` is the longest chain of tasks that are neither `done` nor `dropped`. If two chains are equal, the one whose first identifier is smaller wins.
4. In `task-graph-view.tsx`, export `TaskGraphView`. It draws an SVG with `aria-hidden="true"`: a rectangle with name and status for each task, and a line with an arrow for each dependency. A report has a dashed line. The longest chain has a line of double width and the text "Longest chain".
5. Export `TaskList`: a `<ul>` with each task, its status, "Waits for: <names>" and "From the report of: <name>". An absent task has the text "a task that Mindhead does not know: <identifier>".
6. Register the view `graph` with `registerProjectView`. It shows the graph and the list. At 760 pixels or less, `matchMedia` hides the graph.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-35: the graph has each dependency one time` | `src/window/navigation/task-graph.test.tsx` | Ten tasks with 12 dependencies. `dependencies` has these 12 pairs, and the SVG has 12 lines with the attributes `data-from` and `data-to` of these pairs. |
| `NAV-35: the list has the same tasks and relations` | same | For each of the 12 pairs, the item of `to` has the name of `from` after "Waits for:". A task with a reason has "From the report of:" and its name. |
| `NAV-35: the longest chain has no completed task` | same | With a chain of four, of which the first two are `done`, and no other chain, `longest` has the last two in their sequence. |
| `NAV-35: a cycle and an absent task do not stop the view` | same | Two tasks that depend on each other and one on an unknown task give three rectangles, and the list has "a task that Mindhead does not know: t9". |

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
- Depends on: M4-S3-T08b
- Implements: NAV-44
- Read: docs/specs/window/navigation.md section 4.10; docs/specs/controller/projects.md section 4.2 table 1 and section 4.4 table 2
- Files: create `src/window/navigation/setting-places.ts`; create `src/window/navigation/settings-page.tsx`; create `src/window/navigation/view-preferences.ts`; change `src/window/app.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/settings-page.test.tsx`
- Gives:
  - `SettingPlace` in `src/window/navigation/setting-places.ts`: `type SettingPlace = { setting: string; level: "mindhead" | "project" | "agent" | "window"; address: string; method: string | null }`
  - `SETTING_PLACES` in `src/window/navigation/setting-places.ts`: `const SETTING_PLACES: SettingPlace[]`
  - `SETTINGS_PARTS` in `src/window/navigation/setting-places.ts`: `const SETTINGS_PARTS: readonly { part: string; name: string }[]`
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void`
  - `SettingsPage` in `src/window/navigation/settings-page.tsx`: `SettingsPage(props: { part: string }): ReactElement`
  - `setPreferenceStorage` in `src/window/navigation/view-preferences.ts`: `setPreferenceStorage(storage: ClientStorage): void`
  - `readPreference` in `src/window/navigation/view-preferences.ts`: `readPreference<T>(name: string, schema: ZodType<T>, start: T): T`
  - `writePreference` in `src/window/navigation/view-preferences.ts`: `writePreference(name: string, value: unknown): void`
- Uses:
  - `createClientStorage` in `src/shared/client-storage.ts`: `createClientStorage(backend: StorageBackend): ClientStorage` (M0-S3-T14)
  - `ClientStorage` in `src/shared/client-storage.ts`: `interface ClientStorage { setViewPreference(name: string, value: string): void; viewPreference(name: string): Found<string>; setUnsentText(field: string, text: string): void; unsentText(field: string): Found<string>; removeUnsentText(field: string): void; clear(): void }` (M4-S3-T07)
  - `App` in `src/window/app.tsx`: `App(props: { env: WindowEnvironment; code: string | null }): ReactElement` (M4-S2-T03)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `DEFAULT_GLOBAL_SETTINGS` in `src/shared/global-settings.ts`: `const DEFAULT_GLOBAL_SETTINGS: GlobalSettings` (M1-S5-T11)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)

**Goal.** Each setting has exactly one place for each level, and the settings page has its parts.

**Steps**
1. In `setting-places.ts`, export `SETTING_PLACES`. It has each row of table 2 of Projects at the level `mindhead` with `setting.put`, each row of table 1 at `project` with `project.update`, and `theme` and `width` at `window` with `null`. The level `agent` has host, harness, model, nested engine, network mode, allowlist and the three limits, with `#/new` and `workspace.create`.
2. Export `SETTINGS_PARTS`: `window`, `mindhead`, `hosts`, `logins`, `secrets`, `harnesses`, `models`, `skills`, `templates`, `schedules` and `notifications`, each with its name for the person.
3. In `settings-page.tsx`, export `SettingsPage`, a list of links to the parts and one part, and `registerSettingsPart`. A part without a component shows "This part comes in a later version."
4. In `view-preferences.ts`, export the three functions. A value is JSON text below the key `view.<name>` of `ClientStorage`. A value that the schema refuses gives `start`. `app.tsx` calls `setPreferenceStorage` with `createClientStorage(env.local)` before the first render. Without a storage, `readPreference` gives `start`.
5. Register the part `window` in `settings-page.tsx`: the theme (`dark`, `light` or `system`, start `system`) and the width (`normal` or `wide`, start `normal`). `app.tsx` puts them into `data-theme` and `data-width` of `document.documentElement`.
6. `Shell` shows `SettingsPage` for the page `settings`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-44: each setting has one place at each level` | `src/window/navigation/settings-page.test.tsx` | Each setting of the first column of tables 1 and 2 of `docs/specs/controller/projects.md` is one time in `SETTING_PLACES`, at the level `project` or `mindhead`. No pair of setting and level is there two times. |
| `NAV-44: a part without contents tells it` | same | Each part of `SETTINGS_PARTS` except `window` shows "This part comes in a later version." |
| `NAV-44: a view preference stays and a bad one has no effect` | same | Select `dark`. The storage has `view.theme` with `"dark"`, and `data-theme` is `dark` after a new page. With the stored text `{{`, the page has `system`. |

**Acceptance**

```sh
bun test src/window/navigation/settings-page.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `SETTING_PLACES` is the only list of settings in the window.

### M4-S3-T11b Change a global setting through the server

- Size: small
- Depends on: M4-S3-T11
- Implements: none
- Secondary: NAV-44
- Read: docs/specs/controller/projects.md section 4.4 table 2 and section 5 "Global settings"
- Files: create `src/controller/settings/calls.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/settings/calls.test.ts`
- Gives:
  - `settingHandlers` in `src/controller/settings/calls.ts`: `settingHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `DEFAULT_GLOBAL_SETTINGS` in `src/shared/global-settings.ts`: `const DEFAULT_GLOBAL_SETTINGS: GlobalSettings` (M1-S5-T11)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `Controller.settings` in `src/controller/components/start-controller.ts`: `settings: SettingsFile` (M1-S5-T12c)
  - `SettingsFile` in `src/controller/settings/settings-file.ts`: `interface SettingsFile { state(): SettingsState; set(caller: ActionCaller, setting: string, value: unknown): Promise<Outcome<true, "person_only" | "settings_not_correct" | "not_permitted" | "not_writable">>; close(): void }` (M1-S5-T12b)
  - `SettingsState` in `src/controller/settings/settings-file.ts`: `type SettingsState = { settings: GlobalSettings; errors: SettingError[]; unknownNames: string[]; mayMakeWorkspace: Outcome<true, "settings_not_correct"> }` (M1-S5-T12)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string } | { kind: "orchestrator"; workspaceId: string } | { kind: "automatic"; name: string }` (M3-S11-T11)

**Goal.** `setting.put` changes one global setting, and the state has each setting with its default.

**Steps**
1. The field `settings` of `Controller` is the one `SettingsFile` of the controller, and all writes go through it.
2. In `calls.ts`, export `settingHandlers` with `setting.put`. It calls `controller.settings.set` with `{ kind: "person" }`, the name and the value, and adds it to `productHandlers`. `not_permitted` gives `parameter-not-valid` with the cause, `settings_not_correct` gives `settings-not-valid`, and `not_writable` gives `file-not-writable`.
3. In `state.ts`, the reader of the kind `setting` gives one object for each row of table 2: `{ id: <name>, value, default, cause? }`. `value` comes from `controller.settings.state().settings`, and `cause` from the entry of its `errors` for this setting.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-44: setting.put stores a value and refuses an unknown name` | `src/controller/settings/calls.test.ts` | `setting.put` with `keptTextDays` and 30 gives 200, and the object `keptTextDays` of `state` has the `value` 30. The name `alow` and the value 3651 give 400 and `parameter-not-valid`. |
| `NAV-44: a fault in the file is in the state` | same | Start a controller with `startTestController` on a directory of the test, stop it, write `{"keptTextDays": 9999}` into `controllerFiles(directories).globalSettings`, and start it again. The reader of `setting` gives the object `keptTextDays` with the `value` 90 and a `cause` that contains `3650`. |

**Acceptance**

```sh
bun test src/controller/settings/calls.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code writes the settings file except through `controller.settings`.

### M4-S3-T11c Change the settings in the window

- Size: medium
- Depends on: M4-S3-T11b
- Implements: NAV-44
- Read: docs/specs/controller/projects.md section 4.2 table 1 and section 4.4 table 2
- Files: create `src/window/navigation/global-settings.tsx`; create `src/window/navigation/project-settings.tsx`; change `src/window/app.tsx`; create `src/window/navigation/project-settings.test.tsx`
- Gives:
  - `GlobalSettingsForm` in `src/window/navigation/global-settings.tsx`: `GlobalSettingsForm(): ReactElement`
  - `ProjectSettings` in `src/window/navigation/project-settings.tsx`: `ProjectSettings(props: { projectId: string }): ReactElement`
- Uses:
  - `registerProjectView` in `src/window/navigation/project-page.tsx`: `registerProjectView(view: string, component: (props: { projectId: string }) => ReactNode): void` (M4-S3-T08b)
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void` (M4-S3-T11)
  - `SETTING_PLACES` in `src/window/navigation/setting-places.ts`: `const SETTING_PLACES: SettingPlace[]` (M4-S3-T11)
  - `SETTINGS_PARTS` in `src/window/navigation/setting-places.ts`: `const SETTINGS_PARTS: readonly { part: string; name: string }[]` (M4-S3-T11)
  - `PROJECT_SETTINGS` in `src/shared/project-settings.ts`: `const PROJECT_SETTINGS: readonly ProjectSetting[]` (M1-S5-T05)
  - `SettingsPage` in `src/window/navigation/settings-page.tsx`: `SettingsPage(props: { part: string }): ReactElement` (M4-S3-T11)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person changes each global setting and each setting of a project at one place, and an incorrect value tells its cause.

**Steps**
1. In `global-settings.tsx`, export `GlobalSettingsForm` and register it for the part `mindhead`. It has one field for each row of level `mindhead` in `SETTING_PLACES`, with the attribute `data-setting="mindhead:<name>"`, the stored value, the default and "Save". A list has one name in each line. `app.tsx` imports the two new files.
2. "Save" sends one `setting.put` for this setting. A refusal shows its cause at the field and keeps the typed value. The stored value is adjacent to it. A `cause` of the state is shown at its field.
3. In `project-settings.tsx`, export `ProjectSettings` and register it for the view `settings` with `registerProjectView`. It has one field for each row of level `project` in `SETTING_PLACES`, with `data-setting="project:<name>"`. The permitted texts come from `PROJECT_SETTINGS`.
4. The names of the fields of `Project` are those of table 16 of Server interface: the default host, the harness, the model, the nested engine, the network mode, the allowlist and the limits are in `defaults`.
5. "Save" sends `project.update` with a `patch` that has only the changed fields. A changed value in `defaults` sends the full object `defaults`. A value that the state does not have shows "not known".
6. A refusal shows its cause below "Save" and keeps each typed value.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-44: only the place of a setting has a field for it` | `src/window/navigation/project-settings.test.tsx` | Draw the view `settings` of one project and each part of `SETTINGS_PARTS`. The values of `data-setting` are the rows of `SETTING_PLACES` of the levels `project`, `mindhead` and `window`, each one time. |
| `NAV-44: a save sends only the changed field` | same | Change the test command to `bun test`. `requests` has one `project.update` with the `patch` `{ "testCommand": "bun test" }`. |
| `NAV-44: a value that is absent shows not known` | same | A project without `imageDigest` and `testCommand` shows "not known" at the test command. |
| `NAV-44: a refused value stays in its field with the cause` | same | Type 9999 for `keptTextDays`. `setting.put` answers `parameter-not-valid` with the cause `C`. The field has 9999, and `C` and the stored 90 are adjacent to it. |

**Acceptance**

```sh
bun test src/window/navigation/project-settings.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A page never sends a field that the person did not change.

### M4-S3-T12 Manage hosts, logins and secrets

- Size: medium
- Depends on: M4-S3-T11c
- Implements: none
- Secondary: NAV-44, NAV-46
- Read: docs/specs/interfaces/server-interface.md section 4, tables 6 and 18; docs/specs/hosts/hosts.md section 4.1
- Files: create `src/window/navigation/host-settings.tsx`; change `src/window/app.tsx`; create `src/window/navigation/host-settings.test.tsx`
- Gives:
  - `HostSettings` in `src/window/navigation/host-settings.tsx`: `HostSettings(): ReactElement`
- Uses:
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16` (M3-S1-T10)
  - `HostStateView` in `src/window/client-state/workspace-state.tsx`: `HostStateView(props: { host: Host }): ReactElement` (M4-S2-T09)
  - `EffectDialog` in `src/window/navigation/agent-actions.tsx`: `EffectDialog(props: { title: string; method: string; params: object; confirm: string; onClose(): void }): ReactElement` (M4-S3-T03b)
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void` (M4-S3-T11)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person adds, examines, changes and removes hosts at one place. The logins and the secrets follow in T12b.

**Steps**
1. In `host-settings.tsx`, export `HostSettings` and register it for the part `hosts`. `app.tsx` imports the file. It lists each host with `HostStateView` and each field of `HostFacts`. An absent fact shows "not known".
2. The form "Add a host" has target, name, port, identity file, engine and the check mark "Account logins can go to this host". It sends `host.add` and shows the new host when the state has it.
3. Each host has "Examine" (`host.probe`, which shows each check with its result and cause), "Save" (`host.update` with the changed values), and "Remove" with an `EffectDialog` for `host.remove`.
4. "This host does not come back" opens an `EffectDialog` for `host.lost`. The local host has no "Remove" and no "This host does not come back".
5. For a host whose `cause` says that the login was refused, show the command `mindhead host login <name>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-46: an unknown host fact is not shown as a fact` | `src/window/navigation/host-settings.test.tsx` | A host without `facts` shows "not known" for each fact, and the row of the facts contains no digit. |
| `NAV-44: a host is lost only after its effect` | same | "This host does not come back" sends `effect.get` with `host.lost`. `requests` has no `host.lost` before the check mark and the confirm button, and one with `loss: true` after them. |
| `NAV-44: an examination shows each check` | same | `host.probe` answers three checks with `ok`, `fail` and the cause `C`, and `not known`. The page has the three labels and `C`. |

**Acceptance**

```sh
bun test src/window/navigation/host-settings.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No control changes a host without a call of the server, and each failure shows its cause at its control.

### M4-S3-T12b Manage logins and secrets

- Size: small
- Depends on: M4-S3-T12
- Implements: none
- Secondary: NAV-44, NAV-60
- Read: docs/specs/interfaces/server-interface.md section 4, tables 13 and 25; docs/specs/interfaces/server-interface.md table 16, row "Login"
- Files: create `src/window/navigation/login-settings.tsx`; create `src/window/navigation/secret-settings.tsx`; change `src/window/app.tsx`; create `src/window/navigation/account-settings.test.tsx`
- Gives:
  - `LoginSettings` in `src/window/navigation/login-settings.tsx`: `LoginSettings(): ReactElement`
  - `SecretSettings` in `src/window/navigation/secret-settings.tsx`: `SecretSettings(): ReactElement`
- Uses:
  - `SecretField` in `src/window/navigation/secret-field.tsx`: `SecretField(props: { label: string; value: string; onValue(value: string): void }): ReactElement` (M4-S3-T07)
  - `registerSettingsPart` in `src/window/navigation/settings-page.tsx`: `registerSettingsPart(part: string, component: () => ReactNode): void` (M4-S3-T11)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person sees the logins and stores tokens and secrets in the window, and no value stays in the browser.

**Steps**
1. In `login-settings.tsx`, export `LoginSettings` for the part `logins`. It lists each login with name, account, end time, projects, the workspaces of `copies` and `problem`. It has "Renew" (`login.renew`), "Sign out" (`login.out`, after a question that names the workspaces with a copy) and the projects (`login.update`).
2. Add two forms with a `SecretField`: "Token or key of a provider" sends `login.token`, "Token of a git host" sends `git.login`. For a sign-in that needs a terminal, show the command `mindhead login <provider>`.
3. In `secret-settings.tsx`, export `SecretSettings` for the part `secrets`. It lists name, range (a project or "all projects") and change time, and never a value. The form sends `secret.set` with a `SecretField`. "Delete" sends `secret.delete` and shows the workspaces with the old value.
4. After a success, each `SecretField` is empty. After a failure, it keeps its value. `app.tsx` imports the two files.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-44: hosts, logins and secrets have one place` | `src/window/navigation/account-settings.test.tsx` | Each of `host.add`, `host.update`, `host.remove`, `host.lost`, `login.renew`, `login.out`, `login.update`, `login.token`, `git.login`, `secret.set` and `secret.delete` is a text in exactly one file of `src/window/`, without the test files. |
| `NAV-60: a token, a key and a secret are not in the storage` | same | Type `v-1`, `v-2` and `v-3` into the three secret fields, save each and advance 2000 ms. No value of the local and session storage and no address contains one of them. |
| `NAV-60: a secret field is empty after a save` | same | After a success of `secret.set`, the field has no value. After `answerError("secret.set", ...)`, it has `v-3`. |

**Acceptance**

```sh
bun test src/window/navigation/account-settings.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each field for a secret value is a `SecretField`.

### M4-S3-T13 Start a new agent in the window

- Size: medium
- Depends on: M4-S3-T12b
- Implements: NAV-45
- Secondary: NAV-47
- Read: docs/specs/window/navigation.md section 4.10; docs/specs/controller/projects.md section 4.2, the paragraphs after table 1
- Files: create `src/window/navigation/agent-values.ts`; create `src/window/navigation/new-agent-page.tsx`; change `src/window/navigation/shell.tsx`; create `src/window/navigation/new-agent-page.test.tsx`; create `tests/browser/drafts.test.ts`
- Gives:
  - `AgentValues` in `src/window/navigation/agent-values.ts`: `type AgentValues = { host: string; harness: string; model?: string; nested: boolean; mode: "open" | "public" | "allowlist"; allow: string[]; memoryMb?: number; cpus?: number; pids?: number }`
  - `agentValues` in `src/window/navigation/agent-values.ts`: `agentValues(own: Partial<AgentValues>, project: Project): { [K in keyof AgentValues]-?: { value: AgentValues[K]; level: "agent" | "project" | "mindhead" } }`
  - `NewAgentPage` in `src/window/navigation/new-agent-page.tsx`: `NewAgentPage(props: { item: Record<string, string> }): ReactElement`
- Uses:
  - `PROJECT_SETTINGS` in `src/shared/project-settings.ts`: `const PROJECT_SETTINGS: readonly ProjectSetting[]` (M1-S5-T05)
  - `DraftField` in `src/window/navigation/drafts.ts`: `DraftField(props: { draftKey: string; label: string; onSend?: (text: string) => Promise<ActionState>; send?: string; onText?: (text: string) => void }): ReactElement` (M4-S3-T07)
  - `SETTING_PLACES` in `src/window/navigation/setting-places.ts`: `const SETTING_PLACES: SettingPlace[]` (M4-S3-T11)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `ReadView` in `src/window/client-state/use-read.tsx`: `ReadView<T>(props: { read: { state: ReadState<T>; again(): void }; children: (value: T) => ReactNode }): ReactElement` (M4-S3-T06)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** A person starts an agent with a task prompt and sees for each value which level gives it.

**Steps**
1. In `agent-values.ts`, export `AgentValues` and `agentValues`. The level is `agent` if `own` has the value. It is `mindhead` if the value in `defaults` of the project is absent or equals the default of `PROJECT_SETTINGS`. Else it is `project`.
2. In `new-agent-page.tsx`, export `NewAgentPage` for `#/new`. It has the project, a `DraftField` without `onSend` and with the key `new-agent:<project>` for the task prompt, the name, the base branch (`project.branches` with `useRead`), and the part "Values" with a field for each value. A model without a value shows "the harness selects".
3. Adjacent to each value, show "from this agent", "from the project" with a link to the address in `SETTING_PLACES`, or "from Mindhead". The button "Use the project value" removes the own value.
4. "Start" sends `workspace.create` with the project, the prompt and only the values of the level `agent`. After success, delete the draft and open the page of the new agent with `go`. A failure shows its cause below "Start", and at the field `name` if `details.name` is `name`.
5. With the item `removed`, send `workspace.fromRemoval` with `removedId` and without the project and the base. With `issue`, send `workspace.fromIssue` with `number`, without the prompt.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-45: each value shows its level` | `src/window/navigation/new-agent-page.test.tsx` | For each value of `AgentValues`, test an own value, a value only in the project, and the default. The text at the field is "from this agent", "from the project" and "from Mindhead". |
| `NAV-45: a value of the project is not sent` | same | Set the memory to 4096 and start. The parameters of `workspace.create` are exactly `projectId`, `prompt` and `limits` with `memoryMb` 4096. |
| `NAV-45: an own value can go back to the project` | same | Select "Use the project value". The field has 2048 of the project and the text "from the project". |
| `NAV-45: a failed start keeps the prompt` | same | `answerError("workspace.create", ...)` with the cause `C` and `details.name` `name`. The prompt field has its text, and `C` is at the field "Name". |
| `NAV-45: an agent on saved work names the removed workspace` | same | With `removed=w9`, "Start" sends one `workspace.fromRemoval` with `removedId` `w9` and the prompt. |
| `NAV-47: a text survives the end of the page` | `tests/browser/drafts.test.ts` | Type `abc` as the task prompt. After 1 second, end the page with the protocol command `Page.crash` and open a new page of the same browser on `#/new` with a new sign-in. The prompt field has `abc`. |

**Acceptance**

```sh
bun test src/window/navigation/new-agent-page.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/drafts.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `agentValues` is pure and covers each value that a workspace keeps from its start.

### M4-S3-T14 Fit each width and touch screens

- Size: medium
- Depends on: M4-S3-T02, M4-S3-T09, M4-S3-T10, M4-S3-T13
- Implements: NAV-7
- Read: docs/specs/window/navigation.md section 4.12 with table 5
- Files: create `src/window/navigation/layout.css`; change `src/window/navigation/shell.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/window/navigation/agents-page.tsx`; change `scripts/build-window.ts`; create `tests/browser/widths.test.ts`
- Gives: none
- Uses:
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement` (M4-S3-T03)
  - `AgentsPage` in `src/window/navigation/agents-page.tsx`: `AgentsPage(props: { filter: Record<string, string>; onSort?: () => void }): ReactElement` (M4-S3-T02)
  - `PAGES` in `src/window/navigation/addresses.ts`: `const PAGES: readonly string[]` (M4-S3-T01)
  - `AGENT_VIEWS` in `src/window/navigation/agent-views.ts`: `const AGENT_VIEWS: readonly { view: string; name: string; needsRunning: boolean; orchestratorOnly: boolean }[]` (M4-S3-T03)
  - `readPreference` in `src/window/navigation/view-preferences.ts`: `readPreference<T>(name: string, schema: ZodType<T>, start: T): T` (M4-S3-T11)
  - `writePreference` in `src/window/navigation/view-preferences.ts`: `writePreference(name: string, value: unknown): void` (M4-S3-T11)
  - `buildWindow` in `scripts/build-window.ts`: `buildWindow(directory: string): Promise<Outcome<{ files: string[] }, "build_failed">>` (M4-S2-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `BrowserOptions` in `src/testing/browser-target.ts`: `type BrowserOptions = { width?: number; height?: number; touch?: boolean; theme?: "dark" | "light"; language?: string; path?: string; signedIn?: boolean; parts?: Partial<ServerParts> }` (M4-S2-T02)

**Goal.** Each page and view can be reached at each width of table 5. The touch keys follow in T14b.

**Steps**
1. In `layout.css`, use the media queries `(max-width: 760px)` and `(max-width: 1099px)`. `build-window.ts` adds the text of this file to the end of `window.css` in the output.
2. At 760 pixels or less, the navigation is a bar at the bottom with Overview, Inbox, Agents and "More", which opens a list with all other sections. The short list is in "More". From 761 to 1099, each link shows its sign without text and has its name in `aria-label`.
3. At 1100 pixels or more, `AgentPage` has the check box "Conversation adjacent", which `writePreference` keeps with the name `adjacent`. With it, the view `chat` is adjacent to the selected view.
4. At 760 pixels or less, the Agents page shows each row as a card, with the name of the column adjacent to each value. The tabs of an agent scroll sideways in their own area.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-7: each page and view can be reached at each width` | `tests/browser/widths.test.ts` | At 320, 760, 761, 1099 and 1100 pixels, go by clicks to the six sections, to the page of one agent and to each of its views. Each clicked element is inside the area of the window, and `location.hash` is its address. |
| `NAV-7: the layout changes at the limits of table 5` | same | At 760, the lower side of `<nav>` is at the lower side of the window. At 761, it is not, and the links have `innerText` `""`. At 1100 with the check box on, the view `chat` and the view `changes` are visible at the same time. |
| `NAV-7: no page is wider than the window` | same | At 320 pixels, `document.documentElement.scrollWidth` is 320 on each of the six sections. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/widths.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The three limits of table 5 are in `layout.css` only, and in no other file.
- [ ] No page has a fixed width.

### M4-S3-T14b Give a touch screen the terminal keys

- Size: small
- Depends on: M4-S3-T14
- Implements: NAV-49
- Read: docs/specs/window/navigation.md section 4.12, last paragraph, and section 5 "Touch screens"
- Files: create `src/window/navigation/touch-keys.tsx`; change `src/window/navigation/agent-page.tsx`; create `src/window/navigation/touch-keys.test.tsx`; create `tests/browser/touch-keys.test.ts`
- Gives:
  - `TouchKeys` in `src/window/navigation/touch-keys.tsx`: `TouchKeys(props: { disabled: boolean; applicationCursor?: boolean; onBytes(bytes: Uint8Array): void }): ReactElement`
- Uses:
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement` (M4-S3-T03)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `BrowserOptions` in `src/testing/browser-target.ts`: `type BrowserOptions = { width?: number; height?: number; touch?: boolean; theme?: "dark" | "light"; language?: string; path?: string; signedIn?: boolean; parts?: Partial<ServerParts> }` (M4-S2-T02)

**Goal.** A touch screen has the eight keys that a terminal needs.

**Steps**
1. In `touch-keys.tsx`, export `TouchKeys` with eight buttons and these bytes: Escape `1b`, Tab `09`, Ctrl+C `03`, Up `1b 5b 41`, Down `1b 5b 42`, Right `1b 5b 43`, Left `1b 5b 44` and Enter `0d`.
2. With `applicationCursor: true`, the four arrows send `1b 4f` in the place of `1b 5b`.
3. The buttons do not take the focus from the terminal: `onPointerDown` calls `preventDefault`.
4. `AgentPage` shows `TouchKeys` below the views `terminal` and `shell` with `disabled` until M4-S5 connects them. CSS shows them only for `(pointer: coarse)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-49: each control gives its bytes` | `src/window/navigation/touch-keys.test.tsx` | Press each button. `onBytes` gets the eight values of step 1, and with `applicationCursor` the four arrows of step 2. With `disabled`, it gets nothing. |
| `NAV-49: a touch screen shows the keys` | `tests/browser/touch-keys.test.ts` | With `touch: true`, the view `terminal` of a running agent shows eight buttons with a width above 0. Without it, their width is 0. |

**Acceptance**

```sh
bun test src/window/navigation/touch-keys.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/touch-keys.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The bytes are in one table of `touch-keys.tsx`.

### M4-S3-T15 Demonstrate the pages

- Size: small
- Depends on: M4-S3-T14b
- Implements: none
- Secondary: NAV-39, NAV-40
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m4-s3.ts`; create `tests/browser/reload.test.ts`
- Gives: none
- Uses:
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `findBrowser` in `src/testing/browser.ts`: `findBrowser(env: Record<string, string | undefined>, exists: (path: string) => boolean): Outcome<{ program: string } | { address: string }, "no_browser">` (M4-S2-T02)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `createWorkspaceRecord` in `src/controller/data-model/create.ts`: `createWorkspaceRecord(store: Store, ids: IdSource, record: unknown): Promise<Outcome<WorkspaceRecord, StoreRefusal | "host_absent" | "project_absent" | "no_free_identifier">>` (M0-S3-T03)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)
  - `ProjectService.add` in `src/controller/projects/project-service.ts`: `add(caller: ActionCaller, input: { source: string; name?: string; mainBranch?: string; settings?: Record<string, unknown> }, signal?: AbortSignal): Promise<Outcome<StoredProject, AddRefusal | "not_permitted">>` (M1-S5-T05b)
  - `removalKind` in `src/shared/records/runs.ts`: `const removalKind: RecordKind<RemovalRecord>` (M0-S3-T05)
  - `RemovalRecord` in `src/shared/records/runs.ts`: `type RemovalRecord // zod: id, name, projectId, hostId, state, mirror: string; at: number; by: RecordActor; why?, taskId?, saved?, confirmedLoss?: string; omitted: OmittedItem[]; lossConfirmed, hostLost: boolean; report?: SnapshotReport` (M3-S11-T11)
  - `Store.put` in `src/controller/store/store.ts`: `put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>` (M0-S2-T01b)

**Goal.** One script walks through the pages of a real server and keeps a picture of each one.

**Steps**
1. In `demo-m4-s3.ts`, make a temporary `MINDHEAD_HOME`. Open it with `startController`. Add a project from `makeGitRepository` with `controller.projects.add({ kind: "person" }, { source })`, three workspaces on `local` with `createWorkspaceRecord`, and one record of `removalKind`. Stop it, start `dist/mindhead serve --port 0` and sign in with a headless browser of `findBrowser`.
2. Step 1 opens the six sections and prints their headings. Step 2 filters the Agents page by state and prints the rows and the address. Step 3 loads the page again and prints the same address and rows.
3. Step 4 opens the address of the removed workspace and prints who removed it. Step 5 types a task prompt in `#/new`, loads the page again and prints the text. Step 6 changes `keptTextDays` to 30 in the window and prints the global settings file.
4. With `--pictures <directory>`, write a picture of each section at 1280 and 400 pixels there.
5. Print `STEP <n> OK: <text>` for each step and `M4-S3 DEMO PASSED` as the last line. Exit with 1 at the first step that fails, and remove the processes and the directory in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-39 NAV-40: a reload shows the same page, view and item` | `tests/browser/reload.test.ts` | Open `#/agents/<id>/files?file=src%2Fa.ts` and load the page again. `location.hash` is the same, and the selected tab is "Files". |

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
