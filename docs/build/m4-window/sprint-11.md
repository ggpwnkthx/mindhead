# M4-S11 Accessibility

Milestone: M4 window
Sprint: M4-S11
Depends on: M4-S10
Requirements: ACC 1-31, 37-50, 53-57
Specifications: docs/specs/quality/accessibility.md
Tasks: 15
New dependencies: axe-core (the automatic accessibility checker, table of conventions.md section 2)

## Goal

A person uses the whole window with the keyboard alone, and a screen reader gets the name, the role and the state of each control.
Browser tests examine each page in each theme and do the tasks of table 2 of Accessibility.
The exit demonstration of M4 exists.

## Prerequisites

Rootless Podman and a Chromium browser are on the machine.

The cards use these exported names of earlier sprints. The `grep` commands show that each one exists.

```sh
bun run check
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
grep -c "windowCommands" src/window/navigation/commands.ts
ls src/window/navigation/shell.tsx src/window/navigation/board-view.tsx src/window/navigation/task-graph.tsx
grep -c "\bbrowserSuite\b" src/testing/browser.ts
grep -c "\bstartWindowServer\b" src/testing/window-server.ts
grep -c "\bErrorMessage\b" src/window/client-state/error-message.tsx
grep -c "\bTerminalView\b" src/window/client-state/terminal-view.tsx
grep -c "\bagentViews\b" src/window/navigation/agent-page.tsx
grep -c "\bDialog\b" src/window/navigation/dialog.tsx
grep -c "\bpages\b" src/window/navigation/router.ts
grep -c "\breadPreference\b" src/window/navigation/view-preferences.ts
```

Expected: `bun run check` exits with 0; `ls` prints the three paths; each `grep` prints a count above 0.

## Deliveries

- D1: Each page passes the automatic checker in each theme, and a fault that the test adds makes the check fail (M4-S11-T01).
- D2: Each function works with the keyboard alone, with a visible focus that never gets lost (M4-S11-T02, M4-S11-T03, M4-S11-T04, M4-S11-T05, M4-S11-T06, M4-S11-T07, M4-S11-T11, M4-S11-T14).
- D3: Each control has a name, a role and a state, each status has a word or a shape, and changes are announced by table 1 (M4-S11-T08, M4-S11-T09, M4-S11-T10).
- D4: Text size, contrast, motion, touch targets and narrow tables obey their limits (M4-S11-T11, M4-S11-T12, M4-S11-T13).
- D5: The keyboard tasks of table 2 run in `bun run test:browser` (M4-S11-T14).
- D6: `sh scripts/demo/m4.sh` passes, and the records of the examinations have a form that a check reads (M4-S11-T15).

## Tasks

### M4-S11-T01 Examine each page with the checker

- Size: medium
- Depends on: none
- Implements: ACC-47
- Read: docs/specs/quality/accessibility.md sections 4.1 "The accessibility target" and 4.9 "The tests"
- Files: create `src/testing/window-pages.ts`; create `src/testing/check-accessibility.ts`; create `tests/browser/accessibility-pages.test.ts`; change `package.json`; change `bun.lock`; change the window files that the checker names

**Goal.** One browser test opens each page and each view in the dark and the light theme and fails for each fault that a program can find.

**Steps**
1. Run `bun add --exact --dev axe-core`.
2. In `window-pages.ts`, export `windowPages(state): { name: string; address: string }[]`. It makes one address for each entry of `pages: readonly PageDefinition[]` of `src/window/navigation/router.ts` (M4-S3) and each entry of the table `agentViews` of `src/window/navigation/agent-page.tsx` (M4-S3), plus the sign-in screen, the quick search, one open dialog and one open Inbox entry. If a page needs an item, take one from the state. A page without an address in this list makes the function throw a `Bug`. Thus a page of a later sprint cannot be forgotten.
3. In the same file, export `fullState`: two projects, one agent for each row of tables 1 and 2 of Client state, one Inbox entry for each group, a diff, a test run with failures, and a conversation. The texts are fictional.
4. In `check-accessibility.ts`, export `checkPage(page: Page): Promise<Outcome<Fault[], "checker_failed">>`. It puts the text of `axe-core` into the page and runs the rules with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`. `Fault` has the rule, the selector and the text. A check that did not run is a failure and never an empty list. "Incomplete" results are printed.
5. In the test, open each page with `browserSuite(subject: string, tests: (browser: Browser) => void)` of `src/testing/browser.ts` (M4-S2) and `startWindowServer(options: { state: object; methods: Record<string, unknown> })` of `src/testing/window-server.ts` (M4-S2), in each theme at 1280 by 800 pixels, wait for its main heading, and expect no fault.
6. Correct the faults in the window files. Each correction uses a native element first (`button`, `a`, `label`, `table`), and `aria-*` only if there is no such element. Do not switch off a rule.
7. If the corrections need more than 400 changed lines, correct the first pages, write a question with the list of the others, and stop.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-47: each page has no fault in the two themes` | `tests/browser/accessibility-pages.test.ts` | For each entry of `windowPages` and each theme, `checkPage` gives an empty list. |
| `ACC-47: a removed name and a low contrast each fail the check` | same | The test removes the name of one button, and then sets one text color to a contrast of 2:1. Each change gives a fault with the rule `button-name` and `color-contrast`. |
| `ACC-47: a checker that does not run is not a pass` | same | With a page that closes during the check, `checkPage` gives `failure` or `unknown`. |

**Acceptance**

```sh
bun test tests/browser/accessibility-pages.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `bun run test:browser` exits with 0; exit code 0.

**Done when**
- [ ] No rule of the checker is off, and no element is outside the check except the frame of the preview.
- [ ] `windowPages` has no list of addresses of its own beside `pages` and `agentViews`, except the four named additions.

### M4-S11-T02 Give each page its structure

- Size: medium
- Depends on: M4-S11-T01
- Implements: ACC-7, ACC-13, ACC-14, ACC-22
- Read: docs/specs/quality/accessibility.md sections 4.2 "The keyboard" and 4.3 "The focus"
- Files: create `src/window/accessibility/page-frame.tsx`; create `src/window/accessibility/page-frame.test.tsx`; change `src/window/navigation/shell.tsx`; change `src/window/navigation/router.ts`; create `tests/browser/accessibility-focus.test.ts`

**Goal.** Each page has a title, one main heading and named regions, and the focus starts at the heading.

**Steps**
1. Create `PageFrame({ title, children })`. It makes one `h1` with `tabIndex={-1}`, inside `main` with the identifier `contents`. It sets `document.title` to "<title> · Mindhead", with the number of the needs list in front, as NAV-8 needs it.
2. Use it in each page and each view. No page has a second `h1`. The parts below use `h2` and `h3` without a skipped level.
3. The shell has `nav` with the name "Mindhead" and `main` with the name of the page. Further regions, for example the short list of agents, are `section` elements with a name.
4. The first control of each page is the link "Go to the contents". It is visible when it has the focus, and it moves the focus to the `h1`.
5. After a change to a different page or view, the router gives the focus to the `h1` when the page is there. A change of only the parameters of the address does not move the focus. The first load of the window does not move it.
6. After "Back", give the focus to the element that had it, if it has an `id` and is there, else to the `h1`.
7. The sequence of the elements in the document is the sequence in which a person reads. Do not use a positive `tabIndex` and no CSS `order` for a control.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-22: each page has a title, one main heading and named regions` | `src/window/accessibility/page-frame.test.tsx` | For each entry of `windowPages`, there is one `h1`, one `main` and one `nav` with a name, and the title contains the text of the `h1`. |
| `ACC-7: one Tab and Enter go past the navigation` | `tests/browser/accessibility-focus.test.ts` | On each page, the first Tab shows the link. After Enter, the next Tab is on the first control of the contents. |
| `ACC-14: a page change moves the focus to its heading` | same | From the navigation, each page has the focus on its `h1`. A new filter parameter leaves the focus in the filter. |
| `ACC-13: the focus goes through a page in the reading sequence` | same | At 320 and 1440 pixels, the controls that Tab reaches are in the sequence of their text in the document, and from top to bottom in each region. |

**Acceptance**

```sh
bun test src/window/accessibility/page-frame.test.tsx
bun test tests/browser/accessibility-focus.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `document.title` is set in one place.
- [ ] No positive `tabIndex` is in `src/window/`.

### M4-S11-T03 Hold the focus in dialogs

- Size: small
- Depends on: M4-S11-T02
- Implements: ACC-15, ACC-16
- Read: docs/specs/quality/accessibility.md section 4.3 "The focus"
- Files: change `src/window/navigation/dialog.tsx`; create `src/window/navigation/dialog.test.tsx`; change `tests/browser/accessibility-focus.test.ts`

**Goal.** A dialog gets the focus, keeps it, and gives it back.

**Steps**
1. Make `Dialog` of `src/window/navigation/dialog.tsx` (M4-S3) with the native element `dialog` and `showModal()`. Give it `aria-labelledby` with its heading.
2. At the start, put the focus on the heading of the dialog, or on its first field if it is a form. Never put it on a control that deletes or replaces something.
3. Tab from the last control goes to the first one, and Shift+Tab from the first one to the last one. The page behind it gets no focus and no pointer event.
4. Remember the element that had the focus before. When the dialog closes with a control, with Escape or because its condition ended, give this element the focus. If it is absent, use `nearestFocus` of M4-S11-T04 when it exists, and the `h1` of the page until then.
5. Escape closes a dialog without an effect. During a call that is in progress, the dialog stays open and shows the progress.
6. Replace each other part of the window that opens in front of the page, for example menus and the quick search, with this component or with the native `popover`. For a menu, Escape gives the focus back to its control.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-15: Tab stays in each dialog` | `tests/browser/accessibility-focus.test.ts` | For each dialog of `windowPages`, Tab goes around to the first control and never to an element behind it. |
| `ACC-16: the focus goes back to the control that opened the dialog` | same | After a close with Escape, with "Stop" and after a success, the focus is on the first control. |
| `ACC-15 ACC-16: the first focus is not on a dangerous control` | `src/window/navigation/dialog.test.tsx` | In the dialogs for a removal, a restore and an archive, the focus is on the heading. |

**Acceptance**

```sh
bun test tests/browser/accessibility-focus.test.ts
bun test src/window/navigation/dialog.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/window/` has one component for dialogs.
- [ ] No dialog closes because of a press outside of it while it has typed text.

### M4-S11-T04 Keep the focus when the state changes

- Size: medium
- Depends on: M4-S11-T03
- Implements: ACC-17, ACC-18
- Read: docs/specs/quality/accessibility.md section 4.3 "The focus"
- Files: create `src/window/accessibility/keep-focus.ts`; create `src/window/accessibility/keep-focus.test.tsx`; change `src/window/navigation/shell.tsx`; change `src/window/navigation/dialog.tsx`; change `tests/browser/accessibility-focus.test.ts`

**Goal.** An update of the state never moves the focus, except from an element that goes away, and then to the nearest one that stays.

**Steps**
1. Export `nearestFocus(path: FocusPath): HTMLElement`. `FocusPath` is the list of the parents of the element, with its index in the nearest list. The sequence is: the same index in the list, the one before it, the heading of the list or region, the `h1`.
2. Export `useKeepFocus()` for the shell. It records the `FocusPath` at each `focusin`. A `MutationObserver` on the page finds that the element with the focus is not in the document any more, and calls `nearestFocus` before the next frame.
3. Do not act if the person moved the focus, if the page address changed, or if the focus is in the frame of the preview.
4. Give each row, card and entry a `key` with the identifier of its object, and never the index in the list. The Agents page, the board view, the Inbox, the queue, the notes and the hits need this.
5. A row that goes to a different place in a list keeps its element, or gets the focus again after the move. A card that goes to a different column does the same.
6. A control that is off after an update keeps the focus: use `aria-disabled` and no `disabled` for a control that has the focus.
7. If the open Inbox entry ends in a different client, the focus goes to the heading of the next entry, and the text that the person typed stays as NAV-21 says.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-17: the focus goes to the nearest element that stays` | `src/window/accessibility/keep-focus.test.tsx` | An entry in the middle, the last one and the only one go away. The focus is on the next one, the one before and the heading of the list. |
| `ACC-17: a row and a card that go away give their focus to the next one` | `tests/browser/accessibility-focus.test.ts` | On the Agents page and the board view, an update removes the object with the focus. `document.activeElement` is never `body`. |
| `ACC-18: 100 updates do not move the focus` | same | Updates of other rows, of the same row and of the sort order leave the focus on the same agent. A text field keeps its text and its cursor position. |

**Acceptance**

```sh
bun test src/window/accessibility/keep-focus.test.tsx
bun test tests/browser/accessibility-focus.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No `key` in `src/window/` is an index of a changing list.
- [ ] `keep-focus.ts` is the only place that gives the focus after an update.

### M4-S11-T05 Move with the arrow keys and leave each part

- Size: medium
- Depends on: M4-S11-T04
- Implements: ACC-4, ACC-5
- Read: docs/specs/quality/accessibility.md section 4.2 "The keyboard"
- Files: create `src/window/accessibility/arrow-keys.ts`; create `src/window/accessibility/arrow-keys.test.tsx`; change the components with a table, a tree or tabs; create `tests/browser/accessibility-keys.test.ts`

**Goal.** A table, a tree and a set of tabs each have one Tab stop, and no part of the window catches the keyboard.

**Steps**
1. Export `useArrowKeys(kind: "table" | "tree" | "tabs" | "list", options)`. One item has `tabIndex` 0 and the others -1. The arrow keys move, Home and End go to the ends, and the item keeps its place when the person comes back.
2. Table: up and down go through the rows, left and right through the controls of a row. Use the roles `grid`, `row` and `gridcell` only for a table with controls. A table without controls stays a `table` and is not a Tab stop.
3. Tree: right opens or goes to the first child, left closes or goes to the parent. Use the roles `tree`, `treeitem` and `group`, with `aria-expanded` and `aria-level`. Tabs: left and right go to the next tab, and Enter opens it.
4. Use the function in the Agents page, the board view, the file tree, the list of changed files, the lines of a diff, the checkpoints, the tests, the hits, the steps of the timeline and the views of an agent. Remove other handlers of arrow keys there.
5. The editor: Tab puts in a tab character only after the person switched this on. Escape and then Tab always leaves the editor, and the name of the editor tells this.
6. The preview: a control "Leave the preview" is directly after the frame, and the shortcuts of PRV-17 operate inside of it. The terminal: the shortcut of ACC-6 leaves it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-4: arrow keys move in each table, tree and set of tabs` | `src/window/accessibility/arrow-keys.test.tsx` | For each kind, the keys give the expected item, and exactly one item has `tabIndex` 0 after each key and after a removal of this item. |
| `ACC-4: each table, tree and set of tabs is one Tab stop` | `tests/browser/accessibility-keys.test.ts` | With 60 agents, Tab goes into the table one time and out of it with the next press. |
| `ACC-5: each part can be left with the keyboard` | same | From the terminal, the editor, the frame of the preview and a dialog, the test comes to the navigation with the keys only. |

**Acceptance**

```sh
bun test src/window/accessibility/arrow-keys.test.tsx
bun test tests/browser/accessibility-keys.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `arrow-keys.ts` changes `tabIndex` in a list.
- [ ] Each item of a virtual list has `aria-setsize` and `aria-posinset`, or `aria-rowindex`.

### M4-S11-T06 List and switch off the shortcuts

- Size: medium
- Depends on: M4-S11-T05
- Implements: ACC-6, ACC-8, ACC-9, ACC-10
- Read: docs/specs/quality/accessibility.md section 4.2 "The keyboard"
- Files: create `src/window/accessibility/shortcuts.ts`; create `src/window/accessibility/shortcuts.test.ts`; create `src/window/accessibility/shortcut-list.tsx`; change `src/window/navigation/shell.tsx`; change `src/window/client-state/terminal-view.tsx`; change `tests/browser/accessibility-keys.test.ts`

**Goal.** One table has all shortcuts, the person sees and switches them off, and no shortcut takes a key from typed text.

**Steps**
1. Export `shortcuts: readonly Shortcut[]` with `type Shortcut = { id: string; keys: string; macKeys: string; name: string; part: "window" | "terminal" | "diff" | "editor" | "list"; run(context): void }`. Move each shortcut of the window into it. Remove each other global key handler.
2. One handler on `document` finds the shortcut. A shortcut with the part `window` needs Ctrl or ⌘. A shortcut with one character operates only if the focus is in an element with `data-shortcut-part="<part>"`.
3. In a text field, the editor and the terminal, do nothing for keys that type or edit text there. `Ctrl+Shift+;`, or `⌘;` on a Mac, has the function "Leave the terminal" and operates there also.
4. Do nothing during the input of a composed character (`event.isComposing`), and do not act on a key that the browser or a screen reader handled.
5. Keep the identifiers of the shortcuts that are off with `readPreference<T>(name: string, schema: ZodType<T>, start: T): T` and `writePreference(name: string, value: unknown): void` of `src/window/navigation/view-preferences.ts` (M4-S3), name `shortcuts-off`. The preview gets the same list, so that PRV-17 obeys it.
6. Create `ShortcutList` on the settings page, and in a dialog that the quick search opens with "Show the shortcuts". Each row has the name, the keys of this system and a switch.
7. `TerminalView` of `src/window/client-state/terminal-view.tsx` (M4-S5) gets a description for a screen reader: "Terminal of <agent>. Press <keys> to leave it." with the keys of this system. If the person switched this shortcut off, warn first: "The terminal then has no key that leaves it." and keep a control "Leave the terminal" before and after the terminal in the Tab sequence.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-8: the list has each shortcut, and off means off` | `src/window/accessibility/shortcuts.test.ts` | Each entry has a row. After a switch, its keys do nothing, also after a new start of the window. |
| `ACC-9: a shortcut with one character needs the focus in its part` | same | The key for "Add a note" operates on a line of the diff, and not with the focus on the navigation. |
| `ACC-10: typed text starts no shortcut` | `tests/browser/accessibility-keys.test.ts` | Each combination of the table is pressed in a text field, the editor and the terminal. Only the ones that do not type or edit there have an effect. |
| `ACC-6: the terminal tells its exit` | same | The accessible description of the terminal has the shortcut, and the keys move the focus out of it. |

**Acceptance**

```sh
bun test src/window/accessibility/shortcuts.test.ts
bun test tests/browser/accessibility-keys.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `addEventListener("keydown"` for the whole window is in `shortcuts.ts` only.
- [ ] Two entries of the table never have the same keys in the same part.

### M4-S11-T07 Give each drag a second control

- Size: medium
- Depends on: M4-S11-T05
- Implements: ACC-3, ACC-44
- Read: docs/specs/quality/accessibility.md section 4.2 "The keyboard"
- Files: create `src/window/accessibility/move-menu.tsx`; create `src/window/accessibility/move-menu.test.tsx`; change `src/window/navigation/board-view.tsx`; change `src/window/review/file-diff.tsx`; change `src/window/navigation/shell.tsx`; create `tests/browser/accessibility-pointer.test.ts`

**Goal.** A person who cannot drag or point can do the same work, and no control is hidden from them.

**Steps**
1. Create `MoveMenu({ name, places, onMove })`: a button "Move <name>" with a menu of the possible places. A place that refuses the card is in the menu with `aria-disabled` and its cause.
2. Put it on each card of the board view and each entry of the message queue, where "Up", "Down" and "First" are the places. The drag and the menu call the same function.
3. Lines of a diff: Shift and the arrow keys select more lines, and "Add a note" uses the last one. The number of selected lines is in the text of the control.
4. The width of two adjacent parts: the line between them is a `separator` with the focus, `aria-valuenow` and arrow keys. Two buttons "Wider" and "Smaller" are next to it for a touch screen.
5. The tree and the terminal accept dropped files. Give each of them a button "Add a file" with a file selection, for the same function.
6. Find each CSS rule with `:hover` that makes a control visible. Add `:focus-visible` and `:focus-within` to it, and show the control always in `@media (hover: none)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-3: a card moves without a drag` | `src/window/accessibility/move-menu.test.tsx` | The menu calls the same function as a drag. A place that refuses the card shows its cause and calls nothing. |
| `ACC-3: lines, width and queue work without a drag` | `tests/browser/accessibility-pointer.test.ts` | With the keys, and then with single presses only, the test selects three lines, changes the width and moves a queue entry. |
| `ACC-44: controls of a pointer show at the focus and on a touch screen` | same | For each page, the test compares the visible controls under a pointer with the ones at the focus and with the ones of a touch screen. The sets are equal. |

**Acceptance**

```sh
bun test src/window/accessibility/move-menu.test.tsx
bun test tests/browser/accessibility-pointer.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each function with a drag has one implementation and two controls.
- [ ] Text that only a pointer shows, for example a `title`, also exists in a form for the keyboard.

### M4-S11-T08 Name each control

- Size: medium
- Depends on: M4-S11-T01
- Implements: ACC-19, ACC-20, ACC-21, ACC-26
- Read: docs/specs/quality/accessibility.md section 4.4 "Names, roles and status"
- Files: create `src/testing/list-controls.ts`; create `tests/browser/accessibility-names.test.ts`; create `src/window/accessibility/field.tsx`; create `src/window/accessibility/field.test.tsx`; change the window files that the test names

**Goal.** A person who hears only the names knows what each control does and to which object it applies.

**Steps**
1. In `list-controls.ts`, export `listControls(page: Page): Promise<Outcome<Control[], "not_readable">>` with `type Control = { role: string; name: string; states: string[]; row?: string }`. Read it from the accessibility tree of the browser through its debug protocol.
2. The test makes the list of each page of `windowPages`. A name is wrong if it is empty, if it is only a sign, or if two controls of one page have the same role and name and a different function.
3. Each control in a row has the name of its item, for example "Remove shop-login". Use visible text plus hidden text, so that the visible words are the start of the name.
4. State: use `aria-pressed` for a switch button, `aria-expanded` with a part that opens, `aria-selected` for tabs and items, `aria-current="page"` for the navigation, and `aria-busy` during a call. Use a check box for a check box.
5. Create `Field({ label, help, error, children })`. It connects the label, the help text and the error with `for`, `aria-describedby` and `aria-invalid`. The error text starts with the name of the field: "Name: use at most 40 characters."
6. Use `Field` in each form. After a refused form, put the focus on the first wrong field. For the code `parameter-not-valid`, `details` of the error names the field. If no field has this name, show the error at the start of the form.
7. Write the list of all controls to `dist/controls.txt`, so that a person can read it without the page.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-19: each control has a name that is not only a sign` | `tests/browser/accessibility-names.test.ts` | The list of each page has no wrong name. |
| `ACC-20: each control of a row names its item` | same | On the Agents page, the Inbox, the queue, the notes, the files and the hosts, each control in a row contains the name of the row. |
| `ACC-21: roles and states are in the accessibility tree` | same | A tab, a switch, a tree item, a menu and the navigation have the expected state before and after a press. |
| `ACC-26: an error names its field and is connected to it` | `src/window/accessibility/field.test.tsx` | A refused value gives `aria-invalid` and a description with the field name and the cause. The focus is on this field. |

**Acceptance**

```sh
bun test tests/browser/accessibility-names.test.ts
bun test src/window/accessibility/field.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `dist/controls.txt` has a part for each page.
- [ ] No control has a name that hides its visible text.

### M4-S11-T09 Show each status without color

- Size: medium
- Depends on: M4-S11-T08
- Implements: ACC-23, ACC-24, ACC-25
- Read: docs/specs/quality/accessibility.md section 4.4 "Names, roles and status"; docs/specs/window/client-state.md section 4 "Signs for states"
- Files: create `src/window/accessibility/sign.tsx`; create `src/window/accessibility/sign.test.tsx`; change `src/window/navigation/task-graph.tsx`; create `src/window/accessibility/data-text.tsx`; create `tests/browser/accessibility-status.test.ts`; change the window files that the test names

**Goal.** Each status, line of a diff and picture of data gives the same information without color and without sight.

**Steps**
1. `Sign({ word, shape, color, small })` is the one component for a status. It always has the word as text. With `small`, the word is hidden on the screen, and the shape and a text at the focus stay. The shape has `aria-hidden`.
2. Replace each other status mark of the window: states of tables 1 and 2 of Client state, statuses of notes, queue entries, test runs, steps, tasks, hosts and logins.
3. Add a unit test that reads the list of all states and expects a different pair of word and shape for each state of one table.
4. Diff: each added line has `+` and the hidden word "added", each deleted line `-` and "deleted". A selected line has a mark at its side, not only a background. Two versions in the comparison have the names of their agents.
5. Create `DataText({ title, columns, rows })`: a table with a caption, below a control "Show as text". It gives the same data as the picture next to it.
6. Task graph: the list of tasks with their state and "waits for <task>, <task>" and "comes from <task>" is always in the page for a screen reader, and visible after the control. The picture has `role="img"` with a name.
7. Export the rule for later sprints in the comment of `DataText`: a picture of data always has a `DataText` with the same values.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-23: each state has its own word and shape` | `src/window/accessibility/sign.test.tsx` | All rows of tables 1 and 2 of Client state show their word. No two rows of one table have the same word and the same shape, except where the table gives equal words. |
| `ACC-23: no status depends on its color` | `tests/browser/accessibility-status.test.ts` | With all colors removed by a gray filter, each element with a status has a text or a shape in a contrast of 3:1. |
| `ACC-24: each changed line has a sign and a word` | same | In the accessibility tree, each added and deleted line of the diff starts with its word. |
| `ACC-25: the task graph has the same data as text` | same | For a project with 12 tasks and 15 dependencies, the text has each task, state and relation of the state object. |

**Acceptance**

```sh
bun test src/window/accessibility/sign.test.tsx
bun test tests/browser/accessibility-status.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/window/` has one component for a status.
- [ ] `DataText` gets the same data object as its picture, and not a copy.

### M4-S11-T10 Announce what table 1 names

- Size: medium
- Depends on: M4-S11-T04
- Implements: ACC-27, ACC-28, ACC-29, ACC-30, ACC-31
- Read: docs/specs/quality/accessibility.md section 4.5 "Announcements" with table 1
- Files: create `src/window/accessibility/announcer.ts`; create `src/window/accessibility/announcer.test.ts`; create `src/window/accessibility/announce-state.ts`; create `src/window/accessibility/announce-state.test.ts`; change `src/window/client-state/error-message.tsx`; change `src/window/navigation/shell.tsx`

**Goal.** A screen reader says what the person must know at that time, and nothing else.

**Steps**
1. Export `class Announcer` with the constructor `(clock: Clock, write: (type: "polite" | "assertive", text: string) => void)` and `announce(occurrence: Occurrence): void`. `Occurrence` has one kind for each row of table 1: `action-failed`, `connection-lost`, `connection-back`, `new-entry`, `action-result`, `terminal-input-lost`, `result-count` and `turn-ended`. The table gives the type of each one.
2. The shell has two empty regions: `role="status"` and `role="alert"`. They are there from the first load. An equal text two times gets a change that a screen reader speaks, for example an empty text for 50 ms.
3. `new-entry`: collect for 5 seconds after the first one. One entry gives "<agent>: <type>". More give "<n> new entries in the Inbox".
4. In `announce-state.ts`, export `connectAnnouncements(store, announcer)`. It compares each state with the one before. After the first full state and after a recovery, it does not announce old entries as new. A loss gives one text at its start, however long it lasts.
5. `turn-ended` applies only to the conversation that is open and visible. `result-count` comes 1 second after the last change of the search or the filter.
6. Remove `aria-live`, `role="status"` and `role="alert"` from all other parts: the chat, timers, the terminal output with ACC-34 off, progress and the stale mark. Two exceptions stay: the new output of the terminal with ACC-34 on, and the element of a pick in the preview, because the person gave a command for the two.
7. `ErrorMessage` of `src/window/client-state/error-message.tsx` (M4-S2) stays until the person closes it or its cause ends. No error goes away after a time. A message of a success can go away after 10 seconds.
8. Put two switches on the settings page: "Announce new entries" and "Announce the end of a turn", both on at the start. Keep them with `readPreference<T>(name: string, schema: ZodType<T>, start: T): T` and `writePreference(name: string, value: unknown): void` of `src/window/navigation/view-preferences.ts` (M4-S3).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-27: each row of table 1 gives its text and its type` | `src/window/accessibility/announce-state.test.ts` | Each occurrence gives one text with the type of the table. 5 minutes of state updates of working agents give none. |
| `ACC-28: eight entries in 5 seconds are one announcement` | `src/window/accessibility/announcer.test.ts` | With a test clock, the text has the number 8. One more entry after 6 seconds gives a second text. |
| `ACC-29: chat, timers and terminal output are silent` | `src/window/accessibility/announce-state.test.ts` | 100 chat events, 60 seconds of a timer and terminal output give no text. The page has only the two regions and the two exceptions. |
| `ACC-30: an error stays` | `src/window/accessibility/announcer.test.ts` | After 2 minutes of the test clock, the message is on the page. It goes away after the person closes it, and in a second case after its cause ends. |
| `ACC-31: the two switches stop only their announcement` | same | With each switch off, its occurrence gives no text and all others do. |

**Acceptance**

```sh
bun test src/window/accessibility/announce-state.test.ts
bun test src/window/accessibility/announcer.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `role="alert"` is one time in `src/window/`.
- [ ] The announcements have no text of an agent except its name.

### M4-S11-T11 Set the colors and the focus sign

- Size: medium
- Depends on: M4-S11-T09
- Implements: ACC-11, ACC-12, ACC-39, ACC-40, ACC-41
- Read: docs/specs/quality/accessibility.md section 4.7 "Text, contrast and motion"
- Files: create `src/window/accessibility/colors.css`; create `src/window/accessibility/contrast.ts`; create `src/window/accessibility/contrast.test.ts`; create `tests/browser/accessibility-colors.test.ts`; change the CSS files of `src/window/`

**Goal.** Text, signs and the focus are visible in the dark theme, the light theme and the colors of the system.

**Steps**
1. Put all colors as custom properties into `colors.css`, one set for each theme. Each name tells its use: `--text`, `--text-quiet`, `--surface`, `--edge`, `--focus`, `--blue`, `--green`, `--amber`, `--red`, `--gray`, and a `-text` and a `-surface` form of the five. No other CSS file has a color value.
2. In `contrast.ts`, export `contrast(first: string, second: string): number` by the formula of WCAG 2.2, and `colorPairs: { front: string; back: string; use: "text" | "sign" | "edge" | "focus" }[]` with each pair that the window uses.
3. `text` needs at least 4.5, the others at least 3. A quiet text and a text on a selected row are `text`. Colors for the syntax of code and the 16 colors of the terminal are pairs also.
4. Focus: `:focus-visible` has an outline of 2 CSS pixels in `--focus` with a gap of 2 pixels in `--surface`. Remove each `outline: none` without such a replacement. In the terminal and the frame of the preview, the part around it has the outline.
5. Give each region that scrolls a `scroll-padding` with the height of its fixed bars. A message at the edge of the window takes its own place in the layout, or moves the focused element into the visible part.
6. In `@media (forced-colors: active)`, use the names of the system: `Highlight` for the selection, `CanvasText` for signs and edges. A selected item also has a border or a mark. The shapes of the signs use `currentColor`.
7. The browser test reads the computed colors of each text and control on each page of `windowPages` in each theme, with the real background behind it, and compares each pair with the limits.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-39 ACC-40: each pair has its contrast` | `src/window/accessibility/contrast.test.ts` | `contrast("#000", "#fff")` is 21. All pairs of the two themes reach their limit. |
| `ACC-39 ACC-40: the drawn colors reach the limits` | `tests/browser/accessibility-colors.test.ts` | On each page and in each theme, no text is below 4.5, and no large text, sign or edge of a control is below 3. |
| `ACC-11 ACC-12: the focus is visible and not covered` | same | At 320 and 1440 pixels, Tab goes through each page. Each focused element has the outline with 3:1 against its two neighbors, and the element at its center point is this element or a part of it. |
| `ACC-41: the colors of the system keep focus, selection and status` | same | With emulated forced colors, the focused element, the selected row and each sign differ from the elements next to them. |

**Acceptance**

```sh
bun test src/window/accessibility/contrast.test.ts
bun test tests/browser/accessibility-colors.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A search for `#[0-9a-f]{3,8}` in the CSS files finds colors only in `colors.css`.
- [ ] No `outline: none` stays without its own focus sign.

### M4-S11-T12 Follow the text size and the width

- Size: medium
- Depends on: M4-S11-T11
- Implements: ACC-37, ACC-38, ACC-53, ACC-54, ACC-55
- Read: docs/specs/quality/accessibility.md section 4.7 "Text, contrast and motion"
- Files: create `src/window/accessibility/text-size.ts`; create `src/window/accessibility/text-size.test.ts`; create `src/window/accessibility/text-size.css`; create `tests/browser/accessibility-size.test.ts`; change the CSS files of `src/window/`

**Goal.** A person makes the text larger with the browser or with a setting, and no text is cut.

**Steps**
1. Give the root element `font-size: calc(100% * var(--text-scale, 1))`, and each text size in `rem`. The smallest size is 0.75 rem, which is 12 CSS pixels (ACC-53). A lint test reads the CSS files and refuses a `font-size` in `px` and one below 0.75 rem.
2. The terminal and the editor get their size in pixels from the computed size of the root element, at least 12, and change it when the root size changes. The terminal then sends its new number of columns and rows.
3. In `text-size.ts`, export `TEXT_SIZES` from 100 to 200 in steps of 10 (`// ACC-55`), and `setTextSize(percent: number): Outcome<number, "not_valid">`. Keep the value with `readPreference<T>(name: string, schema: ZodType<T>, start: T): T` and `writePreference(name: string, value: unknown): void` of `src/window/navigation/view-preferences.ts` (M4-S3), name `text-size`. Read it before the first render, so that the page does not jump.
4. The settings page has "Text size" with "Smaller", "Larger", the present value and "Usual size".
5. Give no fixed height to an element with text: use `min-height` and line heights without a unit. Long words and paths break with `overflow-wrap: anywhere`. A cut with dots is only for a text that is complete at another place that the keyboard reaches.
6. At a width of 320 CSS pixels, only elements with `data-wide` scroll sideways: a table, a diff, code, the terminal, the task graph and a picture. Each one has a name and `tabIndex={0}`, so that the keys can scroll it.
7. The widths of table 5 of Navigation decide by the CSS width, so that a zoom of 200 % at 1280 pixels gives the layout for 640.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-53 ACC-54: no text is below 12 pixels, and all grow together` | `tests/browser/accessibility-size.test.ts` | At the usual size, no text on a page of `windowPages` is below 12 pixels. With 32 pixels as the size of the browser, each one is two times as large, also in the terminal and the editor. |
| `ACC-55: the setting goes from 100 to 200 in steps of 10` | `src/window/accessibility/text-size.test.ts` | Eleven values are accepted, 95, 105 and 210 are refused, and the value stays after a new start. |
| `ACC-37 ACC-55: nothing is cut at 200 %` | `tests/browser/accessibility-size.test.ts` | With a zoom of 200 % at 1280 pixels, and with the setting at 200 %, no element with text has a `scrollHeight` or a `scrollWidth` above its box without a way to scroll, and no two controls overlap. |
| `ACC-38: the page does not scroll sideways at 320 pixels` | same | On each page, the width of the document is at most 320. Only elements with `data-wide` are wider inside. |

**Acceptance**

```sh
bun test tests/browser/accessibility-size.test.ts
bun test src/window/accessibility/text-size.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No CSS file of `src/window/` has a `font-size` in pixels.
- [ ] The list of the elements with `data-wide` has only the six kinds of step 6.

### M4-S11-T13 Stop motion, enlarge targets and name card values

- Size: medium
- Depends on: M4-S11-T12
- Implements: ACC-42, ACC-43, ACC-45, ACC-46
- Read: docs/specs/quality/accessibility.md sections 4.7 "Text, contrast and motion" and 4.8 "Tables on a narrow screen"
- Files: create `src/window/accessibility/data-table.tsx`; create `src/window/accessibility/data-table.test.tsx`; create `src/window/accessibility/motion.css`; create `tests/browser/accessibility-layout.test.ts`; change the window files that have a table; change the CSS files with `transition` or `animation`

**Goal.** The window is calm for a person who asks for it, each control can be hit, and a table stays a table on a small screen.

**Steps**
1. `DataTable({ caption, columns, rows, narrow })` draws a `table` with `caption` and `th scope="col"`. Each column has a `name` and `important: boolean`.
2. At 760 CSS pixels or less, each row is a card, made by CSS from the same elements. Set the roles `table`, `row` and `cell` explicitly, because a changed `display` removes them. Each value has its column name as visible text before it.
3. A card shows the important values and one control "Show all <n> values of <item>" with `aria-expanded`. Nothing is absent without this control.
4. Use `DataTable` for the Agents page, hosts, projects, logins, the test results, usage and the settings lists. Keep the sort control in `th` with `aria-sort`, and show it as a selection above the cards.
5. `motion.css`: in `@media (prefers-reduced-motion: reduce)`, set `animation: none`, `transition: none` and `scroll-behavior: auto` for all elements. A script that scrolls smoothly asks the same condition. Only a progress sign without a text next to it can move, with the class `progress-only`.
6. Replace each moving sign that has a word next to it by a sign that does not move in this condition.
7. Each control has at least 24 by 24 CSS pixels, or a distance that gives a circle of 24 pixels around its center without another control. A link in a sentence is the exception of WCAG.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-45 ACC-46: each value on a card has its name and can be reached` | `src/window/accessibility/data-table.test.tsx` | A row with ten columns gives a card with the names. After the control, all ten values are there with the same text as in the row. |
| `ACC-45: the table keeps its roles at 320 pixels` | `tests/browser/accessibility-layout.test.ts` | The accessibility tree of the Agents page has a table with rows, and each cell has the name of its column. |
| `ACC-42: reduced motion stops all movement` | same | With the emulated condition, `document.getAnimations()` is empty on each page of `windowPages`, except elements with `progress-only`. A jump to the newest row is immediate. |
| `ACC-43: each control has its area` | same | For each page at 320 and 1280 pixels, the test measures each control and the distance to its neighbors, and prints each one that fails. |

**Acceptance**

```sh
bun test src/window/accessibility/data-table.test.tsx
bun test tests/browser/accessibility-layout.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/window/` has one component for a table with data.
- [ ] Each hidden value of a card has exactly one control that shows it.

### M4-S11-T14 Do the tasks with the keyboard only

- Size: medium
- Depends on: M4-S11-T06, M4-S11-T07, M4-S11-T10, M4-S11-T13
- Implements: ACC-2, ACC-48
- Read: docs/specs/quality/accessibility.md section 6 table 2
- Files: create `tests/browser/accessibility-tasks.test.ts`; create `tests/browser/accessibility-functions.test.ts`; create `src/testing/keyboard.ts`; change the window files that the tests name

**Goal.** A browser test does each task of table 2, and each function of the window, without a pointer.

**Steps**
1. In `keyboard.ts`, export `class Keyboard` with `press(keys: string)`, `type(text: string)`, `focus(): Promise<{ role: string; name: string }>` and `goTo(name: string, role: string)`. `goTo` presses Tab and the arrow keys until the element has the focus, at most 200 times, and fails with the list of what it passed.
2. Block the pointer: the test puts a listener in the capture phase that throws for each `pointerdown` and `mousedown` with `isTrusted: true`. The tests call no `click()` and no `focus()` of the page.
3. Write one test for each of the nine tasks of table 2, with its steps in their sequence: sign in (also with a refused code), start an agent (with one wrong field), answer, read, terminal, review, edit, search and remove (stop it at the end).
4. Use `startWindowServer(options: { state: object; methods: Record<string, unknown> })` of `src/testing/window-server.ts` (M4-S2) with `fullState` of `src/testing/window-pages.ts`. Each test compares the calls that reach the server with the expected ones, and where the focus is at the end.
5. For the functions, take `windowCommands` of `src/window/navigation/commands.ts` and the controls of `listControls` of `src/testing/list-controls.ts`. Each command starts from the quick search. Each control of each page gets the focus with the keys.
6. Correct each part that a test cannot reach. The correction is a control or a key in the table of `src/window/accessibility/shortcuts.ts`, and never a special case for the test.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-48: sign in, start an agent and answer` | `tests/browser/accessibility-tasks.test.ts` | The three tasks end with the calls `workspace.create` and the answer of the entry. The refused code shows its cause, and the wrong field gets the focus. |
| `ACC-48: read, use the terminal and leave it` | same | The last message and the view get the focus. The typed line reaches the terminal, and the next key after the shortcut goes to the navigation. |
| `ACC-48: review, edit, search and stop a removal` | same | The calls are `note.add`, `note.send`, `file.write` and `search`, and there is no `workspace.remove`. |
| `ACC-2: each control and each command can be used with the keys` | `tests/browser/accessibility-functions.test.ts` | For each page of `windowPages`, the set of controls that the keys reach is the set of `listControls`. Each command opens its first step. |

**Acceptance**

```sh
bun test tests/browser/accessibility-tasks.test.ts
bun test tests/browser/accessibility-functions.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each task of table 2 has its name in one test, so that a reader can compare the lists.
- [ ] The tests set no focus by a call of the page.

### M4-S11-T15 Write the records and the exit demonstration of M4

- Size: medium
- Depends on: M4-S11-T14
- Implements: ACC-1, ACC-50, ACC-56, ACC-57
- Read: docs/specs/quality/accessibility.md sections 4.1 "The accessibility target" and 4.9 "The tests", and section 6 table 2; docs/build/roadmap.md section "M4 window" (exit demonstration)
- Files: create `docs/accessibility/wcag.md`; create `docs/accessibility/examinations.md`; create `scripts/check-accessibility-records.ts`; create `scripts/check-accessibility-records.test.ts`; create `scripts/demo/m4.sh`; create `docs/build/m4-window/demo.md`

**Goal.** The results of each criterion and of each examination have one place and one form, and a person can run the exit demonstration.

**Steps**
1. Write `docs/accessibility/wcag.md`: one table row for each criterion of level A and AA of WCAG 2.2, which are 55 (31 of level A and 24 of level AA, without 4.1.1). The columns are number, name, level, result, date, and the test or the reason. The results are `pass`, `fail`, `does not apply` and `not examined`. Name the browser test for each criterion that one shows. A person examines the others.
2. Write `docs/accessibility/examinations.md` with the empty table `Kind | Date | Product version | Screen reader | Browser | System | Person | Task | Result | Notes`. The kind is `release` (ACC-50) or `yearly` (ACC-56). Above it, tell the nine tasks of table 2 and how to add rows. Tell that `Person` can be a role in the place of a name.
3. In `check-accessibility-records.ts`, export `checkWcag(text: string): string[]` and `checkExaminations(text: string, need: { kind: "release" | "yearly"; version?: string; now: number }): string[]`. Each returns a list of problems. A `release` needs nine rows with this product version, one for each task. A `yearly` needs nine rows that are at most 366 days old. An empty table is a problem.
4. The main part takes `--release <version>` and exits with 1 for a problem. Without an argument it examines only the form of the two files. Release sprint M6-S9 calls it with the argument.
5. Create `scripts/demo/m4.sh`. It runs `MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser`, and exits with 1 if this fails. Then it makes a temporary `MINDHEAD_HOME`, starts `mindhead serve` with one workspace of the scripted harness, and prints the sign-in link and `M4 DEMO READY`. Ctrl+C removes the workspace and the directory. With `--check`, it does the same and ends itself after `M4 DEMO READY`.
6. Write `docs/build/m4-window/demo.md` with the manual steps 2 to 7 of the roadmap. Each step has the action, the keys for the second pass, and what the person must see. Step 5 has the text to send to the scripted agent: `$ python3 -m http.server 8000`.
7. Fill the results in `wcag.md` from the tests of this sprint. Leave `not examined` where only a person can tell it.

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
sh scripts/demo/m4.sh --check
bun run check
```

Expected: `3 pass`, `0 fail`; the record check prints `0 problems`; the script prints `M4 DEMO READY` with a link; exit code 0.

**Done when**
- [ ] No row claims a result that nobody examined.
- [ ] `scripts/demo/m4.sh` leaves no process, container or directory after Ctrl+C.

**Out of scope.** The examination itself by a person before the first release (M6-S9).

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
