# M4-S6 Chat

Milestone: M4 window
Sprint: M4-S6
Depends on: M4-S5
Requirements: CHT 1-52
Specifications: docs/specs/window/chat.md
Tasks: 20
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

- D1: The controller gets the conversation from the record of the harness, and the window keeps it (M4-S6-T01, M4-S6-T01b, M4-S6-T01c, M4-S6-T03, M4-S6-T04, M4-S6-T04b, M4-S6-T05, M4-S6-T05b, M4-S6-T06, M4-S6-T07, M4-S6-T08).
- D2: The chat shows text from an agent as data in the text format of CHT-44 to CHT-52 (M4-S6-T09, M4-S6-T10, M4-S6-T11).
- D3: The rows and the scroll position obey CHT-18 to CHT-25 (M4-S6-T12, M4-S6-T13).
- D4: The window goes to a hit in a conversation (M4-S6-T14, M4-S6-T15).
- D5: A person sends a message from the chat and sees the message queue (M4-S6-T02, M4-S6-T02b).

## Tasks

### M4-S6-T01 Show the messages that the controller knows

- Size: medium
- Depends on: none
- Implements: none
- Secondary: CHT-1
- Read: docs/specs/window/chat.md section 4 "Activity events", "The fields of an activity event" with table 1, and "Event pages, cursor and look"
- Files: create `src/shared/activity.ts`; change `src/shared/api/types.ts`; create `src/controller/search/kept-events.ts`; create `src/controller/chat/activity-list.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/chat/activity-list.test.ts`
- Gives:
  - `ActivityEvent` in `src/shared/activity.ts`: `type ActivityEvent = z.infer<typeof activityEventSchema>`
  - `activityEventSchema` in `src/shared/activity.ts`: `const activityEventSchema: z.ZodType<ActivityEvent>`
  - `EventPage` in `src/shared/activity.ts`: `type EventPage = { events: ActivityEvent[]; cursor: string; more: boolean; coverage: "full" | "messages"; why?: string }`
  - `rewindCursor` in `src/shared/activity.ts`: `rewindCursor(cursor: string, ms: number): string`
  - `comparePosition` in `src/shared/activity.ts`: `comparePosition(a: string, b: string): number`
  - `keepEvent` in `src/controller/search/kept-events.ts`: `keepEvent(store: Store, workspaceId: string, event: { kind: string; at: number; approximate?: boolean; data: object }): Promise<Outcome<null, "no_workspace">>`
  - `listActivity` in `src/controller/chat/activity-list.ts`: `listActivity(controller: Controller, params: { id: string; cursor?: string; before?: string; limit?: number }): Promise<Outcome<EventPage, ErrorCode>>`
- Uses:
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `API_TYPES` in `src/shared/api/types.ts`: `const API_TYPES: ReadonlyMap<string, z.ZodType>` (M4-S1-T07)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `ErrorCode` in `src/shared/errors/error-codes.ts`: `type ErrorCode = keyof typeof ERROR_CODES` (M0-S4-T06)
  - `activityEventKind` in `src/shared/records/kept.ts`: `const activityEventKind: RecordKind<ActivityEventRecord>` (M0-S3-T06c)
  - `ActivityEventRecord` in `src/shared/records/kept.ts`: `type ActivityEventRecord = { workspaceId: string; number: number; type: string; at: number; by: RecordActor; data: Record<string, unknown> }` (M0-S3-T06c)
  - `RecordActor` in `src/shared/records/common.ts`: `const RecordActor: z.ZodType<RecordActor>; type RecordActor = { kind: "person" | "agent" | "orchestrator" | "automatic"; workspaceId?: string; name?: string; via?: string }` (M0-S3-T02)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `seedWorkspaces` in `src/testing/test-server.ts`: `seedWorkspaces(server: TestServer, names: string[]): Promise<{ projectId: string; workspaceIds: string[] }>` (M4-S1-T01)

**Goal.** The controller gives pages of the activity events that it keeps itself. The events come in T01b, and the window in T01c.

**Steps**
1. In `src/shared/activity.ts`, export `activityEventSchema`, a union on `kind` with the fields of table 1, and `ActivityEvent` and `EventPage`. Each event has `id`, `at`, `updatedAt?` and `approximate?`. Only the fields that table 1 calls possible are optional. `src/shared/api/types.ts` uses this schema for the row `ActivityEvent`.
2. An `id` starts with the 13 digits of `at` and then `-c-<record number>` for an event of the controller, or `-r-<...>` for one of a harness record. Text order is thus time order. A cursor is `<13 digits of the change time>-<id or empty>`. The change time is `updatedAt` or `at`.
3. Export `rewindCursor`, which gives a cursor `ms` earlier with an empty identifier, and `comparePosition`, which compares two of these texts.
4. In `kept-events.ts`, export `keepEvent`. It adds one record of `activityEventKind` with the next `number` of the workspace, `event.kind` as its `type`, `event.at` as `at`, and `event.data` with `approximate` as its `data`. The field `by` is the person for the kind `person`, else it comes from `event.data.by`: an agent, or `automatic` for Mindhead. An unknown workspace gives `no_workspace`.
5. In `activity-list.ts`, export `listActivity`. It makes one event from each `activityEvent` record of the workspace. `coverage` is `messages`, and `why` is "Mindhead does not read the record of this harness yet."
6. Without a cursor, give the newest `limit` events (default 100). With `cursor`, give the events whose change is after it, oldest first. With `before`, give the newest events before this identifier. `more` tells that others exist in this direction. Each page is in the order of time.
7. Add the handler `activity.list` to `productHandlers`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-1: the newest page has 100 events in the order of time` | `src/controller/chat/activity-list.test.ts` | Keep 150 events of the kind `person`. A call without a cursor gives the newest 100 with `more: true`. `before` the oldest of them gives the other 50 with `more: false`. The identifiers of each page are sorted. |
| `CHT-1: a cursor gives only later changes` | same | Keep two events after the cursor of a page. The next page has these two, and its cursor gives a page with no events and `more: false`. |
| `CHT-1: a cursor goes back without an identifier` | same | `rewindCursor("1800000005000-1800000005000-c-7", 5000)` is `1800000000000-`, and `comparePosition` of it and the first text is negative. |

**Acceptance**

```sh
bun test src/controller/chat/activity-list.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ActivityEvent` has one definition for the supervisor, the controller and the window.

### M4-S6-T01b Keep the messages that go to an agent

- Size: small
- Depends on: M4-S6-T01
- Implements: none
- Secondary: CHT-49
- Read: docs/specs/window/chat.md section 4 "The record of a harness", the paragraph about messages that the controller knows; docs/specs/agents/delivery.md section 4.2
- Files: change `src/controller/harnesses/start-command.ts`; change `src/controller/delivery/say.ts`; change `src/controller/delivery/scheduler.ts`; create `src/controller/chat/kept-messages.test.ts`; create `tests/e2e/chat.test.ts`
- Gives: none
- Uses:
  - `keepEvent` in `src/controller/search/kept-events.ts`: `keepEvent(store: Store, workspaceId: string, event: { kind: string; at: number; approximate?: boolean; data: object }): Promise<Outcome<null, "no_workspace">>` (M4-S6-T01)
  - `listActivity` in `src/controller/chat/activity-list.ts`: `listActivity(controller: Controller, params: { id: string; cursor?: string; before?: string; limit?: number }): Promise<Outcome<EventPage, ErrorCode>>` (M4-S6-T01)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `say` in `src/controller/delivery/say.ts`: `say(controller: Controller, workspaceId: string, text: string, authorization?: string): Promise<Outcome<Delivery, ErrorCode>>` (M3-S5-T01b)
  - `seedWorkspaces` in `src/testing/test-server.ts`: `seedWorkspaces(server: TestServer, names: string[]): Promise<{ projectId: string; workspaceIds: string[] }>` (M4-S1-T01)
  - `connectSupervisor` in `src/testing/test-server.ts`: `connectSupervisor(server: TestServer, workspaceId: string, supervisor: TestSupervisor): Promise<Outcome<HelloAnswer>>` (M4-S1-T01)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)

**Goal.** The task prompt and each delivered message are activity events with their source.

**Steps**
1. In `start-command.ts`, after a start with a task prompt succeeded, call `keepEvent` with the kind `person` and `{ text }`. A start with a continued conversation keeps nothing.
2. In `say.ts`, after the status `sent`, keep the text with the kind `person`.
3. In `scheduler.ts`, after the delivery of an entry is `submitted`, keep its text in the same way. An entry with the source of a person has the kind `person`. A Mindhead news message has the kind `message` with `by: "mindhead"`, and a message of an agent has `by: "agent"`.
4. A delivery with the status `maybe`, `waits` or `failed` keeps nothing.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-49: each source has its kind` | `src/controller/chat/kept-messages.test.ts` | Deliver one text of a person with `agent.say`, one queue entry of a person and one news message to a test supervisor that `connectSupervisor` linked to a workspace of `seedWorkspaces`. `activity.list` gives `person`, `person` and `message` with `by` `mindhead`, with their texts. |
| `CHT-49: an uncertain delivery is not an event` | same | A test supervisor that never answers the delivery gives the status `maybe` after the retries. `activity.list` has no event. |
| `CHT-49: the task prompt is the first event` | `tests/e2e/chat.test.ts` | A scripted workspace with the prompt `$ echo a`. The first event of `activity.list` has the kind `person` and this text. |

**Acceptance**

```sh
bun test src/controller/chat/kept-messages.test.ts
bun test tests/e2e/chat.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No event has a text that did not go to the agent.

**Common mistakes.** Do not make an event from the queue entry before its delivery: the person can still change it.

### M4-S6-T01c Show the messages in the chat

- Size: small
- Depends on: M4-S6-T01b
- Implements: CHT-1, CHT-49
- Read: docs/specs/window/chat.md section 4 "Event pages, cursor and look"
- Files: create `src/window/chat/chat-view.tsx`; change `src/window/app.tsx`; create `src/window/chat/chat-view.test.tsx`
- Gives:
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement`
- Uses:
  - `AgentViewProps` in `src/window/navigation/agent-views.ts`: `type AgentViewProps = { workspace: Workspace; item: Record<string, string> }` (M4-S3-T03)
  - `registerView` in `src/window/navigation/agent-views.ts`: `registerView(view: string, component: (props: AgentViewProps) => ReactNode): void` (M4-S3-T03)
  - `ActivityEvent` in `src/shared/activity.ts`: `type ActivityEvent = z.infer<typeof activityEventSchema>` (M4-S6-T01)
  - `EventPage` in `src/shared/activity.ts`: `type EventPage = { events: ActivityEvent[]; cursor: string; more: boolean; coverage: "full" | "messages"; why?: string }` (M4-S6-T01)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `ServerCalls` in `src/window/client-state/calls.ts`: `class ServerCalls { constructor(env: WindowEnvironment); call<T = unknown>(method: string, params: object, operationId?: string): Promise<CallResult<T>> }` (M4-S2-T10)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** The view `chat` of an agent shows the newest messages. This is the thin slice.

**Steps**
1. In `chat-view.tsx`, export `ChatView` and register it for the view `chat`. `app.tsx` imports the file. When it opens, it calls `activity.list` one time with `id` and `limit: 100`.
2. Show each event as one row. The text of `person` and `message` is plain characters with `white-space: pre-wrap`, and its source is above it: "You", "Mindhead" or "Another agent". Each other kind shows its kind and its `text`.
3. For the coverage `messages`, show `why` above the rows. A failed call shows its cause and "Try again".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-1: a new conversation asks for the newest 100 events` | `src/window/chat/chat-view.test.tsx` | The first request is `activity.list` with exactly `{ "id": "w1", "limit": 100 }`. |
| `CHT-49: the text of a person, Mindhead and an agent has no format` | same | The text `**a** <b>c</b> # d` of each of the three sources shows these characters below its source, and the page has no element `b` or `strong`. |
| `CHT-1: the coverage and its cause are visible` | same | A page with `messages` and `why` `W` shows `W`. A page with `full` does not show a cause. |

**Acceptance**

```sh
bun test src/window/chat/chat-view.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The text of an event goes to the page only as a React text.

### M4-S6-T02 Write a message from the chat

- Size: small
- Depends on: M4-S6-T01c
- Implements: none
- Secondary: CHT-49
- Read: docs/specs/agents/delivery.md section 4.2; docs/specs/interfaces/server-interface.md section 4, table 9
- Files: create `src/window/chat/composer.tsx`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/composer.test.tsx`
- Gives:
  - `Composer` in `src/window/chat/composer.tsx`: `Composer(props: { workspace: Workspace }): ReactElement`
  - `deliveryWords` in `src/window/chat/composer.tsx`: `deliveryWords(delivery: { status: string; position?: number; cause?: string }): string`
- Uses:
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `DraftField` in `src/window/navigation/drafts.ts`: `DraftField(props: { draftKey: string; label: string; onSend?: (text: string) => Promise<ActionState>; send?: string; onText?: (text: string) => void }): ReactElement` (M4-S3-T07)
  - `ActionState` in `src/window/client-state/use-action.tsx`: `type ActionState = { kind: "idle" } | { kind: "busy" } | { kind: "done"; result: unknown } | { kind: "failed"; error: ApiError } | { kind: "not-known"; cause: string; error?: ApiError }` (M4-S2-T10)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement` (M4-S6-T01c)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** A person sends a message to the agent from the chat, and sees what happened with it. The queue follows in T02b.

**Steps**
1. In `composer.tsx`, export `Composer` with a `DraftField`, the key `message:<workspace>` and the label "Message to <agent>". Enter sends, and Shift+Enter makes a new line. While `isComposing` of the key event is `true`, Enter does not send.
2. If the agent is `idle`, the button "Send" sends `agent.say` with `id` and `text`. In each other state, and if the workspace does not run, the button is "Add to the queue" and sends `queue.add`. A second button "Send now" sends `queue.send` with `workspaceId` and `text`, if the workspace runs.
3. In the states `waiting` and `unknown`, show "The text can answer a question of the harness." and the button "Send to this terminal". It sends `agent.say` with `force`, the identifier of the entry of `terminals` with the kind `agent`. No other button is there except "Add to the queue".
4. Export `deliveryWords`: `sent` "Sent", `waits` "Waits at position <n>: <cause>", `started` "Started", `failed` "Not sent: <cause>", and `maybe` "Look at the terminal. It is not known if the text arrived." The composer shows them after each send.
5. `ChatView` shows `Composer` below the rows. The text goes away only after a success, as `DraftField` does it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-49: an idle agent gets the text at once and a busy one through the queue` | `src/window/chat/composer.test.tsx` | `idle` and Enter send one `agent.say`. `working` and Enter send one `queue.add`, and "Send now" sends one `queue.send` with `text`. |
| `CHT-49: an open harness prompt needs an input authorization` | same | In `waiting`, Enter sends nothing. "Send to this terminal" sends `agent.say` with `force` `t1`. |
| `CHT-49: a delivery that is not known shows its words` | same | The status `maybe` shows "Look at the terminal. It is not known if the text arrived." After `clock.advance(60000)`, `requests` has no second call. |
| `CHT-49: the text stays until a success` | same | After `answerError("agent.say", ...)` and after a `fetch` that rejects, the field has the typed text. After a success, it is empty. |

**Acceptance**

```sh
bun test src/window/chat/composer.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The composer writes to the terminal only through the methods of the server.
- [ ] The window never repeats a delivery by itself.

### M4-S6-T02b Show and change the message queue

- Size: small
- Depends on: M4-S6-T02
- Implements: none
- Secondary: CHT-49
- Read: docs/specs/interfaces/server-interface.md section 4, tables 9 and 21, rows `queue.*`
- Files: create `src/window/chat/message-queue.tsx`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/message-queue.test.tsx`
- Gives:
  - `MessageQueueView` in `src/window/chat/message-queue.tsx`: `MessageQueueView(props: { workspace: Workspace }): ReactElement`
- Uses:
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `useObjects` in `src/window/client-state/client-store.ts`: `useObjects<T extends { id: string }>(kind: StateKind): readonly T[]` (M4-S2-T04)
  - `useAction` in `src/window/client-state/use-action.tsx`: `useAction(method: string): { run(params: object): Promise<ActionState>; retry(): Promise<ActionState>; state: ActionState }` (M4-S2-T10)
  - `ActionResult` in `src/window/client-state/use-action.tsx`: `ActionResult(props: { state: ActionState; onRetry?: () => void }): ReactElement | null` (M4-S2-T10)
  - `deliveryWords` in `src/window/chat/composer.tsx`: `deliveryWords(delivery: { status: string; position?: number; cause?: string }): string` (M4-S6-T02)
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement` (M4-S6-T01c)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `useWindow` in `src/window/client-state/client-store.ts`: `useWindow(): WindowParts` (M4-S2-T04)
  - `Composer` in `src/window/chat/composer.tsx`: `Composer(props: { workspace: Workspace }): ReactElement` (M4-S6-T02)

**Goal.** A person sees each message that waits with its cause, and changes the queue.

**Steps**
1. In `message-queue.tsx`, export `MessageQueueView`. It shows the objects `queueEntry` of the workspace by `position` with text, status in `deliveryWords`, and cause. `ChatView` shows it above the `Composer`, if there is an entry.
2. Each entry has "Send now" (`queue.send` with `workspaceId` and `id`), "Up" and "Down" (`queue.move` with `to` and `revision`) and "Delete" (`queue.delete` with `revision`).
3. "Edit" sends `queue.hold` with `on: true` and opens a text field with the text. "Save" sends `queue.update` with `revision` and `text`. "Save" and "Cancel" then send `queue.hold` with `on: false`. Two holds of the same entry never overlap in one window.
4. "Pause" and "Continue" send `queue.pause`. "Delete all" sends `queue.clear` with the largest `revision` of the entries, and then offers "Put back", which sends `queue.putBack` with the `items` and the `order` of the answer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-49: a queue entry with an old revision is not changed` | `src/window/chat/message-queue.test.tsx` | `queue.update` answers `revision-old`. The entry shows this error, and after the new state it shows the new text of the state. The typed text is still in the field. |
| `CHT-49: an edit holds its entry` | same | "Edit", then "Save" send in sequence `queue.hold` with `true`, `queue.update` with the revision and `queue.hold` with `false`. |
| `CHT-49: a cleared queue comes back` | same | "Delete all" and "Put back" send `queue.clear` and then `queue.putBack` with exactly the `items` and `order` of the answer. |

**Acceptance**

```sh
bun test src/window/chat/message-queue.test.tsx
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The sequence of the entries is the `position` of the state, also during a move.

### M4-S6-T03 Read lines of a record safely

- Size: medium
- Depends on: M4-S6-T01
- Implements: CHT-36, CHT-37, CHT-38, CHT-39
- Read: docs/specs/window/chat.md section 4 "The record of a harness"
- Files: create `src/supervisor/chat/record-files.ts`; create `src/supervisor/chat/record-lines.ts`; create `src/supervisor/chat/record-lines.test.ts`; create `src/supervisor/chat/record-files.test.ts`
- Gives:
  - `RecordFile` in `src/supervisor/chat/record-files.ts`: `type RecordFile = { name: string; size: number; changedAt: number; read(from: number, length: number): Promise<Uint8Array>; close(): Promise<void> }`
  - `openRecordFiles` in `src/supervisor/chat/record-files.ts`: `openRecordFiles(directory: string, pattern: string): Promise<Outcome<{ files: RecordFile[]; skipped: number }, "no_permission" | "absent" | "not_a_directory">>`
  - `ReadBudget` in `src/supervisor/chat/record-lines.ts`: `class ReadBudget { constructor(limit?: number); used: number; take(bytes: number): boolean }`
  - `linesBackward` in `src/supervisor/chat/record-lines.ts`: `linesBackward(file: RecordFile, from: number, budget: ReadBudget): AsyncGenerator<{ offset: number; text: string }, "start" | "budget">`
  - `linesForward` in `src/supervisor/chat/record-lines.ts`: `linesForward(file: RecordFile, from: number, budget: ReadBudget): AsyncGenerator<{ offset: number; text: string }, "end" | "budget">`
  - `parseLine` in `src/supervisor/chat/record-lines.ts`: `parseLine(text: string): Outcome<Record<string, unknown>, "not_an_object">`
- Uses: none

**Goal.** The supervisor reads complete lines from regular record files, with a limit, and one bad line or file never stops it.

**Steps**
1. In `record-files.ts`, export `openRecordFiles`. `directory` is an absolute path below the home directory, and `pattern` is a glob for `Bun.Glob` relative to it, for example `**/*.jsonl`. Sort the files by their change time, the newest first.
2. Open each path with `O_RDONLY | O_NOFOLLOW | O_NONBLOCK`, then use `fstat` on the open file. Keep only regular files. Skip and count each other entry. A symbolic link at `directory`, or at a directory between the home directory and a file, gives `not_a_directory` or skips the file.
3. In `record-lines.ts`, export `RECORD_READ_LIMIT_BYTES = 16777216 // CHT-39` and `ReadBudget`, which counts the bytes of one request over all files. `take` gives `false` and counts nothing if the limit is not enough.
4. Export `linesBackward` and `linesForward`. They read blocks of 64 KiB, call `take` before each read, and give only lines that end with a newline. A last line without a newline is not given (CHT-36). `offset` is the position of the first byte of the line.
5. Skip a line longer than 1 MiB and continue after it. The budget counts its bytes.
6. When the budget ends, the generator returns `budget`. The caller then sets `more: true` and does not say that the conversation starts there.
7. Export `parseLine`. Text that is not JSON, an empty line and a JSON list give `failure`, and the reader goes to the next line.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-36: a half line comes one time after it is complete` | `src/supervisor/chat/record-lines.test.ts` | Write a half line at the end and read: it is absent. Complete it and read again: it is there one time, with the same offset. |
| `CHT-37: lines that are not known do not stop the read` | same | Two correct lines with an empty line, a text that is not JSON and a JSON list between them. `parseLine` over `linesForward` gives two successes and three failures. |
| `CHT-39: one request reads at most 16 MiB` | same | A file of 100 MiB. The sum of the bytes of all `read` calls is at most 16777216, and `linesBackward` returns `budget`. |
| `CHT-37: a character of more than one byte at the border of a block is correct` | same | A line with 30000 times `ä€` comes out equal from `linesForward` and `linesBackward`. |
| `CHT-38: links and pipes are not read` | `src/supervisor/chat/record-files.test.ts` | The directory has a regular file, a symbolic link to `/etc/passwd`, a named pipe and a directory. `files` has one entry, `skipped` is 2, and the call ends in less than 1 second. |
| `CHT-38: a record directory that is a link is refused` | same | The directory itself is a symbolic link. The result is `failure` with `not_a_directory`. |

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
- Implements: CHT-35, CHT-41, CHT-43
- Read: docs/specs/window/chat.md section 4 "The fields of an activity event" with tables 1 and 2
- Files: create `src/supervisor/chat/record-reader.ts`; create `src/supervisor/chat/activity.ts`; change `src/supervisor/supervisor.ts`; change `src/shared/activity.ts`; change `src/testing/scripted-harness/record.ts`; create `src/supervisor/chat/activity.test.ts`
- Gives:
  - `RecordItem` in `src/supervisor/chat/record-reader.ts`: `type RecordItem = { event: Omit<ActivityEvent, "id">; call?: string } | { resultOf: string; ok: boolean; output: string; at: number }`
  - `ChatRecordReader` in `src/supervisor/chat/record-reader.ts`: `interface ChatRecordReader { id: string; directory: string; pattern: string; read(line: Record<string, unknown>): RecordItem[] }`
  - `RECORD_READERS` in `src/supervisor/chat/record-reader.ts`: `const RECORD_READERS: Map<string, ChatRecordReader>`
  - `cutEvent` in `src/shared/activity.ts`: `cutEvent(event: ActivityEvent): ActivityEvent`
  - `readActivity` in `src/supervisor/chat/activity.ts`: `readActivity(request: { harness: string; cursor?: string; before?: string; limit: number }, home: string): Promise<Outcome<EventPage, "no_reader" | "not_readable">>`
- Uses:
  - `ActivityEvent` in `src/shared/activity.ts`: `type ActivityEvent = z.infer<typeof activityEventSchema>` (M4-S6-T01)
  - `EventPage` in `src/shared/activity.ts`: `type EventPage = { events: ActivityEvent[]; cursor: string; more: boolean; coverage: "full" | "messages"; why?: string }` (M4-S6-T01)
  - `openRecordFiles` in `src/supervisor/chat/record-files.ts`: `openRecordFiles(directory: string, pattern: string): Promise<Outcome<{ files: RecordFile[]; skipped: number }, "no_permission" | "absent" | "not_a_directory">>` (M4-S6-T03)
  - `linesBackward` in `src/supervisor/chat/record-lines.ts`: `linesBackward(file: RecordFile, from: number, budget: ReadBudget): AsyncGenerator<{ offset: number; text: string }, "start" | "budget">` (M4-S6-T03)
  - `linesForward` in `src/supervisor/chat/record-lines.ts`: `linesForward(file: RecordFile, from: number, budget: ReadBudget): AsyncGenerator<{ offset: number; text: string }, "end" | "budget">` (M4-S6-T03)
  - `ReadBudget` in `src/supervisor/chat/record-lines.ts`: `class ReadBudget { constructor(limit?: number); used: number; take(bytes: number): boolean }` (M4-S6-T03)
  - `parseLine` in `src/supervisor/chat/record-lines.ts`: `parseLine(text: string): Outcome<Record<string, unknown>, "not_an_object">` (M4-S6-T03)
  - `comparePosition` in `src/shared/activity.ts`: `comparePosition(a: string, b: string): number` (M4-S6-T01)

**Goal.** The supervisor answers `activity.list` from the record of the scripted harness. The controller joins it with its own events in T04b.

**Steps**
1. In `record-reader.ts`, export `RecordItem`, `ChatRecordReader` and `RECORD_READERS` by the identifier of the harness. `directory` is relative to the home directory.
2. In `src/testing/scripted-harness/record.ts`, write two lines for each command `$ `: `{ type: "command", id, at, text }` before the start and `{ type: "command-end", id, at, code, output }` after the end.
3. In `record-reader.ts`, make the reader `scripted`: a prompt gives `person`, an output without a command `agent`, a command a `tool` of the type `command`, and `turn-start` and `turn-end` their kinds.
4. In `src/shared/activity.ts`, export `cutEvent`. It cuts each field to table 2, counted with `Array.from`, and sets `cut: true` (CHT-43).
5. In `activity.ts`, export `readActivity`. Read backward from the end, or from the offset in `before`, until it has `limit` events. Join each result with its call through the identifier (CHT-41); `updatedAt` of a call is the time of its result, and `ms` the difference. `cutEvent` goes over each event.
6. The `id` is `<13 digits of at>-r-<first 8 characters of the SHA-256 of the file name>-<offset>-<number in the line>`. For `before`, read up to 256 KiB after this offset to find the results of calls near the border. With `cursor`, read backward until the change time is before the cursor.
7. In `supervisor.ts`, add the handler `activity.list`, which calls `readActivity`. A file problem gives `not_readable` with the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-35: the page comes from the lines of the record` | `src/supervisor/chat/activity.test.ts` | A record with `turn-start`, a prompt, two commands, a text and `turn-end`. The page has the kinds `turn-start`, `person`, `tool`, `tool`, `agent`, `turn-end` with the times of the lines. |
| `CHT-41: three calls at the same time get their own results` | same | Start three calls and end two in the opposite sequence. The first two have their own `output` and `ok` `true`. The third has no key `ok`. |
| `CHT-41: a result after the border of an older page is found` | same | `before` an event whose call is older and whose result is newer. The call has its result. |
| `CHT-43: each field is cut to table 2 with a mark` | same | One event for each field with one character above its limit. The lengths are 12000, 8000, 8000, 4000, 300 and 128, and `cut` is `true`. At the limit, `cut` is absent. |
| `CHT-35: a harness without a reader has no page` | same | `harness` `none` gives `failure` with `no_reader`. |

**Acceptance**

```sh
bun test src/supervisor/chat/activity.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `RECORD_READERS` is the only list of readers. M4-S10 uses the same readers for the search.
- [ ] `src/supervisor/` reads no terminal screen for the chat.

### M4-S6-T04b Join the record with the messages of the controller

- Size: medium
- Depends on: M4-S6-T04, M4-S6-T01b
- Implements: CHT-40
- Secondary: CHT-35
- Read: docs/specs/window/chat.md section 4 "The record of a harness" and CHT-40; docs/specs/interfaces/link-messages.md section 4, row `activity.list`
- Files: change `src/controller/chat/activity-list.ts`; change `src/controller/chat/activity-list.test.ts`; change `tests/e2e/chat.test.ts`; create `src/supervisor/chat/unreadable.test.ts`
- Gives: none
- Uses:
  - `listActivity` in `src/controller/chat/activity-list.ts`: `listActivity(controller: Controller, params: { id: string; cursor?: string; before?: string; limit?: number }): Promise<Outcome<EventPage, ErrorCode>>` (M4-S6-T01)
  - `readActivity` in `src/supervisor/chat/activity.ts`: `readActivity(request: { harness: string; cursor?: string; before?: string; limit: number }, home: string): Promise<Outcome<EventPage, "no_reader" | "not_readable">>` (M4-S6-T04)
  - `activityEventSchema` in `src/shared/activity.ts`: `const activityEventSchema: z.ZodType<ActivityEvent>` (M4-S6-T01)
  - `comparePosition` in `src/shared/activity.ts`: `comparePosition(a: string, b: string): number` (M4-S6-T01)
  - `EventPage` in `src/shared/activity.ts`: `type EventPage = { events: ActivityEvent[]; cursor: string; more: boolean; coverage: "full" | "messages"; why?: string }` (M4-S6-T01)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `waitForMarker` in `src/testing/scripted-workspace.ts`: `waitForMarker(workspace: ScriptedWorkspace, n: number, timeoutMs?: number): Promise<Outcome<true, "not_seen">>` (M3-S3-T03)
  - `seedWorkspaces` in `src/testing/test-server.ts`: `seedWorkspaces(server: TestServer, names: string[]): Promise<{ projectId: string; workspaceIds: string[] }>` (M4-S1-T01)
  - `connectSupervisor` in `src/testing/test-server.ts`: `connectSupervisor(server: TestServer, workspaceId: string, supervisor: TestSupervisor): Promise<Outcome<HelloAnswer>>` (M4-S1-T01)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)

**Goal.** A page of the chat has the events of the record and of the controller, or tells why the record is absent.

**Steps**
1. In `listActivity`, send `activity.list` with `request` on the link that `linkToWorkspace` gives first, with `harness`, `cursor`, `before` and `limit`. The time limit is 3 seconds.
2. For a success, join the two lists with `comparePosition`, keep `limit` events of the direction, and set `coverage: "full"`. `more` is `true` if one source has more or an event was left out. The cursor is the later one of the last event that the page has.
3. For a stopped workspace, a `failure` or an `unknown`, give the events of the controller with `coverage: "messages"` and the cause in `why` (CHT-40). `no_reader` gives "Mindhead cannot read the record of this harness."
4. Check each event of the supervisor with `activityEventSchema`, and leave out an incorrect one. Write their number to the log.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-40: an unreadable record gives the messages of the controller` | `src/controller/chat/activity-list.test.ts` | A test supervisor that `connectSupervisor` linked to a workspace of `seedWorkspaces` answers `activity.list` with an error with the cause `C`. The page has the coverage `messages`, `why` with `C`, and the event of the task prompt. |
| `CHT-35: two sources come in one sequence` | same | Three events of the record and two of the controller with mixed times give five events in the order of time and `full`. With `limit` 2, the page has the newest two and `more: true`. |
| `CHT-40: a record without a read permission gives the cause` | `src/supervisor/chat/unreadable.test.ts` | Mode `000` for the record directory. `readActivity` gives `failure` with `not_readable` and not an empty page. The test is skipped with a message if the user is 0. |
| `CHT-35: the terminal screen is not a source of the chat` | `tests/e2e/chat.test.ts` | The scripted harness runs `printf '$ echo false-step\n'`. The page has one `tool` with this command, and no event with the title `echo false-step`. The commands of the page are those of the record file. |

**Acceptance**

```sh
bun test src/controller/chat/activity-list.test.ts src/supervisor/chat/unreadable.test.ts
bun test tests/e2e/chat.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A page with the coverage `messages` always has a `why` that is not empty.

### M4-S6-T05 Read the record of the first harness

- Size: medium
- Depends on: M4-S6-T04
- Implements: none
- Secondary: CHT-35
- Read: docs/specs/window/chat.md section 4 "The fields of an activity event"; docs/build/conventions.md section 10.1; docs/specs/product/definition.md table 5, row "Harness"
- Files: change `scripts/dev/record-status-fixtures.ts`; create `src/shared/record-facts.json`; create `src/shared/record-facts.ts`; create `src/shared/fixtures/first-record/conversation.jsonl`; create `src/shared/fixtures/first-record/tools.json`; create `src/shared/record-facts.test.ts`
- Gives:
  - `RecordFactName` in `src/shared/record-facts.ts`: `type RecordFactName // the union of the names below "values" of record-facts.json, for example "recordTime"`
  - `recordFacts` in `src/shared/record-facts.ts`: `const recordFacts: { version: string; values: Record<RecordFactName, unknown> }`
  - `recordFact` in `src/shared/record-facts.ts`: `recordFact<T>(name: RecordFactName, schema: z.ZodType<T>): T`
- Uses:
  - `claudeFacts` in `src/controller/harnesses/claude-facts.ts`: `const claudeFacts: { version: string; readAt: string; values: Record<ClaudeFactName, { value: unknown; source: "help" | "run" | "documentation" }> }` (M3-S6-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `claudeFact` in `src/controller/harnesses/claude-facts.ts`: `claudeFact<T>(name: ClaudeFactName, schema: z.ZodType<T>): T` (M3-S6-T01)

**Goal.** A real record of the harness of the first complete case is a fixture, and one file has the names of its fields and tools. The supervisor cannot import a file of `src/controller/`, thus this file is in `src/shared/`. T05b makes the reader from it.

**Steps**
1. In `scripts/dev/record-status-fixtures.ts`, add the option `--chat` after the harness. It uses the same test container, provider stand-in and version as the script without the option, and makes no status fixture.
2. Run one conversation with two turns. The stand-in answers with a text, then with one tool call for each tool that it finds in the `tools` list of the first request, then with a text. One tool call fails, because its file is absent.
3. Write the names, the descriptions and the input schemas of that `tools` list to `tools.json`. Copy the conversation record from the directory of the fact `transcripts` to `conversation.jsonl`. Replace each identifier of an account and each path outside `/workspace` by a fixed text.
4. Read the record line by line. Write into `values` of `record-facts.json`, with the `version` of `claudeFacts`: `recordLineType`, `recordTime`, `recordMessage`, `recordRole`, `recordContent`, `recordPartType`, `recordText`, `recordToolCall`, `recordToolId`, `recordToolName`, `recordToolInput`, `recordToolResult`, `recordResultOf`, `recordResultError`, `recordHelperMark` and `recordThoughts`.
5. Add `toolTypes`, from each name of `tools.json` to one of `command`, `read`, `edit`, `search`, `web`, `helper` and `plan`. Decide from the description. Leave a tool out that fits none. Add `editFields` with the names of the old and the new text in the tool that changes a part of a file.
6. Add `titleFields`, from each name to the field of its input schema that names its object, for example the command, the path or the address.
7. If the record has no field for one of these names, set its value to `null`, and write in `docs/build/questions.md` which one and what the record has in its place. Do not write a value from memory.
8. Add `directory` with the value of the fact `transcripts`. In `record-facts.ts`, parse the JSON file with a strict `zod` schema at the load, and export `RecordFactName`, `recordFacts` and `recordFact`, which parses one value with the given schema and throws a `Bug` with the name if it fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-35: each fact about the record is in the real record` | `src/shared/record-facts.test.ts` | For each fact of step 4 that is not `null`, at least one line of `conversation.jsonl` has this name as a key or as the value of a type. |
| `CHT-35: each tool type names a real tool` | same | Each key of `toolTypes` is a name in `tools.json`, and each value is one of the seven types. Each value of `titleFields` is a field in the input schema of its tool in `tools.json`. |
| `CHT-35: the fixture has no private text` | same | `conversation.jsonl` and `tools.json` contain no text that matches `sk-[A-Za-z0-9-]{8,}`, no `@` with a host name, and no path that starts with `/home/` other than `/home/agent/`. |

**Acceptance**

```sh
bun test src/shared/record-facts.test.ts
MINDHEAD_ALLOW_PUBLIC=1 bun scripts/dev/record-status-fixtures.ts claude --chat
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0, and `conversation.jsonl` and `tools.json` are there; exit code 0.

**Done when**
- [ ] Each value of `record-facts.json` except `directory` comes from the fixture, and `directory` is equal to the fact `transcripts` of `claude-facts.json`.
- [ ] `claude-facts.json` is unchanged.

**Common mistakes.** The format is private to the harness and changes with its version. This card needs `podman` and the npm registry, but no account and no model service.

### M4-S6-T05b Make the reader of the first harness

- Size: small
- Depends on: M4-S6-T05
- Implements: CHT-37
- Secondary: CHT-35, CHT-41
- Read: docs/specs/window/chat.md section 4 "The fields of an activity event" with table 1; docs/build/conventions.md section 10.1
- Files: create `src/supervisor/chat/first-record.ts`; change `src/supervisor/chat/record-reader.ts`; create `src/supervisor/chat/first-record.test.ts`
- Gives:
  - `firstRecordReader` in `src/supervisor/chat/first-record.ts`: `firstRecordReader(facts: typeof recordFacts): ChatRecordReader`
- Uses:
  - `ChatRecordReader` in `src/supervisor/chat/record-reader.ts`: `interface ChatRecordReader { id: string; directory: string; pattern: string; read(line: Record<string, unknown>): RecordItem[] }` (M4-S6-T04)
  - `RECORD_READERS` in `src/supervisor/chat/record-reader.ts`: `const RECORD_READERS: Map<string, ChatRecordReader>` (M4-S6-T04)
  - `RecordItem` in `src/supervisor/chat/record-reader.ts`: `type RecordItem = { event: Omit<ActivityEvent, "id">; call?: string } | { resultOf: string; ok: boolean; output: string; at: number }` (M4-S6-T04)
  - `readActivity` in `src/supervisor/chat/activity.ts`: `readActivity(request: { harness: string; cursor?: string; before?: string; limit: number }, home: string): Promise<Outcome<EventPage, "no_reader" | "not_readable">>` (M4-S6-T04)
  - `recordFacts` in `src/shared/record-facts.ts`: `const recordFacts: { version: string; values: Record<RecordFactName, unknown> }` (M4-S6-T05)
  - `recordFact` in `src/shared/record-facts.ts`: `recordFact<T>(name: RecordFactName, schema: z.ZodType<T>): T` (M4-S6-T05)
  - `RecordFactName` in `src/shared/record-facts.ts`: `type RecordFactName // the union of the names below "values" of record-facts.json, for example "recordTime"` (M4-S6-T05)

**Goal.** The conversation of the harness of the first complete case becomes activity events with the types of tool calls.

**Steps**
1. In `first-record.ts`, export `firstRecordReader`. It takes each field name from `recordFacts`. Check the type of each value with `zod` before its use. An absent or different field gives no event, never an exception and never a success.
2. A text of the role of the model gives `agent`, a text of the role of the person gives `person`. A part with thoughts gives nothing. A line with the helper mark gives nothing: the tool call that started the helper shows its task and its result.
3. A tool call gives `tool` with `name`, `input` as JSON text, and the type of `toolTypes`, or `other`. A tool result gives the local result parser. `ok` is `false` only if the error field is `true`.
4. `title` is the text of the input field that `titleFields` gives for the tool, else the name. For the type `edit`, make `added`, `removed` and `diff` from the old and the new text of the input, whose field names are in the fact `editFields`.
5. In `record-reader.ts`, register the reader in `RECORD_READERS` with the identifier `claude`, the directory of the fact `directory` and the pattern `**/*.jsonl`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-35: the record gives the messages and the steps in sequence` | `src/supervisor/chat/first-record.test.ts` | `readActivity` over a home directory with `src/shared/fixtures/first-record/conversation.jsonl` gives the two prompts, the two texts and one `tool` for each tool call, in the sequence and with the times of the lines. |
| `CHT-41: each result goes to its call` | same | Put the results of three calls into the opposite sequence. Each `tool` has the `output` of its own identifier. The call that failed has `ok` `false`. |
| `CHT-37: an unknown type and an unknown part do not stop the reader` | same | Add a line of the type `zz` and a part of the type `zz` between two messages. The events are the same as without them. |
| `CHT-35: thoughts and the steps of a helper are not in the chat` | same | Add a part with thoughts and a copy of a line with the helper mark. The events are the same as without them. |
| `CHT-41: an unknown tool has its name and its input` | same | A call with the name `ZzTool` gives the type `other`, `name` `ZzTool` and its input. |

**Acceptance**

```sh
bun test src/supervisor/chat/first-record.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `record-reader.ts` names the reader.
- [ ] `first-record.ts` has no field name of the record and no tool name as a literal.

### M4-S6-T06 Keep the events in the window

- Size: medium
- Depends on: M4-S6-T01c, M4-S6-T04b
- Implements: CHT-8, CHT-12, CHT-15, CHT-16, CHT-17
- Read: docs/specs/window/chat.md section 4 "Event pages, cursor and look" and "The record of a harness"
- Files: create `src/window/chat/conversation.ts`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/conversation.test.ts`
- Gives:
  - `Conversation` in `src/window/chat/conversation.ts`: `class Conversation implements Facts { applyNewest(page: EventPage): "joined" | "replaced"; applyChanges(page: EventPage): void; applyOlder(page: EventPage): void; olderThan(): string | null; trim(atEnd: boolean): void; subscribe(run: () => void): () => void }`
  - `useConversation` in `src/window/chat/conversation.ts`: `useConversation(workspaceId: string): Conversation`
  - `shownEvents` in `src/window/chat/conversation.ts`: `shownEvents(events: readonly ActivityEvent[]): readonly ActivityEvent[]`
- Uses:
  - `ActivityEvent` in `src/shared/activity.ts`: `type ActivityEvent = z.infer<typeof activityEventSchema>` (M4-S6-T01)
  - `EventPage` in `src/shared/activity.ts`: `type EventPage = { events: ActivityEvent[]; cursor: string; more: boolean; coverage: "full" | "messages"; why?: string }` (M4-S6-T01)
  - `comparePosition` in `src/shared/activity.ts`: `comparePosition(a: string, b: string): number` (M4-S6-T01)
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement` (M4-S6-T01c)

**Goal.** The window has one sequence of events without gaps, copies or double messages, and with a limit.

**Steps**
1. In `conversation.ts`, export `type Facts = { events: readonly ActivityEvent[]; cursor: string | null; coverage: EventPage["coverage"] | null; why?: string; noOlder: boolean }` and `Conversation`. It has no timer and no call. Each change makes a new `events` list and runs its listeners.
2. Export `useConversation`. It gives one `Conversation` for each workspace of the window and renders again after its changes. `ChatView` puts its first page into it, and M4-S10 reads the same object.
3. An event with a known `id` replaces the old one only if its JSON text is different. If it is equal, keep the same object (CHT-8). Keep the sequence with `comparePosition` of the `id`.
4. `applyNewest`: if an `id` of the page is in memory, join. If not, and the memory is not empty, replace all events by the page (CHT-12). A page without events changes nothing. `applyChanges` and `applyNewest` set the cursor.
5. `olderThan` gives the `id` of the oldest event (CHT-15). `applyOlder` sets `noOlder` if the page has `more: false`.
6. `trim(true)`: with more than `EVENT_LIMIT = 6000 // CHT-16`, keep the newest `EVENT_KEEP = 3000 // CHT-16` and set `noOlder` to `false`. `trim(false)` changes nothing.
7. Export `shownEvents`. Two events `person`, or two `message`, with equal text after `trim()`, one with `-c-` and one with `-r-` in the `id`, and less than 120000 ms apart, show one time (CHT-17): the one of the controller, because it knows its author. Join each event with at most one other. An equal input gives the same list object.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-8: an unchanged event keeps its object` | `src/window/chat/conversation.test.ts` | Apply the same event two times. The object is the same. With a new result, it is a different one, and its neighbors are the same. |
| `CHT-12: a newest page that does not join replaces the events` | same | Events 1 to 100, then a page 300 to 399. `events` has the 100 of the page, and the result is `replaced`. A page 90 to 189 gives `joined` and 189 events. |
| `CHT-15: older events are asked from before the oldest one` | same | `olderThan` is the smallest `id`, also after a replacement. |
| `CHT-16: above 6000 events the newest 3000 stay at the end only` | same | `trim(true)` with 6001 keeps 3000. With 6000 it changes nothing. `trim(false)` keeps 6001. |
| `CHT-17: one message of two sources is shown one time` | same | The same text from the two sources, 119999 ms apart, gives one event with `-c-`. 120000 ms apart gives two. Two equal texts of one source give two. |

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
- Gives:
  - `LookTimer` in `src/window/chat/look-timer.ts`: `class LookTimer { constructor(env: WindowEnvironment, look: () => Promise<void>); update(facts: { agentState: string | undefined; openEntries: string[]; queue: string[] }): void; stop(): void }`
- Uses:
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment extends FrameParts { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }` (M4-S5-T05)
  - `testEnvironment` in `src/testing/page.tsx`: `testEnvironment(overrides?: Partial<WindowEnvironment>): WindowEnvironment` (M4-S2-T03)
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement` (M4-S6-T01c)
  - `useConversation` in `src/window/chat/conversation.ts`: `useConversation(workspaceId: string): Conversation` (M4-S6-T06)

**Goal.** The chat is current when the agent works, and asks for nothing when nobody looks.

**Steps**
1. In `look-timer.ts`, export `LOOK_WORKING_MS = 1500 // CHT-3`, `LOOK_IDLE_MS = 6000 // CHT-4` and `LookTimer`.
2. The next look starts one interval after the start of the last one. The interval is `LOOK_WORKING_MS` for `working` and `starting`, and `LOOK_IDLE_MS` for each other state. A look that is longer than the interval holds the next one until its end.
3. If the state, the entries or the queue in `update` differ from the last call, start a look at once. If a look is in progress, set one mark, and start one look when it ends (CHT-2 before CHT-6). Many changes during a look give one further look.
4. If `document.hidden` is `true`, start no look and stop the timer. At `visibilitychange` to visible, start a look at once.
5. A look that fails counts as ended. The next one starts at its interval.
6. `ChatView` makes one timer for the open conversation and stops it when the view closes. Its look asks for the newest page and calls `applyNewest`. M4-S6-T08 makes it better.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-2: a second look waits for the first` | `src/window/chat/look-timer.test.ts` | Hold the answer and call `update` with a change three times. One request is there. Release it. Exactly one more goes out. |
| `CHT-3 CHT-4: the intervals are 1.5 and 6 seconds` | same | After the first look at 0, count the starts to 12000 ms: 8 more for `working` and for `starting`, 2 more for `idle`. |
| `CHT-5: a hidden page sends nothing` | same | Hide the page and advance 60 seconds: 0 requests. Show it: 1 at once. |
| `CHT-6: a change starts a look at once` | same | Change the agent state, then an Inbox entry, then the queue. Each gives a request without an advance of the clock. |

**Acceptance**

```sh
bun test src/window/chat/look-timer.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] At most one `activity.list` for changes is open.
- [ ] `stop()` leaves no timer.

### M4-S6-T08 Catch up after an absence

- Size: medium
- Depends on: M4-S6-T07
- Implements: CHT-7, CHT-9, CHT-10, CHT-11, CHT-13, CHT-14
- Read: docs/specs/window/chat.md section 4 "Event pages, cursor and look"
- Files: create `src/window/chat/catch-up.ts`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/catch-up.test.ts`
- Gives:
  - `catchUp` in `src/window/chat/catch-up.ts`: `catchUp(conversation: Conversation, list: (params: { cursor?: string; before?: string }) => Promise<CallResult<EventPage>>, now: number, lastLook: number | null): Promise<CallResult<true>>`
- Uses:
  - `Conversation` in `src/window/chat/conversation.ts`: `class Conversation implements Facts { applyNewest(page: EventPage): "joined" | "replaced"; applyChanges(page: EventPage): void; applyOlder(page: EventPage): void; olderThan(): string | null; trim(atEnd: boolean): void; subscribe(run: () => void): () => void }` (M4-S6-T06)
  - `EventPage` in `src/shared/activity.ts`: `type EventPage = { events: ActivityEvent[]; cursor: string; more: boolean; coverage: "full" | "messages"; why?: string }` (M4-S6-T01)
  - `CallResult` in `src/window/client-state/calls.ts`: `type CallResult<T> = Outcome<T, ErrorCode> & { error?: ApiError }` (M4-S2-T10)
  - `rewindCursor` in `src/shared/activity.ts`: `rewindCursor(cursor: string, ms: number): string` (M4-S6-T01)
  - `comparePosition` in `src/shared/activity.ts`: `comparePosition(a: string, b: string): number` (M4-S6-T01)
  - `LookTimer` in `src/window/chat/look-timer.ts`: `class LookTimer { constructor(env: WindowEnvironment, look: () => Promise<void>); update(facts: { agentState: string | undefined; openEntries: string[]; queue: string[] }): void; stop(): void }` (M4-S6-T07)
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement` (M4-S6-T01c)

**Goal.** One look brings the conversation up to date with few requests, and a record that is unreadable for a time removes nothing.

**Steps**
1. In `catch-up.ts`, export `CURSOR_REWIND_MS = 5000 // CHT-7`, `NEWEST_AFTER_MS = 60000 // CHT-9`, `CATCH_UP_PAGES = 10 // CHT-10` and `catchUp`. The look of `LookTimer` in `ChatView` calls it, with the time of the start of the last look.
2. Without a cursor, or if more than `NEWEST_AFTER_MS` passed after `lastLook`, ask for the newest page and use `applyNewest`.
3. Else ask with `rewindCursor` of the cursor and `CURSOR_REWIND_MS`. As long as the answer has `more`, ask with its cursor. Stop if this cursor is not after the last one (CHT-11).
4. After 10 pages with `more`, ask for the newest page and use `applyNewest` (CHT-10).
5. If the coverage was `full` and a page has `messages`, keep all events with `-r-`, add the new ones of the controller, and show `why` above the chat (CHT-13). Do not replace events in this case.
6. If the coverage was `messages` and a page has `full`, ask for the newest page and use `applyNewest` (CHT-14).
7. A `failure` or `unknown` changes no event and no cursor. The chat shows the `message` of the result above the events, with "Try again".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-7: the first request starts 5 seconds before the cursor` | `src/window/chat/catch-up.test.ts` | The recorded `cursor` is 5000 ms before the one in memory and ends in `-`. An event that is 3000 ms older than the last one is in `events` after the look. |
| `CHT-9: after more than 60 seconds the newest page comes` | same | 60001 ms after the last look, the request has no `cursor`. After 60000 ms, it has one. |
| `CHT-10: after 10 pages with more the newest page comes` | same | The server always says `more`. There are 10 requests with a cursor, then one without. |
| `CHT-11: a cursor that does not advance stops the requests` | same | `more` with an equal cursor gives one request in total. |
| `CHT-13: an unreadable record keeps the steps` | same | `full`, then `messages` with a cause. `events` still has the `tool` events, `coverage` is `messages`, and `why` is the cause. |
| `CHT-14: a readable record gets the newest page again` | same | `messages`, then `full`. One more request without a cursor goes out. |

**Acceptance**

```sh
bun test src/window/chat/catch-up.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `catchUp` gets the time as a parameter and has no timer.
- [ ] No path deletes events after a failed request.

### M4-S6-T09 Show the text of an agent

- Size: medium
- Depends on: M4-S6-T01c
- Implements: CHT-44
- Read: docs/specs/window/chat.md section 4 "The text format" with table 3; docs/build/conventions.md section 2 row "Chat text"
- Files: create `src/window/chat/text-format.ts`; create `src/window/chat/formatted-text.tsx`; create `src/window/chat/code-colors.ts`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/text-format.test.ts`; create `src/window/chat/formatted-text.test.tsx`
- Gives:
  - `Block` in `src/window/chat/text-format.ts`: `type Block = { kind: "paragraph" | "heading" | "quote"; inlines: Inline[] } | { kind: "list"; ordered: boolean; start: number; items: { checked?: boolean; blocks: Block[] }[] } | { kind: "code"; language: string; text: string } | { kind: "table"; rows: Inline[][][] } | { kind: "line" }`
  - `Inline` in `src/window/chat/text-format.ts`: `type Inline = { kind: "text" | "code"; text: string } | { kind: "bold" | "italic" | "strike"; inlines: Inline[] } | { kind: "break" } | { kind: "link"; address: string; inlines: Inline[] }`
  - `parseText` in `src/window/chat/text-format.ts`: `parseText(text: string): Block[]`
  - `FormattedText` in `src/window/chat/formatted-text.tsx`: `FormattedText(props: { text: string; workspaceId: string }): ReactElement`
  - `colorCode` in `src/window/chat/code-colors.ts`: `colorCode(code: string, language: string): { text: string; kind: "comment" | "string" | "number" | "word" | "plain" }[]`
- Uses:
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement` (M4-S6-T01c)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)

**Goal.** The text of an agent shows the forms of table 3, and each other form shows as its characters.

**Steps**
1. In `text-format.ts`, export `Block`, `Inline` and `parseText`. It is pure and gives data, never HTML.
2. The forms are: `#` to `######`; `-`, `*`, `+` and `1.` lists with a depth by their indentation, up to 8; `[ ]` and `[x]`; fences with three or more backticks or tildes; tables with a separator line; `>`; `---`; `**`, `__`, `*`, `_`, `~~`, one or more backticks; `[text](address)`.
3. A mark that does not close is its characters. `_` inside a word is a character. An image `![a](b)`, an HTML element, a reference link, a footnote and all other forms are their characters.
4. The work is linear in the length of the text: use no regular expression with a nested repeat. A fence that is not closed goes to the end of the text, because the agent still writes.
5. In `formatted-text.tsx`, export `FormattedText`. It makes React elements from the blocks, and never uses `dangerouslySetInnerHTML`. A heading is `<p>` with bold text. A check mark is the text "Done:" or "Open:" for a screen reader and a sign, not an `<input>`. A link shows its text only until M4-S6-T10. `ChatView` uses it for the kind `agent`.
6. A code block and a table have their own scroll area with `tabIndex={0}`. A code block has "Copy", which writes to the clipboard.
7. In `code-colors.ts`, export `colorCode` for the languages with `#` comments (`sh`, `bash`, `python`, `yaml`, `toml`) and with `//` comments (`js`, `ts`, `tsx`, `json`, `go`, `rust`, `java`, `c`). A different language is one part `plain`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-44: each form of table 3 has its block` | `src/window/chat/text-format.test.ts` | One sample for each row of table 3 gives exactly the `Block` or `Inline` that the table of the test has for it. |
| `CHT-44: other forms are their characters` | same | An image, `<script>`, `<button>`, `<style>`, a reference link and a mark that does not close come back as `text` with the same characters. |
| `CHT-44: a hostile text ends in time` | same | 100000 times `*`, `[`, `>`, a backtick and a vertical bar each parse in less than 1 second. |
| `CHT-44: the page has no element of the agent` | `src/window/chat/formatted-text.test.tsx` | The samples of the first two tests give no element `script`, `img`, `input`, `style` or `h1` to `h6`, and each `button` has the text "Copy". |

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
- Files: create `src/window/chat/safe-link.tsx`; create `src/shared/visible-text.ts`; change `src/window/chat/formatted-text.tsx`; change `src/window/chat/chat-view.tsx`; change `src/window/navigation/outside-words.tsx`; create `src/window/chat/safe-link.test.tsx`; create `tests/browser/chat-text.test.ts`
- Gives:
  - `visibleParts` in `src/shared/visible-text.ts`: `visibleParts(text: string): ({ text: string } | { mark: string })[]`
  - `linkTarget` in `src/window/chat/safe-link.tsx`: `linkTarget(address: string): { kind: "web"; url: string } | { kind: "file"; path: string; line?: number } | null`
  - `SafeLink` in `src/window/chat/safe-link.tsx`: `SafeLink(props: { address: string; workspaceId: string; children: ReactNode }): ReactElement`
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement`
- Uses:
  - `FormattedText` in `src/window/chat/formatted-text.tsx`: `FormattedText(props: { text: string; workspaceId: string }): ReactElement` (M4-S6-T09)
  - `OutsideWords` in `src/window/navigation/outside-words.tsx`: `OutsideWords(props: { text: string; source: string }): ReactElement` (M4-S4-T06)
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement` (M4-S6-T01c)
  - `formatAddress` in `src/window/navigation/addresses.ts`: `formatAddress(address: Address): string` (M4-S3-T01)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)

**Goal.** A link shows where it goes and gives nothing away, and no character can hide a part of a text.

**Steps**
1. In `src/shared/visible-text.ts`, export `visibleParts`. The characters below U+0020 except newline and tab, U+007F to U+009F, U+061C, U+200B, U+200E, U+200F, U+202A to U+202E, U+2060, U+2066 to U+2069 and U+FEFF give a mark such as `U+202E`.
2. In `safe-link.tsx`, export `VisibleText`, which shows a mark as `[U+202E]` in a `<span>`. Use it for each text of the chat, also in code and titles, and in `OutsideWords` in the place of its own marks.
3. Export `linkTarget`. `web` needs `new URL(address)` with the protocol `http:` or `https:` and no user name or password. `file` is a relative path, or a path below `/workspace/`, without `..`, a protocol or `//` at its start, and optionally `:<line>`. Each other address gives `null`, and the source characters show.
4. In `formatted-text.tsx`, an address that starts with `https://` or `http://` in the text is also a link. Punctuation at its end does not belong to it.
5. Export `SafeLink`. A `web` link is `<a href target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">`. If its text differs from the address, show the address after it, in the form of the URL, thus with `xn--` for special letters.
6. A `file` link goes to the view `files` of the agent with the items `file` and `line`, through `formatAddress`.
7. The chat makes no element that gets data from an address: no `img`, `iframe`, `link`, `style` with `url(` and no `prefetch`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-46: only web addresses and files of the workspace are links` | `src/window/chat/safe-link.test.tsx` | `https://a.test`, `http://a.test` and `src/a.ts:3` give `web`, `web` and `file` with the line 3. `javascript:`, `data:`, `file:`, `//host/x`, `../x`, `https://a:b@c/` and ` jAvAsCrIpT:` give `null`, and the page shows their characters and no element `a`. |
| `CHT-46: a link shows its address if its text is different` | same | The source `[https://bank.example](https://evil.example)` as the text of a link shows `https://bank.example` and then `https://evil.example/`. |
| `CHT-48: special characters are visible marks` | same | An escape sequence, U+202E and U+200B in a paragraph, in code and in the title of a tool call show `[U+001B]`, `[U+202E]` and `[U+200B]`. |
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
- Gives:
  - `Row` in `src/window/chat/rows.ts`: `type Row = { key: string; kind: "message" | "tool" | "group" | "question" | "other"; events: readonly ActivityEvent[] }`
  - `makeRows` in `src/window/chat/rows.ts`: `makeRows(events: readonly ActivityEvent[], last?: readonly Row[]): readonly Row[]`
  - `toolResult` in `src/window/chat/rows.ts`: `toolResult(event: ActivityEvent, runs: boolean): "Succeeded" | "Failed" | "Runs" | "Result not known"`
  - `ToolRow` in `src/window/chat/tool-row.tsx`: `ToolRow(props: { row: Row; runs: boolean; open: boolean; onOpen(open: boolean): void }): ReactElement`
  - `MessageRow` in `src/window/chat/message-row.tsx`: `MessageRow(props: { event: ActivityEvent; workspaceId: string; open: boolean; onOpen(open: boolean): void; mark?: string }): ReactElement`
- Uses:
  - `ActivityEvent` in `src/shared/activity.ts`: `type ActivityEvent = z.infer<typeof activityEventSchema>` (M4-S6-T01)
  - `shownEvents` in `src/window/chat/conversation.ts`: `shownEvents(events: readonly ActivityEvent[]): readonly ActivityEvent[]` (M4-S6-T06)
  - `VisibleText` in `src/window/chat/safe-link.tsx`: `VisibleText(props: { text: string }): ReactElement` (M4-S6-T10)
  - `FormattedText` in `src/window/chat/formatted-text.tsx`: `FormattedText(props: { text: string; workspaceId: string }): ReactElement` (M4-S6-T09)
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement` (M4-S6-T01c)
  - `useConversation` in `src/window/chat/conversation.ts`: `useConversation(workspaceId: string): Conversation` (M4-S6-T06)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)

**Goal.** Each step of an agent is one short row that tells its result in a word, and the person can see all of it.

**Steps**
1. In `rows.ts`, export `Row` and `makeRows`. `key` is the `id` of the first event. A question and its answer with the same `inboxId` are one row. `turn-start` and `turn-end` give no row. A row whose events did not change is the same object as in `last`.
2. In a completed turn, more than 3 tool calls in sequence are one row `group`. In the present turn, which has no `turn-end` yet, each call is a row.
3. Export `toolResult`. `ok: true` and `ok: false` give "Succeeded" and "Failed". Without `ok`: "Runs" if `runs`, else "Result not known" (CHT-42). `ChatView` sets `runs` if the call is in the present turn and the agent state is `working`.
4. In `tool-row.tsx`, export `ToolRow`: a button with `aria-expanded`, a shape for the type with its name for a screen reader, the title, the result as a word and a sign, and the duration if `ms` is there. A `group` shows "<n> steps, <m> failed" and, unfolded, its calls.
5. The unfolded row shows "Input", "Output" and "Diff", each through `VisibleText` in a scroll area. If `cut` is `true`, show "Mindhead cut this text. The complete text is in the record of the harness."
6. In `message-row.tsx`, export `MessageRow` with `FOLD_CHARACTERS = 1500` and `FOLD_LINES = 18 // CHT-52`. A message with this number or more shows its first 1500 characters or 18 lines, "Show all of it", and later "Show less".
7. `ChatView` keeps the set `openRows` with the keys, above the row components. M4-S6-T13 keeps it for each agent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-42: a call without a result is not a success` | `src/window/chat/rows.test.tsx` | Three calls, two with results, and the agent state `working`. The third shows "Runs". With the state `exited`, it shows "Result not known", and never "Succeeded". |
| `CHT-50: each type of tool call has its row` | same | One call of each of the eight types, one with a failure. Each row has the name of the type, the title, the word of the result and the duration. |
| `CHT-51: an unfolded call shows its input, output, diff and cut` | same | The unfolded row has the `input`, `output` and `diff` of the event. With `cut: true`, it has "Mindhead cut this text." |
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
- Depends on: M4-S6-T11, M4-S6-T08
- Implements: CHT-18, CHT-19, CHT-20
- Read: docs/specs/window/chat.md section 4 "Rows and the drawn part"
- Files: create `src/window/chat/row-heights.ts`; create `src/window/chat/row-list.tsx`; change `src/window/chat/chat-view.tsx`; create `src/window/chat/row-heights.test.ts`; create `src/window/chat/older-events.test.tsx`; create `tests/browser/chat-rows.test.ts`
- Gives:
  - `RowHeights` in `src/window/chat/row-heights.ts`: `class RowHeights { setRows(rows: readonly Row[], width: number): void; measured(key: string, height: number): void; offsetOf(key: string): number; heightOf(key: string): number; total(): number; visible(top: number, height: number, margin: number): [number, number] }`
  - `RowList` in `src/window/chat/row-list.tsx`: `RowList(props: { rows: readonly Row[]; renderRow(row: Row): ReactNode; onNearTop(): void; noOlder: boolean; top: ReactNode }): ReactElement`
- Uses:
  - `Row` in `src/window/chat/rows.ts`: `type Row = { key: string; kind: "message" | "tool" | "group" | "question" | "other"; events: readonly ActivityEvent[] }` (M4-S6-T11)
  - `makeRows` in `src/window/chat/rows.ts`: `makeRows(events: readonly ActivityEvent[], last?: readonly Row[]): readonly Row[]` (M4-S6-T11)
  - `Conversation` in `src/window/chat/conversation.ts`: `class Conversation implements Facts { applyNewest(page: EventPage): "joined" | "replaced"; applyChanges(page: EventPage): void; applyOlder(page: EventPage): void; olderThan(): string | null; trim(atEnd: boolean): void; subscribe(run: () => void): () => void }` (M4-S6-T06)
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement` (M4-S6-T01c)
  - `EventPage` in `src/shared/activity.ts`: `type EventPage = { events: ActivityEvent[]; cursor: string; more: boolean; coverage: "full" | "messages"; why?: string }` (M4-S6-T01)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `ServerParts` in `src/testing/test-server.ts`: `type ServerParts = { stateSource: StateSource; handlers: Map<string, Handler>; terminalSource: TerminalSource }` (M4-S5-T01)

**Goal.** A conversation with thousands of rows draws a small number of them, and older events come when the reader scrolls up.

**Steps**
1. In `row-heights.ts`, export `RowHeights`. It is pure. The estimated height is 44 pixels for a tool call or a group, and 40 plus 20 for each 90 characters, at most 420, for a message. `measured` replaces it. A new width in `setRows` forgets the measured heights.
2. In `row-list.tsx`, export `RowList`. It draws the rows of the visible area and `DRAW_MARGIN_PX = 800` above and below it, with empty space for the others.
3. Measure each drawn row with a `ResizeObserver`. The list also always draws the row that has the focus.
4. If the reader is less than `OLDER_DISTANCE_PX = 900 // CHT-19` from the top and `noOlder` is `false`, call `onNearTop`. `ChatView` then asks for `activity.list` with `before` from `olderThan` and uses `applyOlder`. Only one such request is open.
5. During the request, show "Reads older messages" at the top. At the first event, show "The conversation starts here", or for the coverage `messages` its cause.
6. A `failure` or `unknown` shows its `message` at the top with "Try again". There is no automatic new try before the person selects it (CHT-20).
7. The list has `role="feed"`, and each row is an `<article>` with `aria-posinset` and `aria-setsize="-1"`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-18: the visible part comes from the measured and estimated heights` | `src/window/chat/row-heights.test.ts` | 5000 rows, of which each second one is measured with 100 pixels. For ten positions, `visible` gives the same first and last row as a sum over all rows in the test. |
| `CHT-20: a failed request for older events shows the error and a new try` | `src/window/chat/older-events.test.tsx` | The answer is `workspace-no-answer`. The `message` of the answer and "Try again" are there. No second request goes out before the click. |
| `CHT-18: a long conversation draws few rows` | `tests/browser/chat-rows.test.ts` | 5000 events. The number of `<article>` elements is below 100 at the start, in the middle and at the end. |
| `CHT-19: older events come before the reader is at the top` | same | Scroll to 901 pixels from the top: no request. To 899: one request whose `before` is the `id` of the oldest event. |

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
- Gives:
  - `Place` in `src/window/chat/anchor.ts`: `type Place = { kind: "end" } | { kind: "anchor"; event: string; distance: number }`
  - `placeOf` in `src/window/chat/anchor.ts`: `placeOf(scrollTop: number, height: number, heights: RowHeights): Place`
  - `scrollFor` in `src/window/chat/anchor.ts`: `scrollFor(place: Place, heights: RowHeights, height: number): number`
  - `ViewMemory` in `src/window/chat/view-memory.ts`: `class ViewMemory { keep(workspaceId: string, view: { place: Place; openRows: ReadonlySet<string> }): void; take(workspaceId: string): { place: Place; openRows: ReadonlySet<string> } | undefined }`
  - `RowList` in `src/window/chat/row-list.tsx`: `RowList(props: { rows: readonly Row[]; renderRow(row: Row): ReactNode; onNearTop(): void; noOlder: boolean; top: ReactNode; place: Place; onPlace(place: Place): void }): ReactElement`
- Uses:
  - `RowHeights` in `src/window/chat/row-heights.ts`: `class RowHeights { setRows(rows: readonly Row[], width: number): void; measured(key: string, height: number): void; offsetOf(key: string): number; heightOf(key: string): number; total(): number; visible(top: number, height: number, margin: number): [number, number] }` (M4-S6-T12)
  - `RowList` in `src/window/chat/row-list.tsx`: `RowList(props: { rows: readonly Row[]; renderRow(row: Row): ReactNode; onNearTop(): void; noOlder: boolean; top: ReactNode }): ReactElement` (M4-S6-T12)
  - `Row` in `src/window/chat/rows.ts`: `type Row = { key: string; kind: "message" | "tool" | "group" | "question" | "other"; events: readonly ActivityEvent[] }` (M4-S6-T11)
  - `Conversation` in `src/window/chat/conversation.ts`: `class Conversation implements Facts { applyNewest(page: EventPage): "joined" | "replaced"; applyChanges(page: EventPage): void; applyOlder(page: EventPage): void; olderThan(): string | null; trim(atEnd: boolean): void; subscribe(run: () => void): () => void }` (M4-S6-T06)
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement` (M4-S6-T01c)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `ServerParts` in `src/testing/test-server.ts`: `type ServerParts = { stateSource: StateSource; handlers: Map<string, Handler>; terminalSource: TerminalSource }` (M4-S5-T01)

**Goal.** The text on the screen does not move when rows arrive, and a reader at the end stays at the end.

**Steps**
1. In `anchor.ts`, export `END_TOLERANCE_PX = 48`, `Place` and `placeOf`: at most 48 pixels from the bottom is `end`, else the first row that is completely visible and its distance from the top of the view.
2. Export `scrollFor`. An anchor whose event is gone, for example after a trim, uses the next later event.
3. In `RowList`, compute the place after each scroll of the person and give it to `onPlace`. After each change of rows, heights or width, set `scrollTop` to `scrollFor` in `useLayoutEffect`, before the browser draws. Ignore the scroll event that this causes. Set `overflow-anchor: none`.
4. `ChatView` calls `trim` of the `Conversation` after each look, with `true` if the place is `end`.
5. If the place is not `end`, show the control "Jump to newest" with the number of new messages of the agent. It sets the place to `end`.
6. In `view-memory.ts`, export `ViewMemory`. It has the last six agents that the person opened, in memory only. `ChatView` uses it at its start and its end (CHT-21).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-21: the last six agents are kept` | `src/window/chat/view-memory.test.ts` | Keep seven agents. `take` of the first gives `undefined`, and each other gives its `place` and `openRows`. After a new `keep` of the second and an eighth agent, the second is still there and the third is gone. |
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
- Gives:
  - `HitResult` in `src/window/chat/find-hit.ts`: `type HitResult = { kind: "found"; event: string } | { kind: "far" } | { kind: "absent"; reason: string }`
  - `matchHit` in `src/window/chat/find-hit.ts`: `matchHit(events: readonly ActivityEvent[], hit: { at: number; words: string }): string | null`
  - `findHit` in `src/window/chat/find-hit.ts`: `findHit(conversation: Conversation, hit: { at: number; words: string }, readOlder: (before: string) => Promise<CallResult<EventPage>>, stopped: () => boolean): Promise<HitResult>`
  - `HitStatus` in `src/window/chat/hit-status.tsx`: `HitStatus(props: { result: HitResult | "searching"; words: string; onKeepLooking(): void; onStop(): void }): ReactElement`
- Uses:
  - `ActivityEvent` in `src/shared/activity.ts`: `type ActivityEvent = z.infer<typeof activityEventSchema>` (M4-S6-T01)
  - `Conversation` in `src/window/chat/conversation.ts`: `class Conversation implements Facts { applyNewest(page: EventPage): "joined" | "replaced"; applyChanges(page: EventPage): void; applyOlder(page: EventPage): void; olderThan(): string | null; trim(atEnd: boolean): void; subscribe(run: () => void): () => void }` (M4-S6-T06)
  - `EventPage` in `src/shared/activity.ts`: `type EventPage = { events: ActivityEvent[]; cursor: string; more: boolean; coverage: "full" | "messages"; why?: string }` (M4-S6-T01)
  - `CallResult` in `src/window/client-state/calls.ts`: `type CallResult<T> = Outcome<T, ErrorCode> & { error?: ApiError }` (M4-S2-T10)
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement` (M4-S6-T01c)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)

**Goal.** An address with a time and words leads to the message, or the chat tells why it cannot.

**Steps**
1. In `chat-view.tsx`, start a search if the item of the address has `at` (milliseconds) and `find` (the words). The search of M4-S10 makes such addresses. A new address stops an earlier search. A page of an earlier search changes the events but not the scroll position.
2. In `find-hit.ts`, export `HIT_MARGIN_MS = 120000 // CHT-26`, `HIT_PAGES = 10 // CHT-27` and `matchHit`. It compares after a change to small letters and of each group of white space to one space. Of the messages that contain the words and are at most `HIT_MARGIN_MS` from `at`, it takes the nearest in time.
3. Export `findHit`. First use `matchHit` on the events in memory. Then read older pages with `applyOlder` until the oldest event is older than `at` minus `HIT_MARGIN_MS`, and use `matchHit` after each page. Stop after 10 pages with `far`, or when `stopped` gives `true`.
4. Export `HitResult`. The reasons are: "The record of the conversation cannot be read now: <why>" for the coverage `messages`; "The message has only its start in the chat, and the words are not in it." for a cut event in the time; "The conversation has no such message."; and the cause of a failed request.
5. In `hit-status.tsx`, export `HitStatus`. During the search it shows "Looks for the message". For `far` it shows "Keep looking in older messages", which calls `findHit` again, and "Stop looking". For `absent` it shows the reason and the words of the hit.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-26: the search reads back to 2 minutes before the time` | `src/window/chat/find-hit.test.ts` | A message 90000 ms before `at` gives `found` with its `id`. Without a match, `readOlder` is not called again after the first page whose oldest event is older than `at` minus 120000. |
| `CHT-27: one search reads at most 10 older pages` | same | The hit is 25 pages back. After 10 requests the result is `far`. A second search reads 10 more. |
| `CHT-29: each cause has its reason` | same | The coverage `messages`, a cut event, no such message and a failed request give the four texts of step 4. |
| `CHT-28: far history shows two controls` | `src/window/chat/hit-status.test.tsx` | For `far`, the buttons are exactly "Keep looking in older messages" and "Stop looking". Each one calls its function one time. |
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
- Depends on: M4-S6-T02b, M4-S6-T05b, M4-S6-T14
- Implements: CHT-30, CHT-31, CHT-32, CHT-33, CHT-34
- Read: docs/specs/window/chat.md section 5 "Go to a hit"; docs/build/conventions.md section 8
- Files: create `src/window/chat/show-hit.ts`; change `src/window/chat/message-row.tsx`; change `src/window/chat/chat-view.tsx`; create `scripts/dev/demo-m4-s6.ts`; create `src/window/chat/show-hit.test.tsx`; create `tests/browser/chat-hit.test.ts`
- Gives:
  - `showHit` in `src/window/chat/show-hit.ts`: `showHit(options: { event: string; words: string; clock: Clock; focusBefore: Element | null; typed: () => boolean; open(key: string): void; place(place: Place): void; mark(words: string | undefined): void; element(): HTMLElement | null }): () => void`
- Uses:
  - `Place` in `src/window/chat/anchor.ts`: `type Place = { kind: "end" } | { kind: "anchor"; event: string; distance: number }` (M4-S6-T13)
  - `MessageRow` in `src/window/chat/message-row.tsx`: `MessageRow(props: { event: ActivityEvent; workspaceId: string; open: boolean; onOpen(open: boolean): void; mark?: string }): ReactElement` (M4-S6-T11)
  - `findHit` in `src/window/chat/find-hit.ts`: `findHit(conversation: Conversation, hit: { at: number; words: string }, readOlder: (before: string) => Promise<CallResult<EventPage>>, stopped: () => boolean): Promise<HitResult>` (M4-S6-T14)
  - `ChatView` in `src/window/chat/chat-view.tsx`: `ChatView(props: AgentViewProps): ReactElement` (M4-S6-T01c)
  - `StandInServer` in `src/testing/stand-in-server.ts`: `class StandInServer implements StandInControls, StandInFaults { constructor(clock?: TestClock); clock: TestClock; environment: WindowEnvironment; requests: { method: string; params: unknown; headers: Record<string, string> }[]; sockets: { url: string; open: boolean; sent: unknown[] }[] }` (M4-S2-T04)
  - `StandInControls` in `src/testing/stand-in-server.ts`: `interface StandInControls { sendFull(objects: Partial<StateObjects>): void; sendChange(changes: StateObjectChange[], from?: string): void; sendRaw(message: unknown): void; answer(method: string, result: unknown): void; answerError(method: string, error: Partial<ApiError>): void }` (M4-S2-T04)
  - `renderInPage` in `src/testing/page.tsx`: `renderInPage(element: ReactElement, parts?: Partial<WindowParts>): RenderResult` (M4-S2-T04)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `findBrowser` in `src/testing/browser.ts`: `findBrowser(env: Record<string, string | undefined>, exists: (path: string) => boolean): Outcome<{ program: string } | { address: string }, "no_browser">` (M4-S2-T02)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)

**Goal.** The chat scrolls to the found message, marks its words for 3 seconds and gives it the focus. One script shows the sprint.

**Steps**
1. In `show-hit.ts`, export `HIT_MARK_MS = 3000 // CHT-31` and `showHit`. It opens the row of the event (CHT-34), sets the place to an anchor at one third of the height of the view, and calls `mark` with the words. After `HIT_MARK_MS` it calls `mark(undefined)`. The result stops the timer.
2. `MessageRow` puts `<mark>` around each occurrence of the words of `mark` in the drawn text, also over the border of two inline forms.
3. `ChatView` records `document.activeElement` when the search starts, and if a key or a text input occurred after it. If the focused element is different, or something was typed, `showHit` does not take the focus (CHT-33).
4. Else it gives the focus to the `<article>` with `tabIndex={-1}`. Its `aria-label` is the source and the first 100 characters of the message from the words on (CHT-32).
5. In `demo-m4-s6.ts`, make a workspace with the harness `scripted` and open its chat in a headless browser. Step 1 prints the rows of the task prompt and its commands. Step 2 sends a message through the composer and prints its row. Step 3 lets the agent print a text with an image and a `script` element, and prints the characters in the chat.
6. Step 4 puts a record with 300 prompts into the workspace and prints the number of drawn rows. Step 5 opens the address of the first message and prints the marked words and the name of the focused element.
7. Print `STEP <n> OK: <text>` for each step and `M4-S6 DEMO PASSED` as the last line. Exit with 1 at the first step that fails, and remove the workspace and the directory in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CHT-31: the mark goes away after 3 seconds` | `src/window/chat/show-hit.test.tsx` | At `advance(2999)` the mark is there. At 3000 it is gone, and the text of the row is the same. |
| `CHT-33: a person who types keeps the focus` | same | Hold the search and type in the composer. After the result, `document.activeElement` is the field of the composer, and the page has one element `mark`. |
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
| CHT-35 | The search reads the same records with the same readers (SRC-52). | M4-S13 |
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
