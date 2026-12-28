# M6-S3 Demo mode

Milestone: M6 release
Sprint: M6-S3
Depends on: M6-S2
Requirements: DMO 1-40
Specifications: docs/specs/window/demo-mode.md
Tasks: 18
New dependencies: none

## Goal

A person looks at the whole window with sample data, without an engine, a login or a project.
Demo mode uses the server and the window of the product and replaces only the controller.
It touches nothing of a real installation, and it never reports a success that did not occur.

## Prerequisites

```sh
bun run check
bun run trace CMP-4
bun run trace CMP-42
bun run trace PRV-1
```

Expected: exit code 0; at least one test for CMP-4 (a valid call goes to the controller, M3-S1), CMP-42 and PRV-1 (the preview proxy, M4-S9).

The command that starts demo mode is `mindhead serve --demo` (table 1 of Command line). There is no command `mindhead demo`.

## Deliveries

- D1: `mindhead serve --demo` starts a server with its own token and prints a sign-in link (M6-S3-T01, M6-S3-T01b, M6-S3-T02, M6-S3-T03).
- D2: Demo mode reads and writes nothing of a real installation (M6-S3-T03, M6-S3-T12, M6-S3-T13).
- D3: Demo mode uses the same window code and the same catalog (M6-S3-T01, M6-S3-T06, M6-S3-T06b, M6-S3-T07, M6-S3-T08, M6-S3-T09).
- D4: The sample data has each state, each needs list entry and no private data (M6-S3-T04, M6-S3-T05, M6-S3-T11).
- D5: Terminals and the preview obey DMO-23 to DMO-26, DMO-33, DMO-34 and DMO-39 (M6-S3-T10, M6-S3-T14).
- D6: A test controls the clock, the changes, a refusal, a delay and a loss of connection (M6-S3-T04, M6-S3-T15, M6-S3-T15b).

## Tasks

### M6-S3-T01 Serve one sample workspace through the server of the product

- Size: medium
- Depends on: none
- Implements: DMO-13
- Read: docs/specs/window/demo-mode.md section 4.1
- Files: create `src/controller/demo-mode/sample-controller.ts`; create `src/controller/demo-mode/start-demo.ts`; create `src/controller/demo-mode/start-demo.test.ts`; change `src/server/server.ts`; change `src/server/hello.ts`; change `src/server/serve.ts`
- Gives:
  - `SampleOptions` in `src/controller/demo-mode/sample-controller.ts`: `type SampleOptions = { clock: Clock; ids: IdSource; changes: "on" | "off" }`
  - `SampleController` in `src/controller/demo-mode/sample-controller.ts`: `type SampleController = { target: CallTarget; stateSource: StateSource; terminalSource: TerminalSource; stop(): void }`
  - `createSampleController` in `src/controller/demo-mode/sample-controller.ts`: `createSampleController(options: SampleOptions): SampleController`
  - `DemoOptions` in `src/controller/demo-mode/start-demo.ts`: `type DemoOptions = SampleOptions & { port?: number; serve: ServeSource; token?: Secret }`
  - `DemoServer` in `src/controller/demo-mode/start-demo.ts`: `type DemoServer = { server: SourceServer; token: Secret; stop(): Promise<void> }`
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>`
  - `ServerOptions.demo` in `src/server/server.ts`: `demo?: boolean // a member of ServerOptions`
  - `SourceServer` in `src/controller/demo-mode/start-demo.ts`: `type SourceServer = { address: string; port: number; url: string; stop(): Promise<void> }`
  - `ServeSource` in `src/controller/demo-mode/start-demo.ts`: `type ServeSource = (source: Omit<SampleController, "stop">, options: { address: string; port: number; token: Secret; demo: boolean; clock: Clock; ids: IdSource; logger: Logger }) => Promise<Outcome<SourceServer, "address-in-use" | "address-not-permitted">>`
  - `serveSource` in `src/server/serve.ts`: `const serveSource: ServeSource`
- Uses:
  - `ServerOptions` in `src/server/server.ts`: `type ServerOptions = { address?: string; port?: number; encryptedRoute?: boolean; clock: Clock; ids: IdSource; logger: Logger; token?: TokenState; target?: CallTarget; addresses?: AddressList; sockets?: SocketRoutes; versions?: readonly number[] }` (M4-S1-T03)
  - `CallTarget` in `src/shared/api/method.ts`: `interface CallTarget { call(method: string, params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T03)
  - `StateSource` in `src/shared/api/state.ts`: `interface StateSource { read(): StateObjects; onChange(run: () => void): () => void }` (M4-S1-T01)
  - `TerminalSource` in `src/shared/api/terminals.ts`: `interface TerminalSource { attach(workspaceId: string, terminal: string, listener: TerminalListener): Promise<Outcome<Attachment, "object-not-known" | "workspace-no-answer">> }` (M4-S5-T01)
  - `StateObjects` in `src/shared/api/state.ts`: `type StateObjects = Record<StateKind, { id: string }[]>` (M4-S1-T01)
  - `STATE_KINDS` in `src/shared/api/state.ts`: `const STATE_KINDS: readonly StateKind[]` (M4-S1-T01)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: { address?: string; port?: number; encryptedRoute?: boolean; handlers?: Map<string, Handler>; versions?: readonly number[] } & Partial<ServerParts>): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M4-S5-T01)
  - `StateFeed` in `src/server/state-feed.ts`: `class StateFeed { constructor(source: StateSource, clock: Clock, ids: IdSource); present(): { revision: string; objects: StateObjects }; since(revision: string | null): ServerMessage[]; subscribe(listener: (message: ServerMessage) => void): () => void }` (M4-S1-T02)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `startServer` in `src/server/server.ts`: `startServer(options: ServerOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted">>` (M3-S1-T01)

**Goal.** The server of the product serves one sample project and one sample workspace, and the only difference is the controller behind it.

**Steps**
1. In `sample-controller.ts`, export the types and `createSampleController`. `stateSource.read()` gives one host `This machine`, one project `teashop`, one `running` workspace `fix-checkout-total`, the object `server` with `demo: true`, and `[]` for each other kind of `STATE_KINDS`.
2. `target.call` answers the method `state` with the objects of `stateSource` and the revision `demo.1`. Each other method gives `failure("not-available-in-demo", "Demo mode cannot do this operation.")` for now. `terminalSource.attach` gives `failure("object-not-known", ...)`.
3. In `start-demo.ts`, export the types and `startDemoMode`. It calls `serve` with the sample controller, the address `127.0.0.1`, `demo: true` and a `Logger` that writes each entry as one JSON line on standard error. The caller passes `serveSource` as `serve`, because `src/controller/` cannot import `src/server/`.
4. In `server.ts`, add the option `demo` to `ServerOptions`, with the default `false`. In `hello.ts`, answer `POST /api/hello` with this value in the field `demo`. No other code of `src/server/` reads the option.
5. In `serve.ts`, export `serveSource`. Move the code of `serveController` that makes the `StateFeed`, the answer of `state` and the routes `/ws/events` and `/ws/terminal` into it, and let `serveController` use the same code. It calls `startServer` and writes no server contact file. The sign-in, the examination of the origin, the revisions and the check of the parameters stay as they are.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-13: the server gives the sample objects through the usual calls` | `src/controller/demo-mode/start-demo.test.ts` | `startDemoMode` with `serveSource` and the port 0. `POST /api/state` with the token and `Mindhead-Version: 1` has the status 200, one `workspace` with the name `fix-checkout-total`, and passes the result schema of `METHODS.get("state")`. A connection to `/ws/events` gets the same objects in the first message after `follow`. |
| `DMO-13: the version agreement tells the mode` | same | `POST /api/hello` with the token and `{ "versions": [1] }` gives `demo: true` for `startDemoMode` and `demo: false` for `startTestServer()`. |

**Acceptance**

```sh
bun test src/controller/demo-mode/start-demo.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/server/` has no branch on demo mode except the field of `/api/hello`.
- [ ] The controller of the product and the sample controller implement the same `CallTarget`, `StateSource` and `TerminalSource`.

**Common mistakes.** Do not write a second server for demo mode. A test in demo mode must examine the product (section 4.1).

**Out of scope.** The command (T01b). The default port (T02). The token and the sign-in link (T03).

### M6-S3-T01b Start demo mode with serve --demo

- Size: small
- Depends on: M6-S3-T01
- Implements: DMO-1
- Secondary: CLI-6
- Read: docs/specs/interfaces/command-line.md table 1 row `serve`; docs/specs/window/demo-mode.md section 4.5
- Files: change `src/cli/commands/serve.ts`; change `src/cli/commands/serve.test.ts`
- Gives:
  - `mindhead serve --demo` in `src/cli/commands/serve.ts`: `mindhead serve --demo [--port <port>]`
- Uses:
  - `SERVE_COMMANDS` in `src/cli/commands/serve.ts`: `const SERVE_COMMANDS: CommandSpec[]` (M3-S2-T02)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>` (M6-S3-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `serveSource` in `src/server/serve.ts`: `const serveSource: ServeSource` (M6-S3-T01)

**Goal.** `mindhead serve --demo` starts the window with sample data on a machine without an engine, a login and a network.

**Steps**
1. In `serve.ts`, add the option `--demo` to the command `serve`. Its branch comes first in `run`: it calls `startDemoMode` with `serveSource`, the system clock, the system identifier source and `changes: "on"`. It does not start the controller, open the store, read a settings file or make a directory.
2. It prints `Mindhead answers at <url>` on standard error, runs until `SIGINT` or `SIGTERM`, calls `stop()`, and gives the exit code 0.
3. In `validate`, refuse `--demo` together with `--listen`, `--encrypted-route` or `--new-controller` with `--demo cannot be used with <option>.` (CLI-6).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-1: demo mode starts without an engine, a login and a network` | `src/cli/commands/serve.test.ts` | `dist/mindhead serve --demo --port <free port>` runs with `PATH` set to an empty directory and `HOME` set to an empty directory. `GET /health` gives `mindhead`, `GET /` gives 200 with `text/html`, and after `SIGTERM` the exit code is 0 and `HOME` is still empty. |
| `CLI-6: an option of the real server is refused with --demo` | same | `runCli(["serve", "--demo", "--listen", "0.0.0.0"])` has the exit code 1 and `stderr` contains `--demo cannot be used with --listen.` |

**Acceptance**

```sh
bun test src/cli/commands/serve.test.ts
bun run check
```

Expected: `8 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The branch for `--demo` imports nothing from `src/controller/store/`.
- [ ] `mindhead help serve` has the option `--demo`.

**Common mistakes.** Do not write a second server for demo mode. A test in demo mode must examine the product (section 4.1).

### M6-S3-T02 Give demo mode its own address and port

- Size: medium
- Depends on: M6-S3-T01b
- Implements: DMO-2, DMO-3, DMO-4
- Read: docs/specs/window/demo-mode.md section 4.5, the last paragraph
- Files: change `src/controller/demo-mode/start-demo.ts`; create `src/controller/demo-mode/address.test.ts`; change `src/cli/commands/serve.ts`
- Gives:
  - `DEMO_PORT` in `src/controller/demo-mode/start-demo.ts`: `const DEMO_PORT = 4320 // DMO-3`
- Uses:
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>` (M6-S3-T01)
  - `SERVE_COMMANDS` in `src/cli/commands/serve.ts`: `const SERVE_COMMANDS: CommandSpec[]` (M3-S2-T02)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `serveSource` in `src/server/serve.ts`: `const serveSource: ServeSource` (M6-S3-T01)

**Goal.** Demo mode listens on `127.0.0.1:4320`, and stops with an error if the port is in use.

**Steps**
1. Export `DEMO_PORT = 4320 // DMO-3` from `start-demo.ts`. `startDemoMode` uses it if the option `port` is absent.
2. Pass the address `127.0.0.1` as a fixed value. `DemoOptions` has no member for the address (DMO-2), and a setting or an environment variable for the address of the server has no effect.
3. If `serve` gives `address-in-use`, `startDemoMode` gives `failure("port_in_use", ...)` and does not try a different port. The command prints `Demo mode did not start. Cause: a different program uses port <n>. Next step: run "mindhead serve --demo --port <other number>".` and gives the exit code 1 (DMO-4).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-3: the default port is 4320` | `src/controller/demo-mode/address.test.ts` | With a `serve` of the test that records its options, `startDemoMode` without `port` gives it `port: 4320` and `address: "127.0.0.1"`. |
| `DMO-2: demo mode listens on a loopback address only` | same | With `serveSource` and the port 0, the rows of `/proc/net/tcp` and `/proc/net/tcp6` that are new and have the state `0A` are exactly one, on `0100007F`. |
| `DMO-4: a used port gives an error and no other port` | same | A server of the test holds the port `n`. `runCli(["serve", "--demo", "--port", n])` has the exit code 1, and `stderr` contains `a different program uses port <n>`. No row with the state `0A` is new. |

**Acceptance**

```sh
bun test src/controller/demo-mode/address.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number 4320 is in one constant.
- [ ] The check for a second server of CLI-8 does not run for `--demo`.

### M6-S3-T03 Give demo mode a token of its own

- Size: medium
- Depends on: M6-S3-T02
- Implements: DMO-11, DMO-35, DMO-36, DMO-37
- Secondary: CMP-42
- Read: docs/specs/window/demo-mode.md section 4.1, the last two paragraphs; docs/specs/controller/components.md requirements CMP-12 to CMP-14, CMP-37 and CMP-42 with their rows in section 6
- Files: change `src/controller/demo-mode/start-demo.ts`; create `src/controller/demo-mode/token.test.ts`; change `src/cli/commands/serve.ts`
- Gives:
  - `DemoOptions` in `src/controller/demo-mode/start-demo.ts`: `type DemoOptions = SampleOptions & { port?: number; serve: ServeSource }`
- Uses:
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>` (M6-S3-T01)
  - `DemoServer` in `src/controller/demo-mode/start-demo.ts`: `type DemoServer = { server: SourceServer; token: Secret; stop(): Promise<void> }` (M6-S3-T01)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `SERVE_COMMANDS` in `src/cli/commands/serve.ts`: `const SERVE_COMMANDS: CommandSpec[]` (M3-S2-T02)
  - `DemoOptions` in `src/controller/demo-mode/start-demo.ts`: `type DemoOptions = SampleOptions & { port?: number; serve: ServeSource; token?: Secret }` (M6-S3-T01)
  - `serveSource` in `src/server/serve.ts`: `const serveSource: ServeSource` (M6-S3-T01)

**Goal.** Each start of demo mode has a new token, and the printed link gives the window access to it.

**Steps**
1. In `startDemoMode`, make the token with `parseSecret` from `ids.randomBytes(32)` as `base64url` without `=`, and give it to `serve` as `token`. Remove the member `token` of `DemoOptions`. Keep the token in memory only. Write no server contact file and read none.
2. In `serve.ts`, get a sign-in code with the method `login.code` through `createApiClient` and the token. Print on standard output the two lines `Demo mode. All data is sample data.` and `<url>/#code=<code>` (DMO-36). The link has the code and not the token.
3. Use the token check of the server without a change: each call and each WebSocket without this token is refused (DMO-37). `startDemoMode` accepts no token from the command line or the environment.
4. The log of the server goes to standard error, as M6-S3-T01 made it. A refused token gives an entry with the reason only: never log, store or send back the token that the client sent (DMO-11).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-35 CMP-42: two starts have different tokens` | `src/controller/demo-mode/token.test.ts` | Two calls of `startDemoMode` give different texts of `token`. A call of `state` at the second server with the token of the first one has the status 401. |
| `DMO-36: the printed link gives access one time` | same | `dist/mindhead serve --demo --port <free port>` prints the two lines. `POST /login` with the code of the link gives a `token` with which `state` has the status 200. A second `POST /login` with this code has the status 401. The output does not contain the token. |
| `DMO-37 CMP-42: a call and a WebSocket without the token are refused` | same | No header, `Bearer ` with an empty token and `Bearer x` each give the status 401 for `state`. An upgrade of `/ws/events` and of `/ws/terminal` with only the subprotocol `mindhead`, with an empty second value and with `x` each gives 401. |
| `DMO-11: a token of a real installation is not kept` | same | A client sends the token `real-token-value-0123456789`. The output of the process and each file below its `HOME` do not contain this text. |

**Acceptance**

```sh
bun test src/controller/demo-mode/token.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No file has the token of demo mode.
- [ ] Demo mode has no exception in the token check.

### M6-S3-T04 Make the sample data from one description

- Size: medium
- Depends on: M6-S3-T01
- Implements: DMO-6, DMO-16, DMO-31
- Read: docs/specs/window/demo-mode.md sections 4.2 and 4.6
- Files: create `src/controller/demo-mode/sample-data.ts`; create `src/controller/demo-mode/sample-project.ts`; create `src/controller/demo-mode/sample-data.test.ts`; change `src/controller/demo-mode/sample-controller.ts`; change `src/controller/demo-mode/start-demo.ts`
- Gives:
  - `SampleTerminal` in `src/controller/demo-mode/sample-data.ts`: `type SampleTerminal = { workspaceId: string; terminalId: string; cols: number; rows: number; chunks: { at: number; data: string }[] }`
  - `SampleData` in `src/controller/demo-mode/sample-data.ts`: `type SampleData = { objects: StateObjects; files: Record<string, Record<string, string>>; conversations: Record<string, unknown[]>; terminals: SampleTerminal[] }`
  - `makeSampleData` in `src/controller/demo-mode/sample-data.ts`: `makeSampleData(now: number, ids: IdSource): SampleData`
  - `checkSampleData` in `src/controller/demo-mode/sample-data.ts`: `checkSampleData(data: SampleData): Outcome<true, "sample_data_not_valid">`
  - `SampleOptions` in `src/controller/demo-mode/sample-controller.ts`: `type SampleOptions = { clock: Clock; ids: IdSource; changes: "on" | "off"; data?: SampleData }`
- Uses:
  - `createSampleController` in `src/controller/demo-mode/sample-controller.ts`: `createSampleController(options: SampleOptions): SampleController` (M6-S3-T01)
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>` (M6-S3-T01)
  - `StateObjects` in `src/shared/api/state.ts`: `type StateObjects = Record<StateKind, { id: string }[]>` (M4-S1-T01)
  - `STATE_KINDS` in `src/shared/api/state.ts`: `const STATE_KINDS: readonly StateKind[]` (M4-S1-T01)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `SampleController` in `src/controller/demo-mode/sample-controller.ts`: `type SampleController = { target: CallTarget; stateSource: StateSource; terminalSource: TerminalSource; stop(): void }` (M6-S3-T01)
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource` (M0-S1-T08)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The sample data is a description in the product, is checked at the start, and is the same for each start with the same clock.

**Steps**
1. In `sample-data.ts`, export the types and `makeSampleData`. `files` has the texts for each workspace and path. The function gives each time as `now` minus a duration, and each identifier from `ids`.
2. In `sample-project.ts`, describe three fictional projects: `teashop` (a web shop), `weather-station` (firmware) and `notes-api` (a service), with the hosts `This machine` and `garden-server`, and with 6 to 12 short files for each project. Write the text of the files by hand.
3. Export `checkSampleData`. It examines `{ revision: "demo.1", objects }` with the result schema of `METHODS.get("state")`. The message is `Sample data: <kind> <identifier>, field <field>: <text of the schema>` (DMO-16).
4. `startDemoMode` calls `checkSampleData` before the server listens, and gives its failure. `SampleOptions` gets the member `data`, so that a test can pass a damaged one.
5. The sample controller makes a `structuredClone` of the data at its start and changes only the copy (DMO-6). `read()` gives a copy too. It saves nothing.
6. With `changes: "on"`, a timer of `clock` moves two sample agents each 5 seconds: one between `working` and `idle`, one through its progress. With `"off"`, no timer starts.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-31: two starts with one clock give the same state` | `src/controller/demo-mode/sample-data.test.ts` | With `TestClock` at one time, new `SequenceIdSource` objects and `changes: "off"`, `JSON.stringify` of `read()` of two sample controllers is equal. After `advance(60000)`, the listener of `onChange` was called 0 times. |
| `DMO-6: a new start has the initial data` | same | The test changes a name in the objects of one `read()`. A second controller, and the next `read()` of the first one, have the initial name. |
| `DMO-16: data with an incorrect form stops the start` | same | A workspace with the state `runing` in `data` gives `failure` with `sample_data_not_valid` and a message that contains `workspace`, its identifier and `field state`. `serve` was called 0 times. |
| `DMO-31: with changes on, a sample agent moves with the clock` | same | After `advance(5000)`, the listener of `onChange` was called, and exactly one `agent.state` in `read()` is different. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-data.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `makeSampleData` calls no clock and no random source of its own.
- [ ] The check uses the schemas of the product, not a copy.

### M6-S3-T05 Complete the sample data

- Size: medium
- Depends on: M6-S3-T04
- Implements: DMO-28, DMO-29, DMO-30
- Read: docs/specs/window/navigation.md table 2; docs/specs/workspaces/lifecycle.md table 1; docs/specs/window/client-state.md tables 1 and 2
- Files: create `src/controller/demo-mode/sample-workspaces.ts`; create `src/controller/demo-mode/sample-tasks.ts`; create `src/controller/demo-mode/sample-inbox.ts`; create `src/controller/demo-mode/sample-coverage.test.ts`; change `src/controller/demo-mode/sample-data.ts`
- Gives: none
- Uses:
  - `SampleData` in `src/controller/demo-mode/sample-data.ts`: `type SampleData = { objects: StateObjects; files: Record<string, Record<string, string>>; conversations: Record<string, unknown[]>; terminals: SampleTerminal[] }` (M6-S3-T04)
  - `makeSampleData` in `src/controller/demo-mode/sample-data.ts`: `makeSampleData(now: number, ids: IdSource): SampleData` (M6-S3-T04)
  - `checkSampleData` in `src/controller/demo-mode/sample-data.ts`: `checkSampleData(data: SampleData): Outcome<true, "sample_data_not_valid">` (M6-S3-T04)
  - `AGENT_STATES` in `src/shared/agent-status.ts`: `const AGENT_STATES: readonly ["starting", "working", "idle", "waiting", "signed-out", "limited", "failed", "exited", "unknown"]` (M2-S5-T13b)
  - `INBOX_KINDS` in `src/shared/inbox.ts`: `const INBOX_KINDS: readonly { kind: string; group: 1 | 2 | 3 | 4; words: string }[]` (M4-S4-T02)
  - `InboxEntry` in `src/shared/inbox.ts`: `type InboxEntry = { id: string; kind: string; group: 1 | 2 | 3 | 4; at: number; cause?: string; projectId?: string; workspaceIds: string[]; taskIds: string[]; countsFrom?: number; [field: string]: unknown }` (M4-S3-T04)
  - `PortsView` in `src/shared/ports.ts`: `type PortsView = { known: true; ports: WorkspacePort[] } | { known: false; cause: string }` (M6-S1-T04)
  - `serialDevices` in `src/shared/api/types.ts`: `serialDevices: { known: boolean; cause?: string } // a field of the object server of the state, an addition to the specification` (M6-S2-T05b)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)

**Goal.** The sample data shows each state and each needs list entry of the product, and the rare values that a page must survive.

**Steps**
1. In `sample-workspaces.ts`, describe one workspace for each state of table 1 of Lifecycle (the six of the field `state` of `workspaceKind`, and `unreachable` in the field `shown`), one adopted, one archived, one with a network fault, and one `running` workspace for each word of `AGENT_STATES`. Give each one a name of its work, for example `fix-checkout-total`.
2. Give the hosts the three states `online`, `connecting` and `offline`, and one `online` host with `containersKnown: false`.
3. In `sample-tasks.ts`, describe one goal of `teashop` with one task for each of the status words `planned`, `started`, `done` and `dropped`, and a dependency of the `planned` one on the `started` one.
4. In `sample-inbox.ts`, describe one entry for each item of `INBOX_KINDS`, which are the 20 rows of table 2 of Navigation, with its group and the fields that its action needs.
5. Add the special values (DMO-30): a workspace name of 60 characters, a project without workspaces and without tasks, one workspace whose checkpoint list fails with `The snapshot store is not readable.`, one usage figure that is not known, one workspace with `ports` `{ known: false, cause: "The link is down." }`, and the object `server` with `serialDevices` `{ known: false, cause: "EACCES" }`.
6. In the test, take the lists of states from the constants of the product, so that a new state fails the test until the sample data has it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-28: each state of a workspace, a host and a task is there` | `src/controller/demo-mode/sample-coverage.test.ts` | Each word that the schema of `workspaceKind` permits for `state`, `unreachable`, `online`, `connecting`, `offline` and the four status words is in at least one object. One workspace each has `controlled: false`, `archivedAt` and `route: "fail"`, and one host has `containersKnown: false`. |
| `DMO-28: each agent state is there` | same | For each word of `AGENT_STATES`, one workspace has the state `running` and this `agent.state`. |
| `DMO-29: each entry of the needs list is there` | same | The kinds of the `inboxEntry` objects are exactly the values of `kind` in `INBOX_KINDS`, and there are 20. |
| `DMO-30: the special values are there` | same | One workspace name has 60 characters. One project has 0 workspaces. One workspace has `ports.known` `false`. One `usage` object has no figure, and one `inboxEntry` of a failed start has a `cause`. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-coverage.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No list of states is copied into the test.
- [ ] `checkSampleData` passes for the complete data.

**Common mistakes.** Do not invent a state for the demo. Each object must be one that the product can have.

### M6-S3-T06 Answer each read from the sample data

- Size: medium
- Depends on: M6-S3-T05
- Implements: DMO-14
- Read: docs/specs/window/demo-mode.md section 4.3 with table 1; docs/specs/interfaces/server-interface.md tables 5 to 14, columns "Method" and "Class"
- Files: create `src/controller/demo-mode/operations.ts`; create `src/controller/demo-mode/sample-reads.ts`; create `src/controller/demo-mode/sample-reads.test.ts`; change `src/controller/demo-mode/sample-controller.ts`
- Gives:
  - `SAMPLE_OPERATIONS` in `src/controller/demo-mode/operations.ts`: `const SAMPLE_OPERATIONS: Record<string, "read" | "change" | "unsupported">`
  - `answerRead` in `src/controller/demo-mode/sample-reads.ts`: `answerRead(method: string, params: unknown, data: SampleData): Outcome<unknown, ErrorCode>`
- Uses:
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `SampleData` in `src/controller/demo-mode/sample-data.ts`: `type SampleData = { objects: StateObjects; files: Record<string, Record<string, string>>; conversations: Record<string, unknown[]>; terminals: SampleTerminal[] }` (M6-S3-T04)
  - `createSampleController` in `src/controller/demo-mode/sample-controller.ts`: `createSampleController(options: SampleOptions): SampleController` (M6-S3-T01)
  - `CallTarget` in `src/shared/api/method.ts`: `interface CallTarget { call(method: string, params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T03)

**Goal.** Each method of the server interface has one defined behavior in demo mode, and each read has an answer from the sample data.

**Steps**
1. In `operations.ts`, export `SAMPLE_OPERATIONS` with one written entry for each method of `METHODS`. Each method with the class `read` is `read`, with the exceptions `login.found` and `login.models`, which are `unsupported`. `effect.get` is `unsupported` too.
2. These methods are `change`: `agent.seen`, `record.delete`, `setting.put`, `log.level`, `search.forget`, `project.update`, `workspace.rename`, `workspace.pin`, `removal.delete`, `queue.add`, `queue.update`, `queue.hold`, `queue.move`, `queue.delete`, `queue.clear`, `queue.putBack`, `queue.pause`, `file.write`, `note.add` and `note.delete`.
3. These are `change` too: `inbox.answer`, `inbox.skill`, `inbox.address`, `skill.update`, `template.put`, `template.delete`, `command.put`, `command.delete`, `schedule.put`, `schedule.delete`, `usage.bias`, `usage.resetBias`, `usage.interface`, `preview.open` and `preview.close`. Each other method is `unsupported`.
4. In `sample-reads.ts`, export `answerRead`. It answers each `read` method from the sample data. An absent object gives `object-not-known`. `search` finds the words of the request in the sample conversations. `log.read` gives an empty list with `more: false`.
5. `target.call` of the sample controller sends a `read` to `answerRead`. A `change` and an `unsupported` method give `not-available-in-demo` until T07 and T08.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-14: each method of the interface has one type in demo mode` | `src/controller/demo-mode/sample-reads.test.ts` | The sorted keys of `SAMPLE_OPERATIONS` are equal to the sorted keys of `METHODS`. |
| `DMO-14: each read gives a result with the correct form` | same | The test has one row with parameters for each `read` method; a method without a row fails the test. Each call gives `success`, and the value passes the `result` schema of the method. |
| `DMO-14: an absent object gives a defined error` | same | `file.read` for the workspace `0000000000` gives `failure` with `object-not-known`. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-reads.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No method gives a success without an effect.
- [ ] The check of parameters is not in `src/controller/demo-mode/`.

**Common mistakes.** A later card that adds a method to `METHODS` adds its entry here too: the first test fails without it.

### M6-S3-T06b Compare the server interface in both modes

- Size: small
- Depends on: M6-S3-T06
- Implements: DMO-15
- Secondary: DMO-13
- Read: docs/specs/window/demo-mode.md section 4.1 and requirements DMO-13 and DMO-15
- Files: create `src/testing/server-interface-cases.ts`; create `src/server/server-interface.test.ts`
- Gives:
  - `SERVER_CASES` in `src/testing/server-interface-cases.ts`: `const SERVER_CASES: { name: string; run(server: { url: string; token: string }): Promise<{ status: number; code?: string; fields: string[] }> }[]`
- Uses:
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>` (M6-S3-T01)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `API_VERSIONS` in `src/shared/api/version.ts`: `const API_VERSIONS: readonly number[]` (M4-S1-T03)
  - `serveSource` in `src/server/serve.ts`: `const serveSource: ServeSource` (M6-S3-T01)

**Goal.** One list of requests gets the same status, error code and fields from the product and from demo mode.

**Steps**
1. In `server-interface-cases.ts`, export `SERVER_CASES` with these nine names: `correct call` (`state`), `unknown method` (`no.such`), `GET` (`GET /api/state`), `damaged JSON` (the body `{`), `missing parameter` (`file.read` with `{}`), `incorrect type` (`file.read` with `id: 5`), `no token`, `no version` (without the header `Mindhead-Version`) and `state connection`.
2. Each case except `no version` sends `Mindhead-Version: 1`. `fields` has the sorted keys of the answer: of `result` for a success, and of `error` for an error. `state connection` opens `/ws/events?version=1` and sends `follow`: the status is 101 and `fields` has the keys of the first message.
3. In the test, run each case against `startTestServer()` and against `startDemoMode` with `serveSource`, and compare the two values.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-13 DMO-15: the same requests get the same form of answer in both modes` | `src/server/server-interface.test.ts` | For each entry of `SERVER_CASES`, the two values are equal, and the test prints the name of an entry that differs. The statuses are, in the sequence of step 1: 200, 404, 405, 400, 400, 400, 401, 409, 101. |
| `DMO-15: the list has each case one time` | same | `SERVER_CASES` has 9 entries with 9 different names. |

**Acceptance**

```sh
bun test src/server/server-interface.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The cases contain no text of demo mode.
- [ ] A new rule of the server for requests can be added as one entry of `SERVER_CASES`.

### M6-S3-T07 Change the sample data with revisions

- Size: medium
- Depends on: M6-S3-T06
- Implements: DMO-17, DMO-18
- Read: docs/specs/window/demo-mode.md section 4.3; docs/specs/interfaces/server-interface.md requirements API-23 and API-37
- Files: create `src/controller/demo-mode/sample-changes.ts`; create `src/controller/demo-mode/sample-changes.test.ts`; change `src/controller/demo-mode/sample-controller.ts`
- Gives:
  - `applyChange` in `src/controller/demo-mode/sample-changes.ts`: `applyChange(method: string, params: unknown, data: SampleData, clock: Clock, ids: IdSource): Outcome<unknown, ErrorCode>`
- Uses:
  - `SAMPLE_OPERATIONS` in `src/controller/demo-mode/operations.ts`: `const SAMPLE_OPERATIONS: Record<string, "read" | "change" | "unsupported">` (M6-S3-T06)
  - `SampleData` in `src/controller/demo-mode/sample-data.ts`: `type SampleData = { objects: StateObjects; files: Record<string, Record<string, string>>; conversations: Record<string, unknown[]>; terminals: SampleTerminal[] }` (M6-S3-T04)
  - `answerRead` in `src/controller/demo-mode/sample-reads.ts`: `answerRead(method: string, params: unknown, data: SampleData): Outcome<unknown, ErrorCode>` (M6-S3-T06)
  - `createSampleController` in `src/controller/demo-mode/sample-controller.ts`: `createSampleController(options: SampleOptions): SampleController` (M6-S3-T01)
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>` (M6-S3-T01)
  - `CallTarget` in `src/shared/api/method.ts`: `interface CallTarget { call(method: string, params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T03)
  - `StateSource` in `src/shared/api/state.ts`: `interface StateSource { read(): StateObjects; onChange(run: () => void): () => void }` (M4-S1-T01)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)

**Goal.** A change that reports a success is in the memory of the sample controller, goes to each window with a revision, and is there in each later read.

**Steps**
1. Export `applyChange`. Write one small function for each method with the type `change` in `SAMPLE_OPERATIONS`, except `file.write`, `preview.open` and `preview.close`. They stay `not-available-in-demo` until T09 and T14.
2. Each function changes the memory first and makes its result from the changed memory. A method without a state object changes what a `read` method gives.
3. Give the same error codes as the product: `revision-old` for an old queue revision, `name-in-use` for a used name, `object-not-known` for an absent object. A failure changes nothing.
4. After a success, the sample controller calls the listeners of `stateSource.onChange` before `call` returns. The server makes the revision, the update and the kept updates (DMO-17). The sample controller makes no revision.
5. Keep the result for each value of `context.operation` in a map. A repeat with the same operation gives the first result and no second change (API-37).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-18: each change is there in a later read` | `src/controller/demo-mode/sample-changes.test.ts` | The test has one row for each `change` method except the three of step 1, with its parameters and a `read` method or a state object, and the value that it must have after the call. A method without a row fails the test. |
| `DMO-17: each change arrives as an update with a revision` | same | Two connections to `/ws/events` of `startDemoMode` get one update after `workspace.rename`, with `from` and `revision`. After a new connection with the last revision, a second rename gives exactly one update. |
| `DMO-18: a repeat has no second effect` | same | Two calls of `queue.add` with the same `operation` give equal results, and the state has one new `queueEntry`. |
| `DMO-18: a refused change changes nothing` | same | `workspace.rename` to a used name gives `name-in-use`, and `JSON.stringify` of `read()` is equal to that before. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-changes.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each `change` method has one function and one row in the test.
- [ ] The sample controller has no code for revisions.

**Out of scope.** `file.write` (T09). The preview (T14).

### M6-S3-T08 Refuse what demo mode cannot do

- Size: small
- Depends on: M6-S3-T06
- Implements: DMO-19, DMO-20
- Read: docs/specs/window/demo-mode.md section 4.3; docs/specs/interfaces/server-interface.md table 27
- Files: change `src/controller/demo-mode/sample-controller.ts`; create `src/controller/demo-mode/unsupported.ts`; create `src/controller/demo-mode/unsupported.test.ts`
- Gives:
  - `refuseOperation` in `src/controller/demo-mode/unsupported.ts`: `refuseOperation(method: string): Outcome<never, "not-available-in-demo">`
- Uses:
  - `SAMPLE_OPERATIONS` in `src/controller/demo-mode/operations.ts`: `const SAMPLE_OPERATIONS: Record<string, "read" | "change" | "unsupported">` (M6-S3-T06)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `createSampleController` in `src/controller/demo-mode/sample-controller.ts`: `createSampleController(options: SampleOptions): SampleController` (M6-S3-T01)

**Goal.** An operation that needs a real controller fails with a clear message and changes nothing.

**Steps**
1. Export `refuseOperation`. The message is `Mindhead did not <operation>. Cause: demo mode has sample data and cannot do this operation. Next step: start Mindhead without --demo to do it.`
2. Take `<operation>` from one table `OPERATION_TEXTS` with an entry for each `unsupported` method, for example `workspace.create` is `start an agent`, `host.add` is `connect the host`, `login.start` is `sign in to the provider` and `inbox.publish` is `publish the branch`.
3. `target.call` reads the type of the method before it touches the data, and returns this refusal for `unsupported`. The server gives it the code `not-available-in-demo` with the status 500 and the outcome `failure` (table 28).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-19: each unsupported operation fails and changes nothing` | `src/controller/demo-mode/unsupported.test.ts` | For each `unsupported` method, `target.call` gives `failure` with `not-available-in-demo`. `JSON.stringify` of `read()` before and after all calls is equal, and the listener of `onChange` was called 0 times. |
| `DMO-20: the message names the operation and demo mode` | same | `OPERATION_TEXTS` has exactly the `unsupported` methods. Each message contains its text and `demo mode`, and no message contains the name of the method. |

**Acceptance**

```sh
bun test src/controller/demo-mode/unsupported.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No `unsupported` method can give `success`.
- [ ] Each message has the cause and the next step.

### M6-S3-T09 Save files in demo mode

- Size: small
- Depends on: M6-S3-T07
- Implements: DMO-21, DMO-22
- Read: docs/specs/window/demo-mode.md requirements DMO-21 and DMO-22; docs/specs/interfaces/server-interface.md rows `file.read` and `file.write`
- Files: create `src/controller/demo-mode/sample-files.ts`; create `src/controller/demo-mode/sample-files.test.ts`; change `src/controller/demo-mode/sample-controller.ts`; change `src/controller/demo-mode/sample-reads.ts`
- Gives:
  - `createSampleFiles` in `src/controller/demo-mode/sample-files.ts`: `createSampleFiles(files: Record<string, Record<string, string>>): SampleFiles // list(id, path), read(id, path), write(id, path, text, version), changed(id): { path: string; before: string; after: string }[]`
- Uses:
  - `SampleData` in `src/controller/demo-mode/sample-data.ts`: `type SampleData = { objects: StateObjects; files: Record<string, Record<string, string>>; conversations: Record<string, unknown[]>; terminals: SampleTerminal[] }` (M6-S3-T04)
  - `answerRead` in `src/controller/demo-mode/sample-reads.ts`: `answerRead(method: string, params: unknown, data: SampleData): Outcome<unknown, ErrorCode>` (M6-S3-T06)
  - `createSampleController` in `src/controller/demo-mode/sample-controller.ts`: `createSampleController(options: SampleOptions): SampleController` (M6-S3-T01)
  - `SAMPLE_OPERATIONS` in `src/controller/demo-mode/operations.ts`: `const SAMPLE_OPERATIONS: Record<string, "read" | "change" | "unsupported">` (M6-S3-T06)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)

**Goal.** A person saves a sample file, sees it again in a new window, and gets a conflict when two windows save.

**Steps**
1. Export `createSampleFiles` and use it for `file.list`, `file.read` and `file.write` in the sample controller. Each function returns `Outcome` with the codes `object-not-known`, `file-not-readable`, `path-not-permitted` and `file-conflict`.
2. The version of a file is the first 16 hexadecimal characters of the SHA-256 of its contents and a counter that grows with each write. Thus an equal text that was saved two times has two versions.
3. `write` compares the save version with the present version. If they differ, it gives `failure("file-conflict", "The file changed after you opened it.")` and changes nothing (DMO-22). If they agree, it stores the text and returns the path and the new version (DMO-21).
4. Refuse a path with `..` or a start with `/` with `path-not-permitted`. A file above 5 MiB, or a sum above 50 MiB, gives `parameter-not-valid` (additions to the specification).
5. After a write, `repo.status` and `repo.diff` of the workspace show the file as changed, with the initial text as the base.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-21: a saved file has its text and a new version` | `src/controller/demo-mode/sample-files.test.ts` | After `file.write` with `new text`, a second `file.read` gives `new text` and the version of the result of `file.write`. This version is not the first one. |
| `DMO-22: a write with an old version is a conflict` | same | Two clients read one version. The first write succeeds. The second gives `file-conflict`, and the text of the first one stays. |
| `DMO-21: the change list shows the saved file` | same | After one line `a` became `b`, `repo.status` has the path, and `repo.diff` contains the lines `-a` and `+b`. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-files.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No file of the machine is read or written.
- [ ] The conflict answer has the same fields as in the product.

### M6-S3-T10 Play the terminals of demo mode

- Size: medium
- Depends on: M6-S3-T03, M6-S3-T07
- Implements: DMO-23, DMO-24, DMO-25, DMO-26, DMO-39
- Read: docs/specs/window/demo-mode.md section 4.4
- Files: create `src/controller/demo-mode/sample-terminals.ts`; create `src/controller/demo-mode/sample-terminals.test.ts`; change `src/controller/demo-mode/sample-controller.ts`; create `src/testing/demo-page.ts`; create `tests/browser/demo-terminal.test.ts`
- Gives:
  - `createSampleTerminals` in `src/controller/demo-mode/sample-terminals.ts`: `createSampleTerminals(terminals: SampleTerminal[], clock: Clock, changes: "on" | "off"): TerminalSource`
  - `DEMO_TERMINAL_TEXT` in `src/controller/demo-mode/sample-terminals.ts`: `const DEMO_TERMINAL_TEXT = "No program runs in demo mode. Mindhead did not run this command."`
  - `openDemoPage` in `src/testing/demo-page.ts`: `openDemoPage(browser: BrowserTarget, options?: Partial<DemoOptions> & { width?: number; signedIn?: boolean }): Promise<{ page: Page; demo: DemoServer; close(): Promise<void> }>`
- Uses:
  - `SampleTerminal` in `src/controller/demo-mode/sample-data.ts`: `type SampleTerminal = { workspaceId: string; terminalId: string; cols: number; rows: number; chunks: { at: number; data: string }[] }` (M6-S3-T04)
  - `TerminalSource` in `src/shared/api/terminals.ts`: `interface TerminalSource { attach(workspaceId: string, terminal: string, listener: TerminalListener): Promise<Outcome<Attachment, "object-not-known" | "workspace-no-answer">> }` (M4-S5-T01)
  - `TerminalListener` in `src/shared/api/terminals.ts`: `interface TerminalListener { screen(snapshot: string, cols: number, rows: number): void; output(bytes: Uint8Array): void; ended(exitCode?: number): void; lost(why: "contact-lost" | "link-closed"): void }` (M4-S5-T01)
  - `Attachment` in `src/shared/api/terminals.ts`: `interface Attachment { write(bytes: Uint8Array): Promise<Outcome<true, string>>; resize(cols: number, rows: number): Promise<Outcome<true, string>>; detach(): void }` (M4-S5-T01)
  - `createSampleController` in `src/controller/demo-mode/sample-controller.ts`: `createSampleController(options: SampleOptions): SampleController` (M6-S3-T01)
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>` (M6-S3-T01)
  - `describeBrowser` in `src/testing/browser.ts`: `describeBrowser(subject: string, run: (browser: BrowserTarget) => void): void` (M4-S2-T02)
  - `BrowserTarget` in `src/testing/browser-target.ts`: `interface BrowserTarget { open(options?: BrowserOptions): Promise<{ page: Page; server: TestServer; close(): Promise<void> }>; pixelHash(page: Page): Promise<string> }` (M4-S2-T02)
  - `DemoOptions` in `src/controller/demo-mode/start-demo.ts`: `type DemoOptions = SampleOptions & { port?: number; serve: ServeSource }` (M6-S3-T03)
  - `DemoServer` in `src/controller/demo-mode/start-demo.ts`: `type DemoServer = { server: SourceServer; token: Secret; stop(): Promise<void> }` (M6-S3-T01)
  - `serveSource` in `src/server/serve.ts`: `const serveSource: ServeSource` (M6-S3-T01)

**Goal.** Each sample terminal has its own screen, shows typed characters, and tells after Enter that no program runs.

**Steps**
1. Export `createSampleTerminals`, and use it for `terminalSource` of the sample controller. `attach` of an identifier that is not in `terminals` gives `object-not-known`. `data` of a chunk is Base64, and `at` is its time in milliseconds after the start.
2. Keep one `Terminal` of `@xterm/headless` with `@xterm/addon-serialize` for each terminal identifier, as the supervisor does. A new client gets the present screen and then the output of this terminal only (DMO-23, DMO-24).
3. With `changes: "on"`, write the chunks at their times. With `"off"`, write all chunks at the start.
4. Input: write each printable character to the screen of its terminal. Backspace removes the last typed character. Enter writes a new line, the text `DEMO_TERMINAL_TEXT` and a new prompt line `$ ` (DMO-25, DMO-39). `Ctrl-C` clears the typed line.
5. Drop escape sequences of the input, and keep a maximum of 1024 typed characters for each line.
6. A resize changes the size of that terminal only.
7. Import nothing from `node:child_process` and do not use `Bun.spawn` in `src/controller/demo-mode/` (DMO-26).
8. In `demo-page.ts`, export `openDemoPage`. It starts `startDemoMode` with `serveSource`, the port 0, the system clock and `changes: "off"`, opens a page with `browser.open({ signedIn: false })`, and goes to `<url>/#code=<code>` with a code of `login.code`. With `signedIn: false`, it goes to `<url>/`. `close` ends the page and the server.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-23: input goes to its own terminal only` | `src/controller/demo-mode/sample-terminals.test.ts` | Three terminals have a listener. `write("abc")` in one gives `output` with `abc` at its listener. The other two listeners got 0 calls of `output`. |
| `DMO-24: each terminal has its own size and output` | same | After `resize(100, 30)` of one terminal, a new `attach` gives `screen` with 100 and 30 for it and the sizes of `terminals` for the others. The text of a chunk is in the `snapshot` of its own terminal only. |
| `DMO-39 DMO-25: typed characters show, and Enter gives the message` | same | After `write("0123456789")`, the `snapshot` of a new `attach` contains `0123456789` and not `DEMO_TERMINAL_TEXT`. After `write("\r")`, it contains the two. |
| `DMO-26: no code of demo mode can start a program` | same | No file below `src/controller/demo-mode/` contains `child_process`, `Bun.spawn` or an import of `src/controller/engine-results/` or `src/controller/transport/`. |
| `DMO-25 DMO-39: a person types in the browser and sees the message` | `tests/browser/demo-terminal.test.ts` | In `describeBrowser("demo terminal", ...)` with `openDemoPage`, the test opens the agent terminal of `fix-checkout-total` and types `ls`. The terminal shows `ls`. After Enter, it shows `DEMO_TERMINAL_TEXT`. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-terminals.test.ts
bun test tests/browser/demo-terminal.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The terminal connection uses the same frames as in the product.
- [ ] The message is in one constant.

### M6-S3-T11 Record terminals and scan them for secrets

- Size: medium
- Depends on: M6-S3-T05, M6-S3-T10
- Implements: DMO-27, DMO-40
- Read: docs/specs/window/demo-mode.md section 4.2
- Files: create `scripts/record-demo.ts`; create `scripts/scan-sample-data.ts`; create `scripts/scan-sample-data.test.ts`; create `src/controller/demo-mode/recordings/checkout.json`; change `src/controller/demo-mode/sample-data.ts`; change `package.json`
- Gives:
  - `Recording` in `src/controller/demo-mode/sample-data.ts`: `type Recording = { recordedAt: string; harness: string; cols: number; rows: number; chunks: { at: number; data: string }[]; conversation: unknown[] }`
  - `scanText` in `scripts/scan-sample-data.ts`: `scanText(path: string, text: string): { path: string; kind: string }[]`
  - `scripts/scan-sample-data.ts`: `bun scripts/scan-sample-data.ts [directory]`
- Uses:
  - `SampleData` in `src/controller/demo-mode/sample-data.ts`: `type SampleData = { objects: StateObjects; files: Record<string, Record<string, string>>; conversations: Record<string, unknown[]>; terminals: SampleTerminal[] }` (M6-S3-T04)
  - `SampleTerminal` in `src/controller/demo-mode/sample-data.ts`: `type SampleTerminal = { workspaceId: string; terminalId: string; cols: number; rows: number; chunks: { at: number; data: string }[] }` (M6-S3-T04)
  - `makeSampleData` in `src/controller/demo-mode/sample-data.ts`: `makeSampleData(now: number, ids: IdSource): SampleData` (M6-S3-T04)
  - `readConnection` in `src/cli/server-connection.ts`: `readConnection(directories: MindheadDirectories): Promise<Outcome<Found<ServerConnection>, "contact-file-not-readable">>` (M3-S2-T02)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M3-S3-T03)

**Goal.** The terminals and conversations of the sample data come from a recorded session, and a secret or a private name in the sample data stops each check of the project.

**Steps**
1. `scripts/record-demo.ts <workspace> <file>` finds the server with `readConnection`, opens `/ws/terminal` for the agent terminal of the workspace, and reads its messages for a maximum of 120 seconds or until `Ctrl-C`. It writes a `Recording` as JSON with `data` in Base64, and gets `conversation` with the method `activity.list`.
2. Make `recordings/checkout.json` with it from a workspace of the scripted harness whose prompt runs `ls`, `git log --oneline` and a test program of the project `teashop`. A person can replace it later with a session of a real harness.
3. In `sample-data.ts`, import the file as JSON, so that the product build contains it. It gives the terminal and the conversation of `fix-checkout-total`.
4. In `scan-sample-data.ts`, export `scanText`. The kind `secret` is: a private key header, `ghp_`, `github_pat_`, `glpat-`, `sk-`, `xox`, `AKIA` with 16 more characters, a JSON web token, `Bearer ` with 16 or more characters, and 20 or more characters after `token`, `secret`, `password` or `key` with `:` or `=`.
5. The kinds of private data are: `address`, an e-mail address outside `example.com`, `example.org` and `example.net`; `path`, a path `/home/<name>` or `/Users/<name>` with a name other than `agent`; and `ip`, an IPv4 address outside `127.0.0.0/8`, `192.0.2.0/24`, `198.51.100.0/24` and `203.0.113.0/24`.
6. The main part takes a directory, with the default `src/controller/demo-mode/`. It reads each file, joins the decoded chunks of a recording, removes the terminal sequences, scans the texts, and prints each finding as `<path>: <kind>` without the found text. One finding or more gives the exit code 1.
7. Add `&& bun scripts/scan-sample-data.ts` to the script `lint` of `package.json`. Thus `bun run check` stops at a finding (DMO-40).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-40: a false key in a recording is found` | `scripts/scan-sample-data.test.ts` | A copy of the directory has `"ghp" + "_" + "a".repeat(36)` in a Base64 chunk. The script has the exit code 1, prints `recordings/checkout.json: secret`, and its output does not contain the key. |
| `DMO-40: a key that is cut over two chunks is found` | same | The first 10 characters of the same key are at the end of one chunk and the others at the start of the next one. The exit code is 1. |
| `DMO-27: private names, addresses and paths are found` | same | `scanText` gives one finding each for `maria@mail.test`, `/home/maria/x` and `10.0.0.5`, with the kinds `address`, `path` and `ip`. It gives none for `sam@example.com`, `/home/agent/x` and `192.0.2.7`. |
| `DMO-27 DMO-40: the sample data has no finding` | same | The script without an argument has the exit code 0 and an empty output. |

**Acceptance**

```sh
bun test scripts/scan-sample-data.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `bun run lint` runs the scan.
- [ ] The recording is a text file below 1 MiB.
- [ ] `scripts/record-demo.ts` is not in the product build.

### M6-S3-T12 Show demo mode in the window

- Size: medium
- Depends on: M6-S3-T10
- Implements: DMO-5, DMO-10, DMO-38
- Read: docs/specs/window/demo-mode.md section 4.5; docs/specs/controller/components.md requirements CMP-17, CMP-40 and CMP-43
- Files: create `src/window/demo-mode/demo-mark.tsx`; create `src/window/demo-mode/browser-names.ts`; create `src/window/demo-mode/browser-names.test.ts`; change `src/window/client-state/environment.ts`; change `src/window/main.tsx`; change `src/server/server.ts`; create `tests/browser/demo-mode.test.ts`
- Gives:
  - `DemoMark` in `src/window/demo-mode/demo-mark.tsx`: `DemoMark(props: { demo: boolean }): ReactNode`
  - `demoStorage` in `src/window/demo-mode/browser-names.ts`: `demoStorage(storage: Storage, demo: boolean): Storage`
- Uses:
  - `browserEnvironment` in `src/window/client-state/environment.ts`: `browserEnvironment(): WindowEnvironment` (M4-S2-T03)
  - `WindowEnvironment` in `src/window/client-state/environment.ts`: `interface WindowEnvironment extends FrameParts { fetch: typeof fetch; openSocket(url: string, protocols: string[]): WebSocket; clock: Clock; ids: IdSource; session: Storage; local: Storage; location: Location; history: History; document: Document }` (M4-S5-T05)
  - `ServerOptions.demo` in `src/server/server.ts`: `demo?: boolean // a member of ServerOptions` (M6-S3-T01)
  - `readWindowFile` in `src/server/window-files.ts`: `readWindowFile(name: string): Promise<Found<{ body: Blob; type: string }>>` (M4-S2-T01b)
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>` (M6-S3-T01)
  - `PAGES` in `src/window/navigation/addresses.ts`: `const PAGES: readonly string[]` (M4-S3-T01)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `App` in `src/window/app.tsx`: `App(props: { env: WindowEnvironment; code: string | null }): ReactElement` (M4-S2-T03)
  - `serveSource` in `src/server/serve.ts`: `const serveSource: ServeSource` (M6-S3-T01)
  - `openDemoPage` in `src/testing/demo-page.ts`: `openDemoPage(browser: BrowserTarget, options?: Partial<DemoOptions> & { width?: number; signedIn?: boolean }): Promise<{ page: Page; demo: DemoServer; close(): Promise<void> }>` (M6-S3-T10)

**Goal.** Each page says that it is demo mode, and the values of demo mode in the browser stay apart from those of a real installation.

**Steps**
1. The window must know the mode before the sign-in. In `server.ts`, for the option `demo: true`, change `<html ` of the served `index.html` to `<html data-demo="true" `. The window reads this one attribute. This is the second and last use of the option in `src/server/`.
2. In `demo-mark.tsx`, export `DemoMark`. In demo mode it shows `Demo mode. All data is sample data.` in an element with `role="status"`. In `main.tsx`, draw it above `App`, so that it is there on each page and on the sign-in screen. At 320 pixels of width, the text wraps and is not cut (DMO-5).
3. In `browser-names.ts`, export `demoStorage`. With `demo: true` it gives a `Storage` that puts `demo-` before each name that it reads, writes or deletes, whose `key` and `length` see only names with this prefix (given without it), and whose `clear` deletes only these. With `demo: false` it hides and never deletes the names with the prefix.
4. In `browserEnvironment`, wrap `sessionStorage` and `localStorage` with `demoStorage`. The members `session` and `local` of `WindowEnvironment` are the only access of the window to these values, thus no other file changes (DMO-10, DMO-38).
5. The window sets no cookie. The cookie of the preview gets its prefix in T14.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-38: each name of demo mode has the prefix` | `src/window/demo-mode/browser-names.test.ts` | `demoStorage(memory, true).setItem("mindhead.token", "x")` writes the name `demo-mindhead.token`. After `clear()`, the name `mindhead.preferences` that the test wrote directly is still there. |
| `DMO-10: the names of a real installation are not read` | same | The storage has `mindhead.token` with `real`. `demoStorage(memory, true).getItem("mindhead.token")` is `null` and `length` is 0. `demoStorage(memory, false).getItem("demo-x")` is `null`. |
| `DMO-5: each page and the sign-in screen show demo mode` | `tests/browser/demo-mode.test.ts` | With `openDemoPage`, for each entry of `PAGES` and for the sign-in screen, at 1280 and at 320 pixels, the element with the text `Demo mode. All data is sample data.` is in the visible area and its `scrollWidth` is not above its `clientWidth`. |
| `DMO-10 DMO-38: demo mode at the port of a real installation leaves its values` | same | A page of `browser.open` signs in at its test server and changes the theme, and the test server ends. `startDemoMode` with `serveSource` starts at the same port, and the same page opens each entry of `PAGES`. The names and values of the local storage from before are equal, and each new name starts with `demo-`. |

**Acceptance**

```sh
bun test src/window/demo-mode/browser-names.test.ts
bun test tests/browser/demo-mode.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `grep -rn 'localStorage\|sessionStorage\|document.cookie' src/window` finds only `environment.ts`, apart from tests.
- [ ] The window has no other difference between the two modes.

### M6-S3-T13 Keep demo mode apart from a real installation

- Size: medium
- Depends on: M6-S3-T11
- Implements: DMO-7, DMO-8, DMO-9
- Read: docs/specs/window/demo-mode.md section 4.5
- Files: create `src/controller/demo-mode/separation.test.ts`; create `src/testing/import-graph.ts`; create `src/testing/import-graph.test.ts`; change `src/controller/demo-mode/start-demo.ts`; change `src/controller/demo-mode/sample-controller.ts`
- Gives:
  - `importsOf` in `src/testing/import-graph.ts`: `importsOf(entry: string): Promise<Set<string>>`
- Uses:
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>` (M6-S3-T01)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `SAMPLE_OPERATIONS` in `src/controller/demo-mode/operations.ts`: `const SAMPLE_OPERATIONS: Record<string, "read" | "change" | "unsupported">` (M6-S3-T06)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; faults?: StoreFaults; builtInHarnesses?: BuiltInHarness[]; providerInterfaces?: ProviderInterface[] }): Promise<Outcome<Controller, string>>` (M5-S6-T04b)
  - `DEMO_PORT` in `src/controller/demo-mode/start-demo.ts`: `const DEMO_PORT = 4320 // DMO-3` (M6-S3-T02)
  - `readConnection` in `src/cli/server-connection.ts`: `readConnection(directories: MindheadDirectories): Promise<Outcome<Found<ServerConnection>, "contact-file-not-readable">>` (M3-S2-T02)

**Goal.** Tests show that demo mode cannot reach the store, the credentials, an engine or a different machine.

**Steps**
1. In `import-graph.ts`, export `importsOf`. It follows the relative imports of a TypeScript file with `scanImports` of `Bun.Transpiler` and gives the paths, relative to the repository, of all files that the entry needs. An import of only types does not count.
2. Correct each import of `start-demo.ts` and `sample-controller.ts` that reaches one of these directories of `src/controller/`: `store/`, `logins/`, `projects/`, `transport/`, `engine-results/`, `hosts/`, `installation/` or `components/start-controller.ts`. If demo mode needs a function of one, stop and write the question: do not copy it.
3. In the test, make a real installation in a temporary `HOME`: a store that a running `startController` holds, a settings file, a login file and a server contact file. Record the SHA-256 and the change time of each file.
4. Put scripts with the names `podman`, `docker`, `ssh`, `ssh-add`, `git` and the program of each built-in harness definition first in `PATH`. Each one adds a line to a file `used`. Set `SSH_AUTH_SOCK` to a socket of the test that counts its connections.
5. Start `dist/mindhead serve --demo` with this environment. Call each method of `METHODS` one time with the parameters of the rows of T06 and T07, or `{}`. After each tenth call, read `/proc/<pid>/net/tcp`, `/proc/<pid>/net/tcp6` and the links of `/proc/<pid>/fd`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-7: demo mode has no import of the store or the credentials` | `src/controller/demo-mode/separation.test.ts` | `importsOf("src/controller/demo-mode/start-demo.ts")` has no path that starts with a directory of step 2. |
| `DMO-7: a real installation is unchanged` | same | After all methods, each hash and each change time is equal, `readConnection` of the real installation still gives its address, no new file is below `HOME`, and no link of `/proc/<pid>/fd` leads below it. |
| `DMO-8: no program and no SSH agent is used` | same | The file `used` does not exist, and the socket of the test counted 0 connections. |
| `DMO-9: the process has no connection to a different machine` | same | Each row of its own sockets has a local and a remote address in `127.0.0.0/8`, `::1` or the address `0` of a listener. |
| `DMO-7: the import graph follows relative imports` | `src/testing/import-graph.test.ts` | Three files in a temporary directory that import each other in a circle give a set with 3 paths. A fourth one that is imported with `import type` is not in it. |

**Acceptance**

```sh
bun test src/controller/demo-mode/separation.test.ts src/testing/import-graph.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Demo mode needs no lock and no directory.
- [ ] The test runs with a real controller at the same time.

### M6-S3-T14 Show a sample page in the preview

- Size: medium
- Depends on: M6-S3-T08, M6-S3-T12, M6-S3-T13
- Implements: DMO-33, DMO-34
- Read: docs/specs/window/demo-mode.md requirements DMO-33 and DMO-34; docs/specs/window/preview.md section 4.1
- Files: create `src/controller/demo-mode/sample-page.ts`; create `src/controller/demo-mode/sample-page.test.ts`; change `src/controller/demo-mode/sample-controller.ts`; change `src/controller/demo-mode/start-demo.ts`; change `src/controller/preview/preview-proxy.ts`; change `src/cli/commands/serve.ts`; create `tests/browser/demo-preview.test.ts`
- Gives:
  - `startSamplePage` in `src/controller/demo-mode/sample-page.ts`: `startSamplePage(): Promise<Outcome<{ port: number; stop(): void }, "not_started">>`
  - `DemoOptions` in `src/controller/demo-mode/start-demo.ts`: `type DemoOptions = SampleOptions & { port?: number; serve: ServeSource; previewScript?: string }`
  - `ProxyOptions` in `src/controller/preview/preview-proxy.ts`: `type ProxyOptions = { target: { host: string; port: number }; workspacePort: number; script: () => string; localPort?: number; windowAddresses: () => readonly string[]; name: Secret; form: CookieForm; cookiePrefix?: string }`
- Uses:
  - `startPreviewProxy` in `src/controller/preview/preview-proxy.ts`: `startPreviewProxy(options: ProxyOptions): Promise<Outcome<PreviewProxy, "port_in_use">>` (M4-S9-T01)
  - `createSampleController` in `src/controller/demo-mode/sample-controller.ts`: `createSampleController(options: SampleOptions): SampleController` (M6-S3-T01)
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>` (M6-S3-T01)
  - `SAMPLE_OPERATIONS` in `src/controller/demo-mode/operations.ts`: `const SAMPLE_OPERATIONS: Record<string, "read" | "change" | "unsupported">` (M6-S3-T06)
  - `refuseOperation` in `src/controller/demo-mode/unsupported.ts`: `refuseOperation(method: string): Outcome<never, "not-available-in-demo">` (M6-S3-T08)
  - `PortsView` in `src/shared/ports.ts`: `type PortsView = { known: true; ports: WorkspacePort[] } | { known: false; cause: string }` (M6-S1-T04)
  - `SERVE_COMMANDS` in `src/cli/commands/serve.ts`: `const SERVE_COMMANDS: CommandSpec[]` (M3-S2-T02)
  - `ProxyOptions` in `src/controller/preview/preview-proxy.ts`: `type ProxyOptions = { target: { host: string; port: number }; workspacePort: number; script: () => string; localPort?: number; windowAddresses: () => readonly string[]; name: Secret; form: CookieForm }` (M4-S9-T05)
  - `readWindowFile` in `src/server/window-files.ts`: `readWindowFile(name: string): Promise<Found<{ body: Blob; type: string }>>` (M4-S2-T01b)
  - `serveSource` in `src/server/serve.ts`: `const serveSource: ServeSource` (M6-S3-T01)
  - `openDemoPage` in `src/testing/demo-page.ts`: `openDemoPage(browser: BrowserTarget, options?: Partial<DemoOptions> & { width?: number; signedIn?: boolean }): Promise<{ page: Page; demo: DemoServer; close(): Promise<void> }>` (M6-S3-T10)

**Goal.** The preview of demo mode shows a small shop page through the preview proxy of the product.

**Steps**
1. In `sample-page.ts`, export `startSamplePage`. It is a server on `127.0.0.1` and a free port with the page `/`, `/style.css` and `/app.js` of `teashop`. All contents are texts in this file. The page has the heading `Tea shop`, a button that changes a number, a link to `/cart` and the call `console.error("Sample error of the tea shop")`.
2. The page has no external font, script, image or link (DMO-34). Send `Content-Security-Policy: default-src 'self'`.
3. In the sample controller, `preview.open` accepts a port of the `ports` of a workspace whose `program` is `teashop`. It starts the sample page one time and calls `startPreviewProxy` with `target: { host: "127.0.0.1", port }`, a secret `name` `p-<32 hexadecimal digits>.localhost` from `ids.randomBytes(16)`, and the `form` `name`, or `fallback` for the parameter `fallback: true` (DMO-33).
4. It adds the object `preview` to the state and returns `url` and `origin` as `Previews.open` does. Each other port gives `refuseOperation("preview.open")`. `preview.close` closes the proxy and removes the object. `stop()` of the sample controller closes all.
5. Add `previewScript` to `DemoOptions`, with the default of an empty text. `serve --demo` passes the text of `readWindowFile("preview.js")`. `script` of the proxy gives `const config = <JSON>;` with the "windowAddresses" and "previewOrigins", and then this text. The window addresses are those of the running server with `127.0.0.1` and with `localhost`.
6. In `preview-proxy.ts`, add the option `cookiePrefix?: string` with the default empty text, and put it before the name `__mindhead_preview_<port>`. Demo mode passes `demo-` (DMO-38).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-33: the preview goes through the proxy of the product` | `src/controller/demo-mode/sample-page.test.ts` | A request to the address of `preview.open` with `Sec-Fetch-Dest: iframe` gives 200 with `Tea shop` and `<script src="/__mindhead/preview.js">`. The same request with the `Host` `localhost:<port>` gives 403. |
| `DMO-34: the sample page names no different machine` | same | The three texts contain no `http://`, no `https://` and no `"//`. |
| `DMO-33 DMO-34: the window shows the sample page` | `tests/browser/demo-preview.test.ts` | With `openDemoPage`, the frame of the view `preview` of `fix-checkout-total` shows `Tea shop`. Each request that the browser recorded goes to `127.0.0.1`, `localhost` or a name that ends in `.localhost`. The list of page errors has `Sample error of the tea shop`. |

**Acceptance**

```sh
bun test src/controller/demo-mode/sample-page.test.ts
bun test tests/browser/demo-preview.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Demo mode has no second proxy.
- [ ] The sample page has no file on the disk.

### M6-S3-T15 Give tests control of the sample controller

- Size: medium
- Depends on: M6-S3-T08, M6-S3-T09, M6-S3-T13, M6-S3-T14
- Implements: DMO-32
- Read: docs/specs/window/demo-mode.md section 4.6 and requirement DMO-32
- Files: create `src/controller/demo-mode/faults.ts`; create `src/controller/demo-mode/faults.test.ts`; change `src/controller/demo-mode/start-demo.ts`; change `src/controller/demo-mode/sample-controller.ts`; change `src/server/server.ts`; create `tests/browser/demo-faults.test.ts`
- Gives:
  - `SampleFaults` in `src/controller/demo-mode/faults.ts`: `interface SampleFaults { refuseNext(method: string, code: ErrorCode): void; delayNext(method: string, ms: number): void; loseConnections(): void; before(method: string): Promise<Outcome<true, ErrorCode>> }`
  - `createFaults` in `src/controller/demo-mode/faults.ts`: `createFaults(clock: Clock): SampleFaults`
  - `RunningServer.closeSockets` in `src/server/server.ts`: `closeSockets(): void // a member of RunningServer, closes each open WebSocket with the code 1012`
  - `SourceServer` in `src/controller/demo-mode/start-demo.ts`: `type SourceServer = { address: string; port: number; url: string; stop(): Promise<void>; closeSockets(): void }`
  - `SampleOptions` in `src/controller/demo-mode/sample-controller.ts`: `type SampleOptions = { clock: Clock; ids: IdSource; changes: "on" | "off"; data?: SampleData; faults?: SampleFaults }`
- Uses:
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>` (M6-S3-T01)
  - `createSampleController` in `src/controller/demo-mode/sample-controller.ts`: `createSampleController(options: SampleOptions): SampleController` (M6-S3-T01)
  - `RunningServer` in `src/server/server.ts`: `type RunningServer = { address: string; port: number; url: string; stop(): Promise<void> }` (M3-S1-T01)
  - `openDemoPage` in `src/testing/demo-page.ts`: `openDemoPage(browser: BrowserTarget, options?: Partial<DemoOptions> & { width?: number; signedIn?: boolean }): Promise<{ page: Page; demo: DemoServer; close(): Promise<void> }>` (M6-S3-T10)
  - `SourceServer` in `src/controller/demo-mode/start-demo.ts`: `type SourceServer = { address: string; port: number; url: string; stop(): Promise<void> }` (M6-S3-T01)

**Goal.** A browser test causes a refusal, a delay and a loss of connection.

**Steps**
1. In `faults.ts`, export `SampleFaults` and `createFaults`. `before` gives the refusal of `refuseNext` for exactly the next call of this method, with the message `A test refused this call.` For `delayNext`, it waits with `clock.after` for exactly the next call.
2. `SampleOptions` gets the optional member `faults: SampleFaults`. `target.call` awaits `before(method)` first, and returns its failure.
3. In `server.ts`, add `closeSockets` to `RunningServer`, and in `start-demo.ts` to `SourceServer`. `startDemoMode` connects `loseConnections` of `faults` to it.
4. The command line passes no `faults`. No call, option or environment variable of the product reaches them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-32: a test causes a refusal, a delay and a loss` | `src/controller/demo-mode/faults.test.ts` | After `refuseNext("workspace.rename", "name-in-use")`, the first call gives this code and the second one `success`. After `delayNext("state", 3000)`, the call has no answer after `advance(2999)` and one after `advance(1)`. `loseConnections` closes `/ws/events` with 1012, and a new connection with the last revision gets only later updates. |
| `DMO-32: the window shows each of the three conditions` | `tests/browser/demo-faults.test.ts` | On a page of `openDemoPage` with `faults`, a refused rename shows the cause `A test refused this call.` A delayed one has a disabled button until the time ends. After `loseConnections`, the window shows the mark of data that can be old, and less than 10 seconds later it does not. |

**Acceptance**

```sh
bun test src/controller/demo-mode/faults.test.ts
bun test tests/browser/demo-faults.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The product has no hidden command for the faults.
- [ ] `closeSockets` is in the server of the product and has no branch on demo mode.

### M6-S3-T15b Show demo mode in the command line and add the demonstration

- Size: medium
- Depends on: M6-S3-T03, M6-S3-T15
- Implements: DMO-12
- Read: docs/specs/window/demo-mode.md requirement DMO-12; docs/build/conventions.md section 8
- Files: change `src/cli/api-client.ts`; change `src/cli/output.ts`; change `src/cli/main.ts`; create `src/cli/demo-notice.test.ts`; create `scripts/dev/demo-m6-s3.ts`
- Gives:
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }>; demo?: boolean } // demo: the answer of /api/hello, absent before the first call`
- Uses:
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }> }` (M3-S1-T09)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `finish` in `src/cli/output.ts`: `finish(result: CommandResult, input: CommandInput, context: CliContext): number` (M3-S2-T04)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `CliContext` in `src/cli/command.ts`: `type CliContext = { env: Record<string, string | undefined>; stdin: NodeJS.ReadStream; stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream; cwd: string; clock: Clock; ids: IdSource; connect(): Promise<Outcome<ApiClient, string>> }` (M3-S2-T01)
  - `startDemoMode` in `src/controller/demo-mode/start-demo.ts`: `startDemoMode(options: DemoOptions): Promise<Outcome<DemoServer, "port_in_use" | "sample_data_not_valid">>` (M6-S3-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `mindhead serve --demo` in `src/cli/commands/serve.ts`: `mindhead serve --demo [--port <port>]` (M6-S3-T01b)
  - `writeServerContact` in `src/controller/data-model/server-contact.ts`: `writeServerContact(path: string, contact: ServerContact): Promise<Outcome<true, "not_writable">>` (M3-S1-T02)
  - `startTestServer` in `src/testing/test-server.ts`: `startTestServer(options?: { versions?: number[]; clock?: "test" | "system"; parts?: Partial<ServerParts> }): Promise<TestServer>` (M4-S1-T01)
  - `serveSource` in `src/server/serve.ts`: `const serveSource: ServeSource` (M6-S3-T01)

**Goal.** A command tells that it talks to demo mode, and one script shows the deliveries of the sprint.

**Steps**
1. In `api-client.ts`, keep the field `demo` of the answer to `/api/hello` in the optional member `demo` of `ApiClient`. It is absent before the first call.
2. In `main.ts`, let `connect` of the context keep the client that it made. If its `demo` is `true` after `run`, `finish` prints `Demo mode. All data is sample data.` as the first line of standard output, before the result (DMO-12).
3. With `--json`, `finish` prints this line on standard error, and adds the field `demo: true` next to `result` or `error` in the JSON value of standard output.
4. Create `scripts/dev/demo-m6-s3.ts`. STEP 1 starts `dist/mindhead serve --demo --port <free port>` and prints the link. STEP 2 exchanges the code and prints the counts of projects, workspaces and entries of the needs list. STEP 3 renames an agent and prints the name from a second call of `state`.
5. STEP 4 calls `workspace.create` and prints the refusal. STEP 5 calls `state` without a token and prints `401`. The script prints `STEP <n> OK: <text>` after each step and `M6-S3 DEMO PASSED` as its last line, ends the server, and exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DMO-12: the command line tells that the server is in demo mode` | `src/cli/demo-notice.test.ts` | `writeServerContact` writes the address and the token of a server of `startDemoMode` into the contact file of an empty home. The first line of `stdout` of `runCli(["ls"], { home })` is `Demo mode. All data is sample data.` |
| `DMO-12: the JSON output stays one value` | same | `JSON.parse` of `stdout` of `runCli(["ls", "--json"], { home })` succeeds and has `demo: true`. `stderr` contains the line of step 2. With the address of a `startTestServer`, `demo` is absent. |

**Acceptance**

```sh
bun test src/cli/demo-notice.test.ts
bun scripts/dev/demo-m6-s3.ts
bun run check
```

Expected: `2 pass`, `0 fail`; five lines `STEP 1 OK` to `STEP 5 OK` and `M6-S3 DEMO PASSED`; exit code 0.

**Done when**
- [ ] Each command that calls a server has the line, without code in the command.
- [ ] The demonstration needs no engine.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| DMO-40 | The release workflow runs `bun scripts/scan-sample-data.ts` before it makes a release, and a finding stops the release. | M6-S9 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| DMO-27 | A person reads all names, addresses and paths of the sample data and of the recordings before a release. The scan finds only the forms of M6-S3-T11. |
| DMO-1 | A person starts demo mode on a machine without an engine and without a network and opens each page. The test of M6-S3-T01 uses an empty `PATH` and an empty home directory. |

## Sprint check

```sh
bun run check
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun run trace M6-S3
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun run build
bun scripts/dev/demo-m6-s3.ts
dist/mindhead serve --demo
```

Expected: `STEP 1 OK` to `STEP 5 OK` and `M6-S3 DEMO PASSED`. The last command prints a sign-in link. Open it in a Chromium browser: each page shows `Demo mode. All data is sample data.` Type `ls` in a terminal: the text that no program runs shows after Enter. `Ctrl-C` ends the server.
