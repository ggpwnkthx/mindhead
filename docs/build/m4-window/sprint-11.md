# M4-S11 Accessibility

Milestone: M4 window
Sprint: M4-S11
Depends on: M4-S10
Requirements: ACC 1-31, 37-50, 53-57
Specifications: docs/specs/quality/accessibility.md
Tasks: 23
New dependencies: axe-core (the automatic accessibility checker, table of conventions.md section 2)

## Goal

A person uses the whole window with the keyboard alone, and a screen reader gets the name, the role and the state of each control.
Browser tests examine each page in each theme and do the tasks of table 2 of Accessibility.
The exit demonstration of M4 exists.

## Prerequisites

Rootless Podman and a Chromium browser are on the machine.
The `grep` commands show that the main names of earlier sprints exist.

```sh
bun run check
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
grep -c "WINDOW_COMMANDS" src/window/navigation/commands.tsx
grep -c "PAGES" src/window/navigation/addresses.ts
grep -c "AGENT_VIEWS" src/window/navigation/agent-views.ts
grep -c "announce" src/window/accessibility/announcer.tsx
grep -c "SignView" src/window/client-state/sign.tsx
grep -c "Dialog" src/window/navigation/dialog.tsx
grep -c "readPreference" src/window/navigation/view-preferences.ts
```

Expected: the first two commands exit with 0; each `grep` prints a count above 0.

## Deliveries

- D1: Each page passes the automatic checker in each theme, and a fault that the test adds makes the check fail (M4-S11-T01, M4-S11-T14).
- D2: A person can use each function with the keyboard alone, with a visible focus that never gets lost (M4-S11-T02, M4-S11-T03, M4-S11-T04, M4-S11-T05, M4-S11-T05b, M4-S11-T06, M4-S11-T06b, M4-S11-T07, M4-S11-T07b).
- D3: Each control has a name, a role and a state, each status has a word or a shape, and changes are announced by table 1 (M4-S11-T08, M4-S11-T08b, M4-S11-T09, M4-S11-T10).
- D4: Text size, contrast, motion, touch targets and narrow tables obey their limits (M4-S11-T11, M4-S11-T11b, M4-S11-T12, M4-S11-T12b, M4-S11-T13, M4-S11-T13b).
- D5: The keyboard tasks of table 2 run in `bun run test:browser` (M4-S11-T14).
- D6: `sh scripts/demo/m4.sh` passes, and the records of the examinations have a form that a check reads (M4-S11-T15, M4-S11-T15b).

## Tasks

### M4-S11-T01 Examine each page with the checker

- Size: medium
- Depends on: none
- Implements: ACC-47
- Read: docs/specs/quality/accessibility.md sections 4.1 "The accessibility target" and 4.9 "The tests"
- Files: create `src/testing/window-pages.ts`; create `src/testing/check-accessibility.ts`; create `src/testing/known-faults.ts`; change `package.json`; change `bun.lock`; create `tests/browser/accessibility-pages.test.ts`
- Gives:
  - `WindowPage` in `src/testing/window-pages.ts`: `type WindowPage = { name: string; address: string; open?: (page: Page) => Promise<void> }`
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]`
  - `fullState` in `src/testing/window-pages.ts`: `fullState(): StateObjects`
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget`
  - `Fault` in `src/testing/check-accessibility.ts`: `type Fault = { rule: string; selector: string; text: string }`
  - `checkPage` in `src/testing/check-accessibility.ts`: `checkPage(page: Page): Promise<Outcome<Fault[], "checker_failed">>`
  - `KNOWN_FAULTS` in `src/testing/known-faults.ts`: `const KNOWN_FAULTS: readonly { page: string; rule: string; selector: string }[]`
- Uses:
  - `PAGES` in `src/window/navigation/addresses.ts`: `const PAGES: readonly string[]` (M4-S3-T01)
  - `AGENT_VIEWS` in `src/window/navigation/agent-views.ts`: `const AGENT_VIEWS: { view: string; name: string; needsRunning: boolean; orchestratorOnly: boolean }[]` (M4-S3-T03)
  - `StateObjects` in `src/shared/api/state.ts`: `type StateObjects = { [K in StateKind]: StateObjectOf<K>[] }` (M4-S1-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)

**Goal.** One browser test opens each page and each view in the dark and the light theme, and finds each fault that a program can find.

**Steps**
1. Run `bun add --exact --dev axe-core`.
2. In `window-pages.ts`, export `fullState`: two projects, one agent for each row of tables 1 and 2 of Client state, one Inbox entry for each group, and one task of each state. `fullTarget` answers each read of the window with fictional data: a diff, a test run with failures, a conversation of 20 events and one search hit.
3. Export `windowPages`. It makes one address for each entry of `PAGES` and of `AGENT_VIEWS`, plus the sign-in page, the quick search, the dialog of a removal and one open Inbox entry. `open` does the presses that such a part needs. An entry without an address throws a `Bug`, so that a later sprint cannot forget its page.
4. In `check-accessibility.ts`, export `checkPage`. It puts the text of the package into the page and runs the rules with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`. A check that did not run is `checker_failed` or `unknown`, and never an empty list. Print each result "incomplete".
5. In `known-faults.ts`, export `KNOWN_FAULTS`. In the test, open each page with `BrowserTarget` in each theme at 1280 by 800 pixels, wait for its `h1`, and compare the faults with the list.
6. Run the test one time, and put each fault that it finds into `KNOWN_FAULTS`. Correct no window file in this card. The cards M4-S11-T02 to M4-S11-T13b remove the entries that they correct, and M4-S11-T14 makes the list empty.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-47: each page has only the known faults` | `tests/browser/accessibility-pages.test.ts` | For each entry of `windowPages` and each theme, the faults of `checkPage` are exactly the entries of `KNOWN_FAULTS` for this page. An entry without a fault also fails. |
| `ACC-47: a removed name and a low contrast each fail the check` | same | The test removes the name of one button, and then sets one text color to a contrast of 2:1. Each change gives a fault with the rule `button-name` and `color-contrast`. |
| `ACC-47: a checker that does not run is not a pass` | same | With a page that closes during the check, the result of `checkPage` is not `success`. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-pages.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No rule of the checker is off, and no element is outside the check except the frame of the preview.
- [ ] `windowPages` has no list of addresses beside `PAGES` and `AGENT_VIEWS`, except the four named additions.

### M4-S11-T02 Give each page its structure

- Size: medium
- Depends on: M4-S11-T01
- Implements: ACC-7, ACC-13, ACC-14, ACC-22
- Read: docs/specs/quality/accessibility.md sections 4.2 "The keyboard" and 4.3 "The focus"
- Files: create `src/window/accessibility/page-heading.tsx`; change `src/window/navigation/shell.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/window/navigation/project-page.tsx`; change `src/testing/known-faults.ts`; create `src/window/accessibility/page-heading.test.tsx`; create `tests/browser/accessibility-focus.test.ts`
- Gives:
  - `PageHeading` in `src/window/accessibility/page-heading.tsx`: `PageHeading(props: { title: string }): ReactNode`
  - `focusHeading` in `src/window/accessibility/page-heading.tsx`: `focusHeading(document: Document): void`
- Uses:
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(props: { env: WindowEnvironment }): ReactNode` (M4-S3-T01)
  - `useAddress` in `src/window/navigation/addresses.ts`: `useAddress(env: WindowEnvironment): Address` (M4-S3-T01)
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `fullState` in `src/testing/window-pages.ts`: `fullState(): StateObjects` (M4-S11-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactNode, options?: { environment?: WindowEnvironment }): RenderResult` (M4-S2-T03)
  - `KNOWN_FAULTS` in `src/testing/known-faults.ts`: `const KNOWN_FAULTS: readonly { page: string; rule: string; selector: string }[]` (M4-S11-T01)

**Goal.** Each page has a title, one main heading and named regions, and the focus starts at the heading.

**Steps**
1. In `page-heading.tsx`, export `PageHeading`. It makes one `h1` with `tabIndex={-1}` and sets `document.title` to "<title> · Mindhead", with the number of the needs list in front as "(<n>) " if it is above 0. It is the only place that sets the title.
2. `Shell` draws `PageHeading` one time for each page, inside `main` with the identifier `contents`. `AgentPage` and `ProjectPage` give the name of the agent or project and of the view as the title, and have no `h1` of their own. Their parts start with `h2`.
3. `Shell` has `nav` with the name "Mindhead" and `main` with the name of the page. The short list of agents is a `section` with the name "Agents".
4. The first control of each page is the link "Go to the contents". It is visible when it has the focus, and it calls `focusHeading`.
5. After a change to a different page, view or identifier, `Shell` calls `focusHeading` when the page is there. A change of only the items of the address and the first load do not move the focus.
6. After "Back", give the focus to the element that had it, if it has an `id` and is there, else to the `h1`.
7. Use no positive `tabIndex` and no CSS `order` in the four window files. Remove the corrected entries from `KNOWN_FAULTS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-22: each page has a title, one main heading and named regions` | `src/window/accessibility/page-heading.test.tsx` | `PageHeading` with "Inbox" and 3 needs gives the title `(3) Inbox · Mindhead` and one `h1` with "Inbox". |
| `ACC-22: each page of the window has one heading` | `tests/browser/accessibility-focus.test.ts` | For each entry of `windowPages`, there is one `h1`, one `main` and one `nav`, each with a name, and the title contains the text of the `h1`. |
| `ACC-7: one Tab and Enter go past the navigation` | same | On each page, the first Tab shows the link. After Enter, the next Tab is on the first control of the contents. |
| `ACC-14: a page change moves the focus to its heading` | same | From the navigation, each page has the focus on its `h1`. A new filter parameter leaves the focus in the filter. |
| `ACC-13: the focus goes through a page in the reading sequence` | same | At 320 and 1440 pixels, the controls that Tab reaches are in the sequence of their text in the document, and from top to bottom in each region. |

**Acceptance**

```sh
bun test src/window/accessibility/page-heading.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-focus.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `document.title` is set in one place.
- [ ] No positive `tabIndex` is in `src/window/`.

### M4-S11-T03 Hold the focus in dialogs

- Size: medium
- Depends on: M4-S11-T02
- Implements: ACC-15, ACC-16
- Read: docs/specs/quality/accessibility.md section 4.3 "The focus"
- Files: create `src/window/navigation/dialog.tsx`; change `src/window/navigation/archive-question.tsx`; change `src/window/review/restore-dialog.tsx`; change `src/window/navigation/commands.tsx`; change `src/window/search/quick-search.tsx`; change `tests/browser/accessibility-focus.test.ts`; create `src/window/navigation/dialog.test.tsx`
- Gives: none
- Uses:
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; onClose: () => void; children: ReactNode }): ReactNode` (M4-S3-T03)
  - `focusHeading` in `src/window/accessibility/page-heading.tsx`: `focusHeading(document: Document): void` (M4-S11-T02)
  - `QuickSearch` in `src/window/search/quick-search.tsx`: `QuickSearch(props: { onClose: () => void }): ReactNode` (M4-S10-T10)
  - `RestoreDialog` in `src/window/review/restore-dialog.tsx`: `RestoreDialog(props: { workspace: Workspace; n: number; onClose: () => void }): ReactNode` (M4-S8-T02)
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactNode, options?: { environment?: WindowEnvironment }): RenderResult` (M4-S2-T03)

**Goal.** A dialog gets the focus, keeps it, and gives it back.

**Steps**
1. Make `Dialog` with the native element `dialog` and `showModal()`. Give it `aria-labelledby` with its heading.
2. At the start, put the focus on the heading of the dialog, or on its first field if it is a form. Never put it on a control that deletes or replaces something.
3. Tab from the last control goes to the first one, and Shift+Tab from the first one to the last one. The page behind it gets no focus and no pointer event.
4. Remember the element that had the focus before. When the dialog closes with a control, with Escape or because its condition ended, give this element the focus. If it is absent, call `focusHeading`.
5. Escape closes a dialog without an effect. During a call that is in progress, the dialog stays open and shows the progress. A press outside of a dialog does not close it.
6. Replace the `<dialog>` elements in `archive-question.tsx`, `restore-dialog.tsx` and `commands.tsx` with `Dialog`. `QuickSearch` also uses `Dialog`, with its field as the first focus.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-15: Tab stays in each dialog` | `tests/browser/accessibility-focus.test.ts` | In the dialog of a removal and in the quick search, Tab goes from the last control to the first one. 50 presses never reach an element behind the dialog. |
| `ACC-16: the focus goes back to the control that opened the dialog` | same | After a close with Escape, with "Cancel" and after a success, `document.activeElement` is the control that opened the dialog. |
| `ACC-15 ACC-16: the first focus is not on a dangerous control` | `src/window/navigation/dialog.test.tsx` | In the dialogs for a removal, a restore and an archive, the focus is on the heading. After the opener left the page, the close gives the focus to the `h1`. |

**Acceptance**

```sh
bun test src/window/navigation/dialog.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-focus.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A search for `<dialog` in `src/window/` finds only `dialog.tsx`.

### M4-S11-T04 Keep the focus when the state changes

- Size: medium
- Depends on: M4-S11-T03
- Implements: ACC-17, ACC-18
- Read: docs/specs/quality/accessibility.md section 4.3 "The focus"
- Files: create `src/window/accessibility/keep-focus.ts`; change `src/window/navigation/shell.tsx`; change `src/window/navigation/dialog.tsx`; change `src/window/navigation/inbox-page.tsx`; change `src/window/navigation/board-view.tsx`; create `src/window/accessibility/keep-focus.test.tsx`; change `tests/browser/accessibility-focus.test.ts`
- Gives:
  - `FocusPath` in `src/window/accessibility/keep-focus.ts`: `type FocusPath = { parent: HTMLElement; index: number }[]`
  - `nearestFocus` in `src/window/accessibility/keep-focus.ts`: `nearestFocus(path: FocusPath, document: Document): HTMLElement`
  - `useKeepFocus` in `src/window/accessibility/keep-focus.ts`: `useKeepFocus(env: WindowEnvironment): void`
- Uses:
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(props: { env: WindowEnvironment }): ReactNode` (M4-S3-T01)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; onClose: () => void; children: ReactNode }): ReactNode` (M4-S3-T03)
  - `focusHeading` in `src/window/accessibility/page-heading.tsx`: `focusHeading(document: Document): void` (M4-S11-T02)
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }` (M4-S2-T03)
  - `useAddress` in `src/window/navigation/addresses.ts`: `useAddress(env: WindowEnvironment): Address` (M4-S3-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactNode, options?: { environment?: WindowEnvironment }): RenderResult` (M4-S2-T03)

**Goal.** An update of the state never moves the focus, except from an element that goes away, and then to the nearest one that stays.

**Steps**
1. In `keep-focus.ts`, export `nearestFocus`. `FocusPath` has the parents of the element from the inside to the outside, with the index of the child in each one. The sequence is: the same index in the nearest list, the one before it, the heading of the list or region, the `h1`.
2. Export `useKeepFocus`, and call it in `Shell`. It records the `FocusPath` at each `focusin`. A `MutationObserver` finds that the element with the focus is not in the document any more, and calls `nearestFocus` before the next frame.
3. Do not act if the person moved the focus, if the page address changed, or if the focus is in the frame of the preview.
4. `Dialog` uses `nearestFocus` in the place of `focusHeading` for an opener that is absent.
5. In `inbox-page.tsx` and `board-view.tsx`, give each entry and card a `key` with the identifier of its object. A card that goes to a different column gets the focus again after the move.
6. A control that is off after an update keeps the focus: use `aria-disabled`, and no `disabled`, in these two files.
7. If the open Inbox entry ends in a different client, the focus goes to the heading of the next entry. The text that the person typed stays as NAV-21 says.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-17: the focus goes to the nearest element that stays` | `src/window/accessibility/keep-focus.test.tsx` | A middle entry, the last one and the only one go away. The focus is on the next entry, the one before, and the heading of the list. |
| `ACC-17: a row and a card that go away give their focus to the next one` | `tests/browser/accessibility-focus.test.ts` | On the Agents page and the board view, an update removes the object with the focus. `document.activeElement` is never `body`. |
| `ACC-18: 100 updates do not move the focus` | same | Updates of other rows, of the same row and of the sort order leave the focus on the same agent. A text field keeps its text and its cursor position. |

**Acceptance**

```sh
bun test src/window/accessibility/keep-focus.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-focus.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `keep-focus.ts` is the only place that gives the focus after an update.
- [ ] No `key` in `src/window/navigation/` is an index of a changing list.

### M4-S11-T05 Move with the arrow keys in tables, trees and tabs

- Size: medium
- Depends on: M4-S11-T01
- Implements: ACC-4
- Read: docs/specs/quality/accessibility.md section 4.2 "The keyboard"
- Files: create `src/window/accessibility/arrow-keys.ts`; change `src/window/navigation/agents-page.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/window/review/file-tree.tsx`; change `src/window/review/changes-view.tsx`; create `src/window/accessibility/arrow-keys.test.tsx`; create `tests/browser/accessibility-keys.test.ts`
- Gives:
  - `ArrowKeys` in `src/window/accessibility/arrow-keys.ts`: `type ArrowKeys = { containerProps: { role?: string; onKeyDown(event: KeyboardEvent): void }; itemProps(id: string): { id: string; tabIndex: 0 | -1; ref(element: HTMLElement | null): void } }`
  - `ArrowOptions` in `src/window/accessibility/arrow-keys.ts`: `type ArrowOptions = { ids: string[]; expanded?: ReadonlySet<string>; parentOf?: (id: string) => string | undefined; onOpen?: (id: string) => void; onExpand?: (id: string, expanded: boolean) => void }`
  - `useArrowKeys` in `src/window/accessibility/arrow-keys.ts`: `useArrowKeys(kind: "table" | "tree" | "tabs" | "list", options: ArrowOptions): ArrowKeys`
- Uses:
  - `AgentsPage` in `src/window/navigation/agents-page.tsx`: `AgentsPage(): ReactNode` (M4-S3-T02)
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { address: Address }): ReactNode` (M4-S3-T03)
  - `ChangesView` in `src/window/review/changes-view.tsx`: `ChangesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S7-T03)
  - `FilesView` in `src/window/review/files-view.tsx`: `FilesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S7-T12b)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactNode, options?: { environment?: WindowEnvironment }): RenderResult` (M4-S2-T03)

**Goal.** A table, a tree and a set of tabs each have one Tab stop, and the arrow keys move between their items.

**Steps**
1. In `arrow-keys.ts`, export `useArrowKeys`. One item has `tabIndex` 0 and the others -1. The arrow keys move the focus, Home and End go to the ends, and the item keeps its place when the person comes back. If this item goes away, the item at the same index gets `tabIndex` 0.
2. Table: up and down go through the rows, left and right through the controls of a row. Use the roles `grid`, `row` and `gridcell` only for a table with controls. A table without controls stays a `table` and is not a Tab stop.
3. Tree: right opens or goes to the first child, left closes or goes to the parent. Use the roles `tree`, `treeitem` and `group`, with `aria-expanded` and `aria-level`. Tabs: left and right go to the next tab, and Enter opens it. List: up and down.
4. Use the function for the table of `AgentsPage`, the tabs of `AgentPage`, the file tree, and the list of changed files. Remove the other handlers of arrow keys in these files.
5. An item of a list that draws only a part of its rows has `aria-setsize` and `aria-posinset`, or `aria-rowindex`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-4: arrow keys move in each table, tree and set of tabs` | `src/window/accessibility/arrow-keys.test.tsx` | For the four kinds with three items, ArrowDown or ArrowRight, End and Home move the focus to the items 2, 3 and 1. Exactly one item has `tabIndex` 0 after each key, and after a removal of this item. |
| `ACC-4: a tree opens and closes with the keys` | same | ArrowRight on a closed item sets `aria-expanded` to `true`, a second one goes to its child, and ArrowLeft goes back to the parent. |
| `ACC-4: each table, tree and set of tabs is one Tab stop` | `tests/browser/accessibility-keys.test.ts` | With 60 agents, Tab goes into the table one time and out of it with the next press. |

**Acceptance**

```sh
bun test src/window/accessibility/arrow-keys.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-keys.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] In the four window files, only `useArrowKeys` sets `tabIndex` of an item.

### M4-S11-T05b Leave each part with the keyboard

- Size: medium
- Depends on: M4-S11-T05
- Implements: ACC-5
- Secondary: ACC-4
- Read: docs/specs/quality/accessibility.md section 4.2 "The keyboard"
- Files: change `src/window/review/checkpoint-list.tsx`; change `src/window/review/tests-view.tsx`; change `src/window/search/search-results.tsx`; change `src/window/review/open-file.tsx`; change `src/window/preview/preview-view.tsx`; change `tests/browser/accessibility-keys.test.ts`
- Gives: none
- Uses:
  - `useArrowKeys` in `src/window/accessibility/arrow-keys.ts`: `useArrowKeys(kind: "table" | "tree" | "tabs" | "list", options: ArrowOptions): ArrowKeys` (M4-S11-T05)
  - `CheckpointList` in `src/window/review/checkpoint-list.tsx`: `CheckpointList(props: { workspace: Workspace }): ReactNode` (M4-S8-T01)
  - `TestsView` in `src/window/review/tests-view.tsx`: `TestsView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S8-T10b)
  - `SearchResults` in `src/window/search/search-results.tsx`: `SearchResults(props: { answer: SearchAnswer; selected?: number; onOpen: (index: number) => void }): ReactNode` (M4-S10-T08)
  - `OpenFile` in `src/window/review/open-file.tsx`: `OpenFile(props: { workspace: Workspace; path: string; line?: number }): ReactNode` (M4-S7-T12c)
  - `PreviewView` in `src/window/preview/preview-view.tsx`: `PreviewView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S9-T05b)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `openPreviewPage` in `src/testing/preview-page.ts`: `openPreviewPage(browser: BrowserTarget, handler: (request: Request) => Response | Promise<Response>, options?: { form?: "name" | "fallback" }): Promise<PreviewPage>` (M4-S9-T05b)

**Goal.** No part of the window holds the keyboard, and the lists of the review and of the search have one Tab stop each.

**Steps**
1. Use `useArrowKeys` with the kind `list` for the checkpoints, the test cases and the hits. Remove other handlers of arrow keys there.
2. The editor of `OpenFile`: Tab moves the focus. The button "Tab makes a tab character" with `aria-pressed` changes this. Escape and then Tab always leaves the editor.
3. The accessible description of the editor is "Press Escape and then Tab to leave the editor."
4. `PreviewView` has the button "Leave the preview" directly after the frame. It gives the focus to the first tab of the agent page. The shortcuts that the page sends (PRV-17) stay as they are.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-5: each part can be left with the keyboard` | `tests/browser/accessibility-keys.test.ts` | From the editor with the tab character on, from the frame of the preview and from a dialog, the test comes to the navigation with at most 60 presses. |
| `ACC-4: the lists of the review are one Tab stop` | same | With 30 checkpoints, 30 test cases and 30 hits, Tab goes into each list one time and out of it with the next press after the controls of one row. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-keys.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each of the five files keeps its present tests without a failure.

### M4-S11-T06 List and switch off the shortcuts

- Size: medium
- Depends on: M4-S11-T05
- Implements: ACC-6, ACC-8, ACC-10
- Read: docs/specs/quality/accessibility.md section 4.2 "The keyboard"
- Files: create `src/window/accessibility/shortcuts.ts`; create `src/window/accessibility/shortcut-list.tsx`; change `src/window/navigation/shell.tsx`; change `src/window/client-state/terminal-view.tsx`; change `src/window/navigation/settings-page.tsx`; create `src/window/accessibility/shortcuts.test.tsx`; change `tests/browser/accessibility-keys.test.ts`
- Gives:
  - `Shortcut` in `src/window/accessibility/shortcuts.ts`: `type Shortcut = { id: string; keys: string; macKeys: string; name: string; part: "window" | "terminal" | "diff" | "editor" | "list"; run(context: ShortcutContext): void }`
  - `ShortcutContext` in `src/window/accessibility/shortcuts.ts`: `type ShortcutContext = { env: WindowEnvironment; target: Element; openQuickSearch(): void; showShortcuts(): void }`
  - `SHORTCUTS` in `src/window/accessibility/shortcuts.ts`: `const SHORTCUTS: readonly Shortcut[]`
  - `handleKey` in `src/window/accessibility/shortcuts.ts`: `handleKey(event: KeyboardEvent, context: ShortcutContext, off: readonly string[]): boolean`
  - `ShortcutList` in `src/window/accessibility/shortcut-list.tsx`: `ShortcutList(): ReactNode`
- Uses:
  - `readPreference` in `src/window/navigation/view-preferences.ts`: `readPreference<T>(env: WindowEnvironment, name: string, schema: z.ZodType<T>, start: T): T` (M4-S3-T11)
  - `writePreference` in `src/window/navigation/view-preferences.ts`: `writePreference(env: WindowEnvironment, name: string, value: unknown): void` (M4-S3-T11)
  - `TerminalView` in `src/window/client-state/terminal-view.tsx`: `TerminalView(props: { workspace: Workspace; terminal: string }): ReactNode` (M4-S5-T03)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(props: { env: WindowEnvironment }): ReactNode` (M4-S3-T01)
  - `QuickSearch` in `src/window/search/quick-search.tsx`: `QuickSearch(props: { onClose: () => void }): ReactNode` (M4-S10-T10)
  - `SettingsPage` in `src/window/navigation/settings-page.tsx`: `SettingsPage(): ReactNode` (M4-S3-T11)
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }` (M4-S2-T03)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactNode, options?: { environment?: WindowEnvironment }): RenderResult` (M4-S2-T03)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** One table has all shortcuts, the person sees and switches them off, and no shortcut takes a key from typed text.

**Steps**
1. In `shortcuts.ts`, export `SHORTCUTS` with the shortcuts "Find a page or a command" (Ctrl+Shift+K, ⌘K) and "Leave the terminal" (Ctrl+Shift+;, ⌘;), and `handleKey`. `Shell` has the one `keydown` handler on `document`, and it calls `handleKey`. Remove the other handlers for these keys.
2. A shortcut with the part `window` needs Ctrl or ⌘. In a text field, the editor and the terminal, `handleKey` gives `false` for keys that type or edit text there. "Leave the terminal" operates in the terminal and gives the focus to the first tab of the agent page.
3. Do nothing if `event.isComposing` or `event.defaultPrevented` is `true`.
4. Keep the identifiers that are off with `readPreference` and `writePreference` under the name `shortcuts-off`.
5. In `shortcut-list.tsx`, export `ShortcutList`: one row for each shortcut with its name, the keys of this system and a switch. `SettingsPage` draws it in the part `window`, and `Shell` in a dialog that the command "Show the shortcuts" opens.
6. `TerminalView` gets the accessible description "Terminal of <agent>. Press <keys> to leave it." with the keys of this system.
7. If the person switches "Leave the terminal" off, warn first: "The terminal then has no key that leaves it." Then show a button "Leave the terminal" before and after the terminal in the Tab sequence.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-8: the list has each shortcut, and off means off` | `src/window/accessibility/shortcuts.test.tsx` | Each entry of `SHORTCUTS` has a row. After its switch, `handleKey` gives `false` for its keys, also after a new render with the same storage. |
| `ACC-10: typed text starts no shortcut` | `tests/browser/accessibility-keys.test.ts` | Ctrl+A, Ctrl+Z, `;` and `K` in a text field and in the editor open nothing. Ctrl+Shift+K opens the quick search in the two. |
| `ACC-6: the terminal tells its exit` | same | The accessible description of the terminal contains `Ctrl+Shift+;`. The keys move the focus to the first tab. |

**Acceptance**

```sh
bun test src/window/accessibility/shortcuts.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-keys.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `addEventListener("keydown"` on `document` is in `shell.tsx` only.
- [ ] A test shows that two entries of `SHORTCUTS` never have the same keys in the same part.

### M4-S11-T06b Limit shortcuts with one character to their part

- Size: small
- Depends on: M4-S11-T06
- Implements: ACC-9
- Secondary: ACC-8
- Read: docs/specs/quality/accessibility.md section 4.2 "The keyboard"
- Files: change `src/window/accessibility/shortcuts.ts`; change `src/window/review/file-diff.tsx`; change `src/window/preview/preview-view.tsx`; change `src/window/accessibility/shortcuts.test.tsx`; change `tests/browser/accessibility-keys.test.ts`
- Gives: none
- Uses:
  - `SHORTCUTS` in `src/window/accessibility/shortcuts.ts`: `const SHORTCUTS: readonly Shortcut[]` (M4-S11-T06)
  - `handleKey` in `src/window/accessibility/shortcuts.ts`: `handleKey(event: KeyboardEvent, context: ShortcutContext, off: readonly string[]): boolean` (M4-S11-T06)
  - `FileDiff` in `src/window/review/file-diff.tsx`: `FileDiff(props: { workspace: Workspace; base: string; file: ChangedFile; text: string; size: number; cut: boolean; onChanged: () => void }): ReactNode` (M4-S7-T07)
  - `PreviewView` in `src/window/preview/preview-view.tsx`: `PreviewView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S9-T05b)
  - `readPreference` in `src/window/navigation/view-preferences.ts`: `readPreference<T>(env: WindowEnvironment, name: string, schema: z.ZodType<T>, start: T): T` (M4-S3-T11)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactNode, options?: { environment?: WindowEnvironment }): RenderResult` (M4-S2-T03)

**Goal.** A key without Ctrl or ⌘ has an effect only in the part that shows it.

**Steps**
1. Add the shortcuts "Add a note" (`c`), "Next change" (`n`) and "Previous change" (`p`) with the part `diff` to `SHORTCUTS`. A shortcut with one character operates only if `event.target` is in an element with `data-shortcut-part` of its part.
2. `FileDiff` sets `data-shortcut-part="diff"` on the list of its lines. "Add a note" opens the note editor for the line with the focus. The other two move the focus to the first line of the next or previous change.
3. `PreviewView` accepts a `shortcut` of the page only if its entry is not in the preference `shortcuts-off`.
4. Show the key next to the button "Add a note" as text, and set `aria-keyshortcuts` on it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-9: a shortcut with one character needs the focus in its part` | `src/window/accessibility/shortcuts.test.tsx` | `c` on a line of the diff calls `run` one time. `c` with the focus on the navigation, and `c` in the text field of a note, call it 0 times. |
| `ACC-9: the keys go through the changes of a diff` | `tests/browser/accessibility-keys.test.ts` | In a diff with three changes, `n` two times and `p` one time give the focus to the first line of the change 2. |
| `ACC-8: a shortcut that is off is also off in the preview` | `src/window/accessibility/shortcuts.test.tsx` | With `quick-search` in `shortcuts-off`, a `shortcut` message of the page for K opens nothing. |

**Acceptance**

```sh
bun test src/window/accessibility/shortcuts.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-keys.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other file in `src/window/review/` handles a key with one character for the whole view.

### M4-S11-T07 Give each drag a second control

- Size: medium
- Depends on: M4-S11-T05
- Implements: ACC-3
- Read: docs/specs/quality/accessibility.md section 4.2 "The keyboard"
- Files: create `src/window/accessibility/move-menu.tsx`; change `src/window/navigation/board-view.tsx`; change `src/window/chat/message-queue.tsx`; change `src/window/review/file-diff.tsx`; change `src/window/review/file-tree.tsx`; create `src/window/accessibility/move-menu.test.tsx`; create `tests/browser/accessibility-pointer.test.ts`
- Gives:
  - `MovePlace` in `src/window/accessibility/move-menu.tsx`: `type MovePlace = { id: string; name: string; refused?: string }`
  - `MoveMenu` in `src/window/accessibility/move-menu.tsx`: `MoveMenu(props: { name: string; places: MovePlace[]; onMove: (id: string) => void }): ReactNode`
- Uses:
  - `moveCard` in `src/window/navigation/board-moves.ts`: `moveCard(card: Card, from: Column, to: Column, facts: BoardFacts): { kind: "do"; method: MethodName; params: object; words: string } | { kind: "refuse"; cause: string }` (M4-S3-T09)
  - `FileDiff` in `src/window/review/file-diff.tsx`: `FileDiff(props: { workspace: Workspace; base: string; file: ChangedFile; text: string; size: number; cut: boolean; onChanged: () => void }): ReactNode` (M4-S7-T07)
  - `FilesView` in `src/window/review/files-view.tsx`: `FilesView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S7-T12b)
  - `useArrowKeys` in `src/window/accessibility/arrow-keys.ts`: `useArrowKeys(kind: "table" | "tree" | "tabs" | "list", options: ArrowOptions): ArrowKeys` (M4-S11-T05)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactNode, options?: { environment?: WindowEnvironment }): RenderResult` (M4-S2-T03)

**Goal.** A person who cannot drag can move, select and add the same things.

**Steps**
1. In `move-menu.tsx`, export `MoveMenu`: a button "Move <name>" with a menu of the places. A place with `refused` is in the menu with `aria-disabled` and its cause, and calls nothing.
2. `BoardView` uses `MoveMenu` in the place of its menu "Move". The drag and the menu call the same function with `moveCard`.
3. Each entry of the message queue has a `MoveMenu` with the places "Up", "Down" and "First". They send `queue.move` with the function that the present buttons call.
4. Lines of a diff: Shift and ArrowUp or ArrowDown select more lines. A press on a line and a second press with the button "Select to here" do the same without a drag. The button "Add a note" has the text "Add a note to <n> lines".
5. The file tree accepts dropped files. If it has a drop handler, give it the button "Add a file" with a file selection that calls the same function.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-3: a card moves without a drag` | `src/window/accessibility/move-menu.test.tsx` | A press on a place calls `onMove` one time with its identifier. A place with `refused` shows its cause and calls nothing. |
| `ACC-3: lines and queue can be used without a drag` | `tests/browser/accessibility-pointer.test.ts` | With the keys, and then with single presses only, the test selects three lines (the button has "Add a note to 3 lines") and moves the last queue entry to the first place (`queue.move`). |

**Acceptance**

```sh
bun test src/window/accessibility/move-menu.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-pointer.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each function with a drag has one implementation and two controls.

### M4-S11-T07b Show each control without a pointer

- Size: medium
- Depends on: M4-S11-T07
- Implements: ACC-44
- Secondary: ACC-3
- Read: docs/specs/quality/accessibility.md section 4.2 "The keyboard"
- Files: create `src/window/accessibility/part-width.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/window/window.css`; change `src/window/navigation/layout.css`; change `src/window/review/review.css`; change `tests/browser/accessibility-pointer.test.ts`
- Gives:
  - `PartWidth` in `src/window/accessibility/part-width.tsx`: `PartWidth(props: { value: number; min: number; max: number; onChange: (value: number) => void }): ReactNode`
- Uses:
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { address: Address }): ReactNode` (M4-S3-T03)
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `readPreference` in `src/window/navigation/view-preferences.ts`: `readPreference<T>(env: WindowEnvironment, name: string, schema: z.ZodType<T>, start: T): T` (M4-S3-T11)
  - `writePreference` in `src/window/navigation/view-preferences.ts`: `writePreference(env: WindowEnvironment, name: string, value: unknown): void` (M4-S3-T11)

**Goal.** No control needs a pointer above it to be visible, and the width of adjacent parts changes without a drag.

**Steps**
1. In `part-width.tsx`, export `PartWidth`: a `separator` with the focus, `aria-valuenow`, `aria-valuemin`, `aria-valuemax` and the name "Width of the conversation". ArrowLeft and ArrowRight change the value by 2, Home and End set the limits. The buttons "Wider" and "Narrower" are next to it, and a drag calls the same `onChange`.
2. `AgentPage` uses it between the conversation and the adjacent view, from 25 to 75 percent, and keeps the value with `writePreference` under the name `conversation-width`.
3. In the three CSS files, find each rule with `:hover` that makes a control visible. Add `:focus-visible` and `:focus-within` to it, and show the control always in `@media (hover: none)`.
4. For each text that is only in a `title`, use the same text in `aria-label` or as visible text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-44: controls of a pointer show at the focus and on a touch screen` | `tests/browser/accessibility-pointer.test.ts` | For each page of `windowPages`, the set of visible controls with a pointer above each row is equal to the set at the focus of each row, and to the set of a page with `touch: true`. |
| `ACC-3: the width changes without a drag` | same | From 50, ArrowRight gives `aria-valuenow` 52, and one press on "Narrower" gives 50. After a reload, the value is the same. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-pointer.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No CSS rule in `src/window/` hides a control only with `:hover`.

### M4-S11-T08 Name each control

- Size: medium
- Depends on: M4-S11-T01
- Implements: ACC-19, ACC-20, ACC-21
- Read: docs/specs/quality/accessibility.md section 4.4 "Names, roles and status"
- Files: create `src/testing/list-controls.ts`; change `src/window/navigation/shell.tsx`; change `src/window/navigation/agents-page.tsx`; change `src/window/chat/message-queue.tsx`; change `src/window/navigation/host-settings.tsx`; create `tests/browser/accessibility-names.test.ts`
- Gives:
  - `Control` in `src/testing/list-controls.ts`: `type Control = { role: string; name: string; states: string[]; row?: string }`
  - `listControls` in `src/testing/list-controls.ts`: `listControls(page: Page): Promise<Outcome<Control[], "not_readable">>`
- Uses:
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `AgentsPage` in `src/window/navigation/agents-page.tsx`: `AgentsPage(): ReactNode` (M4-S3-T02)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(props: { env: WindowEnvironment }): ReactNode` (M4-S3-T01)

**Goal.** A person who hears only the names knows what each control does and to which object it applies.

**Steps**
1. In `list-controls.ts`, export `listControls`. Read the accessibility tree of the browser through its debug protocol (`Accessibility.getFullAXTree`). `row` is the name of the nearest row or list item.
2. In the test, make the list of each page of `windowPages`. A name is wrong if it is empty, if it has no letter, or if two controls of one page have the same role and name in different rows.
3. Correct the four window files: each control in a row has the name of its item, for example "Remove shop-login". Use visible text plus hidden text, so that the visible words are the start of the name.
4. State: use `aria-pressed` for a switch button, `aria-expanded` with a part that opens, `aria-selected` for tabs and items, `aria-current="page"` for the navigation, and `aria-busy` during a call. Use a check box for a check box.
5. Write the list of all controls to "dist/controls.txt" with one part for each page, so that a person can read it.
6. If a wrong name is in a different window file, correct this file also, and write its path into the commit message. If this needs more than five other files, write a question with the list.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-19: each control has a name that is not only a sign` | `tests/browser/accessibility-names.test.ts` | The list of wrong names of each page is empty. |
| `ACC-20: each control of a row names its item` | same | On the Agents page, the Inbox, the queue, the changed files and the hosts, `name` of each control with a `row` contains the name of the item. |
| `ACC-21: roles and states are in the accessibility tree` | same | Before and after a press, a tab has `selected` false and true, "Pause" has `pressed` false and true, a tree item has `expanded` false and true. The present link of the navigation has `current`. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-names.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] "dist/controls.txt" has a part for each page.
- [ ] No control has a name that hides its visible text.

### M4-S11-T08b Connect each error with its field

- Size: medium
- Depends on: none
- Implements: ACC-26
- Read: docs/specs/quality/accessibility.md section 4.4 "Names, roles and status"
- Files: create `src/window/accessibility/field.tsx`; change `src/window/navigation/new-agent-page.tsx`; change `src/window/navigation/settings-page.tsx`; change `src/window/navigation/host-settings.tsx`; change `src/window/client-state/use-action.tsx`; create `src/window/accessibility/field.test.tsx`
- Gives:
  - `Field` in `src/window/accessibility/field.tsx`: `Field(props: { label: string; help?: string; error?: string; children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode }): ReactNode`
  - `fieldError` in `src/window/accessibility/field.tsx`: `fieldError(state: ActionState, field: string): string | undefined`
- Uses:
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction<N extends MethodName>(name: N): { run(params: ParamsOf<N>): Promise<CallResult<ResultOf<N>>>; state: ActionState }` (M4-S2-T10)
  - `ActionState` in `src/window/client-state/use-action.tsx`: `type ActionState = { kind: "none" } | { kind: "busy" } | { kind: "done" } | { kind: "failure"; cause: string } | { kind: "unknown" }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry: () => void }): ReactNode` (M4-S2-T10)
  - `SettingsPage` in `src/window/navigation/settings-page.tsx`: `SettingsPage(): ReactNode` (M4-S3-T11)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactNode, options?: { environment?: WindowEnvironment }): RenderResult` (M4-S2-T03)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer { environment: WindowEnvironment; requests: { method: string; params: unknown }[]; sendFull(objects: unknown): void; sendChange(changes: unknown): void; answer(method: string, result: unknown): void; holdAnswers(): void; releaseAnswers(): void; closeSockets(): void }` (M4-S2-T04)

**Goal.** A person hears which field is wrong and why, and is in this field.

**Steps**
1. In `field.tsx`, export `Field`. It connects the label, the help text and the error with `for`, `aria-describedby` and `aria-invalid`. The error text starts with the label: "Name: use at most 40 characters."
2. Export `fieldError`. For the code `parameter-not-valid`, the field name in the error details selects the field. Else it gives `undefined`. If `ActionState` does not have the error, add `error?: ErrorBody` to its member `failure`.
3. Use `Field` in the forms of `NewAgentPage`, the settings page and the hosts.
4. After a refused form, put the focus on the first field with an error. If no field has the name of the details, show the error with `ActionResult` at the start of the form.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-26: an error names its field and is connected to it` | `src/window/accessibility/field.test.tsx` | An error gives `aria-invalid="true"`, and the element of `aria-describedby` has the text "Name: use at most 40 characters." |
| `ACC-26: a refused form moves the focus to the wrong field` | same | `workspace.create` gives `parameter-not-valid` for `name`: the focus is on the field "Name". For a field that the form does not have, the error is at the start of the form. |

**Acceptance**

```sh
bun test src/window/accessibility/field.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The three forms have no error text without a field, except the one of `ActionResult`.

### M4-S11-T09 Show each status without color

- Size: medium
- Depends on: M4-S11-T01
- Implements: ACC-23, ACC-24, ACC-25
- Read: docs/specs/quality/accessibility.md section 4.4 "Names, roles and status"; docs/specs/window/client-state.md section 4 "Signs for states"
- Files: create `src/window/accessibility/data-text.tsx`; change `src/window/client-state/sign.tsx`; change `src/window/review/file-diff.tsx`; change `src/window/navigation/task-graph-view.tsx`; change `src/window/review/comparison.tsx`; create `src/window/client-state/sign-words.test.tsx`; create `tests/browser/accessibility-status.test.ts`
- Gives:
  - `DataText` in `src/window/accessibility/data-text.tsx`: `DataText(props: { title: string; columns: string[]; rows: string[][] }): ReactNode`
- Uses:
  - `SignView` in `src/window/client-state/sign.tsx`: `SignView(props: { sign: Sign; cause?: string }): ReactNode` (M4-S2-T08)
  - `Sign` in `src/window/client-state/signs.ts`: `type Sign = { word: string; shape: Shape; color: "blue" | "green" | "amber" | "red" | "gray" }` (M4-S2-T08)
  - `agentSign` in `src/window/client-state/signs.ts`: `agentSign(agent: AgentStatus | undefined, unseenResult: boolean): Sign` (M4-S2-T08)
  - `workspaceSign` in `src/window/client-state/signs.ts`: `workspaceSign(shown: string): Sign` (M4-S2-T08)
  - `FileDiff` in `src/window/review/file-diff.tsx`: `FileDiff(props: { workspace: Workspace; base: string; file: ChangedFile; text: string; size: number; cut: boolean; onChanged: () => void }): ReactNode` (M4-S7-T07)
  - `TaskGraphView` in `src/window/navigation/task-graph-view.tsx`: `TaskGraphView(props: { tasks: Task[] }): ReactNode` (M4-S3-T10)
  - `TaskList` in `src/window/navigation/task-graph-view.tsx`: `TaskList(props: { tasks: Task[] }): ReactNode` (M4-S3-T10)
  - `fullState` in `src/testing/window-pages.ts`: `fullState(): StateObjects` (M4-S11-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactNode, options?: { environment?: WindowEnvironment }): RenderResult` (M4-S2-T03)

**Goal.** Each status, line of a diff and picture of data gives the same information without color and without sight.

**Steps**
1. `SignView` always has the word as text. Its property `small` hides the word on the screen, and the shape stays and has `aria-hidden`. The word shows at the focus and under a pointer.
2. `FileDiff`: each added line has `+` and the hidden word "added", each deleted line has `-` and "deleted". A selected line has a bar at its side, not only a background.
3. The two versions in the comparison have the names of their agents in the heading of each column.
4. In `data-text.tsx`, export `DataText`: a table with a caption, below the button "Show as text" with `aria-expanded`. Write in its comment: each picture of data has a `DataText` with the same values.
5. `TaskGraphView` has `role="img"` with the name "Task graph of <project>". `TaskList` is always in the page for a screen reader, and visible after "Show as text". It gets the same array of tasks as the picture.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-23: each state has its own word and shape` | `src/window/client-state/sign-words.test.tsx` | All rows of tables 1 and 2 of Client state show their word. In one table, two rows with an equal word are only those for which the table gives equal words. |
| `ACC-23: no status depends on its color` | `tests/browser/accessibility-status.test.ts` | With the CSS filter `grayscale(1)`, each sign of the Agents page has a word, or a shape with a contrast of at least 3:1. |
| `ACC-24: each changed line has a sign and a word` | same | In the accessibility tree, each added line of the diff starts with "added", and each deleted line with "deleted". |
| `ACC-25: the task graph has the same data as text` | same | For a project with 12 tasks and 15 dependencies, the text has the 12 names with their states and the 15 relations of the state object. |

**Acceptance**

```sh
bun test src/window/client-state/sign-words.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-status.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No file in `src/window/` makes a status mark without `SignView`.

### M4-S11-T10 Announce what table 1 names

- Size: medium
- Depends on: none
- Implements: ACC-27, ACC-28, ACC-29, ACC-30, ACC-31
- Read: docs/specs/quality/accessibility.md section 4.5 "Announcements" with table 1
- Files: create `src/window/accessibility/announce-state.ts`; change `src/window/navigation/shell.tsx`; change `src/window/client-state/use-action.tsx`; change `src/window/navigation/settings-page.tsx`; change `src/window/client-state/stale-mark.tsx`; create `src/window/accessibility/announce-state.test.ts`; create `tests/browser/accessibility-speech.test.ts`; create `src/window/accessibility/action-result.test.tsx`
- Gives:
  - `Occurrence` in `src/window/accessibility/announce-state.ts`: `type Occurrence = { kind: "action-failed" | "connection-lost" | "connection-back" | "new-entry" | "action-result" | "terminal-input-lost" | "result-count" | "turn-ended"; text: string }`
  - `Announcements` in `src/window/accessibility/announce-state.ts`: `class Announcements { constructor(env: WindowEnvironment, say: (text: string, kind: "polite" | "assertive") => void); occurred(occurrence: Occurrence): void }`
  - `connectAnnouncements` in `src/window/accessibility/announce-state.ts`: `connectAnnouncements(store: ClientStore, announcements: Announcements, openConversation: () => string | undefined): () => void`
- Uses:
  - `announce` in `src/window/accessibility/announcer.tsx`: `announce(text: string, kind: "polite" | "assertive"): void` (M4-S5-T08)
  - `Announcer` in `src/window/accessibility/announcer.tsx`: `Announcer(): ReactNode` (M4-S5-T08)
  - `ClientStore` in `src/window/client-state/client-store.ts`: `class ClientStore { state: { objects: StateObjects; revision: string | null; connection: ConnectionStatus }; subscribe(run: () => void): () => void; apply(message: ServerMessage): Accepted }` (M4-S2-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction<N extends MethodName>(name: N): { run(params: ParamsOf<N>): Promise<CallResult<ResultOf<N>>>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry: () => void }): ReactNode` (M4-S2-T10)
  - `readPreference` in `src/window/navigation/view-preferences.ts`: `readPreference<T>(env: WindowEnvironment, name: string, schema: z.ZodType<T>, start: T): T` (M4-S3-T11)
  - `writePreference` in `src/window/navigation/view-preferences.ts`: `writePreference(env: WindowEnvironment, name: string, value: unknown): void` (M4-S3-T11)
  - `SettingsPage` in `src/window/navigation/settings-page.tsx`: `SettingsPage(): ReactNode` (M4-S3-T11)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `testEnvironment` in `src/testing/page.tsx`: `testEnvironment(overrides?: Partial<WindowEnvironment>): WindowEnvironment` (M4-S2-T03)

**Goal.** A screen reader says what the person must know at that time, and nothing else.

**Steps**
1. In `announce-state.ts`, export `Announcements`. `action-failed` and `connection-lost` are assertive, and all others are polite. It calls `say`, which is `announce`.
2. `new-entry`: collect for 5 seconds after the first one, measured with the `Clock`. One entry gives "<agent>: <type>". More give "<n> new entries in the Inbox".
3. Export `connectAnnouncements`, and call it in `Shell`. It compares each state with the one before. The first full state and a recovery announce no old entry. A loss gives one text at its start.
4. `turn-ended` applies only to the conversation that is open and visible. `result-count` comes 1 second after the last change of the search or a filter.
5. `useAction` calls `occurred` for each result of a change. `ActionResult` stays until the person closes it or its cause ends. An error never goes away after a time. A message of a success goes away after 10 seconds.
6. Remove `aria-live`, `role="status"` and `role="alert"` from `stale-mark.tsx` and `use-action.tsx`. The two regions of `Announcer` are the only ones. The spoken terminal output (ACC-34) and the elements of a pick (PRV-36) use them through `announce`.
7. `SettingsPage` has the switches "Announce new entries" and "Announce the end of a turn" in the part `window`, both on at the start. Keep them under the names `announce-entries` and `announce-turns`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-27: each row of table 1 gives its text and its type` | `src/window/accessibility/announce-state.test.ts` | Each of the eight kinds gives one call of `say` with the type of table 1. 300 state updates of working agents give none. |
| `ACC-28: eight entries in 5 seconds are one announcement` | same | With a `TestClock`, the text is "8 new entries in the Inbox". One more entry after 6 seconds gives a second text. |
| `ACC-29: chat, timers and terminal output are silent` | `tests/browser/accessibility-speech.test.ts` | 100 chat events, 10 seconds of a timer and 100 lines of terminal output leave the two regions empty. The page has exactly one `aria-live="polite"` and one `aria-live="assertive"`. |
| `ACC-30: an error stays` | `src/window/accessibility/action-result.test.tsx` | After 120000 ms of the `TestClock`, the message is on the page. It goes away after "Close". A success goes away after 10000 ms. |
| `ACC-31: the two switches stop only their announcement` | `src/window/accessibility/announce-state.test.ts` | With each switch off, its kind gives 0 calls of `say`, and the other seven give one each. |

**Acceptance**

```sh
bun test src/window/accessibility/announce-state.test.ts src/window/accessibility/action-result.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-speech.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The announcements have no text of an agent except its name.

### M4-S11-T11 Set the colors and the focus sign

- Size: medium
- Depends on: none
- Implements: ACC-11, ACC-39, ACC-40
- Read: docs/specs/quality/accessibility.md section 4.7 "Text, contrast and motion"
- Files: create `src/window/accessibility/contrast.ts`; change `src/window/window.css`; change `src/window/navigation/layout.css`; change `src/window/search/search.css`; create `src/window/accessibility/colors.css`; create `src/window/accessibility/contrast.test.ts`; create `tests/browser/accessibility-colors.test.ts`
- Gives:
  - `contrast` in `src/window/accessibility/contrast.ts`: `contrast(first: string, second: string): number`
  - `ColorPair` in `src/window/accessibility/contrast.ts`: `type ColorPair = { front: string; back: string; use: "text" | "sign" | "edge" | "focus" }`
  - `COLOR_PAIRS` in `src/window/accessibility/contrast.ts`: `const COLOR_PAIRS: readonly ColorPair[]`
- Uses:
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** Text, signs and the focus are visible in the dark theme, the light theme and the colors of the system.

**Steps**
1. Put all colors as custom properties into `colors.css`, one set for each theme, and import it with `@import` at the start of `window.css`. The names are `--text`, `--text-quiet`, `--surface`, `--surface-selected`, `--edge`, `--focus`, `--blue`, `--green`, `--amber`, `--red`, `--gray`, and a `-text` and a `-surface` form of the five.
2. In `contrast.ts`, export `contrast` by the formula of WCAG 2.2 for colors in the form `#rrggbb` and `#rgb`, and `COLOR_PAIRS` with the names of each pair that the window uses.
3. `text` needs at least 4.5, the others at least 3. A quiet text and a text on a selected row are `text`. The five colors of the syntax of code and the 16 colors of the terminal are pairs also.
4. Replace each color value of `window.css`, `layout.css` and `search.css` with a custom property.
5. Focus: `:focus-visible` has an outline of 2 CSS pixels in `--focus` with a gap of 2 pixels in `--surface`. Remove each `outline: none` without such a replacement. In the terminal and the frame of the preview, the part around it has the outline.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-39 ACC-40: each pair has its contrast` | `src/window/accessibility/contrast.test.ts` | `contrast("#000", "#fff")` is 21. The test reads `colors.css`: all pairs of the two themes reach their limit. |
| `ACC-11: the focus has a visible sign` | `tests/browser/accessibility-colors.test.ts` | For each control of the navigation in the two themes, the focused element has an outline of 2 pixels, and `contrast` of its color with the surface is at least 3. |

**Acceptance**

```sh
bun test src/window/accessibility/contrast.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-colors.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `window.css`, `layout.css` and `search.css` have no color value.

### M4-S11-T11b Use the colors in each view

- Size: medium
- Depends on: M4-S11-T01, M4-S11-T11
- Implements: ACC-12, ACC-41
- Secondary: ACC-39, ACC-40
- Read: docs/specs/quality/accessibility.md section 4.7 "Text, contrast and motion"
- Files: change `src/window/review/review.css`; change `src/window/preview/preview.css`; change `src/window/preview/screenshot/editor.css`; change `src/window/accessibility/colors.css`; change `src/window/accessibility/contrast.ts`; change `tests/browser/accessibility-colors.test.ts`; change `src/window/accessibility/contrast.test.ts`
- Gives: none
- Uses:
  - `contrast` in `src/window/accessibility/contrast.ts`: `contrast(first: string, second: string): number` (M4-S11-T11)
  - `COLOR_PAIRS` in `src/window/accessibility/contrast.ts`: `const COLOR_PAIRS: readonly ColorPair[]` (M4-S11-T11)
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** Text, signs, selection and focus are visible on each page, also with the colors of the system.

**Steps**
1. Replace each color value of `review.css`, `preview.css` and `editor.css` with a custom property of `colors.css`. A color that is not in the list gets a name there and a pair in `COLOR_PAIRS`.
2. Give each region that scrolls a `scroll-padding` with the height of its fixed bars. A message at the edge of the window takes its own place in the layout.
3. In `@media (forced-colors: active)` of `colors.css`, use the names of the system: `Highlight` for the selection, `CanvasText` for signs and edges. A selected item also has a border of 2 pixels. The shapes of the signs use `currentColor`.
4. The browser test reads the computed colors of each text and each edge of a control on each page of `windowPages` in each theme, with the real background behind it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-39 ACC-40: the drawn colors reach the limits` | `tests/browser/accessibility-colors.test.ts` | On each page and in each theme, no text has a contrast below 4.5, and no text of 24 pixels or more, sign or edge of a control is below 3. |
| `ACC-12: the focus is not covered` | same | At 320 and 1440 pixels, Tab goes through each page. The element at the center point of each focused element is this element or a part of it. |
| `ACC-41: the colors of the system keep focus, selection and status` | same | With emulated forced colors, the focused element and the selected row have a border or an outline that their neighbors do not have, and each sign has its word or shape. |
| `ACC-39: only one file has colors` | `src/window/accessibility/contrast.test.ts` | A search for `#[0-9a-f]{3,8}` in all CSS files of `src/window/` finds colors only in `colors.css`. |

**Acceptance**

```sh
bun test src/window/accessibility/contrast.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-colors.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No `outline: none` stays without its own focus sign.

### M4-S11-T12 Follow the text size of the person

- Size: medium
- Depends on: M4-S11-T01
- Implements: ACC-53, ACC-54, ACC-55
- Read: docs/specs/quality/accessibility.md section 4.7 "Text, contrast and motion"
- Files: create `src/window/accessibility/text-size.ts`; change `src/window/window.css`; change `src/window/main.tsx`; change `src/window/navigation/settings-page.tsx`; change `src/window/client-state/terminal-display.ts`; create `src/window/accessibility/text-size.test.ts`; create `tests/browser/accessibility-size.test.ts`
- Gives:
  - `TEXT_SIZES` in `src/window/accessibility/text-size.ts`: `const TEXT_SIZES: readonly number[]`
  - `setTextSize` in `src/window/accessibility/text-size.ts`: `setTextSize(env: WindowEnvironment, percent: number): Outcome<number, "not_valid">`
  - `startTextSize` in `src/window/accessibility/text-size.ts`: `startTextSize(env: WindowEnvironment): void`
- Uses:
  - `readPreference` in `src/window/navigation/view-preferences.ts`: `readPreference<T>(env: WindowEnvironment, name: string, schema: z.ZodType<T>, start: T): T` (M4-S3-T11)
  - `writePreference` in `src/window/navigation/view-preferences.ts`: `writePreference(env: WindowEnvironment, name: string, value: unknown): void` (M4-S3-T11)
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }` (M4-S2-T03)
  - `SettingsPage` in `src/window/navigation/settings-page.tsx`: `SettingsPage(): ReactNode` (M4-S3-T11)
  - `testEnvironment` in `src/testing/page.tsx`: `testEnvironment(overrides?: Partial<WindowEnvironment>): WindowEnvironment` (M4-S2-T03)
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** A person makes all texts larger with the browser or with a setting.

**Steps**
1. Give the root element `font-size: calc(100% * var(--text-scale, 1))` in `window.css`, and each text size there in `rem`. The smallest size is 0.75 rem, which is 12 CSS pixels (ACC-53).
2. In `text-size.ts`, export `TEXT_SIZES` from 100 to 200 in steps of 10 (`// ACC-55`), and `setTextSize`. It sets `--text-scale` and keeps the value with `writePreference` under the name `text-size`.
3. Export `startTextSize`. `src/window/main.tsx` calls it before the first render, so that the page does not jump.
4. `SettingsPage` has "Text size" with "Smaller", "Larger", the present value and "Usual size" in the part `window`.
5. `terminal-display.ts` takes its size in pixels from the computed size of the root element, multiplied by 0.875 and at least 12. When the root size changes, it changes the size and sends the new number of columns and rows.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-55: the setting goes from 100 to 200 in steps of 10` | `src/window/accessibility/text-size.test.ts` | The eleven values give `success`. 95, 105 and 210 give `not_valid`. After `startTextSize` with the same storage, `--text-scale` has the last value. |
| `ACC-53: no text is below 12 pixels` | `tests/browser/accessibility-size.test.ts` | At the usual size, the computed `font-size` of each text on each page of `windowPages` is at least 12 pixels. |
| `ACC-54: all texts grow together` | same | With 32 pixels as the text size of the browser in the place of 16, each text of the navigation, the settings page and the terminal has two times its size, with a difference of at most 1 pixel. |

**Acceptance**

```sh
bun test src/window/accessibility/text-size.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-size.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `window.css` has no `font-size` in pixels.

### M4-S11-T12b Cut no text at 200 percent and at 320 pixels

- Size: medium
- Depends on: M4-S11-T12
- Implements: ACC-37, ACC-38
- Secondary: ACC-53
- Read: docs/specs/quality/accessibility.md section 4.7 "Text, contrast and motion"
- Files: change `src/window/navigation/layout.css`; change `src/window/review/review.css`; change `src/window/preview/preview.css`; change `src/window/preview/screenshot/editor.css`; change `src/window/search/search.css`; change `tests/browser/accessibility-size.test.ts`; change `src/window/accessibility/text-size.test.ts`
- Gives: none
- Uses:
  - `setTextSize` in `src/window/accessibility/text-size.ts`: `setTextSize(env: WindowEnvironment, percent: number): Outcome<number, "not_valid">` (M4-S11-T12)
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** Large text and a narrow screen need no sideways scroll of the page, and hide nothing.

**Steps**
1. Write each text size of the five CSS files in `rem`, at least 0.75 rem.
2. Give no fixed height to an element with text: use `min-height` and line heights without a unit. Long words and paths break with `overflow-wrap: anywhere`. A cut with dots is only for a text that is complete at another place that the keyboard reaches.
3. At a width of 320 CSS pixels, only elements with `data-wide` scroll sideways: a table, a diff, code, the terminal, the task graph and a picture. If such an element has no `data-wide`, no name or no `tabIndex={0}`, add them in its component.
4. The widths of table 5 of Navigation stay in CSS pixels, so that a zoom of 200 % at 1280 pixels gives the layout for 640.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-37: nothing is cut at 200 %` | `tests/browser/accessibility-size.test.ts` | At 640 pixels with a device scale of 2, and at 1280 pixels with `setTextSize` 200, no element with text has a `scrollHeight` or a `scrollWidth` more than 1 pixel above its box without a way to scroll, and no two controls overlap. |
| `ACC-38: the page does not scroll sideways at 320 pixels` | same | On each page, `scrollWidth` of the document is at most 320. Only elements with `data-wide` are wider inside. |
| `ACC-53: the CSS files have no small text` | `src/window/accessibility/text-size.test.ts` | In all CSS files of `src/window/`, there is no `font-size` in `px` and none below 0.75 rem. |

**Acceptance**

```sh
bun test src/window/accessibility/text-size.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-size.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The elements with `data-wide` are only of the six kinds of step 3.

### M4-S11-T13 Keep a table a table on a narrow screen

- Size: medium
- Depends on: M4-S11-T05
- Implements: ACC-45, ACC-46
- Read: docs/specs/quality/accessibility.md section 4.8 "Tables on a narrow screen"
- Files: create `src/window/accessibility/data-table.tsx`; change `src/window/navigation/agents-page.tsx`; change `src/window/navigation/host-settings.tsx`; change `src/window/navigation/login-settings.tsx`; change `src/window/window.css`; create `src/window/accessibility/data-table.test.tsx`; create `tests/browser/accessibility-layout.test.ts`
- Gives:
  - `DataColumn` in `src/window/accessibility/data-table.tsx`: `type DataColumn<T> = { name: string; important: boolean; cell: (item: T) => ReactNode; sort?: { direction: "ascending" | "descending" | "none"; onSort: () => void } }`
  - `DataTable` in `src/window/accessibility/data-table.tsx`: `DataTable<T>(props: { caption: string; columns: DataColumn<T>[]; items: { id: string; name: string; item: T }[] }): ReactNode`
- Uses:
  - `AgentsPage` in `src/window/navigation/agents-page.tsx`: `AgentsPage(): ReactNode` (M4-S3-T02)
  - `useArrowKeys` in `src/window/accessibility/arrow-keys.ts`: `useArrowKeys(kind: "table" | "tree" | "tabs" | "list", options: ArrowOptions): ArrowKeys` (M4-S11-T05)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactNode, options?: { environment?: WindowEnvironment }): RenderResult` (M4-S2-T03)

**Goal.** Each value of a row has its column name on a card, and no value is absent.

**Steps**
1. In `data-table.tsx`, export `DataTable`. It draws a `table` with `caption` and `th scope="col"`.
2. At 760 CSS pixels or less, each row is a card, made by CSS in `window.css` from the same elements. Set the roles `table`, `row` and `cell` explicitly, because a changed `display` removes them. Each value has its column name as visible text before it.
3. A card shows the important values and one button "Show all <n> values of <name>" with `aria-expanded`. Without other values, there is no button.
4. Use `DataTable` for the Agents page, the hosts and the logins. Keep the sort control in `th` with `aria-sort`, and show it as a selection "Sort by" above the cards. Remove the rules for the cards of the Agents page that `DataTable` replaces.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-45 ACC-46: each value on a card has its name and can be reached` | `src/window/accessibility/data-table.test.tsx` | A row with ten columns, four of them important, has the button "Show all 10 values of shop-login". After a press, all ten values are there with their column names. |
| `ACC-45: the table keeps its roles at 320 pixels` | `tests/browser/accessibility-layout.test.ts` | The accessibility tree of the Agents page has one `table` and one `row` for each agent, and the text of each cell starts with the name of its column. |

**Acceptance**

```sh
bun test src/window/accessibility/data-table.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-layout.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Later sprints use `DataTable` for a table with data. The comment of `DataTable` says so.

### M4-S11-T13b Stop motion and enlarge targets

- Size: medium
- Depends on: M4-S11-T13
- Implements: ACC-42, ACC-43
- Read: docs/specs/quality/accessibility.md section 4.7 "Text, contrast and motion"
- Files: create `src/window/accessibility/motion.css`; change `src/window/main.tsx`; change `src/window/window.css`; change `src/window/navigation/layout.css`; change `src/window/chat/chat-view.tsx`; change `tests/browser/accessibility-layout.test.ts`
- Gives: none
- Uses:
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** The window is calm for a person who asks for it, and a finger can hit each control.

**Steps**
1. Create `motion.css`, and import it last in `src/window/main.tsx`. In `@media (prefers-reduced-motion: reduce)`, set `animation: none`, `transition: none` and `scroll-behavior: auto` with `!important` for all elements except those with the class `progress-only`.
2. Only a progress sign without a text next to it can have the class `progress-only`.
3. In `chat-view.tsx`, "Jump to newest" scrolls smoothly only if `matchMedia("(prefers-reduced-motion: reduce)")` does not match.
4. In `window.css` and `layout.css`, give each button, link in a list, check box and tab at least 24 by 24 CSS pixels, or a distance that gives a circle of 24 pixels around its center without another control. A link in a sentence is the exception of WCAG.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-42: reduced motion stops all movement` | `tests/browser/accessibility-layout.test.ts` | With the emulated condition, `document.getAnimations()` is empty on each page of `windowPages`, except for elements with `progress-only`. "Jump to newest" ends in one frame. |
| `ACC-43: each control has its area` | same | For each page at 320 and 1280 pixels, the list of controls with less than 24 by 24 pixels and another control in the circle is empty. The test prints each entry of the list. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-layout.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No CSS file has an animation of a sign that has a word next to it.

### M4-S11-T14 Do the tasks with the keyboard only

- Size: medium
- Depends on: M4-S11-T04, M4-S11-T05b, M4-S11-T06b, M4-S11-T07b, M4-S11-T08, M4-S11-T08b, M4-S11-T09, M4-S11-T10, M4-S11-T11b, M4-S11-T12b, M4-S11-T13b
- Implements: ACC-2, ACC-48
- Secondary: ACC-47
- Read: docs/specs/quality/accessibility.md section 6 table 2
- Files: create `src/testing/keyboard.ts`; change `src/testing/known-faults.ts`; create `tests/browser/accessibility-tasks.test.ts`; create `tests/browser/accessibility-functions.test.ts`; change `tests/browser/accessibility-pages.test.ts`
- Gives:
  - `Keyboard` in `src/testing/keyboard.ts`: `class Keyboard { constructor(page: Page); press(keys: string): Promise<void>; type(text: string): Promise<void>; focus(): Promise<{ role: string; name: string }>; goTo(name: string, role: string): Promise<void> }`
- Uses:
  - `windowPages` in `src/testing/window-pages.ts`: `windowPages(state: StateObjects): WindowPage[]` (M4-S11-T01)
  - `fullTarget` in `src/testing/window-pages.ts`: `fullTarget(): RecordingTarget` (M4-S11-T01)
  - `listControls` in `src/testing/list-controls.ts`: `listControls(page: Page): Promise<Outcome<Control[], "not_readable">>` (M4-S11-T08)
  - `WINDOW_COMMANDS` in `src/window/navigation/commands.tsx`: `const WINDOW_COMMANDS: readonly WindowCommand[]` (M4-S10-T10)
  - `KNOWN_FAULTS` in `src/testing/known-faults.ts`: `const KNOWN_FAULTS: readonly { page: string; rule: string; selector: string }[]` (M4-S11-T01)
  - `checkPage` in `src/testing/check-accessibility.ts`: `checkPage(page: Page): Promise<Outcome<Fault[], "checker_failed">>` (M4-S11-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `class BrowserTarget { open(options?: { width?: number; height?: number; touch?: boolean; path?: string; parts?: Partial<ServerParts> }): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; screenshotHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `SHORTCUTS` in `src/window/accessibility/shortcuts.ts`: `const SHORTCUTS: readonly Shortcut[]` (M4-S11-T06)

**Goal.** A browser test does each task of table 2, and each function of the window, without a pointer.

**Steps**
1. In `keyboard.ts`, export `Keyboard`. `goTo` presses Tab and the arrow keys until the element has the focus, at most 200 times, and throws an error with the list of what it passed.
2. Block the pointer: the test puts a listener in the capture phase that throws for each `pointerdown` and `mousedown` with `isTrusted: true`. The tests call no `click()` and no `focus()` of the page.
3. Write one test part for each of the nine tasks of table 2, with its steps in their sequence and with its name: sign in, start an agent, answer, read, terminal, review, edit, search and remove.
4. Use `BrowserTarget` with `fullTarget`. Compare the recorded calls with those in the table of the tests, and the name of the element that has the focus at the end.
5. For the functions, start each entry of `WINDOW_COMMANDS` from the quick search. Give each control of `listControls` on each page the focus with the keys.
6. Correct each part that a test cannot reach with a control or a key of `SHORTCUTS`, and never with a special case for the test. Correct each fault that is in `KNOWN_FAULTS`, until the list is empty.
7. Such a correction can change a window file that is not in the list of this card. Write each path into the commit message. If the corrections need more than 5 window files or 400 changed lines, write a question with the list of the others, and stop.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-48: sign in, start an agent and answer` | `tests/browser/accessibility-tasks.test.ts` | A refused code shows its cause. A wrong name gives the focus to the field "Name". The calls are `workspace.create` with the corrected name and the answer call of the open entry. |
| `ACC-48: read, use the terminal and leave it` | same | The last message and the tab "Terminal" get the focus. The typed line reaches the terminal, and after Ctrl+Shift+; the focus is on the first tab. |
| `ACC-48: review, edit, search and stop a removal` | same | The calls are `note.add`, `note.send`, `file.write` and `search`, and there is no `workspace.remove`. |
| `ACC-2: each control and each command can be used with the keys` | `tests/browser/accessibility-functions.test.ts` | For each page of `windowPages`, the set of controls that the keys reach is the set of `listControls`. Each command opens its first step. |
| `ACC-47: no known fault is left` | `tests/browser/accessibility-pages.test.ts` | `KNOWN_FAULTS` is an empty list, and `checkPage` gives an empty list for each page and each theme. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-tasks.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-functions.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/accessibility-pages.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each task of table 2 has its name in one test, so that a reader can compare the lists.
- [ ] The tests set no focus by a call of the page.

### M4-S11-T15 Write the records of the examinations

- Size: small
- Depends on: none
- Implements: ACC-1, ACC-50, ACC-56, ACC-57
- Read: docs/specs/quality/accessibility.md sections 4.1 "The accessibility target" and 4.9 "The tests", and section 6 table 2
- Files: create `scripts/check-accessibility-records.ts`; create `docs/accessibility/wcag.md`; create `docs/accessibility/examinations.md`; create `scripts/check-accessibility-records.test.ts`
- Gives:
  - `checkWcag` in `scripts/check-accessibility-records.ts`: `checkWcag(text: string): string[]`
  - `ExaminationNeed` in `scripts/check-accessibility-records.ts`: `type ExaminationNeed = { kind: "release" | "yearly"; version?: string; now: number }`
  - `checkExaminations` in `scripts/check-accessibility-records.ts`: `checkExaminations(text: string, need: ExaminationNeed): string[]`
- Uses: none

**Goal.** The result of each criterion and of each examination has one place and one form that a program reads.

**Steps**
1. Write `docs/accessibility/wcag.md`: one table row for each criterion of level A and AA of WCAG 2.2, which are 55 (31 of level A and 24 of level AA, without 4.1.1). The columns are number, name, level, result, date, and the test or the reason. The results are `pass`, `fail`, `does not apply` and `not examined`. Name the browser test for each criterion that one shows. A person examines the others.
2. Write `docs/accessibility/examinations.md` with the empty table `Kind | Date | Product version | Screen reader | Browser | System | Person | Task | Result | Notes`. The kind is `release` (ACC-50) or `yearly` (ACC-56). Above it, tell the nine tasks of table 2 and how to add rows. Tell that `Person` can be a role in the place of a name.
3. In `check-accessibility-records.ts`, export the two functions. Each returns a list of problems. A `release` needs nine rows with this product version, one for each task. A `yearly` needs nine rows that are at most 366 days old. An empty table is a problem.
4. The main part takes `--release <version>` and exits with 1 for a problem. Without an argument it examines only the form of the two files. Release sprint M6-S9 calls it with the argument.
5. Fill the results in `wcag.md` from the tests of this sprint. Leave `not examined` where only a person can tell it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-1: the record has each criterion one time with a valid result` | `scripts/check-accessibility-records.test.ts` | The real file has 55 different numbers. An absent criterion, a second row and an unknown result each give a problem. |
| `ACC-50: a release needs all tasks with a screen reader` | same | Nine complete rows with the version give no problem. Eight rows, a row without a screen reader and an empty table each give one. |
| `ACC-56 ACC-57: a yearly examination can be too old or not complete` | same | Rows of 366 days ago pass. Rows of 367 days ago, without a date or without a result give a problem. |

**Acceptance**

```sh
bun test scripts/check-accessibility-records.test.ts
bun scripts/check-accessibility-records.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0; exit code 0.

**Done when**
- [ ] No row claims a result that nobody examined.

**Out of scope.** The examination itself by a person before the first release (M6-S9).

### M4-S11-T15b Write the exit demonstration of M4

- Size: small
- Depends on: M4-S11-T14, M4-S11-T15
- Implements: none
- Secondary: ACC-1, ACC-48
- Read: docs/build/roadmap.md section "M4 window" (exit demonstration)
- Files: create `scripts/demo/m4.sh`; create `docs/build/m4-window/demo.md`; create `tests/e2e/demo-m4.test.ts`
- Gives: none
- Uses:
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** A person can run the exit demonstration of M4 with one command and one list of steps.

**Steps**
1. Create `scripts/demo/m4.sh`. It runs `MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser` and `bun scripts/check-accessibility-records.ts`, and exits with 1 if one of them fails.
2. Then it makes a temporary `MINDHEAD_HOME`, starts `mindhead serve` with one workspace of the scripted harness, and prints the sign-in link and `M4 DEMO READY` as the last line. Ctrl+C removes the workspace and the directory.
3. With `--check`, it does the same and ends itself after `M4 DEMO READY`, with the same removal. With `--no-tests`, it omits the first step.
4. Write `docs/build/m4-window/demo.md` with the manual steps 2 to 7 of the roadmap. Each step has the action, the keys for the second pass, and what the person must see. Step 5 has the text to send to the scripted agent: `$ python3 -m http.server 8000`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-1 ACC-48: the demonstration ends without a rest` | `tests/e2e/demo-m4.test.ts` | `sh scripts/demo/m4.sh --check --no-tests` exits with 0, and its last line is `M4 DEMO READY`. After it, the engine has no container of its workspace, and the directory is absent. |

**Acceptance**

```sh
bun test tests/e2e/demo-m4.test.ts
sh scripts/demo/m4.sh --check
bun run check
```

Expected: `1 pass`, `0 fail`; the last line is `M4 DEMO READY`; exit code 0.

**Done when**
- [ ] `scripts/demo/m4.sh` leaves no process, container or directory after Ctrl+C.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| ACC-49 | The screen reader suite does each task of table 2. Its package `tests/screenreader/` does not exist before that sprint. | M6-S9 |
| ACC-1 | A person examines each criterion with the result `not examined`, also on the pages that M5 and M6 add. | M6-S9 |
| ACC-25 | The charts of the Usage page have a `DataText` with the same values. | M5-S12 |
| ACC-50 | A person does the tasks with a screen reader and adds the nine rows of the first release. | M6-S9 |
| ACC-56 | A daily user of a screen reader does the tasks and adds the nine rows. | M6-S9 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| ACC-50 | A person reads `docs/accessibility/examinations.md`. The test shows only the form of the record. |
| ACC-56 | A person makes sure that the daily user did the tasks. The test shows only the age and the form of the record. |

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun scripts/check-accessibility-records.ts
bun run trace M4-S11
```

Expected: each command exits with 0; the record check prints `0 problems`; the trace prints `0 requirements without a test`.

## Demonstration

```sh
sh scripts/demo/m4.sh
```

Expected: the browser tests pass, and the script prints a sign-in link and `M4 DEMO READY`. Then do the steps of `docs/build/m4-window/demo.md` one time with a pointer and one time with the keyboard alone. Each step shows what its sentence says.
