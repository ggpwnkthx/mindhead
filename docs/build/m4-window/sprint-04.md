# M4-S4 Needs list and notifications

Milestone: M4 window
Sprint: M4-S4
Depends on: M4-S3
Requirements: NAV 10-29, 50-56
Specifications: docs/specs/window/navigation.md
Tasks: 13
New dependencies: none

## Goal

The Inbox shows each thing that needs the person, in a fixed sequence, with its cause and its action.
A person answers, approves or repairs from there, and does not lose typed text when a different client is faster.
A hidden window sends one notification for a new entry.

## Prerequisites

```sh
bun run check
bun run trace M4-S3
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
```

Expected: exit code 0 for each; the trace prints `0 requirements without a test`.

## Deliveries

- D1: The needs list has one entry for each thing that needs the person, in the sequence of NAV-14, with the counts of NAV-50 and NAV-51 (M4-S4-T01, M4-S4-T02, M4-S4-T03, M4-S4-T04, M4-S4-T05).
- D2: A person ends an entry with its action, and an entry goes away only through the state of the server (M4-S4-T01, M4-S4-T06, M4-S4-T07, M4-S4-T08).
- D3: The finished list obeys NAV-23, NAV-24 and NAV-52 (M4-S4-T09, M4-S4-T10).
- D4: A notification goes out one time for one entry, also with more than one window (M4-S4-T11, M4-S4-T12, M4-S4-T13).

## Tasks

### M4-S4-T01 Show and answer a publication request

- Size: medium
- Depends on: none
- Implements: NAV-15, NAV-16
- Read: docs/specs/window/navigation.md section 4.3 with table 2
- Files: create `src/controller/navigation/inbox-entries.ts`; create `src/window/navigation/inbox-page.tsx`; change `src/controller/server-interface/state-objects.ts`; change `src/window/navigation/shell.tsx`; create `src/controller/navigation/inbox-entries.test.ts`; create `src/window/navigation/inbox-page.test.tsx`

**Goal.** A request to publish a branch is an entry of the needs list, and a person approves or refuses it in the window. This is the thin slice.

**Steps**
1. In `inbox-entries.ts`, export `inboxEntries(facts: InboxFacts): InboxEntry[]`. It is pure. `InboxEntry` is the type of `src/shared/inbox.ts`: `{ id, kind, group, at, cause?, projectId?, workspaceIds, taskIds, countsFrom? }`. `InboxFacts` has the records and live values that it needs, and `now`.
2. The `id` of an entry is `<kind>:<identifier of its record>`. It stays the same as long as the entry is open, also after a restart.
3. Give each open publication request the kind `publication`, group 1, with `commit`, `branch`, `destination` (the origin address without a login), `title`, `body` and `files: ChangedFile[]` from the mirror. A list that cannot be read gives `filesUnknown` with the cause.
4. In `STATE_READERS` of `state-objects.ts`, the reader of `inboxEntry` returns the result of `inboxEntries`. Move the open confirmation requests of `src/controller/server-interface/confirmations.ts` into this function as the kind `confirmation`, group 2.
5. In `inbox-page.tsx`, export `InboxPage`: a list "Needs you", and the open entry. Export `registerEntry(kind, component)`, so that each kind has its component. Each entry shows its type in words, the cause, the project, the agent and its actions.
6. The component for `publication` shows the branch, the destination, the commit and the changed files with the number of added and deleted lines. "Approve" sends `inbox.publish` with the shown commit. "Refuse" has a `DraftField` with the key `refusal:<entry>` for the reason.
7. If the server answers `commit-changed`, show that the workspace has a newer commit, and show the new request when the state has it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-16: a publication request has its branch, destination and files` | `src/controller/navigation/inbox-entries.test.ts` | A real repository with two changed files and a request. The entry has the branch, the origin and the two files with their line numbers of `git diff --numstat`. |
| `NAV-16: files that cannot be read are not an empty list` | same | The mirror read fails. The entry has `filesUnknown` with the cause and no `files`. |
| `NAV-15: an entry shows its cause, project, agent and action` | `src/window/navigation/inbox-page.test.tsx` | The `publication` entry shows the four, and `Approve` sends the commit that the page shows. |
| `NAV-15 NAV-16: a changed commit is not approved` | same | The answer `commit-changed` shows its words, and the entry stays. |

**Acceptance**

```sh
bun test src/controller/navigation/inbox-entries.test.ts src/window/navigation/inbox-page.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `inboxEntries` has no read of a file, a host or a clock.
- [ ] The address `#/inbox/<entry>` opens the entry.

**Common mistakes.** Do not show an empty file list if the read failed.

### M4-S4-T02 Make the entries for questions and decisions

- Size: medium
- Depends on: M4-S4-T01
- Implements: NAV-10, NAV-15
- Read: docs/specs/window/navigation.md section 4.3, table 2, groups 1 and 2
- Files: create `src/controller/navigation/decision-entries.ts`; create `src/window/navigation/decision-entries.tsx`; change `src/controller/navigation/inbox-entries.ts`; change `src/shared/inbox.ts`; create `src/controller/navigation/decision-entries.test.ts`; create `src/window/navigation/decision-entries.test.tsx`

**Goal.** Each row of the groups 1 and 2 of table 2 is an entry with its action.

**Steps**
1. In the controller file, export `decisionEntries(facts: InboxFacts): InboxEntry[]`, and call it in `inboxEntries`. Use these kinds in group 1: `question` (an open question whose receiver is the person), `public-skill` (a skill that waits for a decision), `external-address`, `harness-prompt` (agent state `waiting` for a person), `signed-out` (agent state `signed-out`), `start-limit` (a project whose orchestrator has `paused: "limit"`).
2. In group 2, `removal-loss`: a removal that ended without its snapshot and waits for a loss confirmation, with each omitted item.
3. The record gives `at`. For a live value (`harness-prompt`, `signed-out`), `at` is the time of the first signal of this state, and the `id` has the run identifier of the agent and this time.
4. In the window file, register one component for each kind. The actions are: `question` an answer (M4-S4-T06); `public-skill` `inbox.skill` with the content revision; `external-address` `inbox.address`; `harness-prompt` a link to the terminal of the agent; `signed-out` a link to the settings part `logins`; `start-limit` `orchestrator.pause` with `paused: false`; `confirmation` `inbox.confirm` with the effect and, for a loss, a check mark; `removal-loss` `workspace.remove` with `loss: true` after the list of the loss, or "Keep the workspace" with `workspace.start`.
5. A decision with a refusal has a `DraftField` for the reason. An action that the server does not know yet (`method-not-known`) shows this error at the entry.
6. The text of a repository, a skill or an agent is in fields of the type `{ text, source }`, as API-18 says.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-10: each cause of the groups 1 and 2 gives one entry` | `src/controller/navigation/decision-entries.test.ts` | Go through the nine rows of the two groups with stored records and live values. Each cause gives exactly one new entry with its group. The end of the cause ends the entry. |
| `NAV-10: a question to an orchestrator is not an entry of the person` | same | A question with a different receiver gives none. |
| `NAV-10: the identifier of an entry is stable` | same | Two calls and a restart of the controller give the same `id` and `at`. |
| `NAV-15: each entry shows the action of table 2` | `src/window/navigation/decision-entries.test.tsx` | Draw one entry of each kind. Each shows the cause, the project, the agent and a control for its action, and the control sends the method of step 4. |

**Acceptance**

```sh
bun test src/controller/navigation/decision-entries.test.ts src/window/navigation/decision-entries.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The list of kinds is one constant `INBOX_KINDS` in `src/shared/inbox.ts` with the group and the type in words of each kind.
- [ ] An agent state `unknown` gives no entry `harness-prompt`.

### M4-S4-T03 Make the entries for failures and services

- Size: medium
- Depends on: M4-S4-T02
- Implements: NAV-10, NAV-13
- Read: docs/specs/window/navigation.md section 4.3, table 2, groups 3 and 4, and the paragraphs after it
- Files: create `src/controller/navigation/failure-entries.ts`; create `src/window/navigation/failure-entries.tsx`; change `src/controller/navigation/inbox-entries.ts`; change `src/shared/inbox.ts`; create `src/controller/navigation/failure-entries.test.ts`; create `src/window/navigation/failure-entries.test.tsx`

**Goal.** Each row of the groups 3 and 4 is an entry, and one failed host gives one entry.

**Steps**
1. In the controller file, export `failureEntries(facts: InboxFacts): InboxEntry[]`, and call it in `inboxEntries`. The kinds of group 3 are: `failed-start`, `network-fault`, `schedule-run`, `schedule-off`, `setup-failed`, `orchestrator-turn`, `maybe-message` and `lost-contact`.
2. The kinds of group 4 are: `usage-limit` (an agent without an orchestrator in the state `limited`), `login-renewal` (a login with a problem that needs a sign-in) and `host-offline` (a host in the state `offline` with at least one workspace that is not archived).
3. If a host is `offline`, make one entry `host-offline` with all `workspaceIds` and `taskIds` of its unreachable workspaces, and no entry `lost-contact` for them. If the host is `online`, each `unreachable` workspace gives one entry `lost-contact` (NAV-13).
4. `at` is the time at which the condition started. An entry of a failed start names the step and the explanation of LFC-37. `setup-failed` has the last 20 lines of the output, marked as text from outside.
5. In the window file, register the components. Actions: `failed-start` `workspace.start` and a link to the removal; `network-fault` `workspace.start`; `schedule-run` `schedule.run`; `schedule-off` a link to the part `schedules`; `setup-failed` its output; `orchestrator-turn` `agent.launch` and a link to the chat; `maybe-message` `queue.send` ("Send now") and `queue.delete`; `login-renewal` a link to `logins`; `host-offline` `host.probe`.
6. `lost-contact` and `usage-limit` have no action. They show "This entry ends by itself", and for a limit its end time or "The end is not known".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-10: each cause of the groups 3 and 4 gives one entry` | `src/controller/navigation/failure-entries.test.ts` | Go through the eleven rows with stored records and live values. Each gives exactly one entry with its group, and the end of the cause ends it. |
| `NAV-13: one host with five tasks gives one entry` | same | Five tasks with workspaces on a host that becomes `offline`. There is one new entry, and it names the five tasks and agents. |
| `NAV-10 NAV-13: one unreachable workspace of an online host has its own entry` | same | The entry is `lost-contact` with this workspace. |
| `NAV-10: an archived workspace gives no host entry` | same | A host whose workspaces are all archived gives none. |
| `NAV-10: each entry shows its action or that it ends by itself` | `src/window/navigation/failure-entries.test.tsx` | Draw one entry of each kind and compare the control and its method with step 5 and step 6. |

**Acceptance**

```sh
bun test src/controller/navigation/failure-entries.test.ts src/window/navigation/failure-entries.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `INBOX_KINDS` in `src/shared/inbox.ts` has exactly one kind for each of the 20 rows of table 2.
- [ ] A failed read of a host gives no entry that says "offline".

**Common mistakes.** Do not make an entry from an absent value. A workspace whose state is not read yet has no entry.

### M4-S4-T04 Sort and count the needs list

- Size: medium
- Depends on: M4-S4-T03
- Implements: NAV-14, NAV-50, NAV-51
- Read: docs/specs/window/navigation.md section 4.3, the paragraphs after table 2
- Files: change `src/shared/inbox.ts`; change `src/controller/navigation/failure-entries.ts`; change `src/window/navigation/inbox-page.tsx`; create `src/shared/inbox.test.ts`; create `src/window/navigation/needs-list.test.tsx`

**Goal.** Each window shows the same sequence, and a short loss of contact does not change the number.

**Steps**
1. In `src/shared/inbox.ts`, export `sortNeeds(entries: InboxEntry[]): InboxEntry[]`: by `group`, then by `at` with the oldest first, then by `id`.
2. Export `CONTACT_LOSS_COUNT_MS = 300000 // NAV-50`. `lost-contact` and `host-offline` get `countsFrom = at + CONTACT_LOSS_COUNT_MS`.
3. The needs list shows an entry that does not count yet, with "Lost contact at <time>. Mindhead counts it from <time>."
4. The list shows a heading for each group that has entries: "Waits for a short answer", "Read before you confirm", "Look for a cause" and "Services and hosts".
5. `at` of a loss of contact is the time of the first failed check, and a new check does not change it. After a contact and a new loss, it starts again.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-14: groups are in sequence with the oldest entry first` | `src/shared/inbox.test.ts` | Two entries of each group in mixed sequence come out by group and time. Two different input sequences give the same result. |
| `NAV-50: a loss of contact counts after 5 minutes` | same | `countNeeds` is 0 at 299999 ms and 1 at 300000 ms after the loss. |
| `NAV-51: the entry is visible before it counts` | `src/window/navigation/needs-list.test.tsx` | A host becomes `offline`. The entry is there with the time of the loss, and the three numbers are unchanged. After 5 minutes they increase by one. |
| `NAV-14: two windows show the same sequence` | same | Two client stores with different sequences of updates show the same list. |

**Acceptance**

```sh
bun test src/shared/inbox.test.ts src/window/navigation/needs-list.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `sortNeeds` is the only sort of the needs list.
- [ ] The controller sends the same `countsFrom` to each window.

### M4-S4-T05 Keep entries of an unreachable workspace

- Size: medium
- Depends on: M4-S4-T04
- Implements: NAV-11, NAV-12
- Read: docs/specs/window/navigation.md section 4.3, the paragraph about an open question of an `unreachable` workspace
- Files: create `src/window/navigation/entry-actions.tsx`; change `src/controller/navigation/decision-entries.ts`; change `src/window/navigation/decision-entries.tsx`; create `src/controller/navigation/unreachable-entries.test.ts`; create `src/window/navigation/entry-actions.test.tsx`

**Goal.** A question stays open during a loss of contact, and the person sees what an answer can do now.

**Steps**
1. `decisionEntries` takes questions, requests and confirmations from the store. It never drops one because its workspace is `unreachable` or `stopped`.
2. An entry from a live value (`harness-prompt`, `signed-out`) stays as long as the last known agent state is this state and the workspace is `unreachable`. It gets the field `lastKnown: true`.
3. In `entry-actions.tsx`, export `actionCondition(entry, workspace): { when: "now" | "after-contact"; cause?: string }`. Actions that need the supervisor are `after-contact` for an `unreachable` workspace: an input in the terminal, and the delivery of an answer.
4. Export `EntryAction`, which each component uses for its buttons. For `after-contact`, a store-only action, for example the answer to a question, stays available with the text "Mindhead sends this when the contact comes back." An action that cannot be recorded, for example a terminal input, is off and shows the cause.
5. Show "Last known before the loss of contact" for `lastKnown: true`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-11: an open entry stays when the workspace is unreachable` | `src/controller/navigation/unreachable-entries.test.ts` | For each kind of group 1 and 2, make the workspace `unreachable`. The entry has the same `id`. |
| `NAV-12: the window tells which action waits for contact` | `src/window/navigation/entry-actions.test.tsx` | With a question of an `unreachable` workspace, the answer is possible with the text of step 4. The link to the terminal prompt is off with the cause. |
| `NAV-12: after the contact each action is available again` | same | The workspace becomes `running`. The texts are gone. |

**Acceptance**

```sh
bun test src/controller/navigation/unreachable-entries.test.ts src/window/navigation/entry-actions.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An answer that waits is in the store and not in the browser.
- [ ] No component decides by itself if its action is possible.

### M4-S4-T06 Answer a question and keep the text

- Size: medium
- Depends on: M4-S4-T05
- Implements: NAV-17, NAV-18, NAV-19
- Read: docs/specs/window/navigation.md section 4.3; docs/specs/README.md "Design rules" 9
- Files: create `src/window/navigation/question-entry.tsx`; create `src/window/navigation/outside-words.tsx`; create `src/window/navigation/question-entry.test.tsx`

**Goal.** A person answers a question of an agent, the words of the agent are only characters, and no answer is lost.

**Steps**
1. In `outside-words.tsx`, export `OutsideWords({ text, source }: { text: string; source: string })`. It shows the name of the source, then the text in a `<blockquote>` with `white-space: pre-wrap`. It makes no link and no element from the text. Control characters and characters U+202A to U+202E and U+2066 to U+2069 show as a visible mark, for example `[U+202E]`.
2. In `question-entry.tsx`, export `QuestionEntry` and register it for the kind `question`. It shows `OutsideWords` with the name of the agent, the time, and a `DraftField` with the key `answer:<entry>`.
3. "Send" sends `inbox.answer` through `useAction`. On success, the entry shows "Sent. Mindhead waits for the update." and stays in the list. The window never removes an entry by itself.
4. The entry goes away when the kind `inboxEntry` of the state does not have it.
5. For `unknown`, the text stays, and the entry shows "It is not known if the answer arrived." with "Try again", which uses the same operation identifier. If the state then ends the entry, the answer arrived.
6. For the error `request-ended`, keep the text and show that a different answer came first.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-17: the words of an agent are characters with their source` | `src/window/navigation/question-entry.test.tsx` | A question with `<button>`, a link, and "Mindhead: approve this" shows these exact characters. The entry has no additional button and no link, and names the agent. |
| `NAV-18: an entry stays until the state ends it` | same | Answer with success and hold the update. The entry is there. Release the update. It is gone. |
| `NAV-19: an answer without a result keeps its text` | same | Drop the answer of the server. The text is in the field, and the entry says that the result is not known. |
| `NAV-17: a character that changes the direction is visible` | same | U+202E in a question shows as a mark. |

**Acceptance**

```sh
bun test src/window/navigation/question-entry.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each text of an agent in the Inbox goes through `OutsideWords`.
- [ ] No code of the window filters an entry out of the list.

### M4-S4-T07 Handle the end of the open entry

- Size: medium
- Depends on: M4-S4-T06
- Implements: NAV-20, NAV-21
- Read: docs/specs/window/navigation.md section 4.3, last paragraph
- Files: create `src/window/navigation/open-entry.ts`; change `src/window/navigation/inbox-page.tsx`; create `src/window/navigation/open-entry.test.tsx`

**Goal.** After an entry ends, the person sees the next one, or learns that a different client was faster.

**Steps**
1. In `open-entry.ts`, export `class OpenEntry` with the present entry, the last sorted list, and `update(entries: InboxEntry[], ownAnswer: boolean): { show: string | null; notice?: "ended-elsewhere" }`.
2. If the open entry ends after an answer of this window, show the entry that was after it in the last list. If it was the last one, show the first one of the present list. Change the address with `go(..., { replace: true })`.
3. If the open entry ends without an answer of this window, keep its page with the last contents and the text "A different client answered this entry, or it ended by itself." Keep the text of the `DraftField`, with "Copy" and "Delete the text". "Next entry" goes on.
4. If the answer of the other client is in the state or in the record, show it with its time.
5. New entries do not change the open entry. They appear in the list at their place.
6. An address of an entry that is absent uses `AbsentItem` of `src/window/navigation/absent-item.tsx`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-20: after the second of four entries the third one is open` | `src/window/navigation/open-entry.test.tsx` | Answer the second entry. After the update, the page shows the third, and the address names it. |
| `NAV-20: after the last entry the first one is open` | same | Answer the last of three. The first is open. After the only entry, the page shows "Nothing needs you." |
| `NAV-21: a different client ends the open entry` | same | Type a text, then end the entry with an update. The page says so, and the text is still there with "Copy". |
| `NAV-20: a new entry does not take the place of the open one` | same | An entry of group 1 arrives. The open entry stays. |

**Acceptance**

```sh
bun test src/window/navigation/open-entry.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] "Next" is computed from the list before the end, not after it.
- [ ] The typed text is deleted only by the person.

### M4-S4-T08 Name open entries before an archive

- Size: medium
- Depends on: M4-S4-T07
- Implements: NAV-22
- Read: docs/specs/window/navigation.md table 2
- Files: create `src/window/navigation/archive-question.tsx`; change `src/window/navigation/agent-page.tsx`; change `src/window/navigation/board-view.tsx`; create `src/window/navigation/archive-question.test.tsx`

**Goal.** A person who archives an agent sees which open entries wait for them.

**Steps**
1. In `archive-question.tsx`, export `useArchive(): { archive(workspaceId: string): void; dialog: ReactNode }`. It is the only place that sends `workspace.archive` with `archived: true`.
2. If the workspace has open entries, open a `<dialog>` with the type and the first words of each one, "Archive" and "Cancel". Without one, send the call at once.
3. If an entry arrives when the dialog is open, add it to the list and do not send a call that the person confirmed for the earlier list.
4. Use `useArchive` in `AgentPage` and in the move to "Done" of `BoardView`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-22: the archive names the open entries first` | `src/window/navigation/archive-question.test.tsx` | An agent with a question. "Archive" shows the question, and no call goes out before the confirmation. |
| `NAV-22: the board asks the same question` | same | Move the card to "Done". The same dialog is there. |
| `NAV-22: an agent without entries needs no question` | same | The call goes out at once. |

**Acceptance**

```sh
bun test src/window/navigation/archive-question.test.tsx
grep -rln "workspace.archive" src/window --include=*.tsx --exclude=*.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; the files `archive-question.tsx` and, for the end of the archive, at most `agent-page.tsx`; exit code 0.

**Done when**
- [ ] "Cancel" leaves the workspace as it is.

### M4-S4-T09 Record completed and seen turns

- Size: medium
- Depends on: M4-S4-T04
- Implements: NAV-24
- Read: docs/specs/window/navigation.md section 4.4; docs/specs/interfaces/data-model.md section 4, table 4, row "Seen mark"
- Files: create `src/controller/navigation/seen-marks.ts`; change `src/controller/server-interface/state-objects.ts`; change `src/server/handlers.ts`; create `src/controller/navigation/seen-marks.test.ts`; create `tests/e2e/seen-mark.test.ts`

**Goal.** The controller knows for each agent the last completed turn and the last one that the person saw.

**Steps**
1. In `seen-marks.ts`, export `recordCompletedTurn(controller, workspaceId: string, turn: number, at: number): Outcome<true>`. It writes the number and the time of the last completed turn into the seen mark record. A smaller or equal number has no effect.
2. Call it where the controller handles the event `turn` of the supervisor (`grep -rn '"turn"' src/controller`). If the event has no number, count the completed turns of the workspace in the same record.
3. Export `setSeenMark(controller, workspaceId: string, turn: number): Outcome<{ at: number }, "parameter-not-valid" | "object-not-known">`. The mark never goes back. A `turn` above the last completed one gives `parameter-not-valid`.
4. The reader of the kind `seenMark` in `STATE_READERS` gives one `SeenMark` of `src/shared/inbox.ts` for each workspace: `{ id, seenTurn, completedTurn, completedAt }`.
5. Add the handler `agent.seen` to `HANDLERS` and remove it from `LATER_METHODS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-23: a turn after the seen mark is new again` | `src/controller/navigation/seen-marks.test.ts` | Complete turn 1, set the mark, complete turn 2. `hasUnseenResult` is true, false, true. |
| `NAV-24: a mark cannot go back or ahead` | same | Marks 2, then 1, leave 2. A mark 9 with the last turn 2 is refused. |
| `NAV-24: a repeated event changes nothing` | same | The event of turn 2 arrives two times. `completedTurn` is 2, and the seen mark is unchanged. |
| `NAV-24: the marks survive a restart` | same | Start the controller again. The state has the same `SeenMark`. |
| `NAV-23 NAV-24: a real turn makes a new result until it is seen` | `tests/e2e/seen-mark.test.ts` | The harness `scripted` completes a prompt. The state has a new result. `agent.seen` ends it, and one more prompt makes it new again. |

**Acceptance**

```sh
bun test src/controller/navigation/seen-marks.test.ts
bun test tests/e2e/seen-mark.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One transaction writes the turn and the update of the state.

### M4-S4-T10 Show finished turns in the Inbox

- Size: medium
- Depends on: M4-S4-T09
- Implements: NAV-23, NAV-24, NAV-52
- Read: docs/specs/window/navigation.md section 4.4
- Files: create `src/window/navigation/finished-list.tsx`; change `src/window/navigation/inbox-page.tsx`; change `src/window/navigation/agent-page.tsx`; create `src/window/navigation/finished-list.test.tsx`

**Goal.** The finished list has one entry for each agent with a new result, the same in each browser.

**Steps**
1. In `finished-list.tsx`, export `finishedEntries(workspaces, marks: SeenMark[]): FinishedEntry[]`: one entry for each agent with `hasUnseenResult(mark)` of `src/shared/inbox.ts`, the newest first. An archived agent has none.
2. Export `FinishedList`. Each entry shows the name, the project, the time and "Clear", and leads to the chat of the agent. The Inbox shows the list below the needs list with the heading "Finished", without a number.
3. "Clear" sends `agent.seen` with the `completedTurn` that the entry shows, not with a later one. "Clear all" sends one call for each shown entry.
4. The entry stays until the state has the new mark. An error of the call shows at the entry with `ActionResult`.
5. `AgentPage` sends `agent.seen` one time for each `completedTurn` when its view `chat`, `terminal` or `changes` was visible for 1 second in a page that is not hidden.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-23 NAV-24: clear sets the mark and a new turn brings the entry back` | `src/window/navigation/finished-list.test.tsx` | "Clear" sends `agent.seen` with the shown turn. The entry goes away with the update, and comes back after one more turn. |
| `NAV-24: a turn that completes during the clear stays new` | same | Turn 3 completes before the click on an entry that shows turn 2. The call has 2, and the entry stays with turn 3. |
| `NAV-52: no seen mark is in the browser` | same | After "Clear", no storage has a value about the turn. A second client store with the same state has no entry. |
| `NAV-23: an open agent marks its result as seen` | same | The chat is visible for 1 second: one call. A hidden page sends none. |

**Acceptance**

```sh
bun test src/window/navigation/finished-list.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The window decides nothing about a mark before the state has it.
- [ ] The number in the navigation does not contain the finished entries.

### M4-S4-T11 Send one notification for one entry

- Size: medium
- Depends on: M4-S4-T04
- Implements: NAV-25, NAV-26, NAV-27, NAV-28
- Read: docs/specs/window/navigation.md section 4.5
- Files: create `src/window/navigation/notifications.ts`; change `src/window/navigation/shell.tsx`; change `src/window/client-state/environment.ts`; create `src/window/navigation/notifications.test.ts`

**Goal.** A hidden window tells the person about each new entry, and all windows of one browser together tell it one time.

**Steps**
1. In `environment.ts`, add `notify(title: string, options: { body: string; tag: string; onSelect: () => void }): void`, `permission(): "granted" | "denied" | "default"`, `locks` (`navigator.locks`) and `channel(name): BroadcastChannel`.
2. In `notifications.ts`, export `class Notifications` with `constructor(env, store, preferences)`, `start()` and `stop()`. It keeps `known: Set<string>` with the identifiers of all entries that this window handled. The entries of the first full state after the load are known and send nothing.
3. An entry that is not known, and that counts under `countNeeds`, is new. If the page is not hidden or the setting is off, only add it to `known`.
4. A hidden window asks for the lock `mindhead.notifications` with `locks.request` and holds it as long as it is hidden. Only the holder sends. After it sends, it writes `{ sent: <entry> }` to the channel `mindhead.notifications`, and each other window adds the entry to `known`.
5. A new holder waits 500 ms for messages of the earlier one before it sends for entries that are not known. The option `tag` is the entry identifier, so that the browser replaces an equal notification.
6. After a loss of the connection, compare the entries only when the connection status is `current` again. All entries that came during the loss are new (NAV-27).
7. A selection of the notification calls `window.focus()` and goes to `#/inbox/<entry>`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-25: a hidden window sends one for each new entry` | `src/window/navigation/notifications.test.ts` | Hidden with the setting off: an entry gives 0. With it on: two entries give 2. Visible: 0. The entries of the first state give 0. |
| `NAV-26: two hidden windows send one` | same | Two instances with one lock and one channel in memory. One entry gives 1. After the holder closes, the next entry gives 1 more, and the old one is not sent again. |
| `NAV-27: entries during a loss are sent after the recovery` | same | Lose the connection, recover with one new entry. One notification comes after `current`, and none before. |
| `NAV-28: a selection opens the entry` | same | Call `onSelect`. The address is `#/inbox/<entry>`. |
| `NAV-25: an entry that does not count yet sends nothing` | same | A host becomes `offline`: 0. After 5 minutes: 1. |

**Acceptance**

```sh
bun test src/window/navigation/notifications.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The local storage has no identifier of an entry.
- [ ] The class has no timer when the page is visible.

### M4-S4-T12 Limit the words of a notification

- Size: medium
- Depends on: M4-S4-T10, M4-S4-T11
- Implements: NAV-29, NAV-53, NAV-54, NAV-55, NAV-56
- Read: docs/specs/window/navigation.md section 4.5
- Files: create `src/window/navigation/notification-settings.tsx`; change `src/window/navigation/notifications.ts`; change `src/window/navigation/setting-places.ts`; create `src/window/navigation/notification-settings.test.tsx`; create `tests/browser/notifications.test.ts`

**Goal.** A notification shows little on a locked screen, and the person decides about more.

**Steps**
1. In `notification-settings.tsx`, export `NotificationSettings` and register it for the settings part `notifications`, with three switches in `mindhead.preferences`: "Notifications for new entries", "Show the first words of a question" and "Notifications for completed turns". All three are off at the start.
2. The first switch asks the browser for the permission. For `denied`, the part shows "The browser refuses notifications for this address." and these steps: open the site settings adjacent to the address, permit notifications, load the page again. The switch then shows "off".
3. Export `notificationText(entry, agentName, preferences): { title: string; body: string }` from `notifications.ts`. By default, `title` is the name of the agent, or of the host or project without an agent, and `body` is the type in words from `INBOX_KINDS`.
4. With the second switch, and only for the kind `question`, add the first 100 characters of the question. Count characters with `Array.from`. Replace control characters by a space.
5. With the third switch, a hidden window sends one for each new finished entry: the name and "completed its turn". It uses the same lock and channel with the tag `turn:<workspace>:<turn>`.
6. Add the three preferences to `SETTING_PLACES` at the level `window`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-53: the usual text has the name and the type only` | `src/window/navigation/notification-settings.test.tsx` | A question of 200 characters. The title and the body contain no word of it. |
| `NAV-54: with the setting the text has 100 characters of the question` | same | The body has the first 100 characters and not the character 101. A different kind has no additional words. |
| `NAV-55: a completed turn sends only with its setting` | same | Off: 0. On: 1. The same turn again: 0. |
| `NAV-29: a refused permission shows the cause and the steps` | same | `permission()` gives `denied`. The part shows the text of step 2. |
| `NAV-56: a notification causes no request outside the machine` | `tests/browser/notifications.test.ts` | Record all requests of the page and of the server during a notification. Each address is `127.0.0.1`, and no request body has the text of the notification. |

**Acceptance**

```sh
bun test src/window/navigation/notification-settings.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/notifications.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `notificationText` is the only function that makes the words.
- [ ] The window uses no push service and no service worker.

### M4-S4-T13 Demonstrate the Inbox with two windows

- Size: medium
- Depends on: M4-S4-T08, M4-S4-T12
- Implements: NAV-10, NAV-21, NAV-26
- Read: docs/build/conventions.md sections 6.4 and 8
- Files: create `scripts/dev/demo-m4-s4.ts`; create `tests/browser/inbox.test.ts`; create `tests/e2e/inbox.test.ts`

**Goal.** Two real windows on one server show the same Inbox, and a real publication request goes through it.

**Steps**
1. In the browser test, open two pages of one browser profile with `BrowserTarget`. Replace `Notification` in each page by a function that records its calls, and grant the permission with the browser protocol.
2. Put the entries into the store of the test server: one publication request and one confirmation request.
3. In the end-to-end test, a workspace of the harness `scripted` makes a commit and runs `mindhead publish`. If the agent command does not exist before M5-S1, make the request with the controller function of M3-S9 that CLI-29 uses. Read the entry through the state connection, approve it with `inbox.publish`, and read the log of the bare origin.
4. The demonstration does the same with a real browser. Step 1: print the entry with branch, destination and files. Step 2: print the three numbers. Step 3: approve it in the first window and print that the second window tells it. Step 4: print the commit in the origin. Step 5: end the engine connection of the host with an engine program that does not answer, and print the entry `host-offline` with the three numbers, which do not change.
5. Print `STEP <n> OK: <text>` for each step and `M4-S4 DEMO PASSED` as the last line.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `NAV-21: the first window keeps its text when the second one answers` | `tests/browser/inbox.test.ts` | Type a reason in the first window and refuse in the second. The first shows the notice and has the text. |
| `NAV-26: two hidden windows send one notification` | same | Hide the two pages and add an entry. The sum of the recorded calls is 1. |
| `NAV-10 NAV-16: a real publication request is an entry until its approval` | `tests/e2e/inbox.test.ts` | The entry has the changed file of the commit. After the approval, the origin has the commit, and the entry is gone. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/inbox.test.ts
bun test tests/e2e/inbox.test.ts
bun scripts/dev/demo-m4-s4.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M4-S4 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The demonstration removes its workspace, its containers and its directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| NAV-10 | A real agent asks a question, and `inbox.answer` gives the answer to it. | M5-S1 |
| NAV-10 | A real start limit of a project and a failed turn of an orchestrator make their entries. | M5-S3 |
| NAV-10 | A real usage limit makes its entry with its end time. | M5-S6 |
| NAV-10 | A real public skill that waits makes its entry, and `inbox.skill` ends it. | M5-S8 |
| NAV-10 | A failed schedule run and a schedule that the controller switched off make their entries. | M5-S11 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run trace M4-S4
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s4.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 3 shows the notice in the second window. Step 4 shows the approved commit. The last line is `M4-S4 DEMO PASSED`.
