# M4-S10 Search and timeline

Milestone: M4 window
Sprint: M4-S10
Depends on: M4-S9
Requirements: SRC 1-52
Specifications: docs/specs/window/search.md
Tasks: 15
New dependencies: none

## Goal

A person finds what somebody said, also in a workspace that is stopped or removed, and goes from a hit to its place.
Each limit and each source without an answer shows as a search gap, so that "nothing found" is a fact.
The Timeline view shows what occurred in an agent, step by step and turn by turn.

## Prerequisites

Rootless Podman and a Chromium browser are on the machine.

The cards use these exported names of earlier sprints. The `grep` commands show that each one exists.

```sh
bun run check
bun run test:e2e
test -f src/window/navigation/shell.tsx && echo present
grep -c "\brequestSupervisor\b" src/controller/link-messages/requests.ts
grep -c "\bcatalog\b" src/server/catalog.ts
grep -c "\bdefineMethod\b" src/server/catalog.ts
grep -c "\bCheckpointSchema\b" src/shared/server-types.ts
grep -c "\bsendEvent\b" src/supervisor/events.ts
grep -c "\brecordReaders\b" src/supervisor/record-readers.ts
grep -c "\bhandleRequest\b" src/supervisor/request-handlers.ts
grep -c "\bbrowserSuite\b" src/testing/browser.ts
grep -c "\brenderWindow\b" src/testing/render-window.tsx
grep -c "\bstartWindowServer\b" src/testing/window-server.ts
grep -c "\buseConversation\b" src/window/chat/conversation.ts
grep -c "\bgoToHit\b" src/window/chat/go-to-hit.ts
grep -c "\buseClientState\b" src/window/client-state/client-store.ts
grep -c "\bcallServer\b" src/window/client-state/server-call.ts
grep -c "\bTerminalView\b" src/window/client-state/terminal-view.tsx
grep -c "\bagentViews\b" src/window/navigation/agent-page.tsx
grep -c "\bDialog\b" src/window/navigation/dialog.tsx
grep -c "\bpages\b" src/window/navigation/router.ts
```

Expected: `bun run check` exits with 0; `test` prints `present`; each `grep` prints a count above 0.

## Deliveries

- D1: The controller keeps the text of table 1 of Search and the own words of each agent, with their limits and their time (M4-S10-T01, M4-S10-T05, M4-S10-T06).
- D2: A query examines the kept text, the own words and each supervisor that answers (M4-S10-T02, M4-S10-T03).
- D3: The limits of a search hold, and each search gap has a workspace and a cause (M4-S10-T04, M4-S10-T07).
- D4: The Search page shows the hits as text, and a hit opens its place (M4-S10-T08, M4-S10-T09).
- D5: The search for pages and commands works with the keyboard (M4-S10-T10).
- D6: The Timeline view shows steps, turns, gaps, tests and filters (M4-S10-T11, M4-S10-T12, M4-S10-T13, M4-S10-T14).
- D7: `bun scripts/dev/demo-m4-s10.ts` shows a hit in a running, a stopped and a removed workspace (M4-S10-T15).

## Tasks

### M4-S10-T01 Keep the texts of a workspace

- Size: medium
- Depends on: none
- Implements: SRC-9, SRC-10, SRC-11
- Read: docs/specs/window/search.md section 4.1 "What the search examines" with table 1; docs/specs/interfaces/data-model.md table 4 row "Kept text"
- Files: create `src/controller/search/kept-text.ts`; create `src/controller/search/kept-text.test.ts`; create `src/controller/search/keep-sources.ts`; create `src/controller/search/keep-sources.test.ts`

**Goal.** Each text that a person or an agent said through Mindhead is in the store with its author and its time, up to a fixed limit.

**Steps**
1. Export `type KeptKind = "task-prompt" | "message" | "queue" | "question" | "answer" | "report" | "task" | "note" | "last-text"` and `keepText(store, input: { workspaceId: string; key: string; kind: KeptKind; by: string; at: number; text: string }): Outcome<null, "no_workspace">`.
2. `key` identifies the source, for example a delivery identifier. A second call with the same `key` replaces the text. Export `forgetText(store, workspaceId, key)` for a text that no longer waits, for example a sent note.
3. Set `KEPT_TEXT_LIMIT_BYTES = 5 * 1024 * 1024 // SRC-10`, counted in UTF-8 for each workspace. In the same transaction as the new text, delete the oldest texts until the total fits. Cut one text above the limit to its newest bytes, at a full character.
4. Each deletion or cut because of the limit sets the mark `olderAbsent` with the time of the newest text that was lost (SRC-11).
5. In `keep-sources.ts`, export `connectSources(store, events)`. It calls `keepText` in the transaction that stores the source: the task prompt, a delivered message, a queue entry, a waiting note, and the final text of a turn from the link event `turn`.
6. Message queue entry and delivered message of one delivery identifier have the same `key`. Thus the text exists one time.
7. The kinds `question`, `answer`, `report` and `task` have no source before M5. The function accepts them now.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-9: each text has its kind, author and time` | `src/controller/search/kept-text.test.ts` | One text of each of the nine kinds comes back from a new start of the store with the same fields. |
| `SRC-9: each present source keeps its text` | `src/controller/search/keep-sources.test.ts` | A task prompt, a sent message, a queue entry, a note and a turn event give five texts. The delivery of the queue entry changes its kind and adds no text. A sent note goes away from its source. |
| `SRC-10 SRC-11: the newest 5 MiB stay and the loss is recorded` | `src/controller/search/kept-text.test.ts` | Texts of exactly 5242880 bytes stay without a mark. One more text deletes the oldest one and sets the mark with its time. |
| `SRC-11: a failed write leaves the earlier texts` | same | With a store that refuses the write, all earlier texts and the mark are the same as before. |

**Acceptance**

```sh
bun test src/controller/search/kept-text.test.ts
bun test src/controller/search/keep-sources.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No text of a person is in a log line.
- [ ] `keepText` is the only function that writes kept text.

**Out of scope.** The own words from the record of the harness (M4-S10-T05). The sources of M5 (section Carried).

### M4-S10-T02 Search the kept text

- Size: medium
- Depends on: M4-S10-T01
- Implements: SRC-1, SRC-2, SRC-3, SRC-5
- Read: docs/specs/window/search.md section 4.2 "The query"; docs/specs/interfaces/server-interface.md table 17 row `search` and table 16 row `Hit`
- Files: create `src/shared/search-query.ts`; create `src/shared/search-query.test.ts`; create `src/controller/search/search.ts`; create `src/controller/search/search.test.ts`; create `src/server/search-methods.ts`; change `src/server/catalog.ts`

**Goal.** The call `search` finds the texts of the store that contain each word and each phrase of the query.

**Steps**
1. In `src/shared/search-query.ts`, export `parseQuery(text: string): Outcome<SearchQuery, "empty" | "too_long">` with `type SearchQuery = { terms: string[][] }`. A word is a term with one item. A text in double quotes is a term with its words in sequence. An open quote at the end closes there. The limits are 1000 characters and 20 terms.
2. Export `findTerms(text: string, query: SearchQuery): { start: number; end: number }[] | undefined`. It gives `undefined` if one term is absent. Compare with `toLocaleLowerCase("en")` after the Unicode form NFC, and give positions in the original text.
3. A word matches also inside a longer word. Between two words of a phrase, each sequence of white space matches, also a line break with a space and the box characters that a terminal draws at the end of a line.
4. Export `makePassage(text: string, places): { text: string; hit?: boolean }[]` with 60 characters before the first place and at most 400 characters. `snippet` has at most 160 characters.
5. In `search.ts`, export `searchKeptText(store, query: SearchQuery, workspaceIds: string[]): { hits: Hit[] }`. It examines each selected workspace in each stored state, also the removed ones that still have text. Give control back to the event loop after each 1 MiB, so that other requests continue.
6. Create `src/server/search-methods.ts` with the entry `search`, class `Read`, made with `defineMethod({ name, class, params, result, run })` of `src/server/catalog.ts` (M4-S1), and put it into `catalog: readonly CatalogEntry[]` of `src/server/catalog.ts` (M4-S1). An empty query gives `parameter-not-valid`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-1 SRC-2: each word must be there and capital letters do not count` | `src/shared/search-query.test.ts` | `LOGIN "too old"` finds "Your login is too old". It does not find a text with only one of the two, or with "old too". |
| `SRC-3: a phrase continues on the next line` | same | `"too old"` finds "too\n   old" and "too │\n│ old". The places are the ones in the original text. |
| `SRC-1: the places are correct with special letters` | same | A text with `İ`, `é` in two forms and an emoji before the word gives places that cut out exactly the word. |
| `SRC-5: a word is found in a workspace of each stored state` | `src/controller/search/search.test.ts` | A message in workspaces with the seven states, and in a removed one, gives eight hits from the call `search`. |

**Acceptance**

```sh
bun test src/shared/search-query.test.ts
bun test src/controller/search/search.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `search-query.ts` has pure functions only, and the supervisor and the window use the same file.
- [ ] The query never becomes a regular expression or a part of an SQL text without a parameter.

**Common mistakes.** The change to small letters can change the length of a text. Keep a table of positions.

### M4-S10-T03 Search the records in the supervisor

- Size: medium
- Depends on: M4-S10-T02
- Implements: SRC-6, SRC-7, SRC-15, SRC-52
- Read: docs/specs/window/search.md sections 4.1 "What the search examines" and 4.3 "Limits"; docs/specs/interfaces/link-messages.md section "Files and activity" row `search`
- Files: create `src/supervisor/search/search-records.ts`; create `src/supervisor/search/search-records.test.ts`; change `src/controller/search/search.ts`; change `src/controller/search/search.test.ts`; create `tests/e2e/search.test.ts`

**Goal.** A running workspace gives the passages of its own conversation, with the same readers as the chat.

**Steps**
1. Export `searchRecords(deps: { readers; harness: string; home: string; terminals: () => TerminalLines[] }, query: SearchQuery, limit: number): Promise<Outcome<{ hits: RecordHit[]; part: boolean; more: number; readable: boolean }, "not_readable">>`.
2. The readers are `recordReaders: ReadonlyMap<string, RecordReader>` of `src/supervisor/record-readers.ts` (M4-S6). Use the reader of the harness that runs. Only events of the kinds `agent` and `person` are examined. Tool calls, their output and the thoughts of a model are not.
3. Read each record from its end, in blocks. Set `RECORD_LIMIT_BYTES = 16 * 1024 * 1024` and `ALL_RECORDS_LIMIT_BYTES = 48 * 1024 * 1024`, each with `// SRC-15`. Examine the newest records first. If something is left out, `part` is `true`.
4. Use the terminal lines only if there is no reader for the harness or no record. If a record is there and its read fails, return `not_readable`, and do not use the terminal in its place.
5. A hit has `at`, `by`, `kind`, the passage of `makePassage` from `src/shared/search-query.ts`, and for a terminal line `find: { terminal, line, term }`. `line` counts from the start of the history of the terminal. The supervisor sends no text outside the passage.
6. Register the link request `search` with `handleRequest(name: string, params: ZodType, run)` of `src/supervisor/request-handlers.ts` (M2-S5). In `search.ts`, export `searchSupervisors(deps, query, workspaceIds)`. It sends the request with `requestSupervisor(workspaceId: string, name: string, params: object): Promise<Outcome<unknown, string>>` of `src/controller/link-messages/requests.ts` (M2-S5) at the same time to each selected workspace that is `running` and has a link.
7. Check each answer with a schema. A wrong answer counts as an error of this workspace only.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-7: a readable record is used and the terminal is not` | `src/supervisor/search/search-records.test.ts` | A word that is in the record and in the terminal gives one hit with a time and without `find`. Without a record, the hit has the terminal and the line. |
| `SRC-7: a record that cannot be read is an error` | same | A record without the read permission gives `not_readable` and no hit from the terminal. |
| `SRC-15: the newest 16 MiB of a record are examined` | same | A record of 20 MiB with one word near its start and one near its end gives the second word and `part: true`. |
| `SRC-52: each reader of the chat is a reader of the search` | same | For each key of `recordReaders`, a fixture record gives a hit for a word that the reader gives as an `agent` event. |
| `SRC-6: each supervisor in the selection gets the query` | `src/controller/search/search.test.ts` | Three running workspaces, one of them outside the selection, give two requests. A stopped one gets none. |
| `SRC-6 SRC-7: a word of a real agent is found` | `tests/e2e/search.test.ts` | The scripted agent prints a word. `search` gives a hit of this workspace that has a time. |

**Acceptance**

```sh
bun test src/supervisor/search/search-records.test.ts
bun test src/controller/search/search.test.ts
bun test tests/e2e/search.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `2 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] There is one set of readers in the source tree.
- [ ] The search reads only regular files, as the readers do, and follows no symbolic link.

### M4-S10-T04 Join and limit the hits

- Size: medium
- Depends on: M4-S10-T03
- Implements: SRC-4, SRC-8, SRC-14, SRC-16, SRC-17, SRC-18, SRC-22
- Read: docs/specs/window/search.md section 4.3 "Limits"
- Files: create `src/controller/search/join-hits.ts`; create `src/controller/search/join-hits.test.ts`; change `src/controller/search/search.ts`; change `src/controller/search/search.test.ts`; change `src/server/search-methods.ts`

**Goal.** The answer comes in limited time, shows one text one time, and tells how many hits it does not show.

**Steps**
1. Export the pure function `joinHits(hits: SourceHit[]): { hits: Hit[]; more: number }`.
2. Two hits of one workspace are the same if their sources are different, their texts are the same after white space is made equal and marks of Mindhead are removed, and their times differ by less than 2 minutes. Keep the one of the record, because the chat can show it. For cut texts, compare the first 200 characters around the hit.
3. Set `HITS_OF_WORKSPACE = 12` and `HITS_IN_TOTAL = 240`, each with `// SRC-16`. Take the 12 newest hits of each workspace. Above 240, first keep the newest hit of each workspace, then fill with the newest of the others.
4. With more than 240 workspaces, keep the newest hit of the 240 workspaces with the newest hits. `more` tells of the others.
5. `more` is the number of all hits that are not shown, with the `more` of each supervisor. A text that is two times in the sources counts one time.
6. Sort: the hits of one agent stay together, newest first. The agents are in the sequence of their newest hit.
7. Set `SUPERVISOR_LIMIT_MS = 2000 // SRC-14`. In `search.ts`, export `runSearch(deps: { store; clock: Clock; requestSupervisor }, input: { query: string; projectId?: string; workspaceId?: string }): Promise<Outcome<SearchResult, "empty" | "no_project" | "no_workspace">>`. It takes the answers that are there at the limit. A later answer changes nothing.
8. `projectId` selects its workspaces, also the removed ones. `workspaceId` selects one. Neither selects all. An unknown identifier gives `object-not-known`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-4: each selection gives its hits` | `src/controller/search/search.test.ts` | The same word in two projects and three agents gives three, two and one hit. |
| `SRC-8: a text in two sources is one hit` | `src/controller/search/join-hits.test.ts` | A kept message and the record of it 90 seconds later give one hit, the one of the record. The same words 3 minutes later give two. Two equal messages in one source give two. |
| `SRC-14: a slow supervisor does not stop the search` | `src/controller/search/search.test.ts` | With a test clock and one supervisor that answers after 10 seconds, the search ends at 2000 ms with the hits of the others. |
| `SRC-16 SRC-18: 12 of each and 240 in total are shown, with the number of the others` | `src/controller/search/join-hits.test.ts` | 20 hits in each of 25 workspaces give 240 hits, at most 12 of each workspace, and `more` 260. |
| `SRC-17: a workspace with only old hits keeps one` | same | With one workspace whose hits are the oldest, one of them is there. |
| `SRC-22: hits of one agent are together, newest first` | same | Mixed hits of three agents come out in three groups. |

**Acceptance**

```sh
bun test src/controller/search/search.test.ts
bun test src/controller/search/join-hits.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `joinHits` has no access to the store or the clock.
- [ ] The three limits are named constants.

### M4-S10-T05 Store the own words of each turn

- Size: medium
- Depends on: M4-S10-T03
- Implements: SRC-48, SRC-49, SRC-50
- Read: docs/specs/window/search.md sections 4.1 "What the search examines" and 4.4 "Stopped and removed workspaces"; docs/specs/interfaces/link-messages.md section "Files and activity" row `search.words`
- Files: create `src/supervisor/search/own-words.ts`; create `src/supervisor/search/own-words.test.ts`; create `src/controller/search/own-words.ts`; create `src/controller/search/own-words.test.ts`; change `src/controller/search/search.ts`; change `tests/e2e/search.test.ts`

**Goal.** The words of an agent stay in the store after each turn, so that the search finds them when the workspace does not run.

**Steps**
1. In the supervisor, export `readOwnWords(deps, cursor: string | undefined): Promise<Outcome<{ words: { id: string; turn: number; at: number; text: string }[]; cursor: string; more: boolean }, "not_readable" | "no_record">>` and register `search.words`. It gives only events of the kind `agent` from `recordReaders: ReadonlyMap<string, RecordReader>` of `src/supervisor/record-readers.ts` (M4-S6), at most 1 MiB for one answer.
2. The cursor names the record file, the byte position and a hash of the last line before it. If the hash does not match, the record was replaced: start from its beginning. The identifiers prevent double entries.
3. In the controller, export `class OwnWords` with `turnEnded(workspaceId: string): void` and `flush(workspaceId: string): Promise<Outcome<null, string>>`. The link event `turn` calls the first one. It asks with `requestSupervisor(workspaceId: string, name: string, params: object): Promise<Outcome<unknown, string>>` of `src/controller/link-messages/requests.ts` (M2-S5) until `more` is `false`, one request for one workspace at a time.
4. Write the words and the new cursor in one transaction. A failed or late answer changes neither. Try again after the next turn and after each new link. Call `flush` before a stop and before a removal, with a limit of 10 seconds.
5. Keep `current: boolean` for each workspace: `false` from the start of a turn or a failed read, `true` after a complete read behind the last turn. SRC-19 needs it.
6. Set `WORDS_OF_WORKSPACE_LIMIT_BYTES = 16 * 1024 * 1024 // SRC-49` and `WORDS_IN_TOTAL_LIMIT_BYTES = 1024 * 1024 * 1024 // SRC-50`. After a write, delete the oldest words of this workspace, then the oldest words of removed workspaces, then the oldest words of all. Set the mark `olderAbsent` of each workspace that lost words.
7. `searchKeptText` also examines the stored own words, with the source `words`, and `joinHits` joins them with the hits of the record by the identifier of the event.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-48: a failed read loses nothing and adds nothing` | `src/controller/search/own-words.test.ts` | An answer that does not arrive leaves the cursor. The next turn gets the words of the two turns, each one time. A new start between the answer and the write gives the same result. |
| `SRC-49: the newest 16 MiB of one workspace stay` | same | 17 MiB of words give the newest 16 MiB and the mark. |
| `SRC-50: above the total limit, removed workspaces lose their words first` | same | With a total limit that the test sets to 70 MiB, 70 workspaces with 1.1 MiB, 10 of them removed, are at most 70 MiB, and only the removed ones lost words. |
| `SRC-48: the cursor gives only new words` | `src/supervisor/search/own-words.test.ts` | Two reads with an added line between them give the line one time. A replaced file gives all its words. Tool calls are not in the answer. |
| `SRC-48: a word is found after a stop and after a removal` | `tests/e2e/search.test.ts` | After a completed turn, `workspace.stop` and then `workspace.remove`, the same search gives the hit each time. |

**Acceptance**

```sh
bun test src/controller/search/own-words.test.ts
bun test src/supervisor/search/own-words.test.ts
bun test tests/e2e/search.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; `2 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The words are stored as text and never written to a log.
- [ ] The total limit is a parameter of `OwnWords` with the constant as its default.

**Common mistakes.** Do not read the record in the controller. Only the supervisor reads the home volume.

### M4-S10-T06 End the kept text of removed workspaces

- Size: small
- Depends on: M4-S10-T05
- Implements: SRC-12, SRC-13, SRC-51
- Read: docs/specs/window/search.md section 4.4 "Stopped and removed workspaces"; docs/specs/controller/projects.md table 2 row `keptTextDays`
- Files: create `src/controller/search/end-of-text.ts`; create `src/controller/search/end-of-text.test.ts`; change `src/server/search-methods.ts`; create `src/window/search/kept-text-setting.tsx`; create `src/window/search/kept-text-setting.test.tsx`

**Goal.** The text of a removed workspace stays for the time that the person set, and the person can delete it before.

**Steps**
1. Export `endKeptText(store, clock: Clock, days: number): Outcome<string[], "store_failed">`. It deletes the kept text and the own words of each workspace whose removal record is at least `days` times 86400000 ms old. It returns the workspace identifiers.
2. Call it at the start of the controller, then each hour, and after a change of `keptTextDays`. The default is 90 days (SRC-12).
3. Make sure that the removal sequence of a workspace keeps its kept text and own words. With `keptTextDays` 0, it deletes them in the transaction that makes the removal record.
4. `setting.put` with `keptTextDays` accepts an integer from 0 to 3650, and refuses each other value with `parameter-not-valid`.
5. Export `forgetWorkspaceText(store, workspaceId): Outcome<null, "not_removed" | "no_text">` and add the entry `search.forget`, class `Record`. A workspace that is not removed gives `state-not-permitted`.
6. After each deletion, the bytes must leave the database file: use `PRAGMA secure_delete = ON` for the connection and a checkpoint of the write-ahead log.
7. Create `KeptTextSetting` on the settings page: a number field with the days, the sentence "A smaller number deletes older text immediately.", and a confirmation in `Dialog` of `src/window/navigation/dialog.tsx` (M4-S3) if the new value is smaller. The page of a removed workspace has "Delete its text", also with a confirmation.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-12: text stays for 90 days after the removal` | `src/controller/search/end-of-text.test.ts` | With a test clock, a report is there after 89 days. After 91 days, the search has no hit and the bytes of the store files do not contain the word. |
| `SRC-13: a deletion by a person takes the kept text and the own words` | same | After `forgetWorkspaceText`, neither is in the store files. A workspace that is not removed is refused. |
| `SRC-51: the time is from 0 to 3650 days` | same | 0 and 3650 are stored. 3651, -1 and 1.5 are refused. With 0, a removal leaves no text. |
| `SRC-51: a smaller time needs a confirmation` | `src/window/search/kept-text-setting.test.tsx` | 30 in the place of 90 gives no call before the confirmation. 120 gives a call at once. |

**Acceptance**

```sh
bun test src/controller/search/end-of-text.test.ts
bun test src/window/search/kept-text-setting.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The deletion touches no removal record and no saved work.
- [ ] A failed deletion is in the log with the workspace identifier and is tried again at the next hour.

### M4-S10-T07 Report each search gap

- Size: medium
- Depends on: M4-S10-T04, M4-S10-T05
- Implements: SRC-11, SRC-19
- Read: docs/specs/window/search.md section 4.3 "Limits" with table 2
- Files: create `src/controller/search/search-gaps.ts`; create `src/controller/search/search-gaps.test.ts`; change `src/controller/search/search.ts`; change `src/controller/search/search.test.ts`; change `tests/e2e/search.test.ts`

**Goal.** Each part of the sources that a search did not examine is in the answer with its workspace and one cause.

**Steps**
1. Export `type GapCause = "stopped" | "removed" | "no-contact" | "no-answer" | "error" | "part" | "old-text-deleted"` and the pure function `findGaps(workspaces: SearchedWorkspace[]): { workspaceId: string; cause: GapCause }[]`.
2. `SearchedWorkspace` has the shown state, `current` of the own words, `olderAbsent`, and the result of its supervisor: `not_asked`, `answered` (with `part` and `readable`), `late`, `failed` or `no_link`.
3. Give at most one cause for each workspace, the first that applies: `error`, `no-answer`, `no-contact`, `stopped`, `removed`, `part`, `old-text-deleted`.
4. `stopped` and `removed` apply only if the own words are not current. A stopped workspace whose words are all in the store has no gap.
5. `unreachable`, and a `running` workspace without a link, give `no-contact`. `creating`, `stopping`, `error` and `removing` with words that are not current count as `stopped`.
6. A harness without a readable record gives no cause of its own: the terminal is its source. A stopped workspace with such a harness has the gap `stopped`.
7. Put the gaps into the answer of `runSearch`. If the store fails, the call gives an error and no partial answer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-19: each cause of table 2 has its workspace` | `src/controller/search/search-gaps.test.ts` | Seven workspaces with the seven conditions give seven gaps with the correct causes. A workspace with two conditions gives the first one. |
| `SRC-19: a stopped workspace with all its words has no gap` | same | With `current: true`, `stopped` and `removed` give no gap. |
| `SRC-11: deleted text gives the cause old text deleted` | `src/controller/search/search.test.ts` | After 5 MiB and one more message, the search has the gap of this workspace. |
| `SRC-19: one failed answer does not hide the others` | same | A supervisor that gives an error and one that gives a wrong answer are two gaps `error`, and the hits of the third are there. |
| `SRC-19: a stop during a turn gives a gap` | `tests/e2e/search.test.ts` | The link ends during a turn, then the workspace stops. The search has the gap `stopped` for it. |

**Acceptance**

```sh
bun test src/controller/search/search-gaps.test.ts
bun test src/controller/search/search.test.ts
bun test tests/e2e/search.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `6 pass`, `0 fail`; `3 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `findGaps` handles each value of the shown state with `assertNever` in its `default`.
- [ ] No condition that the controller does not know gives "no gap".

### M4-S10-T08 Show the results on the Search page

- Size: medium
- Depends on: M4-S10-T07
- Implements: SRC-4, SRC-20, SRC-21, SRC-23, SRC-24, SRC-25, SRC-26, SRC-27
- Read: docs/specs/window/search.md sections 4.2 "The query" and 4.3 "Limits"
- Files: create `src/window/search/search-page.tsx`; create `src/window/search/search-page.test.tsx`; create `src/window/search/search-results.tsx`; create `src/window/search/search.css`; change `src/window/navigation/router.ts`

**Goal.** The person types words, selects where to search, and gets hits, gaps and failures that cannot be mistaken for each other.

**Steps**
1. Add the page address `#/search?q=<query>&project=<id>&agent=<id>&hit=<n>` to `pages: readonly PageDefinition[]` of `src/window/navigation/router.ts` (M4-S3). The navigation has a link to it.
2. The page has a field, and a selection "All agents", one project or one agent. It calls `search` through `callServer(method: string, params: object): Promise<Outcome<unknown, string>>` of `src/window/client-state/server-call.ts` (M4-S2) 300 ms after the last key, measured with the `Clock`, and immediately after Enter. An empty field gives no call.
3. Give each call a number. Show an answer only if its number is the one of the present query and selection. During a call, keep the old hits with the words "Searching".
4. Show one group for each agent with its name and its shown state. For a stopped or removed workspace, show the state as a sign with a word. A hit has the author, the kind in words, the time, or "Time not known", and the passage.
5. Draw a passage from its parts as text nodes. A part with `hit: true` is a `mark` element. Use `visibleCharacters` of `src/shared/visible-characters.ts`. No part becomes a link or HTML.
6. Show the gaps above the hits: "<agent>: <cause>", with these words: "stopped, and its last words are not stored", "removed, and its last words are not stored", "no contact", "no answer in 2 seconds", "error", "only the newest part was examined", "old text was deleted". Show `more` as "<n> more hits are not shown."
7. Without hits and without gaps, show "No text has these words." Without hits and with gaps, show "No hit in the examined text. Some text was not examined:" and the gaps.
8. On `failure`, show "The search failed" with the words of the error. On `unknown`, show "The search gave no answer". The two have "Try again" and no other sentence about hits.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-23 SRC-24 SRC-26: a hit shows its data, its marks and the state of its workspace` | `src/window/search/search-page.test.tsx` | With `renderWindow(element, options: { state: object; methods: Record<string, unknown> })` of `src/testing/render-window.tsx` (M4-S2), hits of a running, a stopped and a removed workspace show author, kind, time and state. The two words of the query are in `mark` elements. |
| `SRC-25: a passage is only text` | same | A passage with `<img src=x>`, `[a](http://x)` and `http://x` gives no image and no link, and shows these characters. |
| `SRC-20: no hits with a gap does not say that the words are absent` | same | With a gap, the page has the second sentence and the cause, and not "No text has these words." |
| `SRC-21: a failure is not an empty result` | same | An error and a lost answer show their sentences and neither of the two sentences for no hits. |
| `SRC-27: an answer to an old query changes nothing` | same | The answer to the first query arrives after the one to the second. The hits of the second stay. |
| `SRC-4: the selection goes into the call` | same | "One agent" sends `workspaceId`, "One project" sends `projectId`, "All agents" sends neither. |

**Acceptance**

```sh
bun test src/window/search/search-page.test.tsx
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `search-results.tsx` has no `dangerouslySetInnerHTML`.
- [ ] The three results no hits, no hits with gaps, and failure are three branches of one `switch`.

### M4-S10-T09 Open the place of a hit

- Size: medium
- Depends on: M4-S10-T08
- Implements: SRC-28, SRC-29, SRC-30, SRC-31, SRC-32
- Read: docs/specs/window/search.md section 4.5 "From a hit to its place"
- Files: create `src/window/search/hit-place.ts`; create `src/window/search/hit-place.test.ts`; create `src/window/search/hit-steps.tsx`; change `src/window/search/search-page.tsx`; change `src/window/client-state/terminal-view.tsx`; create `tests/browser/search.test.ts`

**Goal.** The person goes from a hit to its message or line and back, and sees the passage and a cause if there is no place.

**Steps**
1. Export the pure function `placeOf(hit: Hit, workspace: { shown: string } | "removed" | "not_known"): { kind: "address"; address: string } | { kind: "passage"; cause: string }`.
2. A hit with a time and a kind that the chat shows gives `#/agents/<id>/chat?at=<time>&find=<words>`. A hit with `find` gives `#/agents/<id>/terminal?terminal=<id>&line=<n>&find=<term>`.
3. A removed workspace gives a passage with "This agent was removed. Its conversation is absent." A waiting note gives "This note is not sent. It is in the view Changes." with a link to that view.
4. The view of the chat reads the address and calls `goToHit(hit: { at: number; words: string }): void` of `src/window/chat/go-to-hit.ts` (M4-S6). If it reports a hit that it cannot show, the reason shows together with the passage. Keep the passage of the selected hit in memory for this, and not in the address.
5. `TerminalView` of `src/window/client-state/terminal-view.tsx` (M4-S5) gets the property `mark?: { line: number; term: string }`. It scrolls to the line and marks it if the line still contains the term. Else the view shows "The terminal no longer has this line." and the passage.
6. Before it opens a place, the page writes the index of the hit into its own address with `history.replaceState`. "Back" then shows the same query, selection and hit, and gives this hit the focus. The page keeps the last answer in memory, so that it does not search again.
7. Create `HitSteps`: in the search of one agent, "Next hit" and "Previous hit" go through the hits in their sequence, with "<n> of <count>", also when the place of a hit is open. At the ends, the control is off.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-28 SRC-30: each kind of hit gives its place or its cause` | `src/window/search/hit-place.test.ts` | A message, a terminal line, a note, a hit of a removed workspace and a hit without a time give the five results. |
| `SRC-28: a page address of a hit opens the message in a new tab` | `tests/browser/search.test.ts` | With `browserSuite(subject: string, tests: (browser: Browser) => void)` of `src/testing/browser.ts` (M4-S2) and `startWindowServer(options: { state: object; methods: Record<string, unknown> })` of `src/testing/window-server.ts` (M4-S2), a hit in event 400 of 500 is visible and marked. The same address in a second tab shows the same message. |
| `SRC-29 SRC-30: a terminal line is marked or its absence is told` | same | A present line has the mark and is visible. After a clear of the terminal, the sentence and the passage are there. |
| `SRC-31: Back shows the same query and hit` | same | After the third hit and "Back", the field has the query and the third hit has the focus. |
| `SRC-32: the controls go through all hits of one agent` | same | Three hits with two steps forward and two back show 1, 2, 3, 2, 1. |

**Acceptance**

```sh
bun test src/window/search/hit-place.test.ts
bun test tests/browser/search.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The page address has no passage in it.
- [ ] `placeOf` handles each hit kind and gives no address for a workspace that is not known.

### M4-S10-T10 Find pages and start commands

- Size: medium
- Depends on: M4-S10-T08
- Implements: SRC-33, SRC-34
- Read: docs/specs/window/search.md section 4.6 "The search for pages and commands"
- Files: create `src/window/search/quick-search.tsx`; create `src/window/search/quick-search.test.tsx`; create `src/window/search/window-items.ts`; create `src/window/search/window-items.test.ts`; create `src/window/navigation/commands.ts`; change `src/window/navigation/shell.tsx`

**Goal.** The person finds each page, agent, project, setting and command by its name with the keyboard.

**Steps**
1. In `commands.ts`, export `windowCommands: readonly WindowCommand[]` with `type WindowCommand = { id: string; name: string; applies(state: ClientState, address: PageAddress): boolean; run(context: CommandContext): void }`. The controls of the pages for a new agent, start, stop, archive, remove, rename, pin, a new shell and a checkpoint call the same `run`.
2. A command with a confirmation opens the same `Dialog` of `src/window/navigation/dialog.tsx` (M4-S3) from its `run`. The search has no confirmation code of its own.
3. In `window-items.ts`, export `listItems(state: ClientState, address: PageAddress): WindowItem[]` from `pages: readonly PageDefinition[]` of `src/window/navigation/router.ts` (M4-S3), the agents, the projects, the settings with their level, and the commands that apply. An agent command has the name of its agent in its text.
4. Export `matchItems(items: WindowItem[], text: string): WindowItem[]`. Each word of the text must be in the name, at each place and without a difference of capital letters. A match at the start of a word comes first. The order is the same for the same input.
5. Create `QuickSearch`. The shortcut Ctrl+Shift+K or ⌘K opens it, and the navigation has a control for it. It is a `combobox` with a `listbox`: arrow keys select, Enter opens, Escape closes and gives the focus back.
6. Its last item is always "Search the conversations for <text>" and opens `#/search?q=<text>`.
7. The items come from `useClientState<T>(select: (state: ClientState) => T): T` of `src/window/client-state/client-store.ts` (M4-S2). With a stale state, show the stale mark in the list. `QuickSearch` calls no method of the server.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-33: each name of the window is found` | `src/window/search/window-items.test.ts` | For a state with two projects, three agents and all settings, each entry of `pages`, `windowCommands` and the settings is in the result for its own name and for its words in the other sequence. |
| `SRC-33: the keyboard alone opens a result` | `src/window/search/quick-search.test.tsx` | The shortcut, three letters, ArrowDown and Enter change the page address. Escape gives the focus back. |
| `SRC-34: a removal has the same question in the two places` | same | "Remove" from the search and from the page of the agent open dialogs with equal text, and neither calls `workspace.remove` before the confirmation. |

**Acceptance**

```sh
bun test src/window/search/window-items.test.ts
bun test src/window/search/quick-search.test.tsx
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each command has one `run`, and no page has a second copy of it.
- [ ] The record of the test server has no call during the entry of the text.

### M4-S10-T11 Show the activity events as steps

- Size: medium
- Depends on: none
- Implements: SRC-35, SRC-36, SRC-37, SRC-47
- Read: docs/specs/window/search.md section 4.7 "The Timeline view" with table 3; docs/specs/window/chat.md section 4 "The fields of an activity event" with table 1
- Files: create `src/window/search/timeline-steps.ts`; create `src/window/search/timeline-steps.test.ts`; create `src/window/search/timeline-view.tsx`; create `src/window/search/timeline-view.test.tsx`; change `src/window/navigation/agent-page.tsx`

**Goal.** The Timeline view shows each activity event at its time with a kind of table 3.

**Steps**
1. Export the pure function `toSteps(events: readonly unknown[]): Step[]` with `type Step = { id: string; at: number; kind: StepKind; title: string; result?: "runs" | "succeeded" | "failed" | "not known"; event?: ActivityEvent; bad?: string }` and `type StepKind = "message" | "command" | "edit" | "read" | "test" | "mindhead" | "other" | "bad"`.
2. `person`, `agent` and `message` give `message`. A `tool` event gives `command` for the tool `command`, `edit` for `edit`, `read` for `read`, `search` and `web`, and `other` for `helper`, `plan` and `other`. Each remaining kind gives `mindhead`.
3. `turn-start` and `turn-end` are not steps. They give the limits of a turn.
4. Check each event alone with `ActivityEventSchema` of `src/shared/server-types.ts` (M4-S1, one schema `<Type>Schema` for each type of table 16 of Server interface). An event that does not match gives a step `bad` with the text "Mindhead cannot read this step", its `id` and its `at` if they are correct, else the time of the event before it.
5. Sort by `at`, then by `id`. A late event goes to its time. An event with the `id` of a known step replaces it at its place.
6. Create `TimelineView({ workspaceId })`. Get the events from `useConversation(workspaceId: string): Conversation` of `src/window/chat/conversation.ts` (M4-S6), the same object as the chat, thus with the same event pages and looks. Put the view into the table `agentViews` of `src/window/navigation/agent-page.tsx` (M4-S3) as the third part of the view Conversation, with the address `#/agents/<id>/timeline`.
7. Draw only the steps near the visible area, with the same row component as the chat. Each step shows its time, kind as a word with a shape, title and result. A press unfolds the full data.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-35: each kind of event has its kind of table 3` | `src/window/search/timeline-steps.test.ts` | One event of each kind and each tool type of Chat gives the expected kind. |
| `SRC-36 SRC-37: a late event goes to its time` | same | Events at 10, 30 and 20 come out as 10, 20, 30. A result for the event at 10 changes this step and not the sequence. |
| `SRC-47: one bad event does not hide the others` | same | An unknown kind between two correct events gives three steps, the second with `bad`. |
| `SRC-47 SRC-35: the view marks the bad step and shows the others` | `src/window/search/timeline-view.test.tsx` | The page has the sentence and the titles of the two correct steps. |

**Acceptance**

```sh
bun test src/window/search/timeline-steps.test.ts
bun test src/window/search/timeline-view.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The Timeline view and the chat share one conversation object for one agent.
- [ ] `toSteps` never throws for a value of `unknown`.

**Out of scope.** Turns (M4-S10-T12), gaps and tests (M4-S10-T13), the filter (M4-S10-T14).

### M4-S10-T12 Group the steps by turn

- Size: medium
- Depends on: M4-S10-T11
- Implements: SRC-38, SRC-39, SRC-40, SRC-41
- Read: docs/specs/window/search.md sections 4.8 "Turns" and 4.9 "Steps without a full record"
- Files: create `src/window/search/timeline-turns.ts`; create `src/window/search/timeline-turns.test.ts`; change `src/window/search/timeline-view.tsx`; change `src/window/search/timeline-view.test.tsx`

**Goal.** Each turn shows its cause and an honest summary, and a step without a result never looks like a success.

**Steps**
1. Export the pure function `groupTurns(steps: Step[], marks: TurnMark[], coverage: "full" | "messages", agentState: string): TimelineGroup[]` with `type TimelineGroup = { cause?: Step; start?: number; durationMs?: number; ended: boolean; steps: Step[]; counts?: Record<StepKind, number>; failed: number; outside: boolean }`.
2. A group starts at a message to the agent, an answer, or a `turn-start` without one of them before it. A second message in one turn of the harness starts a new group. A group ends at `turn-end`, or before the next cause.
3. Steps between two turns, for example a restore, go into a group with `outside: true`, which shows no summary.
4. The duration is the `ms` of `turn-end`, else the difference of the times. An open turn shows "Runs since <time>".
5. In an ended group, a tool call without `ok` gets the result `not known`. Its text is "No result is known". Also use this if the agent state is `exited`, or the workspace is not `running`. In an open turn, the result is `runs`.
6. `failed` counts tool calls with `ok: false` and tests that failed. If a group has steps with the result `not known`, the summary also tells their number.
7. With the coverage `messages`, give no `counts` and no `failed`. The view shows above the groups: "Only messages are here, because <why>." with the field `why` of the event page. A summary then has the start and the duration only.
8. A closed group shows its cause, start, duration, the number of steps of each kind above 0 and "<n> failed". The newest group is open, the others are closed.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-38 SRC-39: two turns have their steps and their summaries` | `src/window/search/timeline-turns.test.ts` | Two turns with known steps and two failures give two groups with the causes, starts, durations and `failed` 2 and 0. A second message in a turn gives a third group. A restore between them is `outside`. |
| `SRC-40: a tool call without a result is known only during the turn` | same | Before `turn-end`, the result is `runs`. After it, and after the exit of the agent, it is `not known`. |
| `SRC-41: messages only gives the cause and no counts` | `src/window/search/timeline-view.test.tsx` | The page has the cause. "0 commands", "0 edits" and "0 failed" are absent. |
| `SRC-39: a summary tells its failures and unknown results` | same | A closed group with 1 failed step and 2 without a result shows the two numbers. |

**Acceptance**

```sh
bun test src/window/search/timeline-turns.test.ts
bun test src/window/search/timeline-view.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No branch gives `succeeded` for an absent `ok`.
- [ ] `counts` is absent, and not 0, if the coverage is `messages`.

### M4-S10-T13 Show gaps, approximate times and tests

- Size: medium
- Depends on: M4-S10-T12
- Implements: SRC-42, SRC-43, SRC-44
- Read: docs/specs/window/search.md sections 4.7 "The Timeline view" and 4.9 "Steps without a full record"
- Files: create `src/supervisor/review/agent-test-runs.ts`; create `src/supervisor/review/agent-test-runs.test.ts`; change `src/controller/search/kept-events.ts`; create `src/controller/search/kept-events.test.ts`; change `src/window/search/timeline-steps.ts`; change `src/window/search/timeline-steps.test.ts`

**Goal.** The person sees where steps are absent, which times are not exact, and which commands were tests as a fact.

**Steps**
1. `kept-events.ts` has the activity events that only the controller knows. Create it if M4-S6 made none. Export `keepEvent(store, workspaceId, event: { kind: string; at: number; approximate?: boolean; data: object }): Outcome<null, "no_workspace">` and set `KEPT_EVENTS_LIMIT = 5000` for each workspace.
2. When the limit deletes events, keep one entry `gap` with the times `from` and `to` of the deleted ones. A further deletion makes it longer. `activity.list` gives it as an event with the kind `gap`.
3. `toSteps` gives a step `gap` at `to`, with the text "Older Mindhead events between <from> and <to> are absent." It is not in a count.
4. The publication, pull request and removal code writes `approximate: true` if the controller found the result during its start or a reconciliation, and not at the time of the event. A step with it shows "About <time>" and the title "Mindhead saw this at <time>."
5. In `agent-test-runs.ts`, export `class AgentTestRuns` with `toolStarted(event)` and `toolEnded(event)`. If the full command text of a structured tool event is equal to the test command of the project, after spaces at its ends are removed, record a `TestRun` with the identifier of the tool event, `by: "agent"`, and the state `passed` or `failed` from `ok`. A text that only contains the command records nothing. Screen text records nothing.
6. Send it with the event `tests` through `sendEvent(name: string, data: object): void` of `src/supervisor/events.ts` (M2-S6). A tool call without a result at the end of the turn gives `not completed`.
7. `toSteps` gets the identifiers of the recorded runs from `tests.list` as a parameter. A `command` step whose identifier is in this set gets the kind `test`. No text of a command decides this.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-42: deleted events leave a gap between the steps` | `src/controller/search/kept-events.test.ts` | 5010 events give the 5000 newest and one `gap` with the times of the first ten. |
| `SRC-42 SRC-43: gaps and approximate times are visible` | `src/window/search/timeline-steps.test.ts` | A `gap` event gives a step with its two times. An event with `approximate` gives a title with "Mindhead saw this". |
| `SRC-43: a publication that the controller finds at its start is approximate` | `src/controller/search/kept-events.test.ts` | With a push that ended while the controller was stopped, the event after the start has `approximate: true`. |
| `SRC-44: only a recorded test run is a test` | `src/supervisor/review/agent-test-runs.test.ts` | With the test command `npm test`, the command `echo "npm test"` records nothing and `npm test` records a run with the state of its result. |
| `SRC-44: the kind comes from the recorded run` | `src/window/search/timeline-steps.test.ts` | Two commands, one with a recorded identifier, give the kinds `command` and `test`. |

**Acceptance**

```sh
bun test src/controller/search/kept-events.test.ts
bun test src/window/search/timeline-steps.test.ts
bun test src/supervisor/review/agent-test-runs.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `5 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No regular expression looks for test programs in a command.
- [ ] The gap has its two times also after a new start of the controller.

**Common mistakes.** `ok` absent is not a failed test.

### M4-S10-T14 Filter the steps

- Size: small
- Depends on: M4-S10-T13
- Implements: SRC-45, SRC-46
- Read: docs/specs/window/search.md section 4.7 "The Timeline view"
- Files: create `src/window/search/timeline-filter.ts`; create `src/window/search/timeline-filter.test.ts`; change `src/window/search/timeline-view.tsx`; change `src/window/search/timeline-view.test.tsx`

**Goal.** The person sees only the steps of a kind, with some words, of one file or with a failure, and knows what the filter did not examine.

**Steps**
1. Export `type StepFilter = { kinds: StepKind[]; words: string; file: string; onlyFailed: boolean }` and the pure function `filterSteps(steps: Step[], filter: StepFilter): Step[]`. All parts must match. An empty part matches each step.
2. `words` uses `parseQuery` and `findTerms` of `src/shared/search-query.ts` on the title, the text, the input and the output of the step. `file` matches a part of the path in the input or the diff of an `edit` or `read` step.
3. `onlyFailed` matches the result `failed`, and not `not known`.
4. Keep the filter in the page address: `#/agents/<id>/timeline?kinds=<list>&words=<text>&file=<path>&failed=1`.
5. The groups of the turns stay and show only the matching steps. A group without a match is absent. The summary of a group keeps its numbers, with "<n> of <m> steps match".
6. `Conversation` tells if older events exist on the server. If there are some, show below the last step: "Older steps are not loaded. The filter did not examine them." with "Load older steps", which loads up to 10 event pages for one press.
7. Without a match, show "No loaded step matches." with this sentence, or "No step matches." if all events are loaded.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-45: each part of the filter gives its steps` | `src/window/search/timeline-filter.test.ts` | For ten known steps, each part alone and two parts together give the expected identifiers. A step with the result `not known` is not a failure. |
| `SRC-46: an empty result tells that older steps are not loaded` | `src/window/search/timeline-view.test.tsx` | With older events on the server, the page has the sentence and the control. After the control, the step with the word shows. |
| `SRC-46: an empty result with all steps loaded says so` | same | The page has "No step matches." and no control to load. |
| `SRC-45: a failed load of older steps keeps the filter` | same | The cause and "Try again" are there, and the shown steps stay. |

**Acceptance**

```sh
bun test src/window/search/timeline-filter.test.ts
bun test src/window/search/timeline-view.test.tsx
bun run check
```

Expected: `1 pass`, `0 fail`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The filter changes no event of the conversation object.
- [ ] The page address gives the same filter after a reload.

### M4-S10-T15 Show the search end to end

- Size: medium
- Depends on: M4-S10-T06, M4-S10-T09, M4-S10-T10, M4-S10-T14
- Implements: SRC-31, SRC-33, SRC-38
- Read: docs/build/conventions.md sections 6.6 and 8
- Files: create `tests/browser/timeline.test.ts`; create `scripts/dev/demo-m4-s10.ts`; change `tests/browser/search.test.ts`

**Goal.** The search and the timeline work in a real browser, and one script shows them with real workspaces.

**Steps**
1. In `timeline.test.ts`, use `browserSuite(subject: string, tests: (browser: Browser) => void)` of `src/testing/browser.ts` (M4-S2) and `startWindowServer(options: { state: object; methods: Record<string, unknown> })` of `src/testing/window-server.ts` (M4-S2) with 3000 activity events in 200 turns.
2. Add to `search.test.ts` one path with the keys only: open the quick search, go to the conversation search, open a hit, and use the "Back" key of the browser.
3. Create `scripts/dev/demo-m4-s10.ts`. It makes a temporary `MINDHEAD_HOME`, starts `mindhead serve` and three workspaces with the scripted harness. Each agent prints the word `heliotrope` in one turn.
4. STEP 1 searches and prints one hit of each workspace. STEP 2 stops the second and removes the third workspace, searches again and prints three hits with their states and no gap.
5. STEP 3 stops the supervisor process of the first workspace with `SIGSTOP`, searches, and prints the gap "no answer in 2 seconds" and the time of the search. STEP 4 searches for an absent word and prints the sentence of the window for no hits with a gap.
6. STEP 5 continues the supervisor and prints the steps of the first turn. STEP 6 deletes the text of the removed workspace, and prints that the search has two hits.
7. The script prints `STEP <n> OK: <text>` for each step and `M4-S10 DEMO PASSED` as the last line. It exits with 1 at the first failure and removes all its workspaces.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-38: a long timeline stays fast and keeps its place` | `tests/browser/timeline.test.ts` | At the start, fewer than 300 step elements are in the page. After older steps load above, the first visible step is at the same place. |
| `SRC-33 SRC-31: the keyboard alone goes to a hit and back` | `tests/browser/search.test.ts` | After the "Back" key, the page has the query and the selected hit. |

**Acceptance**

```sh
bun test tests/browser/timeline.test.ts
bun test tests/browser/search.test.ts
bun scripts/dev/demo-m4-s10.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `5 pass`, `0 fail`; the script prints six lines `STEP <n> OK` and `M4-S10 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script sends `SIGCONT` also if a step fails.
- [ ] The browser tests have no fixed wait.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| SRC-9 | Keep the texts of questions, answers and reports with `keepText`, and find each one with `search`. | M5-S12 |
| SRC-35 | Show a real question, answer and report of an agent as a step of the kind Mindhead. | M5-S12 |
| SRC-9 | Keep the texts of tasks with `keepText`, and find one with `search`. | M5-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run trace M4-S10
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s10.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 2 shows a stopped and a removed workspace with their hits. Step 3 shows the search gap and a time below 3 seconds. The last line is `M4-S10 DEMO PASSED`.
