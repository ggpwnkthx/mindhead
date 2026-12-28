# M4-S1 Server state and catalog

Milestone: M4 window
Sprint: M4-S1
Depends on: M3-S16
Requirements: API 19-26, 31-33, 37-57
Specifications: docs/specs/interfaces/server-interface.md
Tasks: 24
New dependencies: none

## Goal

A client can follow the state of the controller: it gets all objects one time and then only the changes, and it learns when it missed one.
Each method of the server interface has one definition with checked parameters and results, and a program can read a description of it.
A repeated change, a changed effect and an unconfirmed loss have no harmful effect.

## Prerequisites

```sh
bun run check
bun run trace M3-S1
bun run trace M3-S2
```

Expected: exit code 0 for each; the two traces print `0 requirements without a test`.

## Deliveries

- D1: A client gets the full state and then changes with a revision, and finds a missed change (M4-S1-T01, M4-S1-T01b, M4-S1-T01c, M4-S1-T02).
- D2: The server refuses a client with an API version that it cannot serve (M4-S1-T03, M4-S1-T03b).
- D3: The capacity limits of API-31 to API-33 close only the connection that breaks them, or refuse only the call (M4-S1-T04).
- D4: A change call returns a change result, and a repeat has no second effect (M4-S1-T05, M4-S1-T05b).
- D5: Each error has the fields of table 27 and a code of table 28 (M4-S1-T06).
- D6: The list of methods has one definition for each operation of tables 5 to 14, and a test compares it with the specification (M4-S1-T07, M4-S1-T07b, M4-S1-T07c, M4-S1-T08, M4-S1-T08b, M4-S1-T09, M4-S1-T09b, M4-S1-T10).
- D7: Each method that the controller can do has a handler, and a slow operation shows its progress in the state (M4-S1-T11, M4-S1-T12, M4-S1-T15).
- D8: A dangerous operation needs the confirmed effect, and a script can leave the confirmation to a person (M4-S1-T13, M4-S1-T14).

## Tasks

### M4-S1-T01 Send the state on the state connection

- Size: medium
- Depends on: none
- Implements: none
- Read: docs/specs/interfaces/server-interface.md section 4 "The state connection" with table 4; docs/build/conventions.md section 6
- Files: change `src/shared/api/state.ts`; change `src/server/serve.ts`; create `src/testing/test-server.ts`; create `src/testing/test-server.test.ts`
- Gives:
  - `STATE_KINDS` in `src/shared/api/state.ts`: `const STATE_KINDS: readonly StateKind[]`
  - `StateObjects` in `src/shared/api/state.ts`: `type StateObjects = Record<StateKind, { id: string }[]>`
  - `StateSource` in `src/shared/api/state.ts`: `interface StateSource { read(): StateObjects; onChange(run: () => void): () => void }`
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; stateSource?: StateSource; handlers?: Map<string, Handler>; versions?: readonly number[] }): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>`
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>`
  - `ServerParts` in `src/testing/test-server.ts`: `type ServerParts = { stateSource: StateSource; handlers: Map<string, Handler> }`
  - `TestServer` in `src/testing/test-server.ts`: `type TestServer = { address: string; token: string; clock: TestClock; controller: Controller; engine: FakeEngine; call(method: string, params?: object, headers?: object): Promise<{ status: number; body: unknown }>; stop(): Promise<void> }`
  - `seedWorkspaces` in `src/testing/test-server.ts`: `seedWorkspaces(server: TestServer, names: string[]): Promise<{ projectId: string; workspaceIds: string[] }>`
  - `connectSupervisor` in `src/testing/test-server.ts`: `connectSupervisor(server: TestServer, workspaceId: string, supervisor: TestSupervisor): Promise<Outcome<HelloAnswer>>`
- Uses:
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `TestController` in `src/testing/test-controller.ts`: `type TestController = { controller: Controller; home: string; seed(): Promise<{ projectId: string; workspaceId: string }>; connect(workspaceId: string, supervisor: TestSupervisor): Promise<Outcome<HelloAnswer>>; stop(): Promise<void> }` (M3-S1-T08b)
  - `createProjectRecord` in `src/controller/data-model/create.ts`: `createProjectRecord(store: Store, ids: IdSource, record: Omit<ProjectRecord, "id">): Promise<Outcome<ProjectRecord, StoreRefusal | "no_free_identifier">>` (M0-S3-T03)
  - `createWorkspaceRecord` in `src/controller/data-model/create.ts`: `createWorkspaceRecord(store: Store, ids: IdSource, record: unknown): Promise<Outcome<WorkspaceRecord, StoreRefusal | "host_absent" | "project_absent" | "no_free_identifier">>` (M0-S3-T03)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)

**Goal.** The kinds of the state have one list, and a test starts the real server in one line. The state connection follows in T01b and T01c.

**Steps**
1. In `src/shared/api/state.ts`, export `STATE_KINDS` with `server`, `host`, `project`, `workspace`, `task`, `queueEntry`, `inboxEntry`, `seenMark`, `reviewNote`, `pullRequest`, `publicationRequest`, `removal`, `forward`, `preview`, `device`, `login`, `provider`, `secret`, `usage` and the names of step 2.
2. Add `harness`, `model`, `skill`, `skillRepository`, `skillDecision`, `template`, `savedCommand`, `schedule`, `scheduleRun`, `setting`, `badRecord`, `problem` and `queues` to the end of the list. The last two are lists that M3 put into the method `state`; they are an addition to the specification. Export `type StateKind = (typeof STATE_KINDS)[number]`, `StateObjects` and `StateSource`.
3. In `src/server/serve.ts`, add the options `stateSource`, `handlers` and `versions` to `serveController`. Entries of `handlers` replace the entries of `productHandlers(controller)` with the same name. The two others have no effect until T01c and M4-S1-T03.
4. In `test-server.ts`, export `startTestServer`. It makes a directory below `os.tmpdir()` as `MINDHEAD_HOME`, a `podman` stand-in with `makeFakeEngine`, whose directory is first in `PATH`, and a `TestClock` that starts at 1800000000000. It calls `startController` with them and `systemIdSource`, then `serveController` with port 0 and the `parts`.
5. `TestServer.call` sends `POST /api/<method>` with the token, `Mindhead-Version: 1` and, for a class other than `read`, a new operation identifier of `newOperationId`. `headers` replaces a header, and the value `""` leaves it out.
6. `stop` ends the server, the controller and the stand-in, and deletes the directory. With `clock: "system"`, the controller gets `systemClock`, and `TestServer.clock` is not used.
7. Export `seedWorkspaces`. It makes one project `demo` with `createProjectRecord` and, for each name, a workspace with `createWorkspaceRecord`, with the state `stopped` on the host `local`. The other fields of the records are those of `seed` in `src/testing/test-controller.ts`. The controller made the host `local` at its start.
8. Export `connectSupervisor`. `startTestServer` gives `startController` a function that opens a link: it looks for the test supervisor of the workspace in a map, and gives a `failure` without one. `connectSupervisor` writes `supervisor` into this map and returns the result of `controller.lifecycle.links.connect(workspaceId)`, as `connect` of `src/testing/test-controller.ts` does it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the test server answers a call with the real handlers` | `src/testing/test-server.test.ts` | `call("state")` gives 200 and a `result` with `revision`. `call("state", {}, { Authorization: "" })` gives 401. |
| `a part replaces a handler` | same | With a handler for `state` in `parts.handlers` that returns `failure("engine-refused", "no")`, `call("state")` gives 500 and the code `engine-refused`. |
| `the test server leaves nothing` | same | After `stop`, the directory of `controller.directories` does not exist, and a connection to `address` is refused. |
| `a test makes workspaces and links them to a test supervisor` | same | `seedWorkspaces(server, ["w1", "w2"])` gives two identifiers, and `call("state")` has the project `demo` and the two workspaces. After `connectSupervisor` for the first one with a supervisor of `startTestSupervisor(defaultScript())`, `linkToWorkspace` gives `success` for it and `failure` for the second. |

**Acceptance**

```sh
bun test src/testing/test-server.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each later server test starts the server with `startTestServer` and not in a different way.
- [ ] `serveController` without the new options operates as before.

**Out of scope.** The recovery of a client with a revision (M4-S1-T02). The other kinds of table 4 (M4-S1-T12). The interval of the message `revision` (M4-S2).

**Common mistakes.** Do not make a second stand-in for the controller: the test server runs the real one.

### M4-S1-T01b Read the state and tell when it can be different

- Size: medium
- Depends on: M4-S1-T01
- Implements: none
- Secondary: API-23
- Read: docs/specs/interfaces/server-interface.md section 4 "The state connection" with table 4
- Files: change `src/shared/api/state.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/store/store.ts`; change `src/controller/server-interface/state.test.ts`
- Gives:
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>`
  - `controllerStateSource` in `src/controller/server-interface/state.ts`: `controllerStateSource(controller: Controller): StateSource`
  - `onCommit` in `src/controller/store/store.ts`: `onCommit(store: Store, run: () => void): () => void`
  - `onStateChange` in `src/controller/server-interface/state.ts`: `onStateChange(controller: Controller, run: () => void): () => void`
- Uses:
  - `subscribe` in `src/controller/agent-status/receive.ts`: `subscribe(listener: (workspaceId: string, status: ReceivedStatus) => void): () => void` (M3-S4-T07)
  - `STATE_KINDS` in `src/shared/api/state.ts`: `const STATE_KINDS: readonly StateKind[]` (M4-S1-T01)
  - `renameWorkspace` in `src/controller/data-model/create.ts`: `renameWorkspace(store: Store, id: string, name: string): Promise<Outcome<Committed, StoreRefusal | "absent">>` (M0-S3-T03)
  - `seedWorkspaces` in `src/testing/test-server.ts`: `seedWorkspaces(server: TestServer, names: string[]): Promise<{ projectId: string; workspaceIds: string[] }>` (M4-S1-T01)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `ProblemRow` in `src/shared/api/state.ts`: `type ProblemRow = { kind: string; workspaceId?: string; what?: string; cause: string; next?: string; at: number }` (M3-S15-T09)

**Goal.** The controller gives all objects of its state in one form and tells when one of them can be different.

**Steps**
1. In `src/controller/server-interface/state.ts`, export `STATE_READERS`. Move the code that makes each list of the method `state` into the reader of its kind: `host`, `project`, `workspace`, `seenMark`, and the lists of M3 `harness`, `login`, `queueEntry`, `queues` and `problem`. Change no field that an object has already. Each other kind has no code yet and gives `[]`.
2. Each object needs a field `id`. A seen mark and an entry of `queues` get the workspace identifier. A harness without one gets its name. A problem gets `<kind>:<workspaceId>:<what>`, with an empty text for an absent field.
3. In `src/controller/store/store.ts`, export `onCommit`. It calls `run` one time after each successful write, thus after a `put` and after a `transact`, and returns a function that ends this. A `put` that uses `transact` inside gives one call, not two.
4. In `src/controller/server-interface/state.ts`, export `controllerStateSource`. `read` calls each reader.
5. Export `onStateChange` and use it for the source’s `onChange`. It calls `run` after `onCommit`, after `subscribe` for an agent status, and each 1000 ms through `controller.clock`, because host and link values are only in memory. The caller compares the objects, thus a call without a difference has no effect.
6. In `src/shared/api/state.ts`, change `objects` in the result of the method `state` to one list for each kind of `STATE_KINDS`. The schema of a list keeps the fields that it does not know.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-23: the state has one list for each kind` | `src/controller/server-interface/state.test.ts` | After `seedWorkspaces` with one name, the keys of `objects` of the method `state` are exactly `STATE_KINDS`. `host` (the host `local`), `project` and `workspace` have one object with the identifier of the record, and `task` is `[]`. |
| `API-23: a commit tells the listener of the state source` | same | After `seedWorkspaces`, subscribe with `onStateChange` and count calls. One `renameWorkspace` gives 1 call. After the unsubscribe function, a second one gives no more calls. |
| `API-23: a live value without a commit tells the listener in one second` | same | Without a commit, `clock.advance(1000)` gives exactly 1 call. |

**Acceptance**

```sh
bun test src/controller/server-interface/state.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `StateObjects` has a list for each kind, also for a kind without an object.
- [ ] The method `state` and `controllerStateSource` use the same readers.

**Out of scope.** The connection `/ws/events` (T01c). The other kinds of table 4 (M4-S1-T12).

**Common mistakes.** Do not read the engine in a reader: it gives values that the controller already has.

### M4-S1-T01c Send the full state and then each change

- Size: medium
- Depends on: M4-S1-T01b
- Implements: API-23
- Read: docs/specs/interfaces/server-interface.md section 4 "The state connection"; docs/build/conventions.md section 5.5
- Files: change `src/shared/api/state.ts`; create `src/server/state-feed.ts`; change `src/server/serve.ts`; change `src/testing/test-server.ts`; create `src/server/state-feed.test.ts`
- Gives:
  - `ServerMessage` in `src/shared/api/state.ts`: `type ServerMessage = { type: "state"; revision: string; objects: StateObjects } | { type: "state"; from: string; revision: string; changes: StateObjectChange[] } | { type: "revision"; revision: string; recovery?: true } | { type: "announce"; text: string }`
  - `StateObjectChange` in `src/shared/api/state.ts`: `type StateObjectChange = { action: "add" | "replace"; kind: StateKind; id: string; object: { id: string } } | { action: "delete"; kind: StateKind; id: string }`
  - `ClientMessage` in `src/shared/api/state.ts`: `type ClientMessage = { type: "follow"; revision: string | null }`
  - `StateFeed` in `src/server/state-feed.ts`: `class StateFeed { constructor(source: StateSource, clock: Clock, ids: IdSource); present(): { revision: string; objects: StateObjects }; subscribe(listener: (message: ServerMessage) => void): () => void }`
  - `eventsRoute` in `src/server/state-feed.ts`: `eventsRoute(feed: StateFeed, clock: Clock): SocketRoute`
  - `EventsProbe` in `src/testing/test-server.ts`: `type EventsProbe = { messages: ServerMessage[]; next(): Promise<ServerMessage>; closed: Promise<number>; close(): void }`
  - `TestServer` in `src/testing/test-server.ts`: `type TestServer = { address: string; token: string; clock: TestClock; controller: Controller; engine: FakeEngine; call(method: string, params?: object, headers?: object): Promise<{ status: number; body: unknown }>; openEvents(revision?: string | null): Promise<EventsProbe>; stop(): Promise<void> }`
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: StateObjects }`
- Uses:
  - `StateObjects` in `src/shared/api/state.ts`: `type StateObjects = Record<StateKind, { id: string }[]>` (M4-S1-T01)
  - `renameWorkspace` in `src/controller/data-model/create.ts`: `renameWorkspace(store: Store, id: string, name: string): Promise<Outcome<Committed, StoreRefusal | "absent">>` (M0-S3-T03)
  - `seedWorkspaces` in `src/testing/test-server.ts`: `seedWorkspaces(server: TestServer, names: string[]): Promise<{ projectId: string; workspaceIds: string[] }>` (M4-S1-T01)
  - `createProjectRecord` in `src/controller/data-model/create.ts`: `createProjectRecord(store: Store, ids: IdSource, record: Omit<ProjectRecord, "id">): Promise<Outcome<ProjectRecord, StoreRefusal | "no_free_identifier">>` (M0-S3-T03)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `Store.put` in `src/controller/store/store.ts`: `put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>` (M0-S2-T01b)
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `Transaction` in `src/controller/store/store.ts`: `interface Transaction { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; put<T>(kind: RecordKind<T>, value: T): void; delete(key: RecordKey): void }` (M0-S2-T03)
  - `SocketRoute` in `src/server/sockets.ts`: `type SocketRoute = { open(socket: ServerSocket, query: URLSearchParams): void; message(socket: ServerSocket, data: string | Uint8Array): void; close(socket: ServerSocket): void }` (M3-S1-T07)

**Goal.** A client that opens `/ws/events` gets all objects, and then one update for each change. This is the thin slice of the sprint.

**Steps**
1. In `src/shared/api/state.ts`, export zod schemas and types for `ServerMessage` (`serverMessageSchema`), `StateObjectChange` (`stateChangeSchema`) and `ClientMessage` (`clientMessageSchema`).
2. In `state-feed.ts`, export `StateFeed`. A revision is `<history>.<number>`: `history` is `ids.randomId(8)`, made one time for each `StateFeed`, and `number` starts at 1 and increases by 1 for each update.
3. After `onChange` of the source, wait 50 ms with `clock.after`, then read the source one time. Calls in these 50 ms start no second wait.
4. Compare each object with the last one by its JSON text and send one update with all differences: a new identifier gives `add`, a different text `replace`, an absent identifier `delete`. No difference sends nothing and keeps the revision.
5. Export `eventsRoute`. The first message of a client must be `follow`. Then send the full state and subscribe, without an `await` between the two. A different first message, or none after 10000 ms, closes the socket with the code 1008. The end of the socket ends the subscription.
6. In `src/server/serve.ts`, make one `StateFeed` and register `/ws/events` in the `sockets` of the server. Replace the handler of `state` by one that gives `feed.present()`. Its shared result schema is the one from T01b.
7. In `test-server.ts`, add `openEvents` to `TestServer`. It opens `/ws/events` with the subprotocols `mindhead` and the token, sends `follow` with `revision` (`null` if absent) and returns an `EventsProbe`. `closed` gives the close code. `next` fails after 5000 ms.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-23: a new connection gets all objects with a revision` | `src/server/state-feed.test.ts` | After `seedWorkspaces` with one name, the first `state` message has the three objects, and its revision matches `^[a-z0-9]{8}\.1$`. |
| `API-23: an update has the identifier and the action of each object` | same | Add a project record with `createProjectRecord`, rename it with `store.put(projectKind, ...)`, and delete it with `delete` in `store.transact`, with `clock.advance(50)` after each. The three updates have one change each with `add`, `replace` and `delete`, the kind `project` and its identifier, and each `from` is the revision before it. |
| `API-23: a change without a difference sends nothing` | same | A `stateSource` of the test calls its listener with equal objects. After `clock.advance(1000)`, `messages` has only the full state. |
| `API-23: an update names only the object that changed` | same | After `seedWorkspaces` with two names, `renameWorkspace` for one gives exactly one change with its identifier. |

**Acceptance**

```sh
bun test src/server/state-feed.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/server/state-feed.ts` reads the time only from `Clock`.
- [ ] A delete is always an explicit change. No client must compare lists.

**Out of scope.** The recovery of a client with a revision (M4-S1-T02). The interval of the message `revision` (M4-S2).

**Common mistakes.** Do not send the full state again after each change.

### M4-S1-T02 Continue from the last revision of a client

- Size: medium
- Depends on: M4-S1-T01c
- Implements: API-22, API-24, API-25, API-26
- Read: docs/specs/interfaces/server-interface.md section 4 "The state connection"; docs/specs/window/client-state.md section 4 "Continuity and recovery"
- Files: create `src/shared/api/state-copy.ts`; change `src/server/state-feed.ts`; create `src/shared/api/state-copy.test.ts`; change `src/server/state-feed.test.ts`
- Gives:
  - `StateCopy` in `src/shared/api/state-copy.ts`: `class StateCopy { revision: string | null; objects: StateObjects; follow(): ClientMessage; accept(message: ServerMessage): Accepted }`
  - `Accepted` in `src/shared/api/state-copy.ts`: `type Accepted = { kind: "applied" } | { kind: "old" } | { kind: "gap" } | { kind: "recovery"; revision: string } | { kind: "present"; revision: string } | { kind: "announce"; text: string }`
  - `StateFeed` in `src/server/state-feed.ts`: `class StateFeed { constructor(source: StateSource, clock: Clock, ids: IdSource); present(): { revision: string; objects: StateObjects }; since(revision: string | null): ServerMessage[]; subscribe(listener: (message: ServerMessage) => void): () => void }`
- Uses:
  - `eventsRoute` in `src/server/state-feed.ts`: `eventsRoute(feed: StateFeed, clock: Clock): SocketRoute` (M4-S1-T01c)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `EventsProbe` in `src/testing/test-server.ts`: `type EventsProbe = { messages: ServerMessage[]; next(): Promise<ServerMessage>; closed: Promise<number>; close(): void }` (M4-S1-T01c)
  - `seedWorkspaces` in `src/testing/test-server.ts`: `seedWorkspaces(server: TestServer, names: string[]): Promise<{ projectId: string; workspaceIds: string[] }>` (M4-S1-T01)
  - `renameWorkspace` in `src/controller/data-model/create.ts`: `renameWorkspace(store: Store, id: string, name: string): Promise<Outcome<Committed, StoreRefusal | "absent">>` (M0-S3-T03)

**Goal.** A client that lost its connection tells its last revision and gets only what it missed, or the full state when the history is different.

**Steps**
1. In `state-copy.ts`, export `StateCopy` and `Accepted`. The window and the tests use the same class. A new object has the revision `null` and an empty list for each kind.
2. `accept` of a full state replaces all objects and sets `revision`. `accept` of an update whose `from` is the present revision applies all changes and then sets `revision`. The two give `applied`.
3. An update of the same history whose `revision` number is not above the present number gives `old`. Each other update that does not start at the present revision gives `gap`. The two change nothing.
4. A `revision` message gives `recovery` if it has `recovery: true`, and else `present`. An `announce` gives `announce` with its text. These change neither `objects` nor `revision` (API-26).
5. In `StateFeed`, keep each update message in a list. Add `since`: for a revision of the same history that is in the list, or the first one, it gives the updates after it. For the present revision it gives `[]`. For `null`, a different history or a number that the list does not reach, it gives one full state.
6. In `eventsRoute`, answer `follow` with `{type:"revision",revision:<present>,recovery:true}` first. This is the recovery point. Then send the messages of `since(<revision of the client>)`, then subscribe, without an `await` between the three.
7. A new `StateFeed` makes a new `history`, thus a server that starts again never accepts a revision from before.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-22: a copy without data tells that it has no revision` | `src/shared/api/state-copy.test.ts` | `new StateCopy().follow()` is `{type:"follow",revision:null}`. After a full state with revision `h.4`, it is `h.4`. |
| `API-26: an announcement does not change the revision` | same | Give a full state, an update, an `announce` with `x` and the next update. `accept` gives `applied`, `applied`, `announce` with the text `x`, `applied`, and `revision` is that of the last update. |
| `API-22 API-24: a client that comes back gets a recovery point and only the changes` | `src/server/state-feed.test.ts` | Close the connection, rename the two workspaces of `seedWorkspaces` with `renameWorkspace` and `clock.advance(50)` after each, and connect with the last revision. The first message is the recovery point, the next two messages are updates with one change each, and the `revision` of the second is that of the recovery point. |
| `API-24: a client that is current gets the recovery point and no objects` | same | Connect with the present revision. After `clock.advance(1000)`, `messages` has only the recovery point. After a rename and `advance(50)`, it has one update more. |
| `API-25: a new history gives a full state for an equal number` | same | Keep the revision `<h1>.3` of a first `StateFeed`. Make a second one for the same source and make changes until its number is 3. `since("<h1>.3")` of the second gives one message with `objects`. |

**Acceptance**

```sh
bun test src/shared/api/state-copy.test.ts src/server/state-feed.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `StateCopy.accept` never applies a part of an update.
- [ ] The recovery point is computed before the server reads the missed updates.

**Out of scope.** The limits of the history, 5 minutes and 8 MiB (M4-S2). The stale mark (M4-S2).

**Common mistakes.** Do not compare only the number of a revision. Compare the history first.

### M4-S1-T03 Agree on one API version

- Size: medium
- Depends on: M4-S1-T01c
- Implements: API-20, API-21, API-46, API-57
- Read: docs/specs/interfaces/server-interface.md section 4 "Compatibility" and table 1
- Files: create `src/shared/api/version.ts`; create `src/server/hello.ts`; change `src/server/calls.ts`; change `src/server/server.ts`; change `src/server/serve.ts`; create `src/server/hello.test.ts`
- Gives:
  - `API_VERSIONS` in `src/shared/api/version.ts`: `const API_VERSIONS: readonly number[]`
  - `selectApiVersion` in `src/shared/api/version.ts`: `selectApiVersion(client: readonly number[], server: readonly number[]): Outcome<number, "no_common_version">`
  - `refusedNeeds` in `src/shared/api/version.ts`: `refusedNeeds(needs: readonly string[]): string[]`
  - `checkVersion` in `src/server/hello.ts`: `checkVersion(value: string | null, versions: readonly number[]): Outcome<number, "version-not-supported">`
  - `answerHello` in `src/server/hello.ts`: `answerHello(body: { versions: number[] }, versions: readonly number[], request: string): Response`
  - `src/server/hello.ts`: `POST /api/hello returns result with version, versions, product and demo`
  - `CallDeps` in `src/server/calls.ts`: `type CallDeps = { token: TokenState; target: CallTarget; ids: IdSource; logger: Logger; codes: SignInCodes; versions: readonly number[] }`
  - `ServerOptions` in `src/server/server.ts`: `type ServerOptions = { address?: string; port?: number; encryptedRoute?: boolean; clock: Clock; ids: IdSource; logger: Logger; token?: TokenState; target?: CallTarget; addresses?: AddressList; sockets?: SocketRoutes; versions?: readonly number[] }`
- Uses:
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `handleCall` in `src/server/calls.ts`: `handleCall(request: Request, deps: CallDeps): Promise<Response>` (M3-S1-T03)
  - `ApiError` in `src/shared/api/errors.ts`: `type ApiError = { what: string; cause: string; next: string; code: ErrorCode; outcome: "failure" | "not known"; request: string; external?: string; details?: Record<string, unknown> }` (M3-S1-T04)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `startServer` in `src/server/server.ts`: `startServer(options: ServerOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted">>` (M3-S1-T01)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; stateSource?: StateSource; handlers?: Map<string, Handler>; versions?: readonly number[] }): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S1-T01)
  - `CallDeps` in `src/server/calls.ts`: `type CallDeps = { token: TokenState; target: CallTarget; ids: IdSource; logger: Logger; codes: SignInCodes }` (M3-S1-T06)
  - `ServerOptions` in `src/server/server.ts`: `type ServerOptions = { address?: string; port?: number; encryptedRoute?: boolean; clock: Clock; ids: IdSource; logger: Logger; token?: TokenState; target?: CallTarget; addresses?: AddressList; sockets?: SocketRoutes }` (M3-S1-T07)

**Goal.** The server selects one API version with `POST /api/hello`, and it refuses each later request that does not name a version of the server. The client of the command line follows in T03b.

**Steps**
1. In `version.ts`, export `API_VERSIONS = [1]` with the comment `// API-46: at most two, successive, the newest last`, and `selectApiVersion`, which gives the highest common number.
2. Export `refusedNeeds`. It gives each name that is not in `const FUNCTIONS: readonly string[] = []` of the same file.
3. In `hello.ts`, export `answerHello` for `POST /api/hello`. The answer has `result` with `version`, `versions`, `product` (`PRODUCT_VERSION`) and `demo: false`. Without a common version, answer with the status 409, the code `version-not-supported` and `details: { versions }`.
4. Export `checkVersion`. A text that is not a number of `versions`, and `null`, give `version-not-supported`.
5. In `handleCall` and before the upgrade of each WebSocket in `server.ts`, call `checkVersion` with the header `Mindhead-Version` or the parameter `version` of the address. A failure gives the same 409 answer. `hello` and `login.code` need no version, but they need the token. `POST /login` needs neither.
6. Add the field `versions` to `ServerOptions`, with `API_VERSIONS` as the default, and to `CallDeps`. `startServer` gives it to `handleCall`, and `serveController` passes its option `versions` on.
7. A request body can have the field `needs`, a list of texts with the mandatory functions of the client (addition to the specification: API-21 gives no field for them). If `refusedNeeds` gives a name, answer with 400, `parameter-not-valid` and `details: { name: "needs", functions }` before the operation starts. Remove `needs` from the parameters. Ignore each other unknown field.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-20: without a common version the server refuses and names its versions` | `src/server/hello.test.ts` | With `startTestServer({ versions: [2, 3] })`, `{"versions":[7]}` gives 409, `version-not-supported` and `details.versions` `[2,3]`. `{"versions":[1,2]}` gives `version` 2. |
| `API-57 API-46: the newest version and the one before it operate` | same | With `versions: [2, 3]`, `state` with `Mindhead-Version: 3` and with `2` gives 200. The same call without the header gives 409 and `version-not-supported`, and the next correct call gives 200. |
| `API-57: a WebSocket without a version is refused` | same | `/ws/events` without `version` gets the status `409` and no upgrade. |
| `API-46: the product supports at most two successive versions` | same | `API_VERSIONS` has 1 or 2 numbers, and two numbers differ by 1. |
| `API-21: an unknown optional field is ignored and an unknown mandatory function is refused` | same | `state` with `{"zz":1}` gives `200`. `project.add` with `{"needs":["zz"]}` gives `400`, and the store has no new project. |

**Acceptance**

```sh
bun test src/server/hello.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One function, `checkVersion`, compares the version for API routes and for WebSockets.
- [ ] `POST /api/login.code` and `POST /login` need no version.

**Common mistakes.** Do not select a default version for a client that sends none.

### M4-S1-T03b Select the version in the client of the command line

- Size: small
- Depends on: M4-S1-T03
- Implements: API-19
- Read: docs/specs/interfaces/server-interface.md section 4 "Compatibility" and table 1
- Files: change `src/cli/api-client.ts`; create `src/cli/api-version.test.ts`
- Gives: none
- Uses:
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `API_VERSIONS` in `src/shared/api/version.ts`: `const API_VERSIONS: readonly number[]` (M4-S1-T03)
  - `ApiError` in `src/shared/api/errors.ts`: `type ApiError = { what: string; cause: string; next: string; code: ErrorCode; outcome: "failure" | "not known"; request: string; external?: string; details?: Record<string, unknown> }` (M3-S1-T04)

**Goal.** Each command agrees on a version with the server before its first call, and each later request names it.

**Steps**
1. In `createApiClient`, send `POST /api/hello` with `{ "versions": API_VERSIONS }` and the token before the first call. Keep the promise of this request, so that calls at the same time send it one time.
2. Put the selected `version` into the header `Mindhead-Version` of each later request, in the place of the fixed `1`.
3. If `hello` gives an error, each call returns `failure` with its code and its `ApiError`, and sends nothing. If `hello` gives no answer, each call returns `unknown` with the cause of the request, and the next call sends `hello` again.
4. Give `createApiClient` the optional last parameter `versions`, with `API_VERSIONS` as the default, for the tests.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-19: the two select the highest common version` | `src/cli/api-version.test.ts` | A client with `[1, 2]` and `startTestServer({ versions: [2, 3] })`: two calls of `state` give `success`, and the server got one `hello` and two calls with `Mindhead-Version: 2`. A proxy of the test between the two records the headers. |
| `API-19: a client without a common version sends no operation` | same | A client with `[1]` and a server with `[2, 3]`: `project.add` gives `failure` with `version-not-supported`. The proxy recorded only `hello`. |

**Acceptance**

```sh
bun test src/cli/api-version.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/cli/` has no fixed version number.
- [ ] A failed `hello` is never read as version 1.

### M4-S1-T04 Limit body, messages and call rate

- Size: medium
- Depends on: M4-S1-T03
- Implements: API-31, API-32, API-33
- Read: docs/specs/interfaces/server-interface.md section 4 "Terminal connections", last paragraph
- Files: create `src/server/limits.ts`; change `src/server/server.ts`; change `src/server/calls.ts`; change `src/server/sockets.ts`; create `src/server/limits.test.ts`
- Gives:
  - `BODY_LIMIT_BYTES` in `src/server/limits.ts`: `const BODY_LIMIT_BYTES = 67108864`
  - `MESSAGE_LIMIT_BYTES` in `src/server/limits.ts`: `const MESSAGE_LIMIT_BYTES = 4194304`
  - `BACKLOG_LIMIT_BYTES` in `src/server/limits.ts`: `const BACKLOG_LIMIT_BYTES = 33554432`
  - `readBody` in `src/server/limits.ts`: `readBody(request: Request, limit: number): Promise<Outcome<Uint8Array, "too_large">>`
  - `CallRate` in `src/server/limits.ts`: `class CallRate { constructor(clock: Clock); take(client: string): { ok: true } | { ok: false; retryAfterSeconds: number } }`
  - `sendLimited` in `src/server/limits.ts`: `sendLimited(socket: ServerWebSocket<unknown>, message: string | Uint8Array): boolean`
  - `CallDeps` in `src/server/calls.ts`: `type CallDeps = { token: TokenState; target: CallTarget; ids: IdSource; logger: Logger; codes: SignInCodes; versions: readonly number[]; rate: CallRate }`
- Uses:
  - `handleCall` in `src/server/calls.ts`: `handleCall(request: Request, deps: CallDeps): Promise<Response>` (M3-S1-T03)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `ServerParts` in `src/testing/test-server.ts`: `type ServerParts = { stateSource: StateSource; handlers: Map<string, Handler> }` (M4-S1-T01)
  - `CallDeps` in `src/server/calls.ts`: `type CallDeps = { token: TokenState; target: CallTarget; ids: IdSource; logger: Logger; codes: SignInCodes; versions: readonly number[] }` (M4-S1-T03)
  - `ServerSocket` in `src/server/sockets.ts`: `type ServerSocket = { send(data: string | Uint8Array): void; close(code: number, reason: string): void }` (M3-S1-T07)
  - `startServer` in `src/server/server.ts`: `startServer(options: ServerOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted">>` (M3-S1-T01)

**Goal.** One client that sends or keeps too much is refused, and all other clients continue.

**Steps**
1. In `limits.ts`, export `BODY_LIMIT_BYTES` (`// API-31`), `MESSAGE_LIMIT_BYTES` and `BACKLOG_LIMIT_BYTES` (`// API-32`), `CALLS_PER_SECOND = 120 // API-33` and `RATE_WINDOW_MS = 1000 // API-33`.
2. Export `readBody`. It reads the stream in parts, counts the bytes and stops at the first byte above the limit. It does not trust `Content-Length`.
3. Export `CallRate`. It counts the calls of one client identifier in the last `RATE_WINDOW_MS`. It removes a client when its window ends, so that its memory has a limit.
4. Add the field `rate` to `CallDeps`: `startServer` makes one `CallRate` with its `clock`. In `handleCall`, first use it with the header `Mindhead-Client` after the token check, and answer 429 with `rate-limit` and the header `Retry-After` in full seconds, at least 1.
5. Then use `readBody` with `BODY_LIMIT_BYTES` and answer 413 with `body-too-large`. Set `maxRequestBodySize` of `Bun.serve` to 134217728, so that this code decides.
6. In `sockets.ts`, close a WebSocket with the code 1009 when a message is above `MESSAGE_LIMIT_BYTES`. Set `maxPayloadLength` of `Bun.serve` to 8388608 for the same reason.
7. Export `sendLimited`. If the waiting bytes (`getBufferedAmount()`) plus the message are above `BACKLOG_LIMIT_BYTES`, it closes the socket with the code 1013 and gives `false`. Set `backpressureLimit` of `Bun.serve` to 67108864. The function `send` of the `ServerSocket` that `sockets.ts` gives to each route calls it, so that no route changes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-31: a body of 64 MiB starts the operation and one byte more does not` | `src/server/limits.test.ts` | `parts.handlers` has a handler for `state` that counts its runs. A chunked JSON body of exactly 67108864 bytes without a length header gives 200 and 1 run. One byte more gives 413, `body-too-large` and no more run. |
| `API-32: a message above 4 MiB closes only its connection` | same | Two connections on `/ws/events`. After `follow`, a message of 4194304 bytes leaves the first open. One byte more closes it with 1009, and the second gets the next update. |
| `API-32: a backlog above 32 MiB closes only that connection` | same | A client made with `node:net` completes the upgrade and then does not read. The state source of the test makes updates of 3 MiB until `sendLimited` gives `false`, after at most 20 updates. A second client got each of them. |
| `API-33: call 121 in one second is refused with a time` | same | With the test clock, 120 calls of `state` with one `Mindhead-Client` give 200, the next gives 429 with `Retry-After: 1`, and a call with a different client identifier gives 200. After `advance(1000)` the first client gets 200. |

**Acceptance**

```sh
bun test src/server/limits.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each of the five constants is used and has its requirement in a comment.
- [ ] A refusal of one connection does not end the process or a different connection.

### M4-S1-T05 Complete the operation identifier of a change

- Size: medium
- Depends on: M4-S1-T03b
- Implements: API-37, API-47, API-48
- Read: docs/specs/interfaces/server-interface.md section 4 "Repeat of a change" with table 3; docs/specs/interfaces/data-model.md section 4 "Identity", table 1, row "Operation identifier"
- Files: create `src/shared/api/change-call.ts`; change `src/controller/server-interface/changes.ts`; change `src/controller/components/start-controller.ts`; create `src/shared/api/change-call.test.ts`; create `src/controller/server-interface/operation-times.test.ts`
- Gives:
  - `operationTime` in `src/shared/api/change-call.ts`: `operationTime(id: string): Outcome<number, "bad_form">`
  - `ChangeCall` in `src/shared/api/change-call.ts`: `class ChangeCall<T, R extends string> { constructor(id: string, send: (operationId: string) => Promise<Outcome<T, R>>); run(): Promise<Outcome<T, R>> }`
  - `OPERATION_KEEP_MS` in `src/controller/server-interface/changes.ts`: `const OPERATION_KEEP_MS = 2592000000`
  - `checkOperationTime` in `src/controller/server-interface/changes.ts`: `checkOperationTime(id: string, now: number): Outcome<true, "operation-id-expired" | "parameter-not-valid">`
  - `deleteOldOperations` in `src/controller/server-interface/changes.ts`: `deleteOldOperations(store: Store, now: number): Promise<Outcome<number, string>>`
- Uses:
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `OPERATION` in `src/shared/records/operation.ts`: `const OPERATION: RecordKind<StoredOperation>` (M0-S2-T11)
  - `runChange` in `src/controller/server-interface/changes.ts`: `runChange(controller: Controller, method: string, params: unknown, context: CallContext, handler: Handler): Promise<Outcome<unknown, ErrorCode>>` (M3-S1-T08)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `TestController` in `src/testing/test-controller.ts`: `type TestController = { controller: Controller; home: string; seed(): Promise<{ projectId: string; workspaceId: string }>; connect(workspaceId: string, supervisor: TestSupervisor): Promise<Outcome<HelloAnswer>>; stop(): Promise<void> }` (M3-S1-T08b)
  - `createCallTarget` in `src/controller/server-interface/call-target.ts`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget` (M3-S1-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** One change has one identifier for all its tries. The controller keeps the result of an identifier for 30 days and refuses an identifier outside its time.

**Steps**
1. In `change-call.ts`, export `operationTime`: the number of the first 12 of 32 lower-case hexadecimal digits. Each other text gives `bad_form`.
2. Export `ChangeCall`. Each `run` calls `send` with the same identifier. After `success` or `failure`, a later `run` returns that result and sends nothing. After `unknown`, it sends again. Two `run` at the same time share one `send`.
3. In `changes.ts`, export `OPERATION_KEEP_MS` (`// API-47`) and `OPERATION_FUTURE_MS = 300000 // API-48`.
4. Export `checkOperationTime`. An age of `OPERATION_KEEP_MS` or more, and a time that is `OPERATION_FUTURE_MS` or more in the future, give `operation-id-expired`. `bad_form` gives `parameter-not-valid`.
5. In `runChange`, call `checkOperationTime` with `controller.clock.now()` after the check for an absent identifier and before the check for a recorded one.
6. Export `deleteOldOperations`. In one `transact`, it deletes each record of the kind `OPERATION` with the state `success` or `failure` whose age from `startedAt` is `OPERATION_KEEP_MS` or more, and gives their number. Records with `intended` or `not_known` stay.
7. In `start-controller.ts`, call `deleteOldOperations` at the start and each 86400000 ms through the clock. `stop` cancels the timer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-37: a retry has the same identifier and a new call has a new one` | `src/shared/api/change-call.test.ts` | The first `send` gives `unknown`, the second `success`. Two `run` pass the same identifier to `send`. A second `ChangeCall` with a new `newOperationId` passes a different one. |
| `API-37: a known result is not sent again` | same | After `failure`, a second `run` returns the same outcome, and `send` ran one time. |
| `API-47 API-48: a result stays for 30 days and an older identifier is refused` | `src/controller/server-interface/operation-times.test.ts` | Run `agent.seen` for the workspace of `seed()` through `createCallTarget` with a new identifier at time t. Stop the controller, and start it on the same `home` with a `TestClock` at t + 29 days: the same call gives the recorded result, and the store has one record of the kind `OPERATION`. The same at t + 31 days gives `failure` with `operation-id-expired`, and the store has no such record. |
| `API-48: an identifier from the future is refused` | same | For the same call, an identifier whose time is 299999 ms after the clock gives `success`. One of 300000 ms gives `failure` with `operation-id-expired`. |

**Acceptance**

```sh
bun test src/shared/api/change-call.test.ts src/controller/server-interface/operation-times.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `newOperationId` of `src/shared/records/identifiers.ts` is the only place that makes an operation identifier.
- [ ] `deleteOldOperations` keeps each record without a known result.

**Out of scope.** The command line and the two answers of a change that started (T05b).

**Common mistakes.** Do not make a new identifier in a retry loop. Do not advance a clock by days: each timer of the controller then runs for each step. Start the controller again with a later clock.

### M4-S1-T05b Tell a failure apart from a result that is not known

- Size: medium
- Depends on: M4-S1-T05
- Implements: API-38, API-39
- Secondary: API-37
- Read: docs/specs/interfaces/server-interface.md section 4 "Repeat of a change" with table 3 and "Calls, results and errors"
- Files: change `src/cli/repeat.ts`; change `src/server/answers.ts`; create `src/server/change-calls.test.ts`
- Gives: none
- Uses:
  - `ChangeCall` in `src/shared/api/change-call.ts`: `class ChangeCall<T, R extends string> { constructor(id: string, send: (operationId: string) => Promise<Outcome<T, R>>); run(): Promise<Outcome<T, R>> }` (M4-S1-T05)
  - `withRepeats` in `src/cli/repeat.ts`: `withRepeats(client: ApiClient, clock: Clock, ids: IdSource): ApiClient` (M3-S2-T15)
  - `startDropAnswerProxy` in `src/testing/drop-answer-proxy.ts`: `startDropAnswerProxy(target: string, mode: "before" | "middle"): Promise<DropAnswerProxy>` (M3-S1-T09)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `answerFor` in `src/server/answers.ts`: `answerFor(outcome: Outcome<unknown, ErrorCode>, method: MethodDefinition, request: string): Response` (M3-S1-T04)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `ServerParts` in `src/testing/test-server.ts`: `type ServerParts = { stateSource: StateSource; handlers: Map<string, Handler> }` (M4-S1-T01)
  - `seedWorkspaces` in `src/testing/test-server.ts`: `seedWorkspaces(server: TestServer, names: string[]): Promise<{ projectId: string; workspaceIds: string[] }>` (M4-S1-T01)
  - `DropAnswerProxy` in `src/testing/drop-answer-proxy.ts`: `type DropAnswerProxy = { address: string; seen: { method: string; path: string; headers: Record<string, string> }[]; dropNext(count: number): void; close(): Promise<void> }` (M3-S1-T09)

**Goal.** A client learns from the answer of a change if it failed or if its result is not known, and the command line repeats only the second.

**Steps**
1. In `withRepeats`, make one `ChangeCall` for each call of a method whose class is not `read`, and call its `run` for each try. The number of tries and their pauses stay.
2. In `answerFor`, a `failure` of a change gives `outcome: "failure"` with the status of its code. An `unknown` gives the status 500 and `outcome: "not known"`, with the code of `unanswered` of the method or `result-not-known`. If a branch gives a different answer, repair it.
3. In `change-calls.test.ts`, replace the handler of `workspace.stop` through `parts.handlers`: its first run returns `failure("engine-refused", "no")`, its second `unknown("timeout", "no answer")`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-37: the command line repeats a lost call with the same identifier` | `src/server/change-calls.test.ts` | `startDropAnswerProxy(address, "before")` drops one answer of `agent.seen` for a workspace of `seedWorkspaces`, after `dropNext(1)`. The client of `withRepeats` gives `success`. `seen` has two entries with the same `headers["mindhead-operation"]`. The next call has a different one. |
| `API-39: a change without an identifier is refused` | same | `agent.seen` with the header `Mindhead-Operation` left out gives 400 and `operation-id-absent`, and the store has no seen mark. |
| `API-38: a refused stop and a stop without an answer are different` | same | Two calls of `workspace.stop` with two identifiers: the first has `outcome` `failure` and `engine-refused`; the second has the status 500, `outcome` `not known` and `engine-no-answer`. |

**Acceptance**

```sh
bun test src/server/change-calls.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A timeout never gives `failure`.
- [ ] No loop of `src/cli/` makes an operation identifier.

**Common mistakes.** Do not map a timeout to `failure`.

### M4-S1-T06 Define the error fields and codes

- Size: medium
- Depends on: M4-S1-T05b
- Implements: API-53, API-54
- Read: docs/specs/interfaces/server-interface.md section 4 "Errors" with tables 27 and 28
- Files: change `src/shared/errors/error-codes.ts`; create `src/shared/errors/released-error-codes.json`; change `src/shared/api/errors.ts`; change `src/server/answers.ts`; change `src/server/calls.ts`; change `src/shared/api/errors.test.ts`; create `src/server/errors.test.ts`
- Gives:
  - `ERROR_MEANING` in `src/shared/errors/error-codes.ts`: `const ERROR_MEANING: Record<ErrorCode, string>`
  - `errorAnswer` in `src/server/answers.ts`: `errorAnswer(error: ApiError, headers?: Record<string, string>): Response`
- Uses:
  - `ERROR_CODES` in `src/shared/errors/error-codes.ts`: `const ERROR_CODES // an as const object with one property per code in table 28 of docs/specs/interfaces/server-interface.md, valued at its HTTP status` (M0-S4-T06)
  - `apiErrorSchema` in `src/shared/api/errors.ts`: `const apiErrorSchema: z.ZodType<ApiError>` (M3-S1-T04)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `ServerParts` in `src/testing/test-server.ts`: `type ServerParts = { stateSource: StateSource; handlers: Map<string, Handler> }` (M4-S1-T01)
  - `NEXT_STEP` in `src/shared/api/errors.ts`: `const NEXT_STEP: Record<ErrorCode, string>` (M3-S1-T04)
  - `answerFor` in `src/server/answers.ts`: `answerFor(outcome: Outcome<unknown, ErrorCode>, method: MethodDefinition, request: string): Response` (M3-S1-T04)
  - `handleCall` in `src/server/calls.ts`: `handleCall(request: Request, deps: CallDeps): Promise<Response>` (M3-S1-T03)
  - `refusal` in `src/server/answers.ts`: `refusal(code: ErrorCode, cause: string, request: string, details?: Record<string, unknown>): Response` (M3-S1-T04)

**Goal.** Each refusal of the server has the same fields and one code of the list, and a later release cannot lose a code.

**Steps**
1. In `error-codes.ts`, compare `ERROR_CODES` with table 28 and add each code that is absent, with its status. Export `ERROR_MEANING` with the text of the column "When it applies" for each code, without the code marks.
2. In `src/shared/api/errors.ts`, compare `apiErrorSchema` with table 27 and `NEXT_STEP` with the codes, and add what is absent. If the file has a second table of codes and statuses, make it an alias of `ERROR_CODES`.
3. In `answers.ts`, export `errorAnswer`. It is the one function of `src/server/` that makes an error answer: it takes the status from `ERROR_CODES`. Use it in `answerFor`, `refusal`, `handleCall` and each other file of `src/server/` that has a status of 400 or more with a JSON body. `refusal` keeps its parameters.
4. In `answerFor`, a failure whose reason is not a key of `ERROR_CODES` gives `internal-error`, never a success.
5. In `handleCall`, an exception of a handler gives 500 and `internal-error` with the cause `The cause is not known. Request <id> has the details in the log.` of M3-S1-T04. The log entry has the request identifier and the text of the exception.
6. Write `released-error-codes.json` as an object from code to meaning for all codes of table 28. A person adds the codes of each release to it, and no task removes one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-53: the codes, statuses and meanings are those of table 28` | `src/shared/api/errors.test.ts` | Read the rows of table 28 from `docs/specs/interfaces/server-interface.md`. The pairs of code and status are equal to `ERROR_CODES`, and each meaning without code marks is equal to `ERROR_MEANING`. |
| `API-53: the fields are those of table 27` | same | The names and the marks `?` of the rows are equal to the fields of `apiErrorSchema` and their optional marks. |
| `API-54: each released code keeps its meaning` | same | Each entry of `released-error-codes.json` is in `ERROR_MEANING` with an equal text. |
| `API-53: each code gives its status` | `src/server/errors.test.ts` | A handler of `parts.handlers` returns `failure` with each code of `ERROR_CODES` in sequence. The status of each answer is that of the code, `error.code` is the code, and `apiErrorSchema` accepts `error`. |
| `API-53: an unexpected error gives internal-error without its text` | same | Two handlers throw `new Error("secret-a")` and `new Error("secret-b")`. Each answer has 500, `internal-error` and a different `request`, and contains neither text. The log file has the two texts. |

**Acceptance**

```sh
bun test src/shared/api/errors.test.ts src/server/errors.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `ERROR_CODES` is the only table of codes and statuses in `src/`.
- [ ] `errorAnswer` is the only function of `src/server/` that makes an error answer.

**Common mistakes.** Do not turn an unknown `reason` into a success or into an empty `result`.

### M4-S1-T06b Define the account and diagnostic schemas

- Size: small
- Depends on: M4-S1-T06
- Implements: none
- Secondary: API-49
- Read: docs/specs/interfaces/server-interface.md section 4, tables 15 and 16
- Files: create `src/shared/api/types.ts`; create `src/shared/api/types.test.ts`
- Gives:
  - `Device` in `src/shared/api/types.ts`: `type Device = z.infer<typeof deviceSchema>`
  - `ApiHostFacts` in `src/shared/api/types.ts`: `type ApiHostFacts = z.infer<typeof hostFactsSchema>`
  - `ProviderUsage` in `src/shared/api/types.ts`: `type ProviderUsage = z.infer<typeof providerUsageSchema>`
  - `PublicSkill` in `src/shared/api/types.ts`: `type PublicSkill = z.infer<typeof publicSkillSchema>`
  - `Schedule` in `src/shared/api/types.ts`: `type Schedule = z.infer<typeof scheduleSchema>`
  - `Skill` in `src/shared/api/types.ts`: `type Skill = z.infer<typeof skillSchema>`
  - `Step` in `src/shared/api/types.ts`: `type Step = z.infer<typeof stepSchema>`
  - `SkillPick` in `src/shared/api/types.ts`: `type SkillPick = string | { id: string; commit: string }`
- Uses: none

**Goal.** The account and diagnostic types have shared schemas before the catalog uses them.

**Steps**
1. In `types.ts`, export the schemas for Text, Number, Integer, Boolean, Id, Time, Projects and SkillPick. Name each schema with the row in camelCase plus `Schema`, and export the inferred type with the row name.
2. Export the schemas and inferred types for Device, HostFacts, ProviderUsage, PublicSkill, Schedule, Skill and Step with the fields and optional marks of table 16. Use `ApiHostFacts` as the TypeScript name for HostFacts. Object schemas use `z.looseObject`. T07 adds the other schemas and the registry.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-49: host facts preserve optional and unknown fields` | `src/shared/api/types.test.ts` | `hostFactsSchema` accepts `{ cpus: 4, extra: true }` unchanged and refuses `{ cpus: "four" }`. |

**Acceptance**

```sh
bun test src/shared/api/types.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The account and diagnostic schemas use the shared primitive schemas.
- [ ] Host facts allow a field to be absent when it is unknown.

### M4-S1-T07 Describe state, host, project and workspace methods

- Size: medium
- Depends on: M4-S1-T06b
- Implements: none
- Secondary: API-49
- Read: docs/specs/interfaces/server-interface.md section 4 "Types of the parameters and the results" with tables 15 and 16
- Files: change `src/shared/api/types.ts`; change `src/shared/api/state.ts`; change `src/shared/api/method.ts`; change `src/shared/api/method.test.ts`; change `src/shared/api/types.test.ts`
- Gives:
  - `API_TYPES` in `src/shared/api/types.ts`: `const API_TYPES: ReadonlyMap<string, z.ZodType>`
  - `methodEntry` in `src/shared/api/method.ts`: `methodEntry(name: string): Found<MethodDefinition>`
  - `Note` in `src/shared/api/types.ts`: `type Note = z.infer<typeof noteSchema>`
  - `TestRun` in `src/shared/api/types.ts`: `type TestRun = z.infer<typeof testRunSchema>`
  - `TestCase` in `src/shared/api/types.ts`: `type TestCase = z.infer<typeof testCaseSchema>`
  - `ApiOmittedItem` in `src/shared/api/types.ts`: `type ApiOmittedItem = { path: string; type: string; size?: number; cause: string }`
  - `MethodDefinition` in `src/shared/api/method.ts`: `type MethodDefinition = { name: string; class: MethodClass; params: z.ZodType; result: z.ZodType; what: string; unanswered?: ErrorCode; outside?: Record<string, OutsideSource>; continues?: boolean; needsWorkspace?: boolean; secretParams?: readonly string[] }`
- Uses:
  - `MethodDefinition` in `src/shared/api/method.ts`: `type MethodDefinition = { name: string; class: MethodClass; params: z.ZodType; result: z.ZodType; what: string; unanswered?: ErrorCode; outside?: Record<string, OutsideSource> }` (M3-S1-T04)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)

**Goal.** Each type of tables 15 and 16 has one schema, and a method definition can say that it continues, that it needs the supervisor and which parameters are secret.

**Steps**
1. In `types.ts`, complete the schemas of table 15 using the row in camelCase plus `Schema`. Export the schema and matching type of each row of table 16 still absent, with its row name in camelCase plus `Schema` for the schema.
2. Reuse the schemas of Host, Project, Workspace, AgentStatus and TerminalInfo from "src/shared/api/state.ts". For an existing type without a schema, add its schema in `types.ts` against the original type. Use `ApiOmittedItem` for the wire row OmittedItem.
3. Make the object schemas in `types.ts` and `src/shared/api/state.ts` loose.
4. Export `API_TYPES` from the name of the row (`Text`, `Host`, `QueueEntry`) to its schema.
5. Keep the existing error and outside-text fields. In `method.ts`, add the optional fields `continues`, `needsWorkspace` and `secretParams` to `MethodDefinition`. `continues` is `true` if the column "Result" of tables 5 to 14 says "continues". `needsWorkspace` is `true` if the supervisor gives the data of a read.
6. Export `methodEntry`, which looks in `METHODS`.
7. Let `defineMethod` throw a `Bug` for a name in `secretParams` that is not a field of `params`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-49: each type of tables 15 and 16 has a schema` | `src/shared/api/types.test.ts` | Read the first column of the two tables from the specification file. The rows of table 15, without `Map of Type` and `Object`, and the rows of table 16 are equal to the keys of `API_TYPES`. |
| `API-49: a schema has the fields of its row` | same | For each row of table 16 with fields, the names outside of braces and their marks `?` are equal to those of the object schema. `ActivityEvent` has `id`, `at`, `updatedAt?`, `approximate?` and `kind`. |
| `API-49: an unknown field of a result stays` | same | `hostSchema` parses a complete host with `zz: 1`, and the result has `zz: 1`. A host without `id` fails. |
| `API-49: a secret parameter must exist` | `src/shared/api/method.test.ts` | `defineMethod` with `secretParams: ["token"]` and parameters without `token` throws. |

**Acceptance**

```sh
bun test src/shared/api/types.test.ts src/shared/api/method.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each type of tables 15 and 16 has one exported schema and no second form in `src/`.
- [ ] `method.ts` contains no method of its own.

**Out of scope.** The methods (T07b to T09b). The comparison of the type of each field (M4-S1-T10).

**Common mistakes.** Do not write a field as optional because a sample has no value. The `?` in the table decides.

### M4-S1-T07b Describe the state, host and project methods

- Size: medium
- Depends on: M4-S1-T07
- Implements: none
- Secondary: API-49
- Read: docs/specs/interfaces/server-interface.md section 4 "How to read the catalog", tables 3, 5, 6, 7, 17, 18 and 19
- Files: change `src/shared/api/state.ts`; change `src/shared/api/effects.ts`; change `src/shared/api/hosts.ts`; change `src/shared/api/projects.ts`; create `src/shared/api/all-methods.ts`; create `src/shared/api/tables.test.ts`
- Gives:
  - `ALL_METHODS` in `src/shared/api/all-methods.ts`: `const ALL_METHODS: ReadonlyMap<string, MethodDefinition>`
  - `setting.put` in `src/shared/api/state.ts`: `setting.put({ name: string; value: string | number | boolean | string[] }): { name: string; value: string | number | boolean | string[] }`
- Uses:
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `API_TYPES` in `src/shared/api/types.ts`: `const API_TYPES: ReadonlyMap<string, z.ZodType>` (M4-S1-T07)

**Goal.** `METHODS` has each method of tables 17, 18 and 19 with checked parameters and results.

**Steps**
1. In `all-methods.ts`, import each file of `src/shared/api/` that calls `defineMethod`, and export `ALL_METHODS`, which is `METHODS` after these imports. Code that needs the full list imports this file.
2. In `tables.test.ts`, write the function `rowsOf(table: number)`, which reads one table of `docs/specs/interfaces/server-interface.md` and gives its cells. A local list `DONE_TABLES` has the pairs of tables that are complete: `[5, 17]`, `[6, 18]`, `[7, 19]`. Later cards add pairs.
3. Run the first test. It prints each method of these tables that is absent in `METHODS`. Define each absent method of table 17 in `state.ts`, but `effect.get` in `effects.ts`, of table 18 in `hosts.ts` and of table 19 in `projects.ts`. A method that is there stays in its file; complete its fields.
4. Use the schemas of `types.ts`. The `?` of the table decides if a field is optional. The class comes from tables 5 to 7. A method without parameters has `z.object({})`. The result `null` has `z.null()`.
5. The schemas of parameters remove unknown fields (API-21).
6. Put the limits of the rows into the schemas: `limit` of `activity.list` 1 to 100, `lines` of `agent.read` 1 to 2000 with the default 80, `limit` of `log.read` 1 to 1000, `maxWorkspaces` 1 to 100, `page` of `project.issues` from 1.
7. Set `secretParams: ["passphrase"]` for `backup.create`. Set `needsWorkspace: true` and `unanswered: "workspace-no-answer"` for `agent.read`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-49: each method of the complete tables is defined` | `src/shared/api/tables.test.ts` | For each pair of `DONE_TABLES`, the names of the two tables and the methods of `ALL_METHODS` with these names are equal. The class of each is the column "Class" in small letters, and `continues` is `true` exactly if the column "Result" contains `continues`. |
| `API-49: each file with a method is in the list` | same | The files of `src/shared/api/` whose text contains `defineMethod({` are equal to the imports of `all-methods.ts`. |
| `API-49: the limits of the state, host and project rows hold` | same | `agent.read` accepts `lines` 1 and 2000 and refuses 0 and 2001. `host.update` refuses `maxWorkspaces` 101. `effect.get` without `method` fails. |
| `API-49: an unknown field of parameters is removed` | same | `host.remove` with `{ id: "local", zz: 1 }` parses to `{ id: "local" }`. |

**Acceptance**

```sh
bun test src/shared/api/tables.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No method has a second definition.
- [ ] `tables.test.ts` reads the specification file and has no copy of its rows.

**Common mistakes.** Do not write a field as optional because a sample has no value.

### M4-S1-T07c Describe the workspace methods

- Size: small
- Depends on: M4-S1-T07b
- Implements: API-49
- Read: docs/specs/interfaces/server-interface.md section 4, tables 8 and 20
- Files: change `src/shared/api/workspaces.ts`; change `src/shared/api/all-methods.ts`; change `src/shared/api/tables.test.ts`
- Gives:
  - `workspace.takeover` in `src/shared/api/workspaces.ts`: `workspace.takeover({ ids: string[]; effect: string }): { workspaces: { id: string; earlierOwner?: string; error?: ApiError }[] }`
  - `workspace.model` in `src/shared/api/workspaces.ts`: `workspace.model({ id: string; model?: string }): Workspace`
- Uses:
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `API_TYPES` in `src/shared/api/types.ts`: `const API_TYPES: ReadonlyMap<string, z.ZodType>` (M4-S1-T07)
  - `ALL_METHODS` in `src/shared/api/all-methods.ts`: `const ALL_METHODS: ReadonlyMap<string, MethodDefinition>` (M4-S1-T07b)

**Goal.** `METHODS` has each method of table 20, also those that this product version cannot do yet.

**Steps**
1. In `tables.test.ts`, add `[8, 20]` to `DONE_TABLES` and run the file. It prints the absent methods.
2. Define each absent method of table 20 in `workspaces.ts` with `defineMethod`, the class of table 8 and the types of `types.ts`. A method that is there stays in its file; complete its fields and its `continues`.
3. `workspace.fromIssue` has the parameters of `workspace.create` without `prompt` and `template`, and `number`. `workspace.fromRemoval` has them without `projectId` and `base`, and `removedId`. Make the two with `omit` and `extend`.
4. Set the defaults of the table: `archived` of `workspace.archive` and `pinned` of `workspace.pin` are `true`. The result of `removal.list` is `removalSchema` with `bytes`.
5. Set `needsWorkspace: true` and `unanswered: "workspace-no-answer"` for `workspace.others`.
6. Keep the existing workspace catalog imported in `all-methods.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-49: each parameter refuses an incorrect type` | `src/shared/api/tables.test.ts` | For each method of `ALL_METHODS`, make a correct value for each parameter from its schema, then replace one parameter after the other by a value of a different type (a text by 1, each other type by a text). The correct one parses. Each other one fails, and the first element of the `path` of the error is the parameter. |
| `API-49: the special rows of table 20 parse` | same | `workspace.archive` with `{ id }` gives `archived: true`. `workspace.fromIssue` without `number` fails. `workspace.takeover` with `ids` as a text fails. |

**Acceptance**

```sh
bun test src/shared/api/tables.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The first test of the file passes with the pair `[8, 20]`.
- [ ] No type of table 16 has a second definition.

### M4-S1-T08 Describe text, file, test and device methods

- Size: medium
- Depends on: M4-S1-T07c
- Implements: none
- Secondary: API-49
- Read: docs/specs/interfaces/server-interface.md section 4, tables 9, 10, 21 and 22
- Files: change `src/shared/api/messages.ts`; change `src/shared/api/queue.ts`; change `src/shared/api/terminals.ts`; create `src/shared/api/files.ts`; change `src/shared/api/all-methods.ts`; change `src/shared/api/tables.test.ts`
- Gives: none
- Uses:
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `API_TYPES` in `src/shared/api/types.ts`: `const API_TYPES: ReadonlyMap<string, z.ZodType>` (M4-S1-T07)
  - `ALL_METHODS` in `src/shared/api/all-methods.ts`: `const ALL_METHODS: ReadonlyMap<string, MethodDefinition>` (M4-S1-T07b)
  - `command.run` in `src/shared/api/agent-view.ts`: `command.run({ id: string; workspaceId: string; terminal?: string; wait?: boolean }): { terminal?: TerminalInfo; output?: string; omittedLines?: number; exitCode?: number }` (M3-S10-T14)

**Goal.** `METHODS` has each method of tables 21 and 22. Tests, ports and devices follow in T08b.

**Steps**
1. In `tables.test.ts`, add `[9, 21]` and `[10, 22]` to `DONE_TABLES` and run the file. It prints the absent methods.
2. Define each absent method of table 21: `agent.launch` in `messages.ts`, `queue.*` in `queue.ts`, `terminal.*` in `terminals.ts`. Keep `command.run` in `src/shared/api/agent-view.ts`. The class comes from table 9.
3. Define each absent method of table 22 (`file.*`, `repo.*`, `checkpoint.*`, `note.*`) in `files.ts`. The class comes from table 10. A method that is there stays in its file; complete its fields.
4. Use the schemas of `types.ts` for each type of table 16. `force` is optional text: the terminal that the person saw. `effect` is text. `data` is `base64Schema`.
5. Set `needsWorkspace: true` and `unanswered: "workspace-no-answer"` for each method of the class Read of table 10.
6. Add `files.ts` to `all-methods.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-49: the rows with a list or an optional object parse` | `src/shared/api/tables.test.ts` | One complete and one minimal result for `queue.delete`, `repo.refresh` and `checkpoint.plan` parse. The same results without `items`, `origin` and `effect` fail. |
| `API-49: notes and hunks refuse an incorrect side or field` | same | `note.add` refuses `side: "left"`. `repo.restore` refuses a hunk without `hash`. |

**Acceptance**

```sh
bun test src/shared/api/tables.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The first test of the file passes with the two new pairs.
- [ ] No type of table 16 has a second definition.

### M4-S1-T08b Describe the test, port, preview and device methods

- Size: medium
- Depends on: M4-S1-T08
- Implements: none
- Secondary: API-49
- Read: docs/specs/interfaces/server-interface.md section 4, tables 11 and 23
- Files: create `src/shared/api/test-runs.ts`; create `src/shared/api/ports.ts`; create `src/shared/api/accounts.ts`; change `src/shared/api/all-methods.ts`; change `src/shared/api/tables.test.ts`
- Gives:
  - `usage.refresh` in `src/shared/api/accounts.ts`: `usage.refresh({ provider?: string }): { usage: ProviderUsage[] }`
  - `usage.interface` in `src/shared/api/accounts.ts`: `usage.interface({ provider: string; on: boolean }): { provider: string; on: boolean }`
  - `usage.bias` in `src/shared/api/accounts.ts`: `usage.bias({ provider: string; bias: "more" | "less" | "none" }): { provider: string; bias: string }`
  - `usage.resetBias` in `src/shared/api/accounts.ts`: `usage.resetBias({}): null`
- Uses:
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `API_TYPES` in `src/shared/api/types.ts`: `const API_TYPES: ReadonlyMap<string, z.ZodType>` (M4-S1-T07)
  - `ALL_METHODS` in `src/shared/api/all-methods.ts`: `const ALL_METHODS: ReadonlyMap<string, MethodDefinition>` (M4-S1-T07b)

**Goal.** `METHODS` has each method of table 23.

**Steps**
1. In `tables.test.ts`, add `[11, 23]` to `DONE_TABLES` and run the file. It prints the absent methods.
2. Define `tests.list`, `tests.run`, `tests.cancel` and `tests.get` in `test-runs.ts`. The runs of `tests.list` are `testRunSchema` without `cases` and `output`. Set `needsWorkspace: false` for the two reads, because the controller keeps the test runs.
3. Define `port.*`, `preview.*` and `device.*` in `ports.ts` with the types of `types.ts`. The class comes from table 11.
4. In `accounts.ts`, define the four `usage.*` methods of table 25, with the classes of table 13.
5. Add the three files to `all-methods.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-49: the rows of tests, ports and devices parse` | `src/shared/api/tables.test.ts` | `tests.list` with a run that has `cases` gives a run without `cases`. `port.open` accepts a result with and without `moved` and refuses `moved` without `localPort`. `device.share` without `on` fails. |
| `API-49: usage bias rejects a value outside the three choices` | same | `usage.bias` accepts "more", "less" and "none" and refuses "auto". |

**Acceptance**

```sh
bun test src/shared/api/tables.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The first test of the file passes with the new pair.

### M4-S1-T09 Describe task, login, skill and schedule methods

- Size: medium
- Depends on: M4-S1-T08b
- Implements: none
- Secondary: API-49
- Read: docs/specs/interfaces/server-interface.md section 4, tables 12 and 24
- Files: change `src/shared/api/effects.ts`; create `src/shared/api/tasks.ts`; change `src/shared/api/all-methods.ts`; change `src/shared/api/tables.test.ts`
- Gives:
  - `inbox.answer` in `src/shared/api/tasks.ts`: `inbox.answer({ id: string; answer: string }): { id: string; answer: string; at: number }`
  - `orchestrator.begin` in `src/shared/api/tasks.ts`: `orchestrator.begin({ projectId: string; goal?: string; template?: { id: string; values: Record<string, string> }; crew?: Crew; hostId?: string; force?: string }): { workspace: Workspace; delivery?: Delivery }`
  - `orchestrator.pause` in `src/shared/api/tasks.ts`: `orchestrator.pause({ projectId: string; paused: boolean }): null`
  - `task.drop` in `src/shared/api/tasks.ts`: `task.drop({ id: string; effect: string; loss?: boolean }): null`
  - `orchestrator.issues` in `src/shared/api/tasks.ts`: `orchestrator.issues({ projectId: string; numbers: number[]; force?: string }): { workspace: Workspace; delivery?: Delivery }`
  - `orchestrator.update` in `src/shared/api/tasks.ts`: `orchestrator.update({ projectId: string; crew: Crew }): Crew`
  - `orchestrator.reset` in `src/shared/api/tasks.ts`: `orchestrator.reset({ projectId: string; effect: string; loss?: boolean }): Workspace`
  - `orchestrator.remove` in `src/shared/api/tasks.ts`: `orchestrator.remove({ projectId: string; agents?: boolean; effect: string; loss?: boolean }): { removed: Removal[] }`
  - `inbox.confirm` in `src/shared/api/effects.ts`: `inbox.confirm({ id: string; approve: boolean; effect: string; loss?: boolean; reason?: string }): { approved: boolean; at: number }`
  - `task.except` in `src/shared/api/tasks.ts`: `task.except({ id: string; commit: string; reason: string }): { at: number }`
  - `task.accept` in `src/shared/api/tasks.ts`: `task.accept({ id: string }): Delivery`
  - `inbox.skill` in `src/shared/api/tasks.ts`: `inbox.skill({ id: string; rev: string; approve: boolean; reason?: string }): SkillDecision`
- Uses:
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `API_TYPES` in `src/shared/api/types.ts`: `const API_TYPES: ReadonlyMap<string, z.ZodType>` (M4-S1-T07)
  - `ALL_METHODS` in `src/shared/api/all-methods.ts`: `const ALL_METHODS: ReadonlyMap<string, MethodDefinition>` (M4-S1-T07b)
  - `inbox.publish` in `src/shared/api/inbox.ts`: `inbox.publish({ id: string; commit: string; approve: boolean; reason?: string }): { approved: boolean; at: number }` (M3-S9-T09b)
  - `inbox.address` in `src/shared/api/inbox.ts`: `inbox.address({ id: string; approve: boolean; reason?: string }): { approved: boolean; at: number }` (M3-S10-T04)

**Goal.** `METHODS` has each method of table 24. The logins, skills and schedules follow in T09b.

**Steps**
1. In `tables.test.ts`, add `[12, 24]` to `DONE_TABLES` and run the file. It prints the absent methods.
2. Define `confirmation.add` and `inbox.confirm` in `effects.ts`, and each other absent method of table 24 in `tasks.ts`, with the class of table 12. Keep the existing `inbox.address` and `inbox.publish` definitions in `src/shared/api/inbox.ts`.
3. Use `crewSchema`, `removalSchema`, `pullRequestSchema`, `skillDecisionSchema` and `deliverySchema` of `types.ts`.
4. `numbers` of `orchestrator.issues` has 1 to 10 items. `effect` of `inbox.confirm` and `confirmation.add` is text.
5. Add `tasks.ts` to `all-methods.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-49: the limits of the task rows hold` | `src/shared/api/tables.test.ts` | `orchestrator.issues` refuses 0 and 11 numbers and accepts 1 and 10. `inbox.confirm` without `effect` fails. `inbox.publish` without `commit` fails. |

**Acceptance**

```sh
bun test src/shared/api/tables.test.ts
bun run check
```

Expected: `11 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The first test of the file passes with the new pair.
- [ ] No type of table 16 has a second definition.

### M4-S1-T09b Describe the login, skill and schedule methods

- Size: medium
- Depends on: M4-S1-T09
- Implements: none
- Secondary: API-49
- Read: docs/specs/interfaces/server-interface.md section 4, tables 13, 14, 25 and 26
- Files: change `src/shared/api/accounts.ts`; create `src/shared/api/library.ts`; change `src/shared/api/all-methods.ts`; change `src/server/calls.ts`; change `src/shared/api/tables.test.ts`
- Gives:
  - `skill.get` in `src/shared/api/library.ts`: `skill.get({ id: string }): { skill: Skill; content: Record<string, string>; exec: string[] }`
  - `skill.put` in `src/shared/api/library.ts`: `skill.put({ name?: string; files: Record<string, string>; exec?: string[]; projects?: "all" | string[] }): { skill: Skill; omitted: string[] }`
  - `skill.give` in `src/shared/api/library.ts`: `skill.give({ id: string; skill: SkillPick }): { when?: string; why?: string }`
  - `skill.take` in `src/shared/api/library.ts`: `skill.take({ id: string; skill: string }): { removed: boolean; why?: string }`
  - `skill.public.get` in `src/shared/api/library.ts`: `skill.public.get({ rev: string }): { files: Record<string, string>; exec: string[]; runs: object }`
  - `skill.public.decide` in `src/shared/api/library.ts`: `skill.public.decide({ projectId: string; rev: string; approve?: boolean; reason?: string }): { decision?: SkillDecision; workspaces: string[] }`
  - `skill.repo.copy` in `src/shared/api/library.ts`: `skill.repo.copy({ id: string; commit: string; rev: string; name?: string; projects?: "all" | string[] }): Skill`
  - `template.put` in `src/shared/api/library.ts`: `template.put({ id?: string; name: string; body: string; projects?: "all" | string[] }): { id: string; name: string; body: string; projects: "all" | string[]; at: number }`
  - `command.put` in `src/shared/api/library.ts`: `command.put({ id?: string; name: string; command: string; projects?: "all" | string[]; onStart?: boolean }): { id: string; name: string; command: string; projects: "all" | string[]; onStart: boolean; at: number }`
  - `schedule.put` in `src/shared/api/library.ts`: `schedule.put({ id?: string; name: string; projectId: string; cron?: string; date?: number; action: "start" | "send"; text: string; workspaceId?: string; harness?: string; model?: string; enabled: boolean }): Schedule & { next: number[] }`
  - `schedule.next` in `src/shared/api/library.ts`: `schedule.next({ cron?: string; date?: number }): { next: number[] }`
  - `schedule.run` in `src/shared/api/library.ts`: `schedule.run({ id: string }): { scheduleId: string; at: number; result: string; cause?: string }`
- Uses:
  - `handleCall` in `src/server/calls.ts`: `handleCall(request: Request, deps: CallDeps): Promise<Response>` (M3-S1-T03)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `API_TYPES` in `src/shared/api/types.ts`: `const API_TYPES: ReadonlyMap<string, z.ZodType>` (M4-S1-T07)
  - `ALL_METHODS` in `src/shared/api/all-methods.ts`: `const ALL_METHODS: ReadonlyMap<string, MethodDefinition>` (M4-S1-T07b)

**Goal.** `METHODS` has each method of the server interface.

**Steps**
1. In `tables.test.ts`, add `[13, 25]` and `[14, 26]` to `DONE_TABLES` and run the file. It prints the absent methods.
2. Define each absent method of table 25 in `accounts.ts` and of table 26 in `library.ts`, with the classes of tables 13 and 14. A method that is there stays in its file; complete its fields.
3. Use `roomSchema`, `loginSchema`, `providerUsageSchema`, `skillSchema`, `publicSkillSchema`, `skillRepositorySchema`, `skillDecisionSchema` and `scheduleSchema` of `types.ts`.
4. Set `secretParams`: `value` of `secret.set`, `token` of `login.token` and `git.login`, `key` of `service.put`, `files` of `login.put`, `text` of `login.send`. If the row of `login.token` has a different name for the value, use the name of the row.
5. Look at the log entry of a call in `src/server/calls.ts`: it contains the method and no parameter. If it has parameters, leave the names of `secretParams` out.
6. Add `library.ts` to `all-methods.ts`; the accounts catalog is already imported.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-49: the limits of the account and schedule rows hold` | `src/shared/api/tables.test.ts` | `usage.bias` refuses the preference `most`. `schedule.put` refuses the action `stop`. `login.save` without `name` fails. |
| `API-49: each secret parameter has its mark` | same | The set of all texts `method.name + "." + parameter`, for each parameter in `secretParams` of each method, is exactly the list of step 4 and `backup.create.passphrase`. |
| `API-49: the list has all methods` | same | The size of `ALL_METHODS` is the number of rows of tables 17 to 26 plus `login.code`. |

**Acceptance**

```sh
bun test src/shared/api/tables.test.ts
bun run check
```

Expected: `14 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `DONE_TABLES` has all ten pairs of tables 5 to 14 and 17 to 26.
- [ ] No parameter of a call is in the log.

### M4-S1-T10 Compare the catalog with the specification

- Size: medium
- Depends on: M4-S1-T09b, M4-S1-T06
- Implements: API-50
- Read: docs/specs/interfaces/server-interface.md section 4 "Types of the parameters and the results"
- Files: create `src/shared/api/describe.ts`; create `scripts/api-description.ts`; change `scripts/build.ts`; create `scripts/api-description.test.ts`
- Gives:
  - `describeCatalog` in `src/shared/api/describe.ts`: `describeCatalog(): ApiDescription`
  - `describeType` in `src/shared/api/describe.ts`: `describeType(schema: z.ZodType): string`
- Uses:
  - `API_TYPES` in `src/shared/api/types.ts`: `const API_TYPES: ReadonlyMap<string, z.ZodType>` (M4-S1-T07)
  - `ALL_METHODS` in `src/shared/api/all-methods.ts`: `const ALL_METHODS: ReadonlyMap<string, MethodDefinition>` (M4-S1-T07b)
  - `ERROR_CODES` in `src/shared/errors/error-codes.ts`: `const ERROR_CODES // an as const object with one property per code in table 28 of docs/specs/interfaces/server-interface.md, valued at its HTTP status` (M0-S4-T06)
  - `ERROR_MEANING` in `src/shared/errors/error-codes.ts`: `const ERROR_MEANING: Record<ErrorCode, string>` (M4-S1-T06)
  - `apiErrorSchema` in `src/shared/api/errors.ts`: `const apiErrorSchema: z.ZodType<ApiError>` (M3-S1-T04)
  - `API_VERSIONS` in `src/shared/api/version.ts`: `const API_VERSIONS: readonly number[]` (M4-S1-T03)

**Goal.** The product build writes a description of all methods for programs, and a test shows that it agrees with tables 15 to 28.

**Steps**
1. In `describe.ts`, export `describeType`. It writes a schema in the notation of the tables: `Text`, `Integer`, `Id[]`, `{ name: Text, cause?: Text }[]`, `"a" or "b"`. A schema that is a value of `API_TYPES` gives the name of its key.
2. Export `describeCatalog`. `type ApiDescription` has `versions` (`API_VERSIONS`), `types` (`API_TYPES`), `methods` (name, class, `continues`, `params`, `result`) from `ALL_METHODS`, and `errors` (`ERROR_CODES`, `ERROR_MEANING` and the fields of `apiErrorSchema`).
3. In `scripts/api-description.ts`, write `describeCatalog()` as JSON to `mindhead-api.json` in the directory of the first argument, `dist` by default. Call it at the end of `scripts/build.ts`.
4. In the test, read the specification file, split the rows of tables 16 to 26, and read each entry in code marks `name: Type` or `name?: Type`.
5. Compare name, optional mark and type of each entry with the description. Before the comparison, remove spaces and sort the values of a list with `or`.
6. The rows of `workspace.fromIssue`, `workspace.fromRemoval`, `tests.list`, `schedule.put`, `schedule.next`, `removal.list` and the row of `Schedule` have words in the place of fields. Compare them with the constant `WORD_ROWS` of the test, which has the exact fields of each of these seven rows.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-50: the types agree with tables 15 and 16` | `scripts/api-description.test.ts` | Each row has a type with the same fields, and there is no other type. |
| `API-50: the methods agree with tables 17 to 26` | same | Each row has a method with the same parameters and result fields, and there is no other method. |
| `API-50: the errors agree with tables 27 and 28` | same | The codes, statuses and fields are equal. |
| `API-50: the build writes the description` | same | After `scripts/api-description.ts` for a temporary directory, the file parses and has as many methods as `ALL_METHODS`. |

**Acceptance**

```sh
bun test scripts/api-description.test.ts
bun run build
test -s dist/mindhead-api.json && echo there
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0; `there`; exit code 0.

**Done when**
- [ ] A renamed field in a definition or in the specification makes this test fail.
- [ ] `WORD_ROWS` has only the seven rows of step 6.

**Common mistakes.** If a difference is an error in the specification, write a question. Do not change `docs/specs/`.

### M4-S1-T11 Send each call through the catalog

- Size: medium
- Depends on: M4-S1-T10
- Implements: API-40, API-43, API-44
- Read: docs/specs/interfaces/server-interface.md section 4 "How to read the catalog", tables 5 to 14
- Files: change `src/controller/server-interface/call-target.ts`; create `src/controller/server-interface/open-methods.ts`; change `src/server/calls.ts`; create `src/server/method-results.test.ts`
- Gives:
  - `OPEN_METHODS` in `src/controller/server-interface/open-methods.ts`: `const OPEN_METHODS: Readonly<Record<string, string>>`
- Uses:
  - `createCallTarget` in `src/controller/server-interface/call-target.ts`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget` (M3-S1-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `ALL_METHODS` in `src/shared/api/all-methods.ts`: `const ALL_METHODS: ReadonlyMap<string, MethodDefinition>` (M4-S1-T07b)
  - `methodEntry` in `src/shared/api/method.ts`: `methodEntry(name: string): Found<MethodDefinition>` (M4-S1-T07)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `ServerParts` in `src/testing/test-server.ts`: `type ServerParts = { stateSource: StateSource; handlers: Map<string, Handler> }` (M4-S1-T01)
  - `answerFor` in `src/server/answers.ts`: `answerFor(outcome: Outcome<unknown, ErrorCode>, method: MethodDefinition, request: string): Response` (M3-S1-T04)
  - `encodeResult` in `src/server/answers.ts`: `encodeResult(method: MethodDefinition, value: unknown): unknown` (M3-S1-T04)
  - `seedWorkspaces` in `src/testing/test-server.ts`: `seedWorkspaces(server: TestServer, names: string[]): Promise<{ projectId: string; workspaceIds: string[] }>` (M4-S1-T01)
  - `connectSupervisor` in `src/testing/test-server.ts`: `connectSupervisor(server: TestServer, workspaceId: string, supervisor: TestSupervisor): Promise<Outcome<HelloAnswer>>` (M4-S1-T01)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `defaultScript` in `src/testing/test-supervisor.ts`: `defaultScript(change?: Partial<SupervisorScript>): SupervisorScript` (M2-S5-T04)

**Goal.** The call route has one path for all methods: definition, checked parameters, handler, checked result. A method that a later sprint builds is in one list.

**Steps**
1. In `calls.ts`, look for the method in `ALL_METHODS`. The parameters that go to the handler are the result of the schema. If a handler of `src/controller/` parses its parameters a second time, remove that.
2. Before an answer with 200, check the value with the schema `result` of the definition. A value that does not fit gives `internal-error` and a log entry with the path of the fault. It is never a changed or empty result.
3. In `open-methods.ts`, export `OPEN_METHODS` from each method of `ALL_METHODS` that has no handler to the sprint of `docs/build/roadmap.md` that has its specification, for example `"search": "M4-S10"`. The value for `workspace.usage`, `workspace.blocked`, `workspace.allow` and `project.image` is `"M4-S12"`. The first test prints the methods that are in neither place.
4. In `call-target.ts`, a method without a handler gives `failure("function-not-available", "This version of Mindhead cannot do <method> yet.")`.
5. In `call-target.ts`, give an `unknown` of a handler to the caller without a change, with its cause (API-44). The definition has the code in `unanswered`. If a handler fails the last test because it returns an empty value, write a question that names it: that is a fault of an earlier card.
6. An answer that does not contain all items has the field `cut` or `more` of its row with `true` (API-43). The schema makes the field mandatory where the row has no `?`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-40: each method has a handler or a later sprint` | `src/server/method-results.test.ts` | Each name of `ALL_METHODS` except `login.code` is in `productHandlers(controller)` or in `OPEN_METHODS`. Each sprint of `OPEN_METHODS` is a sprint of `docs/build/roadmap.md` after M4-S1. |
| `API-40: a result that does not fit its row is refused` | same | A handler of `parts.handlers` for `state` returns `{ revision: 7 }`. The answer has 500, `internal-error` and no `result`. |
| `API-40: a method of a later sprint tells that it is not available` | same | `skill.get` with `{ "id": "x" }` gives 500 and `function-not-available`. A name without a definition, `skill.none`, gives 404 and `method-not-known`. |
| `API-43: a cut answer tells it` | same | Link a workspace of `seedWorkspaces` with `connectSupervisor`. Its test supervisor answers `term.read` with a cut text, then with a complete one. `agent.read` gives `cut: true`, then `cut: false`. |
| `API-44: a source without an answer gives not known` | same | For a workspace of `seedWorkspaces` without a link, each method with a handler, the class `read` and `needsWorkspace` gives `outcome` `not known`, the code `workspace-no-answer`, a cause that is not empty, and no `result`. |

**Acceptance**

```sh
bun test src/server/method-results.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The first and the last test go through all methods, so that a new handler gets them without a change.
- [ ] A handler for a method of `OPEN_METHODS` is permitted: the entry then has no effect.
- [ ] `src/server/` has no list of methods.

**Common mistakes.** Do not write an empty handler that returns `[]` for a later method.

### M4-S1-T12 Put each object into the state

- Size: medium
- Depends on: M4-S1-T11, M4-S1-T02
- Implements: API-42
- Read: docs/specs/interfaces/server-interface.md section 4, table 4; docs/specs/interfaces/data-model.md section 4, tables 2 to 7
- Files: change `src/controller/server-interface/state.ts`; create `src/controller/server-interface/record-objects.ts`; change `src/server/state-feed.ts`; create `src/controller/server-interface/record-objects.test.ts`
- Gives:
  - `recordObjects` in `src/controller/server-interface/record-objects.ts`: `recordObjects(controller: Controller, kind: string, omit?: readonly string[]): { id: string }[]`
  - `objectId` in `src/controller/server-interface/record-objects.ts`: `objectId(parts: readonly string[]): string`
- Uses:
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `STATE_KINDS` in `src/shared/api/state.ts`: `const STATE_KINDS: readonly StateKind[]` (M4-S1-T01)
  - `StateFeed` in `src/server/state-feed.ts`: `class StateFeed { constructor(source: StateSource, clock: Clock, ids: IdSource); present(): { revision: string; objects: StateObjects }; since(revision: string | null): ServerMessage[]; subscribe(listener: (message: ServerMessage) => void): () => void }` (M4-S1-T02)
  - `API_TYPES` in `src/shared/api/types.ts`: `const API_TYPES: ReadonlyMap<string, z.ZodType>` (M4-S1-T07)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `API_VERSIONS` in `src/shared/api/version.ts`: `const API_VERSIONS: readonly number[]` (M4-S1-T03)
  - `createProblems` in `src/controller/diagnostics/problems.ts`: `createProblems(clock: Clock): Problems` (M0-S4-T08)
  - `BadRecord` in `src/controller/store/load-records.ts`: `type BadRecord = { kind: string; parts: readonly string[] | null; key: string; cause: string }` (M0-S2-T10)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `Store.badRecords` in `src/controller/store/store.ts`: `badRecords(): readonly BadRecord[]` (M0-S2-T10)

**Goal.** The full state has an object for each row of table 4 that a record or a live value gives, and no large contents.

**Steps**
1. In `record-objects.ts`, export `objectId`: one part gives this text; more parts give `JSON.stringify(parts)`, so that two keys never give the same text. Export `recordObjects`: one object for each good record of a kind, with `id` and the fields of the record without the names of `omit`.
2. In `state.ts`, give the kinds `queueEntry`, `reviewNote`, `removal`, `device`, `login`, `skill`, `skillDecision`, `skillRepository`, `schedule` and `usage` the fields of their type in table 16. The other kinds with a record use `recordObjects`. Leave the field `valueRef` out of `login`, `provider` and `secret`.
3. The `workspace` object has `progress` of a start, `agent` with source and age, and `terminals`. The kind `secret` has `scope`, `name` and `at`. The kind `badRecord` has `id` (the text `key`), `kind`, `key` and `cause` from `store.badRecords()`; `parts` can be `null`, thus do not use it.
4. The kind `server` has one object with the identifier `server`: `product`, `versions`, `startedAt`, `demo: false` and `problems: { id, what, cause, next }[]` from the `present()` of the problems.
5. A value that is not known is absent, or has the text `not known` if its type has this value. It is never `0`, `[]` or `stopped`.
6. `inboxEntry`, `preview`, `forward` and `model` give `[]` until M4-S4, M4-S9, M6-S1 and M5-S7 replace their readers. Write this in one comment at each.
7. In `state-feed.ts`, leave the fields `ageMs` and `load` out of the comparison of two objects. A full state and an update always have the present values.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-42: each kind with a record is in the full state` | `src/controller/server-interface/record-objects.test.ts` | Put one record of each kind of table 4 into the store. The state has one or more objects of each kind of `STATE_KINDS` except `inboxEntry`, `preview`, `forward`, `model`, `badRecord` and `problem`, and the `id` of each object of a record is `objectId` of its key. |
| `API-42: the state has no contents of files, diffs or conversations` | same | Put the text `known-text-7` into the output of a `testRun` record and into the data of an `activityEvent` record. `JSON.stringify` of the full state does not contain it. |
| `API-42: an age alone makes no update` | same | A `stateSource` of the test gives a workspace with `agent.ageMs` from the clock. After `clock.advance(60000)`, a connected client has no new message, and a new client gets an `ageMs` that is 60000 larger. |
| `API-42: no private value is in the state` | same | Store a login, a secret and a provider definition with 32 random characters as each value. `JSON.stringify` of the state contains the three names and none of the values, and no `valueRef`. |
| `API-42: a value that is not known is not a fact` | same | The engine stand-in answers the container list of the host `local` with exit code 125. The host object has `containersKnown: false`, and its workspaces keep their stored state. |

**Acceptance**

```sh
bun test src/controller/server-interface/record-objects.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `STATE_READERS` has an entry for each kind, and the type check fails for a new kind without one.
- [ ] No reader asks the engine or a supervisor.

**Common mistakes.** Do not put a `Secret` into an object and rely on its `toJSON`. Leave the field out.

### M4-S1-T13 Compare the confirmed effect before a deletion

- Size: medium
- Depends on: M4-S1-T12
- Implements: API-45, API-55, API-56
- Read: docs/specs/interfaces/server-interface.md section 4 "Effects and confirmations"
- Files: change `src/controller/server-interface/effects.ts`; change `src/controller/server-interface/call-target.ts`; change `src/controller/server-interface/state.ts`; change `src/shared/records/texts.ts`; change `src/controller/server-interface/effects.test.ts`
- Gives:
  - `effectsOf` in `src/controller/server-interface/effects.ts`: `effectsOf(controller: Controller): Effects`
  - `EffectCheck` in `src/controller/server-interface/effects.ts`: `type EffectCheck = { effect: string; loss?: boolean }`
  - `checkEffect` in `src/controller/server-interface/effects.ts`: `checkEffect(effects: Effects, method: string, params: unknown, confirmed: EffectCheck): Promise<Outcome<true, ErrorCode> & { details?: Record<string, unknown> }>`
  - `readControllerEffect` in `src/controller/server-interface/effects.ts`: `readControllerEffect(controller: Controller, method: string, params: unknown): Promise<Outcome<Effect, ErrorCode>>`
  - `ConfirmationRequestRecord` in `src/shared/records/texts.ts`: `type ConfirmationRequestRecord = { id: string; method: string; parameters: unknown; effect: string; endsAt: number; decision?: "approved" | "refused"; by?: RecordActor; reason?: string; operation?: string }`
- Uses:
  - `effectIdentifier` in `src/shared/effect.ts`: `effectIdentifier(content: EffectContent): string` (M3-S2-T09)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `ALL_METHODS` in `src/shared/api/all-methods.ts`: `const ALL_METHODS: ReadonlyMap<string, MethodDefinition>` (M4-S1-T07b)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `runChange` in `src/controller/server-interface/changes.ts`: `runChange(controller: Controller, method: string, params: unknown, context: CallContext, handler: Handler): Promise<Outcome<unknown, ErrorCode>>` (M3-S1-T08)
  - `Effects` in `src/controller/server-interface/effects.ts`: `class Effects { register(method: string, read: (params: unknown) => Promise<Outcome<EffectContent, ErrorCode>>): void; get(method: string, params: unknown): Promise<Outcome<Effect, ErrorCode>>; check(method: string, params: unknown, effect: string): Promise<Outcome<true, ErrorCode>> }` (M3-S2-T09)
  - `Controller.effects` in `src/controller/components/start-controller.ts`: `controller.effects: Effects` (M3-S2-T09)

**Goal.** The controller deletes or replaces only what the person saw, and a loss of work needs a separate confirmation.

**Steps**
1. In `effects.ts`, export `effectsOf`, which gives the present value of `controller.effects`. Use it at each call where a handler reads this object, and keep no copy, so that a test can put a new `Effects` object into `controller.effects`.
2. Export `readControllerEffect` as `effectsOf(controller).get(method, params)` and use it in the handler of `effect.get`.
3. Export `EffectCheck` and `checkEffect`. It gets the present effect with `Effects.get`. `effectIdentifier` sorts the items and the losses already: do not sort them again. A different identifier gives `failure("effect-changed", ...)` with `details: { effect: <the present Effect> }`. An `unknown` read gives `unknown` with its cause.
4. In `checkEffect`, an equal identifier with one loss or more, or with a text in `failure` of the effect, and without `loss: true`, gives `failure("loss-not-confirmed", ...)` with `details: { losses }`. The message has the path of each loss.
5. In `call-target.ts`, call `checkEffect` with `effectsOf(controller)` for each method whose parameters have the field `effect` and that is not `confirmation.add` or `inbox.confirm`. Do this in the same operation, immediately before `run` of the handler. If `runChange` has a recorded result, no check occurs.
6. Remove a comparison of the effect that a handler has already. The `details` go into the error of the answer.
7. In `state.ts`, make sure that each method with `effect` that has a handler is registered with `Effects.register`: `workspace.remove`, `workspace.renew`, `workspace.takeover`, `project.remove`, `host.lost`, `removal.delete`, `record.delete`, `checkpoint.restore`. Register each absent one with the objects that its operation deletes or replaces.
8. In `texts.ts`, add the optional field `operation`, an operation identifier, to the schema of `ConfirmationRequestRecord`. It is an addition to the specification, and M4-S1-T14 writes it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-45: a changed effect refuses the deletion` | `src/controller/server-interface/effects.test.ts` | A handler of `parts.handlers` for `workspace.remove` counts its runs. The test puts `new Effects()` into `server.controller.effects` and registers the effect of `workspace.remove` there. The effect gets one more loss after `effect.get`. The call with the first identifier gives 409, `effect-changed`, `details.effect.effect` with the new identifier, and 0 runs. |
| `API-45: an effect that is not known refuses the deletion` | same | The registered read gives `unknown("connection_lost", "x")`. The call gives `outcome` `not known` and 0 runs. |
| `API-55: a loss without a confirmation names each loss` | same | The effect has the losses `a.txt` and `b/c.bin`. The call without `loss` gives 409, `loss-not-confirmed`, and `details.losses` has the two paths. |
| `API-56: a loss confirmation needs the present effect` | same | With `loss: true` and an old identifier the call gives `effect-changed`. With `loss: true` and the present one it gives 200 and 1 run. |
| `API-45: the same objects in a different sequence have the same identifier` | same | Two `Effects` objects, one after the other in `server.controller.effects`, have a read for `workspace.remove` with the same two items and two losses in opposite sequence. `readControllerEffect` gives the same identifier for both. |
| `API-45: each method with an effect is registered` | same | For each method of `ALL_METHODS` with the parameter `effect` and a handler in `productHandlers`, except `confirmation.add` and `inbox.confirm`, `effect.get` does not give `parameter-not-valid` with `details.name` `method`. |

**Acceptance**

```sh
bun test src/controller/server-interface/effects.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `checkEffect` has one caller for all methods, in `call-target.ts`.
- [ ] `effect.get` changes no object.

**Common mistakes.** `register` throws a `Bug` for a method that has an entry: a test uses a new `Effects` object. Do not accept `loss: true` as a replacement for `effect`.

### M4-S1-T14 Keep confirmation requests for a person

- Size: medium
- Depends on: M4-S1-T13
- Implements: API-51, API-52
- Read: docs/specs/interfaces/server-interface.md section 4 "Effects and confirmations", last paragraph; docs/specs/interfaces/data-model.md section 4, table 6, row "Confirmation request"
- Files: create `src/controller/server-interface/confirmations.ts`; change `src/controller/server-interface/state.ts`; change `src/server/serve.ts`; create `src/controller/server-interface/confirmations.test.ts`
- Gives:
  - `addConfirmation` in `src/controller/server-interface/confirmations.ts`: `addConfirmation(controller: Controller, request: { method: string; params: object; effect: string }): Promise<Outcome<{ id: string; expiresAt: number }, ErrorCode>>`
  - `answerConfirmation` in `src/controller/server-interface/confirmations.ts`: `answerConfirmation(controller: Controller, target: CallTarget, answer: { id: string; approve: boolean; effect: string; loss?: boolean; reason?: string }): Promise<Outcome<{ approved: boolean; at: number }, ErrorCode>>`
  - `continueConfirmations` in `src/controller/server-interface/confirmations.ts`: `continueConfirmations(controller: Controller, target: CallTarget): Promise<void>`
  - `endOldConfirmations` in `src/controller/server-interface/confirmations.ts`: `endOldConfirmations(controller: Controller, now: number): Promise<Outcome<number, string>>`
- Uses:
  - `checkEffect` in `src/controller/server-interface/effects.ts`: `checkEffect(effects: Effects, method: string, params: unknown, confirmed: EffectCheck): Promise<Outcome<true, ErrorCode> & { details?: Record<string, unknown> }>` (M4-S1-T13)
  - `effectsOf` in `src/controller/server-interface/effects.ts`: `effectsOf(controller: Controller): Effects` (M4-S1-T13)
  - `STATE_READERS` in `src/controller/server-interface/state.ts`: `const STATE_READERS: Record<StateKind, (controller: Controller) => { id: string }[]>` (M4-S1-T01b)
  - `CallTarget` in `src/shared/api/method.ts`: `interface CallTarget { call(method: string, params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T03)
  - `createCallTarget` in `src/controller/server-interface/call-target.ts`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget` (M3-S1-T08)
  - `methodEntry` in `src/shared/api/method.ts`: `methodEntry(name: string): Found<MethodDefinition>` (M4-S1-T07)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; stateSource?: StateSource; handlers?: Map<string, Handler>; versions?: readonly number[] }): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S1-T01)
  - `confirmationRequestKind` in `src/shared/records/texts.ts`: `const confirmationRequestKind: RecordKind<ConfirmationRequestRecord>` (M0-S3-T07c)
  - `ConfirmationRequestRecord` in `src/shared/records/texts.ts`: `type ConfirmationRequestRecord = { id: string; method: string; parameters: unknown; effect: string; endsAt: number; decision?: "approved" | "refused"; by?: RecordActor; reason?: string; operation?: string }` (M4-S1-T13)

**Goal.** A script leaves an operation for a person, and the controller does it one time after the approval or never.

**Steps**
1. In `confirmations.ts`, export `CONFIRMATION_KEEP_MS = 86400000 // API-52` and `addConfirmation`. It checks the parameters with the schema of the method, refuses a method of the class `read` with `parameter-not-valid`, compares `effect` with `effectsOf(controller).check(method, params, effect)`, and stores a record of `confirmationRequestKind`. The handler of `confirmation.add` uses it.
2. Export `answerConfirmation`. A request that is absent, has a decision or is at its end time gives `request-ended`. For an approval, call `checkEffect` with `effect` and `loss` first; its failure changes nothing.
3. Then write `decision`, `by` (a person) and `reason` in one `transact`, which reads the record again and gives `request-ended` if it has a decision. Two answers at the same time thus give one decision.
4. After an approval is in the store, call the method through `CallTarget` with the identifier of the operation that `newOperationId` made and that the same `transact` stored in the field `operation` of the record.
5. Export `continueConfirmations`. It calls the method of each approved request whose operation has no result again, with the stored `operation`. The operation record prevents a second effect. `serveController` calls it one time after the server listens.
6. Export `endOldConfirmations`. It deletes each request without a decision whose `endsAt` is not after `now`, and gives their number. `serveController` calls it at the start and each 60000 ms through the clock of the controller.
7. Add the handler `inbox.confirm` to `productHandlers`.
8. The reader of the kind `inboxEntry` gives one object for each open request: `{ id, kind: "confirmation", at, method, params, effect, expiresAt }`. `params` is the field `parameters` of the record, `expiresAt` is `endsAt`, and `at` is `endsAt` minus `CONFIRMATION_KEEP_MS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-51: an approval does the operation one time` | `src/controller/server-interface/confirmations.test.ts` | A handler of `parts.handlers` for `workspace.remove` counts its runs. Send `inbox.confirm` two times at the same time with two operation identifiers. The count is 1, one answer has `approved: true`, and the other has `request-ended`. |
| `API-51: a changed workspace refuses the approval` | same | The effect of `workspace.remove` in a new `Effects` object of the controller gets one more loss after the request. The approval gives `effect-changed`, the count is 0, and the request is still open. |
| `API-51: an approval survives a restart` | same | Write an approved request with an `operation` that has no operation record into the store. Give `continueConfirmations` a target of `createCallTarget` with the handler that counts. The count is 1. After a second call, it is still 1. |
| `API-51: a refusal does no operation` | same | `approve: false` with the reason `no` stores the decision and the reason in the record. The count is 0, and the answer has `approved: false`. |
| `API-52: a request ends after 24 hours` | same | `expiresAt` of the answer is 86400000 ms after the clock. Put the record again with an `endsAt` 60000 ms after the clock, and advance the clock by 60000 ms. The state has no `inboxEntry`, an approval gives `request-ended`, and the count is 0. |

**Acceptance**

```sh
bun test src/controller/server-interface/confirmations.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The decision is in the store before the operation starts.
- [ ] The operation runs through the same handler as a direct call.

### M4-S1-T15 Show progress and demonstrate the server state

- Size: medium
- Depends on: M4-S1-T02, M4-S1-T04, M4-S1-T14
- Implements: API-41
- Read: docs/specs/interfaces/server-interface.md section 4 "Repeat of a change", last paragraphs; docs/build/conventions.md sections 6.4 and 8
- Files: create `scripts/dev/demo-m4-s1.ts`; change `src/controller/server-interface/state.ts`; change `src/controller/lifecycle/calls.ts`; create `src/server/progress.test.ts`; create `tests/e2e/state.test.ts`
- Gives: none
- Uses:
  - `ALL_METHODS` in `src/shared/api/all-methods.ts`: `const ALL_METHODS: ReadonlyMap<string, MethodDefinition>` (M4-S1-T07b)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; stateSource?: StateSource; handlers?: Map<string, Handler>; versions?: readonly number[] }): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S1-T01)
  - `StateCopy` in `src/shared/api/state-copy.ts`: `class StateCopy { revision: string | null; objects: StateObjects; follow(): ClientMessage; accept(message: ServerMessage): Accepted }` (M4-S1-T02)

**Goal.** A long operation answers immediately and shows its progress and its result in the state. One script shows the sprint.

**Steps**
1. Go through each method of `productHandlers` whose definition has `continues: true`. In `src/controller/lifecycle/calls.ts`, make the handler return after the intention is in the store, and let the work go on in the controller.
2. The object that the operation changes shows the progress: `progress` of the workspace has the steps of a start, `state` shows a stop and a removal, the kind `removal` the result. A failure puts its cause into the field `cause` of the workspace.
3. In `progress.test.ts`, use the engine stand-in with a rule that has `hang: true` for `create`, `stop` and `rm`. It holds the work of the controller, so that the answer can come first.
4. In `tests/e2e/state.test.ts`, use `forEachTarget("state", (target) => { ... })` and a project with the harness `scripted`.
5. In `demo-m4-s1.ts`, start the controller with `startController` on a temporary `MINDHEAD_HOME` and the server with `serveController`. Step 1 sends `POST /api/hello` and prints the version. Step 2 opens `/ws/events` and prints the number of objects of each kind that has one.
6. Step 3 of the script adds a project from `makeGitRepository` and prints the update. Step 4 closes the connection, renames the project with `project.update`, connects with the last revision, and prints the recovery point and the one change. Step 5 calls `project.remove` with the effect `old` and prints `effect-changed`. Step 6 prints the number of methods of `dist/mindhead-api.json`.
7. Print `STEP <n> OK: <text>` for each step and `M4-S1 DEMO PASSED` as the last line. Exit with 1 at the first step that fails. Remove the directory in each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-41: each long operation of a workspace answers before its end` | `src/server/progress.test.ts` | For `workspace.create`, `workspace.start`, `workspace.stop` and `workspace.renew`: the answer has 200 while the engine command hangs, and the state shows `creating` or `stopping`. |
| `API-41: a failure after the answer is in the state` | same | The engine stand-in refuses `create` with exit code 125 and the text `no space`. The workspace object gets the state `error` and a `cause` that contains `no space`. |
| `API-41: the state shows the steps of a real start` | `tests/e2e/state.test.ts` | Create a workspace. The answer arrives during the shown state `creating`. The updates show at least two steps of `progress`, then `running`. |
| `API-41: the state shows the cause of a real failed start` | same | The project has the image `127.0.0.1:9/absent:1`. The workspace object gets the state `error` and a `cause` that contains `127.0.0.1:9`. |

**Acceptance**

```sh
bun test src/server/progress.test.ts
bun test tests/e2e/state.test.ts
bun run build
bun scripts/dev/demo-m4-s1.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0; six lines `STEP 1 OK` to `STEP 6 OK` and the last line `M4-S1 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The demonstration leaves no process and no directory.
- [ ] No handler with `continues: true` waits for the end of its work.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| API-40 | Each method of `OPEN_METHODS` (`src/controller/server-interface/open-methods.ts`) has a handler, and the list is empty. `token.replace` is the last one. | M6-S8b |
| API-43 | `file.list` of a directory with 5001 files tells that items are absent. | M4-S13 |
| API-42 | The kind `inboxEntry` has each entry of table 2 of Navigation. | M4-S13 |
| API-42 | The kind `preview` has the address and the condition of each preview. | M4-S13 |
| API-42 | The kind `model` has the facts about models. | M5-S7 |
| API-42 | The kinds `forward` and `device` have their live condition. | M6-S8b |
| API-45 | `task.drop`, `orchestrator.reset` and `orchestrator.remove` are registered in `Effects`. | M5-S4 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M4-S1
```

Expected: each command exits with 0; the trace prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m4-s1.ts
```

Expected: `STEP 1 OK` to `STEP 6 OK`. Step 4 shows one recovery point and exactly one change. Step 5 shows `effect-changed`. The last line is `M4-S1 DEMO PASSED`.
