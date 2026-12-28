# M4-S6 Chat

Milestone: M4 window
Sprint: M4-S6
Depends on: M4-S5
Requirements: CHT 1-52
Specifications: docs/specs/window/chat.md
Tasks: 15
New dependencies: none

## Goal

A person reads the conversation of an agent as a chat and writes to the agent from there.
The chat comes from the record of the harness, not from the terminal, and all text of an agent is data.
A long conversation stays fast, the text does not move under the reader, and an address leads to one message.

## Prerequisites

```sh
bun run check
bun run trace M4-S5
podman info --format '{{.Host.Security.Rootless}}'
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
```

Expected: exit code 0 for each; the trace prints `0 requirements without a test`; `true`.

## Deliveries

- D1: The controller gets the conversation from the record of the harness, and the window keeps it (M4-S6-T01, M4-S6-T03, M4-S6-T04, M4-S6-T05, M4-S6-T06, M4-S6-T07, M4-S6-T08).
- D2: The chat shows text from an agent as data in the text format of CHT-44 to CHT-52 (M4-S6-T09, M4-S6-T10, M4-S6-T11).
- D3: The rows and the scroll position obey CHT-18 to CHT-25 (M4-S6-T12, M4-S6-T13).
- D4: The window goes to a hit in a conversation (M4-S6-T14, M4-S6-T15).
- D5: A person sends a message from the chat and sees the message queue (M4-S6-T02).

## Tasks

### M4-S6-T01 Show the messages that the controller knows

- Size: medium
- Depends on: none
- Implements: CHT-1, CHT-49
- Read: docs/specs/window/chat.md section 4 "Activity events", "The fields of an activity event" with table 1, and "Event pages, cursor and look"
- Files: create `src/shared/activity.ts`; create `src/controller/chat/activity-list.ts`; create `src/window/chat/chat-view.tsx`; change `src/server/handlers.ts`; create `src/controller/chat/activity-list.test.ts`; create `src/window/chat/chat-view.test.tsx`

**Goal.** The Chat view asks for the newest 100 activity events and shows the messages of the person, of Mindhead and of agents. This is the thin slice.

**Steps**
1. In `src/shared/activity.ts`, export zod schemas for each kind of table 1 as one `activityEventSchema` (a union on `kind`), the type `ActivityEvent` and `type EventPage = { events: ActivityEvent[]; cursor: string; more: boolean; coverage: "full" | "messages"; why?: string }`. Each event has `id`, `at`, `updatedAt?` and `approximate?`.
2. An `id` starts with the 13 digits of `at` and then `-c-<record identifier>` for an event of the controller, or `-r-<...>` for one of a record. Text order is thus time order. A cursor is `<13 digits of the change time>-<id or empty>`. The change time is `updatedAt` or `at`.
3. Export `rewindCursor(cursor: string, ms: number): string`, which makes a cursor `ms` earlier with an empty identifier, and `comparePosition(a, b)`.
4. In `activity-list.ts`, export `listActivity(controller, params: { id, cursor?, before?, limit? }): Promise<Outcome<EventPage>>`. For now it makes events from the records of the controller: the task prompt and delivered messages of the person (`person`), Mindhead and other agents (`message` with `by`), questions, answers, reports, publication requests, publications, checkpoints, starts and exits. `coverage` is `messages` and `why` is "Mindhead does not read the record of this harness yet."
5. Without a cursor, give the newest `limit` events (default 100). With `cursor`, give the events whose change is after it, oldest first. With `before`, give the newest events before this identifier. `more` tells that others exist in this direction.
6. Add the handler `activity.list` to `HANDLERS` and remove it from `LATER_METHODS`.
7. In `chat-view.tsx`, export `ChatView`, register it for the view `chat` with `registerView`, and show each event as one row. The text of `person` and `message` is plain characters with `white-space: pre-wrap` and the source above it: "You", "Mindhead" or the name of the agent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-1: the newest page has 100 events in the order of time` | `src/controller/chat/activity-list.test.ts` | With 150 delivered messages, a call without a cursor gives the newest 100 with `more: true`. `before` the oldest gives the other 50 with `more: false`. |
| `CHT-1: a cursor gives only later changes` | same | Two new messages after the cursor. The page has these two, and its cursor gives an empty page next. |
| `CHT-1: a new conversation asks for the newest 100 events` | `src/window/chat/chat-view.test.tsx` | The first request is `activity.list` with the workspace, no cursor and `limit` 100 or no limit. |
| `CHT-49: the text of a person, Mindhead and an agent has no format` | same | The text `**a** <b>c</b> # d` of each source shows these exact characters and its source. |

**Acceptance**

```sh
bun test src/controller/chat/activity-list.test.ts src/window/chat/chat-view.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The coverage and its cause are visible above the chat when the coverage is `messages`.
- [ ] `ActivityEvent` has one definition for the supervisor, the controller and the window.

### M4-S6-T02 Write a message from the chat

- Size: medium
- Depends on: M4-S6-T01
- Implements: none
- Read: docs/specs/agents/delivery.md section 4.2; docs/specs/interfaces/server-interface.md section 4, table 9
- Files: create `src/window/chat/composer.tsx`; create `src/window/chat/message-queue.tsx`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/composer.test.tsx`

**Goal.** A person sends a message to the agent from the chat, and sees each message that waits with its cause.

**Steps**
1. In `composer.tsx`, export `Composer({ workspace })` with a `DraftField` (`src/window/navigation/draft-field.tsx`), the key `message:<workspace>` and the label "Message to <agent>". Enter sends, and Shift+Enter makes a new line. During a text composition of an input method, Enter does not send.
2. If the agent is `idle`, "Send" sends `agent.say`. If it works or starts, the button is "Add to the queue" and sends `queue.add`, and a second control "Send now" sends `queue.send` with the text.
3. In the state `waiting` or `unknown`, explain that a text can answer a harness prompt. Send only after the person selects "Send to this terminal". The call then has `force` with the identifier of the agent terminal.
4. Show the `Delivery` of the answer in words: `sent`, `waits` with the position and the cause, `started`, `failed` with the cause, and `maybe` with "Look at the terminal. It is not known if the text arrived."
5. In `message-queue.tsx`, export `MessageQueue`. It shows the objects `queueEntry` of the workspace in their sequence with text, cause and status. Each has "Send now", "Edit", "Up", "Down" and "Delete". The calls are `queue.send`, `queue.hold` with `queue.update`, `queue.move` and `queue.delete`, with the revision of the entry.
6. "Pause" and "Continue" send `queue.pause`. "Delete all" sends `queue.clear` and then offers "Put back" with `queue.putBack`.
7. If the workspace does not run, the composer stays and the message goes to the queue. The text says when Mindhead sends it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `an idle agent gets the text at once and a busy one through the queue` | `src/window/chat/composer.test.tsx` | `idle` sends `agent.say`. `working` sends `queue.add`, and "Send now" sends `queue.send`. |
| `an open harness prompt needs an input authorization` | same | In `waiting`, no call goes out before the selection. The call then has `force` with the terminal. |
| `a delivery that is not known shows its words` | same | The status `maybe` shows the text of step 4, and the composer does not send again. |
| `a queue entry with an old revision is not changed` | same | `revision-old` shows its error at the entry, and the new text of the state is there. |
| `the text stays until a success` | same | After `failure` and after no answer, the field has the text. |

**Acceptance**

```sh
bun test src/window/chat/composer.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The composer writes to the terminal only through the methods of the server.
- [ ] The window never repeats a delivery by itself.

### M4-S6-T03 Read lines of a record safely

- Size: medium
- Depends on: M4-S6-T01
- Implements: CHT-36, CHT-37, CHT-38, CHT-39
- Read: docs/specs/window/chat.md section 4 "The record of a harness"
- Files: create `src/supervisor/chat/record-files.ts`; create `src/supervisor/chat/record-lines.ts`; create `src/supervisor/chat/record-lines.test.ts`; create `src/supervisor/chat/record-files.test.ts`

**Goal.** The supervisor reads complete lines from regular record files, with a limit, and one bad line or file never stops it.

**Steps**
1. In `record-files.ts`, export `openRecordFiles(directory: string, pattern: string): Promise<Outcome<RecordFile[], "no_permission" | "absent">>`. The directory and the pattern come from the element "Status interface" of the harness definition. Sort the files by their change time, the newest first.
2. Open each path with `O_RDONLY | O_NOFOLLOW | O_NONBLOCK`, then use `fstat`. Keep only regular files. Also refuse the directory itself, or a directory in its path below the home directory, if it is a symbolic link. A refused entry is not an error: skip it and count it.
3. In `record-lines.ts`, export `RECORD_READ_LIMIT_BYTES = 16777216 // CHT-39` and `class ReadBudget`, which counts the bytes of one request over all files.
4. Export `linesBackward(file, from: number, budget)` and `linesForward(file, from: number, budget)`. Each is an async generator of `{ offset: number; text: string }`, reads blocks of 64 KiB, and gives only lines that end with a newline. A last line without a newline is not given (CHT-36).
5. A line longer than 1 MiB is skipped with its offset, and the read continues after it. The budget counts its bytes.
6. When the budget ends, the generator ends with the return value `"budget"`. The caller then sets `more: true` and does not say that the conversation starts there.
7. Export `parseLine(text: string): Outcome<Record<string, unknown>, "not_an_object">`. Text that is not JSON, an empty line and a JSON list give `failure`, and the reader goes to the next line.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-36: a half line comes one time after it is complete` | `src/supervisor/chat/record-lines.test.ts` | Write a half line at the end and read: it is absent. Complete it and read again: it is there one time, with the same offset. |
| `CHT-37: lines that are not known do not stop the read` | same | Two correct lines with an empty line, a text that is not JSON and a JSON list between them. The two correct ones come out. |
| `CHT-39: one request reads at most 16 MiB` | same | A file of 100 MiB. The sum of the bytes of all `read` calls is at most 16777216, and the result says `budget`. |
| `CHT-37: a character of more than one byte at the border of a block is correct` | same | A line with many `ä` and `€` over a block border comes out equal in the two directions. |
| `CHT-38: links and pipes are not read` | `src/supervisor/chat/record-files.test.ts` | The directory has a regular file, a symbolic link to `/etc/passwd`, a named pipe and a directory. Only the first is in the result, and the call ends in less than 1 second. |
| `CHT-38: a record directory that is a link is refused` | same | The directory itself is a symbolic link. The result is `failure`. |

**Acceptance**

```sh
bun test src/supervisor/chat/record-lines.test.ts src/supervisor/chat/record-files.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No function reads a complete file into memory.
- [ ] The type of a file is examined on the open file, not on its path.

### M4-S6-T04 Make activity events from a record

- Size: medium
- Depends on: M4-S6-T03
- Implements: CHT-35, CHT-40, CHT-41
- Read: docs/specs/window/chat.md section 4 "The fields of an activity event" with tables 1 and 2
- Files: create `src/supervisor/chat/record-reader.ts`; create `src/supervisor/chat/activity.ts`; change `src/controller/chat/activity-list.ts`; change `src/testing/scripted-harness/main.ts`; create `src/supervisor/chat/activity.test.ts`; change `src/controller/chat/activity-list.test.ts`

**Goal.** The supervisor answers `activity.list` from the record of the scripted harness, and the controller joins it with its own events.

**Steps**
1. In `record-reader.ts`, export `interface RecordReader { id: string; read(line: Record<string, unknown>, offset: number): RecordItem[] }`. `RecordItem` is `{ event }`, or `{ resultOf: string; ok: boolean; output: string; at: number }` for the result of a tool call. Export `RECORD_READERS: Map<string, RecordReader>` by the identifier of the harness.
2. In the same file, make the reader for the harness `scripted`. Its line format is in the function of `src/testing/scripted-harness/main.ts` that writes the conversation record. Each command `$ ` is a tool call of the type `command`. If the record has no separate lines for the start and the result of a command, add them there with one identifier for the two.
3. In `activity.ts`, handle the link request `activity.list` with `cursor`, `before` and `limit`. Read backward from the end, or from the offset in `before`, and join each result with its call through the identifier (CHT-41). `updatedAt` of a call is the time of its result.
4. The `id` of a record event is `<13 digits of at>-r-<first 8 characters of the SHA-256 of the file name>-<offset>-<number in the line>`. For `before`, read up to 256 KiB after this offset to find the results of calls that are near the border.
5. In `listActivity`, ask the supervisor first. For `success`, join the two lists by position with `coverage: "full"`. For a harness without a reader, a stopped workspace, `failure` or `unknown`, give the events of the controller with `coverage: "messages"` and the cause in `why` (CHT-40). The limit of the request is 3 seconds.
6. The controller checks each event of the supervisor with `activityEventSchema`, drops an incorrect one and marks all text as text from the agent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-35: the page comes from the lines of the record` | `src/supervisor/chat/activity.test.ts` | A record with a prompt, two commands and a text. The page has these events in sequence, with their times, and a line only on the terminal is absent. |
| `CHT-41: three calls at the same time get their own results` | same | Start three calls and end two in the opposite sequence. Each of the two has its output. The third has no `ok`. |
| `CHT-40: a record without a read permission gives the cause` | same | Mode `000` for the directory. The answer is `failure` with the cause, not an empty page. |
| `CHT-41: a result after the border of an older page is found` | same | `before` an event whose call is older and whose result is newer. The call has its result. |
| `CHT-40: an unreadable record gives the messages of the controller` | `src/controller/chat/activity-list.test.ts` | The supervisor gives `failure`. The page has `messages`, the cause and the task prompt. |

**Acceptance**

```sh
bun test src/supervisor/chat/activity.test.ts src/controller/chat/activity-list.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `RECORD_READERS` is the only list of readers. M4-S10 uses the same readers for the search.
- [ ] `src/supervisor/` reads no terminal screen for the chat.

### M4-S6-T05 Read the record of the first harness

- Size: medium
- Depends on: M4-S6-T04
- Implements: CHT-35, CHT-37, CHT-41, CHT-43
- Read: docs/specs/window/chat.md section 4 "The fields of an activity event"; docs/specs/product/definition.md table 5, row "Harness"
- Files: create `src/supervisor/chat/first-record.ts`; create `src/testing/fixtures/records/first-harness.jsonl`; change `src/supervisor/chat/record-reader.ts`; change `src/supervisor/chat/activity.ts`; change `src/shared/activity.ts`; create `src/supervisor/chat/first-record.test.ts`

**Goal.** The conversation of the harness of the first complete case becomes activity events with the correct types of tool calls.

**Steps**
1. If M3-S6 left a copy of a real record in its status fixtures (`grep -rl '"tool_use"' src/testing/fixtures`), take the lines of the test from it. Otherwise write `first-harness.jsonl` by hand with the fields of steps 2 to 5. It has no real name, path or key.
2. A line has `type`, `uuid`, `timestamp` (ISO 8601) and `message` with `role` and `content`. `content` is a text, or a list of parts with `type`. A line with the `type` `user` or `assistant` is used. Each other `type` is ignored.
3. `assistant`: a part `text` gives the kind `agent`. A part `tool_use` has `id`, `name` and `input` and gives the kind `tool`. A part `thinking` or `redacted_thinking` gives nothing.
4. `user`: a text, or a part `text`, gives the kind `person`, except for `isMeta: true`. A part `tool_result` has `tool_use_id`, `is_error` and `content`, and gives a result with `ok` = not `is_error`. An absent `is_error` is a success, because the result is there.
5. A line with `isSidechain: true` belongs to a helper and gives nothing. The tool call that started the helper shows its task and its result.
6. The type of a tool by its `name`: `Bash` `command`; `Read` and `NotebookRead` `read`; `Edit`, `Write`, `MultiEdit` and `NotebookEdit` `edit`; `Grep`, `Glob` and `LS` `search`; `WebFetch` and `WebSearch` `web`; `Task` and `Agent` `helper`; `TodoWrite` and `ExitPlanMode` `plan`; each other name `other`.
7. `title` is the command, the path, the pattern, the address or the task, else the name. For an edit, make `diff`, `added` and `removed` from the old and the new text of the input. Register the reader with the identifier of the built-in harness definition of M3-S6.
8. In `src/shared/activity.ts`, export `cutEvent(event: ActivityEvent): ActivityEvent`. It cuts each field to table 2, counted in characters, and sets `cut: true` (CHT-43). The supervisor uses it for each event before the event goes on the link.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-35: the record gives the messages and the steps in sequence` | `src/supervisor/chat/first-record.test.ts` | The file has a prompt, a text, one call of each type and a second turn. The events have the kinds, texts and times of the lines. |
| `CHT-41: each result goes to its call` | same | Three calls in one line with results in a different sequence. A result with `is_error: true` gives `ok: false`. |
| `CHT-37: an unknown type and an unknown part do not stop the reader` | same | A line of the type `zz` and a part of the type `zz` between two messages. The two messages are there. |
| `CHT-35: helpers and thoughts are not in the chat` | same | A line with `isSidechain` and a part `thinking` give no event. The helper call has its task and its result. |
| `CHT-43: each field is cut to table 2 with a mark` | same | One event for each field with one character above its limit. The lengths are those of table 2 and `cut` is `true`. At the limit, `cut` is absent. |
| `CHT-41: an unknown tool has its name and its input` | same | The type is `other`, and `name` and `input` are there. |

**Acceptance**

```sh
bun test src/supervisor/chat/first-record.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The reader reads no field that is not in steps 2 to 5 without a check of its type.
- [ ] Only `record-reader.ts` names the reader.

**Common mistakes.** The format is private to the harness and can change. An absent field gives no event, never an exception and never a success.

### M4-S6-T06 Keep the events in the window

- Size: medium
- Depends on: M4-S6-T04
- Implements: CHT-8, CHT-12, CHT-15, CHT-16, CHT-17
- Read: docs/specs/window/chat.md section 4 "Event pages, cursor and look" and "The record of a harness"
- Files: create `src/window/chat/conversation.ts`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/conversation.test.ts`

**Goal.** The window has one sequence of events without gaps, copies or double messages, and with a limit.

**Steps**
1. In `conversation.ts`, export `class Conversation` with `events: readonly ActivityEvent[]`, `cursor: string | null`, `coverage`, `applyNewest(page: EventPage): "joined" | "replaced"`, `applyChanges(page)`, `applyOlder(page)` and `trim(atEnd: boolean)`. It has no timer and no call.
2. An event with a known `id` replaces the old one only if its JSON text is different. If it is equal, keep the same object (CHT-8). Keep the sequence by `id`.
3. `applyNewest`: if the page has an event with an `id` that is in memory, join. If not, and the memory is not empty, replace all events by the page (CHT-12). An empty newest page of a known conversation changes nothing when its coverage is `messages`.
4. `olderThan(): string | null` gives the `id` of the oldest event. A request for older events uses only this value as `before` (CHT-15). Keep `noOlder: boolean` when a page says `more: false`.
5. `trim(true)`: with more than `EVENT_LIMIT = 6000 // CHT-16`, keep the newest `EVENT_KEEP = 3000 // CHT-16` and set `noOlder` to `false`. `trim(false)` changes nothing.
6. Export `shownEvents(events): ActivityEvent[]`. Two messages with the same source class and equal text after `trim()`, from the two sources `-c-` and `-r-`, and less than 120000 ms apart (CHT-17), show one time: keep the one of the controller, because it knows its author. Join each event with at most one other. Two equal messages of one source both stay.
7. `shownEvents` keeps the identity of the objects and uses the last result for an equal input.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-8: an unchanged event keeps its object` | `src/window/chat/conversation.test.ts` | Apply the same event two times. The object is the same. With a new result, it is a different one, and its neighbors are the same. |
| `CHT-12: a newest page that does not join replaces the events` | same | Events 1 to 100, then a page 300 to 399. Only the page is there. A page 90 to 189 joins. |
| `CHT-15: older events are asked from before the oldest one` | same | `olderThan` is the smallest `id`, also after a replacement. |
| `CHT-16: above 6000 events the newest 3000 stay at the end only` | same | `trim(true)` with 6001 keeps 3000. With 6000 it changes nothing. `trim(false)` keeps 6001. |
| `CHT-17: one message of two sources is shown one time` | same | The same text 1 minute apart from the two sources gives one row. 2 minutes apart gives two. Two equal texts of one source give two. |

**Acceptance**

```sh
bun test src/window/chat/conversation.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `Conversation` is the only holder of events in the window.
- [ ] No function changes an event object.

### M4-S6-T07 Look for new events at the correct times

- Size: medium
- Depends on: M4-S6-T06
- Implements: CHT-2, CHT-3, CHT-4, CHT-5, CHT-6
- Read: docs/specs/window/chat.md section 5 "Get and keep the conversation", the paragraph after the list
- Files: create `src/window/chat/look-timer.ts`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/look-timer.test.ts`

**Goal.** The chat is current when the agent works, and asks for nothing when nobody looks.

**Steps**
1. In `look-timer.ts`, export `LOOK_WORKING_MS = 1500 // CHT-3` and `LOOK_IDLE_MS = 6000 // CHT-4`.
2. Export `class LookTimer` with `constructor(env, look: () => Promise<void>)`, `update(facts: { agentState: string | undefined; openEntries: string[]; queue: string[] })` and `stop()`.
3. The next look starts one interval after the start of the last one. The interval is `LOOK_WORKING_MS` for `working` and `starting`, and `LOOK_IDLE_MS` for each other state.
4. If the state, the entries or the queue in `update` differ from the last call, start a look at once. If a look is in progress, set one mark, and start one look when it ends (CHT-2 before CHT-6). Many changes during a look give one further look.
5. If the page is not visible, start no look and stop the timer. When it is visible again, start a look at once.
6. A look that fails counts as ended. The next one starts at its interval.
7. `ChatView` makes one timer for the open conversation and stops it when the view closes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-2: a second look waits for the first` | `src/window/chat/look-timer.test.ts` | Hold the answer and call `update` with a change three times. One request is there. Release it. Exactly one more goes out. |
| `CHT-3 CHT-4: the intervals are 1.5 and 6 seconds` | same | With the test clock, count the starts in 12 seconds: 8 for `working` and for `starting`, 2 for `idle`. |
| `CHT-5: a hidden page sends nothing` | same | Hide the page and advance 60 seconds: 0 requests. Show it: 1 at once. |
| `CHT-6: a change starts a look at once` | same | Change the agent state, then an Inbox entry, then the queue. Each gives a request without an advance of the clock. |

**Acceptance**

```sh
bun test src/window/chat/look-timer.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] At most one request of the methods `activity.list` for changes is open.
- [ ] `stop()` leaves no timer.

### M4-S6-T08 Catch up after an absence

- Size: medium
- Depends on: M4-S6-T07
- Implements: CHT-7, CHT-9, CHT-10, CHT-11, CHT-13, CHT-14
- Read: docs/specs/window/chat.md section 4 "Event pages, cursor and look"
- Files: create `src/window/chat/catch-up.ts`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/catch-up.test.ts`; create `tests/e2e/chat.test.ts`

**Goal.** One look brings the conversation up to date with few requests, and a record that is unreadable for a time removes nothing.

**Steps**
1. In `catch-up.ts`, export `CURSOR_REWIND_MS = 5000 // CHT-7`, `NEWEST_AFTER_MS = 60000 // CHT-9` and `CATCH_UP_PAGES = 10 // CHT-10`.
2. Export `catchUp(conversation: Conversation, list: (params) => Promise<Outcome<EventPage>>, now: number, lastLook: number | null): Promise<Outcome<true>>`. The look of `LookTimer` calls it.
3. Without a cursor, or if more than `NEWEST_AFTER_MS` passed after `lastLook`, ask for the newest page and use `applyNewest`.
4. Else ask with `rewindCursor(cursor, CURSOR_REWIND_MS)` of `src/shared/activity.ts`. As long as the answer has `more`, ask with its cursor. Stop if this cursor is not after the last one (CHT-11).
5. After 10 pages with `more`, ask for the newest page and use `applyNewest` (CHT-10).
6. If the coverage was `full` and a page has `messages`, keep all events with `-r-`, add the new ones of the controller, and show `why` above the chat (CHT-13). Do not replace events in this case.
7. If the coverage was `messages` and a page has `full`, ask for the newest page and use `applyNewest` (CHT-14).
8. A `failure` or `unknown` changes no event and no cursor. The chat shows the cause with "Try again".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-7: the first request starts 5 seconds before the cursor` | `src/window/chat/catch-up.test.ts` | The recorded cursor has a time 5000 ms before the one in memory. A late event with an older time comes in. |
| `CHT-9: after more than 60 seconds the newest page comes` | same | 61 seconds: no cursor in the request. 60 seconds: with a cursor. |
| `CHT-10: after 10 pages with more the newest page comes` | same | The server always says `more`. There are 10 requests with a cursor, then one without. |
| `CHT-11: a cursor that does not advance stops the requests` | same | `more` with an equal cursor gives one request in total. |
| `CHT-13: an unreadable record keeps the steps` | same | `full`, then `messages` with a cause. The tool calls are still there, and the cause is shown. |
| `CHT-14: a readable record gets the newest page again` | same | `messages`, then `full`. One more request without a cursor goes out. |
| `CHT-35: the terminal screen is not a source of the chat` | `tests/e2e/chat.test.ts` | The harness `scripted` runs `printf` with a line that looks like a step on its terminal. The page has the command and no event for the false step. Compare the events with the lines of the record. |

**Acceptance**

```sh
bun test src/window/chat/catch-up.test.ts
bun test tests/e2e/chat.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `catchUp` gets the time as a parameter and has no timer.
- [ ] No path deletes events after a failed request.

### M4-S6-T09 Show the text of an agent

- Size: medium
- Depends on: M4-S6-T01
- Implements: CHT-44
- Read: docs/specs/window/chat.md section 4 "The text format" with table 3; docs/build/conventions.md section 2 row "Chat text"
- Files: create `src/window/chat/text-format.ts`; create `src/window/chat/formatted-text.tsx`; create `src/window/chat/code-colors.ts`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/text-format.test.ts`; create `src/window/chat/formatted-text.test.tsx`

**Goal.** The text of an agent shows the forms of table 3, and each other form shows as its characters.

**Steps**
1. In `text-format.ts`, export `parseText(text: string): Block[]`. It is pure and gives data, never HTML. `Block` is `paragraph`, `heading`, `list` (with `ordered`, `start` and items), `code` (with `language`), `table`, `quote` or `line`. `Inline` is `text`, `bold`, `italic`, `strike`, `code`, `break` or `link`.
2. The forms are: `#` to `######`; `-`, `*`, `+` and `1.` lists with a depth by their indentation, up to 8; `[ ]` and `[x]`; fences with three or more backticks or tildes; tables with a separator line; `>`; `---`; `**`, `__`, `*`, `_`, `~~`, one or more backticks; `[text](address)`.
3. A mark that does not close is its characters. `_` inside a word is a character. An image `![a](b)`, an HTML element, a reference link, a footnote and all other forms are their characters.
4. The work is linear in the length of the text: use no regular expression with a nested repeat. A fence that is not closed goes to the end of the text, because the agent still writes.
5. In `formatted-text.tsx`, export `FormattedText({ text, workspace })`. It makes React elements from the blocks. It never uses `dangerouslySetInnerHTML`. A heading is `<p>` with bold text. A check mark is the text "Done:" or "Open:" for a screen reader and a sign, not an `<input>`.
6. A code block and a table have their own scroll area with `tabIndex={0}`. A code block has "Copy", which writes to the clipboard.
7. In `code-colors.ts`, export `colorCode(code, language): { text: string; kind: "comment" | "string" | "number" | "word" | "plain" }[]`, for the languages with `#` and with `//` comments. A different language is `plain`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-44: each form of table 3 has its block` | `src/window/chat/text-format.test.ts` | One sample for each row of table 3 gives the block or the inline form. |
| `CHT-44: other forms are their characters` | same | An image, `<script>`, `<button>`, `<style>`, a reference link and a mark that does not close come back as `text` with the same characters. |
| `CHT-44: a hostile text ends in time` | same | 100000 times `*`, `[`, `>`, a backtick and a vertical bar each parse in less than 1 second. |
| `CHT-44: the page has no element of the agent` | `src/window/chat/formatted-text.test.tsx` | The samples of the first two tests give no `script`, `button` (except "Copy"), `img`, `input`, `style` or `h1` to `h6`. |

**Acceptance**

```sh
bun test src/window/chat/text-format.test.ts src/window/chat/formatted-text.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/window/chat/` contains no `innerHTML`.
- [ ] The joined characters of all inline texts of a form that is not known are equal to the source.

**Out of scope.** Links and special characters (M4-S6-T10). Tool calls and folds (M4-S6-T11).

### M4-S6-T10 Make links and special characters safe

- Size: medium
- Depends on: M4-S6-T09
- Implements: CHT-45, CHT-46, CHT-47, CHT-48
- Read: docs/specs/window/chat.md section 4 "The text format"
- Files: create `src/window/chat/safe-link.tsx`; create `src/shared/visible-text.ts`; change `src/window/chat/formatted-text.tsx`; create `src/window/chat/safe-link.test.tsx`; create `tests/browser/chat-text.test.ts`

**Goal.** A link shows where it goes and gives nothing away, and no character can hide a part of a text.

**Steps**
1. In `src/shared/visible-text.ts`, export `visibleParts(text: string): ({ text: string } | { mark: string })[]`. The characters below U+0020 except newline and tab, U+007F to U+009F, U+061C, U+200B, U+200E, U+200F, U+202A to U+202E, U+2060, U+2066 to U+2069 and U+FEFF give a mark such as `U+202E`.
2. Use it for each text of the chat, also in code, in titles and in the texts of M4-S6-T01. Show a mark as `[U+202E]` in a `<span>` with its own style. Change `OutsideWords` of `src/window/navigation/outside-words.tsx` to use the same function.
3. In `safe-link.tsx`, export `linkTarget(address: string, workspace): { kind: "web"; url: string } | { kind: "file"; path: string; line?: number } | null`. `web` needs `new URL(address)` with the protocol `http:` or `https:` and no user name or password. `file` is a relative path, or a path below `/workspace/`, without `..`, and optionally `:<line>`. Each other address gives `null`, and the source characters show.
4. An address in the text without the form of a link is also a link if it starts with `https://` or `http://`. Punctuation at its end does not belong to it.
5. A `web` link is `<a href target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">`. If its text differs from the address, show the address after it. Show the host in the form that the URL has, thus with `xn--` for special letters.
6. A `file` link goes to `#/agents/<id>/files?file=<path>&line=<line>` in the same page.
7. The chat makes no element that gets data from an address: no `img`, `iframe`, `link`, `style` with `url(` and no `prefetch`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-46: only web addresses and files of the workspace are links` | `src/window/chat/safe-link.test.tsx` | `https`, `http` and `src/a.ts:3` are links. `javascript:`, `data:`, `file:`, `//host/x`, `../x`, `https://a:b@c/` and ` jAvAsCrIpT:` show their characters. |
| `CHT-46: a link shows its address if its text is different` | same | `[https://bank.example](https://evil.example)` shows the two. |
| `CHT-48: special characters are visible marks` | same | An escape sequence, U+202E and U+200B in a paragraph, in code and in a title of a tool call each show a mark. |
| `CHT-45: no address in a message gets a request before a click` | `tests/browser/chat-text.test.ts` | A message with an image, a link, a style and an HTML element with the address of a server of the test. After 2 seconds the server has 0 requests. After a click on the link it has 1. |
| `CHT-47: the opened page has no access to the window` | same | The opened page reports `window.opener` `null` and an empty `document.referrer`, and the request has no `Referer`. |

**Acceptance**

```sh
bun test src/window/chat/safe-link.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/chat-text.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `linkTarget` is the only function that makes an address of a text into a link.
- [ ] The test server is on `127.0.0.1`.

**Common mistakes.** Do not test the start of the text with `startsWith("javascript:")`. Accept only the permitted protocols of a parsed URL.

### M4-S6-T11 Show tool calls and long messages

- Size: medium
- Depends on: M4-S6-T06, M4-S6-T10
- Implements: CHT-42, CHT-50, CHT-51, CHT-52
- Read: docs/specs/window/chat.md section 4 "The text format", last paragraphs, and "Rows and the drawn part", last paragraph
- Files: create `src/window/chat/rows.ts`; create `src/window/chat/tool-row.tsx`; create `src/window/chat/message-row.tsx`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/rows.test.tsx`

**Goal.** Each step of an agent is one short row that tells its result in a word, and the person can see all of it.

**Steps**
1. In `rows.ts`, export `makeRows(events: readonly ActivityEvent[], agentRuns: boolean): Row[]`. `Row` has `key` (the `id` of its first event), `kind` and its events. A question and its answer are one row. A row whose events did not change is the same object.
2. In a completed turn, more than 3 tool calls in sequence are one row `group` with their number and the number of failures. In the present turn, each call is a row.
3. Export `toolResult(event, agentRuns: boolean): "Succeeded" | "Failed" | "Runs" | "Result not known"`. `ok: true` and `ok: false` give the first two. Without `ok`: "Runs" if the turn of the call is in progress and the agent state is `working`, else "Result not known" (CHT-42).
4. In `tool-row.tsx`, export `ToolRow`: a button with `aria-expanded`, a shape for the type with its name for a screen reader, the title, the result as a word and a sign, and the duration. Without `ms`, there is no duration.
5. The unfolded row shows "Input", "Output" and "Diff", each as characters through `visibleParts` in a scroll area. If `cut` is `true`, show "Mindhead cut this text. The complete text is in the record of the harness."
6. In `message-row.tsx`, export `MessageRow`. A message with 1500 or more characters, or 18 or more lines (`FOLD_CHARACTERS`, `FOLD_LINES`, CHT-52), shows its start, a control "Show all of it" and later "Show less".
7. The set of unfolded rows is `openRows: Set<string>` with the keys, above the row components. M4-S6-T13 keeps it for each agent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-42: a call without a result is not a success` | `src/window/chat/rows.test.tsx` | Three calls, two with results. The third shows "Runs". After the end of the agent, it shows "Result not known". |
| `CHT-50: each type of tool call has its row` | same | One call of each of the eight types, one with a failure. Each row has the name of the type, the title, the word of the result and the duration. |
| `CHT-51: an unfolded call shows its input, output, diff and cut` | same | Compare the texts with the event. A cut event shows the text of step 5. |
| `CHT-52: a long message is folded` | same | 1499 characters and 17 lines are not folded. 1500 characters and 18 lines are. The control shows the full text. |
| `CHT-50: more than three calls of a completed turn are one row` | same | Four calls with one failure show "4 steps, 1 failed". Three calls are three rows. |

**Acceptance**

```sh
bun test src/window/chat/rows.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The word of a result never depends on its color.
- [ ] `makeRows` is pure.

### M4-S6-T12 Draw only the rows near the view

- Size: medium
- Depends on: M4-S6-T11
- Implements: CHT-18, CHT-19, CHT-20
- Read: docs/specs/window/chat.md section 4 "Rows and the drawn part"
- Files: create `src/window/chat/row-heights.ts`; create `src/window/chat/row-list.tsx`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/row-heights.test.ts`; create `src/window/chat/older-events.test.tsx`; create `tests/browser/chat-rows.test.ts`

**Goal.** A conversation with thousands of rows draws a small number of them, and older events come when the reader scrolls up.

**Steps**
1. In `row-heights.ts`, export `class RowHeights` with `estimate(row): number`, `measured(key: string, height: number)`, `offsetOf(key): number`, `total(): number` and `visible(top: number, height: number, margin: number): [number, number]`. It is pure. A new width forgets the measured heights.
2. In `row-list.tsx`, export `RowList({ rows, renderRow, onNearTop, scroller })`. It draws the rows of the visible area and `DRAW_MARGIN_PX = 800` above and below it, with empty space for the others.
3. Measure each drawn row with a `ResizeObserver`. The list also always draws the row that has the focus.
4. If the reader is less than `OLDER_DISTANCE_PX = 900 // CHT-19` from the top and `noOlder` is `false`, call `onNearTop`. `ChatView` then asks for `activity.list` with `before: conversation.olderThan()`. Only one such request is open.
5. During the request, show "Reads older messages" at the top. At the first event, show "The conversation starts here", or for the coverage `messages` its cause.
6. A `failure` or `unknown` shows the cause at the top with "Try again". There is no automatic new try before the person selects it (CHT-20).
7. The list has `role="feed"`, and each row is an `<article>` with `aria-posinset` and `aria-setsize="-1"`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-18: the visible part comes from the measured and estimated heights` | `src/window/chat/row-heights.test.ts` | 5000 rows with known heights. `visible` gives the correct first and last row for ten positions. |
| `CHT-20: a failed request for older events shows the error and a new try` | `src/window/chat/older-events.test.tsx` | The answer is `workspace-no-answer`. The cause and "Try again" are there. No second request goes out before the click. |
| `CHT-18: a long conversation draws few rows` | `tests/browser/chat-rows.test.ts` | 5000 events. The number of `<article>` elements is below 100 at the start, in the middle and at the end. |
| `CHT-19: older events come before the reader is at the top` | same | Scroll to 901 pixels from the top: no request. To 899: one request with `before` and the oldest identifier. |

**Acceptance**

```sh
bun test src/window/chat/row-heights.test.ts src/window/chat/older-events.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/chat-rows.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `RowHeights` has no reference to the page.
- [ ] A row that leaves the drawn part loses no state: `openRows` has it.

### M4-S6-T13 Keep the place of the reader

- Size: medium
- Depends on: M4-S6-T12
- Implements: CHT-21, CHT-22, CHT-23, CHT-24, CHT-25
- Read: docs/specs/window/chat.md section 4 "The anchor and the end"
- Files: create `src/window/chat/anchor.ts`; create `src/window/chat/view-memory.ts`; change `src/window/chat/row-list.tsx`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/view-memory.test.ts`; create `tests/browser/chat-scroll.test.ts`

**Goal.** The text on the screen does not move when rows arrive, and a reader at the end stays at the end.

**Steps**
1. In `anchor.ts`, export `END_TOLERANCE_PX = 48` and `type Place = { kind: "end" } | { kind: "anchor"; event: string; distance: number }`. Export `placeOf(scrollTop, height, heights): Place`: at most 48 pixels from the bottom is `end`, else the first row that is completely visible and its distance from the top of the view.
2. Export `scrollFor(place, heights, height): number`.
3. In `RowList`, compute the place after each scroll of the person. After each change of rows, heights or width, set `scrollTop` to `scrollFor(place)` in `useLayoutEffect`, before the browser draws. Ignore the scroll event that this causes. Switch the browser function off with `overflow-anchor: none`.
4. An anchor whose event is gone, for example after a trim, uses the next later event.
5. `ChatView` calls `conversation.trim(place.kind === "end")` after each look.
6. If the place is not `end`, show the control "Jump to newest" with the number of new messages of the agent. It sets the place to `end`.
7. In `view-memory.ts`, export `class ViewMemory` with `keep(workspace, { place, openRows })` and `take(workspace)`. It has the last six agents that the person opened, in memory only. `ChatView` uses it at its start and its end (CHT-21).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-21: the last six agents are kept` | `src/window/chat/view-memory.test.ts` | Keep seven agents. The first is gone, the others give their place and unfolded rows. An agent that opens again counts as the newest. |
| `CHT-22: a reader at the end stays at the end` | `tests/browser/chat-scroll.test.ts` | Add ten rows, and unfold no row. The last row is completely visible after each one. |
| `CHT-23: new rows do not move the text` | same | Scroll up and add rows, and let the last row become higher. The position of one word on the screen changes by at most 1 pixel. |
| `CHT-24: older rows do not move the text` | same | Load two older pages. The same word stays at its position with at most 1 pixel of difference. |
| `CHT-25: the control is there only away from the end` | same | Scroll up: "Jump to newest" is there. Select it: the last row is visible and the control is gone. |
| `CHT-21: the place and the unfolded row come back` | same | Unfold a row, scroll up, open five other agents and come back. The row is unfolded, and the word is at its position. |

**Acceptance**

```sh
bun test src/window/chat/view-memory.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/chat-scroll.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One function sets `scrollTop`.
- [ ] No timer changes the scroll position.

### M4-S6-T14 Find a hit in older history

- Size: medium
- Depends on: M4-S6-T13
- Implements: CHT-26, CHT-27, CHT-28, CHT-29
- Read: docs/specs/window/chat.md section 4 "A hit far back in history"
- Files: create `src/window/chat/find-hit.ts`; create `src/window/chat/hit-status.tsx`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/find-hit.test.ts`; create `src/window/chat/hit-status.test.tsx`

**Goal.** An address with a time and words leads to the message, or the chat tells why it cannot.

**Steps**
1. The address is `#/agents/<id>/chat?at=<milliseconds>&find=<words>`. The search of M4-S10 makes such addresses.
2. In `find-hit.ts`, export `HIT_MARGIN_MS = 120000 // CHT-26` and `HIT_PAGES = 10 // CHT-27`.
3. Export `matchHit(events, hit: { at: number; words: string }): string | null`. It compares after a change to small letters and of each group of white space to one space. Of the messages that contain the words and are at most `HIT_MARGIN_MS` from `at`, it takes the nearest in time.
4. Export `findHit(conversation, hit, readOlder): Promise<HitResult>`. First use `matchHit` on the events in memory. Then read older pages until the oldest event is older than `at - HIT_MARGIN_MS`, and use `matchHit` after each page. Stop after 10 pages.
5. `HitResult` is `{ kind: "found"; event }`, `{ kind: "far" }`, `{ kind: "absent"; reason }`. The reasons are: "The record of the conversation cannot be read now: <why>", "The message has only its start in the chat, and the words are not in it", "The conversation has no such message", and the cause of a failed request.
6. In `hit-status.tsx`, export `HitStatus`. During the search it shows "Looks for the message". For `far` it shows "Keep looking in older messages", which reads 10 more pages, and "Stop looking". For `absent` it shows the reason and the words of the hit.
7. A new address stops an earlier search. A page of an earlier search changes the events but not the scroll position.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-26: the search reads back to 2 minutes before the time` | `src/window/chat/find-hit.test.ts` | A message 90 seconds before `at` in the other source is found. The reading stops with the first page that is older than 2 minutes before `at`. |
| `CHT-27: one search reads at most 10 older pages` | same | The hit is 25 pages back. After 10 requests the result is `far`. A second search reads 10 more. |
| `CHT-29: each cause has its reason` | same | The coverage `messages`, a cut event, no such message and a failed request give the four reasons. |
| `CHT-28: far history shows two controls` | `src/window/chat/hit-status.test.tsx` | The two controls with the words of the requirement are there. "Keep looking in older messages" goes on, and "Stop looking" ends the search. |
| `CHT-29: the reason is on the screen` | same | For `absent`, the reason and the words of the hit are visible. |

**Acceptance**

```sh
bun test src/window/chat/find-hit.test.ts src/window/chat/hit-status.test.tsx
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The search uses `Conversation.applyOlder`, so that the events are there for the reader afterwards.
- [ ] A search that ended sends no more requests.

### M4-S6-T15 Show the hit and demonstrate the chat

- Size: medium
- Depends on: M4-S6-T02, M4-S6-T05, M4-S6-T08, M4-S6-T14
- Implements: CHT-30, CHT-31, CHT-32, CHT-33, CHT-34
- Read: docs/specs/window/chat.md section 5 "Go to a hit"; docs/build/conventions.md section 8
- Files: create `src/window/chat/show-hit.ts`; create `scripts/dev/demo-m4-s6.ts`; change `src/window/chat/message-row.tsx`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/show-hit.test.tsx`; create `tests/browser/chat-hit.test.ts`

**Goal.** The chat scrolls to the found message, marks its words for 3 seconds and gives it the focus. One script shows the sprint.

**Steps**
1. In `show-hit.ts`, export `HIT_MARK_MS = 3000 // CHT-31` and `showHit(...)`. It adds the key of the row to `openRows` if the message is folded (CHT-34), draws the row, and sets the place to an anchor at one third of the height of the view.
2. `MessageRow` gets `mark?: string`. It puts `<mark>` around each occurrence of the words in the drawn text, also over the border of two inline forms. After 3 seconds of the clock, `mark` goes away.
3. Record `focusAt` when the search starts. If the focused element is different, or a key or a text input occurred after this time, do not take the focus (CHT-33).
4. Else give the focus to the `<article>` with `tabIndex={-1}`. Its `aria-label` is the source and the first 100 characters of the message from the words on (CHT-32).
5. The demonstration makes a workspace with the harness `scripted` and opens its chat in a headless browser. Step 1: print the rows of the task prompt and its commands. Step 2: send a message through the composer and print its row and the result. Step 3: let the agent print a text with an image and a `script` element, and print the characters in the chat. Step 4: send 300 short prompts from a prepared record, and print the number of drawn rows. Step 5: open the address of the first message and print the marked words and the name of the focused element.
6. Print `STEP <n> OK: <text>` for each step and `M4-S6 DEMO PASSED` as the last line.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-31: the mark goes away after 3 seconds` | `src/window/chat/show-hit.test.tsx` | At `advance(2999)` the mark is there. At 3000 it is gone, and no other text changed. |
| `CHT-33: a person who types keeps the focus` | same | Hold the search and type in the composer. After the result, the composer has the focus, and the message is marked. |
| `CHT-34: a folded message is shown in full` | same | The words are near the end of a message of 5000 characters. The full text and the mark are there. |
| `CHT-30 CHT-32: an address leads to its message` | `tests/browser/chat-hit.test.ts` | Open the address of a message 5 pages back. The marked words are in the visible area. The focused element is the message, and its accessible name contains the words. |

**Acceptance**

```sh
bun test src/window/chat/show-hit.test.tsx
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/chat-hit.test.ts
bun scripts/dev/demo-m4-s6.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; `STEP 1 OK` to `STEP 5 OK` and the last line `M4-S6 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The mark is not in the preferences or in the address of a different page.
- [ ] The demonstration removes its workspace and its directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| CHT-35 | The search reads the same records with the same readers (SRC-52). | M4-S10 |
| CHT-35 | A real run of the harness of the first complete case is compared with its chat, in the real-model test. | M6-S9 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| CHT-35 | A person does the manual step 7 of the exit demonstration of M3 with the harness of the first complete case, opens its chat and compares each row with the terminal. The unit tests use a fixture record only, because no test needs a model service. |

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run trace M4-S6
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s6.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 3 shows the characters `<script>` as text. Step 4 shows a number below 100. The last line is `M4-S6 DEMO PASSED`.
