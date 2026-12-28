# M4-S1 Server state and catalog

Milestone: M4 window
Sprint: M4-S1
Depends on: M3-S16
Requirements: API 19-26, 31-33, 37-57
Specifications: docs/specs/interfaces/server-interface.md
Tasks: 15
New dependencies: none

## Goal

A client can follow the state of the controller: it gets all objects one time and then only the changes, and it learns when it missed one.
Each method of the server interface is one entry of a catalog with checked parameters and results, and a program can read a description of it.
A repeated change, a changed effect and an unconfirmed loss have no harmful effect.

## Prerequisites

```sh
bun run check
bun run trace M3-S1
bun run trace M3-S2
```

Expected: exit code 0 for each; the two traces print `0 requirements without a test`.

## Deliveries

- D1: A client gets the full state and then changes with a revision, and finds a missed change (M4-S1-T01, M4-S1-T02).
- D2: The server refuses a client with an API version that it cannot serve (M4-S1-T03).
- D3: The capacity limits of API-31 to API-33 close only the connection that breaks them, or refuse only the call (M4-S1-T04).
- D4: A change call returns a change result, and a repeat has no second effect (M4-S1-T05).
- D5: Each error has the fields of table 27 and a code of table 28 (M4-S1-T06).
- D6: The catalog has one entry for each operation of tables 5 to 14, and a test compares it with the specification (M4-S1-T07, M4-S1-T08, M4-S1-T09, M4-S1-T10).
- D7: Each method that the controller can do has a handler, and a slow operation shows its progress in the state (M4-S1-T11, M4-S1-T12, M4-S1-T15).
- D8: A dangerous operation needs the confirmed effect, and a script can leave the confirmation to a person (M4-S1-T13, M4-S1-T14).

## Tasks

### M4-S1-T01 Send the state on the state connection

- Size: medium
- Depends on: none
- Implements: API-23
- Read: docs/specs/interfaces/server-interface.md section 4 "The state connection"; docs/build/conventions.md section 5.5
- Files: create `src/shared/api/state.ts`; create `src/controller/server-interface/state-source.ts`; create `src/server/state-feed.ts`; create `src/testing/test-server.ts`; change `src/server/server.ts`; create `src/server/state-feed.test.ts`

**Goal.** A client that opens `/ws/events` gets the hosts, projects and workspaces, and then one update for each change. This is the thin slice of the sprint.

**Steps**
1. In `src/shared/api/state.ts`, export `STATE_KINDS`: `server`, `host`, `project`, `workspace`, `task`, `queueEntry`, `inboxEntry`, `seenMark`, `reviewNote`, `pullRequest`, `publicationRequest`, `removal`, `forward`, `preview`, `device`, `login`, `provider`, `secret`, `usage`, `harness`, `model`, `skill`, `skillRepository`, `skillDecision`, `template`, `savedCommand`, `schedule`, `scheduleRun`, `setting`, `badRecord`. Export `type StateObjects = Record<StateKind, { id: string }[]>`.
2. In the same file, export zod schemas and types for `ServerMessage`: `{type:"state",revision,objects}`, `{type:"state",from,revision,changes}`, `{type:"revision",revision,recovery?:true}`, `{type:"announce",text}`; for `StateChange`: `{action:"add"|"replace",kind,id,object}` or `{action:"delete",kind,id}`; and for `ClientMessage`: `{type:"follow",revision:string|null}`.
3. In `state-source.ts`, export `interface StateSource { read(): StateObjects; onChange(run: () => void): () => void }` and `controllerStateSource(controller): StateSource`. `read` gives the `host`, `project` and `workspace` records of the store with their live values, and `[]` for each other kind for now. `onChange` runs after each commit of the store and each change of a live value.
4. In `state-feed.ts`, export `class StateFeed` with `constructor(source: StateSource, clock: Clock, ids: IdSource)`, `present(): { revision: string; objects: StateObjects }` and `subscribe(listener: (m: ServerMessage) => void): () => void`. After `onChange`, it waits 50 ms with `clock.after`, reads the source, compares each object with the last one by its JSON text, and sends one update with all differences. No difference sends nothing.
5. A revision is `<history>.<number>`: `history` is `ids.randomId(8)`, made one time for each `StateFeed`, and `number` starts at 1 and increases by 1 for each update.
6. In `src/server/server.ts` (the M3-S1 file with `Bun.serve`; if the name differs, find it with `grep -rln "Bun.serve" src/server`), accept `/ws/events` with the access checks that exist for a WebSocket. After the message `follow`, send the full state and then subscribe. Close a connection whose first message is not `follow`. Export `interface ServerParts { stateSource: StateSource }` from this file. The start function takes `parts?: Partial<ServerParts>`, so that a test can replace a part.
7. In `test-server.ts`, export `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>`, with the test clock as the default. `TestServer` has `address`, `token`, `clock: TestClock`, `controller`, `call(method, params?, headers?): Promise<{ status: number; body: unknown }>`, `openEvents(revision?: string | null): Promise<EventsProbe>` and `stop()`. It runs the real server on a free port, on the temporary `MINDHEAD_HOME`, with `fake-engine`. `EventsProbe` has `messages`, `next(): Promise<ServerMessage>` and `close()`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-23: a new connection gets all objects with a revision` | `src/server/state-feed.test.ts` | With one host, one project and one workspace in the store, the first `state` message has the three objects and a revision of the form of step 5. |
| `API-23: an update has the identifier and the action of each object` | same | Add, rename and delete a project record. The updates have `add`, `replace` and `delete` with the kind `project` and its identifier, and each `from` is the revision before it. |
| `API-23: a change without a difference sends nothing` | same | `onChange` runs with equal objects, and after `clock.advance(1000)` no message arrived. |
| `API-23: an update names only the object that changed` | same | With two workspaces, a new name of one gives exactly one change. |

**Acceptance**

```sh
bun test src/server/state-feed.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `StateObjects` has a list for each kind, also for a kind without an object.
- [ ] `src/server/state-feed.ts` reads the time only from `Clock`.
- [ ] A delete is always an explicit change. No client must compare lists.

**Out of scope.** The recovery of a client with a revision (M4-S1-T02). The other kinds of table 4 (M4-S1-T12). The interval of the message `revision` (M4-S2).

**Common mistakes.** Do not send the full state again after each change. Do not read the engine in `StateSource.read`: it gives values that the controller already has.

### M4-S1-T02 Continue from the last revision of a client

- Size: medium
- Depends on: M4-S1-T01
- Implements: API-22, API-24, API-25, API-26
- Read: docs/specs/interfaces/server-interface.md section 4 "The state connection"; docs/specs/window/client-state.md section 4 "Continuity and recovery"
- Files: create `src/shared/api/state-copy.ts`; change `src/server/state-feed.ts`; change `src/server/server.ts`; create `src/shared/api/state-copy.test.ts`; change `src/server/state-feed.test.ts`

**Goal.** A client that lost its connection tells its last revision and gets only what it missed, or the full state when the history is different.

**Steps**
1. In `state-copy.ts`, export `class StateCopy` with `revision: string | null`, `objects: StateObjects`, `follow(): ClientMessage` and `accept(m: ServerMessage): Accepted`. The window and the tests use the same class.
2. `type Accepted = { kind: "applied" } | { kind: "old" } | { kind: "gap" } | { kind: "recovery"; revision: string } | { kind: "present"; revision: string } | { kind: "announce"; text: string }`.
3. `accept` replaces all objects for a full state. For an update whose `from` is the present revision, it applies all changes and then sets `revision`. An `announce` changes neither `objects` nor `revision` (API-26). An update that does not start at the present revision gives `gap` and changes nothing.
4. In `StateFeed`, keep each update message in a list. Add `since(revision: string | null): ServerMessage[]`: for a known revision of the same history it gives the updates after it; for the present revision it gives `[]`; for `null`, a different history or a number that is not in the list it gives the full state.
5. In the connection, answer `follow` with `{type:"revision",revision:<present>,recovery:true}` first. This is the recovery point. Then send the messages of `since`, then subscribe, without an `await` between the three.
6. A new `StateFeed` makes a new `history`. Thus a server that starts again never accepts a revision from before.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-22: a copy without data tells that it has no revision` | `src/shared/api/state-copy.test.ts` | `new StateCopy().follow()` is `{type:"follow",revision:null}`. After a full state with revision `h.4`, it is `h.4`. |
| `API-26: an announcement does not change the revision` | same | Send an update, an `announce` and the next update. `accept` gives `applied`, `announce` with the text, `applied`. |
| `API-22 API-24: a client that comes back gets a recovery point and only the changes` | `src/server/state-feed.test.ts` | Close the connection, change two projects, connect with the last revision. The first message is the recovery point, the updates have the two changes, and the last revision is the recovery point. |
| `API-24: a client that is current gets the recovery point and no objects` | same | Connect with the present revision. After the recovery point, no `state` message arrives until the next change. |
| `API-25: a new history gives a full state for an equal number` | same | Stop the server, put an older copy of the store in place, start it, and make changes until the number is equal. A client with the old revision gets a full state. |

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
- Depends on: M4-S1-T01
- Implements: API-19, API-20, API-21, API-46, API-57
- Read: docs/specs/interfaces/server-interface.md section 4 "Compatibility" and table 1
- Files: create `src/shared/api/version.ts`; create `src/server/hello.ts`; change `src/server/server.ts`; change `src/cli/client.ts`; create `src/server/hello.test.ts`

**Goal.** The client and the server select one API version with `POST /api/hello`, and each later request names it.

**Steps**
1. In `version.ts`, export `const API_VERSIONS: readonly number[] = [1]` with the comment `// API-46: at most two, successive, the newest last`, and `selectVersion(client: number[], server: readonly number[]): Outcome<number, "no_common_version">`, which gives the highest common number.
2. Export `refusedNeeds(needs: string[]): string[]`. It gives each name that is not in `const FUNCTIONS: readonly string[] = []`.
3. In `hello.ts`, answer `POST /api/hello` with the fields of table 1: `version`, `versions`, `product` (`PRODUCT_VERSION` of `src/shared/version.ts`) and `demo: false`. Without a common version, answer with the status `409`, the code `version-not-supported` and `details: { versions }`.
4. Before each other API route except `login.code`, and before the upgrade of each WebSocket, compare `Mindhead-Version` or the parameter `version` with the versions of the server. An absent or different value gives the same `409` answer. The server uses the option `versions` of its start function, with `API_VERSIONS` as the default.
5. A request body can have the field `needs: Text[]`, the mandatory functions of the client. If `refusedNeeds` gives a name, answer with `400`, `parameter-not-valid` and `details: { name: "needs", functions }` before the operation starts. Ignore each other unknown field.
6. In the HTTP client of the CLI (`src/cli/client.ts`; if the name differs, find it with `grep -rln "Mindhead-Client" src/cli`), send `POST /api/hello` before the first call and put `Mindhead-Version` into each later request.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-19: the two select the highest common version` | `src/server/hello.test.ts` | A client with `[1,2]` and `startTestServer({ versions: [2,3] })` select 2, and each later request of the CLI client has `Mindhead-Version: 2`. |
| `API-20: without a common version the server refuses and names its versions` | same | `{"versions":[7]}` gives `409`, `version-not-supported` and `details.versions` `[2,3]`. A `project.add` after it does not reach the controller. |
| `API-57 API-46: the newest version and the one before it operate` | same | `state` with version 3 and with version 2 gives `200`. The same call without the header gives `409`, and the next correct call gives `200`. |
| `API-57: a WebSocket without a version is refused` | same | `/ws/events` without `version` gets the status `409` and no upgrade. |
| `API-46: the product supports at most two successive versions` | same | `API_VERSIONS` has 1 or 2 numbers, and two numbers differ by 1. |
| `API-21: an unknown optional field is ignored and an unknown mandatory function is refused` | same | `project.found` with `{"zz":1}` gives `200`. `project.add` with `{"needs":["zz"]}` gives `400`, and the store has no new project. |

**Acceptance**

```sh
bun test src/server/hello.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One function compares the version for API routes and for WebSockets.
- [ ] `POST /api/login.code` and `POST /login` need no version.

**Common mistakes.** Do not select a default version for a client that sends none.

### M4-S1-T04 Limit body, messages and call rate

- Size: medium
- Depends on: M4-S1-T01
- Implements: API-31, API-32, API-33
- Read: docs/specs/interfaces/server-interface.md section 4 "Terminal connections", last paragraph
- Files: create `src/server/limits.ts`; change `src/server/server.ts`; create `src/server/limits.test.ts`

**Goal.** One client that sends or keeps too much is refused, and all other clients continue.

**Steps**
1. In `limits.ts`, export `BODY_LIMIT_BYTES = 67108864 // API-31`, `MESSAGE_LIMIT_BYTES = 4194304 // API-32`, `BACKLOG_LIMIT_BYTES = 33554432 // API-32`, `CALLS_PER_SECOND = 120 // API-33` and `RATE_WINDOW_MS = 1000 // API-33`.
2. Export `readBody(request: Request, limit: number): Promise<Outcome<Uint8Array, "too_large">>`. It reads the stream in parts, counts the bytes and stops at the first byte above the limit. It does not trust `Content-Length`.
3. Export `class CallRate` with `constructor(clock: Clock)` and `take(client: string): { ok: true } | { ok: false; retryAfterSeconds: number }`. It counts the calls of one client identifier in the last `RATE_WINDOW_MS`.
4. In the call route, use `readBody` with `BODY_LIMIT_BYTES` and answer `413` with `body-too-large`. Before it, use `CallRate` and answer `429` with `rate-limit` and the header `Retry-After` in full seconds, at least 1. Set the maximum body size of `Bun.serve` above 64 MiB, so that this code decides.
5. For each WebSocket, close with the code `1009` when a message is above `MESSAGE_LIMIT_BYTES`. Before each send, close it if its waiting bytes (`getBufferedAmount()`) plus the message are above `BACKLOG_LIMIT_BYTES`.
6. Remove the unused clients of `CallRate` when their window ends, so that its memory has a limit.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-31: a body of 64 MiB starts the operation and one byte more does not` | `src/server/limits.test.ts` | Send a chunked body of exactly 67108864 bytes without a length header to a test handler. It starts. One byte more gives `413` and no start. |
| `API-32: a message above 4 MiB closes only its connection` | same | Two connections. A message of 4194304 bytes leaves the first open. One byte more closes the first, and the second still gets an update. |
| `API-32: a backlog above 32 MiB closes only that connection` | same | A raw socket client completes the upgrade and does not read. The server closes it above the limit. A second client continues. |
| `API-33: call 121 in one second is refused with a time` | same | With the test clock, 120 calls succeed, the next gives `429` with `Retry-After: 1`, and a second client succeeds. After `advance(1000)` the first client succeeds. |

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
- Depends on: M4-S1-T03
- Implements: API-37, API-38, API-39, API-47, API-48
- Read: docs/specs/interfaces/server-interface.md section 4 "Repeat of a change" with table 3; docs/specs/interfaces/data-model.md section 4 "Identity", table 1, row "Operation identifier"
- Files: create `src/shared/api/change-call.ts`; create `src/controller/server-interface/change-operations.ts`; change `src/server/server.ts`; change `src/cli/client.ts`; create `src/shared/api/change-call.test.ts`; create `src/server/change-calls.test.ts`

**Goal.** Each change has one identifier for all its tries. A failure and a result that is not known are different answers.

**Steps**
1. In `change-call.ts`, export `makeOperationId(clock: Clock, ids: IdSource): string`: 12 lower-case hexadecimal digits of `clock.now()`, then 20 random ones. Export `operationTime(id: string): Outcome<number, "bad_form">`.
2. Export `class ChangeCall<T>` with `constructor(id: string, send: (operationId: string) => Promise<Outcome<T>>)` and `run(): Promise<Outcome<T>>`. Each `run` uses the same identifier. After `success` or `failure`, a later `run` returns that result and sends nothing. After `unknown`, it sends again.
3. In `change-operations.ts`, export `OPERATION_KEEP_MS = 2592000000 // API-47`, `OPERATION_FUTURE_MS = 300000 // API-48` and `checkOperationTime(id: string, now: number): Outcome<true, "expired" | "bad_form">`. An identifier of exactly 30 days is refused. An identifier is also refused if it is more than 5 minutes in the future.
4. In the same file, export `deleteOldOperations(...)`. It deletes operation records with a result that are older than `OPERATION_KEEP_MS`. The controller runs it at its start and each 24 hours, through `Clock`. Records without a result stay.
5. In the call route, for each method whose class is not Read: an absent `Mindhead-Operation` header gives `400` with `operation-id-absent`; a failed `checkOperationTime` gives `400` with `operation-id-expired`. The two occur before the recorded-operation check of API-15 to API-17 from M3-S1. Exceptions are `login.code` and `/login`.
6. Map the `Outcome` of a change that started: `failure` to an error with `outcome: "failure"`; `unknown` to the status `500` with `outcome: "not known"`. Record the two in the operation record.
7. In the CLI client, make one `ChangeCall` for each command and let its retry after a lost connection use it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-37: a retry has the same identifier and a new call has a new one` | `src/shared/api/change-call.test.ts` | The first `send` gives `unknown`. A second `run` gets the same identifier. A new `ChangeCall` gets a different one. |
| `API-37: a known result is not sent again` | same | After `failure`, `run` returns it and `send` ran one time. |
| `API-37: the CLI repeats a lost call with the same identifier` | `src/server/change-calls.test.ts` | Cut the connection after `project.update`. The recorded headers of the two tries are equal. The next command has a different one. |
| `API-39: a change without an identifier is refused` | same | `project.update` without the header gives `400`, `operation-id-absent`, and the store is unchanged. |
| `API-38: a refused stop and a stop without an answer are different` | same | `fake-engine` refuses, then hangs. `workspace.stop` gives `outcome` `failure`, then `not known`. |
| `API-47 API-48: a result stays for 30 days and an older identifier is refused` | same | Send a change, set the clock to 29 days later and send it again: the recorded result, one effect. At 31 days: `400`, `operation-id-expired`. |
| `API-48: an identifier from the future is refused` | same | 5 minutes minus 1 second succeeds. 5 minutes plus 1 second is refused. |

**Acceptance**

```sh
bun test src/shared/api/change-call.test.ts src/server/change-calls.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `makeOperationId` is the only place that makes an operation identifier.
- [ ] `deleteOldOperations` keeps each record without a result.

**Common mistakes.** Do not map a timeout to `failure`. Do not make a new identifier in a retry loop.

### M4-S1-T06 Define the error fields and codes

- Size: medium
- Depends on: M4-S1-T03
- Implements: API-53, API-54
- Read: docs/specs/interfaces/server-interface.md section 4 "Errors" with tables 27 and 28
- Files: create `src/shared/api/errors.ts`; create `src/shared/api/released-error-codes.json`; change `src/server/server.ts`; create `src/shared/api/errors.test.ts`; create `src/server/errors.test.ts`

**Goal.** Each refusal of the server has the same fields and one code of the list, and a later release cannot lose a code.

**Steps**
1. In `errors.ts`, export `ERROR_CODES`: an object with one entry for each row of table 28, `{ "<code>": { status: <number>, meaning: "<the text of the column When it applies>" } }`, and `type ErrorCode = keyof typeof ERROR_CODES`.
2. Export the zod schema `apiErrorSchema` and the type `ApiError` with the fields of table 27: `what`, `cause`, `next`, `code`, `outcome`, `request`, `external?`, `details?`.
3. Export `errorFromOutcome(result: failure or unknown of Outcome, words: { what: string; next: string; request: string }): ApiError`. A `reason` that is an `ErrorCode` gives this code. Each other reason gives `internal-error`. `unknown` gives `outcome: "not known"` and, without a better code, `result-not-known`.
4. Replace each literal error code and status of `src/server/` with this table (`grep -rn "status: 4\|status: 5" src/server`). One function `errorAnswer(error: ApiError): Response` takes the status from the table and sets the `outcome` words.
5. An exception in a handler goes to the top handler of the request: log it with the request identifier and answer `internal-error` with the text that the cause is in the log. Do not put the text of the exception into the answer.
6. Write `released-error-codes.json` as a map from code to meaning for all present codes. A person adds the codes of each release to it, and no task removes one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-53: the codes and statuses are those of table 28` | `src/shared/api/errors.test.ts` | Read the rows of table 28 from `docs/specs/interfaces/server-interface.md`. The codes, the statuses and the meanings are equal to `ERROR_CODES`. |
| `API-53: the fields are those of table 27` | same | The names and the optional marks of `apiErrorSchema` are equal to the rows of table 27. |
| `API-54: each released code keeps its meaning` | same | Each entry of `released-error-codes.json` is in `ERROR_CODES` with the same meaning. |
| `API-53: each cause of table 28 gives its code and status` | `src/server/errors.test.ts` | A test handler returns `failure` with each code. The status and the code of the answer are those of the row, and `apiErrorSchema` accepts it. |
| `API-53: two unexpected errors give internal-error without their text` | same | Two handlers throw different errors. Each answer has `internal-error`, a different `request`, and not the text of the error. The log has the two texts. |

**Acceptance**

```sh
bun test src/shared/api/errors.test.ts src/server/errors.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `grep -rn "\"parameter-not-valid\"" src/server` finds no status number adjacent to it.
- [ ] The server has one function that makes an error answer.

**Common mistakes.** Do not turn an unknown `reason` into a success or into an empty `result`.

### M4-S1-T07 Describe state, host, project and workspace methods

- Size: medium
- Depends on: M4-S1-T06
- Implements: API-49
- Read: docs/specs/interfaces/server-interface.md section 4 "Types of the parameters and the results" with tables 15 and 16, and tables 3, 5 to 8 and 17 to 20
- Files: create `src/shared/api/types.ts`; create `src/shared/api/catalog.ts`; create `src/shared/api/methods-workspaces.ts`; create `src/shared/api/catalog.test.ts`

**Goal.** The catalog has its form, all types of tables 15 and 16, and the 47 methods of tables 17 to 20 with checked parameters and results.

**Steps**
1. In `types.ts`, export one zod schema for each row of table 15 with the names `text`, `integer`, `number`, `boolean`, `value`, `id`, `time`, `base64`, `projects` and `skillPick`, and one for each row of table 16, with the name of the row in `camelCase` and the suffix `Schema`, for example `workspaceSchema`. Export the type of each one, for example `Workspace`.
2. The schemas for results accept unknown fields and keep them. The schemas for parameters accept unknown fields and remove them (API-21).
3. In `catalog.ts`, export `type MethodClass = "read" | "record" | "host" | "external" | "delivery"` and `defineMethod({ name, class, continues, params, result, needsWorkspace })`. `continues` is `true` if the column "Result" of tables 5 to 14 says "continues". `needsWorkspace` is `true` if the supervisor gives the data.
4. In `methods-workspaces.ts`, export `WORKSPACE_METHODS`: one `defineMethod` for each row of tables 17, 18, 19 and 20, with the class of tables 5 to 8.
5. Put the limits of the rows into the schemas: for example `limit` of `activity.list` from 1 to 100, `lines` of `agent.read` from 1 to 2000 with the default 80, `maxWorkspaces` from 1 to 100.
6. In `catalog.ts`, export `CATALOG: ReadonlyMap<string, MethodEntry>` from the list of `WORKSPACE_METHODS`, `methodEntry(name: string)`, and the types `ParamsOf<Name>` and `ResultOf<Name>`. A name that is there two times throws a `Bug` at the load.
7. A method without parameters has an empty object schema. A result `null` has `z.null()`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-49: the methods of tables 5 to 8 are in the catalog` | `src/shared/api/catalog.test.ts` | Read tables 5 to 8 of the specification file. Each method is in `CATALOG`, and its class and its `continues` agree with the row. |
| `API-49: each parameter refuses an incorrect type` | same | For each method, make a correct value for each parameter from its schema, then replace each parameter with a value of a different type. The correct one parses, and each other one fails with the name of the parameter. |
| `API-49: the limits of the rows hold` | same | `agent.read` accepts 1 and 2000 lines and refuses 0 and 2001. `host.update` refuses 101 workspaces. `effect.get` without `method` fails. |
| `API-49: an unknown field of parameters is removed` | same | `workspace.stop` with `{ id, zz: 1 }` parses to `{ id }`. |

**Acceptance**

```sh
bun test src/shared/api/catalog.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each type of tables 15 and 16 has one exported schema and no second form in `src/`.
- [ ] `catalog.ts` contains no method of its own, only the form and the map.

**Out of scope.** Tables 21 to 23 (M4-S1-T08) and 24 to 26 (M4-S1-T09). The comparison of each field with the specification (M4-S1-T10).

**Common mistakes.** Do not write a field as optional because a sample has no value. The `?` in the table decides.

### M4-S1-T08 Describe text, file, test and device methods

- Size: medium
- Depends on: M4-S1-T07
- Implements: API-49
- Read: docs/specs/interfaces/server-interface.md section 4, tables 9, 10, 11, 21, 22 and 23
- Files: create `src/shared/api/methods-files.ts`; change `src/shared/api/catalog.ts`; change `src/shared/api/catalog.test.ts`

**Goal.** The catalog has each method of tables 21, 22 and 23.

**Steps**
1. In `methods-files.ts`, export `FILE_METHODS`: one `defineMethod` (from `src/shared/api/catalog.ts`: `{ name, class, continues, params, result, needsWorkspace }`) for each row of tables 21, 22 and 23. The classes come from tables 9, 10 and 11.
2. Use the schemas of `src/shared/api/types.ts`: `queueEntrySchema`, `takenOutSchema`, `deliverySchema`, `terminalInfoSchema`, `changedFileSchema`, `commitSchema`, `checkpointSchema`, `omittedItemSchema`, `noteSchema`, `testRunSchema`, `deviceSchema`. Do not define a type of table 16 again.
3. `force` is optional text, the terminal that the person saw. `effect` is text. `data` is `base64`.
4. `tests.list` gives `testRunSchema` without `cases` and `output`. Use `omit`.
5. Set `needsWorkspace: true` for each method of the class Read of table 10. Set `false` for `tests.get` and `tests.list`, because the controller keeps the test runs.
6. Add `FILE_METHODS` to `CATALOG`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-49: the methods of tables 9 to 11 are in the catalog` | `src/shared/api/catalog.test.ts` | Read the three tables. Each method is in `CATALOG` with its class and its `continues`. |
| `API-49: the rows with a list or an optional object parse` | same | One full and one minimal sample for `queue.delete`, `repo.refresh`, `checkpoint.plan` and `port.open` parse. A sample without a mandatory field fails. |
| `API-49: notes and hunks refuse an incorrect side or field` | same | `note.add` refuses `side: "left"`. `repo.restore` refuses a hunk without `hash`. |

**Acceptance**

```sh
bun test src/shared/api/catalog.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `FILE_METHODS` has the same number of entries as tables 21, 22 and 23 have rows.
- [ ] No type of table 16 has a second definition.

### M4-S1-T09 Describe task, login, skill and schedule methods

- Size: medium
- Depends on: M4-S1-T08
- Implements: API-49
- Read: docs/specs/interfaces/server-interface.md section 4, tables 12, 13, 14, 24, 25 and 26
- Files: create `src/shared/api/methods-tasks.ts`; create `src/shared/api/methods-accounts.ts`; change `src/shared/api/catalog.ts`; change `src/shared/api/catalog.test.ts`

**Goal.** The catalog has each method of the server interface.

**Steps**
1. In `methods-tasks.ts`, export `TASK_METHODS`: one `defineMethod` (from `src/shared/api/catalog.ts`: `{ name, class, continues, params, result, needsWorkspace }`) for each row of table 24, with the classes of table 12.
2. In `methods-accounts.ts`, export `ACCOUNT_METHODS` for each row of tables 25 and 26, with the classes of tables 13 and 14.
3. Use the schemas of `src/shared/api/types.ts`: `crewSchema`, `roomSchema`, `loginSchema`, `providerUsageSchema`, `skillSchema`, `publicSkillSchema`, `skillRepositorySchema`, `skillDecisionSchema`, `scheduleSchema`, `pullRequestSchema`, `removalSchema`.
4. The parameters `value` of `secret.set`, `token` of `login.token` and `git.login`, `key` of `service.put`, `files` of `login.put` and `passphrase` of `backup.create` have the mark `secret: true` in `defineMethod` as `secretParams: string[]`. The call log leaves these names out.
5. `inbox.confirm` and `confirmation.add` take `effect: text`. `orchestrator.issues` takes 1 to 10 numbers.
6. Add the two lists to `CATALOG`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-49: the methods of tables 12 to 14 are in the catalog` | `src/shared/api/catalog.test.ts` | Read the three tables. Each method is in `CATALOG` with its class and its `continues`. |
| `API-49: the limits of the task and schedule rows hold` | same | `orchestrator.issues` refuses 0 and 11 numbers. `usage.bias` refuses `most`. `schedule.put` refuses the action `stop`. |
| `API-49: each secret parameter has its mark` | same | The set of `<method>.<parameter>` with the mark is exactly the list of step 4. |

**Acceptance**

```sh
bun test src/shared/api/catalog.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `CATALOG.size` is the number of rows of tables 17 to 26.
- [ ] No secret parameter is in the call log.

### M4-S1-T10 Compare the catalog with the specification

- Size: medium
- Depends on: M4-S1-T09
- Implements: API-50
- Read: docs/specs/interfaces/server-interface.md section 4 "Types of the parameters and the results"
- Files: create `src/shared/api/describe.ts`; create `scripts/api-description.ts`; change `scripts/build.ts`; create `scripts/api-description.test.ts`

**Goal.** The product build writes a description of all methods for programs, and a test shows that it agrees with tables 15 to 28.

**Steps**
1. In `describe.ts`, export `describeType(schema): string`. It writes a schema in the notation of the tables: `Text`, `Integer`, `Id[]`, `{ name: Text, cause?: Text }[]`, `"a" or "b"`, and the name of a type of tables 15 and 16.
2. Export `describeCatalog(): ApiDescription` with `versions`, `types` (tables 15 and 16), `methods` (name, class, `continues`, `params`, `result`) and `errors` (`ERROR_CODES` of `src/shared/api/errors.ts` and the fields of table 27).
3. In `scripts/api-description.ts`, write `describeCatalog()` as JSON to `dist/mindhead-api.json`. Call it at the end of `scripts/build.ts`.
4. In the test, read the specification file, split the rows of tables 16 to 26, and read each entry in code marks `name: Type` or `name?: Type`.
5. Compare name, optional mark and type of each entry with the description. Before the comparison, remove spaces and write the values of a list with `or` in alphabetical sequence.
6. The rows of `workspace.fromIssue`, `workspace.fromRemoval`, `tests.list`, `schedule.put`, `schedule.next`, `removal.list` and the row of `Schedule` have words in the place of fields. Compare them with one list in the test that names their fields.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-50: the types agree with tables 15 and 16` | `scripts/api-description.test.ts` | Each row has a type with the same fields, and there is no other type. |
| `API-50: the methods agree with tables 17 to 26` | same | Each row has a method with the same parameters and result fields, and there is no other method. |
| `API-50: the errors agree with tables 27 and 28` | same | The codes, statuses and fields are equal. |
| `API-50: the build writes the description` | same | After `scripts/api-description.ts` for a temporary directory, the file parses and has as many methods as `CATALOG`. |

**Acceptance**

```sh
bun test scripts/api-description.test.ts
bun run build && test -s dist/mindhead-api.json && echo there
bun run check
```

Expected: `4 pass`, `0 fail`; `there`; exit code 0.

**Done when**
- [ ] A renamed field in the catalog or in the specification makes this test fail.
- [ ] The list of step 6 has only the seven rows that it names.

**Common mistakes.** If a difference is an error in the specification, write a question. Do not change `docs/specs/`.

### M4-S1-T11 Send each call through the catalog

- Size: medium
- Depends on: M4-S1-T10, M4-S1-T05
- Implements: API-40, API-43, API-44
- Read: docs/specs/interfaces/server-interface.md section 4 "How to read the catalog", tables 5 to 14
- Files: create `src/server/handlers.ts`; change `src/server/server.ts`; create `src/server/handlers.test.ts`

**Goal.** The call route has one path for all methods: catalog, checked parameters, handler, checked result. A method that a later sprint builds is in one list.

**Steps**
1. In `handlers.ts`, export `type Handler<Name> = (params: ParamsOf<Name>, context: CallContext) => Promise<Outcome<ResultOf<Name>>>` and `HANDLERS: Partial<{ [Name in MethodName]: Handler<Name> }>`. `CallContext` has `controller`, `client: string`, `operationId?: string`, `request: string` and `clock`.
2. Move each handler that M3-S1 to M3-S12 made into `HANDLERS` (find them with `grep -rn '"host.add"' src/server`). The parameters come from the schema of `CATALOG`, and a second check in a handler goes away.
3. Add handlers for these methods if the controller function exists and only the handler is absent: `state`, `project.removed`, `removal.list`, `record.delete`, `workspace.blocked`, `workspace.usage`, `workspace.audit`, `agent.read`, `terminal.shell`, `terminal.close`, `project.branches`, `repo.refresh`. `state` gives `StateFeed.present()`.
4. In the same file, export `LATER_METHODS: Record<string, string>` from method to the sprint of `docs/build/roadmap.md` that has its specification, for example `"search": "M4-S10"`. The call route answers one of them with `404` and `method-not-known`.
5. Check the value of each handler with the result schema. A value that does not fit is `internal-error` with a log entry. It is never a changed or empty result.
6. An answer that is cut has the field `cut`, `more` or `leftOut` of its row with `true` (API-43). A `Read` whose source gives no answer returns `unknown` with the cause (API-44).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-40: each method has a handler or a later sprint` | `src/server/handlers.test.ts` | Each name of `CATALOG` is in exactly one of `HANDLERS` and `LATER_METHODS`, and each sprint of the list is in `docs/build/roadmap.md` after M4-S1. |
| `API-40: each handler gives the result of its row` | same | For each name of `HANDLERS`, call it through HTTP with a sample against a controller with stand-in functions. The status is `200` and the result schema accepts it. |
| `API-40: a method of a later sprint is not known` | same | `skill.get` gives `404` and `method-not-known`. |
| `API-43: a cut answer tells it` | same | `agent.read` with 2000 lines of a terminal with 2100 lines gives `cut: true`. With 10 lines of a terminal with 5 it gives `false`. |
| `API-44: a source without an answer gives not known` | same | Break the link. Each method of `HANDLERS` with the class `read` and `needsWorkspace` gives `outcome` `not known` with a cause and has no `result`. |

**Acceptance**

```sh
bun test src/server/handlers.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The tests go through all entries of `HANDLERS`, so that a new handler gets them without a change.
- [ ] A card that adds a handler must remove the name from `LATER_METHODS`, or the first test fails.
- [ ] `src/server/` has no second list of methods.

**Common mistakes.** Do not write an empty handler that returns `[]` for a later method.

### M4-S1-T12 Put each object into the state

- Size: medium
- Depends on: M4-S1-T11
- Implements: API-42
- Read: docs/specs/interfaces/server-interface.md section 4, table 4; docs/specs/interfaces/data-model.md section 4, tables 2 to 7
- Files: create `src/controller/server-interface/state-objects.ts`; change `src/controller/server-interface/state-source.ts`; change `src/server/state-feed.ts`; create `src/controller/server-interface/state-objects.test.ts`

**Goal.** The full state has an object for each row of table 4 that a record or a live value gives, and no large contents.

**Steps**
1. In `state-objects.ts`, export `STATE_READERS: Record<StateKind, (controller) => { id: string }[]>` with one reader for each kind of `STATE_KINDS` in `src/shared/api/state.ts`. `StateSource.read` uses it.
2. Give the kinds `host`, `project`, `workspace`, `queueEntry`, `reviewNote`, `removal`, `device`, `login`, `skill`, `skillDecision`, `skillRepository`, `schedule` and `usage` the fields of their type in table 16, from `src/shared/api/types.ts`. The `Workspace` object has `progress` of a start, `agent` with source and age, and `terminals`.
3. The other kinds have the fields of the record of Data model, without a private value. The kind `secret` has `scope`, `name` and `at`. The kind `badRecord` has kind, identifier and cause.
4. The kind `server` has one object with the identifier `server`: product version, API versions, start time, `demo: false` and `problems: { id, what, cause, next }[]`.
5. A composite key gives the `id` as `JSON.stringify` of its parts, so that two keys never give the same text.
6. A value that is not known is absent or has the text `not known` of its type. It is never `0`, `[]` or `stopped`.
7. `inboxEntry` and `preview` give `[]` until M4-S4 and M4-S9 replace their readers.
8. `agent.ageMs`, the load values and the present time change at each read. Give the time of the source in the object, compute `ageMs` when the message is made, and leave `ageMs` out of the comparison of `StateFeed`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-42: each kind with a record is in the full state` | `src/controller/server-interface/state-objects.test.ts` | Put one record of each kind into the store with the schemas of `src/shared/records/`. The state has one object of each kind except `inboxEntry`, `preview`, `forward` and `model`, with the identifier of the record. |
| `API-42: the state has no contents of files, diffs or conversations` | same | Put a known text into a file, into the output of a test run and into an activity record. `JSON.stringify` of the full state does not contain it. |
| `API-42: an age alone makes no update` | same | Advance the clock by 1 minute without a new signal. The feed sends no update, and a new client gets the larger age. |
| `API-42: no private value is in the state` | same | Store a login, a secret and a provider key with random values. The state contains the names and none of the values. |
| `API-42: a value that is not known is not a fact` | same | Make the container list of an `online` host not known. The host object has `containersKnown: false`, and its workspaces keep their stored state. |

**Acceptance**

```sh
bun test src/controller/server-interface/state-objects.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An idle controller with 60 workspaces sends no update.
- [ ] `STATE_READERS` has an entry for each kind, and the type check fails for a new kind without one.
- [ ] The state source reads no engine and no supervisor.

**Common mistakes.** Do not put a `Secret` into an object and rely on its `toJSON`. Leave the field out.

### M4-S1-T13 Compare the confirmed effect before a deletion

- Size: medium
- Depends on: M4-S1-T11
- Implements: API-45, API-55, API-56
- Read: docs/specs/interfaces/server-interface.md section 4 "Effects and confirmations"
- Files: create `src/controller/server-interface/effects.ts`; change `src/server/handlers.ts`; create `src/controller/server-interface/effects.test.ts`

**Goal.** The controller deletes or replaces only what the person saw, and a loss of work needs a separate confirmation.

**Steps**
1. In `effects.ts`, export `effectId(effect: Omit<Effect, "effect">): string`: the SHA-256 of the JSON text of the items and losses, sorted by kind, identifier and path.
2. Export `readEffect(controller, method: MethodName, params: unknown): Promise<Outcome<Effect>>`. `Effect` is the type of `src/shared/api/types.ts`. Support each method with the parameter `effect`: `workspace.remove`, `workspace.renew`, `workspace.takeover`, `project.remove`, `host.lost`, `removal.delete`, `record.delete` and `checkpoint.restore`. For a method of a later sprint, return `failure("function-not-available", ...)`.
3. For `workspace.remove`, the items are the containers, volumes, notes, queue entries and test runs, and the losses are the omitted items of the snapshot check of M3-S11 and M3-S12. If the workspace does not answer, `failure` of the `Effect` names the cause and the loss is the complete work that the mirror does not have.
4. Export `confirmEffect(controller, method, params: { effect: string; loss?: boolean }): Promise<Outcome<Effect, "effect-changed" | "loss-not-confirmed">>`. It reads the effect again. A different identifier gives `effect-changed` with the present effect in `details`. Losses without `loss: true` give `loss-not-confirmed` and name each loss. An `unknown` read refuses.
5. The controller calls `confirmEffect` immediately before the operation, in the same operation record. Use it in each handler of step 2, and remove a comparison that a handler already has.
6. Add the handler `effect.get`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-45: a changed effect refuses the deletion` | `src/controller/server-interface/effects.test.ts` | Read the effect of a removal. Add an ignored file and a commit to the workspace. `workspace.remove` with the first effect gives `409`, `effect-changed`, and the workspace is there. |
| `API-45: an effect that is not known refuses the deletion` | same | Break the link after `effect.get`. The removal is refused, and no container is removed. |
| `API-55: a loss without a confirmation names each loss` | same | Make the snapshot fail. `workspace.remove` without `loss` gives `loss-not-confirmed`, and `details.losses` has each omitted path. |
| `API-56: a loss confirmation needs the present effect` | same | With `loss: true` and an old effect the call is refused. With the present one it succeeds. |
| `API-45: the same objects in a different sequence have the same identifier` | same | Two lists with the same items in a different sequence give one `effectId`. |

**Acceptance**

```sh
bun test src/controller/server-interface/effects.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each method with the parameter `effect` in `HANDLERS` uses `confirmEffect`. A test goes through the catalog to show this.
- [ ] `effect.get` changes no object.

**Common mistakes.** Do not accept `loss: true` as a replacement for `effect`.

### M4-S1-T14 Keep confirmation requests for a person

- Size: medium
- Depends on: M4-S1-T13
- Implements: API-51, API-52
- Read: docs/specs/interfaces/server-interface.md section 4 "Effects and confirmations", last paragraph; docs/specs/interfaces/data-model.md section 4, table 6, row "Confirmation request"
- Files: create `src/controller/server-interface/confirmations.ts`; change `src/server/handlers.ts`; change `src/controller/server-interface/state-objects.ts`; create `src/controller/server-interface/confirmations.test.ts`

**Goal.** A script leaves an operation for a person, and the controller does it one time after the approval or never.

**Steps**
1. In `confirmations.ts`, export `CONFIRMATION_KEEP_MS = 86400000 // API-52`.
2. Export `addConfirmation(controller, request: { method, params, effect }): Promise<Outcome<{ id: string; expiresAt: number }>>`. It checks the parameters with `CATALOG`, refuses a method of the class Read, compares the effect if the method has one, and stores the request.
3. Export `answerConfirmation(controller, answer: { id, approve, effect, loss?, reason? }): Promise<Outcome<{ approved: boolean; at: number }, "request-ended" | "effect-changed" | "loss-not-confirmed">>`. In one transaction it checks that the request is open and records the decision. Then it does the operation through its handler with the identifier of the request as the operation identifier.
4. A request without an open state gives `request-ended`. Two answers at the same time give one operation.
5. Export `endOldConfirmations(controller, now)`. It ends each request that is 24 hours old and does no operation. The controller runs it at its start and through a `Clock` timer for the next end time.
6. Add the handlers `confirmation.add` and `inbox.confirm`. Change the CLI function of CLI-53 (`grep -rn "CLI-53" src/cli`) if it uses a different way.
7. The state reader of the kind `inboxEntry` gives one object for each open request: `{ id, kind: "confirmation", at, method, params, effect, expiresAt }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-51: an approval does the operation one time` | `src/controller/server-interface/confirmations.test.ts` | Make a request for `workspace.remove`. Send `inbox.confirm` two times at the same time. The removal ran one time, and one answer has `request-ended`. |
| `API-51: a changed workspace refuses the approval` | same | Change the workspace after the request. The approval gives `effect-changed`, and the workspace is there. |
| `API-51: an approval survives a restart` | same | Stop the controller after the decision and before the operation. After the start, the operation occurs one time. |
| `API-51: a refusal does no operation` | same | `approve: false` with a reason records the reason, and no operation starts. |
| `API-52: a request ends after 24 hours` | same | Advance the clock by 24 hours. The entry is not in the state, an approval gives `request-ended`, and no operation occurred. |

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
- Depends on: M4-S1-T02, M4-S1-T04, M4-S1-T12, M4-S1-T14
- Implements: API-41
- Read: docs/specs/interfaces/server-interface.md section 4 "Repeat of a change", last paragraphs; docs/build/conventions.md sections 6.4 and 8
- Files: create `scripts/dev/demo-m4-s1.ts`; change `src/controller/server-interface/state-objects.ts`; create `src/server/progress.test.ts`; create `tests/e2e/state.test.ts`

**Goal.** A long operation answers immediately and shows its progress and its result in the state. One script shows the sprint.

**Steps**
1. For each method of `HANDLERS` with `continues: true`, make sure that the handler returns after the intention is in the store, and that the work goes on in the controller.
2. Show the progress in the object that the operation changes: `workspace.progress` with the steps of the start, `workspace.state` for a stop and a removal, `removal` for the result, `project` for a refresh. A failure puts its cause into `cause` of the object.
3. In the unit test, hold the operation with a stand-in function that waits for a signal of the test. Go through all entries with `continues: true`, so that a later handler gets the test without a change.
4. In the end-to-end test, use `forEachTarget("state", (target) => { ... })` of `src/testing/e2e-target.ts` and a workspace of the harness `scripted`.
5. The demonstration starts `mindhead serve` on a temporary `MINDHEAD_HOME`. Step 1: `POST /api/hello` and print the version. Step 2: open `/ws/events` and print the number of objects of each kind. Step 3: add a project from a local repository and print the update. Step 4: close the connection, rename the project, connect with the last revision, print the recovery point and the one change. Step 5: `project.remove` with an old effect prints `effect-changed`. Step 6: print the number of methods of `dist/mindhead-api.json`.
6. Print `STEP <n> OK: <text>` for each step and `M4-S1 DEMO PASSED` as the last line. Exit with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-41: each long operation answers before its end` | `src/server/progress.test.ts` | For each entry with `continues`, the answer arrives before the signal. After the signal, the state has the result. |
| `API-41: a failure after the answer is in the state` | same | The stand-in fails. The object has the cause, and no object says that the operation succeeded. |
| `API-41: the state shows the steps of a real start` | `tests/e2e/state.test.ts` | Create a workspace. The answer arrives during the shown state `creating`. The updates show at least two steps of `progress`, then `running`. |
| `API-41: the state shows the cause of a real failed start` | same | Use a custom image that does not exist. The object becomes `error` with a cause. |

**Acceptance**

```sh
bun test src/server/progress.test.ts
bun test tests/e2e/state.test.ts
bun scripts/dev/demo-m4-s1.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; six lines `STEP <n> OK` and the last line `M4-S1 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The demonstration leaves no process and no directory.
- [ ] No handler with `continues: true` waits for the end of its work.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| API-40 | Each method of `LATER_METHODS` has a handler, and the list is empty. Each sprint between that builds a method removes its name, or the first test of M4-S1-T11 fails. `token.replace` is the last one. | M6-S8b |
| API-43 | `file.list` of a directory with 5001 files tells that items are absent. | M4-S13 |
| API-42 | The kind `inboxEntry` has each entry of table 2 of Navigation. | M4-S13 |
| API-42 | The kind `preview` has the address and the condition of each preview. | M4-S13 |
| API-42 | The kind `model` has the facts about models. | M5-S7 |
| API-42 | The kinds `forward` and `device` have their live condition. | M6-S8b |
| API-45 | `task.drop`, `orchestrator.reset` and `orchestrator.remove` use `confirmEffect`. | M5-S4 |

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
