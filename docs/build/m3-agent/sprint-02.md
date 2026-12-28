# M3-S2 Command line basics

Milestone: M3 agent
Sprint: M3-S2
Depends on: M3-S1
Requirements: CMP 21; CLI 1-12, 16-20, 41-55
Specifications: docs/specs/controller/components.md, docs/specs/interfaces/command-line.md
Tasks: 24
New dependencies: none

## Goal

A person operates Mindhead with the `mindhead` command: they start the server, add a project, make a workspace, stop and start it, and open a shell in it.
Each command ends with an exit code that tells a success, a failure, a result that is not known or a wait.
Workspaces have no agent yet. The agent comes in M3-S3.

## Prerequisites

```sh
bun run check
bun run trace M3-S1
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: exit code 0; `0 requirements without a test`; `true`.

## Deliveries

- D1: `mindhead --help` and each command obey CLI-1 to CLI-6, and the tests start the CLI in a real process (M3-S2-T01, M3-S2-T05).
- D2: `mindhead serve` runs the server, and a server command uses a live server or starts one after proof that none runs (M3-S2-T02, M3-S2-T02b, M3-S2-T03).
- D3: `mindhead status`, `host`, `project` and the workspace commands of CLI-9 to CLI-12 and CLI-16 to CLI-20 work against the local host (M3-S2-T02, M3-S2-T06, M3-S2-T06b, M3-S2-T07, M3-S2-T07b, M3-S2-T08, M3-S2-T08b, M3-S2-T10, M3-S2-T10b, M3-S2-T10c, M3-S2-T11, M3-S2-T13, M3-S2-T13b, M3-S2-T14, M3-S2-T14b).
- D4: Each answer has the output forms, the exit codes and the protection of CLI-41 to CLI-55 (M3-S2-T04, M3-S2-T09, M3-S2-T09b, M3-S2-T10c, M3-S2-T11, M3-S2-T12, M3-S2-T15).

## Tasks

### M3-S2-T01 Read commands, options and help from one table

- Size: medium
- Depends on: none
- Implements: CLI-4, CLI-5, CLI-6
- Read: docs/specs/interfaces/command-line.md section 4 "What the CLI does" and "The catalog", table 1
- Files: create `src/cli/command.ts`; create `src/cli/command.test.ts`; create `src/cli/commands/status.ts`; change `src/cli/main.ts`; create `src/testing/run-cli.ts`; change `scripts/build.test.ts`
- Gives:
  - `OptionSpec` in `src/cli/command.ts`: `type OptionSpec = { name: string; value?: string; help: string }`
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }`
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]`
  - `CommandInput` in `src/cli/command.ts`: `type CommandInput = { args: string[]; options: Map<string, string | true>; json: boolean }`
  - `CliContext` in `src/cli/command.ts`: `type CliContext = { env: Record<string, string | undefined>; stdin: NodeJS.ReadStream; stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream; cwd: string; clock: Clock; ids: IdSource; connect(): Promise<Outcome<ApiClient, string>> }`
  - `CommandResult` in `src/cli/command.ts`: `type CommandResult = { kind: "success" | "wait"; data: unknown; text: string } | { kind: "failure" | "not-known"; error: ApiError }`
  - `parseCommand` in `src/cli/command.ts`: `parseCommand(argv: string[]): Outcome<{ spec: CommandSpec; input: CommandInput }, "usage">`
  - `commandFailure` in `src/cli/command.ts`: `commandFailure(code: ErrorCode, what: string, cause: string): CommandResult`
  - `runCommand` in `src/cli/command.ts`: `runCommand(argv: string[], context: CliContext): Promise<number>`
  - `STATUS_COMMANDS` in `src/cli/commands/status.ts`: `const STATUS_COMMANDS: CommandSpec[]`
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>`
- Uses:
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `ErrorCode` in `src/shared/errors/error-codes.ts`: `type ErrorCode = keyof typeof ERROR_CODES` (M0-S4-T06)
  - `ApiError` in `src/shared/api/errors.ts`: `type ApiError = { what: string; cause: string; next: string; code: ErrorCode; outcome: "failure" | "not known"; request: string; external?: string; details?: Record<string, unknown> }` (M3-S1-T04)
  - `NEXT_STEP` in `src/shared/api/errors.ts`: `const NEXT_STEP: Record<ErrorCode, string>` (M3-S1-T04)
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }> }` (M3-S1-T09)

**Goal.** `mindhead` finds a command in one table, prints its help and refuses an incorrect argument before it does something.

**Steps**
1. In `command.ts`, export the types and `COMMANDS`, which joins the lists of the files in `src/cli/commands/`. `--json` is an option of each command and is not in its `options`. `connect` of the context gives `failure("server-not-started", "The server is not there.")` until M3-S2-T03.
2. Export `parseCommand`. Take the longest matching `path`, then use `parseArgs` of `node:util`. Give `failure("usage", ...)` with these texts: `Unknown command: <word>`, `Unknown option: <option>`, `The option <option> needs a value.`, `Too many arguments: <argument>`, `An argument is missing. Syntax: <syntax>`, or the text of `validate`.
3. Export `commandFailure`: an error with `outcome: "failure"`, `next` from `NEXT_STEP` and an empty `request`.
4. Export `runCommand`. `help`, `help <command>`, `<command> help`, `--help` and `-h` print the syntax, the summary and each option on standard output and give 0. `help` without a command prints one line for each command. The word `help` counts only as the first or the last word.
5. For each other input, `runCommand` calls `parseCommand` and then `run`. A usage failure prints its text on standard error and gives 1. A success or a wait prints `text` on standard output and gives 0. Each other result prints `what`, `cause` and `next` on standard error and gives 1. M3-S2-T04 replaces this output.
6. Let `main.ts` make the context of the process and exit with the number of `runCommand`. Keep `--version` and `-v`. Remove the exit code 2 for an unknown command, because 2 means "not known" now, and change its test in `build.test.ts` to the exit code 1 and `Unknown command: <word>`.
7. In `status.ts`, export `STATUS_COMMANDS` with `status`. Its `run` gives `commandFailure("function-not-available", ...)` until M3-S2-T02.
8. In `run-cli.ts`, export `runCli`. It starts `bun src/cli/main.ts` with `runProgram`, with `home` as `MINDHEAD_HOME`. Without `home`, this is a new empty temporary directory (addition to the specification). A result of `runProgram` other than `success` throws an error with its message.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-4: each command shows its syntax and options without the server` | `src/cli/command.test.ts` | For each entry of `COMMANDS`, `runCli([...path, "--help"])`, `-h` and `help` as the last word print `syntax` and each option name and give `exitCode` 0. The temporary home has no server contact file after it. |
| `CLI-5: the version comes without the server` | same | `runCli(["--version"])` and `["-v"]` print the `version` of `package.json` and give `exitCode` 0. The home has no server contact file after it. |
| `CLI-6: an unknown option is named and nothing is done` | same | `runCli(["status", "--froce"])` gives `exitCode` 1, an empty `stdout`, and `Unknown option: --froce` in `stderr`. |
| `CLI-6: a surplus argument and a missing value are refused` | same | `parseCommand(["status", "x"])` gives `failure` with `usage` and the message `Too many arguments: x`. For a command of the test with an option `--name` that takes a text, `--name` without a value gives `The option --name needs a value.` |

**Acceptance**

```sh
bun test src/cli/command.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each file in `src/cli/commands/` exports a list of `CommandSpec`, and `COMMANDS` joins these lists. A later command is an entry of such a list.
- [ ] The help text comes from the `CommandSpec` only. No command prints its own help.

**Common mistakes.** Do not contact the server in `parseCommand`. Help must work without it.

### M3-S2-T02 Run the server and show the status

- Size: medium
- Depends on: M3-S2-T01
- Implements: CMP-21, CLI-9
- Secondary: THR-8
- Read: docs/specs/interfaces/command-line.md table 1, rows `serve` and `status`
- Files: create `src/cli/commands/serve.ts`; create `src/cli/commands/serve.test.ts`; change `src/cli/command.ts`; create `src/cli/server-connection.ts`; change `src/cli/commands/status.ts`; change `src/testing/run-cli.ts`
- Gives:
  - `SERVE_COMMANDS` in `src/cli/commands/serve.ts`: `const SERVE_COMMANDS: CommandSpec[]`
  - `readConnection` in `src/cli/server-connection.ts`: `readConnection(directories: MindheadDirectories): Promise<Outcome<Found<ServerConnection>, "contact-file-not-readable">>`
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-not-started" | "contact-file-not-readable">>`
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>`
  - `mindhead status` in `src/cli/commands/status.ts`: `mindhead status [--json]`
- Uses:
  - `readServerContact` in `src/controller/data-model/server-contact.ts`: `readServerContact(path: string): Promise<Outcome<Found<ServerContact>, "not_readable" | "not_correct">>` (M3-S1-T02)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink }): Promise<Outcome<Controller, string>>` (M3-S1-T08b)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `ServerConnection` in `src/cli/api-client.ts`: `type ServerConnection = { address: string; token: Secret }` (M3-S1-T09)
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }> }` (M3-S1-T09)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `startAndServe` in `src/server/serve.ts`: `startAndServe(start: () => Promise<Outcome<Controller, string>>, options: ServeOptions): Promise<Outcome<{ controller: Controller; server: RunningServer }, string>>` (M3-S1-T10c)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `CliContext` in `src/cli/command.ts`: `type CliContext = { env: Record<string, string | undefined>; stdin: NodeJS.ReadStream; stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream; cwd: string; clock: Clock; ids: IdSource; connect(): Promise<Outcome<ApiClient, string>> }` (M3-S2-T01)
  - `commandFailure` in `src/cli/command.ts`: `commandFailure(code: ErrorCode, what: string, cause: string): CommandResult` (M3-S2-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `enginePrograms` in `src/controller/hosts/select-engine.ts`: `enginePrograms(route: HostRoute, clock: Clock): EnginePrograms` (M1-S2-T04)

**Goal.** `mindhead serve` runs the server in the foreground, and `mindhead status` reads the hosts, projects and workspaces from it.

**Steps**
1. In `serve.ts`, export `SERVE_COMMANDS` with `serve [--port n] [--listen address] [--encrypted-route]`. It calls `startAndServe` with `startController` on `process.env` and with `enginePrograms({ kind: "local" }, <clock>)` as `programs`. It prints `Mindhead answers at <url>` on standard error and runs until `SIGINT` or `SIGTERM`. Then it stops the two and gives 0.
2. With `--encrypted-route` and an address that is not loopback, print `This connection has no encryption of its own. Use an encrypted route.` on standard error (THR-8). A failure `address-not-permitted` or `address-in-use` prints its message and gives 1.
3. In `server-connection.ts`, export `readConnection`. It calls `readServerContact`. An absent file is `success(ABSENT)`. A file that is not readable or not correct is a `failure`, not an absent file.
4. Export `connectToServer`. It makes a client with `createApiClient` from the connection. Without a connection it gives `failure("server-not-started", "No server runs.")` until M3-S2-T03. `status` calls `connectToServer(context)`.
5. In `status.ts`, `status` calls `state` and prints three tables with the columns `HOST STATE`, `PROJECT SOURCE` and `WORKSPACE STATE`. A failure of the connection becomes `commandFailure("host-no-answer", "The server does not answer.", <message>)`.
6. In `run-cli.ts`, export `startServe`. It starts `serve --port 0`, waits at most 20000 ms for the line `Mindhead answers at <url>`, and gives the URL. `stop` sends `SIGTERM` and gives the exit code.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-21: a command uses the address and the token of the contact file` | `src/cli/commands/serve.test.ts` | The test seeds a home with `startTestController({ home })`, stops it and calls `startServe(home)`. `runCli(["status"], { home })` gives `exitCode` 0, and `stdout` has `demo`. |
| `CLI-9: status shows the inventory with its states` | same | After `seed()`, `stdout` of `status` has `local`, `demo`, and a line with `red` and `stopped`. |
| `THR-8: an address that is not loopback shows the warning` | same | `serve --port 0 --listen 0.0.0.0` gives the exit code 1 and `The address 0.0.0.0 is not a loopback address.` in `stderr`. With `--encrypted-route`, `stderr` has `This connection has no encryption of its own. Use an encrypted route.` before the line with the URL. |

**Acceptance**

```sh
bun test src/cli/commands/serve.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `serve` leaves the store and the port free after `SIGTERM`.
- [ ] The token is not on standard output, on standard error or in an argument of a program.

**Out of scope.** A server that a command starts by itself (M3-S2-T03). The browser (M3-S2-T02b). `serve --new-controller` (M6-S5) and `serve --demo` (M6-S3).

### M3-S2-T02b Open the window and show a container list that is not known

- Size: medium
- Depends on: M3-S2-T02
- Implements: CLI-7
- Secondary: ENG-28
- Read: docs/specs/hosts/engine-results.md requirement ENG-28; docs/specs/interfaces/command-line.md table 1, row `mindhead`; docs/specs/interfaces/server-interface.md section 4 "Credentials"
- Files: create `src/cli/browser.ts`; change `src/cli/commands/serve.ts`; change `src/cli/commands/serve.test.ts`; change `src/cli/commands/status.ts`
- Gives:
  - `openBrowser` in `src/cli/browser.ts`: `openBrowser(url: string, tab: boolean, env: Record<string, string | undefined>): Promise<Outcome<true, "no-browser">>`
- Uses:
  - `notKnown` in `src/shared/known.ts`: `notKnown(cause: string): Known<never>` (M1-S2-T02)
  - `HostView` in `src/shared/host-view.ts`: `type HostView = { id: string; name: string; state: string; cause?: string; hint?: string; lastGoodCheck?: number; engine: Known<string>; containerCount: Known<number>; load?: HostViewLoad; warnings: string[] }` (M1-S2-T13)
  - `hostLines` in `src/shared/host-view.ts`: `hostLines(view: HostView, now: number): string[]` (M1-S2-T13)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `login.code` in `src/shared/api/login.ts`: `login.code({}): { code: string }` (M3-S1-T06)
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16` (M3-S1-T10)
  - `SERVE_COMMANDS` in `src/cli/commands/serve.ts`: `const SERVE_COMMANDS: CommandSpec[]` (M3-S2-T02)
  - `readConnection` in `src/cli/server-connection.ts`: `readConnection(directories: MindheadDirectories): Promise<Outcome<Found<ServerConnection>, "contact-file-not-readable">>` (M3-S2-T02)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)

**Goal.** `mindhead` starts or finds the server and opens the browser with a sign-in link, and `serve` opens no browser.

**Steps**
1. In `browser.ts`, export `openBrowser`. Without `tab`, start the first of `chromium`, `google-chrome`, `microsoft-edge` in `PATH` with `--app=<url>`. With `tab`, or without one of them, start `xdg-open <url>` (`open` on macOS). Without a program, give `no-browser`.
2. Add the command with the empty path and the option `--tab` to `SERVE_COMMANDS`. It uses the server of `readConnection` if `/health` answers, else it does what `serve` does. Then it calls `login.code` and `openBrowser` with `<url>/#code=<code>`. For `no-browser`, print the link on standard error.
3. For an `online` host with `containersKnown: false`, make a `HostView` from the `Host`, with `notKnown(cause)` for each value that the state does not have. Print the line of `hostLines` that starts with `containers:` below the tables (ENG-28).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-7: serve opens no browser` | `src/cli/commands/serve.test.ts` | `PATH` starts with a directory with the shell files `chromium` and `xdg-open`, which append their arguments to `calls.txt`. After `startServe`, `calls.txt` is absent. |
| `CLI-7: mindhead and mindhead --tab start one server and open the browser` | same | On two new homes, `mindhead` and `mindhead --tab` run as processes until `calls.txt` has a line. The lines are `chromium --app=http://127.0.0.1:<port>/#code=<24 characters>` and `xdg-open http://127.0.0.1:<port>/#code=<24 characters>`. No line has the token of the contact file. |
| `ENG-28: a container list that is not known has its own line` | same | A `RecordingTarget` answers `state` with the host `local`, `state: "online"`, `containersKnown: false` and `cause: "time limit"`. `stdout` has the line `containers: not known: time limit`. |

**Acceptance**

```sh
bun test src/cli/commands/serve.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The token is not on standard output, on standard error or in an argument of a program.
- [ ] `serve` does not import `browser.ts`.

**Out of scope.** The page behind the link (M4-S2).

### M3-S2-T03 Use a live server or start one

- Size: medium
- Depends on: M3-S2-T02
- Implements: CLI-8
- Secondary: STO-25
- Read: docs/specs/interfaces/command-line.md section 4 "What the CLI does"; docs/specs/controller/store.md requirements STO-25 and STO-26
- Files: change `src/controller/store/store.ts`; create `src/controller/store/lock-check.test.ts`; change `src/cli/server-connection.ts`; create `src/cli/server-connection.test.ts`; change `src/cli/main.ts`; change `src/cli/commands/status.ts`; change `src/cli/commands/serve.ts`
- Gives:
  - `checkStoreLock` in `src/controller/store/store.ts`: `checkStoreLock(stateDirectory: string): Promise<Outcome<{ held: false } | { held: true; process: string }, "not_readable">>`
  - `SERVER_START_LIMIT_MS` in `src/cli/server-connection.ts`: `const SERVER_START_LIMIT_MS = 20000`
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>`
- Uses:
  - `CliContext` in `src/cli/command.ts`: `type CliContext = { env: Record<string, string | undefined>; stdin: NodeJS.ReadStream; stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream; cwd: string; clock: Clock; ids: IdSource; connect(): Promise<Outcome<ApiClient, string>> }` (M3-S2-T01)
  - `commandFailure` in `src/cli/command.ts`: `commandFailure(code: ErrorCode, what: string, cause: string): CommandResult` (M3-S2-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `readConnection` in `src/cli/server-connection.ts`: `readConnection(directories: MindheadDirectories): Promise<Outcome<Found<ServerConnection>, "contact-file-not-readable">>` (M3-S2-T02)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-not-started" | "contact-file-not-readable">>` (M3-S2-T02)

**Goal.** A command finds the server or starts one, and never starts a second controller for one store.

**Steps**
1. In `store.ts`, export `checkStoreLock`. It opens `store.db`, sends `BEGIN EXCLUSIVE` and `ROLLBACK`, and closes the file. It reads no record and does not migrate. `SQLITE_BUSY` gives `held: true` with `process <pid>` from `store.owner`, or `a process that is not known`. An absent file gives `held: false`. Each other error is a `failure`.
2. In `server-connection.ts`, export `connectToServer`. First call `readConnection`. If there is a connection, send `GET /health` with a limit of 5000 ms, then `state` as the check of the token. If the two answer, return the client.
3. Without an answer, call `checkStoreLock`. `held: true` gives `failure("server-does-not-answer", "The controller runs as <process>, but its server does not answer.")`. A `failure` and an `unknown` of the check give the same reason with their cause. Start nothing in these cases.
4. For `held: false`, start `serve` as a process of its own with `detached: true` and `unref()`. The program is `process.execPath`, with the path of `main.ts` as the first argument if the program is `bun`. Its output goes to the log file `server-start.log`.
5. Wait at most `SERVER_START_LIMIT_MS` for a contact file whose server answers `/health`. A different command can have started this server: that is a success.
6. If the limit passes, or the process ends and no server answers, give `failure("server-not-started", <the last 500 characters of the output>)`.
7. Let `main.ts` give `connectToServer` as `connect` of the `CliContext`. `status` and the command with the empty path use `context.connect()`. A failure becomes `commandFailure("host-no-answer", "The server does not answer.", <message>)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-8: a command starts one server if none runs` | `src/cli/server-connection.test.ts` | On a new home, `runCli(["status"], { home })` gives `exitCode` 0. The process identifier in `store.owner` is the same after a second `status`. The test ends this process with `SIGTERM`. |
| `CLI-8: a server that does not answer stops the command` | same | The program `store-child.ts` with the mode `hold` has the store. The contact file names a port of the test that accepts and never answers. `status` gives `exitCode` 1, `stderr` has `process <pid>` of that program, and `server-start.log` is absent. |
| `CLI-8: two commands at the same time start one server` | same | Two `runCli(["status"], { home })` with `Promise.all` on a new home each give `exitCode` 0, and the process in `store.owner` runs. |
| `STO-25: the lock check changes nothing` | `src/controller/store/lock-check.test.ts` | For an open store the result is `held: true` with `process <process.pid>`. After `close()` it is `held: false`, and the SHA-256 of `store.db` is the same before and after the check. |

**Acceptance**

```sh
bun test src/cli/server-connection.test.ts src/controller/store/lock-check.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No command starts a server because a read of the lock or of the contact file failed.
- [ ] The tests end each server that they start.

**Common mistakes.** A connection that is refused does not prove that no controller runs. Only the free lock proves it.

### M3-S2-T04 Print results, errors and exit codes in one form

- Size: medium
- Depends on: M3-S2-T03
- Implements: CLI-41, CLI-42, CLI-43, CLI-44, CLI-45, CLI-51, CLI-52
- Read: docs/specs/interfaces/command-line.md section 4 "Output" with tables 8 and 11
- Files: create `src/cli/output.ts`; create `src/cli/output.test.ts`; change `src/cli/command.ts`; change `src/cli/commands/status.ts`; create `src/testing/cli-bench.ts`; create `src/shared/api/delivery.ts`
- Gives:
  - `EXIT` in `src/cli/output.ts`: `const EXIT: { success: 0; failure: 1; notKnown: 2; wait: 3 }`
  - `resultOf` in `src/cli/output.ts`: `resultOf<T>(outcome: Outcome<T> & { error?: ApiError }, what: string, toText: (value: T) => string): CommandResult`
  - `finish` in `src/cli/output.ts`: `finish(result: CommandResult, input: CommandInput, context: CliContext): number`
  - `table` in `src/cli/output.ts`: `table(columns: string[], rows: string[][]): string`
  - `messageResult` in `src/cli/output.ts`: `messageResult(delivery: Delivery): CommandResult`
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>`
  - `CliBench` in `src/testing/cli-bench.ts`: `type CliBench = { client: ApiClient; run(argv: string[], options?: { answers?: string[]; terminal?: boolean; stdin?: string; cwd?: string }): Promise<{ exitCode: number; stdout: string; stderr: string }>; stop(): Promise<void> }`
  - `Delivery` in `src/shared/api/delivery.ts`: `type Delivery = { status: "sent" | "waits" | "started" | "failed" | "maybe"; queueId?: string; position?: number; cause?: string }`
- Uses:
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)
  - `startServer` in `src/server/server.ts`: `startServer(options: ServerOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted">>` (M3-S1-T01)
  - `CallTarget` in `src/shared/api/method.ts`: `interface CallTarget { call(method: string, params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T03)
  - `apiErrorSchema` in `src/shared/api/errors.ts`: `const apiErrorSchema: z.ZodType<ApiError>` (M3-S1-T04)
  - `ApiError` in `src/shared/api/errors.ts`: `type ApiError = { what: string; cause: string; next: string; code: ErrorCode; outcome: "failure" | "not known"; request: string; external?: string; details?: Record<string, unknown> }` (M3-S1-T04)
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }> }` (M3-S1-T09)
  - `CommandInput` in `src/cli/command.ts`: `type CommandInput = { args: string[]; options: Map<string, string | true>; json: boolean }` (M3-S2-T01)
  - `CliContext` in `src/cli/command.ts`: `type CliContext = { env: Record<string, string | undefined>; stdin: NodeJS.ReadStream; stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream; cwd: string; clock: Clock; ids: IdSource; connect(): Promise<Outcome<ApiClient, string>> }` (M3-S2-T01)
  - `CommandResult` in `src/cli/command.ts`: `type CommandResult = { kind: "success" | "wait"; data: unknown; text: string } | { kind: "failure" | "not-known"; error: ApiError }` (M3-S2-T01)
  - `runCommand` in `src/cli/command.ts`: `runCommand(argv: string[], context: CliContext): Promise<number>` (M3-S2-T01)

**Goal.** Each command gives its result to one function, which prints the table or the JSON value and gives the exit code.

**Steps**
1. In `output.ts`, export `EXIT` (CLI-52) and `resultOf`. A `success` gives `toText(value)` and the value as `data`. A result with `error` keeps this error. An `unknown` without an error of the server gets the code `result-not-known`, the message as its cause and the next step `Examine the effect before a new try.`
2. Export `finish`. A success or a wait prints `text` on standard output. A failure prints on standard error the lines `Failed: <what>`, `Cause: <cause>` and `Next step: <next>`. A result that is not known starts with `Not known: <what>`. Standard output then stays empty. The result is the number of `EXIT`.
3. With `--json`, `finish` prints one JSON value on standard output: `{"result": <data>}` or `{"error": <the error>}`, and also the error lines one time on standard error. Only `--json` starts this mode.
4. Export `table`: the column names in the first line, also for zero rows, and two spaces between columns that have the width of their longest cell.
5. In `delivery.ts`, export the schema and the type `Delivery` of table 16. Export `messageResult`. `sent` and `started` give a success with `The agent got the message.` `waits` gives a wait with `The message is in the message queue at position <n>. Cause: <cause>.`
6. In `messageResult`, `failed` gives a failure with `The message did not go to the agent.` and the cause. `maybe` gives not known with `It is not known if the message arrived.` and the next step `Look at the terminal before a new try.`
7. Let `runCommand` call `finish` for the result of `run`. An exception in `run` becomes a failure with `internal-error`. The `data` of a command is the result of its method without a change of a name. `status` uses `resultOf` and `table`.
8. In `cli-bench.ts`, export `makeCliBench`. It calls `startServer` with a token and the target on the port 0, makes a client, and runs `runCommand` in the process with streams in memory. `terminal: true` sets `isTTY` of the input, and each question reads the next text of `answers`. After the last one, the input ends.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-41: a list is a table with column names on standard output` | `src/cli/output.test.ts` | `run(["status"])` on a bench whose target answers `state` with one host gives a first line that starts with `HOST` and an empty `stderr`. |
| `CLI-42: program mode prints one JSON value with the fixed fields` | same | `run(["status", "--json"])`: `JSON.parse(stdout).result` is accepted by the result schema of `state`. With the answer `failure("internal-error", "x")`, `JSON.parse(stdout).error` is accepted by `apiErrorSchema`. |
| `CLI-51: a pipe does not start program mode` | same | `run(["status"])` with `terminal: false` gives an output that `JSON.parse` refuses. With `--json` and `terminal: true` it accepts it. |
| `CLI-43 CLI-52: each kind of result has its exit code` | same | `finish` for the four kinds gives 0, 1, 2 and 3. `run(["status"])` with an answer `unknown("timeout", "x")` gives `exitCode` 2. |
| `CLI-44: an error is printed one time with its cause and next step` | same | For the answer `failure("internal-error", "the cause")`, `stderr` has the lines that start with `Failed: `, `Cause: the cause` and `Next step: ` one time each, and `stdout` is empty. |
| `CLI-45: success, failure, delay and not known have different words` | same | `messageResult` for `sent`, `waits` (position 2, cause `the agent is busy`), `failed` and `maybe` gives the kinds `success`, `wait`, `failure` and `not-known`, and exactly the four texts of steps 5 and 6. |

**Acceptance**

```sh
bun test src/cli/output.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No command calls `process.exit` or writes to standard output except through `finish`.
- [ ] The exit code 0 comes only from `kind: "success"`.

**Out of scope.** The commands `send` and `say` (M3-S5).

### M3-S2-T05 Find the workspace or project that a person names

- Size: medium
- Depends on: M3-S2-T04
- Implements: CLI-1, CLI-2, CLI-3
- Read: docs/specs/interfaces/command-line.md section 4 "Selection of an object"
- Files: create `src/cli/select.ts`; create `src/cli/select.test.ts`; create `src/cli/repository.ts`; create `src/cli/repository.test.ts`
- Gives:
  - `NamedObject` in `src/cli/select.ts`: `type NamedObject = { id: string; name: string }`
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">`
  - `selectProject` in `src/cli/select.ts`: `selectProject(name: string, projects: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">`
  - `selectHost` in `src/cli/select.ts`: `selectHost(name: string, hosts: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">`
  - `findProject` in `src/cli/select.ts`: `findProject(option: string | undefined, repository: Outcome<Found<Repository>, "git-failed">, projects: readonly (NamedObject & { source: string })[]): Outcome<NamedObject, "absent" | "ambiguous" | "ask-for-project">`
  - `selectionFailure` in `src/cli/select.ts`: `selectionFailure(what: string, outcome: Outcome<unknown>): CommandResult`
  - `Repository` in `src/cli/repository.ts`: `type Repository = { root: string; origin?: string }`
  - `readRepository` in `src/cli/repository.ts`: `readRepository(cwd: string, clock: Clock): Promise<Outcome<Found<Repository>, "git-failed">>`
- Uses:
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runGit` in `src/controller/git-flow/run-git.ts`: `runGit(clock: Clock, call: GitCall): Promise<Outcome<CommandOutput, GitRefusal>>` (M1-S5-T01)
  - `CommandResult` in `src/cli/command.ts`: `type CommandResult = { kind: "success" | "wait"; data: unknown; text: string } | { kind: "failure" | "not-known"; error: ApiError }` (M3-S2-T01)
  - `commandFailure` in `src/cli/command.ts`: `commandFailure(code: ErrorCode, what: string, cause: string): CommandResult` (M3-S2-T01)

**Goal.** A name leads to exactly one object, or the command stops before a change.

**Steps**
1. In `select.ts`, export `selectWorkspace`. Step 1: the identifier or the full name. Step 2: the start of a name. Stop at the first step that finds something. Two or more in one step give `ambiguous` with the message `More than one agrees: <names with commas>.` None gives `absent` with `No workspace has the name <name>.`
2. Export `selectProject` and `selectHost`. Step 1: the identifier or the full name. Step 2: the full name without a difference between capital and small letters.
3. In `repository.ts`, export `readRepository`. It runs `rev-parse --show-toplevel` and `config --get remote.origin.url` with `runGit`. An origin that git does not have leaves the field out.
4. `found: false` only if `rev-parse` was refused and no entry `.git` is in `cwd` or in a directory above it. Each other refusal, an absent git program and an `unknown` result give `failure("git-failed", ...)`.
5. Export `findProject`: with `option`, use `selectProject`. Else the project whose `source` is `root`; else the one whose `source` is `origin`; else the only project, but only for `found: false`. Two in one step give `ambiguous`.
6. If no step finds a project, or the repository is a `failure` or `unknown`, give `failure("ask-for-project", "Use --project <name>.")`. Export `selectionFailure`, which makes a `commandFailure` with the code `object-not-known` and the message.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-1: a full name wins over the start of a name` | `src/cli/select.test.ts` | With `red` and `redder`, `red` gives the first, `redd` the second, and `blue` gives `absent` with `No workspace has the name blue.` |
| `CLI-2: two objects in one step are refused with their names` | same | `test` with `test-a` and `test-b` gives `ambiguous` with `More than one agrees: test-a, test-b.` Two projects with the source of the repository give `ambiguous` in `findProject`. |
| `CLI-3: a failure of git does not select a project` | `src/cli/repository.test.ts` | A repository of `makeGitRepository` whose `.git/config` has the text `[` gives `failure` with `git-failed`. `findProject` with this result and one project gives `ask-for-project`. |
| `CLI-3: a directory without a repository uses the only project` | same | A temporary directory gives `success` with `found: false`. `findProject` with it and one project selects this project, and with two projects gives `ask-for-project`. |

**Acceptance**

```sh
bun test src/cli/select.test.ts src/cli/repository.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each later command gets its object from `src/cli/select.ts` and sends the identifier, not the name.
- [ ] No function selects a workspace without a name.

**Common mistakes.** An exit code of git that is not 0 is not "no repository". A damaged repository gives the same code 128. Look for `.git` too.

### M3-S2-T06 Add the host commands

- Size: medium
- Depends on: M3-S2-T05
- Implements: none
- Secondary: CLI-10, CLI-11
- Read: docs/specs/interfaces/server-interface.md table 6, table 16 rows `Check`, `Host` and `HostFacts`, and table 18
- Files: create `src/shared/api/hosts.ts`; create `src/controller/hosts/calls.ts`; create `src/controller/hosts/calls.test.ts`; change `src/controller/hosts/host-service.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `host.add` in `src/shared/api/hosts.ts`: `host.add({ target: string; name?: string; port?: number; identityFile?: string; engine?: "podman" | "docker"; logins?: boolean }): Host`
  - `host.update` in `src/shared/api/hosts.ts`: `host.update({ id: string; name?: string; engine?: "podman" | "docker"; logins?: boolean; maxWorkspaces?: number }): Host`
  - `host.remove` in `src/shared/api/hosts.ts`: `host.remove({ id: string }): { stayed: { name: string; cause: string }[] }`
  - `host.probe` in `src/shared/api/hosts.ts`: `host.probe({ id: string; deep?: boolean }): { checks: Check[]; facts?: HostFacts }`
  - `Check` in `src/shared/api/hosts.ts`: `type Check = { id: string; label: string; result: "ok" | "fail" | "not known"; cause?: string }`
  - `hostHandlers` in `src/controller/hosts/calls.ts`: `hostHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `examineHost` in `src/controller/hosts/examination.ts`: `examineHost(access: HostAccess, records: HostRecords, hostId: string): Promise<Outcome<HostFacts, ExaminationFailure>>` (M1-S2-T05)
  - `HostStatus` in `src/controller/hosts/host-state.ts`: `type HostStatus = { state: HostState; cause?: string; hint?: string; facts?: HostFacts; containers: Known<ContainerData[]>; lastGoodCheck?: number; load?: HostLoad }` (M1-S2-T11)
  - `HostService` in `src/controller/hosts/host-service.ts`: `interface HostService // add, change, status, access, startChecks, stopChecks, view and remove have their own member signatures` (M1-S4-T11)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `createCallTarget` in `src/controller/server-interface/call-target.ts`: `createCallTarget(controller: Controller, handlers: Map<string, Handler>): CallTarget` (M3-S1-T08)
  - `withCode` in `src/controller/server-interface/call-target.ts`: `withCode<T>(outcome: Outcome<T>, codes: Record<string, ErrorCode>): Outcome<T, ErrorCode>` (M3-S1-T08)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `hostObject` in `src/controller/server-interface/state.ts`: `hostObject(controller: Controller, record: HostRecord): Host` (M3-S1-T10)
  - `Host` in `src/shared/api/state.ts`: `type Host // the fields of table 16` (M3-S1-T10)

**Goal.** A client can add, change, examine and remove a host through the server interface.

**Steps**
1. In `src/shared/api/hosts.ts`, define the four methods with `defineMethod`. The class of `host.update` is `record`, and that of the others is `host`.
2. In `host-service.ts`, add `examine(hostId: string): Promise<Outcome<HostStatus, "not_found">>` to `HostService`. It calls `examineHost` with the result of `access`, stores the new status and returns it, also for a failed examination.
3. In `src/controller/hosts/calls.ts`, export `hostHandlers`. `host.add`, `host.update` and `host.remove` call `add`, `change` and `remove` of `controller.hosts`, and answer with `hostObject`, or for `remove` with one entry of `stayed` for each entry of `stays` whose `result` is `stays`: its `object` as `name`, and its `cause`.
4. Map the reasons with `withCode`: `name_in_use` gives `name-in-use`; `target_in_use`, `same_engine`, `host_in_use`, `in_use`, `has_workspaces` and `used_by_projects` give `object-in-use`; `local_host` gives `state-not-permitted`; `not_found` and `absent` give `object-not-known`; `not_saved`, `no_free_identifier` and `bad_record` give `store-not-writable`; all others give `parameter-not-valid`.
5. `host.probe` calls `examine` and gives five checks in this sequence: `engine`, `seccomp`, `user-namespaces`, `control-groups` and `processor`. A fact that is known and good is `ok`, one that is known and bad is `fail`, and one that is not known is `not known` with its cause. Without an answer of the engine, all five are `not known`.
6. `deep: true` gives `failure("function-not-available", ...)` until M6-S4. Add `hostHandlers` to `productHandlers`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-10: host.update changes only the named values` | `src/controller/hosts/calls.test.ts` | Through `createCallTarget` on `startTestController`, `host.update` with `{ id: "local", logins: false, maxWorkspaces: 3 }` gives a `Host` with these two values and the name `local`. |
| `CLI-11: a host with a workspace stays` | same | A second host whose identifier a workspace record has: `host.remove` gives `failure` with `object-in-use` and the text `The host has these workspaces: <name of the workspace>.`, and the host record is there. Without the workspace, the record is absent after the call. |
| `CLI-10: a value that is not permitted has its code` | same | `host.add` with the port 70000 gives `parameter-not-valid`, and with the name `local` it gives `name-in-use`. The store has no new host. |
| `CLI-10: host.probe gives not known without an answer` | same | With `programs` of a fake engine whose rule for `info` has `hang: true`, and a `TestClock` that the test moves by 30000 ms: `checks` has five entries with `result: "not known"` and a cause. |

**Acceptance**

```sh
bun test src/controller/hosts/calls.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No handler makes a message of its own: the text comes from the host service.
- [ ] `productHandlers` is the only place that joins `hostHandlers`.

**Out of scope.** The command line (M3-S2-T06b). The connection to a remote host (M3-S13). The deep examination (M6-S4). `host.lost` (M3-S13).

### M3-S2-T06b Add the commands host and doctor

- Size: medium
- Depends on: M3-S2-T06
- Implements: CLI-9, CLI-10, CLI-11
- Secondary: HST-49, HST-54
- Read: docs/specs/interfaces/command-line.md table 1; docs/specs/hosts/hosts.md requirements HST-49 and HST-54
- Files: create `src/cli/commands/host.ts`; create `src/cli/commands/host.test.ts`; change `src/cli/command.ts`
- Gives:
  - `HOST_COMMANDS` in `src/cli/commands/host.ts`: `const HOST_COMMANDS: CommandSpec[]`
  - `mindhead host add` in `src/cli/commands/host.ts`: `mindhead host add <SSH target> [--name <name>] [--port <n>] [--identity <file>] [--engine <engine>] [--logins on|off]`
- Uses:
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `commandFailure` in `src/cli/command.ts`: `commandFailure(code: ErrorCode, what: string, cause: string): CommandResult` (M3-S2-T01)
  - `makeCliBench` in `src/testing/cli-bench.ts`: `makeCliBench(target: CallTarget): Promise<CliBench>` (M3-S2-T04)
  - `selectHost` in `src/cli/select.ts`: `selectHost(name: string, hosts: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `host.add` in `src/shared/api/hosts.ts`: `host.add({ target: string; name?: string; port?: number; identityFile?: string; engine?: "podman" | "docker"; logins?: boolean }): Host` (M3-S2-T06)
  - `host.update` in `src/shared/api/hosts.ts`: `host.update({ id: string; name?: string; engine?: "podman" | "docker"; logins?: boolean; maxWorkspaces?: number }): Host` (M3-S2-T06)
  - `host.remove` in `src/shared/api/hosts.ts`: `host.remove({ id: string }): { stayed: { name: string; cause: string }[] }` (M3-S2-T06)
  - `host.probe` in `src/shared/api/hosts.ts`: `host.probe({ id: string; deep?: boolean }): { checks: Check[]; facts?: HostFacts }` (M3-S2-T06)

**Goal.** A person adds, changes, examines and removes a host from the command line.

**Steps**
1. In `host.ts`, export `HOST_COMMANDS` and add it to `COMMANDS`. `host add <SSH target> [--name] [--port] [--identity] [--engine] [--logins on/off]` sends `host.add` with only the given values.
2. Without `--logins` and with a terminal as standard input, ask `Can account logins go to this host? [y/N]` on standard error before the call. `y` and `yes` give `logins: true`, and each other answer and the end of the input give `false`. Without a terminal, send `logins: false` and print `Account logins do not go to this host.` on standard error (HST-54).
3. `host set <host> [--name] [--engine] [--logins on/off] [--max-workspaces n]` finds the host with `selectHost` in the answer of `state`, and sends `host.update` with only the given values. Without an option, it is a usage failure.
4. `host rm <host>` sends `host.remove`. Without an object that stayed, the text is `The host <name> is removed.` Else print one line `stays on <name>: <object>: <cause>` for each, and no other line.
5. For `object-in-use`, the error of the server has the names of the workspaces or projects. Print it without a change (HST-49).
6. `doctor [host]` sends `host.probe` for the host, or for `local`, and prints a table with the columns `CHECK`, `RESULT` and `CAUSE`. If a check is not `ok`, the last line is `Not all checks are ok.` The exit code is 0, because the examination succeeded.
7. `doctor --deep` and `host login` are in the help and give `commandFailure("function-not-available", ...)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-10: host add sends each option` | `src/cli/commands/host.test.ts` | With `makeCliBench(new RecordingTarget())`, `host add u@h --name b --port 2222 --identity /k --engine docker --logins on` gives one `host.add` with `{ target: "u@h", name: "b", port: 2222, identityFile: "/k", engine: "docker", logins: true }`. |
| `CLI-10 HST-54: host add asks for the login policy` | same | With `terminal: true` and `answers: ["y"]`, `stderr` has the question, and the call has `logins: true`. Without a terminal, the call has `logins: false`, and `stderr` has `Account logins do not go to this host.` |
| `CLI-10: host set sends only the named values` | same | `host set local --max-workspaces 3` gives one `host.update` with exactly `{ id: "local", maxWorkspaces: 3 }`. |
| `CLI-11 HST-49: host rm of a host in use names what uses it` | same | The target answers `failure("object-in-use", "The host b has the workspaces red, blue.")`. `exitCode` is 1, and `stderr` has `red, blue`. With `{ stayed: [{ name: "v1", cause: "in use" }] }`, `stdout` is `stays on b: v1: in use`. |
| `CLI-9: doctor gives a result for each check` | same | Three checks with `ok`, `fail` and `not known` give three rows with these words and causes, the last line `Not all checks are ok.` and `exitCode` 0. |

**Acceptance**

```sh
bun test src/cli/commands/host.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `host rm` prints no word of success if an object stayed.
- [ ] Each command of this card gets its host from `selectHost` and sends the identifier.

**Out of scope.** `doctor <workspace>` (M6-S4). `host login` (M3-S13). `host lost` (M3-S13).

### M3-S2-T07 Add the project commands

- Size: medium
- Depends on: M3-S2-T06
- Implements: none
- Secondary: CLI-12
- Read: docs/specs/interfaces/server-interface.md table 16 rows `Project`, `Egress` and `Limits`, and table 19; docs/specs/controller/projects.md table 1
- Files: create `src/shared/api/projects.ts`; create `src/controller/projects/calls.ts`; create `src/controller/projects/calls.test.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `project.add` in `src/shared/api/projects.ts`: `project.add({ source: string; name?: string; host?: string; harness?: string; egress?: Egress }): Project`
  - `project.update` in `src/shared/api/projects.ts`: `project.update({ id: string; patch: Partial<Project> }): Project`
  - `projectHandlers` in `src/controller/projects/calls.ts`: `projectHandlers(controller: Controller): Map<string, Handler>`
  - `flattenPatch` in `src/controller/projects/calls.ts`: `flattenPatch(patch: object): Record<string, unknown>`
- Uses:
  - `ProjectService.set` in `src/controller/projects/project-service.ts`: `set(caller: ActionCaller, projectId: string, values: Record<string, unknown>, signal?: AbortSignal): Promise<Outcome<StoredProject, SetRefusal>>` (M1-S5-T05b)
  - `ProjectService.add` in `src/controller/projects/project-service.ts`: `add(caller: ActionCaller, input: { source: string; name?: string; mainBranch?: string; settings?: Record<string, unknown> }, signal?: AbortSignal): Promise<Outcome<StoredProject, AddRefusal | "not_permitted">>` (M1-S5-T05b)
  - `PROJECT_FIELDS` in `src/shared/project-fields.ts`: `const PROJECT_FIELDS: Readonly<Record<ProjectSettingKey, string>>` (M3-S1-T08d)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `withCode` in `src/controller/server-interface/call-target.ts`: `withCode<T>(outcome: Outcome<T>, codes: Record<string, ErrorCode>): Outcome<T, ErrorCode>` (M3-S1-T08)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `projectObject` in `src/controller/server-interface/state.ts`: `projectObject(record: ProjectRecord): Project` (M3-S1-T10)
  - `Project` in `src/shared/api/state.ts`: `type Project // the fields of table 16` (M3-S1-T10)

**Goal.** A client can add a project and change its settings through the server interface.

**Steps**
1. In `src/shared/api/projects.ts`, define `project.add` (class `external`, `unanswered: "origin-no-answer"`) and `project.update` (class `record`).
2. In `src/controller/projects/calls.ts`, export `flattenPatch`. It gives one entry for each value of the patch. The key is the setting whose path `PROJECT_FIELDS` has, for example `pids` for `defaults.limits.pids`. A path without a setting is its own key. A list is one value.
3. Export `projectHandlers`. `project.add` calls `add` of `controller.projects` with the caller `{ kind: "person" }`. Its input `settings` has `host`, `harness`, `networkMode` and `allow` for the values that the call has. The service checks them before it makes a project, thus a refused value leaves no project.
4. `project.update` calls `set` with the caller `{ kind: "person" }` and the entries of `flattenPatch`. An unknown key gives `parameter-not-valid`. The answer is `projectObject`.
5. Map the reasons with `withCode`: `name_in_use` gives `name-in-use`; `not_found` gives `object-not-known`; `not_saved` gives `store-not-writable`; `host_not_online` gives `engine-no-answer`; each reason of `EngineRefusal` gives `engine-refused`, and each of `GitRefusal` gives `origin-refused`. All others are values that are not permitted: they give `parameter-not-valid`.
6. Add `projectHandlers` to `productHandlers`. `examine` of `project.add` looks for a project with the same source and gives its `projectObject`, or `ABSENT`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-12: project.add registers a directory` | `src/controller/projects/calls.test.ts` | With a repository of `makeGitRepository` as `source`, the answer has `defaultBranch: "main"`, and the store has one project. A path without a directory gives `parameter-not-valid` and no record. |
| `CLI-12: project.update changes only the named settings` | same | `{ patch: { defaults: { limits: { pids: 512 } } } }` changes `defaults.limits.pids`, and each other field of the `Project` is equal to the one before. The value 100 gives `parameter-not-valid`, and the value stays 512. |
| `CLI-12: a project without a mode has the mode public` | same | `project.add` without `egress` gives `defaults.egress` with `mode: "public"` and `allow: []`. |

**Acceptance**

```sh
bun test src/controller/projects/calls.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The checks of the values are in the project service. No handler has a limit of its own.

**Out of scope.** The command line (M3-S2-T07b). `project.remove` (M3-S12) and `project.image` (M4-S12-T01b).

### M3-S2-T07b Add the command project

- Size: medium
- Depends on: M3-S2-T06b, M3-S2-T07
- Implements: CLI-12
- Read: docs/specs/interfaces/command-line.md table 2; docs/specs/controller/projects.md table 1
- Files: create `src/cli/commands/project.ts`; create `src/cli/commands/project.test.ts`; change `src/cli/command.ts`
- Gives:
  - `PROJECT_COMMANDS` in `src/cli/commands/project.ts`: `const PROJECT_COMMANDS: CommandSpec[]`
- Uses:
  - `PROJECT_FIELDS` in `src/shared/project-fields.ts`: `const PROJECT_FIELDS: Readonly<Record<ProjectSettingKey, string>>` (M3-S1-T08d)
  - `PROJECT_SETTINGS` in `src/shared/project-settings.ts`: `const PROJECT_SETTINGS: readonly ProjectSetting[]` (M1-S5-T05)
  - `Project` in `src/shared/api/state.ts`: `type Project // the fields of table 16` (M3-S1-T10)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `selectHost` in `src/cli/select.ts`: `selectHost(name: string, hosts: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `project.add` in `src/shared/api/projects.ts`: `project.add({ source: string; name?: string; host?: string; harness?: string; egress?: Egress }): Project` (M3-S2-T07)

**Goal.** A person adds a project and changes its settings from the command line.

**Steps**
1. In `project.ts`, export `PROJECT_COMMANDS` and add it to `COMMANDS`. `project add <address or directory> [--name] [--host] [--harness] [--network mode]` makes a path of an existing directory absolute, and sends `project.add` with a time limit of 600000 ms, because the first copy can be large.
2. `--network` accepts `public`, `allowlist` and `open` and goes into `egress: { mode, allow: [] }`. Another value is a usage failure. Without the option, send no `egress`: the controller then uses `public` (PRJ-52). `--host` takes a name and sends the identifier that `selectHost` gives.
3. After a success, print the lines `Project: <name>`, `Main branch: <branch>` and `Network mode: <mode>`.
4. `project set <project> <options>` has the options of `PROJECT_SETTINGS`, and makes its `options` from this list. Each given value goes to the field of the patch at the path that `PROJECT_FIELDS` has for its `key`.
5. The form of a value: `on` and `off` become `true` and `false`; `--allow` and `--ports` are lists with commas; `--memory`, `--cpus`, `--pids`, `--test-limit` and `--ports` are numbers, and a text that is not a number is a usage failure. An empty value sends `null`, which means the default.
6. `project set` without an option is a usage failure. After a success, print one line `<label>: <value>` for each changed setting.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-12: project add sends the directory as an absolute path` | `src/cli/commands/project.test.ts` | With the bench and `cwd` in a temporary directory that has the directory `code`, `project add code --name demo` gives one `project.add` with `{ source: "<cwd>/code", name: "demo" }`. |
| `CLI-12: project add names the network mode` | same | Without `--network`, the call has no `egress`. The target answers a `Project` with the mode `public`, and `stdout` has the line `Network mode: public`. |
| `CLI-12: each setting of table 1 has its option` | same | The test reads the options of table 1 in "docs/specs/controller/projects.md". `project set` has exactly these options and `--json`, and a value for each one gives a field in the recorded `patch`. |
| `CLI-12: project set sends only the named settings` | same | `project set demo --pids 512 --containers on` gives the patch `{ defaults: { limits: { pids: 512 }, nested: true } }`. `--pids many` gives `exitCode` 1 and no call. |

**Acceptance**

```sh
bun test src/cli/commands/project.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The CLI checks only the form of a value. The limits are in the controller.
- [ ] A new entry of `PROJECT_SETTINGS` needs no change of this file, unless its value has a new form.

**Out of scope.** The offer of `allowlist` with a list (CLI-61, M5-S3). `project rm` (M3-S12) and `project image` (M6-S8).

### M3-S2-T08 Make, list and pin workspaces

- Size: medium
- Depends on: M3-S2-T07
- Implements: none
- Secondary: CLI-16, CLI-17
- Read: docs/specs/interfaces/server-interface.md tables 8 and 20, rows `workspace.create` and `workspace.pin`; docs/specs/workspaces/lifecycle.md section 4.10
- Files: create `src/shared/api/workspaces.ts`; change `src/shared/records/projects.ts`; change `src/controller/lifecycle/create-workspace.ts`; create `src/controller/lifecycle/calls.ts`; create `src/controller/lifecycle/calls.test.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace`
  - `workspace.pin` in `src/shared/api/workspaces.ts`: `workspace.pin({ id: string; pinned?: boolean }): null`
  - `lifecycleHandlers` in `src/controller/lifecycle/calls.ts`: `lifecycleHandlers(controller: Controller): Map<string, Handler>`
  - `CreateInput` in `src/controller/lifecycle/create-workspace.ts`: `type CreateInput = { id?: string; projectId: string; hostId: string; name?: string; taskPrompt: string; role?: WorkspaceRecord["role"]; parentId?: string; branch?: string; base?: string; values?: Partial<WorkspaceValues>; known?: KnownValues; operation?: string }`
- Uses:
  - `benchController` in `src/testing/test-controller.ts`: `benchController(bench: LifecycleBench): Promise<{ controller: Controller; stop(): Promise<void> }>` (M3-S1-T08c)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `workspaceKind` in `src/shared/records/projects.ts`: `const workspaceKind: RecordKind<WorkspaceRecord>` (M0-S3-T02b)
  - `runBackgroundTask` in `src/controller/diagnostics/background.ts`: `runBackgroundTask(context: { logger: Logger; problems: Problems; ids: IdSource }, name: string, task: () => Promise<Outcome<true>>): Promise<void>` (M0-S4-T09)
  - `valuesForWorkspace` in `src/controller/projects/workspace-values.ts`: `valuesForWorkspace(request: Partial<WorkspaceValues>, project: ProjectRecord): WorkspaceValues` (M1-S5-T06)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `withCode` in `src/controller/server-interface/call-target.ts`: `withCode<T>(outcome: Outcome<T>, codes: Record<string, ErrorCode>): Outcome<T, ErrorCode>` (M3-S1-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `workspaceObject` in `src/controller/server-interface/state.ts`: `workspaceObject(controller: Controller, view: WorkspaceView): Workspace` (M3-S1-T10)
  - `makeWorkspaceRecord` in `src/controller/lifecycle/create-workspace.ts`: `makeWorkspaceRecord(deps: LifecycleDeps, input: CreateInput): Promise<Outcome<CreatedStart, string>>` (M2-S7-T02b)
  - `viewsOf` in `src/controller/components/workspace-access.ts`: `viewsOf(controller: Controller): WorkspaceView[]` (M3-S1-T08b)

**Goal.** A client makes a workspace and gets its identifier before the start is complete, and a pin has its time in the store.

**Steps**
1. In `src/shared/api/workspaces.ts`, define `workspace.create` (class `host`) and `workspace.pin` (class `record`).
2. In `src/shared/records/projects.ts`, add to the schema of `workspaceKind` the optional fields `operationId` (32 hexadecimal digits), `createdAt` and `pinnedAt`. `pinnedAt` takes the place of `pinned`: an entry with `pinned: true` and without a time counts as a pin with the time 0. They are an addition to the specification.
3. In `create-workspace.ts`, add the optional fields `id` and `operation` to `CreateInput`. The other fields stay. A given `id` is the identifier of the workspace; without it, `makeWorkspaceRecord` makes one as before. `makeWorkspaceRecord` stores it as `operationId`, and `clock.now()` as `createdAt`, in the transaction that makes the record. It stays the only function that makes a record.
4. In `src/controller/lifecycle/calls.ts`, export `lifecycleHandlers`. `workspace.create` calls `makeWorkspaceRecord` with the prompt, `base` as `branch`, the host of the call or of `valuesForWorkspace`, and the other values as `values`. Then it runs `startWorkspace` with `first_start` in `runBackgroundTask` with the name `start:<id>`, and answers with `workspaceObject`.
5. Map the reasons of `makeWorkspaceRecord` with `withCode`: `invalid` gives `parameter-not-valid`; `not_found`, `host_absent` and `project_absent` give `object-not-known`; `no_base_commit` gives `origin-no-answer`; `setting_not_correct` gives `settings-not-valid`; `host_not_online` gives `engine-no-answer`; each other `StartRefusal` gives `state-not-permitted`.
6. `examine` of `workspace.create` looks for the workspace whose `operationId` is `context.operation`. It gives its `workspaceObject`, or `ABSENT`. If its state is `creating`, the continuation of the controller start does the rest.
7. `workspace.pin` writes `pinnedAt` with `clock.now()`, or removes it for `pinned: false`. An unknown workspace gives `object-not-known`. Let `workspaceObject` give `pinnedAt`. Add `lifecycleHandlers` to `productHandlers`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-16: workspace.create answers before the start is complete` | `src/controller/lifecycle/calls.test.ts` | On `benchController` with a bench that holds the engine command `create`, the call gives a `Workspace` with `state: "creating"` and the given name and host. `viewsOf` has one more entry. |
| `CLI-16: a repeat after an interruption makes no second workspace` | same | The test calls `makeWorkspaceRecord` with `operation: O`, puts the record `OPERATION` with the state `intended` for O into the store, and sends `workspace.create` with O. The answer has the identifier of the first workspace, and the store has one workspace. |
| `CLI-17: a pin has its time and goes away` | same | `workspace.pin` gives `pinnedAt` equal to the time of the `TestClock` in `state`. With `pinned: false`, the field is absent. |

**Acceptance**

```sh
bun test src/controller/lifecycle/calls.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The task prompt is in the record of the workspace and in no log entry.
- [ ] A failed start is a problem of the controller and a state of the workspace, and never a lost exception.

**Out of scope.** The commands `new`, `ls` and `pin` (M3-S2-T08b). `--skill`, `--issue`, `--template` and `--from-removed` (M5-S8, M3-S10, M5-S10, M3-S11).

### M3-S2-T08b Add the commands new, ls and pin

- Size: medium
- Depends on: M3-S2-T07b, M3-S2-T08
- Implements: CLI-16, CLI-17
- Read: docs/specs/interfaces/command-line.md table 3
- Files: create `src/cli/commands/workspaces.ts`; create `src/cli/commands/workspaces.test.ts`; change `src/cli/command.ts`; create `tests/e2e/command-line.test.ts`
- Gives:
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]`
  - `sortWorkspaces` in `src/cli/commands/workspaces.ts`: `sortWorkspaces(workspaces: readonly Workspace[]): Workspace[]`
  - `mindhead new` in `src/cli/commands/workspaces.ts`: `mindhead new "<task>" [--project <name>] [--host <name>] [--harness <name>] [--model <name>] [--name <name>] [--base <branch>]`
  - `mindhead ls` in `src/cli/commands/workspaces.ts`: `mindhead ls [--archived] [--json]`
- Uses:
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `Workspace` in `src/shared/api/state.ts`: `type Workspace // the fields of table 16, with AgentStatus and TerminalInfo` (M3-S1-T10)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `commandFailure` in `src/cli/command.ts`: `commandFailure(code: ErrorCode, what: string, cause: string): CommandResult` (M3-S2-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `startServe` in `src/testing/run-cli.ts`: `startServe(home: string, options?: { args?: string[]; env?: Record<string, string> }): Promise<{ url: string; pid: number; stop(): Promise<number> }>` (M3-S2-T02)
  - `readRepository` in `src/cli/repository.ts`: `readRepository(cwd: string, clock: Clock): Promise<Outcome<Found<Repository>, "git-failed">>` (M3-S2-T05)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `selectHost` in `src/cli/select.ts`: `selectHost(name: string, hosts: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `findProject` in `src/cli/select.ts`: `findProject(option: string | undefined, repository: Outcome<Found<Repository>, "git-failed">, projects: readonly (NamedObject & { source: string })[]): Outcome<NamedObject, "absent" | "ambiguous" | "ask-for-project">` (M3-S2-T05)
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace` (M3-S2-T08)

**Goal.** `mindhead new` starts a workspace on the selected host with the selected name, and `ls` lists the workspaces.

**Steps**
1. In `workspaces.ts`, export `WORKSPACE_COMMANDS` and add it to `COMMANDS`. `new "<task>" [--project] [--host] [--harness] [--model] [--name] [--base]` gets the project from `findProject` with the result of `readRepository`, and the host from `selectHost`.
2. Send `workspace.create` with the task as `prompt` and only the given values. The text is `The start of <name> continues. Use "mindhead ls" to see its state.` An empty task is a usage failure.
3. Export `sortWorkspaces`: first those with `pinnedAt`, the newest pin first, then the others by `stateAt`, the newest first. `ls` prints the columns `NAME`, `PROJECT`, `HOST`, `STATE` and `PIN`. `STATE` is the field `shown`, and `PIN` is `pin` or empty.
4. `ls` leaves out each workspace with `archivedAt`. `ls --archived` lists only those.
5. `pin <workspace>` and `unpin <workspace>` use `selectWorkspace` and send `workspace.pin` with `pinned: true` or `false`. `model` is in the help and gives `commandFailure("function-not-available", ...)` until M5-S7.
6. In `tests/e2e/command-line.test.ts`, use `forEachTarget("command line", ...)`. In `beforeAll`, call `startServe(target.home)`, make a repository with `makeGitRepository`, and run `runCli(["project", "add", <path>, "--name", "demo"], { home: target.home })`.
7. Wait for a state with a loop that calls `ls --json` each 500 ms, at most 240000 ms.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-16: new sends the selected values` | `src/cli/commands/workspaces.test.ts` | With the bench, a project `demo` and the host `local`, `new "x" --project demo --host local --name red --base main` gives one `workspace.create` with `{ projectId: <id>, prompt: "x", hostId: "local", name: "red", base: "main" }`. |
| `CLI-17: a workspace with a pin is first in the list` | same | `sortWorkspaces` of `a` (stateAt 3), `b` (stateAt 2) and `c` (stateAt 1, pinnedAt 9) gives `c`, `a`, `b`. Without the pin it gives `a`, `b`, `c`. |
| `CLI-17: pin and unpin send the pin of one workspace` | same | `pin red` gives one `workspace.pin` with `{ id: <id of red>, pinned: true }`, and `unpin red` gives one with `pinned: false`. |
| `CLI-16: new makes a workspace with the name on the host` | `tests/e2e/command-line.test.ts` | `runCli(["new", "x", "--project", "demo", "--host", "local", "--name", "red"], { home: target.home })` gives `exitCode` 0. `ls --json` then gives one entry with the name `red`, `hostId: "local"` and, in the time limit, `shown: "running"`. |

**Acceptance**

```sh
bun test src/cli/commands/workspaces.test.ts
bun test tests/e2e/command-line.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `new` does not say that the workspace runs.
- [ ] Each command sends the identifier of the workspace and not its name.

**Out of scope.** The agent of the workspace (M3-S3). `ls --now` (M5-S3).

### M3-S2-T09 Show an effect and get a confirmation

- Size: medium
- Depends on: M3-S2-T08
- Implements: none
- Secondary: CLI-47, CLI-48, CLI-53
- Read: docs/specs/interfaces/server-interface.md section 4 "Effects and confirmations", table 16 row `Effect`, and table 24 row `confirmation.add`
- Files: create `src/shared/effect.ts`; create `src/shared/api/effects.ts`; create `src/controller/server-interface/effects.ts`; create `src/controller/server-interface/effects.test.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/server-interface/state.ts`
- Gives:
  - `EffectItem` in `src/shared/effect.ts`: `type EffectItem = { kind: string; id: string; name: string; action: "delete" | "replace" | "stop" }`
  - `OmittedItem` in `src/shared/effect.ts`: `type OmittedItem = { path: string; type: string; size?: number; cause: string }`
  - `EffectContent` in `src/shared/effect.ts`: `type EffectContent = { items: EffectItem[]; losses: OmittedItem[]; failure?: string }`
  - `Effect` in `src/shared/effect.ts`: `type Effect = EffectContent & { effect: string }`
  - `effectIdentifier` in `src/shared/effect.ts`: `effectIdentifier(content: EffectContent): string`
  - `effect.get` in `src/shared/api/effects.ts`: `effect.get({ method: string; params: object }): Effect`
  - `confirmation.add` in `src/shared/api/effects.ts`: `confirmation.add({ method: string; params: object; effect: string }): { id: string; expiresAt: number }`
  - `Effects` in `src/controller/server-interface/effects.ts`: `class Effects { register(method: string, read: (params: unknown) => Promise<Outcome<EffectContent, ErrorCode>>): void; get(method: string, params: unknown): Promise<Outcome<Effect, ErrorCode>>; check(method: string, params: unknown, effect: string): Promise<Outcome<true, ErrorCode>> }`
  - `effectHandlers` in `src/controller/server-interface/effects.ts`: `effectHandlers(controller: Controller): Map<string, Handler>`
  - `Controller.effects` in `src/controller/components/start-controller.ts`: `controller.effects: Effects`
- Uses:
  - `Store.put` in `src/controller/store/store.ts`: `put<T>(kind: RecordKind<T>, value: T): Promise<Outcome<number, StoreRefusal>>` (M0-S2-T01b)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `newShortId` in `src/shared/records/identifiers.ts`: `newShortId(ids: IdSource): string` (M0-S3-T01)
  - `confirmationRequestKind` in `src/shared/records/texts.ts`: `const confirmationRequestKind: RecordKind<ConfirmationRequestRecord>` (M0-S3-T07c)
  - `ErrorCode` in `src/shared/errors/error-codes.ts`: `type ErrorCode = keyof typeof ERROR_CODES` (M0-S4-T06)
  - `Handler` in `src/controller/server-interface/call-target.ts`: `type Handler = { run(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>>; examine?(params: unknown, context: CallContext): Promise<Outcome<unknown, ErrorCode>> }` (M3-S1-T08)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)

**Goal.** The controller tells the effect of an operation, does the operation only for the effect that the person confirmed, and stores a confirmation request.

**Steps**
1. In `src/shared/effect.ts`, export the types and `effectIdentifier`. It gives the SHA-256 of the content as JSON with sorted keys, as 64 hexadecimal digits. Sort the items by kind and identifier and the losses by path first, so that the sequence has no effect.
2. In `src/shared/api/effects.ts`, define `effect.get` (class `read`) and `confirmation.add` (class `record`).
3. In `effects.ts`, export `Effects`. `register` keeps the read function of a method. A second one for the same method throws a `Bug`. `get` calls it and adds the identifier. A method without an entry gives `failure("parameter-not-valid", "The method <method> has no effect to confirm.")`.
4. `check` reads the effect again. A different identifier gives `failure("effect-changed", "The effect changed after the question.")`. A `failure` and an `unknown` of the read stay as they are.
5. In `start-controller.ts`, add the field `effects` with one new `Effects` to `Controller`.
6. Export `effectHandlers` and add it to `productHandlers`. `effect.get` calls `get`. `confirmation.add` writes a record of `confirmationRequestKind` with `Store.put`: a new identifier of `newShortId`, the method, `parameters`, the effect identifier and `endsAt`, which is `clock.now() + 86400000`. The answer gives `endsAt` as `expiresAt`. It does no operation.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-48: the controller refuses an old effect` | `src/controller/server-interface/effects.test.ts` | The registered function gives one item. `check` with the identifier of `get` gives `success`. After the function gives two items, `check` with the old identifier gives `failure` with `effect-changed`. |
| `CLI-47: the sequence of the items does not change the identifier` | same | `effectIdentifier` of two items is equal for the two sequences, and different after a change of one name. |
| `CLI-48: an effect that is not known stays not known` | same | A function that gives `unknown("timeout", "x")` makes `get` and `check` give `unknown` with `timeout`. |
| `CLI-53: a confirmation request is stored and does nothing` | same | `confirmation.add` gives `expiresAt` equal to the time of the `TestClock` and 86400000. The store has one record with the method and the parameters, and the registered test handler ran 0 times. |

**Acceptance**

```sh
bun test src/controller/server-interface/effects.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] An effect that is not known never appears as an empty list.

**Out of scope.** The question to the person (M3-S2-T09b). The first method with an effect is `workspace.renew` (M3-S2-T10). The answer to a confirmation request (M4-S1 and M5-S3).

### M3-S2-T09b Ask a person before an effect

- Size: medium
- Depends on: M3-S2-T08b, M3-S2-T09
- Implements: CLI-47, CLI-48, CLI-53
- Read: docs/specs/interfaces/command-line.md section 4 "Confirmation and force"
- Files: create `src/cli/confirm.ts`; create `src/cli/confirm.test.ts`
- Gives:
  - `readEffect` in `src/cli/confirm.ts`: `readEffect(client: ApiClient, method: string, params: object): Promise<Outcome<Effect, ErrorCode>>`
  - `showEffect` in `src/cli/confirm.ts`: `showEffect(effect: Effect, context: CliContext): void`
  - `confirmEffect` in `src/cli/confirm.ts`: `confirmEffect(client: ApiClient, method: string, params: object, context: CliContext): Promise<Outcome<string, "refused" | "waits" | ErrorCode>>`
  - `confirmResult` in `src/cli/confirm.ts`: `confirmResult(outcome: Outcome<string, "refused" | "waits" | ErrorCode>): CommandResult`
- Uses:
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }> }` (M3-S1-T09)
  - `CliContext` in `src/cli/command.ts`: `type CliContext = { env: Record<string, string | undefined>; stdin: NodeJS.ReadStream; stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream; cwd: string; clock: Clock; ids: IdSource; connect(): Promise<Outcome<ApiClient, string>> }` (M3-S2-T01)
  - `CommandResult` in `src/cli/command.ts`: `type CommandResult = { kind: "success" | "wait"; data: unknown; text: string } | { kind: "failure" | "not-known"; error: ApiError }` (M3-S2-T01)
  - `commandFailure` in `src/cli/command.ts`: `commandFailure(code: ErrorCode, what: string, cause: string): CommandResult` (M3-S2-T01)
  - `resultOf` in `src/cli/output.ts`: `resultOf<T>(outcome: Outcome<T> & { error?: ApiError }, what: string, toText: (value: T) => string): CommandResult` (M3-S2-T04)
  - `effect.get` in `src/shared/api/effects.ts`: `effect.get({ method: string; params: object }): Effect` (M3-S2-T09)
  - `confirmation.add` in `src/shared/api/effects.ts`: `confirmation.add({ method: string; params: object; effect: string }): { id: string; expiresAt: number }` (M3-S2-T09)
  - `Effect` in `src/shared/effect.ts`: `type Effect = EffectContent & { effect: string }` (M3-S2-T09)

**Goal.** A command shows the effect of a deletion or a replacement and sends it only after the answer of the person.

**Steps**
1. In `confirm.ts`, export `readEffect`, which calls `effect.get`, and `showEffect`, which prints on standard error one line `<action>: <kind> <name>` for each item, one line `loss: <path> (<cause>)` for each loss, and `failure: <text>` if the effect has one.
2. Export `confirmEffect`. It calls `readEffect` and `showEffect`. If standard input is a terminal, it asks `Continue? [y/N]` on standard error. Only `y` and `yes` give the effect identifier. Each other answer and the end of the input give `failure("refused", "The person did not confirm.")`.
3. If standard input is not a terminal, call `confirmation.add` with the method, the parameters and the effect identifier, and give `failure("waits", "The operation waits for a confirmation in the Inbox: <id>.")`.
4. A `failure` or an `unknown` of `effect.get` is returned without a question.
5. Export `confirmResult`. `waits` gives a wait (exit code 3) with the message as its text, `refused` a `commandFailure` with `confirmation-necessary`, and each other result goes through `resultOf`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-47: the effect is shown before the question` | `src/cli/confirm.test.ts` | A context with streams in memory, a terminal and the answer `n`, and an effect with the items `red` and `blue`: `stderr` has the two names before `Continue? [y/N]`, and the result is `failure` with `refused`. The answer `y` gives the effect identifier. |
| `CLI-48: without an answer there is no confirmation` | same | The end of the input gives `refused`. With `effect.get` that gives `unknown`, the result is `unknown`, and `stderr` has no `Continue?`. |
| `CLI-53: without a terminal the CLI makes a confirmation request` | same | The `RecordingTarget` gets one `confirmation.add` with the method, the parameters and the shown effect. `finish(confirmResult(outcome), input, context)` gives 3. |

**Acceptance**

```sh
bun test src/cli/confirm.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/cli/confirm.ts` is the only place that asks a question about an effect.

**Out of scope.** The first command that uses it is `restart` (M3-S2-T10c).

### M3-S2-T10 Stop, start, restart and archive a workspace

- Size: medium
- Depends on: M3-S2-T09
- Implements: none
- Secondary: CLI-18, LFC-56, LFC-57
- Read: docs/specs/workspaces/lifecycle.md section 4.10; docs/specs/interfaces/server-interface.md table 20, rows `workspace.start`, `workspace.renew`, `workspace.stop` and `workspace.archive`
- Files: change `src/shared/api/workspaces.ts`; change `src/controller/lifecycle/restart.ts`; change `src/controller/lifecycle/calls.ts`; change `src/controller/lifecycle/calls.test.ts`
- Gives:
  - `workspace.start` in `src/shared/api/workspaces.ts`: `workspace.start({ id: string }): null`
  - `workspace.stop` in `src/shared/api/workspaces.ts`: `workspace.stop({ id: string }): null`
  - `workspace.renew` in `src/shared/api/workspaces.ts`: `workspace.renew({ id: string; effect: string }): null`
  - `workspace.archive` in `src/shared/api/workspaces.ts`: `workspace.archive({ id: string; archived?: boolean }): Workspace`
  - `answerOrContinue` in `src/controller/lifecycle/calls.ts`: `answerOrContinue(controller: Controller, name: string, task: () => Promise<Outcome<unknown>>): Promise<Outcome<null>>`
  - `processesThatEnd` in `src/controller/lifecycle/restart.ts`: `processesThatEnd(link: WorkspaceLink): Promise<Outcome<string[]>>`
- Uses:
  - `Controller.effects` in `src/controller/components/start-controller.ts`: `controller.effects: Effects` (M3-S2-T09)
  - `benchController` in `src/testing/test-controller.ts`: `benchController(bench: LifecycleBench): Promise<{ controller: Controller; stop(): Promise<void> }>` (M3-S1-T08c)
  - `runBackgroundTask` in `src/controller/diagnostics/background.ts`: `runBackgroundTask(context: { logger: Logger; problems: Problems; ids: IdSource }, name: string, task: () => Promise<Outcome<true>>): Promise<void>` (M0-S4-T09)
  - `startWorkspace` in `src/controller/lifecycle/start.ts`: `startWorkspace(deps: LifecycleDeps, workspaceId: string, kind: StartKind): Promise<Outcome<{ state: "running" }, string>>` (M2-S7-T01)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `archiveWorkspace` in `src/controller/lifecycle/marks.ts`: `archiveWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ archived: true; stopped: Outcome<true> }, string>>` (M2-S7-T15)
  - `unarchiveWorkspace` in `src/controller/lifecycle/marks.ts`: `unarchiveWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<true, string>>` (M2-S7-T15)
  - `stopWorkspace` in `src/controller/lifecycle/stop.ts`: `stopWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "stopped" }, string>>` (M2-S8-T01)
  - `restartWorkspace` in `src/controller/lifecycle/restart.ts`: `restartWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<{ state: "running" }, string>>` (M2-S8-T02)
  - `withCode` in `src/controller/server-interface/call-target.ts`: `withCode<T>(outcome: Outcome<T>, codes: Record<string, ErrorCode>): Outcome<T, ErrorCode>` (M3-S1-T08)
  - `workspaceObject` in `src/controller/server-interface/state.ts`: `workspaceObject(controller: Controller, view: WorkspaceView): Workspace` (M3-S1-T10)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)

**Goal.** A client stops, starts, renews and archives one workspace, and gets the answer before a long sequence ends.

**Steps**
1. Define the four methods with the class `host` and `unanswered: "engine-no-answer"`. In `restart.ts`, export `processesThatEnd`. It sends the link request `others` and gives its `processes`. An answer without this list is `unknown("bad_answer", ...)`.
2. In `calls.ts`, export `answerOrContinue`. It runs the task in `runBackgroundTask`. If the task ends in `ANSWER_WAIT_MS = 2000` on the `Clock`, give its result, with `null` for a success. Else give `success(null)`: the operation continues, and the state shows the result. The value is an addition to the specification.
3. The handlers call `startWorkspace` with `other_start`, `stopWorkspace`, `restartWorkspace` and `archiveWorkspace` through `answerOrContinue`. `workspace.archive` with `archived: false` calls `unarchiveWorkspace` directly. Its answer is `workspaceObject`; the `stopped` of `archiveWorkspace` is no failure of the call, because the state shows it.
4. Map the reasons with `withCode`: `archived`, `removing`, `not_permitted` and `ended_by_command` give `state-not-permitted`; `not_owner` gives `not-owner`; `not_found` gives `object-not-known`; `host_not_online` gives `engine-no-answer`; `audit_failed` gives `audit-failed`; each reason of an engine gives `engine-refused`.
5. `examine` of each method compares the record with the wanted state: `running` or `creating` for a start and a renew, `stopped` or `stopping` for a stop, and the mark for the archive. If it agrees, the effect is found, else `ABSENT`.
6. Register the effect of `workspace.renew` with `controller.effects.register`: one item `container` with `replace` for each container of the workspace, and one item `process` with `stop` for each text of `processesThatEnd` on the link of `linkToWorkspace`. If the processes are not known, the effect is not known.
7. The handler of `workspace.renew` calls `controller.effects.check` first, and does nothing if this is not a `success`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-18: an archived workspace does not start` | `src/controller/lifecycle/calls.test.ts` | On `benchController` of a `makeLifecycleBench`, `workspace.start` for a workspace with the archived mark gives `failure` with `state-not-permitted`, and `engine.calls()` of the bench is empty. |
| `CLI-18: a stop without an answer of the engine continues` | same | `engine.hold(["stop"])` holds the engine command. After `advance(2000)`, the answer is `success(null)`. The stored state is `stopping`, and after `advance(120000)` it is still `stopping`. |
| `CLI-18: only the workspace of the call changes` | same | With two workspaces that run, `workspace.stop` for the first gives engine calls that contain the identifier of the first, and 0 calls that contain that of the second. |
| `CLI-18: a renew needs the present effect` | same | With `setSupervisor` and an open link, `others` has the answers `{ processes: ["sleep 1000"] }`, and then `{ processes: ["sleep 1000", "vim"] }`. `workspace.renew` with the first effect gives `effect-changed` and no engine call that removes a container. |
| `LFC-57: an archive without an answer of the host sets only the mark` | same | The bench has `hosts: 1` and a workspace that runs, and `deps.hostOf` gives `host_not_online`. `workspace.archive` gives a `Workspace` with `archivedAt`, the stored state is `running`, and `engine.calls()` is empty. |
| `LFC-56: the end of the archived mark starts nothing` | same | `workspace.archive` with `archived: false` gives a `Workspace` without `archivedAt`, the state `stopped`, and no engine call. |

**Acceptance**

```sh
bun test src/controller/lifecycle/calls.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No handler waits longer than `ANSWER_WAIT_MS` for the end of a sequence.
- [ ] A new process between the question and the answer leads to a refusal.

**Out of scope.** The link request `others` in the supervisor (M3-S2-T10b). The commands (M3-S2-T10c). Drafts in the effect of `workspace.renew` (M3-S5).

### M3-S2-T10b List the processes that a restart ends

- Size: small
- Depends on: M3-S2-T10
- Implements: none
- Secondary: CLI-18
- Read: docs/specs/interfaces/link-messages.md section 4, row `others`
- Files: create `src/supervisor/others.ts`; create `src/supervisor/others.test.ts`; change `src/supervisor/main.ts`; change `src/supervisor/terminals.ts`
- Gives:
  - `othersPart` in `src/supervisor/others.ts`: `othersPart(agentPid: () => number | undefined): SupervisorPart`
  - `Terminals.pid` in `src/supervisor/terminals.ts`: `pid(terminal: string): number | undefined`
  - `listOtherProcesses` in `src/supervisor/others.ts`: `listOtherProcesses(procDirectory: string, own: number, agentPid: number | undefined): Promise<Outcome<string[]>>`
- Uses:
  - `Terminals` in `src/supervisor/terminals.ts`: `class Terminals { constructor(deps: { clock: Clock; onChange?: () => void }); list(): TerminalDetails[]; stop(): Promise<void>; input(id: string): Found<InputTarget> }` (M2-S6-T07)
  - `startSupervisor` in `src/supervisor/supervisor.ts`: `startSupervisor(deps: SupervisorDeps): Promise<Outcome<Supervisor, "cannot_listen">>` (M2-S5-T05)
  - `SupervisorPart` in `src/supervisor/supervisor.ts`: `type SupervisorPart = { handlers?(session: LinkSession): LinkHandlers; hello?(): Partial<HelloAnswer>; onData?(session: LinkSession, frame: Frame): void; onLinkClosed?(session: LinkSession): void; onStart?(events: StateEvents): void }` (M2-S6-T08)

**Goal.** The supervisor answers the link request `others` with the processes that a restart ends.

**Steps**
1. In `others.ts`, export `listOtherProcesses`. It reads `<procDirectory>/<pid>/stat` and `<procDirectory>/<pid>/cmdline` for each number in the directory. A process that ends during the read is left out.
2. Leave out the process 1, the supervisor (`own`) and its relay programs with the argument `connect`, each process of the agent terminal that has the identifier `agentPid`, and a shell (`sh`, `bash`, `zsh`) without a child process.
3. The text of a process is its arguments with spaces between them, without control characters and cut after 200 characters. Sort the list by process identifier.
4. If the directory is not readable, give `unknown("no_answer", ...)`, never an empty list.
5. Export `othersPart`. Its `handlers` has `others`, which calls `listOtherProcesses` with `/proc`, `process.pid` and the process of the agent terminal. The answer is `{ processes: string[]; drafts: [] }`. M3-S5-T06 fills `drafts`.
6. In `src/supervisor/main.ts`, give it to `startSupervisor` in `parts`, with a function that calls `pid` of `Terminals` for the newest terminal that is `agent` or starts with `agent-`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-18: a program in a shell is in the list` | `src/supervisor/others.test.ts` | The test makes a directory in the form of `/proc` with the processes 1 `tini`, 5 `mindhead supervisor`, 7 the agent, 9 `bash` with the child 10 `sleep 1000`, and 11 `bash` without a child. `listOtherProcesses(dir, 5, 7)` gives `["bash", "sleep 1000"]`. |
| `CLI-18: a list that is not readable is not known` | same | An absent directory gives `unknown` with `no_answer`. |

**Acceptance**

```sh
bun test src/supervisor/others.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The answer has no environment value of a process.

**Out of scope.** The drafts (M3-S5-T06).

### M3-S2-T10c Add the commands stop, start, restart and archive

- Size: medium
- Depends on: M3-S2-T09b, M3-S2-T10b
- Implements: CLI-18
- Secondary: CLI-47, CLI-48
- Read: docs/specs/interfaces/command-line.md table 3
- Files: change `src/cli/commands/workspaces.ts`; change `src/cli/commands/workspaces.test.ts`; change `tests/e2e/command-line.test.ts`
- Gives:
  - `mindhead stop` in `src/cli/commands/workspaces.ts`: `mindhead stop <workspace>`
- Uses:
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]` (M3-S2-T08b)
  - `effect.get` in `src/shared/api/effects.ts`: `effect.get({ method: string; params: object }): Effect` (M3-S2-T09)
  - `readEffect` in `src/cli/confirm.ts`: `readEffect(client: ApiClient, method: string, params: object): Promise<Outcome<Effect, ErrorCode>>` (M3-S2-T09b)
  - `showEffect` in `src/cli/confirm.ts`: `showEffect(effect: Effect, context: CliContext): void` (M3-S2-T09b)
  - `confirmEffect` in `src/cli/confirm.ts`: `confirmEffect(client: ApiClient, method: string, params: object, context: CliContext): Promise<Outcome<string, "refused" | "waits" | ErrorCode>>` (M3-S2-T09b)
  - `confirmResult` in `src/cli/confirm.ts`: `confirmResult(outcome: Outcome<string, "refused" | "waits" | ErrorCode>): CommandResult` (M3-S2-T09b)
  - `workspace.start` in `src/shared/api/workspaces.ts`: `workspace.start({ id: string }): null` (M3-S2-T10)
  - `workspace.stop` in `src/shared/api/workspaces.ts`: `workspace.stop({ id: string }): null` (M3-S2-T10)
  - `workspace.renew` in `src/shared/api/workspaces.ts`: `workspace.renew({ id: string; effect: string }): null` (M3-S2-T10)
  - `workspace.archive` in `src/shared/api/workspaces.ts`: `workspace.archive({ id: string; archived?: boolean }): Workspace` (M3-S2-T10)

**Goal.** A person stops, starts, restarts, archives and unarchives one workspace, and the files stay.

**Steps**
1. Add `stop`, `start`, `archive` and `unarchive` with one argument `<workspace>` to `WORKSPACE_COMMANDS`. They use `selectWorkspace` and send the method of M3-S2-T10. The text is `The <stop|start> of <name> continues. Use "mindhead ls" to see its state.`, or `<name> is archived.`, or `<name> is not archived.`
2. Add `restart <workspace> [--force]`. It calls `readEffect` for `workspace.renew` first. Without an item of the kind `process`, send `workspace.renew` with the effect at once.
3. With a process and with `--force`, call `showEffect` and send the change. Without `--force`, call `confirmEffect` and send the change only with the identifier that it gives. Give the other results to `confirmResult`.
4. After the error `effect-changed`, call `readEffect` and `showEffect` again and end with the failure. Do not send the change a second time.
5. In the end-to-end tests, use the workspace `red` of `command-line.test.ts`. Run a program in it with the engine of the target: `exec mindhead-<id> sh -c "<command>"` through `readEngine`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-47 CLI-48: restart names the processes that it ends` | `src/cli/commands/workspaces.test.ts` | The effect has a `process` with the name `sleep 1000`. With a terminal and the answer `n`, `stderr` has `stop: process sleep 1000` before the question, and the target gets 0 calls `workspace.renew`. With `y` it gets 1 with the shown effect. |
| `CLI-48: restart --force sends the shown effect without a question` | same | `stderr` has `sleep 1000` and no `Continue?`, and the target gets 1 call `workspace.renew`. |
| `CLI-48: a changed effect ends the restart` | same | The target answers `workspace.renew` with `effect-changed`. `exitCode` is 1, `effect.get` was called 2 times and `workspace.renew` 1 time. |
| `CLI-18: each command gives its transition and the files stay` | `tests/e2e/command-line.test.ts` | After `echo a > /workspace/kept`: `stop`, `start`, `restart --force`, `archive`, `unarchive` and `start` lead to the values `stopped`, `running`, `running`, `stopped` with `archivedAt`, `stopped` without it, and `running` in `ls --json`. The container identifier is different after `restart`. `cat /workspace/kept` gives `a` at the end. |

**Acceptance**

```sh
bun test src/cli/commands/workspaces.test.ts
bun test tests/e2e/command-line.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No command waits for the end of a sequence.

**Out of scope.** `rm` (M3-S2-T11).

### M3-S2-T11 Add the removal command with its loss confirmation

- Size: medium
- Depends on: M3-S2-T10c
- Implements: CLI-19, CLI-54, CLI-55
- Secondary: CLI-53
- Read: docs/specs/interfaces/command-line.md section 4 "Confirmation and force", list of `--force`; docs/specs/interfaces/server-interface.md table 20 row `workspace.remove` and table 16 row `Removal`
- Files: change `src/shared/api/workspaces.ts`; create `src/cli/commands/remove.ts`; create `src/cli/commands/remove.test.ts`; change `src/cli/commands/workspaces.ts`
- Gives:
  - `workspace.remove` in `src/shared/api/workspaces.ts`: `workspace.remove({ id: string; effect: string; loss?: boolean }): Removal`
  - `Removal` in `src/shared/api/workspaces.ts`: `type Removal // zod, the fields of the row Removal of table 16 of docs/specs/interfaces/server-interface.md`
  - `REMOVE_COMMANDS` in `src/cli/commands/remove.ts`: `const REMOVE_COMMANDS: CommandSpec[]`
  - `mindhead rm` in `src/cli/commands/remove.ts`: `mindhead rm <workspace> [--force]`
- Uses:
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `selectWorkspace` in `src/cli/select.ts`: `selectWorkspace(name: string, workspaces: readonly NamedObject[]): Outcome<NamedObject, "absent" | "ambiguous">` (M3-S2-T05)
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]` (M3-S2-T08b)
  - `confirmation.add` in `src/shared/api/effects.ts`: `confirmation.add({ method: string; params: object; effect: string }): { id: string; expiresAt: number }` (M3-S2-T09)
  - `readEffect` in `src/cli/confirm.ts`: `readEffect(client: ApiClient, method: string, params: object): Promise<Outcome<Effect, ErrorCode>>` (M3-S2-T09b)
  - `showEffect` in `src/cli/confirm.ts`: `showEffect(effect: Effect, context: CliContext): void` (M3-S2-T09b)
  - `confirmEffect` in `src/cli/confirm.ts`: `confirmEffect(client: ApiClient, method: string, params: object, context: CliContext): Promise<Outcome<string, "refused" | "waits" | ErrorCode>>` (M3-S2-T09b)
  - `confirmResult` in `src/cli/confirm.ts`: `confirmResult(outcome: Outcome<string, "refused" | "waits" | ErrorCode>): CommandResult` (M3-S2-T09b)

**Goal.** `mindhead rm` shows what a removal deletes and sends a loss confirmation only after the answer of the person.

**Steps**
1. In `src/shared/api/workspaces.ts`, define `workspace.remove` (class `host`) and the schema and type `Removal`. The controller has no handler before M3-S12, thus the product answers `function-not-available` until then.
2. In `remove.ts`, export `REMOVE_COMMANDS` with `rm <workspace> [--force]`. `WORKSPACE_COMMANDS` includes this list. `rm` finds the workspace with `selectWorkspace` and calls `readEffect` for `workspace.remove`. A loss is an entry of `losses` or a value in `failure`.
3. Without a loss, call `confirmEffect`, then send `workspace.remove` with `effect` and without `loss`.
4. With a loss and without `--force`, call `showEffect` and give a failure with the code `loss-not-confirmed` and the next step `Use --force to confirm this loss.` Send no removal.
5. With a loss and `--force`, call `confirmEffect`, which shows the loss and asks. Only after its `success` send `workspace.remove` with `effect` and `loss: true`. All other results go to `confirmResult`.
6. After a success, print `Saved work: <saved> in <mirror>`, or `Mirror: <mirror>` without a reference. If `lossConfirmed` is `true`, print one line `lost: <path>` for each entry of `omitted`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-19: rm prints where the saved work is` | `src/cli/commands/remove.test.ts` | A `Removal` with the mirror `/m/p.git` and `saved: "refs/mindhead/a/head"` gives `Saved work: refs/mindhead/a/head in /m/p.git`. One with `lossConfirmed: true` and the omitted path `big.bin` also gives `lost: big.bin`. |
| `CLI-54: rm --force asks before it sends the loss confirmation` | same | With a terminal and an effect with `failure: "disk full"`, `stderr` has `failure: disk full` before `Continue?`. The answer `y` gives one `workspace.remove` with `loss: true` and the shown effect. `n` gives none. |
| `CLI-55: rm without --force sends no loss confirmation` | same | With the loss `big.bin`, `stderr` has `big.bin` and `Use --force to confirm this loss.`, `exitCode` is 1, and the target gets 0 calls `workspace.remove`. |
| `CLI-53: rm --force with a closed standard input waits for a confirmation` | same | Without a terminal, `exitCode` is 3, and the target gets 1 `confirmation.add` and 0 `workspace.remove`. |

**Acceptance**

```sh
bun test src/cli/commands/remove.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `loss: true` is at one place in the code, after the answer of the person.

**Out of scope.** The removal in the controller (M3-S12).

**Common mistakes.** `--force` is not the answer of the person. It only permits the question.

### M3-S2-T12 Protect secret values and text from outside

- Size: medium
- Depends on: M3-S2-T04
- Implements: CLI-49, CLI-50
- Read: docs/specs/interfaces/command-line.md section 4 "Secret values and text from outside"
- Files: create `src/cli/secret-input.ts`; create `src/cli/secret-input.test.ts`; create `src/cli/quote.ts`; create `src/cli/quote.test.ts`; create `src/testing/fixtures/read-secret.ts`; change `src/cli/output.ts`
- Gives:
  - `readSecretValue` in `src/cli/secret-input.ts`: `readSecretValue(prompt: string, context: CliContext): Promise<Outcome<Secret, "empty" | "interrupted">>`
  - `refuseSecretArgument` in `src/cli/secret-input.ts`: `refuseSecretArgument(input: CommandInput, count: number): string | undefined`
  - `quoteOutside` in `src/cli/quote.ts`: `quoteOutside(text: string, source: string): string`
  - `inlineOutside` in `src/cli/quote.ts`: `inlineOutside(text: string): string`
- Uses:
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `CommandInput` in `src/cli/command.ts`: `type CommandInput = { args: string[]; options: Map<string, string | true>; json: boolean }` (M3-S2-T01)
  - `CliContext` in `src/cli/command.ts`: `type CliContext = { env: Record<string, string | undefined>; stdin: NodeJS.ReadStream; stdout: NodeJS.WritableStream; stderr: NodeJS.WritableStream; cwd: string; clock: Clock; ids: IdSource; connect(): Promise<Outcome<ApiClient, string>> }` (M3-S2-T01)

**Goal.** The CLI has one function that reads a secret value and one that shows text from outside.

**Steps**
1. In `secret-input.ts`, export `readSecretValue`. In a terminal, call `stdin.setRawMode(true)`, print the prompt on standard error and read up to a carriage return or a line feed without an echo. Set the mode back in each case. `Ctrl-C` gives `failure("interrupted", ...)`.
2. Without a terminal, read all of standard input and remove one line feed at the end. An empty value gives `failure("empty", ...)`.
3. Export `refuseSecretArgument` for the `validate` of a command. With more than `count` arguments, it gives `The value must not be an argument. Mindhead asks for it.` The text does not contain the value.
4. In `quote.ts`, export `quoteOutside`. The first line is `<source> wrote:`. Each line of the text starts with `> `. A tab stays.
5. Each other control character becomes a visible sign: `^` and the character 64 places higher for U+0000 to U+001F, for example `^[` for U+001B; `<U+XXXX>` with four capital hexadecimal digits for U+007F to U+009F, U+2028 to U+202E and U+2066 to U+2069.
6. Export `inlineOutside` for a table cell: the same signs, a line feed as `^J`, a tab as `^I`, and at most 200 characters with `...` after a cut.
7. In `output.ts`, call `inlineOutside` for each cell of `table`, and for `what`, `cause` and `next` of an error. Print `external` of an error with `quoteOutside(external, "The program")`.
8. The fixture `read-secret.ts` calls `readSecretValue("Value: ", context)` and prints `length <n>`, and in a terminal also `raw <stdin.isRaw>`. The test starts it with the option `terminal` of `Bun.spawn`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-49: a typed value does not appear in the terminal` | `src/cli/secret-input.test.ts` | After the test types `hunter22` and a carriage return, the output of the pseudo terminal has `Value: ` and `length 8`, and not `hunter22`. The fixture then prints `raw false` from `stdin.isRaw`. |
| `CLI-49: a value from standard input is accepted and one in an argument is not` | same | `runProgram` of the fixture with `stdin: "abc\n"` prints `length 3`. `refuseSecretArgument` for an input with the arguments `["name", "hunter22"]` and the count 1 gives the text of step 3, and `undefined` for one argument. |
| `CLI-50: text from outside has its source and visible signs` | `src/cli/quote.test.ts` | `quoteOutside("a\u001b[2Jb\nc", "red")` is `red wrote:\n> a^[[2Jb\n> c`. |
| `CLI-50: a table cell cannot change the display` | same | `table(["A"], [["x\u001b\u202ey"]])` has the line `x^[<U+202E>y`. `inlineOutside` of 300 characters `a` gives 200 characters and `...`. |

**Acceptance**

```sh
bun test src/cli/secret-input.test.ts src/cli/quote.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each print of an agent text in a later command goes through `src/cli/quote.ts`, except `attach`.
- [ ] A secret value is in no variable of type `string` outside `src/cli/secret-input.ts`.

**Out of scope.** The commands `secret set` and `login` (M3-S7, M3-S8), `read` (M3-S10) and `search` (M4-S10).

### M3-S2-T13 Carry a terminal over a WebSocket

- Size: medium
- Depends on: M3-S2-T08
- Implements: none
- Secondary: CMP-25
- Read: docs/specs/interfaces/server-interface.md section 4 "Terminal connections"; table 16 row `TerminalInfo`; table 21 row `terminal.shell`
- Files: create `src/shared/api/terminals.ts`; change `src/controller/transport/terminal-clients.ts`; change `src/controller/transport/terminal-clients.test.ts`; change `src/controller/lifecycle/calls.ts`; change `src/controller/lifecycle/calls.test.ts`
- Gives:
  - `terminal.shell` in `src/shared/api/terminals.ts`: `terminal.shell({ id: string }): TerminalInfo`
  - `TerminalServerMessage` in `src/shared/api/terminals.ts`: `type TerminalServerMessage = { type: "reset"; snapshot: string; cols: number; rows: number } | { type: "ended"; exitCode?: number }`
  - `TerminalClientMessage` in `src/shared/api/terminals.ts`: `type TerminalClientMessage = { cols: number; rows: number }`
  - `OpenTerminal` in `src/controller/transport/terminal-clients.ts`: `interface OpenTerminal { input(bytes: Uint8Array): Outcome<true, "too_large" | "not_open">; resize(cols: number, rows: number): Promise<Outcome<true, string>>; detach(): Promise<void> }`
  - `TerminalClient` in `src/controller/transport/terminal-clients.ts`: `type TerminalClient = { onScreen(screen: string, cols: number, rows: number): void; onOutput(bytes: Uint8Array): void; onTerminalEnded(exitCode?: number): void; onLinkClosed(): void }`
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void; attach(link: WorkspaceLink, terminal: { id: string; generation: number }, client: TerminalClient): Promise<Outcome<OpenTerminal, string>>; onData(frame: Frame): void }`
- Uses:
  - `WorkspaceLink.onStateEvent` in `src/controller/transport/workspace-link.ts`: `onStateEvent(listener: (name: string, changes: StateChanges) => void): () => void` (M2-S6-T08b)
  - `statusOf` in `src/controller/components/workspace-access.ts`: `statusOf(controller: Controller, workspaceId: string): Found<WorkspaceStatus>` (M3-S1-T08c)
  - `WorkspaceLink.workspaceStatus` in `src/controller/transport/workspace-link.ts`: `readonly workspaceStatus: WorkspaceStatus` (M3-S1-T08c)
  - `TerminalConnection` in `src/controller/transport/terminal-clients.ts`: `type TerminalConnection = { input(bytes: Uint8Array): void; detach(): Promise<void> }` (M2-S5-T12b)
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void; attach(link: WorkspaceLink, terminal: { id: string; generation: number }, client: TerminalClient): Promise<Outcome<TerminalConnection, string>>; onData(frame: Frame): void }` (M2-S6-T06b)
  - `TerminalClient` in `src/controller/transport/terminal-clients.ts`: `type TerminalClient = { onScreen(screen: string, cols: number, rows: number): void; onOutput(bytes: Uint8Array): void; onLinkClosed(): void; onTerminalEnded(): void }` (M2-S6-T14)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)
  - `TerminalInfo` in `src/shared/api/state.ts`: `type TerminalInfo = { id: string; title: string; kind: "agent" | "shell" | "setup" | "command"; cols: number; rows: number; running: boolean; exitCode?: number }` (M3-S1-T10)

**Goal.** The controller opens a shell in a workspace, and one object of the controller carries the screen, the input and the size of a terminal.

**Steps**
1. In `terminals.ts`, define `terminal.shell` (class `host`, `unanswered: "workspace-no-answer"`) and export the schemas and types of the messages. The name `type` of the message `ended` is an addition to the specification. Bytes go in binary messages in the two directions.
2. In `terminal-clients.ts`, replace `TerminalConnection` by `OpenTerminal` as the result of `attach`. `input` sends one frame of the kind 2 on the channel with `link.sendData` and now gives its result. `resize` sends `term.resize` with the generation of the terminal. `detach` stays: it sends `term.detach` and ends no process (CMP-25).
3. Give `onTerminalEnded` of `TerminalClient` the exit code. Call it one time and remove the client also when the event `terminals` shows that the process of the terminal ended, and not only for a terminal that is absent after a new `hello`. Use the state events of the link and its `workspaceStatus`.
4. In `calls.ts`, add the handler of `terminal.shell`. It gets the link with `linkToWorkspace` and sends `term.open` with `requestChange` and `context.operation`: `{ terminal: "shell-<10 hexadecimal digits>", argv: ["bash", "-l"], env: {}, cols: 80, rows: 24, cwd: "/workspace" }`.
5. The answer is `{ id, title: "Shell", kind: "shell", cols: 80, rows: 24, running: true }`. The 10 digits are the first ones of `context.operation`. `examine` looks for this terminal in `terminals()` of `statusOf`, and gives `ABSENT` without it. Without an open link, it gives `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-25: the end of an attachment sends no close` | `src/controller/transport/terminal-clients.test.ts` | On a link to `startTestSupervisor` that answers `term.attach` with the screen `abc`, `attach` with the generation 1 calls `onScreen("abc", 80, 24)`. After `detach()`, `received()` has `term.detach` and no `term.close`. |
| `CMP-25: input goes out one time` | same | `input` with the bytes of `ls` gives one frame of the kind 2. After the test stops the supervisor, `input` gives `failure` with `not_open`, and no frame goes out after the next link opens. |
| `CMP-25: terminal.shell opens one shell` | `src/controller/lifecycle/calls.test.ts` | `terminal.shell` gives a `TerminalInfo` with `kind: "shell"` and an `id` that matches `^shell-[0-9a-f]{10}$`. The test supervisor got one `term.open` with `argv` `["bash", "-l"]` and `cwd` `/workspace`. |

**Acceptance**

```sh
bun test src/controller/transport/terminal-clients.test.ts src/controller/lifecycle/calls.test.ts
bun run check
```

Expected: `19 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Input that a link did not take is not kept for the next link.

**Out of scope.** The WebSocket (M3-S2-T13b). The reconnection after lost output (M4-S5).

### M3-S2-T13b Connect a WebSocket to a terminal

- Size: small
- Depends on: M3-S2-T09, M3-S2-T13
- Implements: none
- Secondary: CMP-25
- Read: docs/specs/interfaces/server-interface.md section 4 "Terminal connections"
- Files: create `src/server/terminal-socket.ts`; create `src/server/terminal-socket.test.ts`; change `src/server/serve.ts`
- Gives:
  - `terminalRoute` in `src/server/terminal-socket.ts`: `terminalRoute(controller: Controller): SocketRoute`
- Uses:
  - `statusOf` in `src/controller/components/workspace-access.ts`: `statusOf(controller: Controller, workspaceId: string): Found<WorkspaceStatus>` (M3-S1-T08c)
  - `startTestSupervisor` in `src/testing/test-supervisor.ts`: `startTestSupervisor(script: SupervisorScript): Promise<TestSupervisor>` (M2-S5-T04)
  - `serveController` in `src/server/serve.ts`: `serveController(controller: Controller, options: ServeOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted" | "file-not-writable">>` (M3-S1-T02)
  - `SocketRoute` in `src/server/sockets.ts`: `type SocketRoute = { open(socket: ServerSocket, query: URLSearchParams): void; message(socket: ServerSocket, data: string | Uint8Array): void; close(socket: ServerSocket): void }` (M3-S1-T07)
  - `linkToWorkspace` in `src/controller/components/workspace-access.ts`: `linkToWorkspace(controller: Controller, workspaceId: string): Outcome<WorkspaceLink, "workspace-no-answer">` (M3-S1-T08b)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)
  - `TerminalClients` in `src/controller/transport/terminal-clients.ts`: `class TerminalClients { add(terminal: string, client: TerminalClient): () => void; linkClosed(): void; attach(link: WorkspaceLink, terminal: { id: string; generation: number }, client: TerminalClient): Promise<Outcome<OpenTerminal, string>>; onData(frame: Frame): void }` (M3-S2-T13)
  - `startTestController` in `src/testing/test-controller.ts`: `startTestController(options?: { home?: string; env?: Record<string, string>; clock?: Clock; ids?: IdSource; programs?: EnginePrograms; faults?: StoreFaults }): Promise<TestController>` (M3-S1-T08b)

**Goal.** A client opens one terminal of one workspace over `/ws/terminal`, gets its screen, sends input and gets output. This is the thin form that `attach` needs.

**Steps**
1. In `terminal-socket.ts`, export `terminalRoute` for `/ws/terminal?workspace=<id>&terminal=<id>&version=<n>&client=<id>`. Register it in `serveController` with the option `sockets`.
2. On `open`, get the link with `linkToWorkspace`. If there is no link, or `terminals()` of `statusOf` does not have the terminal, close the socket with the code 1008 and the cause. Send no attach request.
3. Call `attach` of `link.terminals` (the class `TerminalClients`) with the identifier and the `generation` from this list. Keep the messages that arrive before its result. `onScreen` sends the JSON message `reset` first, and after it `onOutput` sends binary messages. `onTerminalEnded` sends `ended` and closes with 1000. `onLinkClosed` and an answer other than `success` close with 1011.
4. A binary message goes to `input` one time. If this gives a `failure`, close the socket with the code 1011. Do not send the input again.
5. A text message is a size. If the two values are integers from 1 to 1000, call `resize`. Else ignore the message. The close of the socket calls `detach`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-25: a terminal connection gives reset first and then the output` | `src/server/terminal-socket.test.ts` | The test connects the workspace to `startTestSupervisor` with `connect` of `startTestController`. The first message is `{"type":"reset","snapshot":"abc","cols":80,"rows":24}`. A frame of the kind 1 with `def` then gives a binary message `def`. |
| `CMP-25: input that fails closes the connection` | same | After the stop of the test supervisor, a binary message closes the socket with the code 1011, and the supervisor of the next link gets 0 frames of the kind 2. |
| `CMP-25: a terminal of a different workspace is refused` | same | The identifier of the workspace `red` with the terminal of a second workspace closes the socket with the code 1008, and `received()` has no `term.attach`. |

**Acceptance**

```sh
bun test src/server/terminal-socket.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A size of `-1` sends no request.
- [ ] The file imports the message types and defines none.

**Out of scope.** The complete rules API-27 to API-30 with their tests, and the reconnection (M4-S5). The size limits of messages (M4-S1).

### M3-S2-T14 Attach to a terminal and repeat the audit

- Size: medium
- Depends on: M3-S2-T10, M3-S2-T13
- Implements: none
- Secondary: CLI-20
- Read: docs/specs/interfaces/server-interface.md table 16 row `Check` and table 20 row `workspace.audit`; docs/specs/hosts/containers.md requirements ISO-21 to ISO-25
- Files: change `src/shared/api/workspaces.ts`; change `src/controller/lifecycle/start-steps.ts`; change `src/controller/lifecycle/calls.ts`; change `src/controller/lifecycle/calls.test.ts`
- Gives:
  - `workspace.audit` in `src/shared/api/workspaces.ts`: `workspace.audit({ id: string }): { at: number; containers: { name: string; role: string; checks: Check[] }[] }`
  - `auditWorkspace` in `src/controller/lifecycle/start-steps.ts`: `auditWorkspace(deps: LifecycleDeps, workspaceId: string): Promise<Outcome<AuditResult, string>>`
- Uses:
  - `benchController` in `src/testing/test-controller.ts`: `benchController(bench: LifecycleBench): Promise<{ controller: Controller; stop(): Promise<void> }>` (M3-S1-T08c)
  - `auditRecorder` in `src/controller/containers/audit-record.ts`: `auditRecorder(store: Store, workspaceId: string): (result: AuditResult) => Promise<Outcome<true, string>>` (M2-S2-T08)
  - `createAudit` in `src/controller/containers/audit.ts`: `createAudit(deps: AuditDeps): Audit` (M2-S2-T07)
  - `AuditCheck` in `src/controller/containers/audit-report.ts`: `type AuditCheck = { id: string; requirement: string; state: "ok" | "fail" | "not_known"; found: string }` (M2-S2-T01)
  - `AuditResult` in `src/controller/containers/audit.ts`: `type AuditResult = { time: number; passed: boolean; containers: { name: string; role: ContainerRole; checks: AuditCheck[] }[] }` (M2-S2-T07)
  - `readLastAudit` in `src/controller/containers/audit-record.ts`: `readLastAudit(store: Store, workspaceId: string): Found<StoredAudit>` (M2-S2-T08)
  - `makeLifecycleBench` in `src/testing/lifecycle-bench.ts`: `makeLifecycleBench(options?: BenchOptions): Promise<LifecycleBench>` (M2-S7-T01b)
  - `Check` in `src/shared/api/hosts.ts`: `type Check = { id: string; label: string; result: "ok" | "fail" | "not known"; cause?: string }` (M3-S2-T06)

**Goal.** A client lets the controller do the audit of a workspace again and gets a result for each check.

**Steps**
1. Define `workspace.audit` with the class `host` and `unanswered: "engine-no-answer"`.
2. In `start-steps.ts`, move the body of the step `audit` into the exported function `auditWorkspace`. It does the audit of all containers with `createAudit`, whose `record` stores the result with `auditRecorder` and keeps it. It gives this `AuditResult` also when a check failed. The step gives `failure("audit_failed", ...)` if `passed` is `false`, as before.
3. In `calls.ts`, add the handler of `workspace.audit`. It works only for the stored state `running`; each other state gives `state-not-permitted`. It calls `auditWorkspace`.
4. Each `AuditCheck` becomes a `Check`: `id` and `label` are its `id`. The state `ok` gives `ok`, `fail` gives `fail`, and `not_known` gives `not known`. The last two have `found` as the cause.
5. `examine` gives `ABSENT`: an audit that was interrupted runs again, because it changes no object.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-20: workspace.audit gives each check` | `src/controller/lifecycle/calls.test.ts` | On `benchController` with a workspace that runs and `engine.answer` for `inspect` with a correct report, `containers[0].role` is `workspace`, each `result` is `ok`, and `readLastAudit` has the time `at`. |
| `CLI-20: a check without an answer is not known` | same | `engine.answer(["inspect"], unknown("timeout", "x"))`: no container has only checks with `ok`, and the check `container` has `not known` with a cause that is not empty. |
| `CLI-20: a workspace that is stopped has no audit` | same | The stored state `stopped` gives `failure` with `state-not-permitted`, and no engine call. |

**Acceptance**

```sh
bun test src/controller/lifecycle/calls.test.ts
bun run check
```

Expected: `13 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The start of a workspace and `workspace.audit` use the same function `auditWorkspace`.

**Out of scope.** The commands (M3-S2-T14b).

### M3-S2-T14b Add the commands attach and audit

- Size: medium
- Depends on: M3-S2-T10c, M3-S2-T13b, M3-S2-T14
- Implements: CLI-20
- Secondary: API-2
- Read: docs/specs/interfaces/command-line.md table 3, rows `attach` and `audit`; docs/specs/interfaces/server-interface.md section 4 "Credentials"
- Files: create `src/cli/commands/attach.ts`; create `src/cli/commands/attach.test.ts`; change `src/cli/commands/workspaces.ts`; change `tests/e2e/command-line.test.ts`
- Gives:
  - `ATTACH_COMMANDS` in `src/cli/commands/attach.ts`: `const ATTACH_COMMANDS: CommandSpec[]`
- Uses:
  - `startServer` in `src/server/server.ts`: `startServer(options: ServerOptions): Promise<Outcome<RunningServer, "address-in-use" | "address-not-permitted">>` (M3-S1-T01)
  - `CommandSpec` in `src/cli/command.ts`: `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` (M3-S2-T01)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `readConnection` in `src/cli/server-connection.ts`: `readConnection(directories: MindheadDirectories): Promise<Outcome<Found<ServerConnection>, "contact-file-not-readable">>` (M3-S2-T02)
  - `WORKSPACE_COMMANDS` in `src/cli/commands/workspaces.ts`: `const WORKSPACE_COMMANDS: CommandSpec[]` (M3-S2-T08b)
  - `terminal.shell` in `src/shared/api/terminals.ts`: `terminal.shell({ id: string }): TerminalInfo` (M3-S2-T13)

**Goal.** A person works in a terminal of a workspace from their own terminal, and reads the result of a new audit.

**Steps**
1. In `attach.ts`, export `ATTACH_COMMANDS` with `attach <workspace> [--shell]`. `WORKSPACE_COMMANDS` includes it. Without a terminal as standard input and output, fail with `This command needs a terminal.` With `--shell`, call `terminal.shell`.
2. Without `--shell`, take the terminal with `kind: "agent"` and `running: true` from `state`. Without one, fail with `The workspace <name> has no running agent. Use --shell to open a shell.`
3. Open `/ws/terminal` at the address of `readConnection`, with the subprotocols `mindhead` and the token. Set the terminal of the person to raw mode. Write `snapshot` and the output without a change. Send the size at the start and at each `SIGWINCH`.
4. The byte 0x1C (`Ctrl-\`) ends only the connection: do not send it, and give a success. The message `ended` gives a success with the text `The program ended with the exit code <n>.`
5. If the connection breaks, give not known with `The connection ended. The program in the workspace continues.` Set the terminal mode back in each case, also after an exception.
6. Add `audit <workspace>` to `WORKSPACE_COMMANDS`. It prints a table with the columns `CONTAINER`, `CHECK`, `RESULT` and `CAUSE`. A check with `fail` makes the result a failure with `audit-failed`; else a check with `not known` makes it not known.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-20: attach restores the terminal mode` | `src/cli/commands/attach.test.ts` | The test starts `attach red --shell` in a pseudo terminal of `Bun.spawn` against `startServer` with a route of the test for `/ws/terminal`. After 0x1C, after a close with 1011 and after `ended`, `stty -a` in the pseudo terminal shows `echo` and `icanon`. |
| `CLI-20 API-2: the terminal connection offers mindhead and the token` | same | The header `Sec-WebSocket-Protocol` of the request is `mindhead, <token>`, and the address does not contain the token. |
| `CLI-20: attach --shell opens a new terminal and Ctrl-\ ends only the connection` | `tests/e2e/command-line.test.ts` | In a pseudo terminal, after `echo $((40+2))` the output has a line `42`. After 0x1C, the exit code is 0, and `state` still has a terminal with `kind: "shell"` and `running: true`. |
| `CLI-20: audit shows a result for each check` | same | `runCli(["audit", "red"], { home: target.home })` gives `exitCode` 0, at least 10 rows, and `ok` in each row. |

**Acceptance**

```sh
bun test src/cli/commands/attach.test.ts
bun test tests/e2e/command-line.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `attach` does not use `quoteOutside`. All other commands do.
- [ ] `attach` does not try the connection again and sends no byte two times.

**Out of scope.** The agent terminal of a workspace (M3-S3 makes it; `attach` then finds it).

### M3-S2-T15 Repeat a change safely and show the sprint

- Size: medium
- Depends on: M3-S2-T11, M3-S2-T12, M3-S2-T14b
- Implements: CLI-46
- Read: docs/specs/interfaces/command-line.md section 4 "Output", last two lines; docs/build/conventions.md section 8
- Files: create `src/cli/repeat.ts`; create `src/cli/repeat.test.ts`; change `src/cli/server-connection.ts`; create `scripts/dev/demo-m3-s2.ts`
- Gives:
  - `withRepeats` in `src/cli/repeat.ts`: `withRepeats(client: ApiClient, clock: Clock, ids: IdSource): ApiClient`
- Uses:
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `RecordingTarget` in `src/testing/recording-target.ts`: `class RecordingTarget implements CallTarget` (M3-S1-T03)
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }> }` (M3-S1-T09)
  - `startDropAnswerProxy` in `src/testing/drop-answer-proxy.ts`: `startDropAnswerProxy(target: string, mode: "before" | "middle"): Promise<DropAnswerProxy>` (M3-S1-T09)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `resultOf` in `src/cli/output.ts`: `resultOf<T>(outcome: Outcome<T> & { error?: ApiError }, what: string, toText: (value: T) => string): CommandResult` (M3-S2-T04)
  - `workspace.create` in `src/shared/api/workspaces.ts`: `workspace.create({ projectId: string; prompt?: string; name?: string; base?: string; hostId?: string; harness?: string; model?: string; nested?: boolean; egress?: Egress; limits?: Limits }): Workspace` (M3-S2-T08)

**Goal.** A command that gets no answer to a change sends it again with the same operation identifier, and one script shows the sprint.

**Steps**
1. In `repeat.ts`, export `withRepeats`. Its `call` makes one identifier with `newOperationId` for each call of a method that is not of the class `read`, and gives it to each try in `options.operation`.
2. After `unknown` with the cause `connection_lost`, `no_answer` or `timeout` and without an `error` of the server, send the same call again: after 500 ms, and then after 2000 ms on the `Clock`. A call has at most 3 tries. A `failure`, a `success` and an `unknown` with an `error` end the tries.
3. A method of the class `delivery` has one try only. M3-S5-T14 gives its rule.
4. Let `connectToServer` return `withRepeats(client, context.clock, context.ids)`.
5. Create `demo-m3-s2.ts`. It uses `dist/mindhead` with `runProgram` and a temporary `MINDHEAD_HOME`. Step 1 runs `--help`. Step 2 runs `serve --port 0` in the background and `status`. Step 3 runs `project add` for a repository of `makeGitRepository`. Step 4 runs `new "x" --name demo` and `ls` until `running`.
6. Step 5 runs `attach demo --shell` in a pseudo terminal with the command `echo $((40+2))` and 0x1C. Step 6 runs `audit demo`. Step 7 runs `stop demo`, `start demo` and `ls --json`. Step 8 runs `rm demo --froce` and prints its exit code 1. Each step prints `STEP <n> OK: <text>`.
7. At the end, also after a failed step, remove the containers, volumes and networks with the label `mindhead.workspace=<id of demo>`, stop the server, delete the directory, and then print `M3-S2 DEMO PASSED` if no step failed.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-46: a repeated change has the same operation identifier` | `src/cli/repeat.test.ts` | `withRepeats` on a client through `startDropAnswerProxy(url, "before")` with `dropNext(1)`: after `advance(500)`, the result is `success`. `seen` has two entries with the same `mindhead-operation`, and `RecordingTarget.calls` has 2 entries with one operation identifier. |
| `CLI-46: the same command again has a new identifier` | same | Two calls of `workspace.create` give two different values of `mindhead-operation`. |
| `CLI-46: three lost answers give not known` | same | With `dropNext(3)` and `advance(2500)`, the result is `unknown`, `seen` has 3 entries, and `finish` of `resultOf` gives 2. |
| `CLI-46: a refusal and a delivery are sent one time` | same | An answer `failure("name-in-use", "x")` gives 1 entry in `seen`. A test method of the class `delivery` with `dropNext(1)` gives `unknown` and 1 entry. |

**Acceptance**

```sh
bun test src/cli/repeat.test.ts
bun run build
bun scripts/dev/demo-m3-s2.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0; eight lines `STEP 1 OK` to `STEP 8 OK` and the last line `M3-S2 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The wait between two tries uses the `Clock`, and the test does not wait for real time in its own process.
- [ ] `podman ps -a --filter label=mindhead.managed=1` is empty after the script.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| CLI-7 | The address that the browser opens shows the window. | M4-S13 |
| CLI-9 | `doctor --deep` starts a test container. | M6-S4 |
| CLI-10 | `host add` with a real remote host, and a workspace on it that gets no account login. | M3-S16 |
| CLI-11 | `host login` opens the shared connections. | M3-S16 |
| CLI-16 | `model` lists the models and changes the model of an agent. | M5-S7 |
| CLI-19 | The controller does the removal, and the saved work is in the mirror. | M3-S16 |
| CLI-42 | The field names agree with those of the release before. | M6-S9 |
| CLI-43 | `send` gives the exit codes 0, 1, 3 and 2. | M3-S5 |
| CLI-45 | The four conditions of a real message have the words of table 8. | M3-S5 |
| CLI-49 | `secret set` uses the secret input. | M3-S8 |
| CLI-50 | `read` shows a report of an agent with visible signs. | M3-S16 |
| CLI-52 | `run` ends with the exit code of the saved command. | M5-S10 |
| CLI-53 | An approval of the entry does the operation, and a refusal does not. | M5-S3 |
| CLI-54 | A removal with a failed snapshot removes the workspace and records the loss. | M3-S16 |
| CLI-55 | A real snapshot with an omitted item keeps the workspace. | M3-S16 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S2
bun scripts/dev/demo-m3-s2.ts
```

Expected: each command exits with 0. The trace prints `0 requirements without a test`. The last line is `M3-S2 DEMO PASSED`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s2.ts
```

Expected: `STEP 1 OK` to `STEP 8 OK`. Step 4 shows the workspace `demo` with `running`. Step 6 shows `ok` for each check. Step 8 shows `--froce` and the exit code 1. The last line is `M3-S2 DEMO PASSED`.
