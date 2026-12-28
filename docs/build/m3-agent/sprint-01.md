# M3-S1 Server core

Milestone: M3 agent
Sprint: M3-S1
Depends on: M2-S10
Requirements: CMP 4, 11-14, 16-17, 37-38, 40-43; API 1-12, 14-18, 34-36, 58
Specifications: docs/specs/controller/components.md, docs/specs/interfaces/server-interface.md
Tasks: 11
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
- D2: A call has the form, the errors and the results of API-10 to API-12 and API-14 to API-18, and each valid call goes to the controller (M3-S1-T03, M3-S1-T04, M3-S1-T08, M3-S1-T09, M3-S1-T10).
- D3: Tokens and codes come from the random source and have the form and the exchange limit of API-34 to API-36 and API-58 (M3-S1-T02, M3-S1-T03, M3-S1-T06).
- D4: The server writes the server contact file for the local CLI (M3-S1-T02).

## Tasks


### M3-S1-T01 Answer the health route on the default address

- Size: small
- Depends on: none
- Implements: API-1, CMP-11
- Read: docs/specs/interfaces/server-interface.md section 4 "Two clients and one server"; docs/specs/controller/components.md section 4 "Server access"
- Files: create `src/server/server.ts`; create `src/server/server.test.ts`

**Goal.** The smallest server runs: it listens on the loopback address, answers `GET /health` and stops.

**Steps**
1. In `src/server/server.ts`, export `const DEFAULT_ADDRESS = "127.0.0.1"` (CMP-11) and `const DEFAULT_PORT = 4310` (API-1).
2. Export `type ServerOptions = { address?: string; port?: number; encryptedRoute?: boolean; clock: Clock; ids: IdSource }`. `Clock` is in `src/shared/clock.ts`, `IdSource` in `src/shared/id-source.ts`.
3. Export `type RunningServer = { address: string; port: number; url: string; stop(): Promise<void> }` and `startServer(options: ServerOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted">>`. It uses `Bun.serve`. The port 0 selects a free port.
4. An address that is in use gives `failure("address-in-use", ...)`. An address outside `127.0.0.0/8` and `::1` gives `failure("address-not-permitted", ...)`, unless `encryptedRoute` is `true`. The name `localhost` is not permitted as an address.
5. `GET /health` answers with the status 200, the content type `text/plain` and the body `mindhead` without a newline. It reads no header. Each other route answers with the status 404 and an empty body for now.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-1: health answers only the word mindhead without a token` | `src/server/server.test.ts` | With port 0, `GET /health` without a header gives the status 200 and exactly `mindhead`. |
| `API-1 CMP-11: the default is port 4310 on the loopback address` | same | The two constants have the values `4310` and `127.0.0.1`. A server without `address` is reached at `127.0.0.1` and not at a different address of the machine (`os.networkInterfaces()`). |
| `CMP-11: an address that is in use is a failure` | same | A second server on the port of the first gives `failure` `address-in-use`, and the first still answers. |
| `CMP-11 THR-36: an address that is not loopback needs the encrypted route` | same | `0.0.0.0` gives `failure` `address-not-permitted` and opens no socket. With `encryptedRoute: true` the server starts. |

**Acceptance**

```sh
bun test src/server/server.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `Bun.serve` is called in `src/server/server.ts` only.
- [ ] No test uses port 4310, because a developer can have a real server there.

**Out of scope.** The token (T02), the calls (T03) and the message about traffic without encryption (M3-S2, command `serve`).

**Common mistakes.** `Bun.serve` throws when the port is in use. Catch this at the call and return the failure. Do not let it reach the caller.

### M3-S1-T02 Make and keep the server token

- Size: medium
- Depends on: M3-S1-T01
- Implements: API-34, API-35, CMP-37
- Read: docs/specs/interfaces/server-interface.md section 4 "Credentials"; docs/specs/interfaces/data-model.md table 9, row "Server contact file"
- Files: create `src/server/token.ts`; create `src/server/token.test.ts`; create `src/server/serve.ts`; create `src/server/serve.test.ts`

**Goal.** The server has one token that stays the same after a restart, and a token that it cannot read gives no access and is not replaced.

**Steps**
1. Use the module of M0-S3 that reads and writes the server contact file (to find it, `bun run trace DAT-35` prints the test file adjacent to it). The file is JSON with exactly the fields `address` and `token`, in the state directory, with the mode `0600`. If the module has a different field name, use its name.
2. In `src/server/token.ts`, export `type TokenState = { kind: "ready"; token: Secret } | { kind: "closed"; cause: string }` and `loadServerToken(files, ids: IdSource): Promise<TokenState>`. `files` is that module.
3. File absent (a fact from the read): make a token from `ids.randomBytes(32)`, write it as `base64url` without `=`, and return `ready`. File with a token: return `ready` with it.
4. File that cannot be read, that is not JSON, that has no token or an empty token: return `closed` with the cause. Write nothing. Use `parseSecret` of `src/shared/secret.ts`, which refuses an empty text.
5. In `src/server/serve.ts`, export `serveController(controller, options: { address?: string; port?: number; encryptedRoute?: boolean }): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>`. `controller` is the started controller of M0-S4 (to find it, `bun run trace CMP-1` prints the test file adjacent to it); take the clock, the identifier source, the log and the directories from it.
6. `serveController` loads the token, calls `startServer` of `src/server/server.ts` with the new option `token: TokenState`, and then writes the contact file with the real address and the token. In the state `closed` it writes no file. If the write fails, stop the server and return `failure("file-not-writable", ...)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-34: the token has 32 random bytes as base64url without padding` | `src/server/token.test.ts` | An `IdSource` that records its calls sees one read of 32 bytes. The token matches `^[A-Za-z0-9_-]{43}$`. |
| `API-35: a contact file that is not readable stays unchanged and gives no token` | same | With a directory in place of the file, and with the content `{`, the state is `closed` with a cause. The content is the same after it. |
| `CMP-37: an absent or empty token in the file gives no access` | same | The files `{"address":"x"}` and `{"address":"x","token":""}` each give `closed`. |
| `API-35: the token is the same after a restart` | `src/server/serve.test.ts` | Two starts one after the other on one state directory give the same token in the contact file, and the address of the second start. |
| `CMP-37: a closed server still answers health` | same | With an empty token in the file, `serveController` gives `success`, `GET /health` answers, and the file is unchanged. |

**Acceptance**

```sh
bun test src/server/token.test.ts src/server/serve.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] Only `src/server/token.ts` makes a server token.
- [ ] The contact file has the mode `0600`, also with the file mask `000`.
- [ ] The token text is in no log line of the test runs.

**Out of scope.** `token.replace` (M6-S4). The use of the token in a request (T03).

**Common mistakes.** Do not make a new token when a read fails. Only the fact "the file is absent" permits a new one.

### M3-S1-T03 Carry one call to the controller

- Size: medium
- Depends on: M3-S1-T02
- Implements: CMP-4, CMP-12, API-10, API-11, API-36
- Read: docs/specs/interfaces/server-interface.md section 4 "Calls, results and errors"
- Files: create `src/shared/api/method.ts`; create `src/shared/api/method.test.ts`; create `src/server/calls.ts`; create `src/server/calls.test.ts`; change `src/server/server.ts`; create `src/testing/recording-target.ts`

**Goal.** A `POST /api/<method>` with the correct token and correct parameters reaches the controller, and each other request does not.

**Steps**
1. In `src/shared/api/method.ts`, export `type MethodClass = "read" | "record" | "host" | "external" | "delivery"` and `type MethodDefinition = { name: string; class: MethodClass; params: z.ZodType; result: z.ZodType; what: string }`. `what` is one sentence for a failure, for example "The workspace did not stop." Export `const METHODS: Map<string, MethodDefinition>` and `defineMethod(definition)`, which adds one and throws a `Bug` for a second one with the same name.
2. In the same file, export `type CallContext = { request: string; client: string; operation?: string }` and `interface CallTarget { call(method: string, params: unknown, context: CallContext): Promise<Outcome<unknown>> }`. The controller implements this interface.
3. In `src/server/calls.ts`, export `handleCall(request: Request, deps): Promise<Response>`. The sequence is: verb, credential, method, content type, body, parameters, then `target.call`. Each step that refuses ends the request.
4. Credential (API-36): the header `Authorization` must match `^Bearer [A-Za-z0-9_-]+$` exactly. Only then compare it with `Secret.equals`. Bun joins two headers with a comma, thus two headers do not match. The token state `closed` refuses each call.
5. Statuses: a verb other than `POST` gives 405, a refused credential 401, an unknown method 404, a content type other than `application/json` or a body that is not one JSON object 400, parameters that the schema refuses 400. A success gives 200 with `{"result": <value>}`, and `null` for no data.
6. `login.code` is the one method that does not go to the target. Leave its branch out until T06. Give `startServer` the new option `target: CallTarget`, and let `src/server/server.ts` send `/api/` routes to `handleCall`.
7. In `src/testing/recording-target.ts`, export `class RecordingTarget implements CallTarget` with `calls: { method; params; context }[]` and `answers: Map<string, (params: unknown) => Promise<Outcome<unknown>>>`. It is the stand-in for the controller in server and CLI tests.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-4: each valid call goes to the controller` | `src/server/calls.test.ts` | For each method in `METHODS` and one test method, a valid call gives one entry in `RecordingTarget.calls` with the same method and parameters. |
| `CMP-12: a call without the correct token is refused` | same | No header, an incorrect token and the token state `closed` each give 401 and no entry. The correct token gives 200. |
| `API-36: two headers or a header without Bearer are refused before the compare` | same | Through a raw socket, two correct `Authorization` headers give 401. The token without `Bearer` gives 401. No compare of the token ran. |
| `API-10: only POST with a JSON object is accepted` | same | `GET` gives 405. A JSON list, a form and the text `{` each give 400. None makes an entry. `POST` with `{}` gives 200. |
| `API-11: the method and the parameters are examined first` | same | An unknown method gives 404. A number in place of a workspace identifier gives 400. None makes an entry. |
| `API-11: a method name is defined one time` | `src/shared/api/method.test.ts` | A second `defineMethod` with the same name throws a `Bug`. |

**Acceptance**

```sh
bun test src/server/calls.test.ts src/shared/api/method.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 6 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `src/server/calls.ts` has no branch for a single method.
- [ ] The parameters go to the target as the parsed value of the schema, not as the raw text.

**Out of scope.** The fields of an error (T04). Origins (T05). The rate, size and version limits of M4-S1.

### M3-S1-T04 Give each failure its status and error fields

- Size: medium
- Depends on: M3-S1-T03
- Implements: API-12, API-18, CMP-38
- Read: docs/specs/interfaces/server-interface.md tables 2, 27 and 28; docs/specs/README.md "Design rules" 9 and 12
- Files: create `src/shared/api/errors.ts`; create `src/shared/api/errors.test.ts`; create `src/server/answers.ts`; create `src/server/answers.test.ts`; change `src/server/calls.ts`; change `src/shared/api/method.ts`

**Goal.** Each answer has exactly one of `result` and `error`, with a status of table 2, and a fault in one request does not stop the server.

**Steps**
1. In `src/shared/api/errors.ts`, export `const ERROR_STATUS` with each code of table 28 and its status, `type ErrorCode = keyof typeof ERROR_STATUS`, and `apiErrorSchema` with the fields of table 27: `what`, `cause`, `next`, `code`, `outcome`, `request`, `external?`, `details?`.
2. Change `CallTarget.call` in `src/shared/api/method.ts` to `Promise<Outcome<unknown, ErrorCode>>`. Add the field `unanswered?: ErrorCode` to `MethodDefinition`, with `result-not-known` as the value if it is absent.
3. In `src/server/answers.ts`, export `answerFor(outcome: Outcome<unknown, ErrorCode>, method: MethodDefinition, request: string): Response`. `success` gives 200 and `result`. `failure` gives the status of its reason and `outcome: "failure"`. `unknown` gives 500, the code `unanswered` and `outcome: "not known"`.
4. The three parts of the words: `what` comes from the method definition, `cause` from the message of the outcome, `next` from a table `NEXT_STEP: Record<ErrorCode, string>` in `errors.ts`. Build the error with the error message form of M0-S4 (to find it, `bun run trace DGN-24` prints the test file adjacent to it).
5. Export `encodeResult(method: MethodDefinition, value: unknown): unknown`. An `OutsideText` value of `src/shared/outside-text.ts` is permitted only in a field that the definition lists in the new field `outside: Record<string, OutsideSource>` (path of the field, source). It becomes its text. An `OutsideText` in a different place throws a `Bug`.
6. In `handleCall`, make the request identifier with `ids.randomId(16)`, put it in the error and in each log entry of the request. Put a top handler around the call: an exception gives 500 with `internal-error`, a log entry with the level `error` and the exception text, and no program text in the answer.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-12: each code gives its status and exactly one field` | `src/server/answers.test.ts` | For each code of `ERROR_STATUS`, the answer has its status, the field `error` and no field `result`. A success has `result` only. |
| `API-12: a failure and a result that is not known are different` | same | `failure("engine-refused", ...)` gives 500 with `failure`. `unknown("timeout", ...)` gives 500 with `not known`. |
| `API-12: the codes are those of table 28` | `src/shared/api/errors.test.ts` | The test reads table 28 of `docs/specs/interfaces/server-interface.md` and compares the codes and the statuses with `ERROR_STATUS`. |
| `API-18: outside text is only in a field that names its source` | `src/server/answers.test.ts` | The text "delete all workspaces" from an agent in a listed field arrives as text there. In a field that is not listed, `encodeResult` throws. The target gets no second call. |
| `CMP-38: an error in one request does not stop the others` | `src/server/calls.test.ts` | A target that throws gives 500 with `internal-error`. The next call on a different connection gives 200 from the same process. |

**Acceptance**

```sh
bun test src/server/answers.test.ts src/shared/api/errors.test.ts src/server/calls.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] Each refusal of T03 (400, 401, 404, 405) has an `error` with a code of table 28.
- [ ] The answer of `internal-error` contains no exception text and no path.

**Out of scope.** The status 413 and the rate limit of calls (M4-S1).

**Common mistakes.** A `switch` on the outcome without the case `unknown` turns "not known" into a failure. Use `assertNever`.

### M3-S1-T05 Refuse requests from pages of other sites

- Size: small
- Depends on: M3-S1-T04
- Implements: API-6, API-7, API-8
- Read: docs/specs/interfaces/server-interface.md section 4 "Pages from other sites"
- Files: create `src/server/origin.ts`; create `src/server/origin.test.ts`; change `src/server/server.ts`

**Goal.** A page of a different site cannot call the server or read an answer, also if it knows the port.

**Steps**
1. In `src/server/origin.ts`, export `type AddressList = () => Outcome<string[]>` and `windowAddresses(address: string, port: number): string[]`, which gives `127.0.0.1:<port>`, `localhost:<port>`, and the listen address with its port.
2. Export `checkSource(headers: Headers, addresses: AddressList): Outcome<true, "origin-not-permitted">`. The `Host` must be in the list. If `Origin` is there, it must be `http://` with an entry of the list. An absent `Origin` is permitted. The text `null` is not in the list.
3. If `addresses()` gives `failure` or `unknown`, `checkSource` returns `failure("origin-not-permitted", ...)` with the cause.
4. In `src/server/server.ts`, run `checkSource` before each route other than `GET /health`: `/api/`, `/login` and `/ws/`. A refusal has the status 403 and the error fields. `startServer` gets the optional option `addresses: AddressList` with `windowAddresses` as its default.
5. Send no header whose name starts with `Access-Control-`. An `OPTIONS` request gets 405 with `verb-not-correct`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-6: a foreign Host or Origin gives 403` | `src/server/origin.test.ts` | A call with the correct token and the `Host` `evil.example`, then with the `Origin` `http://evil.example`, then with the `Origin` of the same address and a different port: each gives 403, and the target gets no call. |
| `API-7: no answer lets a different site read it` | same | A preflight, a call and a form to `/login` with a foreign `Origin` give answers without a header `Access-Control-*`. |
| `API-8: an address list that cannot be read refuses protected routes` | same | With an `AddressList` that fails, a call with the `Origin` of the window and `POST /login` give 403, and `GET /health` answers. With the list restored, a call without `Origin` gives 200. |

**Acceptance**

```sh
bun test src/server/origin.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 3 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `checkSource` runs before the credential check and before the body is read.
- [ ] The compare of `Host` does not depend on capital letters.

**Out of scope.** The addresses of previews (M4-S9). They have a different port and stay refused.

### M3-S1-T06 Exchange a sign-in code for the token

- Size: medium
- Depends on: M3-S1-T05
- Implements: API-3, API-9, API-58, CMP-14
- Read: docs/specs/interfaces/server-interface.md section 4 "Credentials" and table 1
- Files: create `src/server/sign-in.ts`; create `src/server/sign-in.test.ts`; change `src/server/server.ts`; change `src/server/calls.ts`

**Goal.** A client gets a sign-in code with the token, and a browser exchanges it one time for the token.

**Steps**
1. In `src/server/sign-in.ts`, export `CODE_LIFETIME_MS = 600000` (CMP-14), `EXCHANGES_PER_MINUTE = 10` (API-58) and `class SignInCodes` with a constructor for `Clock` and `IdSource`.
2. `issue(): string` makes a code from `ids.randomBytes(18)` as `base64url` without `=` and keeps its SHA-256 hash with the time. Codes are in memory only, thus a restart ends them.
3. `exchange(code: string, sourceAddress: string): Outcome<true, "code-not-valid" | "rate-limit">`. Count the try first. The try number 11 of one source address in 60 seconds gives `rate-limit`, also for a correct code. A correct code is deleted before the function returns.
4. `POST /api/login.code` with the token answers `{"result":{"code":"..."}}`. This is the one method that the server answers itself (CMP-4). Define it with `defineMethod` of `src/shared/api/method.ts`, class `read`.
5. `POST /login` accepts only `application/json` with `{"code":"..."}` and needs no token. It answers `{"token":"..."}`. A refused code gives 401. The rate limit gives 429 with the header `Retry-After` in seconds. The token state `closed` gives 500 with `file-not-readable` and its cause, and does not use up the code.
6. The two answers have the header `Cache-Control: no-store` (API-9).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-3 CMP-14: a code gives the token exactly one time` | `src/server/sign-in.test.ts` | The first exchange gives the field `token`. The second gives 401. Two exchanges of one new code at the same time give exactly one token. |
| `CMP-14: a code ends after 10 minutes` | same | With the test clock at 599999 ms the code is valid, and a new code at 600000 ms gives 401. |
| `API-34: a code has 18 random bytes as base64url` | same | The recorded read has 18 bytes, and the code matches `^[A-Za-z0-9_-]{24}$`. |
| `API-58: exchange 11 of one address in a minute is refused` | same | After 10 incorrect codes, a correct code gives 429 with `Retry-After`. After 60 seconds on the test clock, a correct code gives the token. A different source address was never refused. |
| `API-9: answers with a token or a code are not cached` | same | The answers of `login.code` and `/login` have `Cache-Control: no-store`. |
| `API-7: a form cannot use up a code` | same | A form post to `/login` gives 400, and the code is valid after it. |
| `API-35: a token that cannot be read refuses the sign-in with the cause` | same | With the state `closed`, `/login` gives 500 with the cause, and the contact file is unchanged. |

**Acceptance**

```sh
bun test src/server/sign-in.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 7 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] No log line contains a code or the token.
- [ ] `/login` has the origin check of `src/server/origin.ts`.

**Out of scope.** The page that removes the code from the browser history (API-4, M4-S2).

### M3-S1-T07 Accept WebSockets with the correct token

- Size: medium
- Depends on: M3-S1-T06
- Implements: CMP-13, API-5
- Read: docs/specs/interfaces/server-interface.md section 4 "Credentials" and table 1
- Files: create `src/server/sockets.ts`; create `src/server/sockets.test.ts`; change `src/server/server.ts`

**Goal.** A WebSocket opens only with the correct token, and the token is never in the answer.

**Steps**
1. In `src/server/sockets.ts`, export `type SocketRoute = { open(socket, query: URLSearchParams): void; message(socket, data: string | Uint8Array): void; close(socket): void }` and `type SocketRoutes = Map<string, SocketRoute>`. `startServer` gets the option `sockets: SocketRoutes`, which is empty by default.
2. Export `checkProtocols(header: string | null, token: TokenState): Outcome<true, "token-not-valid">`. The header `Sec-WebSocket-Protocol` must have exactly two values: `mindhead`, then the token. Compare with `Secret.equals`. The state `closed` refuses.
3. For a route below `/ws/`, run `checkSource` of `src/server/origin.ts`, then `checkProtocols`, then look for the route. The refusals are 403, 401 and 404 with the error fields, before the upgrade.
4. Upgrade with the answer header `Sec-WebSocket-Protocol: mindhead`. Select no other value.
5. Put a top handler around `open`, `message` and `close` of a route. An exception is logged with the level `error` and closes only this socket with the code 1011.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-13: only the correct token opens a WebSocket` | `src/server/sockets.test.ts` | With a test route that sends back each message, the correct token opens and answers. An incorrect token, no token, an empty token and the token state `closed` each fail. |
| `API-5: the server selects only mindhead` | same | A raw socket reads the handshake. The selected subprotocol is `mindhead`, and the token is in no header of the answer. |
| `API-6: a WebSocket with a foreign origin gives 403` | same | A foreign `Host` and a foreign `Origin` each give 403 before the upgrade. |
| `CMP-38: an error in one WebSocket does not close the others` | same | A route that throws for one message closes that socket. A second socket and a call still work. |

**Acceptance**

```sh
bun test src/server/sockets.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] An unknown route below `/ws/` gives 404 and no upgrade.
- [ ] The product registers no socket route in this sprint.

**Out of scope.** `/ws/terminal` (M3-S2) and `/ws/events` (M4-S1). The size and backlog limits (M4-S1).

### M3-S1-T08 Record each change and answer its repeat

- Size: medium
- Depends on: M3-S1-T04
- Implements: API-15, API-16, API-17
- Read: docs/specs/interfaces/server-interface.md section 4 "Repeat of a change"; docs/build/conventions.md section 5.4
- Files: create `src/controller/server-interface/changes.ts`; create `src/controller/server-interface/changes.test.ts`; create `src/controller/server-interface/call-target.ts`; create `src/controller/server-interface/call-target.test.ts`

**Goal.** The controller answers calls through a table of handlers, and a change with the same operation identifier has one effect.

**Steps**
1. In `call-target.ts`, export `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<Found<unknown>, ErrorCode>> }` and `createCallTarget(controller, handlers: Map<string, Handler>): CallTarget`. The types `CallContext` and `CallTarget` are in `src/shared/api/method.ts`, `ErrorCode` in `src/shared/api/errors.ts`.
2. A method of the class `read` runs its handler directly. Each other class goes through `runChange`. A method without a handler gives `failure("function-not-available", ...)`.
3. In `changes.ts`, export `runChange(store, clock, method, params, context, handler): Promise<Outcome<unknown, ErrorCode>>`. It uses `runOperation` of `src/controller/store/` (to find it, `bun run trace STO-5` prints the test file adjacent to it) and the record kind Operation of table 6 of Data model: method, SHA-256 of the parameters as canonical JSON, intention, result or the mark `not known`.
4. A context without `operation` gives `failure("operation-id-absent", ...)`. A recorded identifier with a different method or a different hash gives `failure("operation-id-reused", ...)` and runs nothing (API-17).
5. For a recorded identifier with a result, return the result. If the same operation runs in this process, wait for its end and return its result.
6. For a recorded intention without a result (an earlier process ended), call `examine`. `found: true` records and returns the item. `found: false` runs the handler. `failure`, `unknown` or no `examine` records `not known` and returns `unknown("interrupted", ...)` without a run.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-15: the intention is stored before the start and the result after the end` | `src/controller/server-interface/changes.test.ts` | A handler that reads the store sees the intention without a result. After it, the record has the result. |
| `API-16: a repeat returns the recorded result` | same | Two calls with the same identifier run the handler one time and give equal results. Two calls at the same time also run it one time. |
| `API-16: a repeat after an interruption examines the effect` | same | With a stored intention and a new store object, `examine` with `found: true` gives the item and no run, `found: false` gives one run, and `unknown` gives `unknown` and no run. |
| `API-17: a different method or parameter cannot use the identifier` | same | The second call gives `operation-id-reused`, and its handler does not run. |
| `API-16: a read needs no operation identifier` | `src/controller/server-interface/call-target.test.ts` | A `read` method runs two times and writes no record. A `record` method without an identifier gives `operation-id-absent`. |

**Acceptance**

```sh
bun test src/controller/server-interface/changes.test.ts src/controller/server-interface/call-target.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] No handler writes an Operation record itself.
- [ ] The parameters are in the record as a hash and not as text, because they can contain a secret.

**Out of scope.** The age limits of an identifier (API-47, API-48) and the full test of API-39 (M4-S1).

**Common mistakes.** Do not run the handler again after `unknown` from `examine`. Not known is not absent.

### M3-S1-T09 Add the client of the server for the command line

- Size: medium
- Depends on: M3-S1-T08
- Implements: API-2, API-14
- Read: docs/specs/interfaces/server-interface.md section 4 "Credentials" and "Calls, results and errors"
- Files: create `src/cli/api-client.ts`; create `src/cli/api-client.test.ts`; create `src/testing/drop-answer-proxy.ts`; change `src/server/calls.ts`

**Goal.** One module sends each call of the command line and never reads a lost answer as a success or a failure.

**Steps**
1. In `src/cli/api-client.ts`, export `type Connection = { address: string; token: Secret }` and `createApiClient(connection: Connection, ids: IdSource, clock: Clock): ApiClient`. The client identifier is 32 random hexadecimal digits, one for each client object.
2. `ApiClient.call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }>`. Send `Authorization: Bearer <token>`, `Mindhead-Version: 1`, `Mindhead-Client`, and `Mindhead-Operation` only for a method whose class in `METHODS` is not `read`. The time limit is 60000 ms if the caller gives none.
3. Export `newOperationId(clock: Clock, ids: IdSource): string`: 32 hexadecimal digits, of which the first 12 are the time in milliseconds (table 1 of Data model).
4. `success` only for the status 200 with a body that has `result` and agrees with the result schema of the method. `failure` only for an `error` that agrees with `apiErrorSchema` and has `outcome: "failure"`; its reason is the code. `outcome: "not known"` gives `unknown`.
5. No connection gives `unknown("no_answer", ...)`, a time limit `unknown("timeout", ...)`, a connection that ends in the answer `unknown("connection_lost", ...)`, and each other body `unknown("bad_answer", ...)`.
6. In `src/server/calls.ts`, put the headers `Mindhead-Client` and `Mindhead-Operation` into `CallContext`. The value of an absent client header is the empty text.
7. In `src/testing/drop-answer-proxy.ts`, export `startDropAnswerProxy(target: string, mode: "before" | "middle"): Promise<{ address: string; seen: { method: string; operation?: string }[]; dropNext(count: number): void; close(): Promise<void> }>`. It passes requests on and cuts the next `count` answers before the first byte or in the middle.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `API-2: a call has the credential in its header and not in its address` | `src/cli/api-client.test.ts` | The proxy sees `Authorization: Bearer <token>`. The path contains no token. |
| `API-14: a lost answer is not known` | same | With the modes `before` and `middle`, a change gives `unknown`, and the target ran one time. |
| `API-14: an incorrect answer is not known` | same | A 200 answer with `{}`, with text and with a result of an incorrect type each give `unknown` with `bad_answer`. |
| `API-14: the outcome of an error decides` | same | An error with `failure` gives `failure` with its code. An error with `not known` gives `unknown`. |

**Acceptance**

```sh
bun test src/cli/api-client.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] No other file below `src/cli/` calls `fetch`.
- [ ] The token goes into the header with `reveal()` at one place only.

**Out of scope.** The search for the server and the retry of a change (M3-S2). The agreement on a version with `hello` (M4-S1).

### M3-S1-T10 Give the state of hosts, projects and workspaces

- Size: medium
- Depends on: M3-S1-T08
- Implements: CMP-16, CMP-41
- Read: docs/specs/interfaces/server-interface.md table 4, table 16 rows `Host`, `Project`, `Workspace`, and table 17 rows `state`, `agent.seen`
- Files: create `src/shared/api/state.ts`; create `src/controller/server-interface/state.ts`; create `src/controller/server-interface/state.test.ts`; change `src/server/serve.ts`; change `src/server/serve.test.ts`

**Goal.** A client gets the hosts, the projects, the workspaces and the seen marks of the store with one call.

**Steps**
1. In `src/shared/api/state.ts`, define the method `state` (class `read`) with the result `{ revision: string; objects: { host: Host[]; project: Project[]; workspace: Workspace[]; seenMark: { workspaceId: string; turn: number; at: number }[] } }`. The fields of the three types are those of table 16. Fields without data yet are absent, not empty.
2. Define `agent.seen` (class `record`) with `{ id: string; turn: number }` and the result `{ at: number }`.
3. In `src/controller/server-interface/state.ts`, export `stateHandlers(controller): Map<string, Handler>`. `state` reads the records of M0-S3 and the shown state of a workspace from the function of M2-S7 (to find it, `bun run trace LFC-7` prints the test file adjacent to it). A bad record is left out and does not stop the answer.
4. `revision` is the SHA-256 of the objects as canonical JSON. It identifies this version of the state. M4-S1 replaces it with a counter.
5. `agent.seen` writes the record Seen mark (key: workspace) with the turn and `clock.now()`. A turn that is lower than the stored one changes nothing and returns the stored time.
6. In `serveController`, make the call target with `createCallTarget(controller, handlers)` of `src/controller/server-interface/call-target.ts`. Export `productHandlers(controller): Map<string, Handler>` from `src/controller/server-interface/state.ts` as the one place that joins the handlers of all domains.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-16: the state has the hosts, projects and workspaces of the store` | `src/controller/server-interface/state.test.ts` | With one record of each kind, the three lists have the three identifiers. After a change of a name, the revision is different. |
| `CMP-16: a bad record does not hide the others` | same | With one bad workspace record in the store file, the answer has the good workspace. |
| `CMP-16: a client reads the state through the server` | `src/server/serve.test.ts` | `createApiClient` with the data of the contact file calls `state` and gets the project of the store. |
| `CMP-41: the seen mark stays after a restart` | same | `agent.seen` with the turn 3, then a new controller on the same store. `state` has the turn 3 with the same time. |

**Acceptance**

```sh
bun test src/controller/server-interface/state.test.ts src/server/serve.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `state` contains no file, no diff and no conversation.
- [ ] The lists come from the store. A failed read of a host changes no list to empty.

**Out of scope.** The other rows of table 4, updates and `/ws/events` (M4-S1). The list of finished agents in the window (M4-S4).

### M3-S1-T11 Add the demonstration of the server

- Size: small
- Depends on: M3-S1-T06, M3-S1-T07, M3-S1-T09, M3-S1-T10
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m3-s1.ts`

**Goal.** One script shows the access rules, a change that is repeated, and a restart.

**Steps**
1. Create the script with a temporary `MINDHEAD_HOME`. It starts the controller and calls `serveController` of `src/server/serve.ts` with port 0. It prints `STEP <n> OK: <text>` for each step and exits with 1 at the first step that fails.
2. Step 1 prints the answer of `/health` and the mode of the server contact file. Step 2 sends `state` without a token and with the token, and prints 401 and 200. Step 3 opens a WebSocket on `/ws/none` with an incorrect token and prints 401.
3. Step 4 gets a code and exchanges it two times, and prints 200 and 401. Step 5 sends `state` with the `Origin` `http://evil.example` and prints 403.
4. Step 6 sends `agent.seen` for a workspace record two times with one operation identifier and prints that the two results are equal. Step 7 stops the server and the controller, starts them again, and prints that the old token still works.
5. Print `M3-S1 DEMO PASSED` as the last line and remove the temporary directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |

**Acceptance**

```sh
bun scripts/dev/demo-m3-s1.ts
bun run check
```

Expected: the script prints seven lines `STEP <n> OK` and `M3-S1 DEMO PASSED`; `bun run check` exits with 0.

**Done when**
- [ ] The script prints no token and no code.
- [ ] The script leaves no process and no directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| CMP-16 | The window gets the three kinds of objects through the server in a new browser session. | M4-S2 |
| CMP-17 | The window keeps the view preferences in the local storage. There is no window before M4-S2. | M4-S2 |
| CMP-40 | The local storage has only view preferences and text that was not sent. | M4-S2 |
| CMP-41 | A second browser shows the same seen mark. | M4-S4 |
| CMP-42 | Demo mode makes a new server token at each start. The procedures of CMP-12, CMP-13 and CMP-37 run again in demo mode. | M6-S3 |
| CMP-43 | The window keeps the token only in the session storage of its tab. | M4-S2 |
| API-2 | The state connection of the window offers `mindhead` and the token. The terminal connection of the CLI is in M3-S2. | M4-S2 |
| API-4 | The window removes the code from the browser history. | M4-S2 |
| API-12 | The status `413` occurs for a body above the size limit. | M4-S1 |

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
