# M4-S10 Search and timeline

Milestone: M4 window
Sprint: M4-S10
Depends on: M4-S9
Requirements: SRC 1-52
Specifications: docs/specs/window/search.md
Tasks: 20
New dependencies: none

## Goal

A person finds what somebody said, also in a workspace that is stopped or removed, and goes from a hit to its place.
Each limit and each source without an answer shows as a search gap, so that "nothing found" is a fact.
The Timeline view shows what occurred in an agent, step by step and turn by turn.

## Prerequisites

Rootless Podman and a Chromium browser are on the machine.
The `grep` commands show that the main names of earlier sprints exist.

```sh
bun run check
grep -c "listActivity" src/controller/chat/activity-list.ts
grep -c "RECORD_READERS" src/supervisor/chat/record-reader.ts
grep -c "findHit" src/window/chat/find-hit.ts
grep -c "class Conversation" src/window/chat/conversation.ts
grep -c "askWorkspace" src/controller/review/calls.ts
grep -c "SETTING_PLACES" src/window/navigation/setting-places.ts
```

Expected: `bun run check` exits with 0; each `grep` prints a count above 0.

## Deliveries

- D1: The controller keeps the text of table 1 of Search and the own words of each agent, with their limits and their time (M4-S10-T01, M4-S10-T05, M4-S10-T05b, M4-S10-T06, M4-S10-T06b).
- D2: A query examines the kept text, the own words and each supervisor that answers (M4-S10-T02, M4-S10-T03, M4-S10-T03b).
- D3: The limits of a search hold, and each search gap has a workspace and a cause (M4-S10-T04, M4-S10-T07).
- D4: The Search page shows the hits as text, and a hit opens its place (M4-S10-T08, M4-S10-T09).
- D5: The search for pages and commands can be used with the keyboard only (M4-S10-T10).
- D6: The Timeline view shows steps, turns, gaps, tests and filters (M4-S10-T11, M4-S10-T12, M4-S10-T13, M4-S10-T13b, M4-S10-T13c, M4-S10-T14).
- D7: `bun scripts/dev/demo-m4-s10.ts` shows a hit in a running, a stopped and a removed workspace (M4-S10-T15).

## Tasks

### M4-S10-T01 Keep the texts of a workspace

- Size: medium
- Depends on: none
- Implements: SRC-9, SRC-10, SRC-11
- Read: docs/specs/window/search.md section 4.1 "What the search examines" with table 1; docs/specs/interfaces/data-model.md table 4 row "Kept text"
- Files: create `src/controller/search/kept-text.ts`; create `src/controller/search/keep-sources.ts`; change `src/shared/records/kept.ts`; change `src/controller/agent-status/turns.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/search/kept-text.test.ts`; create `src/controller/search/keep-sources.test.ts`
- Gives:
  - `KeptInput` in `src/controller/search/kept-text.ts`: `type KeptInput = { workspaceId: string; key: string; kind: "task-prompt" | "message" | "queue" | "question" | "answer" | "report" | "task" | "note" | "last-text"; by: string; at: number; text: string }`
  - `keepText` in `src/controller/search/kept-text.ts`: `keepText(store: Store, input: KeptInput): Promise<Outcome<true, string>>`
  - `forgetText` in `src/controller/search/kept-text.ts`: `forgetText(store: Store, workspaceId: string, key: string): Promise<Outcome<true, string>>`
  - `olderAbsent` in `src/controller/search/kept-text.ts`: `olderAbsent(store: Store, workspaceId: string): Found<number>`
  - `markOlderAbsent` in `src/controller/search/kept-text.ts`: `markOlderAbsent(tx: Transaction, workspaceId: string, at: number): void`
  - `keepSources` in `src/controller/search/keep-sources.ts`: `keepSources(controller: Controller, workspaceId: string): Promise<Outcome<true, string>>`
  - `KeptTextRecord` in `src/shared/records/kept.ts`: `type KeptTextRecord = { workspaceId: string; number: number; author: string; type: string; at: number; text: string; olderAbsent: boolean; key?: string }`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `keptTextKind` in `src/shared/records/kept.ts`: `const keptTextKind: RecordKind<KeptTextRecord>` (M0-S3-T06c)
  - `reviewNoteKind` in `src/shared/records/kept.ts`: `const reviewNoteKind: RecordKind<ReviewNoteRecord>` (M0-S3-T06c)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `listActivity` in `src/controller/chat/activity-list.ts`: `listActivity(controller: Controller, params: { id: string; cursor?: string; before?: string; limit?: number }): Promise<Outcome<EventPage, ErrorCode>>` (M4-S6-T01)
  - `onStateEvent` in `src/controller/lifecycle/control.ts`: `onStateEvent(controller: Pick<Controller, "lifecycle">, name: string, listener: (workspaceId: string, changes: StateChanges) => void): () => void` (M2-S8-T10)
  - `Controller.queue` in `src/controller/components/start-controller.ts`: `controller.queue: MessageQueue` (M3-S5-T07b)
  - `recordTurn` in `src/controller/agent-status/turns.ts`: `recordTurn(store: Store, workspaceId: string, text: OutsideText, at: number): Promise<Outcome<true>>` (M3-S4-T09b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** Each text that a person or an agent said through Mindhead is in the store with its author and its time, up to a fixed limit.

**Steps**
1. In `kept-text.ts`, export `KeptInput` and `keepText`. `kind` and `by` go into the fields `type` and `author` of the record of `keptTextKind`. Add its optional field `key` in `kept.ts`: it identifies the source (addition to the specification). A second call with the same `key` replaces the text at its number. An equal text writes nothing. `forgetText` deletes the entry of a key.
2. Set `KEPT_TEXT_LIMIT_BYTES = 5 * 1024 * 1024 // SRC-10`, counted in UTF-8 for each workspace. In the same `transact` as the new text, delete the entries with the lowest `at` until the total fits. Cut one text above the limit to its newest bytes, at a full character.
3. The entry with the number 0 has no text and `olderAbsent: true`. Its `at` is the time of the newest text that was deleted or cut because of the limit. `olderAbsent` gives this time, or `ABSENT` without this entry. `markOlderAbsent` writes the entry, if the new time is later. All other entries have `olderAbsent: false`.
4. In `keep-sources.ts`, export `keepSources`. It reads `lifecycle.taskPrompt` of the workspace record, the entries of `controller.queue.list`, each `person` and `message` event of `listActivity`, and the notes of `reviewNoteKind` with the status `waits`. It calls `keepText` for each one, and `forgetText` for a note that is sent or absent.
5. The `key` is `task-prompt`, `delivery-<delivery identifier>` for a queue entry and for its delivered message, `note-<identifier>` for a note, and `event-<id>` for an event without a delivery identifier. Thus a message exists one time.
6. In `turns.ts`, let `recordTurn` call `keepText` with the key `turn-<at>`, the kind `last-text` and the author `agent`, in place of its own write. In `start-controller.ts`, call `keepSources` in a listener of `onStateEvent(controller, "turn", ...)`. The search calls `keepSources` before each query (M4-S10-T02).
7. The kinds `question`, `answer`, `report` and `task` have no source before M5. `keepText` accepts them now.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-9: each text has its kind, author and time` | `src/controller/search/kept-text.test.ts` | One text of each of the nine kinds comes back with the same fields after the store is closed and opened again. |
| `SRC-9: each present source keeps its text` | `src/controller/search/keep-sources.test.ts` | On `startTestController`: a task prompt, a sent message, a queue entry, a note and a `recordTurn` give five entries. After the delivery of the queue entry there are five, and its kind is `message`. After the note is sent, there are four. |
| `SRC-10 SRC-11: the newest 5 MiB stay and the loss is recorded` | `src/controller/search/kept-text.test.ts` | Texts of exactly 5242880 bytes stay without a mark. One more text deletes the oldest one and sets the mark with its time. |
| `SRC-11: a failed write leaves the earlier texts` | same | With a store whose `transact` gives `failure`, the entries and `olderAbsent` are the same as before. |

**Acceptance**

```sh
bun test src/controller/search/kept-text.test.ts src/controller/search/keep-sources.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No text of a person is in a log line.
- [ ] `keepText` is the only function that writes kept text.

**Out of scope.** The own words from the record of the harness (M4-S10-T05). The sources of M5 (section Carried).

### M4-S10-T02 Search the kept text

- Size: medium
- Depends on: M4-S10-T01
- Implements: SRC-1, SRC-2, SRC-3, SRC-5
- Read: docs/specs/window/search.md section 4.2 "The query"; docs/specs/interfaces/server-interface.md table 17 row `search` and table 16 row `Hit`
- Files: create `src/shared/search-query.ts`; create `src/controller/search/search.ts`; create `src/controller/search/calls.ts`; change `src/controller/server-interface/state.ts`; create `src/shared/search-query.test.ts`; create `src/controller/search/search.test.ts`
- Gives:
  - `SearchQuery` in `src/shared/search-query.ts`: `type SearchQuery = { terms: string[][] }`
  - `parseQuery` in `src/shared/search-query.ts`: `parseQuery(text: string): Outcome<SearchQuery, "empty" | "too_long">`
  - `SearchMatch` in `src/shared/search-query.ts`: `type SearchMatch = { start: number; end: number }`
  - `findTerms` in `src/shared/search-query.ts`: `findTerms(text: string, query: SearchQuery): SearchMatch[] | undefined`
  - `makePassage` in `src/shared/search-query.ts`: `makePassage(text: string, places: SearchMatch[], limit: number): { text: string; hit?: boolean }[]`
  - `SourceHit` in `src/controller/search/search.ts`: `type SourceHit = Hit & { from: "kept" | "words" | "record" | "terminal"; eventId?: string }`
  - `searchKeptText` in `src/controller/search/search.ts`: `searchKeptText(controller: Controller, query: SearchQuery, workspaceIds: string[]): Promise<SourceHit[]>`
  - `searchHandlers` in `src/controller/search/calls.ts`: `searchHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `Hit` in `src/shared/api/agent-view.ts`: `type Hit = { workspaceId: string; by: string; source?: string; kind: string; at?: number; snippet: { text: string; hit?: boolean }[]; passage: { text: string; hit?: boolean }[]; find?: { terminal: string; line: number; term: string } }` (M3-S10-T14)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `keptTextKind` in `src/shared/records/kept.ts`: `const keptTextKind: RecordKind<KeptTextRecord>` (M0-S3-T06c)
  - `keepSources` in `src/controller/search/keep-sources.ts`: `keepSources(controller: Controller, workspaceId: string): Promise<Outcome<true, string>>` (M4-S10-T01)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `createCallTarget` in `src/controller/server-interface/call-target.ts`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget` (M3-S1-T08)
  - `viewHandlers` in `src/controller/agent-status/view-calls.ts`: `viewHandlers(controller: Controller): Map<string, Handler>` (M3-S10-T14b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** The call `search` finds the texts of the store that contain each word and each phrase of the query.

**Steps**
1. In `search-query.ts`, export `parseQuery`. A word is a term with one item. A text in double quotes is a term with its words in sequence. An open quote at the end closes there. The limits are 1000 characters and 20 terms.
2. Export `findTerms`. It gives `undefined` if one term is absent, else each place of each term, sorted. Compare with `toLocaleLowerCase("en")` after the Unicode form NFC, and give positions in the original text.
3. A word matches also inside a longer word. Between two words of a phrase, each sequence of white space matches, also a line break and the characters U+2500 to U+257F, which a terminal draws at the end of a line.
4. Export `makePassage`. It starts 60 characters before the first place and has at most `limit` characters: 400 for `passage` and 160 for `snippet` of a `Hit`.
5. In `search.ts`, export `searchKeptText`. It examines each given workspace in each stored state, also a removed one that still has text. After each 1 MiB, wait for `setImmediate`, so that other requests continue.
6. In `src/controller/search/calls.ts`, export `searchHandlers` with the handler `search`. It calls `keepSources` for each workspace that is not removed, then `searchKeptText`. For `empty` and `too_long` it gives `parameter-not-valid`. For now, `gaps` is empty and `more` is 0. In `state.ts`, join this map and omit the thin `search` entry of `viewHandlers`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-1 SRC-2: each word must be there and capital letters do not count` | `src/shared/search-query.test.ts` | `LOGIN "too old"` finds "Your login is too old". It does not find a text with only one of the two, or with "old too". |
| `SRC-3: a phrase continues on the next line` | same | `"too old"` finds "too\n   old" and "too │\n│ old". The places are the ones in the original text. |
| `SRC-1: the places are correct with special letters` | same | A text with `İ`, `é` in two forms and an emoji before the word gives places that cut out exactly the word. |
| `SRC-5: a word is found in a workspace of each stored state` | `src/controller/search/search.test.ts` | A message in workspaces with the seven states, and in a removed one, gives eight hits from the call `search`. |

**Acceptance**

```sh
bun test src/shared/search-query.test.ts src/controller/search/search.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `search-query.ts` has pure functions only, and the supervisor and the window use the same file.
- [ ] The query never becomes a regular expression or a part of an SQL text without a parameter.

**Common mistakes.** The change to small letters can change the length of a text. Keep a table of positions.

### M4-S10-T03 Search the records in the supervisor

- Size: medium
- Depends on: M4-S10-T02
- Implements: SRC-7, SRC-15, SRC-52
- Secondary: SRC-6
- Read: docs/specs/window/search.md sections 4.1 "What the search examines" and 4.3 "Limits"; docs/specs/interfaces/link-messages.md section "Files and activity" row `search`
- Files: create `src/shared/link/search-link.ts`; create `src/supervisor/search/search-records.ts`; change `src/shared/link/catalog.ts`; change `src/supervisor/supervisor.ts`; create `src/supervisor/search/search-records.test.ts`
- Gives:
  - `SearchRecordHit` in `src/shared/link/search-link.ts`: `type SearchRecordHit = { id: string; at?: number; by: string; kind: string; snippet: { text: string; hit?: boolean }[]; passage: { text: string; hit?: boolean }[]; find?: { terminal: string; line: number; term: string } }`
  - `RecordAnswer` in `src/shared/link/search-link.ts`: `type RecordAnswer = { hits: SearchRecordHit[]; part: boolean; more: number; readable: boolean }`
  - `RecordSearchDeps` in `src/supervisor/search/search-records.ts`: `type RecordSearchDeps = { reader: ChatRecordReader | undefined; directory: string; pattern: string; terminals: () => Promise<{ terminal: string; lines: string[] }[]> }`
  - `searchRecords` in `src/supervisor/search/search-records.ts`: `searchRecords(deps: RecordSearchDeps, query: SearchQuery, limit: number): Promise<Outcome<RecordAnswer, "not_readable">>`
- Uses:
  - `ChatRecordReader` in `src/supervisor/chat/record-reader.ts`: `interface ChatRecordReader { id: string; directory: string; pattern: string; read(line: Record<string, unknown>): RecordItem[] }` (M4-S6-T04)
  - `RECORD_READERS` in `src/supervisor/chat/record-reader.ts`: `const RECORD_READERS: Map<string, ChatRecordReader>` (M4-S6-T04)
  - `openRecordFiles` in `src/supervisor/chat/record-files.ts`: `openRecordFiles(directory: string, pattern: string): Promise<Outcome<{ files: RecordFile[]; skipped: number }, "no_permission" | "absent" | "not_a_directory">>` (M4-S6-T03)
  - `linesBackward` in `src/supervisor/chat/record-lines.ts`: `linesBackward(file: RecordFile, from: number, budget: ReadBudget): AsyncGenerator<{ offset: number; text: string }, "start" | "budget">` (M4-S6-T03)
  - `parseLine` in `src/supervisor/chat/record-lines.ts`: `parseLine(text: string): Outcome<Record<string, unknown>, "not_an_object">` (M4-S6-T03)
  - `SearchQuery` in `src/shared/search-query.ts`: `type SearchQuery = { terms: string[][] }` (M4-S10-T02)
  - `findTerms` in `src/shared/search-query.ts`: `findTerms(text: string, query: SearchQuery): SearchMatch[] | undefined` (M4-S10-T02)
  - `makePassage` in `src/shared/search-query.ts`: `makePassage(text: string, places: SearchMatch[], limit: number): { text: string; hit?: boolean }[]` (M4-S10-T02)
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void>; input(id: string): Found<InputTarget> }` (M2-S6-T07)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `makeLinkPair` in `src/testing/link-pair.ts`: `makeLinkPair(options?: { cutAt?: number; owner?: OwnershipRecord }): Promise<LinkPair & { ownerFile: string; connectAs(controllerId: string): Promise<Outcome<WorkspaceLink>> }>` (M2-S9-T04)

**Goal.** A running workspace gives the passages of its own conversation, with the same readers as the chat.

**Steps**
1. In `search-link.ts`, export the two types with their schemas. In `LINK_CATALOG`, replace the schemas of `search`: the parameters are `{ query: SearchQuery, limit: 1 to 50, harness: string }`, and the answer is `RecordAnswer`.
2. In `search-records.ts`, export `searchRecords`. Read the files of `openRecordFiles` from the newest one, each with `linesBackward`. Examine only the events `agent` and `person` that `reader.read` gives. Do not examine tool calls and their output.
3. Set `RECORD_LIMIT_BYTES = 16 * 1024 * 1024` and `ALL_RECORDS_LIMIT_BYTES = 48 * 1024 * 1024`, each with `// SRC-15`. If something is left out, `part` is `true`. After `limit` hits, count the others in `more`.
4. Use the terminal lines only if `reader` is `undefined` or `openRecordFiles` gives `absent`. `readable` is then `false`. If a record is there and its read fails, return `not_readable`, and do not use the terminal.
5. `id` of a hit is the identifier of the event. A hit of a terminal has no `at`, and has `find` with the terminal, the line from the start of the history and the found text. No text outside of the passage goes on the link.
6. In `startSupervisor`, set the handler of `search`. It replaces the thin search handler of M3-S10-T14. The reader is that of `RECORD_READERS` for the parameter `harness`, with its directory below the home directory. `terminals` gives the newest 2000 lines of each terminal of `Terminals`, as the handler of `term.read` reads them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-7: a readable record is used and the terminal is not` | `src/supervisor/search/search-records.test.ts` | A word that is in the record and in the terminal gives one hit with `at` and without `find`. Without a record, the hit has `find` with the terminal `main` and the line 3. |
| `SRC-7: a record that cannot be read is an error` | same | A record without the read permission gives `not_readable` and no hit from the terminal. |
| `SRC-15: the newest 16 MiB of a record are examined` | same | A record of 20 MiB with one word near its start and one near its end gives the second word and `part: true`. |
| `SRC-52: each reader of the chat is a reader of the search` | same | For each key of `RECORD_READERS`, a fixture record gives a hit for a word that this reader gives as an `agent` event. |
| `SRC-6: the supervisor answers the query of the link` | same | The link of `makeLinkPair()` sends `search` with the harness `scripted`. The answer matches the schema in `LINK_CATALOG`, with `readable: false`, because the machine has no record. |

**Acceptance**

```sh
bun test src/supervisor/search/search-records.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] There is one set of readers in the source tree.
- [ ] The search reads only regular files, as the readers do, and follows no symbolic link.

**Out of scope.** The request of the controller (M4-S10-T03b).

### M4-S10-T03b Ask each supervisor for its hits

- Size: small
- Depends on: M4-S10-T03
- Implements: SRC-6
- Secondary: SRC-7
- Read: docs/specs/window/search.md section 4.1 "What the search examines"
- Files: change `src/controller/search/search.ts`; change `src/controller/search/calls.ts`; change `src/controller/search/search.test.ts`; create `tests/e2e/search.test.ts`
- Gives:
  - `SupervisorResult` in `src/controller/search/search.ts`: `type SupervisorResult = { workspaceId: string; result: "answered"; answer: RecordAnswer } | { workspaceId: string; result: "late" | "failed" | "no_link" }`
  - `AskSearch` in `src/controller/search/search.ts`: `type AskSearch = (workspaceId: string, query: SearchQuery, limit: number) => Promise<Outcome<unknown, string>>`
  - `searchSupervisors` in `src/controller/search/search.ts`: `searchSupervisors(ask: AskSearch, query: SearchQuery, workspaceIds: string[]): Promise<SupervisorResult[]>`
- Uses:
  - `askWorkspace` in `src/controller/review/calls.ts`: `askWorkspace(controller: Controller, workspaceId: string, method: string, params: object, refused: ErrorCode): Promise<Outcome<unknown, ErrorCode>>` (M4-S7-T01b)
  - `RecordAnswer` in `src/shared/link/search-link.ts`: `type RecordAnswer = { hits: SearchRecordHit[]; part: boolean; more: number; readable: boolean }` (M4-S10-T03)
  - `SearchQuery` in `src/shared/search-query.ts`: `type SearchQuery = { terms: string[][] }` (M4-S10-T02)
  - `searchHandlers` in `src/controller/search/calls.ts`: `searchHandlers(controller: Controller): Map<string, Handler>` (M4-S10-T02)
  - `SourceHit` in `src/controller/search/search.ts`: `type SourceHit = Hit & { from: "kept" | "words" | "record" | "terminal"; eventId?: string }` (M4-S10-T02)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)

**Goal.** The search asks each running workspace in the selection at the same time, and one bad answer has no effect on the others.

**Steps**
1. In `search.ts`, export `AskSearch`, `SupervisorResult` and `searchSupervisors`. It calls `ask` for all given workspaces at the same time with the limit 50, and waits for all results.
2. Check each answer with the schema of `RecordAnswer`. An answer that does not match, and each `failure`, is `failed`. The failure `workspace-no-answer` is `no_link`. An `unknown` is `late`.
3. In `calls.ts`, make `AskSearch` with `askWorkspace(controller, workspaceId, "search", { query, limit, harness }, "parameter-not-valid")`. `harness` is that of the settings in the workspace record. Call `searchSupervisors` only for the workspaces with the state `running`.
4. Make a `SourceHit` from each `SearchRecordHit`: `workspaceId`, `eventId` from its `id`, and `from` with `record` or `terminal`. Put them behind the hits of the store.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-6: each supervisor in the selection gets the query` | `src/controller/search/search.test.ts` | Three running workspaces, one of them outside the selection, give two calls of `ask`. A stopped one gives none. |
| `SRC-6: a wrong answer belongs to one workspace` | same | An answer `{ hits: "x" }` gives `failed` for this workspace, and the hits of the other two are there. |
| `SRC-6 SRC-7: a word of a real agent is found` | `tests/e2e/search.test.ts` | The scripted agent prints the word `heliotrope`. `search` through the field `client` of the workspace gives one hit of this workspace with `at`. |

**Acceptance**

```sh
bun test src/controller/search/search.test.ts
bun test tests/e2e/search.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The supervisor gets the parsed query, not the text of the person.

### M4-S10-T04 Join and limit the hits

- Size: medium
- Depends on: M4-S10-T03b
- Implements: SRC-4, SRC-8, SRC-14, SRC-16, SRC-17, SRC-18, SRC-22
- Read: docs/specs/window/search.md section 4.3 "Limits"
- Files: create `src/controller/search/join-hits.ts`; change `src/controller/search/search.ts`; change `src/controller/search/calls.ts`; change `src/controller/search/search.test.ts`; create `src/controller/search/join-hits.test.ts`
- Gives:
  - `joinHits` in `src/controller/search/join-hits.ts`: `joinHits(hits: SourceHit[]): { hits: Hit[]; more: number }`
  - `SearchDeps` in `src/controller/search/search.ts`: `type SearchDeps = { controller: Controller; clock: Clock; ask: AskSearch }`
  - `SearchInput` in `src/controller/search/search.ts`: `type SearchInput = { query: string; projectId?: string; workspaceId?: string }`
  - `SearchResult` in `src/controller/search/search.ts`: `type SearchResult = { hits: Hit[]; gaps: { workspaceId: string; cause: string }[]; more: number; tookMs: number }`
  - `runSearch` in `src/controller/search/search.ts`: `runSearch(deps: SearchDeps, input: SearchInput): Promise<Outcome<SearchResult, "empty" | "too_long" | "no_project" | "no_workspace">>`
- Uses:
  - `SourceHit` in `src/controller/search/search.ts`: `type SourceHit = Hit & { from: "kept" | "words" | "record" | "terminal"; eventId?: string }` (M4-S10-T02)
  - `Hit` in `src/shared/api/agent-view.ts`: `type Hit = { workspaceId: string; by: string; source?: string; kind: string; at?: number; snippet: { text: string; hit?: boolean }[]; passage: { text: string; hit?: boolean }[]; find?: { terminal: string; line: number; term: string } }` (M3-S10-T14)
  - `AskSearch` in `src/controller/search/search.ts`: `type AskSearch = (workspaceId: string, query: SearchQuery, limit: number) => Promise<Outcome<unknown, string>>` (M4-S10-T03b)
  - `searchKeptText` in `src/controller/search/search.ts`: `searchKeptText(controller: Controller, query: SearchQuery, workspaceIds: string[]): Promise<SourceHit[]>` (M4-S10-T02)
  - `searchSupervisors` in `src/controller/search/search.ts`: `searchSupervisors(ask: AskSearch, query: SearchQuery, workspaceIds: string[]): Promise<SupervisorResult[]>` (M4-S10-T03b)
  - `searchHandlers` in `src/controller/search/calls.ts`: `searchHandlers(controller: Controller): Map<string, Handler>` (M4-S10-T02)
  - `keepSources` in `src/controller/search/keep-sources.ts`: `keepSources(controller: Controller, workspaceId: string): Promise<Outcome<true, string>>` (M4-S10-T01)
  - `parseQuery` in `src/shared/search-query.ts`: `parseQuery(text: string): Outcome<SearchQuery, "empty" | "too_long">` (M4-S10-T02)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `removalKind` in `src/shared/records/runs.ts`: `const removalKind: RecordKind<RemovalRecord>` (M0-S3-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The answer comes in limited time, shows one text one time, and tells how many hits it does not show.

**Steps**
1. In `join-hits.ts`, export the pure function `joinHits`. Two hits of one workspace are the same if their `from` is different, their `at` differ by less than 120000 ms, and their passages are equal after white space is made equal. Compare the first 200 characters around the first hit part.
2. Keep the hit with `from` `record`, because the chat can show it, then `words`, then `kept`. Two hits with the same `eventId` are the same.
3. Set `HITS_OF_WORKSPACE = 12` and `HITS_IN_TOTAL = 240`, each with `// SRC-16`. Take the 12 newest hits of each workspace. Above 240, first keep the newest hit of each workspace, then fill with the newest of the others. With more than 240 workspaces, keep the newest hit of the 240 workspaces with the newest hits.
4. `more` is the number of all joined hits that are not shown. The hits of one agent stay together, the newest first, and the agents are in the sequence of their newest hit. A hit without `at` stands after all others of its agent.
5. Set `SUPERVISOR_LIMIT_MS = 2000 // SRC-14`. In `search.ts`, export `runSearch`. It calls `keepSources`, `searchKeptText`, `searchSupervisors` and `joinHits`. At the limit, measured with `clock.after`, each workspace without an answer is `late`. A later answer changes nothing.
6. Add the field `more` of each `RecordAnswer` to `more`.
7. `projectId` selects its workspaces, also the removed ones. `workspaceId` selects one. Neither selects all. The handler `search` calls `runSearch`, and gives `object-not-known` for `no_project` and `no_workspace`.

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
bun test src/controller/search/search.test.ts src/controller/search/join-hits.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `joinHits` has no access to the store or the clock.
- [ ] The three limits are named constants.

### M4-S10-T05 Read the own words in the supervisor

- Size: medium
- Depends on: M4-S10-T03
- Implements: none
- Secondary: SRC-48, SRC-52
- Read: docs/specs/window/search.md section 4.1 "What the search examines"; docs/specs/interfaces/link-messages.md section "Files and activity" row `search.words`
- Files: change `src/shared/link/search-link.ts`; create `src/supervisor/search/own-words.ts`; change `src/shared/link/catalog.ts`; change `src/supervisor/supervisor.ts`; create `src/supervisor/search/own-words.test.ts`
- Gives:
  - `OwnWordsAnswer` in `src/shared/link/search-link.ts`: `type OwnWordsAnswer = { words: { id: string; turn: number; at: number; text: string }[]; cursor: string; more: boolean }`
  - `WordsDeps` in `src/supervisor/search/own-words.ts`: `type WordsDeps = { reader: ChatRecordReader | undefined; directory: string; pattern: string }`
  - `readOwnWords` in `src/supervisor/search/own-words.ts`: `readOwnWords(deps: WordsDeps, cursor: string | undefined): Promise<Outcome<OwnWordsAnswer, "not_readable" | "no_record">>`
- Uses:
  - `ChatRecordReader` in `src/supervisor/chat/record-reader.ts`: `interface ChatRecordReader { id: string; directory: string; pattern: string; read(line: Record<string, unknown>): RecordItem[] }` (M4-S6-T04)
  - `RECORD_READERS` in `src/supervisor/chat/record-reader.ts`: `const RECORD_READERS: Map<string, ChatRecordReader>` (M4-S6-T04)
  - `openRecordFiles` in `src/supervisor/chat/record-files.ts`: `openRecordFiles(directory: string, pattern: string): Promise<Outcome<{ files: RecordFile[]; skipped: number }, "no_permission" | "absent" | "not_a_directory">>` (M4-S6-T03)
  - `linesForward` in `src/supervisor/chat/record-lines.ts`: `linesForward(file: RecordFile, from: number, budget: ReadBudget): AsyncGenerator<{ offset: number; text: string }, "end" | "budget">` (M4-S6-T03)
  - `parseLine` in `src/supervisor/chat/record-lines.ts`: `parseLine(text: string): Outcome<Record<string, unknown>, "not_an_object">` (M4-S6-T03)
  - `ReadBudget` in `src/supervisor/chat/record-lines.ts`: `class ReadBudget { constructor(limit?: number); used: number; take(bytes: number): boolean }` (M4-S6-T03)
  - `LINK_CATALOG` in `src/shared/link/catalog.ts`: `const LINK_CATALOG: Readonly<Record<string, LinkCatalogEntry>>` (M2-S5-T02)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)

**Goal.** The supervisor gives the new words of its agent after a cursor, each one time.

**Steps**
1. In `search-link.ts`, export `OwnWordsAnswer` with its schema. In `LINK_CATALOG`, replace the schemas of `search.words`: the parameters are `{ harness: string, cursor?: string, testCommand?: string }`, and the answer is `OwnWordsAnswer`.
2. In `own-words.ts`, export `readOwnWords`. It reads with `linesForward` from the oldest file to the newest one, and gives only the events `agent`. One answer has at most 1048576 bytes of text. If there are more words, `more` is `true`.
3. `turn` is the number of `turn-end` events before the word in its file, from 0. `id` is the identifier of the event.
4. The cursor is the Base64 text of `{ file, offset, hash }`. `hash` is the SHA-256 of the last line before `offset`. If the file is absent or its hash does not match, the record was replaced: start from the beginning of the oldest file.
5. Without a reader or without a file, give `no_record`. A read error gives `not_readable`. A cursor that is not valid counts as absent.
6. In `startSupervisor`, set the handler of `search.words`, with the reader of `RECORD_READERS` for the parameter `harness`. Keep the newest `harness` and `testCommand` in memory: M4-S10-T13b reads them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-48: the cursor gives only new words` | `src/supervisor/search/own-words.test.ts` | Two reads with one added line between them give this line one time. After the file is replaced by a different one, the third read gives all its words. |
| `SRC-48: an answer has at most 1 MiB` | same | A record with 1500000 bytes of words gives `more: true`, and a second read with the cursor gives the others, each `id` one time. |
| `SRC-52: only the words of the agent are in the answer` | same | For each key of `RECORD_READERS`, the answer has the `agent` text of the fixture, and not the input of its tool call. |

**Acceptance**

```sh
bun test src/supervisor/search/own-words.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No word is in a log line.

### M4-S10-T05b Store the own words of each turn

- Size: medium
- Depends on: M4-S10-T03b, M4-S10-T05
- Implements: SRC-48, SRC-49, SRC-50
- Read: docs/specs/window/search.md sections 4.1 "What the search examines" and 4.4 "Stopped and removed workspaces"
- Files: create `src/controller/search/own-words.ts`; change `src/shared/records/kept.ts`; change `src/controller/search/search.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/search/own-words.test.ts`; change `tests/e2e/search.test.ts`
- Gives:
  - `OwnWordsDeps` in `src/controller/search/own-words.ts`: `type OwnWordsDeps = { controller: Controller; clock: Clock; ask: (workspaceId: string, cursor: string | undefined) => Promise<Outcome<unknown, string>>; totalLimit?: number }`
  - `OwnWords` in `src/controller/search/own-words.ts`: `class OwnWords { constructor(deps: OwnWordsDeps); turnStarted(workspaceId: string): void; turnEnded(workspaceId: string): void; flush(workspaceId: string): Promise<Outcome<true, string>>; current(workspaceId: string): boolean }`
  - `ownWordsOf` in `src/controller/search/own-words.ts`: `ownWordsOf(controller: Controller): OwnWords`
  - `OwnWordsRecord` in `src/shared/records/kept.ts`: `type OwnWordsRecord = { workspaceId: string; turn: number; text: string; at: number; id?: string; cursor?: string; current?: boolean }`
- Uses:
  - `OwnWordsAnswer` in `src/shared/link/search-link.ts`: `type OwnWordsAnswer = { words: { id: string; turn: number; at: number; text: string }[]; cursor: string; more: boolean }` (M4-S10-T05)
  - `askWorkspace` in `src/controller/review/calls.ts`: `askWorkspace(controller: Controller, workspaceId: string, method: string, params: object, refused: ErrorCode): Promise<Outcome<unknown, ErrorCode>>` (M4-S7-T01b)
  - `ownWordsKind` in `src/shared/records/kept.ts`: `const ownWordsKind: RecordKind<OwnWordsRecord>` (M0-S3-T06c)
  - `onStateEvent` in `src/controller/lifecycle/control.ts`: `onStateEvent(controller: Pick<Controller, "lifecycle">, name: string, listener: (workspaceId: string, changes: StateChanges) => void): () => void` (M2-S8-T10)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `searchKeptText` in `src/controller/search/search.ts`: `searchKeptText(controller: Controller, query: SearchQuery, workspaceIds: string[]): Promise<SourceHit[]>` (M4-S10-T02)
  - `markOlderAbsent` in `src/controller/search/kept-text.ts`: `markOlderAbsent(tx: Transaction, workspaceId: string, at: number): void` (M4-S10-T01)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `removalKind` in `src/shared/records/runs.ts`: `const removalKind: RecordKind<RemovalRecord>` (M0-S3-T05)
  - `onLinkOpen` in `src/controller/lifecycle/control.ts`: `onLinkOpen(controller: Pick<Controller, "lifecycle">, listener: (workspaceId: string, link: WorkspaceLink) => void): () => void` (M2-S8-T10)

**Goal.** The words of an agent stay in the store after each turn, so that the search finds them when the workspace does not run.

**Steps**
1. In `own-words.ts`, export `OwnWords`. `turnEnded` and `flush` call `ask` until `more` is `false`, one request for one workspace at a time. Check each answer with the schema of `OwnWordsAnswer`.
2. Write the words and the new cursor in one `transact`. In `kept.ts`, add the optional fields `id`, `cursor` and `current` to `OwnWordsRecord` (addition to the specification). Its key `turn` is the running number of the word in the workspace, from 1. The entry 0 has no text and has `cursor` and `current`. A failed or late answer changes neither the words nor the cursor.
3. `turnStarted` and a failed read set `current` to `false`. A complete read after the last `turnEnded` sets it to `true`. A workspace without a readable record is never `current`.
4. Set `WORDS_OF_WORKSPACE_LIMIT_BYTES = 16 * 1024 * 1024 // SRC-49` and `WORDS_IN_TOTAL_LIMIT_BYTES = 1024 * 1024 * 1024 // SRC-50`. After a write, delete the oldest words of this workspace, then the oldest words of removed workspaces, then the oldest of all. Call `markOlderAbsent` for each workspace that lost words.
5. `ownWordsOf` gives the one object of a controller. Its `ask` is `askWorkspace` with `search.words` and `harness`, `cursor` and, if the project has the setting, `testCommand`. In `start-controller.ts`, the event `turn` of `onStateEvent` and each `onLinkOpen` call `turnEnded`. An agent state `working` calls `turnStarted`.
6. In `productHandlers`, wrap the `run` of the entries `workspace.stop` and `workspace.remove`: first call `flush`, with a limit of 10 seconds, then the present `run`. A failure and the limit do not stop the call.
7. `searchKeptText` also examines the stored own words, with `from: "words"` and the `eventId`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-48: a failed read loses nothing and adds nothing` | `src/controller/search/own-words.test.ts` | An answer that does not arrive leaves the cursor. The next turn gets the words of the two turns, each one time. A new start between the answer and the write gives the same result. |
| `SRC-49: the newest 16 MiB of one workspace stay` | same | 17 MiB of words give the newest 16 MiB and the mark. |
| `SRC-50: above the total limit, removed workspaces lose their words first` | same | With a total limit that the test sets to 70 MiB, 70 workspaces with 1.1 MiB, 10 of them removed, are at most 70 MiB, and only the removed ones lost words. |
| `SRC-48: a word is found after a stop and after a removal` | `tests/e2e/search.test.ts` | After a completed turn, then `workspace.stop`, then `workspace.remove`, the same search gives the hit each time. |

**Acceptance**

```sh
bun test src/controller/search/own-words.test.ts
bun test tests/e2e/search.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The words are stored as text and never written to a log.
- [ ] The total limit is a parameter of `OwnWords` with the constant as its default.

**Common mistakes.** Do not read the record in the controller. Only the supervisor reads the home volume.

### M4-S10-T06 End the kept text of removed workspaces

- Size: medium
- Depends on: M4-S10-T02
- Implements: SRC-12, SRC-13, SRC-51
- Read: docs/specs/window/search.md section 4.4 "Stopped and removed workspaces"; docs/specs/controller/projects.md table 2 row `keptTextDays`
- Files: create `src/controller/search/end-of-text.ts`; change `src/controller/search/calls.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/store/writer-worker.ts`; create `src/controller/search/end-of-text.test.ts`
- Gives:
  - `endKeptText` in `src/controller/search/end-of-text.ts`: `endKeptText(controller: Controller, clock: Clock, days: number): Promise<Outcome<string[], "store_failed">>`
  - `forgetWorkspaceText` in `src/controller/search/end-of-text.ts`: `forgetWorkspaceText(controller: Controller, workspaceId: string): Promise<Outcome<true, "not_removed" | "no_text">>`
- Uses:
  - `removalKind` in `src/shared/records/runs.ts`: `const removalKind: RecordKind<RemovalRecord>` (M0-S3-T05)
  - `keptTextKind` in `src/shared/records/kept.ts`: `const keptTextKind: RecordKind<KeptTextRecord>` (M0-S3-T06c)
  - `ownWordsKind` in `src/shared/records/kept.ts`: `const ownWordsKind: RecordKind<OwnWordsRecord>` (M0-S3-T06c)
  - `keepSources` in `src/controller/search/keep-sources.ts`: `keepSources(controller: Controller, workspaceId: string): Promise<Outcome<true, string>>` (M4-S10-T01)
  - `searchHandlers` in `src/controller/search/calls.ts`: `searchHandlers(controller: Controller): Map<string, Handler>` (M4-S10-T02)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `createCallTarget` in `src/controller/server-interface/call-target.ts`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget` (M3-S1-T08)
  - `Controller.settings` in `src/controller/components/start-controller.ts`: `settings: SettingsFile` (M1-S5-T12c)
  - `settingHandlers` in `src/controller/settings/calls.ts`: `settingHandlers(controller: Controller): Map<string, Handler>` (M4-S3-T11b)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)

**Goal.** The text of a removed workspace stays for the time that the person set, and the person can delete it before.

**Steps**
1. In `end-of-text.ts`, export `endKeptText`. It deletes the entries of `keptTextKind` and `ownWordsKind` of each workspace whose removal record is at least `days` times 86400000 ms old. It returns the workspace identifiers.
2. In `start-controller.ts`, call it at the start, then each hour, and in the `onChange` of the settings file, with `keptTextDays` of `controller.settings`. The default is 90 days (SRC-12). A failure is in the log with the workspace identifier, and the next hour tries again.
3. The removal of the records keeps the entries of the two kinds already (M0-S3-T09). In `productHandlers`, the wrapped `run` of `workspace.remove` calls `keepSources` before the present `run`. After a success and with `keptTextDays` 0, it calls `endKeptText` with 0 days.
4. `setting.put` already accepts only an integer from 0 to 3650 for `keptTextDays` (M1-S5-T11), and gives `parameter-not-valid` for each other value. Add no second check.
5. Export `forgetWorkspaceText`, and add the handler `search.forget` to `searchHandlers`. `not_removed` gives `state-not-permitted`, and `no_text` gives `object-not-known`.
6. The bytes must also leave the database file. In `writer-worker.ts`, set `PRAGMA secure_delete = ON` for the connection. After each commit that deletes an entry of the kind `keptText` or `ownWords`, run `PRAGMA wal_checkpoint(TRUNCATE)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-12: text stays for 90 days after the removal` | `src/controller/search/end-of-text.test.ts` | With a `TestClock`, a text is there after 89 days. After 91 days, `search` has no hit, and the bytes of the store files do not contain the word. |
| `SRC-13: a deletion by a person takes the kept text and the own words` | same | After `search.forget`, neither is in the store files. For a workspace that is not removed, the answer is `state-not-permitted`, and the text stays. |
| `SRC-51: the time is from 0 to 3650 days` | same | 0 and 3650 give `success`. 3651, -1 and 1.5 give `parameter-not-valid`. With 0, a removal leaves no entry of the two kinds. |

**Acceptance**

```sh
bun test src/controller/search/end-of-text.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The deletion touches no removal record and no saved work.

### M4-S10-T06b Set the time of the kept text in the window

- Size: small
- Depends on: none
- Implements: none
- Secondary: SRC-13, SRC-51
- Read: docs/specs/window/search.md section 4.4 "Stopped and removed workspaces"
- Files: create `src/window/search/kept-text-setting.tsx`; change `src/window/navigation/settings-page.tsx`; change `src/window/navigation/absent-item.tsx`; create `src/window/search/kept-text-setting.test.tsx`
- Gives:
  - `KeptTextSetting` in `src/window/search/kept-text-setting.tsx`: `KeptTextSetting(props: { days: number }): ReactNode`
  - `DeleteKeptText` in `src/window/search/kept-text-setting.tsx`: `DeleteKeptText(props: { workspaceId: string; name: string }): ReactNode`
- Uses:
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `SettingsPage` in `src/window/navigation/settings-page.tsx`: `SettingsPage(props: { part: string }): ReactElement` (M4-S3-T11)
  - `AbsentItemView` in `src/window/navigation/absent-item.tsx`: `AbsentItemView(props: { kind: "workspace" | "project" | "task" | "entry"; id: string }): ReactElement | null` (M4-S3-T05)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)

**Goal.** A person sees what a smaller time deletes before it occurs, and can delete the text of one removed workspace.

**Steps**
1. In `kept-text-setting.tsx`, export `KeptTextSetting`: a number field "Days to keep the text of a removed agent" from 0 to 3650, the sentence "A smaller number deletes older text immediately." and "Save".
2. If the new number is smaller than `days`, "Save" opens a `Dialog` "Delete older text?" with the sentence "Mindhead deletes the text of agents that were removed more than <n> days ago." and the buttons "Delete" and "Cancel". Only "Delete" sends `setting.put`. A larger number sends it at once.
3. Export `DeleteKeptText`: the button "Delete its text", which opens a `Dialog` "Delete the text of <name>?" and sends `search.forget` after "Delete".
4. Use `KeptTextSetting` in `SettingsPage` in the place of the general field for `keptTextDays`. Use `DeleteKeptText` in `AbsentItemView` for the condition `removed` of a workspace.
5. The two components show each result with `ActionResult`. After a failure or a result that is not known, the field keeps the typed number.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-51: a smaller time needs a confirmation` | `src/window/search/kept-text-setting.test.tsx` | 30 in the place of 90 gives 0 requests before "Delete" and one `setting.put` after it. 120 gives one request at once. |
| `SRC-13: the deletion needs a confirmation` | same | "Delete its text" and "Cancel" give 0 requests. "Delete" gives one `search.forget` with the identifier. |

**Acceptance**

```sh
bun test src/window/search/kept-text-setting.test.tsx
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The settings page has one field for `keptTextDays`.

### M4-S10-T07 Report each search gap

- Size: medium
- Depends on: M4-S10-T04, M4-S10-T05b
- Implements: SRC-19
- Secondary: SRC-11
- Read: docs/specs/window/search.md section 4.3 "Limits" with table 2
- Files: create `src/shared/search-gaps.ts`; create `src/controller/search/search-gaps.ts`; change `src/controller/search/search.ts`; create `src/controller/search/search-gaps.test.ts`; change `src/controller/search/search.test.ts`; change `tests/e2e/search.test.ts`
- Gives:
  - `GapCause` in `src/shared/search-gaps.ts`: `type GapCause = "stopped" | "removed" | "no-contact" | "no-answer" | "error" | "part" | "old-text-deleted"`
  - `SearchedWorkspace` in `src/controller/search/search-gaps.ts`: `type SearchedWorkspace = { workspaceId: string; shown: string; current: boolean; olderAbsent: boolean; result: "not_asked" | "answered" | "late" | "failed" | "no_link"; part: boolean; readable: boolean }`
  - `findGaps` in `src/controller/search/search-gaps.ts`: `findGaps(workspaces: SearchedWorkspace[]): { workspaceId: string; cause: GapCause }[]`
- Uses:
  - `runSearch` in `src/controller/search/search.ts`: `runSearch(deps: SearchDeps, input: SearchInput): Promise<Outcome<SearchResult, "empty" | "too_long" | "no_project" | "no_workspace">>` (M4-S10-T04)
  - `ownWordsOf` in `src/controller/search/own-words.ts`: `ownWordsOf(controller: Controller): OwnWords` (M4-S10-T05b)
  - `olderAbsent` in `src/controller/search/kept-text.ts`: `olderAbsent(store: Store, workspaceId: string): Found<number>` (M4-S10-T01)
  - `SupervisorResult` in `src/controller/search/search.ts`: `type SupervisorResult = { workspaceId: string; result: "answered"; answer: RecordAnswer } | { workspaceId: string; result: "late" | "failed" | "no_link" }` (M4-S10-T03b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `removalKind` in `src/shared/records/runs.ts`: `const removalKind: RecordKind<RemovalRecord>` (M0-S3-T05)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `viewsOf` in `src/controller/components/workspace-access.ts`: `viewsOf(controller: Controller): WorkspaceView[]` (M3-S1-T08b)

**Goal.** Each part of the sources that a search did not examine is in the answer with its workspace and one cause.

**Steps**
1. In `src/shared/search-gaps.ts`, export `GapCause`. In `src/controller/search/search-gaps.ts`, export `SearchedWorkspace` and the pure function `findGaps`.
2. Give at most one cause for each workspace, the first that applies: `error`, `no-answer`, `no-contact`, `stopped`, `removed`, `part`, `old-text-deleted`. `failed` is `error`, and `late` is `no-answer`.
3. `stopped` and `removed` apply only if `current` is `false`. A stopped workspace whose words are all in the store has no gap.
4. The state `unreachable`, and `running` with `no_link`, give `no-contact`. `creating`, `stopping`, `error` and `removing` with `current: false` count as `stopped`.
5. A harness without a readable record gives no cause of its own while the workspace runs: the terminal is its source. When it is stopped, it has the gap `stopped`, because `current` is `false`.
6. In `runSearch`, make a `SearchedWorkspace` for each selected workspace, with `shown` of `viewsOf(controller)`, or `removed` for a removal record, and `current` of `ownWordsOf(controller)`, and put the gaps into the answer. If a read of the store fails, the call gives an error and no partial answer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-19: each cause of table 2 has its workspace` | `src/controller/search/search-gaps.test.ts` | Seven workspaces with one condition each give the seven causes in the sequence of the input. A workspace with `late` and `olderAbsent` gives `no-answer`. |
| `SRC-19: a stopped workspace with all its words has no gap` | same | With `current: true`, the states `stopped` and `removed` give an empty list. |
| `SRC-11: deleted text gives the cause old text deleted` | `src/controller/search/search.test.ts` | After 5 MiB of messages and one more, the search has the gap `old-text-deleted` of this workspace. |
| `SRC-19: one failed answer does not hide the others` | same | A supervisor that gives an error and one that gives a wrong answer are two gaps `error`, and the hits of the third are there. |
| `SRC-19: a stop during a turn gives a gap` | `tests/e2e/search.test.ts` | Pause the main container during a turn, then stop the workspace. The search has the gap `stopped` for it. |

**Acceptance**

```sh
bun test src/controller/search/search-gaps.test.ts src/controller/search/search.test.ts
bun test tests/e2e/search.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `findGaps` handles each value of the shown state with `assertNever` in its `default`.
- [ ] No condition that the controller does not know gives "no gap".

### M4-S10-T08 Show the results on the Search page

- Size: medium
- Depends on: M4-S10-T07
- Implements: SRC-20, SRC-21, SRC-23, SRC-24, SRC-25, SRC-26, SRC-27
- Secondary: SRC-4
- Read: docs/specs/window/search.md sections 4.2 "The query" and 4.3 "Limits"
- Files: create `src/window/search/search-page.tsx`; create `src/window/search/search-results.tsx`; change `src/window/navigation/addresses.ts`; change `src/window/navigation/shell.tsx`; create `src/window/search/search.css`; create `src/window/search/search-page.test.tsx`
- Gives:
  - `SearchPage` in `src/window/search/search-page.tsx`: `SearchPage(): ReactNode`
  - `SearchAnswer` in `src/window/search/search-results.tsx`: `type SearchAnswer = { hits: Hit[]; gaps: { workspaceId: string; cause: GapCause }[]; more: number; tookMs: number }`
  - `SearchResults` in `src/window/search/search-results.tsx`: `SearchResults(props: { answer: SearchAnswer; selected?: number; onOpen: (index: number) => void }): ReactNode`
- Uses:
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `SignView` in `src/window/client-state/sign.tsx`: `SignView(props: { sign: Sign; cause?: string }): ReactElement` (M4-S2-T08)
  - `workspaceSign` in `src/window/client-state/signs.ts`: `workspaceSign(shown: string): Sign` (M4-S2-T08)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `GapCause` in `src/shared/search-gaps.ts`: `type GapCause = "stopped" | "removed" | "no-contact" | "no-answer" | "error" | "part" | "old-text-deleted"` (M4-S10-T07)
  - `parseAddress` in `src/window/navigation/addresses.ts`: `parseAddress(hash: string): Address` (M4-S3-T01)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `PAGES` in `src/window/navigation/addresses.ts`: `const PAGES: readonly string[]` (M4-S3-T01)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `Hit` in `src/shared/api/agent-view.ts`: `type Hit = { workspaceId: string; by: string; source?: string; kind: string; at?: number; snippet: { text: string; hit?: boolean }[]; passage: { text: string; hit?: boolean }[]; find?: { terminal: string; line: number; term: string } }` (M3-S10-T14)

**Goal.** The person types words, selects where to search, and gets hits, gaps and failures that cannot be mistaken for each other.

**Steps**
1. Add the page `search` to `PAGES`, `parseAddress` and `formatAddress`, with the text `#/search?q=<query>&project=<id>&agent=<id>&hit=<n>` and the values in `item`. In `search-page.tsx`, export `SearchPage`. `Shell` draws it and has a link "Search" to it.
2. The page has the field "Words" and the selection "All agents", one project or one agent. It calls `search` 300 ms after the last key, measured with the `Clock` of the `WindowEnvironment`, and immediately after Enter. An empty field gives no call.
3. Give each call a number. Show an answer only if its number is the one of the present query and selection. During a call, keep the old hits with the word "Searching".
4. In `search-results.tsx`, export `SearchResults`. It has one group for each agent with its name. For a stopped or removed workspace, show its state with `SignView`. A hit has the author, the kind in words, the time, or "Time not known", and the passage.
5. Draw each part of a passage with `VisibleText`. A part with `hit: true` is in a `<mark>`. No part becomes a link or HTML.
6. Show the gaps above the hits as "<agent>: <cause>", with these texts: "stopped, and its last words are not stored", "removed, and its last words are not stored", "no contact", "no answer in 2 seconds", "error", "only the newest part was examined", "old text was deleted". Show `more` above 0 as "<n> more hits are not shown."
7. Without hits and gaps, show "No text has these words." Without hits and with gaps, show "No hit in the examined text. Some text was not examined:" and the gaps.
8. On `failure`, show "The search failed" with its cause. On `unknown`, show "The search gave no answer". The two have "Try again" and no other sentence about hits.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-23 SRC-24 SRC-26: a hit shows its data, its marks and the state of its workspace` | `src/window/search/search-page.test.tsx` | Hits of a running, a stopped and a removed workspace show the author `You`, the kind `Message`, the time, and the texts "stopped" and "removed". The two words of the query are the contents of the `<mark>` elements. |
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
- Files: create `src/window/search/hit-place.ts`; create `src/window/search/hit-steps.tsx`; change `src/window/search/search-page.tsx`; change `src/window/client-state/terminal-view.tsx`; change `src/window/navigation/agent-page.tsx`; create `src/window/search/hit-place.test.ts`; create `tests/browser/search.test.ts`
- Gives:
  - `HitPlace` in `src/window/search/hit-place.ts`: `type HitPlace = { kind: "address"; address: string } | { kind: "passage"; cause: string; address?: string }`
  - `hitPlaceOf` in `src/window/search/hit-place.ts`: `hitPlaceOf(hit: Hit, workspace: "present" | "removed" | "not_known"): HitPlace`
  - `SearchMemory` in `src/window/search/hit-steps.tsx`: `class SearchMemory { keep(item: Record<string, string>, answer: SearchAnswer): void; take(item: Record<string, string>): SearchAnswer | undefined; selected(): { hits: Hit[]; index: number } | undefined; select(index: number): void }`
  - `HitSteps` in `src/window/search/hit-steps.tsx`: `HitSteps(props: { memory: SearchMemory }): ReactNode`
- Uses:
  - `Hit` in `src/shared/api/agent-view.ts`: `type Hit = { workspaceId: string; by: string; source?: string; kind: string; at?: number; snippet: { text: string; hit?: boolean }[]; passage: { text: string; hit?: boolean }[]; find?: { terminal: string; line: number; term: string } }` (M3-S10-T14)
  - `SearchPage` in `src/window/search/search-page.tsx`: `SearchPage(): ReactNode` (M4-S10-T08)
  - `SearchAnswer` in `src/window/search/search-results.tsx`: `type SearchAnswer = { hits: Hit[]; gaps: { workspaceId: string; cause: GapCause }[]; more: number; tookMs: number }` (M4-S10-T08)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `TerminalView` in `src/window/client-state/terminal-view.tsx`: `TerminalView(props: { workspace: Workspace; terminal: string; display?: (element: HTMLElement) => TerminalDisplay }): ReactElement` (M4-S5-T03b)
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement` (M4-S3-T03)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `findHit` in `src/window/chat/find-hit.ts`: `findHit(conversation: Conversation, hit: { at: number; words: string }, readOlder: (before: string) => Promise<CallResult<EventPage>>, stopped: () => boolean): Promise<HitResult>` (M4-S6-T14)

**Goal.** The person goes from a hit to its message or line and back, and sees the passage and a cause if there is no place.

**Steps**
1. In `hit-place.ts`, export the pure function `hitPlaceOf`. A hit with `at` and the kind `message`, `task-prompt`, `last-text` or `agent` gives the view `chat` with the items `at` and `find`. A hit with `find` gives the view `terminal` with the items `terminal`, `line` and `find`.
2. A removed workspace gives "This agent was removed. Its conversation is absent." A note gives "This note is not sent. It is in the view Changes." with the address of this view. A hit without `at` and `find` gives "The time of this text is not known." A workspace that is not known gives "Mindhead does not know this agent."
3. The view `chat` already reads `at` and `find` and tells why it cannot show a hit (`findHit`, M4-S6-T14). Above it, `HitSteps` shows the passage of the selected hit from `SearchMemory`, and not from the address.
4. `TerminalView` reads the items `line` and `find`. It scrolls to the line and marks it, if the line still contains the text. Else it shows "The terminal no longer has this line." and `HitSteps` shows the passage.
5. Before it opens a place, `SearchPage` writes the index of the hit into the item `hit` of its own address with `go(env, address, { replace: true })`. "Back" then shows the same query, selection and hit, and gives this hit the focus. The answer comes from `SearchMemory`, without a new call.
6. In `hit-steps.tsx`, export `SearchMemory` with the last answer, in memory only, and `HitSteps`. After a search in one agent, "Next hit" and "Previous hit" go through the hits in their sequence, with "<n> of <count>". At the two ends, the button has `aria-disabled="true"`. `AgentPage` draws `HitSteps` above its view.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-28 SRC-30: each kind of hit gives its place or its cause` | `src/window/search/hit-place.test.ts` | A message gives `#/agents/w1/chat?at=5&find=too%20old`. A terminal line gives the view `terminal`. A note, a hit of a removed workspace, and a hit without a time give `passage` with the three sentences of step 2. |
| `SRC-28: a page address of a hit opens the message in a new tab` | `tests/browser/search.test.ts` | A `RecordingTarget` gives 500 events. The hit in event 400 is visible and has a `<mark>`. The same address in a second tab shows the same message. |
| `SRC-29 SRC-30: a terminal line is marked or its absence is told` | same | A present line has the mark and is visible. After a clear of the terminal, the sentence and the passage are there. |
| `SRC-31: Back shows the same query and hit` | same | After the third hit and "Back", the field has the query and the third hit has the focus. |
| `SRC-32: the controls go through all hits of one agent` | same | Three hits with two steps forward and two back show 1, 2, 3, 2, 1. |

**Acceptance**

```sh
bun test src/window/search/hit-place.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/search.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The page address has no passage in it.
- [ ] `hitPlaceOf` handles each hit kind and gives no address for a workspace that is not known.

### M4-S10-T10 Find pages and start commands

- Size: medium
- Depends on: none
- Implements: SRC-33, SRC-34
- Read: docs/specs/window/search.md section 4.6 "The search for pages and commands"
- Files: create `src/window/navigation/commands.tsx`; create `src/window/search/window-items.ts`; create `src/window/search/quick-search.tsx`; change `src/window/navigation/shell.tsx`; change `src/window/navigation/agent-page.tsx`; create `src/window/search/window-items.test.ts`; create `src/window/search/quick-search.test.tsx`
- Gives:
  - `CommandContext` in `src/window/navigation/commands.tsx`: `type CommandContext = { env: WindowEnvironment; calls: ServerCalls; workspace?: Workspace; show: (dialog: ReactNode) => void; archive: (workspaceId: string) => void }`
  - `WindowCommand` in `src/window/navigation/commands.tsx`: `type WindowCommand = { id: string; name: string; applies(workspace: Workspace | undefined): boolean; run(context: CommandContext): void }`
  - `WINDOW_COMMANDS` in `src/window/navigation/commands.tsx`: `const WINDOW_COMMANDS: readonly WindowCommand[]`
  - `WindowItem` in `src/window/search/window-items.ts`: `type WindowItem = { name: string; address?: string; command?: WindowCommand; workspaceId?: string }`
  - `listItems` in `src/window/search/window-items.ts`: `listItems(state: { workspaces: Workspace[]; projects: Project[] }, address: Address): WindowItem[]`
  - `matchItems` in `src/window/search/window-items.ts`: `matchItems(items: WindowItem[], text: string): WindowItem[]`
  - `QuickSearch` in `src/window/search/quick-search.tsx`: `QuickSearch(props: { onClose: () => void }): ReactNode`
- Uses:
  - `PAGES` in `src/window/navigation/addresses.ts`: `const PAGES: readonly string[]` (M4-S3-T01)
  - `SETTING_PLACES` in `src/window/navigation/setting-places.ts`: `const SETTING_PLACES: SettingPlace[]` (M4-S3-T11)
  - `AgentPage` in `src/window/navigation/agent-page.tsx`: `AgentPage(props: { id: string; view: string; item: Record<string, string> }): ReactElement` (M4-S3-T03)
  - `Shell` in `src/window/navigation/shell.tsx`: `Shell(): ReactElement` (M4-S3-T01)
  - `Dialog` in `src/window/navigation/dialog.tsx`: `Dialog(props: { title: string; open: boolean; onClose(): void; children: ReactNode }): ReactElement` (M4-S3-T03)
  - `useArchive` in `src/window/navigation/archive-question.tsx`: `useArchive(): { archive(workspaceId: string): Promise<ActionState | null>; dialog: ReactNode }` (M4-S4-T08)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `StaleMark` in `src/window/client-state/stale-mark.tsx`: `StaleMark(): ReactElement | null` (M4-S2-T06)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `Address` in `src/window/navigation/addresses.ts`: `type Address = { page: "overview" | "usage" | "projects" } | { page: "inbox"; entry?: string } | { page: "agents"; filter: Item } | { page: "project" | "agent"; id: string; view: string; item: Item } | { page: "settings"; part: string } | { page: "new"; item: Item } | { page: "unknown" }` (M4-S3-T01)
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)

**Goal.** The person finds each page, agent, project, setting and command by its name with the keyboard.

**Steps**
1. In `commands.tsx`, export `WINDOW_COMMANDS`: "New agent", "Start", "Stop", "Archive", "Remove", "Rename", "Pin", "New shell" and "Make a checkpoint". Move the calls and the dialogs of the actions of `AgentPage` into their `run`. `AgentPage` calls the same `run`.
2. A command with a confirmation opens its dialog with `context.show`. "Archive" calls `context.archive`, which is `archive` of `useArchive`. `QuickSearch` has no confirmation of its own.
3. In `window-items.ts`, export `listItems`: each entry of `PAGES`, each agent, each project, each row of `SETTING_PLACES` with its level, and the commands that apply. With an open agent, its commands come first. A command of an agent has the name of this agent in its text.
4. Export `matchItems`. Each word of the text must be in the name, at each place and without a difference of capital letters. A match at the start of a word comes first. Items with an equal match keep the sequence of `items`.
5. In `quick-search.tsx`, export `QuickSearch`. Ctrl+Shift+K or ⌘K opens it, and `Shell` has the button "Find a page or a command". It is a `combobox` with a `listbox`: arrow keys select, Enter opens, Escape closes and gives the focus back.
6. Its last item is always "Search the conversations for <text>" and opens the page `search` with the item `q`.
7. The items come from `useObjects`. With a state that is not current, show `StaleMark` in the list. The entry of text calls no method of the server.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-33: each name of the window is found` | `src/window/search/window-items.test.ts` | For a state with two projects and three agents, each entry of `PAGES`, `WINDOW_COMMANDS` and `SETTING_PLACES` is in the result for its own name and for its words in the other sequence. |
| `SRC-33: the keyboard alone opens a result` | `src/window/search/quick-search.test.tsx` | The shortcut, three letters, ArrowDown and Enter change the page address. Escape gives the focus back. |
| `SRC-34: a removal has the same question in the two places` | same | "Remove" from the search and from the page of the agent open dialogs with equal text, and neither calls `workspace.remove` before the confirmation. |
| `SRC-33: the entry of text sends nothing` | same | After 20 typed characters, `requests` of the `StandInServer` has 0 new entries. |

**Acceptance**

```sh
bun test src/window/search/window-items.test.ts src/window/search/quick-search.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each command has one `run`, and no page has a second copy of it.

### M4-S10-T11 Show the activity events as steps

- Size: medium
- Depends on: none
- Implements: SRC-35, SRC-36, SRC-37, SRC-47
- Read: docs/specs/window/search.md section 4.7 "The Timeline view" with table 3; docs/specs/window/chat.md section 4 "The fields of an activity event" with table 1
- Files: create `src/window/search/timeline-steps.ts`; create `src/window/chat/use-conversation.ts`; create `src/window/search/timeline-view.tsx`; change `src/window/main.tsx`; change `src/window/chat/chat-view.tsx`; create `src/window/search/timeline-steps.test.ts`; create `src/window/search/timeline-view.test.tsx`
- Gives:
  - `StepKind` in `src/window/search/timeline-steps.ts`: `type StepKind = "message" | "command" | "edit" | "read" | "test" | "mindhead" | "other" | "gap" | "bad"`
  - `TimelineStep` in `src/window/search/timeline-steps.ts`: `type TimelineStep = { id: string; at: number; kind: StepKind; title: string; result?: "runs" | "succeeded" | "failed" | "not known"; event?: ActivityEvent; bad?: string }`
  - `toSteps` in `src/window/search/timeline-steps.ts`: `toSteps(events: readonly unknown[]): TimelineStep[]`
  - `ConversationData` in `src/window/chat/use-conversation.ts`: `type ConversationData = { conversation: Conversation; version: number; why?: string; older: ActionState; loadOlder(): Promise<Outcome<true>> }`
  - `useConversationData` in `src/window/chat/use-conversation.ts`: `useConversationData(workspace: Workspace): ConversationData`
  - `TimelineView` in `src/window/search/timeline-view.tsx`: `TimelineView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode`
- Uses:
  - `ActivityEvent` in `src/shared/activity.ts`: `type ActivityEvent = z.infer<typeof activityEventSchema>` (M4-S6-T01)
  - `activityEventSchema` in `src/shared/activity.ts`: `const activityEventSchema: z.ZodType<ActivityEvent>` (M4-S6-T01)
  - `LookTimer` in `src/window/chat/look-timer.ts`: `class LookTimer { constructor(env: WindowEnvironment, look: () => Promise<void>); update(facts: { agentState: string | undefined; openEntries: string[]; queue: string[] }): void; stop(): void }` (M4-S6-T07)
  - `catchUp` in `src/window/chat/catch-up.ts`: `catchUp(conversation: Conversation, list: (params: { cursor?: string; before?: string }) => Promise<CallResult<EventPage>>, now: number, lastLook: number | null): Promise<CallResult<true>>` (M4-S6-T08)
  - `RowList` in `src/window/chat/row-list.tsx`: `RowList(props: { rows: readonly Row[]; renderRow(row: Row): ReactNode; onNearTop(): void; noOlder: boolean; top: ReactNode; place: Place; onPlace(place: Place): void }): ReactElement` (M4-S6-T13)
  - `registerView` in `src/window/navigation/agent-views.ts`: `registerView(view: string, component: (props: AgentViewProps) => ReactNode): void` (M4-S3-T03)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `ActionState` in `src/window/client-state/use-action.tsx`: `type ActionState = { kind: "idle" } | { kind: "busy" } | { kind: "done"; result: unknown } | { kind: "failed"; error: ApiError } | { kind: "not-known"; cause: string; error?: ApiError }` (M4-S2-T10)
  - `useConversation` in `src/window/chat/conversation.ts`: `useConversation(workspaceId: string): Conversation` (M4-S6-T06)

**Goal.** The Timeline view shows each activity event at its time with a kind of table 3.

**Steps**
1. In `timeline-steps.ts`, export the pure function `toSteps`. `person`, `agent` and `message` give `message`. A `tool` event gives `command` for the tool `command`, `edit` for `edit`, `read` for `read`, `search` and `web`, and `other` for `helper`, `plan` and `other`. Each remaining kind gives `mindhead`.
2. `turn-start` and `turn-end` are not steps. `ok: true` gives `succeeded`, `ok: false` gives `failed`, and a tool call without `ok` gives `runs` (M4-S10-T12 corrects it for a turn that ended).
3. Check each event alone with `activityEventSchema`. An event that does not match gives the kind `bad` with the title "Mindhead cannot read this step", its `id` and its `at` if they are correct, else the time of the event before it.
4. Sort by `at`, then by `id`. An event with the `id` of a known step replaces it.
5. In `use-conversation.ts`, export `useConversationData`. Use the existing conversation hook with the workspace identifier. Move `LookTimer`, `catchUp` and older-page requests out of `ChatView` so that both views use the same conversation. The looks stop when no view uses it.
6. In `timeline-view.tsx`, export `TimelineView`, call `registerView("timeline", TimelineView)` and import the file in `src/window/main.tsx`. Draw steps with `RowList`, passing the conversation’s older-page state and keeping the timeline’s own scroll anchor.
7. Each step shows its time, kind as a word with a shape, title and result. A press unfolds the input, output and difference with `VisibleText`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-35: each kind of event has its kind of table 3` | `src/window/search/timeline-steps.test.ts` | One event of each kind and each tool type of table 1 of Chat gives the kind of step 1. |
| `SRC-36 SRC-37: a late event goes to its time` | same | Events at 10, 30 and 20 come out as 10, 20, 30. A result for the event at 10 changes its `result` to `succeeded`, and the sequence stays. |
| `SRC-47: one bad event does not hide the others` | same | An unknown kind between two correct events gives three steps, the second with `bad`. |
| `SRC-47 SRC-35: the view marks the bad step and shows the others` | `src/window/search/timeline-view.test.tsx` | The page has "Mindhead cannot read this step" and the titles of the two correct steps. |

**Acceptance**

```sh
bun test src/window/search/timeline-steps.test.ts src/window/search/timeline-view.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The Timeline view and the chat share one conversation object for one agent.
- [ ] `toSteps` never throws for a value of `unknown`.

**Out of scope.** Turns (M4-S10-T12), gaps and tests (M4-S10-T13c), the filter (M4-S10-T14).

### M4-S10-T12 Group the steps by turn

- Size: medium
- Depends on: M4-S10-T11
- Implements: SRC-38, SRC-39, SRC-40, SRC-41
- Read: docs/specs/window/search.md sections 4.8 "Turns" and 4.9 "Steps without a full record"
- Files: create `src/window/search/timeline-turns.ts`; change `src/window/search/timeline-view.tsx`; create `src/window/search/timeline-turns.test.ts`; change `src/window/search/timeline-view.test.tsx`
- Gives:
  - `TurnMark` in `src/window/search/timeline-turns.ts`: `type TurnMark = { kind: "turn-start" | "turn-end"; at: number; ms?: number }`
  - `TimelineGroup` in `src/window/search/timeline-turns.ts`: `type TimelineGroup = { id: string; cause?: TimelineStep; start?: number; durationMs?: number; ended: boolean; steps: TimelineStep[]; counts?: Partial<Record<StepKind, number>>; failed?: number; notKnown?: number; outside: boolean }`
  - `groupTurns` in `src/window/search/timeline-turns.ts`: `groupTurns(steps: TimelineStep[], marks: TurnMark[], coverage: "full" | "messages", working: boolean): TimelineGroup[]`
- Uses:
  - `TimelineStep` in `src/window/search/timeline-steps.ts`: `type TimelineStep = { id: string; at: number; kind: StepKind; title: string; result?: "runs" | "succeeded" | "failed" | "not known"; event?: ActivityEvent; bad?: string }` (M4-S10-T11)
  - `StepKind` in `src/window/search/timeline-steps.ts`: `type StepKind = "message" | "command" | "edit" | "read" | "test" | "mindhead" | "other" | "gap" | "bad"` (M4-S10-T11)
  - `TimelineView` in `src/window/search/timeline-view.tsx`: `TimelineView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S10-T11)
  - `useConversationData` in `src/window/chat/use-conversation.ts`: `useConversationData(workspace: Workspace): ConversationData` (M4-S10-T11)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)

**Goal.** Each turn shows its cause and an honest summary, and a step without a result never looks like a success.

**Steps**
1. In `timeline-turns.ts`, export the pure function `groupTurns`. A group starts at a `person` or `message` event, at an `answer`, or at a `turn-start` without one of them after the last `turn-end`. A second message in one turn starts a new group. A group ends at `turn-end`, or before the next cause.
2. Steps between a `turn-end` and the next cause, for example a restore, go into a group with `outside: true`, which shows no summary.
3. The duration is `ms` of `turn-end`, else the difference of the times. An open turn shows "Runs since <time>".
4. In an ended group, a tool call without `ok` gets the result `not known` with the text "No result is known". Do this also if `working` is `false`: `TimelineView` gives `true` only for a `running` workspace with the agent state `working`, `waiting` or `starting`.
5. `failed` counts the steps with the result `failed`, and the count of unknown results those with `not known`. Show the second number in the summary if it is above 0.
6. With the coverage `messages`, give no `counts`, `failed` and the count of unknown results. The view shows above the groups "Only messages are here, because <why>." with `why` of the `ConversationData`. A summary then has the start and the duration only.
7. A closed group shows its cause, its start, its duration, the number of steps of each kind above 0 and "<n> failed". The newest group is open, the others are closed.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-38 SRC-39: two turns have their steps and their summaries` | `src/window/search/timeline-turns.test.ts` | Two turns with known steps and two failures give two groups with the causes, starts, durations and `failed` 2 and 0. A second message in a turn gives a third group. A restore between them is `outside`. |
| `SRC-40: a tool call without a result is known only during the turn` | same | Before `turn-end`, the result is `runs`. After it, and after the exit of the agent, it is `not known`. |
| `SRC-41: messages only gives the cause and no counts` | `src/window/search/timeline-view.test.tsx` | The page has "Only messages are here, because the workspace is stopped." The texts "0 commands", "0 edits" and "0 failed" are absent. |
| `SRC-39: a summary tells its failures and unknown results` | same | A closed group with 1 failed step and 2 without a result shows "1 failed" and "2 without a known result". |

**Acceptance**

```sh
bun test src/window/search/timeline-turns.test.ts src/window/search/timeline-view.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No branch gives `succeeded` for an absent `ok`.
- [ ] `counts` is absent, and not 0, if the coverage is `messages`.

### M4-S10-T13 Keep the events of the controller with a limit

- Size: medium
- Depends on: none
- Implements: SRC-42
- Secondary: SRC-43
- Read: docs/specs/window/search.md section 4.9 "Steps without a full record"
- Files: change `src/controller/search/kept-events.ts`; change `src/shared/activity.ts`; change `src/controller/chat/activity-list.ts`; change `src/controller/git-flow/publish.ts`; change `src/controller/git-flow/verify-operation.ts`; create `src/controller/search/kept-events.test.ts`; change `src/controller/chat/activity-list.test.ts`
- Gives:
  - `KeptEvent` in `src/controller/search/kept-events.ts`: `type KeptEvent = { key?: string; kind: string; at: number; approximate?: boolean; data: object }`
  - `keepEvent` in `src/controller/search/kept-events.ts`: `keepEvent(store: Store, workspaceId: string, event: KeptEvent): Promise<Outcome<null, "no_workspace">>`
  - `keptEvents` in `src/controller/search/kept-events.ts`: `keptEvents(store: Store, workspaceId: string): ActivityEvent[]`
- Uses:
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `activityEventKind` in `src/shared/records/kept.ts`: `const activityEventKind: RecordKind<ActivityEventRecord>` (M0-S3-T06c)
  - `activityEventSchema` in `src/shared/activity.ts`: `const activityEventSchema: z.ZodType<ActivityEvent>` (M4-S6-T01)
  - `ActivityEvent` in `src/shared/activity.ts`: `type ActivityEvent = z.infer<typeof activityEventSchema>` (M4-S6-T01)
  - `listActivity` in `src/controller/chat/activity-list.ts`: `listActivity(controller: Controller, params: { id: string; cursor?: string; before?: string; limit?: number }): Promise<Outcome<EventPage, ErrorCode>>` (M4-S6-T01)
  - `publishAsPerson` in `src/controller/git-flow/publish.ts`: `publishAsPerson(controller: Controller, input: PublishInput, operation: string): Promise<Outcome<Published, PublishRefusal | "newer_commit">>` (M3-S9-T02b)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `continuePublications` in `src/controller/git-flow/verify-operation.ts`: `continuePublications(controller: Controller): Promise<void>` (M3-S9-T07)

**Goal.** The controller keeps its own events of an agent, and a limit or an uncertain time leaves a trace.

**Steps**
1. In `src/shared/activity.ts`, add the kind `gap` with the fields `from` and `to` to `activityEventSchema` (addition to the specification).
2. Extend `keepEvent` in `kept-events.ts`. It adds the event to `activityEventKind` with the next number. A second call with the same supplied `key` changes nothing. An event without a key is appended. `data` has the fields of table 1 of Chat for this kind, and `approximate` if it is `true`.
3. Set `KEPT_EVENTS_LIMIT = 5000` for each workspace. In the same `transact`, delete the oldest ones above it, and keep one entry of the kind `gap` with the times `from` and `to` of the deleted ones. A further deletion makes `to` later.
4. Export `keptEvents`. It gives the entries as `ActivityEvent`, with the existing ID form `<13 digits of at>-c-<record number>`. A `gap` has `to` as its `at`. `listActivity` joins them with its other events, and omits a second event with the same kind and the same source identifier.
5. In `publish.ts`, `publishAsPerson` calls `keepEvent` with the kind `publish` and the key `publish-<branch>-<commit>` after a stored success. In `verify-operation.ts`, `continuePublications` calls it with the same key for each `done`, with `approximate: true` and the present time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-42: deleted events leave a gap between the steps` | `src/controller/search/kept-events.test.ts` | 5010 events give the 5000 newest and one `gap` with the times of the events 1 and 10. After 5 more, `to` is the time of the event 15. A new open of the store gives the same. |
| `SRC-42: the gap is in the event page` | `src/controller/chat/activity-list.test.ts` | `listActivity` with a stored `gap` gives one event of the kind `gap` before the oldest kept one. |
| `SRC-43: a publication that the controller finds at its start is approximate` | `src/controller/search/kept-events.test.ts` | An open operation whose push is at the origin gives one event `publish` with `approximate: true`. A push that ends normally gives an event without this field. |
| `SRC-42: an event key deduplicates only keyed writes` | `src/controller/search/kept-events.test.ts` | Append the same keyed event twice and the same unkeyed event twice. The workspace has 3 events, each with its original record-based identifier. |

**Acceptance**

```sh
bun test src/controller/search/kept-events.test.ts src/controller/chat/activity-list.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `keepEvent` is the only function that this card uses to write `activityEventKind`.

### M4-S10-T13b Record the test runs of the agent

- Size: small
- Depends on: M4-S10-T05b
- Implements: SRC-44
- Read: docs/specs/window/search.md section 4.7 "The Timeline view", last paragraph
- Files: create `src/supervisor/review/agent-test-runs.ts`; change `src/supervisor/supervisor.ts`; create `src/supervisor/review/agent-test-runs.test.ts`
- Gives:
  - `AgentTestDeps` in `src/supervisor/review/agent-test-runs.ts`: `type AgentTestDeps = { testCommand: () => Promise<Found<string>>; tree: () => Promise<{ commit: string; uncommitted: boolean; tree: string }>; send: (run: LinkTestRun) => void }`
  - `AgentTestRuns` in `src/supervisor/review/agent-test-runs.ts`: `class AgentTestRuns { constructor(deps: AgentTestDeps); seen(event: ActivityEvent): Promise<void>; turnEnded(at: number): void }`
- Uses:
  - `LinkTestRun` in `src/shared/test-runs.ts`: `type LinkTestRun = TestRun & { state: TestRunState; tree: string; cause?: string; casesCut: boolean; noFailedTest?: boolean; reportProblem?: string; noEarlierResult?: TestCase[]; comparedWith?: string }` (M4-S8-T08)
  - `TestRunState` in `src/shared/test-runs.ts`: `type TestRunState = "in progress" | "passed" | "failed" | "cancelled" | "not completed"` (M4-S8-T05)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `ActivityEvent` in `src/shared/activity.ts`: `type ActivityEvent = z.infer<typeof activityEventSchema>` (M4-S6-T01)
  - `readActivity` in `src/supervisor/chat/activity.ts`: `readActivity(request: { harness: string; cursor?: string; before?: string; limit: number }, home: string): Promise<Outcome<EventPage, "no_reader" | "not_readable">>` (M4-S6-T04)
  - `TestRunDeps` in `src/supervisor/review/test-run.ts`: `type TestRunDeps = { clock: Clock; ids: IdSource; repo: string; env: Record<string, string>; list: () => Promise<Outcome<ChangeList, "git_failed">>; send: (run: LinkTestRun) => void }` (M4-S8-T05)

**Goal.** A command of the agent counts as a test only if it is exactly the test command of the project.

**Steps**
1. In `agent-test-runs.ts`, export `AgentTestRuns`. `seen` gets each `tool` event of the type `command` from the reader of the record. Compare `input` with the test command, after spaces at the ends of the two are removed. If they are not equal, do nothing.
2. An equal command makes a `LinkTestRun` with the `id` of the event, `by: "agent"`, the command, the time and the state `in progress`. Commit and tree come from `tree()`. Send it with `send`.
3. The result of the event sends the same run with the state `passed` for `ok: true` and `failed` for `ok: false`. `turnEnded` sends each run without a result as `not completed` with the cause "The turn ended without a result of the command".
4. A run whose event is older than the start of the supervisor gives no message. A second look at the same event sends nothing.
5. In `startSupervisor`, look at the record each 2000 ms of the clock, after a request `search.words` gave the harness: read the newest 100 events with `readActivity`. Give each `tool` event to `seen`, and the time of a new `turn-end` to `turnEnded`. Text from the screen of the terminal is never a source.
6. Make one `AgentTestRuns`. `testCommand` is the one that `search.words` gave last. `tree` reads the same values as `TestRuns` at a start. `send` is the function `send` of its `TestRunDeps`, thus the runs of the person and of the agent are in one map of the event `tests`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-44: only the exact test command is a test` | `src/supervisor/review/agent-test-runs.test.ts` | With the test command `npm test`, the command `echo "npm test"` sends nothing. ` npm test ` sends one run `in progress` and, after `ok: false`, the same `id` with `failed`. |
| `SRC-44: a command without a result is not a passed test` | same | `turnEnded` before a result sends `not completed`. An absent `ok` never gives `passed` or `failed`. |
| `SRC-44: without a test command nothing is recorded` | same | With `ABSENT` from `testCommand`, `npm test` sends nothing. |

**Acceptance**

```sh
bun test src/supervisor/review/agent-test-runs.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No regular expression looks for test programs in a command.

**Common mistakes.** The controller stores the event `tests` already (M4-S8). Write no second store function.

### M4-S10-T13c Show gaps, approximate times and tests

- Size: small
- Depends on: M4-S10-T12
- Implements: SRC-43
- Secondary: SRC-42, SRC-44
- Read: docs/specs/window/search.md sections 4.7 "The Timeline view" and 4.9 "Steps without a full record"
- Files: change `src/window/search/timeline-steps.ts`; change `src/window/search/timeline-view.tsx`; change `src/window/search/timeline-turns.ts`; change `src/window/search/timeline-view.test.tsx`; change `src/window/search/timeline-steps.test.ts`
- Gives:
  - `toSteps` in `src/window/search/timeline-steps.ts`: `toSteps(events: readonly unknown[], testRuns: ReadonlySet<string>): TimelineStep[]`
  - `TimelineStep` in `src/window/search/timeline-steps.ts`: `type TimelineStep = { id: string; at: number; kind: StepKind; title: string; approximate?: boolean; result?: "runs" | "succeeded" | "failed" | "not known"; event?: ActivityEvent; bad?: string }`
- Uses:
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `useRead` in `src/window/client-state/use-read.tsx`: `useRead<T = unknown>(method: string, params: object): { state: ReadState<T>; again(): void }` (M4-S3-T06)
  - `TimelineView` in `src/window/search/timeline-view.tsx`: `TimelineView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S10-T11)
  - `groupTurns` in `src/window/search/timeline-turns.ts`: `groupTurns(steps: TimelineStep[], marks: TurnMark[], coverage: "full" | "messages", working: boolean): TimelineGroup[]` (M4-S10-T12)
  - `ActivityEvent` in `src/shared/activity.ts`: `type ActivityEvent = z.infer<typeof activityEventSchema>` (M4-S6-T01)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)

**Goal.** The person sees where steps are absent, which times are not exact, and which commands were tests as a fact.

**Steps**
1. A `gap` event gives a step `gap` at its `to` with the title "Older Mindhead events between <from> and <to> are absent." `groupTurns` puts it into no count.
2. A step whose event has `approximate: true` shows "About <time>" and, when it is unfolded, "Mindhead saw this at <time>. The exact time is not known."
3. Add the parameter `testRuns` to `toSteps`. A `command` step whose `id` is in this set gets the kind `test`. No text of a command decides this.
4. `TimelineView` reads `tests.list` with `useRead` for the workspace at its start and after each change of `lastTestRun` of the `Workspace`, and gives the identifiers of the runs with `by` `agent`. After a failed read, show "It is not known which commands were tests." with "Try again".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-42 SRC-43: gaps and approximate times are visible` | `src/window/search/timeline-view.test.tsx` | A `gap` event from 10:00 to 11:00 shows "Older Mindhead events between 10:00 and 11:00 are absent." An event with `approximate` shows "About 12:00". |
| `SRC-44: the kind comes from the recorded run` | `src/window/search/timeline-steps.test.ts` | Two commands with the text `npm test`, one with its `id` in `testRuns`, give the kinds `command` and `test`. |
| `SRC-44: a failed read is told` | `src/window/search/timeline-view.test.tsx` | With a failed `tests.list`, the page has "It is not known which commands were tests." |

**Acceptance**

```sh
bun test src/window/search/timeline-view.test.tsx src/window/search/timeline-steps.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `timeline-steps.ts` stays pure.

### M4-S10-T14 Filter the steps

- Size: medium
- Depends on: M4-S10-T02, M4-S10-T13c
- Implements: SRC-45, SRC-46
- Read: docs/specs/window/search.md section 4.7 "The Timeline view"
- Files: create `src/window/search/timeline-filter.ts`; change `src/window/search/timeline-view.tsx`; create `src/window/search/timeline-filter.test.ts`; change `src/window/search/timeline-view.test.tsx`
- Gives:
  - `StepFilter` in `src/window/search/timeline-filter.ts`: `type StepFilter = { kinds: StepKind[]; words: string; file: string; onlyFailed: boolean }`
  - `filterSteps` in `src/window/search/timeline-filter.ts`: `filterSteps(steps: TimelineStep[], filter: StepFilter): TimelineStep[]`
  - `filterOf` in `src/window/search/timeline-filter.ts`: `filterOf(item: Record<string, string>): StepFilter`
- Uses:
  - `TimelineStep` in `src/window/search/timeline-steps.ts`: `type TimelineStep = { id: string; at: number; kind: StepKind; title: string; approximate?: boolean; result?: "runs" | "succeeded" | "failed" | "not known"; event?: ActivityEvent; bad?: string }` (M4-S10-T13c)
  - `StepKind` in `src/window/search/timeline-steps.ts`: `type StepKind = "message" | "command" | "edit" | "read" | "test" | "mindhead" | "other" | "gap" | "bad"` (M4-S10-T11)
  - `TimelineView` in `src/window/search/timeline-view.tsx`: `TimelineView(props: { workspace: Workspace; item: Record<string, string> }): ReactNode` (M4-S10-T11)
  - `TimelineGroup` in `src/window/search/timeline-turns.ts`: `type TimelineGroup = { id: string; cause?: TimelineStep; start?: number; durationMs?: number; ended: boolean; steps: TimelineStep[]; counts?: Partial<Record<StepKind, number>>; failed?: number; notKnown?: number; outside: boolean }` (M4-S10-T12)
  - `useConversationData` in `src/window/chat/use-conversation.ts`: `useConversationData(workspace: Workspace): ConversationData` (M4-S10-T11)
  - `parseQuery` in `src/shared/search-query.ts`: `parseQuery(text: string): Outcome<SearchQuery, "empty" | "too_long">` (M4-S10-T02)
  - `findTerms` in `src/shared/search-query.ts`: `findTerms(text: string, query: SearchQuery): SearchMatch[] | undefined` (M4-S10-T02)
  - `go` in `src/window/navigation/addresses.ts`: `go(env: WindowEnvironment, address: Address, options?: { replace?: boolean }): void` (M4-S3-T01)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)

**Goal.** The person sees only the steps of a kind, with some words, of one file or with a failure, and knows what the filter did not examine.

**Steps**
1. In `timeline-filter.ts`, export the pure function `filterSteps`. All parts must match. An empty part matches each step.
2. `words` uses `parseQuery` and `findTerms` on the title, the text, the input and the output of the step. `file` matches a part of the path in the title, the input or the difference of an `edit` or `read` step.
3. `onlyFailed` matches the result `failed`, and not `not known`.
4. `filterOf` makes the filter from the items `kinds`, `words`, `file` and `failed` of the page address. A name of a kind that is not known is omitted. A change of the filter calls `go` with `replace: true`.
5. The groups of the turns stay and show only the matching steps. A group without a match is absent. The summary of a group keeps its numbers, with "<n> of <m> steps match".
6. If `noOlder` of the `Conversation` is `false`, show below the last step "Older steps are not loaded. The filter did not examine them." with the button "Load older steps", which calls `loadOlder` up to 10 times and stops at `noOlder`.
7. Without a match, show "No loaded step matches." and the sentence of step 6, or "No step matches." if `noOlder` is `true`. A failed load shows its cause with "Try again".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-45: each part of the filter gives its steps` | `src/window/search/timeline-filter.test.ts` | For ten known steps, each part alone and the parts `kinds` and `words` together give the identifiers that the test lists. A step with the result `not known` is not in the result of `onlyFailed`. |
| `SRC-46: an empty result tells that older steps are not loaded` | `src/window/search/timeline-view.test.tsx` | With `noOlder` `false`, the page has "No loaded step matches." and "Load older steps". After a press, the step with the word shows. |
| `SRC-46: an empty result with all steps loaded says so` | same | The page has "No step matches." and no control to load. |
| `SRC-45: a failed load of older steps keeps the filter` | same | The cause and "Try again" are there. The items of the address and the shown steps are the same as before. |

**Acceptance**

```sh
bun test src/window/search/timeline-filter.test.ts src/window/search/timeline-view.test.tsx
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The filter changes no event of the conversation object.
- [ ] The page address gives the same filter after a reload.

### M4-S10-T15 Show the search end to end

- Size: medium
- Depends on: M4-S10-T06b, M4-S10-T09, M4-S10-T10, M4-S10-T14
- Implements: none
- Secondary: SRC-31, SRC-33, SRC-38
- Read: docs/build/conventions.md sections 6.6 and 8
- Files: create `scripts/dev/demo-m4-s10.ts`; create `tests/browser/timeline.test.ts`; change `tests/browser/search.test.ts`
- Gives: none
- Uses:
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)

**Goal.** The search and the timeline have a test in a real browser, and one script shows them with real workspaces.

**Steps**
1. In `timeline.test.ts`, use `describeBrowser` and a `RecordingTarget` whose `activity.list` gives pages of 3000 events in 200 turns.
2. Add to `search.test.ts` one path with the keys only: open the quick search, go to the search of the conversations, open a hit, and use the "Back" key of the browser.
3. Create `scripts/dev/demo-m4-s10.ts`. It makes a temporary `MINDHEAD_HOME`, starts `mindhead serve` and three workspaces with the scripted harness. Each agent prints the word `heliotrope` in one turn. It uses `createApiClient` for each call.
4. STEP 1 searches and prints one hit of each workspace. STEP 2 stops the second workspace and removes the third one, searches again, and prints three hits with their states and no gap.
5. STEP 3 pauses the main container of the first workspace with the engine command `pause`, searches, and prints the gap `no-answer` and `tookMs`. STEP 4 searches for an absent word and prints 0 hits with the gap.
6. STEP 5 continues the container with `unpause` and prints the kinds of the events of the first turn. STEP 6 deletes the text of the removed workspace with `search.forget`, and prints that the search has two hits.
7. The script prints `STEP <n> OK: <text>` for each step and `M4-S10 DEMO PASSED` as the last line. It exits with 1 at the first step that fails, and removes all its workspaces also then.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `SRC-38: a long timeline draws few steps and keeps its place` | `tests/browser/timeline.test.ts` | At the start, fewer than 300 step elements are in the page. After older steps load above, the first visible step has the same distance to the top, with a difference of at most 1 pixel. |
| `SRC-33 SRC-31: the keyboard alone goes to a hit and back` | `tests/browser/search.test.ts` | After the "Back" key, the field has the query, and the opened hit has the focus. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/timeline.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/search.test.ts
bun scripts/dev/demo-m4-s10.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `5 pass`, `0 fail`; the script prints `STEP 1 OK` to `STEP 6 OK` and `M4-S10 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The script calls `unpause` also if a step fails.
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
