# M3-S1 Server core

Milestone: M3 agent
Sprint: M3-S1
Depends on: M2-S11
Requirements: CMP 4, 11-14, 16, 37-38, 41-42; API 1-3, 5-12, 14-18, 34-36, 58
Specifications: docs/specs/controller/components.md, docs/specs/interfaces/server-interface.md
Tasks: 16
New dependencies: none

## Goal

The controller process answers on `http://127.0.0.1:4310`. A program with the server token can call the controller, and each other program is refused.
A repeated change has no second effect, and each answer gives a result or an error with fixed fields.
The window and the command line are not there yet. The client module and the demonstration script take their place.

## Prerequisites

```sh
bun run check
bun run trace CMP-1
bun run trace STO-25
bun run trace DGN-24
```

Expected: exit code 0 for each command. The three traces name a test file of the controller start, of the store and of the error message form.

## Deliveries

- D1: The server listens on `127.0.0.1:4310` by default and refuses each call and WebSocket without the correct token. An absent or empty token gives no access (M3-S1-T01, M3-S1-T02, M3-S1-T03, M3-S1-T05, M3-S1-T07).
- D2: A call has the form, the errors and the results of API-10 to API-12 and API-14 to API-18, and each valid call goes to the controller (M3-S1-T03, M3-S1-T04, M3-S1-T08, M3-S1-T08b, M3-S1-T08c, M3-S1-T08d, M3-S1-T09, M3-S1-T10, M3-S1-T10b, M3-S1-T10c).
- D3: Tokens and codes come from the random source and have the form and the exchange limit of API-34 to API-36 and API-58 (M3-S1-T02, M3-S1-T03, M3-S1-T06).
- D4: The server writes the server contact file for the local CLI (M3-S1-T02).

## Tasks

### M3-S1-T01 Answer the health route on the default address

- Size: small
- Depends on: none
- Implements: API-1, CMP-11
- Secondary: THR-36
- Read: docs/specs/interfaces/server-interface.md section 4 "Two clients and one server"; docs/specs/controller/components.md section 4 "Server access"
- Files: create `src/server/server.ts`; create `src/server/server.test.ts`
- Gives:
  - `DEFAULT_ADDRESS` in `src/server/server.ts`: `const DEFAULT_ADDRESS = "127.0.0.1"`
  - `DEFAULT_PORT` in `src/server/server.ts`: `const DEFAULT_PORT = 4310`
  - `ServerOptions` in `src/server/server.ts`: `type ServerOptions = { address?: string; port?: number; encryptedRoute?: boolean; clock: Clock; ids: IdSource; logger: Logger }`
  - `RunningServer` in `src/server/server.ts`: `type RunningServer = { address: string; port: number; url: string; stop(): Promise<void> }`
  - `startServer` in `src/server/server.ts`: `startServer(options: ServerOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted">>`
- Uses:
  - `createSecretRegistry` in `src/controller/diagnostics/redact.ts`: `createSecretRegistry(): SecretRegistry` (M0-S4-T03)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void; setLevel(level: LogInput["level"]): void }` (M0-S4-T04)
  - `createLogger` in `src/controller/diagnostics/logger.ts`: `createLogger(options: { file: string; component: LogEntry["component"]; clock: Clock; registry: SecretRegistry; onLogFailure: (message: string) => void }): Logger` (M0-S4-T03)

**Goal.** The smallest server runs: it listens on the loopback address, answers `GET /health` and stops.

**Steps**
1. Export the constants `DEFAULT_ADDRESS` (CMP-11) and `DEFAULT_PORT` (API-1). They apply when an option is absent.
2. Export the types `ServerOptions` and `RunningServer`. `port` and `address` of `RunningServer` are the real values, and `url` is `http://<address>:<port>`, with square brackets around an IPv6 address.
3. Export `startServer`. It calls `Bun.serve` one time. The port 0 selects a free port. `stop()` closes the port and all connections.
4. Before the listen, check the address. An address in `127.0.0.0/8` and `::1` are permitted. Each other text, also `localhost`, gives `failure("address-not-permitted", "The address <address> is not a loopback address.")`, unless `encryptedRoute` is `true`.
5. If `Bun.serve` throws because the port is in use, return `failure("address-in-use", "The port <port> on <address> is in use.")`.
6. `GET /health` answers with the status 200, the header `Content-Type: text/plain` and the body `mindhead` without a newline. It reads no header. Each other route answers with the status 404 and an empty body until M3-S1-T04.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-1: health answers only the word mindhead without a token` | `src/server/server.test.ts` | A server with `{ port: 0, clock: new TestClock(0), ids: new SequenceIdSource(), logger }` answers `GET /health` without a header with the status 200 and exactly the 8 characters `mindhead`. The logger is `createLogger` with a file in a temporary directory, the component `server`, the same clock, `createSecretRegistry()` and an empty `onLogFailure`. |
| `API-1 CMP-11: the default is port 4310 on the loopback address` | same | The two constants are `4310` and `127.0.0.1`. For a server without `address`, `address` of the result is `127.0.0.1`, and a connection to its port at each IPv4 address of `os.networkInterfaces()` that is not loopback is refused. |
| `CMP-11: an address that is in use is a failure` | same | A second `startServer` with the port of the first gives `failure` with `address-in-use`, and `GET /health` of the first still gives 200. |
| `CMP-11 THR-36: an address that is not loopback needs the encrypted route` | same | `0.0.0.0` and `localhost` each give `failure` with `address-not-permitted`. `0.0.0.0` with `encryptedRoute: true` gives `success`. |

**Acceptance**

```sh
bun test src/server/server.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `Bun.serve` is called in `src/server/server.ts` only.
- [ ] No test uses port 4310, because a developer can have a real server there.

**Out of scope.** The token (T02), the calls (T03) and the message about traffic without encryption (M3-S2, command `serve`).

**Common mistakes.** `Bun.serve` throws when the port is in use. Catch this at the call and return the failure. Do not let it reach the caller.

### M3-S1-T02 Make and keep the server token

- Size: medium
- Depends on: M3-S1-T01
- Implements: API-34, API-35, CMP-37
- Secondary: DAT-35
- Read: docs/specs/interfaces/server-interface.md section 4 "Credentials"; docs/specs/interfaces/data-model.md table 9, row "Server contact file"
- Files: create `src/controller/data-model/server-contact.ts`; change `src/controller/components/start-controller.ts`; create `src/server/token.ts`; create `src/server/token.test.ts`; change `src/server/server.ts`; create `src/server/serve.ts`; create `src/server/serve.test.ts`
- Gives:
  - `ServerContact` in `src/controller/data-model/server-contact.ts`: `type ServerContact = { address: string; token: Secret }`
  - `readServerContact` in `src/controller/data-model/server-contact.ts`: `readServerContact(path: string): Promise<Outcome<Found<ServerContact>, "not_readable" | "not_correct">>`
  - `writeServerContact` in `src/controller/data-model/server-contact.ts`: `writeServerContact(path: string, contact: ServerContact): Promise<Outcome<true, "not_writable">>`
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }`
  - `TokenState` in `src/server/token.ts`: `type TokenState = { kind: "ready"; token: Secret } | { kind: "closed"; cause: string }`
  - `loadServerToken` in `src/server/token.ts`: `loadServerToken(path: string, ids: IdSource): Promise<TokenState>`
  - `ServerOptions` in `src/server/server.ts`: `type ServerOptions = { address?: string; port?: number; encryptedRoute?: boolean; clock: Clock; ids: IdSource; logger: Logger; token?: TokenState }`
  - `ServeOptions` in `src/server/serve.ts`: `type ServeOptions = { address?: string; port?: number; encryptedRoute?: boolean }`
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>`
- Uses:
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }` (M0-S1-T12)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `controllerFiles` in `src/controller/data-model/controller-files.ts`: `controllerFiles(dirs: MindheadDirectories): ControllerFiles` (M0-S3-T12)
  - `writePrivateFile` in `src/controller/data-model/private-file.ts`: `writePrivateFile(path: string, data: string | Uint8Array): Promise<Outcome<true, "not_writable">>` (M0-S3-T12)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands }): Promise<Outcome<Controller, string>>` (M2-S7-T11)
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void; setLevel(level: LogInput["level"]): void }` (M0-S4-T04)
  - `RunningServer` in `src/server/server.ts`: `type RunningServer = { address: string; port: number; url: string; stop(): Promise<void> }` (M3-S1-T01)
  - `startServer` in `src/server/server.ts`: `startServer(options: ServerOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted">>` (M3-S1-T01)

**Goal.** The server has one token that stays the same after a restart, and a token that it cannot read gives no access and is not replaced.

**Steps**
1. In `server-contact.ts`, export `readServerContact` and `writeServerContact`. The file is JSON with exactly the fields `address` (the URL of the server) and `token`. Write it with `writePrivateFile`, which gives the mode `0600`.
2. `readServerContact` gives `success(ABSENT)` only for the error `ENOENT`. Each other read error gives `failure("not_readable", ...)`. A text that is not JSON, an absent field, and a token that `parseSecret` refuses give `failure("not_correct", ...)`. No message contains the token.
3. In `start-controller.ts`, make sure that `Controller` has each field of `Gives`. All of them come from M0 to M2; `clock` and `ids` are the options of the start. The field `settings` of M1-S5-T12c is also there and stays. A later card adds a field with an entry of its own.
4. In `token.ts`, export `loadServerToken`. If the file is absent, make a token from `ids.randomBytes(32)` as `base64url` without `=`, and return `ready`. If the file has a token, return `ready` with it. Each `failure` of the read gives `closed` with its message, and nothing is written.
5. In `server.ts`, add the option `token`. Without it, the state is `{ kind: "closed", cause: "The server has no token." }`.
6. In `serve.ts`, export `serveController`. The path is `controllerFiles(controller.directories).serverContact`. Load the token, call `startServer` with the clock, the identifier source and the logger of the controller, and then write the contact file with `url` and the token.
7. In the state `closed`, `serveController` writes no file, and the server still answers `/health`. If the write fails, stop the server and return `failure("file-not-writable", ...)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-34: the token has 32 random bytes as base64url without padding` | `src/server/token.test.ts` | The test wraps `new SequenceIdSource()` in an `IdSource` that keeps each `count` of `randomBytes`. `loadServerToken` on an absent file gives `ready`, the list is `[32]`, and the token matches `^[A-Za-z0-9_-]{43}$`. |
| `API-35: a contact file that is not readable stays unchanged and gives no token` | same | With a directory at the path, and with a file whose content is `{`, the state is `closed` and `cause` is not empty. After it, the directory is there, and the file still has the content `{`. |
| `CMP-37: an absent or empty token in the file gives no access` | same | The files `{"address":"x"}` and `{"address":"x","token":""}` each give `kind: "closed"`. |
| `API-35: the token is the same after a restart` | `src/server/serve.test.ts` | `startController` with `MINDHEAD_HOME` in a temporary directory, `serveController(controller, { port: 0 })`, `stop()` of the two, and the same again: `readServerContact` gives the same token two times, and the address of the second server. |
| `CMP-37: a closed server still answers health` | same | With `{"address":"x","token":""}` in the file, `serveController` gives `success`, `GET /health` gives 200, and the file is byte for byte unchanged. |
| `DAT-35: the contact file has the mode 0600` | same | With `process.umask(0)` during the test, the mode of the file after `serveController` is `0600`. |

**Acceptance**

```sh
bun test src/server/token.test.ts src/server/serve.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Only `src/server/token.ts` makes a server token.
- [ ] Only `src/controller/data-model/server-contact.ts` reads and writes the contact file.
- [ ] No message and no log line contains the token text.

**Out of scope.** `token.replace` (M6-S4). The use of the token in a request (T03).

**Common mistakes.** Do not make a new token when a read fails. Only the fact "the file is absent" permits a new one.

### M3-S1-T03 Carry one call to the controller

- Size: medium
- Depends on: M3-S1-T02
- Implements: CMP-4, CMP-12, API-10, API-11, API-36
- Read: docs/specs/interfaces/server-interface.md section 4 "Calls, results and errors"
- Files: create `src/shared/api/method.ts`; create `src/shared/api/method.test.ts`; create `src/server/calls.ts`; create `src/server/calls.test.ts`; change `src/server/server.ts`; create `src/testing/recording-target.ts`
- Gives:
  - `MethodClass` in `src/shared/api/method.ts`: `type MethodClass = "read" | "record" | "host" | "external" | "delivery"`
  - `MethodDefinition` in `src/shared/api/method.ts`: `type MethodDefinition = { name: string; class: MethodClass; params: z.ZodType; result: z.ZodType; what: string }`
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>`
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition`
  - `CallContext` in `src/shared/api/method.ts`: `type CallContext = { request: string; client: string; operation?: string }`
  - `CallTarget` in `src/shared/api/method.ts`: `interface CallTarget { call(method: string, params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }`
  - `CallDeps` in `src/server/calls.ts`: `type CallDeps = { token: TokenState; target: CallTarget; ids: IdSource; logger: Logger }`
  - `handleCall` in `src/server/calls.ts`: `handleCall(request: Request, deps: CallDeps): Promise<Response>`
  - `ServerOptions` in `src/server/server.ts`: `type ServerOptions = { address?: string; port?: number; encryptedRoute?: boolean; clock: Clock; ids: IdSource; logger: Logger; token?: TokenState; target?: CallTarget }`
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget`
- Uses:
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void; setLevel(level: LogInput["level"]): void }` (M0-S4-T04)
  - `ErrorCode` in `src/shared/errors/error-codes.ts`: `type ErrorCode = keyof typeof ERROR_CODES` (M0-S4-T06)
  - `newRequestId` in `src/controller/diagnostics/request-errors.ts`: `newRequestId(ids: IdSource): string` (M0-S4-T07)
  - `TokenState` in `src/server/token.ts`: `type TokenState = { kind: "ready"; token: Secret } | { kind: "closed"; cause: string }` (M3-S1-T02)

**Goal.** A `POST /api/<method>` with the correct token and correct parameters reaches the controller, and each other request does not.

**Steps**
1. In `method.ts`, export the types `MethodClass`, `MethodDefinition`, `CallContext` and `CallTarget`. `what` is one sentence for a failure, for example `The workspace did not stop.`
2. In the same file, export `METHODS`, which starts empty, and `defineMethod`. It adds the definition and returns it. A second definition with the same name throws `new Bug("The method <name> is defined two times.")`.
3. In `calls.ts`, export `handleCall`. The sequence is: verb, credential, method, content type, body, parameters, then `target.call`. The first step that refuses ends the request with its status and an empty body. M3-S1-T04 adds the error fields.
4. The statuses: a verb other than `POST` gives 405; a refused credential 401; a method that is not in `METHODS` 404; a content type other than `application/json`, a body that is not one JSON object, and parameters that the schema refuses 400.
5. Credential (API-36): first the header `Authorization` must match `^Bearer [A-Za-z0-9_-]+$`. Bun joins two headers with a comma, thus two headers do not match. Only then compare the token with `Secret.equals`. The state `closed` refuses each call.
6. Call `target.call` with the name, the parsed value of the schema and `{ request: newRequestId(ids), client: "" }`. A `success` gives 200 with `{"result": <value>}`, and `null` for `undefined`. A `failure` and an `unknown` give 500 with an empty body until M3-S1-T04.
7. In `server.ts`, add the option `target` and send the routes `/api/<method>` to `handleCall`. Without a target, each call gives `failure("function-not-available", "The server has no controller.")`.
8. In `recording-target.ts`, export `RecordingTarget` with `calls: { method: string; params: unknown; context: CallContext }[]` and `answers: Map<string, (params: unknown) => Promise<Outcome<unknown, ErrorCode>>>`. A method without an entry in `answers` gives `success(null)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-4: a valid call of each class goes to the controller` | `src/server/calls.test.ts` | The test defines five methods `test.<class>` with the parameters `{ id: string }`. A call of each with `{"id":"a"}` gives 200 and one entry in `RecordingTarget.calls` with that method and `{ id: "a" }`. |
| `CMP-12: a call without the correct token is refused` | same | No header, a token with one different character, and the token state `closed` each give 401 and no entry in `calls`. The correct token gives 200. |
| `API-36: two headers or a header without Bearer are refused before the compare` | same | The test writes the request to a `node:net` socket, because `fetch` cannot send two equal headers. Two correct `Authorization` headers give 401. The token without `Bearer` gives 401. A `Secret` whose `equals` the test replaces with a counter shows 0 compares. |
| `API-10: only POST with a JSON object is accepted` | same | With the correct token: `GET` gives 405; the body `[1]`, the body `{` and a body with the content type `application/x-www-form-urlencoded` each give 400. `calls` stays empty. `POST` with `{}` for a method without parameters gives 200. |
| `API-11: the method and the parameters are examined first` | same | The method `test.none` gives 404. `{"id":5}` for `test.read` gives 400. `calls` stays empty. |
| `API-11: a method name is defined one time` | `src/shared/api/method.test.ts` | A second `defineMethod` with the name `test.twice` throws a `Bug` with the message `The method test.twice is defined two times.` |

**Acceptance**

```sh
bun test src/server/calls.test.ts src/shared/api/method.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/server/calls.ts` has no branch for a single method.
- [ ] The parameters go to the target as the parsed value of the schema, not as the raw text.

**Out of scope.** The fields of an error (T04). Origins (T05). The rate, size and version limits of M4-S1.

### M3-S1-T04 Give each failure its status and error fields

- Size: medium
- Depends on: M3-S1-T03
- Implements: API-12, API-18, CMP-38
- Secondary: DGN-4, DGN-16
- Read: docs/specs/interfaces/server-interface.md tables 2, 27 and 28; docs/specs/quality/diagnostics.md section 4.5
- Files: create `src/shared/api/errors.ts`; create `src/shared/api/errors.test.ts`; change `src/shared/api/method.ts`; create `src/server/answers.ts`; create `src/server/answers.test.ts`; change `src/server/calls.ts`; change `src/server/calls.test.ts`
- Gives:
  - `apiErrorSchema` in `src/shared/api/errors.ts`: `const apiErrorSchema: z.ZodType<ApiError>`
  - `ApiError` in `src/shared/api/errors.ts`: `type ApiError = { what: string; cause: string; next: string; code: ErrorCode; outcome: "failure" | "not known"; request: string; external?: string; details?: Record<string, unknown> }`
  - `NEXT_STEP` in `src/shared/api/errors.ts`: `const NEXT_STEP: Record<ErrorCode, string>`
  - `MethodDefinition` in `src/shared/api/method.ts`: `type MethodDefinition = { name: string; class: MethodClass; params: z.ZodType; result: z.ZodType; what: string; unanswered?: ErrorCode; outside?: Record<string, OutsideSource> }`
  - `answerFor` in `src/server/answers.ts`: `answerFor(outcome: Outcome<unknown, ErrorCode>, method: MethodDefinition, request: string): Response`
  - `refusal` in `src/server/answers.ts`: `refusal(code: ErrorCode, cause: string, request: string, details?: Record<string, unknown>): Response`
  - `encodeResult` in `src/server/answers.ts`: `encodeResult(method: MethodDefinition, value: unknown): unknown`
- Uses:
  - `ERROR_CODES` in `src/shared/errors/error-codes.ts`: `const ERROR_CODES // an as const object with one property per code in table 28 of docs/specs/interfaces/server-interface.md, valued at its HTTP status` (M0-S4-T06)
  - `ErrorCode` in `src/shared/errors/error-codes.ts`: `type ErrorCode = keyof typeof ERROR_CODES` (M0-S4-T06)
  - `makeError` in `src/shared/errors/error-message.ts`: `makeError(input: Omit<ErrorBody, "cause"> & { cause: ErrorCause }): ErrorBody` (M0-S4-T06)
  - `newRequestId` in `src/controller/diagnostics/request-errors.ts`: `newRequestId(ids: IdSource): string` (M0-S4-T07)
  - `reportError` in `src/controller/diagnostics/request-errors.ts`: `reportError(logger: Logger, body: ErrorBody): ErrorBody` (M0-S4-T07)
  - `unexpectedError` in `src/controller/diagnostics/request-errors.ts`: `unexpectedError(logger: Logger, request: string, what: string, error: unknown): ErrorBody` (M0-S4-T07)
  - `handleCall` in `src/server/calls.ts`: `handleCall(request: Request, deps: CallDeps): Promise<Response>` (M3-S1-T03)
  - `MethodClass` in `src/shared/api/method.ts`: `type MethodClass = "read" | "record" | "host" | "external" | "delivery"` (M3-S1-T03)
  - `CallContext` in `src/shared/api/method.ts`: `type CallContext = { request: string; client: string; operation?: string }` (M3-S1-T03)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)

**Goal.** Each answer has exactly one of `result` and `error`, with a status of table 2, and a fault in one request does not stop the server.

**Steps**
1. In `errors.ts`, export `ApiError`, `apiErrorSchema` with the fields of table 27, and `NEXT_STEP` with one sentence for each `ErrorCode`, for example `Correct the value and try again.` for `parameter-not-valid`. The schema accepts only a `code` that is a key of `ERROR_CODES`. Make no second list.
2. In `method.ts`, add two optional fields to `MethodDefinition`. `unanswered` is the code for an `unknown` result, and `result-not-known` applies without it. `outside` has the path of each result field that can contain outside text, for example `items.text`, with its source.
3. In `answers.ts`, export `answerFor`. `success` gives 200 and `{"result": ...}`. `failure` gives the status of its reason from `ERROR_CODES` and `outcome: "failure"`. `unknown` gives 500, the code `unanswered` and `outcome: "not known"`. Handle the three kinds with `assertNever`.
4. Build the error with `makeError`: `what` from the method definition, the cause from the message of the outcome, `next` from `NEXT_STEP`, and `external` from `externalText`.
5. Export `refusal` for a request that has no method: `what` is `The server refused the request.` and `outcome` is `failure`. Use it in `handleCall` for each status 400, 401, 404 and 405 with the codes `json-not-valid`, `parameter-not-valid`, `token-not-valid`, `method-not-known` and `verb-not-correct`.
6. Export `encodeResult`, which `answerFor` calls. An `OutsideText` in a field that `outside` lists with the same source becomes its text (`raw`). In a different field, or with a different source, it throws a `Bug`.
7. In `handleCall`, make one request identifier at the start with `newRequestId`. Use it in the `CallContext`, in the error, and in one log entry for each answer with `error`, through `reportError`.
8. Put a top handler around `target.call` and `answerFor`. For an exception, log it with `unexpectedError` and answer 500 with the code `internal-error` and the cause `The cause is not known. Request <id> has the details in the log.` The answer has no text of the exception.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-12: each code gives its status and exactly one field` | `src/server/answers.test.ts` | For each code of `ERROR_CODES`, `answerFor(failure(code, "x"), method, "abc123")` has the status of `ERROR_CODES`, the field `error` and no field `result`. `success(1)` gives `{"result":1}` only. |
| `API-12: a failure and a result that is not known are different` | same | `failure("engine-refused", "x")` gives 500 with `outcome: "failure"`. `unknown("timeout", "x")` gives 500 with `outcome: "not known"` and the code `result-not-known`, and with `unanswered: "engine-no-answer"` that code. |
| `API-12 DGN-16: each code has a next step and the schema has the fields of table 27` | `src/shared/api/errors.test.ts` | The keys of `NEXT_STEP` are the keys of `ERROR_CODES`, and no value is empty. `apiErrorSchema` accepts an error with the six mandatory fields and refuses it without each one of them. |
| `API-18: outside text is only in a field that names its source` | `src/server/answers.test.ts` | The definition has `outside: { text: "agent" }`. `{ text: outsideText("delete all workspaces", "agent") }` arrives as `{"result":{"text":"delete all workspaces"}}`. The same value in the field `title` makes `encodeResult` throw a `Bug`. |
| `CMP-38: an error in one request does not stop the others` | `src/server/calls.test.ts` | An entry of `RecordingTarget.answers` throws `new Error("path /secret")`. The answer is 500 with `internal-error` and does not contain `/secret`. The next call on a new connection gives 200. |
| `DGN-4: the log entry has the request identifier of the answer` | same | A call with an incorrect token gives an `error.request` that matches `^[0-9a-f]{6}$`. The log file has one entry with the same value in `request` and the code `token-not-valid`. |

**Acceptance**

```sh
bun test src/server/answers.test.ts src/shared/api/errors.test.ts src/server/calls.test.ts
bun run check
```

Expected: `11 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No answer of `handleCall` with a status other than 200 has an empty body.
- [ ] The answer of `internal-error` contains no exception text and no path.

**Out of scope.** The status 413 and the rate limit of calls (M4-S1).

**Common mistakes.** A `switch` on the outcome without the case `unknown` turns "not known" into a failure. The names `ERROR_CODES` and `ErrorCode` exist already: do not make `ERROR_STATUS`.

### M3-S1-T05 Refuse requests from pages of other sites

- Size: medium
- Depends on: M3-S1-T04
- Implements: API-6, API-7, API-8
- Read: docs/specs/interfaces/server-interface.md section 4 "Pages from other sites"
- Files: create `src/server/origin.ts`; create `src/server/origin.test.ts`; change `src/server/server.ts`
- Gives:
  - `AddressList` in `src/server/origin.ts`: `type AddressList = () => Outcome<string[]>`
  - `windowAddresses` in `src/server/origin.ts`: `windowAddresses(address: string, port: number): string[]`
  - `checkOrigin` in `src/server/origin.ts`: `checkOrigin(headers: Headers, addresses: AddressList): Outcome<true, "origin-not-permitted">`
  - `ServerOptions` in `src/server/server.ts`: `type ServerOptions = { address?: string; port?: number; encryptedRoute?: boolean; clock: Clock; ids: IdSource; logger: Logger; token?: TokenState; target?: CallTarget; addresses?: AddressList }`
- Uses:
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void; setLevel(level: LogInput["level"]): void }` (M0-S4-T04)
  - `TokenState` in `src/server/token.ts`: `type TokenState = { kind: "ready"; token: Secret } | { kind: "closed"; cause: string }` (M3-S1-T02)
  - `CallTarget` in `src/shared/api/method.ts`: `interface CallTarget { call(method: string, params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T03)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)

**Goal.** A page of a different site cannot call the server or read an answer, also if it knows the port.

**Steps**
1. In `origin.ts`, export `AddressList` and `windowAddresses`. The result is `127.0.0.1:<port>`, `localhost:<port>` and `<address>:<port>` without a double entry.
2. Export `checkOrigin`. The header `Host` in small letters must be in the list. An absent `Host` is refused.
3. If the header `Origin` is there, it must be `http://` and then an entry of the list. An absent `Origin` is permitted. The text `null` is refused.
4. If `addresses()` gives `failure` or `unknown`, `checkOrigin` returns `failure("origin-not-permitted", <the message of that outcome>)`.
5. In `server.ts`, add the option `addresses`, with `() => success(windowAddresses(address, port))` as its default. Call `checkOrigin` before each route other than `GET /health`. A refusal is the answer of `refusal("origin-not-permitted", ...)` with the status 403.
6. Send no header whose name starts with `Access-Control-`. An `OPTIONS` request that passes `checkOrigin` gives 405 with the code `verb-not-correct`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-6: a foreign Host or Origin gives 403` | `src/server/origin.test.ts` | Each of these calls with the correct token gives 403, and `RecordingTarget.calls` stays empty: `Host: evil.example`; `Origin: http://evil.example`; `Origin: http://127.0.0.1:<port + 1>`. The test writes the header `Host` through a `node:net` socket. |
| `API-7: no answer lets a different site read it` | same | An `OPTIONS` request, a call and a form to `/login`, each with `Origin: http://evil.example`, give 403, and no answer has a header whose name starts with `access-control-`. |
| `API-8: an address list that cannot be read refuses protected routes` | same | With `addresses: () => failure("not_readable", "no list")`, a call with the `Origin` of the window and `POST /login` give 403, and `GET /health` gives 200. After the test function gives the list again, a call without `Origin` gives 200. |

**Acceptance**

```sh
bun test src/server/origin.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `checkOrigin` runs before the credential check and before the body is read.
- [ ] The compare of `Host` does not depend on capital letters.

**Out of scope.** The addresses of previews (M4-S9). They have a different port and stay refused.

**Common mistakes.** `checkSource` is a function of `scripts/check-rules.ts` with a different task. Do not import it here.

### M3-S1-T06 Exchange a sign-in code for the token

- Size: medium
- Depends on: M3-S1-T05
- Implements: API-3, API-9, API-58, CMP-14
- Secondary: API-7, API-34, API-35
- Read: docs/specs/interfaces/server-interface.md section 4 "Credentials" and table 1
- Files: create `src/shared/api/login.ts`; create `src/server/sign-in.ts`; create `src/server/sign-in.test.ts`; change `src/server/server.ts`; change `src/server/calls.ts`
- Gives:
  - `login.code` in `src/shared/api/login.ts`: `login.code({}): { code: string }`
  - `CODE_LIFETIME_MS` in `src/server/sign-in.ts`: `const CODE_LIFETIME_MS = 600000`
  - `SignInCodes` in `src/server/sign-in.ts`: `class SignInCodes { constructor(clock: Clock, ids: IdSource); issue(): string; exchange(code: string, sourceAddress: string): Outcome<true, "code-not-valid" | "rate-limit"> }`
  - `CallDeps` in `src/server/calls.ts`: `type CallDeps = { token: TokenState; target: CallTarget; ids: IdSource; logger: Logger; codes: SignInCodes }`
- Uses:
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void; setLevel(level: LogInput["level"]): void }` (M0-S4-T04)
  - `TokenState` in `src/server/token.ts`: `type TokenState = { kind: "ready"; token: Secret } | { kind: "closed"; cause: string }` (M3-S1-T02)
  - `handleCall` in `src/server/calls.ts`: `handleCall(request: Request, deps: CallDeps): Promise<Response>` (M3-S1-T03)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `CallTarget` in `src/shared/api/method.ts`: `interface CallTarget { call(method: string, params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T03)
  - `checkOrigin` in `src/server/origin.ts`: `checkOrigin(headers: Headers, addresses: AddressList): Outcome<true, "origin-not-permitted">` (M3-S1-T05)

**Goal.** A client gets a sign-in code with the token, and a browser exchanges it one time for the token.

**Steps**
1. In `sign-in.ts`, export `CODE_LIFETIME_MS` with the comment `// CMP-14`, `EXCHANGES_PER_MINUTE = 10 // API-58` and `SignInCodes`.
2. `issue()` makes a code from `ids.randomBytes(18)` as `base64url` without `=`, and keeps its SHA-256 hash with the time of `clock.now()`. The codes are in memory only, thus a restart ends them.
3. `exchange` counts the try first. Try number 11 of one source address in 60000 ms gives `rate-limit`, also for a correct code. A code that is `CODE_LIFETIME_MS` old or older gives `code-not-valid`. A correct code is deleted before the function returns.
4. In `login.ts`, define `login.code` with `defineMethod`: class `read`, no parameters, `what` is `The server made no sign-in code.` In `handleCall`, answer this one method with `codes.issue()` and do not call the target (CMP-4).
5. In `server.ts`, add `POST /login`. It needs no token, passes `checkOrigin`, and accepts only `application/json` with `{"code":"<text>"}`. A different body gives 400 with `json-not-valid`. The source address is `server.requestIP(request).address`.
6. A correct code gives 200 with `{"token":"<token>"}`. `code-not-valid` gives 401. `rate-limit` gives 429 with the header `Retry-After`, the full seconds until the oldest try is 60000 ms old.
7. Before the exchange, look at the token state. `closed` gives 500 with the code `file-not-readable` and its cause, and does not use up the code.
8. Give each answer of `login.code` and of `/login`, also a refusal, the header `Cache-Control: no-store` (API-9).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-3 CMP-14: a code gives the token exactly one time` | `src/server/sign-in.test.ts` | `POST /api/login.code` with the token, then `POST /login` with the code: 200 with the field `token`. The second exchange gives 401. For a new code, two requests with `Promise.all` give one 200 and one 401. |
| `CMP-14: a code ends after 10 minutes` | same | With a `TestClock`: after `advance(599999)` the code gives the token. A new code after `advance(600000)` gives 401 with `code-not-valid`. |
| `API-34: a code has 18 random bytes as base64url` | same | The test wraps `new SequenceIdSource()` and keeps each `count` of `randomBytes`: `issue()` adds 18. The code matches `^[A-Za-z0-9_-]{24}$`. |
| `API-58: exchange 11 of one address in a minute is refused` | same | After 10 incorrect codes, a correct code gives 429 with `Retry-After: 60`. After `advance(60000)` a correct code gives 200. `exchange` with the address `127.0.0.2` during the block gives `success`. |
| `API-9: answers with a token or a code are not cached` | same | The answers of `login.code` and of `/login` with 200 and with 401 have `Cache-Control: no-store`. |
| `API-7: a form cannot use up a code` | same | A post to `/login` with the content type `application/x-www-form-urlencoded` gives 400, and after it the code gives 200. |
| `API-35: a token that cannot be read refuses the sign-in with the cause` | same | With `token: { kind: "closed", cause: "The contact file is not correct." }`, `/login` gives 500 with the code `file-not-readable` and this cause. With the state `ready`, the same code then gives 200. |

**Acceptance**

```sh
bun test src/server/sign-in.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No log line contains a code or the token.
- [ ] `handleCall` has a branch for `login.code` only, and for no other method.

**Out of scope.** The page that removes the code from the browser history (API-4, M4-S2).

### M3-S1-T07 Accept WebSockets with the correct token

- Size: medium
- Depends on: M3-S1-T06
- Implements: CMP-13, API-5
- Secondary: API-6, CMP-38
- Read: docs/specs/interfaces/server-interface.md section 4 "Credentials" and table 1
- Files: create `src/server/sockets.ts`; create `src/server/sockets.test.ts`; change `src/server/server.ts`
- Gives:
  - `ServerSocket` in `src/server/sockets.ts`: `type ServerSocket = { send(data: string | Uint8Array): void; close(code: number, reason: string): void }`
  - `SocketRoute` in `src/server/sockets.ts`: `type SocketRoute = { open(socket: ServerSocket, query: URLSearchParams): void; message(socket: ServerSocket, data: string | Uint8Array): void; close(socket: ServerSocket): void }`
  - `SocketRoutes` in `src/server/sockets.ts`: `type SocketRoutes = Map<string, SocketRoute>`
  - `ServerOptions` in `src/server/server.ts`: `type ServerOptions = { address?: string; port?: number; encryptedRoute?: boolean; clock: Clock; ids: IdSource; logger: Logger; token?: TokenState; target?: CallTarget; addresses?: AddressList; sockets?: SocketRoutes }`
  - `checkProtocols` in `src/server/sockets.ts`: `checkProtocols(header: string | null, token: TokenState): Outcome<true, "token-not-valid">`
- Uses:
  - `Logger` in `src/controller/diagnostics/logger.ts`: `interface Logger { log(input: LogInput): void; setLevel(level: LogInput["level"]): void }` (M0-S4-T04)
  - `unexpectedError` in `src/controller/diagnostics/request-errors.ts`: `unexpectedError(logger: Logger, request: string, what: string, error: unknown): ErrorBody` (M0-S4-T07)
  - `TokenState` in `src/server/token.ts`: `type TokenState = { kind: "ready"; token: Secret } | { kind: "closed"; cause: string }` (M3-S1-T02)
  - `CallTarget` in `src/shared/api/method.ts`: `interface CallTarget { call(method: string, params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T03)
  - `AddressList` in `src/server/origin.ts`: `type AddressList = () => Outcome<string[]>` (M3-S1-T05)
  - `checkOrigin` in `src/server/origin.ts`: `checkOrigin(headers: Headers, addresses: AddressList): Outcome<true, "origin-not-permitted">` (M3-S1-T05)

**Goal.** A WebSocket opens only with the correct token, and the token is never in the answer.

**Steps**
1. In `sockets.ts`, export the types `ServerSocket`, `SocketRoute` and `SocketRoutes`. The key of a route is its path, for example `/ws/terminal`. In `server.ts`, add the option `sockets` with an empty map as its default.
2. Export `checkProtocols(header: string | null, token: TokenState): Outcome<true, "token-not-valid">`. The header `Sec-WebSocket-Protocol` must have exactly two values with a comma between them: `mindhead`, then the token. Compare with `Secret.equals`. The state `closed` refuses.
3. In `server.ts`, for a path that starts with `/ws/`, call `checkOrigin`, then `checkProtocols`, then look for the route. The refusals are 403, 401 and 404 with the fields of `refusal`, before the upgrade. The 404 has the code `method-not-known`.
4. Upgrade with the answer header `Sec-WebSocket-Protocol: mindhead`. Select no other value.
5. Put a top handler around `open`, `message` and `close` of a route. Log an exception with `unexpectedError` and close only this socket with the code 1011 and the reason `internal error`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-13: only the correct token opens a WebSocket` | `src/server/sockets.test.ts` | The test registers `/ws/echo`, which sends back each message. The correct token opens and gives back `abc`. An incorrect token, only `mindhead`, `mindhead` with an empty second value, and the token state `closed` each give 401 in the handshake. |
| `API-5: the server selects only mindhead` | same | A `node:net` socket reads the handshake. The answer has `Sec-WebSocket-Protocol: mindhead`, and the token text is in no byte of the answer. |
| `API-6: a WebSocket with a foreign origin gives 403` | same | With the correct token, `Host: evil.example` and `Origin: http://evil.example` each give 403, and the function `open` of the route was called 0 times. |
| `CMP-38: an error in one WebSocket does not close the others` | same | The route throws for the message `throw`. This socket closes with the code 1011. A second open socket gives back `abc`, and a call on `/api/` gives 200. |

**Acceptance**

```sh
bun test src/server/sockets.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An unknown route below `/ws/` gives 404 and no upgrade.
- [ ] The product registers no socket route in this sprint.

**Out of scope.** `/ws/terminal` (M3-S2) and `/ws/events` (M4-S1). The size and backlog limits (M4-S1).

### M3-S1-T08 Record each change and answer its repeat

- Size: medium
- Depends on: M3-S1-T04
- Implements: API-15, API-16, API-17
- Read: docs/specs/interfaces/server-interface.md section 4 "Repeat of a change"; docs/specs/interfaces/data-model.md table 6, row "Operation"
- Files: create `src/controller/server-interface/changes.ts`; create `src/controller/server-interface/changes.test.ts`; create `src/controller/server-interface/call-target.ts`; create `src/controller/server-interface/call-target.test.ts`
- Gives:
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }`
  - `createCallTarget` in `src/controller/server-interface/call-target.ts`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget`
  - `withCode` in `src/controller/server-interface/call-target.ts`: `withCode<T>(outcome: Outcome<T>, codes: Record<string, ErrorCode>): Outcome<T, ErrorCode>`
  - `runChange` in `src/controller/server-interface/changes.ts`: `runChange(controller: Controller, method: string, params: unknown, context: CallContext, handler: Handler): Promise<Outcome<unknown, ErrorCode>>`
- Uses:
  - `Store.transact` in `src/controller/store/store.ts`: `transact<R extends string>(change: (tx: Transaction) => Outcome<true, R>, options?: { requested: boolean }): Promise<Outcome<Committed, StoreRefusal | R>>` (M0-S2-T04)
  - `Store.put` in `src/controller/store/store.ts`: `put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>` (M0-S2-T01b)
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>` (M0-S2-T11)
  - `OPERATION` in `src/shared/records/operation.ts`: `const OPERATION: RecordKind<StoredOperation>` (M0-S2-T11)
  - `ErrorCode` in `src/shared/errors/error-codes.ts`: `type ErrorCode = keyof typeof ERROR_CODES` (M0-S4-T06)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `CallContext` in `src/shared/api/method.ts`: `type CallContext = { request: string; client: string; operation?: string }` (M3-S1-T03)
  - `CallTarget` in `src/shared/api/method.ts`: `interface CallTarget { call(method: string, params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T03)

**Goal.** The controller answers calls through a table of handlers, and a change with the same operation identifier has one effect.

**Steps**
1. In `call-target.ts`, export `Handler`. `examine` reads if the effect of an interrupted change is there. Its `success` has a value of the type `Found<unknown>`: found with the result of the method, or absent.
2. Export `createCallTarget`. A method of the class `read` calls `run` directly. Each other class goes through `runChange`. A method without a handler gives `failure("function-not-available", "The controller has no function for <method>.")`.
3. Export `withCode`, which gives a `failure` the code that `codes` has for its reason, and keeps the message. `not_writable`, `locked` and `write_timeout` give `store-not-writable`. A reason that is in no list throws a `Bug`. `success` and `unknown` stay the same.
4. In `changes.ts`, export `runChange`. Without `context.operation`, give `failure("operation-id-absent", ...)`. The hash is the SHA-256 of the parameters as JSON with sorted keys. `object` is the field `id`, `workspaceId` or `projectId` of the parameters, or an empty text.
5. Read the record `OPERATION` of the identifier. A different method or hash gives `failure("operation-id-reused", ...)` and runs nothing (API-17). A record with a result goes to `runOperation`, which returns the result. An identifier in the set of those that `runChange` runs now also goes there, and `runOperation` waits for its end.
6. Without a record, call `runOperation` with `() => handler.run(params, context)`. Map a refused write with `withCode`: the handler did not run.
7. A record `intended` of an operation that does not run in this process is an interrupted change. Call `handler.examine`. Found: write the state `success` with the item with `Store.put` and return it. Absent: delete the record in `Store.transact` and go on as in step 6.
8. If `examine` is absent, or gives `failure` or `unknown`, write the state `not_known` and return `unknown("interrupted", "The controller stopped during the operation.")`. Do not call `run`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-15: the intention is stored before the start and the result after the end` | `src/controller/server-interface/changes.test.ts` | `run` of the test handler reads `OPERATION` from the store: the state is `intended` and `result` is absent. After `runChange`, the state is `success` and `result` is the value of the handler. |
| `API-16: a repeat returns the recorded result` | same | Two calls with one identifier call `run` 1 time and give equal results. Two calls with `Promise.all` and a new identifier also call it 1 time. |
| `API-16: a repeat after an interruption examines the effect` | same | The test puts a record with the state `intended` into the store and opens a new controller on it. `examine` with `success(found(5))` gives 5 and 0 runs; `success(ABSENT)` gives 1 run; `unknown` gives `unknown` with `interrupted` and 0 runs. |
| `API-17: a different method or parameter cannot use the identifier` | same | The second call with one identifier and the method `test.other`, and one with a different parameter, each give `failure` with `operation-id-reused`. `run` was called 1 time. |
| `API-16: a read needs no operation identifier` | `src/controller/server-interface/call-target.test.ts` | A `read` method runs 2 times for 2 calls, and the store has 0 records `operation`. A `record` method without an identifier gives `operation-id-absent`. |

**Acceptance**

```sh
bun test src/controller/server-interface/changes.test.ts src/controller/server-interface/call-target.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No handler writes an Operation record itself.
- [ ] The parameters are in the record as a hash and not as text, because they can contain a secret.

**Out of scope.** The age limits of an identifier (API-47, API-48) and the full test of API-39 (M4-S1).

**Common mistakes.** Do not run the handler again after `unknown` from `examine`. Not known is not absent.

### M3-S1-T08b Reach a workspace through the controller

- Size: medium
- Depends on: M3-S1-T08
- Implements: none
- Secondary: CMP-1
- Read: docs/specs/controller/components.md section 4 "Server access"
- Files: create `src/controller/components/workspace-access.ts`; create `src/controller/components/workspace-access.test.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/lifecycle/open-lifecycle.ts`; create `src/testing/test-controller.ts`
- Gives:
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">`
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink }): Promise<Outcome<Controller, string>>`
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>`
  - `TestController` in `src/testing/test-controller.ts`: `type TestController = { controller: Controller; home: string; seed(): Promise<{ projectId: string; workspaceId: string }>; connect(workspaceId: string, supervisor: TestSupervisor): Promise<Outcome<HelloAnswer>>; stop(): Promise<void> }`
  - `viewsOf` in `src/controller/components/workspace-access.ts`: `viewsOf(controller: Controller): WorkspaceView[]`
  - `OpenLink` in `src/controller/lifecycle/open-lifecycle.ts`: `type OpenLink = (workspaceId: string) => Outcome<ByteProcess>`
- Uses:
  - `linkOf` in `src/controller/lifecycle/control.ts`: `linkOf(controller: Pick<Controller, "lifecycle">, workspaceId: string): Found<WorkspaceLink>` (M2-S8-T10)
  - `ownerReadingsOf` in `src/controller/lifecycle/workspace-view.ts`: `ownerReadingsOf(deps: LifecycleDeps): OwnerReadings` (M2-S9-T11)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)
  - `StoreFaults` in `src/controller/store/faults.ts`: `type StoreFaults = { failAtWrite?: number; killAtWrite?: number; refuseCommit?: boolean; delayMs?: number; pause?: SharedArrayBuffer }` (M0-S2-T05)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `readWorkspaceViews` in `src/controller/lifecycle/workspace-view.ts`: `readWorkspaceViews(deps: LifecycleDeps, lists: ReadonlyMap<string, { containers: Known<ContainerData[]>; lastAnswerAt: number | null }>, owners: OwnerReadings): WorkspaceView[]` (M2-S9-T11)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands }): Promise<Outcome<Controller, string>>` (M2-S7-T11)
  - `WorkspaceLinks` in `src/controller/lifecycle/workspace-links.ts`: `class WorkspaceLinks { connect(workspaceId: string): Promise<Outcome<HelloAnswer, "not_owner">>; get(workspaceId: string): Found<WorkspaceLink>; close(workspaceId: string): void; refusal(workspaceId: string): Found<HelloRefused> } // also onStateEvent, onStatus, onEnd of M2-S7-T01b, M2-S8-T10` (M2-S9-T04b)
  - `ByteProcess` in `src/controller/transport/host-command.ts`: `type ByteProcess = { write(bytes: Uint8Array): void; onBytes(run: (bytes: Uint8Array) => void): void; onEnd(run: (cause: string) => void): void; kill(): void }` (M2-S5-T06b)
  - `TestSupervisor` in `src/testing/test-supervisor.ts`: `type TestSupervisor = { argv: string[]; received(): Promise<{ method: string; id: number; params: unknown }[]>; answers(): Promise<unknown[]>; send(step: ScriptedStep): Promise<void>; stop(): Promise<void> }` (M2-S5-T04)

**Goal.** Each handler reaches the link and the shown state of a workspace through the one controller, and a test starts the same controller on stand-ins.

**Steps**
1. The controller has the fields `hosts`, `projects`, `refresher` and `lifecycle` from M1 and M2. Make no second host service, project service or map of links.
2. In `workspace-access.ts`, export `linkToWorkspace` for the handlers. It calls `linkOf` of M2-S8-T10. A link that is found gives `success`. Else it gives `failure("workspace-no-answer", "The workspace has no link.")`.
3. Export `viewsOf`. It calls `readWorkspaceViews` with `controller.lifecycle`, and with a `Map` that has one entry for each host record, with the host identifier as key, and with `ownerReadingsOf(controller.lifecycle)`. An entry has `containers` of `controller.hosts.status(<host>)`, and its `lastGoodCheck` as `lastAnswerAt`, or `null` without one.
4. In `start-controller.ts`, add the optional option `faults`, which goes to the store when it opens, and the optional option of the type `OpenLink`. In `open-lifecycle.ts`, export `OpenLink` and use the given function as the open function of `WorkspaceLinks`. Without it, the function of M2-S7-T02c stays.
5. In `test-controller.ts`, export `startTestController`. Without `home`, it makes a temporary directory. The environment is `MINDHEAD_HOME` and the values of `env`. Without `clock` and `ids`, it uses `new TestClock(1700000000000)` and `new SequenceIdSource()`. A start that fails throws an error with the message.
6. `seed` writes in one transaction a project `demo` and a workspace `red` on the host `local` with the state `stopped`, the mark `started` and `lifecycle` with an empty task prompt, and returns their two identifiers. Each other mandatory field of the two records has a fixed value that its schema accepts. `stop()` ends the controller and deletes a temporary home.
7. `connect` starts the program `argv` of the given test supervisor as the stream of its `OpenLink` for this workspace, and returns the result of `links.connect`. For a workspace without a test supervisor, this function gives a `failure`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-1: the views use the store of the controller` | `src/controller/components/workspace-access.test.ts` | After `seed()`, `controller.hosts.status("local").state` is `connecting`, and `viewsOf(controller)` has one entry with the name `red`. |
| `CMP-1: a workspace without a link gives a failure` | same | `linkToWorkspace(controller, workspaceId)` gives `failure` with `workspace-no-answer`. After `connect` with a supervisor of `startTestSupervisor`, it gives `success`, and the link answers `ping`. |
| `CMP-1: a second start on one home finds the records` | same | `seed()`, then `controller.stop()`, then `startTestController({ home })`: the project `demo` and the workspace `red` are in the store with the same identifiers. |

**Acceptance**

```sh
bun test src/controller/components/workspace-access.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No handler opens a store, makes a service or makes a link itself.
- [ ] `startController` gives the same result as before for a caller that does not give the new options.

**Out of scope.** The handlers of the methods (M3-S1-T10 and M3-S2). The harness definitions (M3-S3-T01).

**Common mistakes.** A second map of links for the server disagrees with the first one after the first restart of a workspace.

### M3-S1-T08c Give handlers the status of a link

- Size: medium
- Depends on: M3-S1-T08b
- Implements: none
- Secondary: CMP-1
- Read: docs/specs/controller/components.md section 4 "Server access"
- Files: change `src/controller/transport/workspace-link.ts`; change `src/controller/components/workspace-access.ts`; change `src/controller/components/workspace-access.test.ts`; change `src/testing/test-controller.ts`
- Gives:
  - `WorkspaceLink.workspaceStatus` in `src/controller/transport/workspace-link.ts`: `readonly workspaceStatus: WorkspaceStatus`
  - `statusOf` in `src/controller/components/workspace-access.ts`: `statusOf(controller: Controller, workspaceId: string): Found<WorkspaceStatus>`
  - `benchController` in `src/testing/test-controller.ts`: `benchController(bench: LifecycleBench): Promise<{ controller: Controller; stop(): Promise<void> }>`
- Uses:
  - `viewsOf` in `src/controller/components/workspace-access.ts`: `viewsOf(controller: Controller): WorkspaceView[]` (M3-S1-T08b)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `openLink` in `src/controller/lifecycle/control.ts`: `openLink(controller: Pick<Controller, "lifecycle">, workspaceId: string): Found<WorkspaceLink>` (M2-S8-T10)
  - `WorkspaceStatus` in `src/controller/transport/workspace-status.ts`: `class WorkspaceStatus { baseline(hello: HelloAnswer): void; apply(event: string, changes: StateChanges): void; view(): LinkStatusView | undefined; terminals(): ReadonlyMap<string, TerminalDetails>; ports(): Found<readonly number[]> }` (M2-S6-T08b)
  - `LifecycleBench` in `src/testing/lifecycle-bench.ts`: `type LifecycleBench = { setSupervisor(s: SupervisorScript): void; supervisor(id: string): TestSupervisor; received(): Promise<LinkCall[]>; commands(): { at: number; argv: string[] }[]; restartController(): Promise<void> } // also hostId, projectId, deps, clock, engine, directory, addWorkspace, read, stop` (M2-S7-T01b)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)

**Goal.** A handler reads the last checked status of a workspace, and a test calls a handler on the parts of the lifecycle bench.

**Steps**
1. In `workspace-link.ts`, make the one `WorkspaceStatus` of the link readable as `workspaceStatus`. The link already calls its `baseline` and its `apply`. Make no second one.
2. In `workspace-access.ts`, export `statusOf`. It gives `workspaceStatus` of the link that `openLink` gives, and `ABSENT` without an open link. Data of a link that is not open is old, thus no handler gets it.
3. In `test-controller.ts`, export `benchController`. It starts a controller with `startTestController` and the clock of the bench. In a copy of it, `store`, `clock`, `ids`, `logger` and `problems` are those of `bench.deps`, and `lifecycle` is `bench.deps`.
4. In this copy, `hosts.status` gives the status of the host from `bench.deps.hostOf`, and for a host that it refuses a status with the state `offline`. All other members of `hosts` stay. `stop` ends only the started controller; the test ends its bench.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-1: the status of a link has its terminals` | `src/controller/components/workspace-access.test.ts` | After `connect` with a supervisor whose `hello` has the terminal `shell-1` with the generation 1, `statusOf` is found, and `terminals()` has the key `shell-1`. After the end of the link, `statusOf` is `ABSENT`. |
| `CMP-1: the bench and its controller have one store` | same | `makeLifecycleBench` with `addWorkspace({ name: "blue" })`: `viewsOf` of the controller of `benchController` has one entry with the name `blue`, and `linkToWorkspace` gives `workspace-no-answer`. |

**Acceptance**

```sh
bun test src/controller/components/workspace-access.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No handler reads the raw answer of `hello`.

**Out of scope.** The agent status with its age (M3-S3-T08b).

### M3-S1-T08d Name the setting of each project field

- Size: small
- Depends on: M3-S1-T08b
- Implements: none
- Secondary: PRJ-9
- Read: docs/specs/interfaces/server-interface.md table 16 rows `Project`, `Egress` and `Limits`; docs/specs/controller/projects.md table 1
- Files: create `src/shared/project-fields.ts`; create `src/shared/project-fields.test.ts`
- Gives:
  - `PROJECT_FIELDS` in `src/shared/project-fields.ts`: `const PROJECT_FIELDS: Readonly<Record<ProjectSettingKey, string>>`
  - `projectFields` in `src/shared/project-fields.ts`: `projectFields(settings: Record<string, unknown>): Record<string, unknown>`
- Uses:
  - `ProjectSettingKey` in `src/shared/project-settings.ts`: `type ProjectSettingKey = "name" | "mainBranch" | "host" | "harness" | "model" | "nested" | "networkMode" | "allow" | "memoryMb" | "cpus" | "pids" | "image" | "newerImages" | "setup" | "testCommand" | "testMinutes" | "ports" | "publish" | "publicSkills"` (M1-S5-T05)
  - `PROJECT_SETTINGS` in `src/shared/project-settings.ts`: `const PROJECT_SETTINGS: readonly ProjectSetting[]` (M1-S5-T05)

**Goal.** One table connects the flat keys of the project settings with the nested fields of the type `Project` of the server interface.

**Steps**
1. Export `PROJECT_FIELDS`. The value is the path of the field with points. Six keys have the name of their field below `defaults`: `host`, `harness`, `model` and `nested` give `defaults.<key>`, `networkMode` gives `defaults.egress.mode`, and `allow` gives `defaults.egress.allow`.
2. `memoryMb`, `cpus` and `pids` give `defaults.limits.<key>`. `mainBranch` gives `defaultBranch`. Each other key gives its own name: `name`, `image`, `newerImages`, `setup`, `testCommand`, `testMinutes`, `ports`, `publish` and `publicSkills`.
3. Export `projectFields`. For each entry of `PROJECT_SETTINGS`, put the stored value, else `defaultValue`, at the path of its key into a new nested object. A value that is `undefined` gives no field. `defaults.egress` and `defaults.limits` are always there.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRJ-9: each setting has one field` | `src/shared/project-fields.test.ts` | The keys of `PROJECT_FIELDS` are exactly the keys of `PROJECT_SETTINGS`, and no path is there two times. |
| `PRJ-9: the fields have the stored values and the defaults` | same | `projectFields({ mainBranch: "dev", pids: 512 })` has `defaultBranch: "dev"`, `defaults.limits` equal to `{ pids: 512 }`, `defaults.host: "local"`, `defaults.egress` equal to `{ mode: "public", allow: [] }`, and no field `setup`. |

**Acceptance**

```sh
bun test src/shared/project-fields.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other file has a second table of these names.

**Out of scope.** The reverse direction for `project.update` (M3-S2-T07).

### M3-S1-T09 Add the client of the server for the command line

- Size: medium
- Depends on: M3-S1-T08
- Implements: API-2, API-14
- Read: docs/specs/interfaces/server-interface.md section 4 "Credentials" and "Calls, results and errors"
- Files: create `src/cli/api-client.ts`; create `src/cli/api-client.test.ts`; create `src/testing/drop-answer-proxy.ts`; change `src/server/calls.ts`; change `src/server/calls.test.ts`
- Gives:
  - `ServerConnection` in `src/cli/api-client.ts`: `type ServerConnection = { address: string; token: Secret }`
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }> }`
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient`
  - `startDropAnswerProxy` in `src/testing/drop-answer-proxy.ts`: `startDropAnswerProxy(target: string, mode: "before" | "middle"): Promise<DropAnswerProxy>`
  - `DropAnswerProxy` in `src/testing/drop-answer-proxy.ts`: `type DropAnswerProxy = { address: string; seen: { method: string; path: string; headers: Record<string, string> }[]; dropNext(count: number): void; close(): Promise<void> }`
- Uses:
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `CallContext` in `src/shared/api/method.ts`: `type CallContext = { request: string; client: string; operation?: string }` (M3-S1-T03)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `apiErrorSchema` in `src/shared/api/errors.ts`: `const apiErrorSchema: z.ZodType<ApiError>` (M3-S1-T04)
  - `ApiError` in `src/shared/api/errors.ts`: `type ApiError = { what: string; cause: string; next: string; code: ErrorCode; outcome: "failure" | "not known"; request: string; external?: string; details?: Record<string, unknown> }` (M3-S1-T04)

**Goal.** One module sends each call of the command line and never reads a lost answer as a success or a failure.

**Steps**
1. In `api-client.ts`, export `ServerConnection`, `ApiClient` and `createApiClient`. `address` is the URL of the contact file. The client identifier is 32 hexadecimal digits from `ids.randomBytes(16)`, one for each client object.
2. `call` sends `POST <address>/api/<method>` with `Content-Type: application/json`, `Authorization: Bearer <token>`, `Mindhead-Version: 1` and `Mindhead-Client`. The time limit is 60000 ms on the `Clock` if the caller gives none.
3. For a method whose class in `METHODS` is not `read`, also send `Mindhead-Operation` with `options.operation`, or with `newOperationId(ids, clock)` if the caller gives none.
4. `success` only for the status 200 with a `result` that the result schema of the method accepts. `failure` only for an `error` that `apiErrorSchema` accepts with `outcome: "failure"`; its reason is the code. `outcome: "not known"` gives `unknown("no_answer", <cause>)`. Put the error of the server into `error`.
5. Without a connection, give `unknown("no_answer", ...)`; at the time limit `unknown("timeout", ...)`; for a connection that ends in the answer `unknown("connection_lost", ...)`; for each other body `unknown("bad_answer", ...)`.
6. In `calls.ts`, put `Mindhead-Client` into `client` and `Mindhead-Operation` into `operation` of the `CallContext`. An absent client header gives the empty text, and an absent operation header leaves the field out.
7. In `drop-answer-proxy.ts`, export `startDropAnswerProxy`. It is an HTTP server on `127.0.0.1` that passes each request to `target`. For the next `count` requests after `dropNext(count)`, it reads the answer of the target and then closes the socket: before the first byte, or after half of the bytes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-2: a call has the credential in its header and not in its address` | `src/cli/api-client.test.ts` | `seen[0].headers.authorization` is `Bearer <token>`, and `seen[0].path` is `/api/test.read` without the token. |
| `API-14: a lost answer is not known` | same | With `dropNext(1)` in the modes `before` and `middle`, a call of `test.record` gives `unknown`, and `RecordingTarget.calls` has 1 entry. |
| `API-14: an incorrect answer is not known` | same | A `Bun.serve` of the test answers 200 with `{}`, with the text `hello`, and with `{"result":"x"}` for a method whose result is a number. Each gives `unknown` with the cause `bad_answer`. |
| `API-14: the outcome of an error decides` | same | An answer `failure("name-in-use", "x")` of the `RecordingTarget` gives `failure` with the reason `name-in-use`. An answer `unknown("timeout", "x")` gives `unknown`, and `error.outcome` is `not known`. |
| `API-2: the call context has the client and the operation` | `src/server/calls.test.ts` | A call with `Mindhead-Client: c1` and `Mindhead-Operation: o1` gives an entry of `calls` with `client: "c1"` and `operation: "o1"`. Without the two headers, `client` is an empty text and `operation` is absent. |

**Acceptance**

```sh
bun test src/cli/api-client.test.ts src/server/calls.test.ts
bun run check
```

Expected: `12 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other file below `src/cli/` calls `fetch`.
- [ ] The token goes into the header with `reveal()` at one place only.

**Out of scope.** The search for the server and the retry of a change (M3-S2). The agreement on a version with `hello` (M4-S1).

### M3-S1-T10 Give the state of hosts, projects and workspaces

- Size: medium
- Depends on: M3-S1-T08c, M3-S1-T08d
- Implements: CMP-16
- Read: docs/specs/interfaces/server-interface.md table 4, table 16 rows `Host`, `Project`, `Workspace`, and table 17 rows `state`, `agent.seen`
- Files: create `src/shared/api/state.ts`; create `src/controller/server-interface/state.ts`; create `src/controller/server-interface/state.test.ts`
- Gives:
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark`
  - `agent.seen` in `src/shared/api/state.ts`: `agent.seen({ id: string; turn: number }): { at: number }`
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16`
  - `Project` in `src/shared/api/state.ts`: `type Project // the fields of table 16`
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo`
  - `TerminalInfo` in `src/shared/api/state.ts`: `type TerminalInfo = { id: string; title: string; kind: "agent" | "shell" | "setup" | "command"; cols: number; rows: number; running: boolean; exitCode?: number }`
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>`
  - `stateHandlers` in `src/controller/server-interface/state.ts`: `stateHandlers(controller: Controller): Map<string, Handler>`
  - `hostObject` in `src/controller/server-interface/state.ts`: `hostObject(controller: Controller, record: HostRecord): Host`
  - `projectObject` in `src/controller/server-interface/state.ts`: `projectObject(record: ProjectRecord): Project`
  - `workspaceObject` in `src/controller/server-interface/state.ts`: `workspaceObject(controller: Controller, view: WorkspaceView): Workspace`
- Uses:
  - `projectFields` in `src/shared/project-fields.ts`: `projectFields(settings: Record<string, unknown>): Record<string, unknown>` (M3-S1-T08d)
  - `statusOf` in `src/controller/components/workspace-access.ts`: `statusOf(controller: Controller, workspaceId: string): Found<WorkspaceStatus>` (M3-S1-T08c)
  - `Store.put` in `src/controller/store/store.ts`: `put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>` (M0-S2-T01b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `projectKind` in `src/shared/records/projects.ts`: `const projectKind: RecordKind<ProjectRecord>` (M0-S3-T02b)
  - `seenMarkKind` in `src/shared/records/kept.ts`: `const seenMarkKind: RecordKind<SeenMarkRecord>` (M0-S3-T06c)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `viewsOf` in `src/controller/components/workspace-access.ts`: `viewsOf(controller: Controller): WorkspaceView[]` (M3-S1-T08b)

**Goal.** A client gets the hosts, the projects, the workspaces and the seen marks of the store with one call.

**Steps**
1. In `src/shared/api/state.ts`, export a zod schema and its type for `Host`, `Project`, `Workspace`, `AgentStatus` and `TerminalInfo` with exactly the fields of table 16. A type `Time` is an integer in milliseconds.
2. Define the method `state` (class `read`) with its result. `SeenMarkObject` is `{ workspaceId: string; turn: number; at: number }`. The keys of `objects` are the names of the record kinds, and each key has its own schema: `host: Host[]`, `project: Project[]`, `workspace: Workspace[]`, `seenMark: SeenMarkObject[]`. A field without data yet is absent, and never an empty value. Later cards add kinds.
3. Define `agent.seen` with the class `record`.
4. In `src/controller/server-interface/state.ts`, export `hostObject` and `projectObject`. The host state comes from `controller.hosts.status`. `containersKnown` is `true` only for an `online` host with a container list. `projectObject` is `projectFields` of the settings, with the identifier, the name, the source and the image digest of the record.
5. Export `workspaceObject`. It reads the record with `workspaceKind`; `state` is the stored state, and `shown.state` of the view gives `shown`. `terminals` has one entry for each of `terminals()` of `statusOf`, and is empty without an open link. The title is `Agent`, `Setup`, `Shell` or `Command` after the kind (addition to the specification).
6. Export `stateHandlers`. `state` makes the lists from `hostKind`, `projectKind`, `seenMarkKind` and `viewsOf`. The store leaves out a bad record, thus it does not stop the answer.
7. `revision` is the SHA-256 of `objects` as JSON with sorted keys, as 64 hexadecimal digits. It is an addition to the specification until M4-S1 replaces it with a counter.
8. `agent.seen` writes a `seenMarkKind` record with `Store.put`: the workspace, the turn and `clock.now()`. A turn that is not higher than the stored one writes nothing and returns the stored time. An unknown workspace gives `object-not-known`. Also export `productHandlers`: it joins the maps of all groups, now only `stateHandlers`. A method name in two maps throws a `Bug`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-16: the state has the hosts, projects and workspaces of the store` | `src/controller/server-interface/state.test.ts` | After `seed()` of `startTestController`, the lists `host`, `project` and `workspace` have the names `local`, `demo` and `red`. After a new name of the project, `revision` is different. |
| `CMP-16: a bad record does not hide the others` | same | The test stops the controller, writes the value `{` into one of two workspace rows of `store.db` with `bun:sqlite`, and starts it again. The list `workspace` has exactly the other one. |
| `CMP-16: a lower turn does not change the seen mark` | same | `agent.seen` with the turn 3 gives the time of the `TestClock`. After `advance(1000)`, the turn 2 returns the same time, and `state` still has the turn 3. |

**Acceptance**

```sh
bun test src/controller/server-interface/state.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `state` contains no file, no diff and no conversation.
- [ ] Only `productHandlers` joins the maps of the groups.
- [ ] The lists come from the store. A failed read of a host changes no list to empty.

**Out of scope.** The other rows of table 4, updates and `/ws/events` (M4-S1). The list of finished agents in the window (M4-S4).

**Common mistakes.** The `kind` of a terminal is the part of its identifier before the first `-`: `agent`, `setup`, `shell` or `command`.

### M3-S1-T10b Serve the state of the controller

- Size: small
- Depends on: M3-S1-T09, M3-S1-T10
- Implements: CMP-41
- Secondary: CMP-16
- Read: docs/specs/controller/components.md section 5, requirements CMP-16 and CMP-41
- Files: change `src/server/serve.ts`; change `src/server/serve.test.ts`
- Gives: none
- Uses:
  - `startServer` in `src/server/server.ts`: `startServer(options: ServerOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted">>` (M3-S1-T01)
  - `readServerContact` in `src/controller/data-model/server-contact.ts`: `readServerContact(path: string): Promise<Outcome<Found<ServerContact>, "not_readable" | "not_correct">>` (M3-S1-T02)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `createCallTarget` in `src/controller/server-interface/call-target.ts`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget` (M3-S1-T08)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `agent.seen` in `src/shared/api/state.ts`: `agent.seen({ id: string; turn: number }): { at: number }` (M3-S1-T10)

**Goal.** A client reads the hosts, projects and workspaces of a real store through the server, and a seen mark stays after a restart.

**Steps**
1. In `serveController`, make the target with `createCallTarget(controller, productHandlers(controller))` and give it to `startServer` in the option `target`.
2. In the test, make a client with `createApiClient` from the address and the token that `readServerContact` gives. Use the controller of `startTestController` and the port 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-16: a client reads the state through the server` | `src/server/serve.test.ts` | `call("state", {})` gives `success`, and `objects.project[0].name` is `demo`. |
| `CMP-41: the seen mark stays after a restart` | same | `agent.seen` with the turn 3 gives a time. After a stop and a new `startTestController({ home })` with a new server, `objects.seenMark` is one entry with the turn 3 and the same time. |

**Acceptance**

```sh
bun test src/server/serve.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/server/serve.ts` names no method and no record kind.

**Out of scope.** The updates of the state over `/ws/events` (M4-S1).

### M3-S1-T10c Answer clients while the store has a fault

- Size: small
- Depends on: M3-S1-T10b
- Implements: none
- Secondary: STO-3, STO-13, STO-42
- Read: docs/specs/controller/store.md section 5, requirements STO-3, STO-13 and STO-42
- Files: change `src/server/serve.ts`; change `src/server/serve.test.ts`
- Gives:
  - `startAndServe` in `src/server/serve.ts`: `startAndServe(start: () => Promise<Outcome<Controller, string>>, options: ServeOptions): Promise<Outcome<{ controller: Controller; server: RunningServer }, string>>`
- Uses:
  - `listenOnFreePort` in `src/testing/free-port.ts`: `listenOnFreePort(): Promise<{ port: number; close(): Promise<void> }>` (M0-S1-T09)
  - `RunningServer` in `src/server/server.ts`: `type RunningServer = { address: string; port: number; url: string; stop(): Promise<void> }` (M3-S1-T01)
  - `ServeOptions` in `src/server/serve.ts`: `type ServeOptions = { address?: string; port?: number; encryptedRoute?: boolean }` (M3-S1-T02)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `agent.seen` in `src/shared/api/state.ts`: `agent.seen({ id: string; turn: number }): { at: number }` (M3-S1-T10)

**Goal.** A client gets the cause when the store cannot save, gets no answer before a migration ended, and is served when one record is bad.

**Steps**
1. In `serve.ts`, export `startAndServe`. It waits for `start()`, and only after its `success` calls `serveController`. Thus the port is closed during a migration (STO-13). A `failure` of `start` is returned, and no port opens.
2. After a `failure` of `serveController`, call `controller.stop()` and return the failure.
3. In the test for STO-3, use `startTestController({ faults })` with one object `faults`. Make the seed first, and then set `faults.refuseCommit = true`.
4. In the test for STO-42, open two clients. The first calls `agent.seen` for the workspace whose record the test damaged. The second calls `state`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-3: a change that the store refuses gives its cause` | `src/server/serve.test.ts` | `agent.seen` gives `failure` with the reason `store-not-writable`. `error.cause` is the message of the store and is not empty, and `state` has no seen mark. |
| `STO-13: no request is answered before the start ends` | same | `start` waits for a promise of the test, and the option `port` is a port that `listenOnFreePort` gave and closed. Until the test ends the promise, a connection to the port is refused. After it, `state` gives `success`. |
| `STO-42: a second client is served after an error in one record` | same | The value of one of two workspace records in `store.db` is `{`. The call of the first client gives `failure` with `object-not-known`. The call of the second gives `success` with the other workspace. |

**Acceptance**

```sh
bun test src/server/serve.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code path opens the port before `startController` returned `success`.

**Out of scope.** The command `mindhead serve`, which calls `startAndServe` (M3-S2-T02).

### M3-S1-T11 Add the demonstration of the server

- Size: small
- Depends on: M3-S1-T07, M3-S1-T10b
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m3-s1.ts`
- Gives: none
- Uses:
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource` (M0-S1-T08)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `login.code` in `src/shared/api/login.ts`: `login.code({}): { code: string }` (M3-S1-T06)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `agent.seen` in `src/shared/api/state.ts`: `agent.seen({ id: string; turn: number }): { at: number }` (M3-S1-T10)

**Goal.** One script shows the access rules, a change that is repeated, and a restart.

**Steps**
1. Create the script. It makes a temporary `MINDHEAD_HOME`, starts the controller with `startTestController({ home, clock: systemClock, ids: systemIdSource })`, calls `seed()`, and calls `serveController` with the port 0. It prints `STEP <n> OK: <text>` for each step and exits with 1 at the first step that fails.
2. Step 1 prints the answer of `/health` and the mode of the server contact file. Step 2 sends `state` without a token and with the token, and prints `401` and `200`. Step 3 opens a WebSocket on `/ws/none` with an incorrect token and prints `401`.
3. Step 4 gets a code with `login.code`, exchanges it two times and prints `200` and `401`. Step 5 sends `state` with the header `Origin: http://evil.example` and prints `403`.
4. Step 6 sends `agent.seen` with the turn 1 for the seeded workspace two times with one operation identifier and prints `equal: true`. Step 7 stops the server and the controller, starts them again on the same home, sends `state` with the old token and prints `200`.
5. Print `M3-S1 DEMO PASSED` as the last line and remove the temporary directory, also after a failed step.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s1.ts
bun run check
```

Expected: seven lines `STEP 1 OK` to `STEP 7 OK` and the last line `M3-S1 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The output has no token and no code.
- [ ] After the script, its temporary directory is absent and `bun scripts/dev/demo-m3-s1.ts` can run again.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| CMP-16 | The window gets the three kinds of objects through the server in a new browser session. | M4-S13 |
| CMP-41 | A second browser shows the same seen mark. | M4-S13 |
| CMP-42 | Demo mode makes a new server token at each start. The procedures of CMP-12, CMP-13 and CMP-37 run again in demo mode. | M6-S3 |
| API-2 | The state connection of the window offers `mindhead` and the token. The terminal connection of the CLI is in M3-S2. | M4-S13 |
| API-12 | The status `413` occurs for a body above the size limit. | M4-S13 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run trace M3-S1
bun scripts/dev/demo-m3-s1.ts
```

Expected: each command exits with 0. The trace prints `0 requirements without a test`. The last line is `M3-S1 DEMO PASSED`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s1.ts
```

Expected: `STEP 1 OK` to `STEP 7 OK`. Step 1 shows `mindhead` and the mode `0600`. Step 2 shows `401` and `200`. Step 4 shows `200` and `401`. Step 5 shows `403`. The last line is `M3-S1 DEMO PASSED`.
