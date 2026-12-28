# M3-S2 Command line basics

Milestone: M3 agent
Sprint: M3-S2
Depends on: M3-S1
Requirements: CMP 21; CLI 1-12, 16-20, 41-55
Specifications: docs/specs/controller/components.md, docs/specs/interfaces/command-line.md
Tasks: 15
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
- D2: `mindhead serve` runs the server, and a server command uses a live server or starts one after proof that none runs (M3-S2-T02, M3-S2-T03).
- D3: `mindhead status`, `host`, `project` and the workspace commands of CLI-9 to CLI-12 and CLI-16 to CLI-20 work against the local host (M3-S2-T02, M3-S2-T06, M3-S2-T07, M3-S2-T08, M3-S2-T10, M3-S2-T11, M3-S2-T14).
- D4: Each answer has the output forms, the exit codes and the protection of CLI-41 to CLI-55 (M3-S2-T04, M3-S2-T09, M3-S2-T10, M3-S2-T11, M3-S2-T12, M3-S2-T15).

## Tasks


### M3-S2-T01 Read commands, options and help from one table

- Size: medium
- Depends on: none
- Implements: CLI-4, CLI-5, CLI-6
- Read: docs/specs/interfaces/command-line.md section 4 "What the CLI does" and "The catalog", table 1
- Files: change `src/cli/main.ts`; create `src/cli/command.ts`; create `src/cli/command.test.ts`; create `src/cli/commands/status.ts`; create `src/testing/run-cli.ts`; change `scripts/build.test.ts`

**Goal.** `mindhead` finds a command in one table, prints its help and refuses an incorrect argument before it does something.

**Steps**
1. In `src/cli/command.ts`, export `type OptionSpec = { name: string; value?: string; help: string }`, `type CommandSpec = { path: string[]; syntax: string; summary: string; positionals: { min: number; max: number }; options: OptionSpec[]; validate?(input: CommandInput): string | undefined; run(input: CommandInput, context: CliContext): Promise<CommandResult> }` and `const COMMANDS: CommandSpec[]`.
2. Export `type CommandInput = { args: string[]; options: Map<string, string | true>; json: boolean }` and `type CliContext = { env; stdin; stdout; stderr; cwd: string }`. `--json` is an option of each command. Export `type CommandResult = { kind: "success" | "wait"; data: unknown; text: string } | { kind: "failure" | "not-known"; error: ApiError }`, with `ApiError` of `src/shared/api/errors.ts`.
3. Export `parseCommand(argv: string[]): Outcome<{ spec: CommandSpec; input: CommandInput }, "usage">`. Take the longest matching `path`, then use `parseArgs` of `node:util` with the options of the command. An unknown option, a missing value, a surplus argument and a text from `validate` give `failure("usage", ...)` that names the incorrect part.
4. `help`, `help <command>`, `<command> help`, `--help` and `-h` print the syntax, the summary and each option on standard output with the exit code 0. `help` without a command lists all commands. A second word `help` counts as help only if it is the last word.
5. `main.ts` calls `parseCommand`, then `run`, and prints `text` or the three parts of the error. A usage failure goes to standard error with the exit code 1. Keep `--version` and `-v` from M0-S1. Remove the text `mindhead: unknown command` with the exit code 2, because 2 means "not known" now, and correct its test in `scripts/build.test.ts`.
6. Create `src/cli/commands/status.ts` with `STATUS_COMMANDS: CommandSpec[]`, which has `status`. Its `run` gives a failure with the code `function-not-available` until T02.
7. In `src/testing/run-cli.ts`, export `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number })`. It starts `bun src/cli/main.ts` as a real process with `runProgram` of `src/testing/run-program.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-4: each command shows its syntax and options without the server` | `src/cli/command.test.ts` | For each entry of `COMMANDS`, `help`, `--help` and `-h` in a real process print the syntax and each option with the exit code 0. The state directory has no contact file after it. |
| `CLI-5: the version comes without the server` | same | `--version` and `-v` print the `version` of `package.json`. No contact file is made. |
| `CLI-6: an unknown option is named and nothing is done` | same | `status --froce` gives the exit code 1 and `--froce` on standard error. Standard output is empty. |
| `CLI-6: a surplus argument and a missing value are refused` | same | `parseCommand` gives `usage` for each, and `run` was not called. |

**Acceptance**

```sh
bun test src/cli/command.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] Each file in `src/cli/commands/` exports a list of `CommandSpec`, and `COMMANDS` joins these lists. A later command is an entry of such a list.
- [ ] The help text comes from the `CommandSpec` only. No command prints its own help.

**Common mistakes.** Do not contact the server in `parseCommand`. Help must work without it.

### M3-S2-T02 Run the server and show the status

- Size: medium
- Depends on: M3-S2-T01
- Implements: CMP-21, CLI-7, CLI-9
- Read: docs/specs/interfaces/command-line.md table 1, rows `mindhead`, `serve` and `status`
- Files: create `src/cli/commands/serve.ts`; change `src/cli/command.ts` (the list); create `src/cli/browser.ts`; create `src/cli/server-connection.ts`; change `src/cli/commands/status.ts`; create `src/cli/commands/serve.test.ts`

**Goal.** `mindhead serve` runs the server in the foreground, and `mindhead status` reads the hosts, projects and workspaces from it.

**Steps**
1. `serve [--port n] [--listen address] [--encrypted-route]` starts the controller (start function of M0-S4 (to find it, `bun run trace CMP-1` prints the test file adjacent to it)) on the directories of `resolveDirectories`, then calls `serveController` of `src/server/serve.ts`. It prints `Mindhead answers at <url>` on standard error and runs until `SIGINT` or `SIGTERM`. Then it stops the server and the controller and returns 0.
2. With `--encrypted-route` and an address that is not loopback, print on standard error that the traffic has no encryption of its own (THR-8). Without the option, print the cause of `address-not-permitted` and return 1.
3. In `src/cli/server-connection.ts`, export `readConnection(directories): Outcome<Found<Connection>, "contact-file-not-readable">`. It reads the server contact file with the module of M0-S3 (to find it, `bun run trace DAT-35` prints the test file adjacent to it). `Connection` is in `src/cli/api-client.ts`. A file that is not readable is a failure, not `found: false`.
4. `status` calls the method `state` with `createApiClient` of `src/cli/api-client.ts` and prints three tables: hosts, projects, workspaces, each with name and state. The value `containersKnown: false` of a host shows `container list not known` (ENG-28).
5. In `src/cli/browser.ts`, export `openBrowser(url: string, tab: boolean, env): Promise<Outcome<true, "no-browser">>`. Without `tab`, start the first of `chromium`, `google-chrome`, `microsoft-edge` in `PATH` with `--app=<url>`. With `tab`, or without one of them, start `xdg-open <url>` (`open` on macOS). A missing program gives `no-browser`.
6. `src/cli/commands/serve.ts` exports `SERVE_COMMANDS` with `serve` and with the command that has the empty path and the option `--tab`. The second one finds the server, or runs one as `serve` does, gets a code with `login.code`, and calls `openBrowser` with `<url>/#code=<code>`. With `no-browser`, it prints the link on standard error.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CMP-21: a command uses the address and the token of the contact file` | `src/cli/commands/serve.test.ts` | `serve --port 0` runs in a real process. `status` in a second process exits with 0 and shows the project of the store. |
| `CLI-7: serve opens no browser` | same | With stand-in programs `chromium` and `xdg-open` first in `PATH` that write their arguments to a file, `serve` writes nothing there. |
| `CLI-7: mindhead and mindhead --tab start one server and open the browser` | same | Each one, on a new home, gives one contact file with a live server. The first calls `chromium --app=<link>`, the second `xdg-open <link>`. The link has `#code=` and not the token. |
| `CLI-9: status shows the inventory with its states` | same | The output has the host, the project and one stored workspace, each with its state. |

**Acceptance**

```sh
bun test src/cli/commands/serve.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `serve` leaves the store and the port free after `SIGTERM`.
- [ ] The token is not on standard output, on standard error or in an argument of a program.

**Out of scope.** A server that a command starts by itself (T03). The page behind the link (M4-S2). `serve --new-controller` (M6-S5) and `serve --demo` (M6-S3).

### M3-S2-T03 Use a live server or start one

- Size: medium
- Depends on: M3-S2-T02
- Implements: CLI-8
- Read: docs/specs/interfaces/command-line.md section 4 "What the CLI does"
- Files: change `src/cli/server-connection.ts`; create `src/cli/server-connection.test.ts`; change `src/cli/commands/status.ts`; change `src/cli/commands/serve.ts`

**Goal.** A command finds the server or starts one, and never starts a second controller for one store.

**Steps**
1. In `src/cli/server-connection.ts`, export `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>`. All server commands use it.
2. Step 1: read the contact file with `readConnection`. If it has an address, send `GET /health` with a limit of 5000 ms, then `state` as the check of the token. If both answer, return the client.
3. Step 2: if there is no answer, ask the store if a different process has the exclusive write access (STO-25, STO-26). Use the lock function of M0-S2 (to find it, `bun run trace STO-25` prints the test file adjacent to it). It must not read a record or migrate. A held lock is the proof that a controller runs: return `failure("server-does-not-answer", ...)` with the process that the lock names.
4. A lock check that gives `failure` or `unknown` also returns `server-does-not-answer`. Start nothing.
5. Step 3: if the lock is free, release it and start `serve` of the same program as a separate process that continues after the command ends, with its output in the log directory. Wait up to 20000 ms (`SERVER_START_LIMIT_MS`) for a new contact file and an answer of `/health`.
6. If the started process ends first, read its cause from its output and return `server-not-started`. If a different command started a server at the same time, the lock lets only one run: use the one that answers.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-8: a command starts one server if none runs` | `src/cli/server-connection.test.ts` | With a new home, `status` in a real process exits with 0 and one server process runs. A second `status` starts no process. The test ends the server. |
| `CLI-8: a server that does not answer stops the command` | same | The test holds the store lock and has a contact file with a port that accepts and never answers. `status` exits with a code other than 0, names the process, and no process starts. |
| `CLI-8: two commands at the same time start one server` | same | Two `status` processes on a new home both exit with 0, and one server process runs. |

**Acceptance**

```sh
bun test src/cli/server-connection.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 3 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] No command starts a server because a read of the lock or of the contact file failed.
- [ ] The tests end each server that they start.

**Common mistakes.** A connection that is refused does not prove that no controller runs. Only the free lock proves it.

### M3-S2-T04 Print results, errors and exit codes in one form

- Size: medium
- Depends on: M3-S2-T03
- Implements: CLI-41, CLI-42, CLI-43, CLI-44, CLI-45, CLI-51, CLI-52
- Read: docs/specs/interfaces/command-line.md section 4 "Output" with tables 8 and 11
- Files: create `src/cli/output.ts`; create `src/cli/output.test.ts`; change `src/cli/main.ts`; change `src/cli/commands/status.ts`

**Goal.** Each command gives its result to one function, which prints the table or the JSON value and gives the exit code.

**Steps**
1. In `src/cli/output.ts`, export `const EXIT = { success: 0, failure: 1, notKnown: 2, wait: 3 } as const` (CLI-52). The type `CommandResult` is in `src/cli/command.ts`.
2. Export `resultOf(outcome, toText): CommandResult`, which maps the answer of `ApiClient.call`. An `unknown` without an error of the server gets the code `result-not-known`, the cause in words, and the next step "Examine the effect before a new try."
3. Export `finish(result: CommandResult, input: CommandInput, context: CliContext): number`. Default form: a success or a wait prints `text` on standard output. A failure or not known prints one block on standard error: `Failed:` or `Not known:`, then what, cause and next step. Standard output stays empty.
4. Program mode (only `--json`): print one JSON value on standard output: `{"result": <data>}` or `{"error": <fields of table 27>}`, and the error block one time on standard error.
5. Export `table(columns: string[], rows: string[][]): string` with the column names in the first line, also for zero rows.
6. Export `messageResult(delivery): CommandResult` for the type `Delivery` of table 16 of Server interface, with the four texts of table 8: `sent` and `started` give success, `waits` gives a wait with position and cause, `failed` a failure, `maybe` not known.
7. Let `main.ts` call `finish` for the result of `run`. An exception in `run` becomes a failure with `internal-error`. The `data` of a command is the result object of its method without a change of a name, thus its field names are those of the result schema.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-41: a list is a table with column names on standard output` | `src/cli/output.test.ts` | `status` prints column names and has an empty standard error. |
| `CLI-42: program mode prints one JSON value with the fixed fields` | same | `status --json` with success and with a refusal gives output that `JSON.parse` accepts. The field names of `result` agree with the result schema of the method `state`, and those of `error` with `apiErrorSchema`. |
| `CLI-51: a pipe does not start program mode` | same | `status` into a file gives the table. `status --json` gives JSON. |
| `CLI-43 CLI-52: each kind of result has its exit code` | same | The four kinds through `finish` give 0, 1, 2 and 3. `status` against a server that drops the answer exits with 2. |
| `CLI-44: an error is printed one time with its cause and next step` | same | A refusal of the `RecordingTarget` gives a standard error with each of the three parts one time, and an empty standard output. |
| `CLI-45: success, failure, delay and not known have different words` | same | The four texts of `messageResult` are different, and each contains the words of its row of table 8. |

**Acceptance**

```sh
bun test src/cli/output.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 6 tests of this card; `bun run check` exits with 0.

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

**Goal.** A name leads to exactly one object, or the command stops before a change.

**Steps**
1. In `src/cli/select.ts`, export `selectWorkspace(name: string, workspaces: { id: string; name: string }[]): Outcome<{ id: string; name: string }, "absent" | "ambiguous">`. Step 1: the identifier or the full name. Step 2: the start of a name, if one workspace agrees. More than one gives `ambiguous`, and the message names each.
2. Export `selectProject(name, projects)` with the same result type. Step 1: the identifier or the full name. Step 2: the full name without a difference between capital and small letters. Export `selectHost` with the same rule as `selectProject`.
3. In `src/cli/repository.ts`, export `readRepository(cwd: string): Promise<Outcome<Found<{ root: string; origin?: string }>, "git-failed">>`. Run `git rev-parse --show-toplevel` and `git config --get remote.origin.url` with the clean environment for git (to find it, `bun run trace GIT-7` prints the test file adjacent to it). `found: false` only if git says that the directory is not in a repository (exit code 128 and no `.git` in the directory or a parent).
4. In `select.ts`, export `findProject(option: string | undefined, cwd: string, projects: { id; name; source }[]): Promise<Outcome<{ id: string; name: string }, "absent" | "ambiguous" | "ask-for-project">>` with the four steps of the specification: the option, the root directory, the origin address, the only project.
5. A `failure` or `unknown` of `readRepository` gives `ask-for-project` with the text `Use --project <name>`. The step "only one project" applies only to `found: false`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-1: a full name wins over the start of a name` | `src/cli/select.test.ts` | With `red` and `redder`, `red` gives the first and `redd` the second. `blue` gives `absent`. |
| `CLI-2: two objects in one step are refused with their names` | same | `test` with `test-a` and `test-b` gives `ambiguous` with both names. Two projects with one origin give `ambiguous`. |
| `CLI-3: a failure of git does not select a project` | `src/cli/repository.test.ts` | In a real repository whose `.git/config` is damaged, `readRepository` gives `failure`, and `findProject` with one project gives `ask-for-project`. |
| `CLI-3: a directory without a repository uses the only project` | same | `found: false` with one project selects it. With two projects it gives `ask-for-project`. |

**Acceptance**

```sh
bun test src/cli/select.test.ts src/cli/repository.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] Each later command gets its object from `src/cli/select.ts` and sends the identifier, not the name.
- [ ] No function selects a workspace without a name.

**Common mistakes.** An exit code of git that is not 0 is not "no repository". A damaged repository gives the same code 128. Look for `.git` too.

### M3-S2-T06 Add the host commands

- Size: medium
- Depends on: M3-S2-T05
- Implements: CLI-9, CLI-10, CLI-11
- Read: docs/specs/interfaces/command-line.md table 1; docs/specs/interfaces/server-interface.md tables 6 and 18
- Files: create `src/shared/api/hosts.ts`; create `src/controller/hosts/calls.ts`; create `src/cli/commands/host.ts`; change `src/cli/command.ts` (the list); create `src/cli/commands/host.test.ts`; change `src/controller/server-interface/state.ts`

**Goal.** A person adds, changes, examines and removes a host from the command line.

**Steps**
1. In `src/shared/api/hosts.ts`, define `host.add`, `host.update`, `host.remove` and `host.probe` with `defineMethod` of `src/shared/api/method.ts`, with the parameters and results of table 18 and the classes of table 6.
2. In `src/controller/hosts/calls.ts`, export `hostHandlers(controller): Map<string, Handler>`. Each handler calls the host functions of M1-S2 and M1-S4 (to find it, `bun run trace HST-2` prints the test file adjacent to it) (to find it, `bun run trace HST-49` prints the test file adjacent to it) and maps each failure reason to an `ErrorCode` with a complete `Record`. Add it to `productHandlers` in `src/controller/server-interface/state.ts`.
3. `host add <SSH target> [--name] [--port] [--identity] [--engine] [--logins on/off]` calls `host.add`. Without `--logins`, ask `Can account logins go to this host? [y/N]` on standard error if standard input is a terminal. Without a terminal, send `logins: false` and say so on standard error (HST-54).
4. `host set <host> [--name] [--engine] [--logins on/off] [--max-workspaces n]` calls `host.update` with only the given values. `host rm <host>` calls `host.remove` and prints each object that stayed with its cause.
5. `doctor [host]` calls `host.probe` for the host, or for `local`, and prints one row for each check with `ok`, `fail` or `not known` and the cause. If one check is not `ok`, the text says so, and the exit code is still 0, because the examination succeeded.
6. `doctor --deep` and `host login` are in the help. Until their sprints, they give a failure with the code `function-not-available`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-10: host add sends each option` | `src/cli/commands/host.test.ts` | With a `RecordingTarget` of `src/testing/recording-target.ts`, all options give one `host.add` with each value. Without `--logins` and without a terminal, it has `logins: false`. |
| `CLI-10: host add asks for the login policy in a terminal` | same | In a pseudo terminal, the question appears before the call. The answer `y` gives `logins: true`. |
| `CLI-10: host set changes only the named values` | same | Through `serveController` on a real store, `host set local --logins off --max-workspaces 3` gives a record with `logins: false` and `maxWorkspaces: 3`. The name stays. |
| `CLI-11: host rm forgets a host that is not in use` | same | `host.remove` deletes the record. A host with a workspace gives `object-in-use` and stays. |
| `CLI-9: doctor gives a result for each check` | same | Three checks with `ok`, `fail` and `not known` give three rows with these words and the causes. |

**Acceptance**

```sh
bun test src/cli/commands/host.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `host rm` prints no word of success if an object stayed.

**Out of scope.** The connection to a remote host and `host login` (M3-S13). The deep examination and `doctor <workspace>` (M6-S4). `host lost` (M5-S3).

### M3-S2-T07 Add the project commands

- Size: medium
- Depends on: M3-S2-T05
- Implements: CLI-12
- Read: docs/specs/interfaces/command-line.md table 2; docs/specs/controller/projects.md table 1; docs/specs/interfaces/server-interface.md table 19
- Files: create `src/shared/api/projects.ts`; create `src/controller/projects/calls.ts`; create `src/cli/commands/project.ts`; change `src/cli/command.ts` (the list); create `src/cli/commands/project.test.ts`; change `src/controller/server-interface/state.ts`

**Goal.** A person adds a project and changes its settings from the command line.

**Steps**
1. In `src/shared/api/projects.ts`, define `project.add` (class `external`) and `project.update` (class `record`) with the parameters and results of table 19.
2. In `src/controller/projects/calls.ts`, export `projectHandlers(controller): Map<string, Handler>` that calls the project functions of M1-S5 (to find it, `bun run trace PRJ-4` prints the test file adjacent to it). Map each failure reason to an `ErrorCode`: a refused value gives `parameter-not-valid`, an origin without an answer `origin-no-answer`, a used name `name-in-use`. Add it to `productHandlers`.
3. `project add <address or directory> [--name] [--host] [--harness] [--network mode]` makes an existing directory an absolute path, then calls `project.add`. `--network` accepts `public`, `allowlist` and `open`. Without it, send no mode. The controller then uses `public` (PRJ-52).
4. After the answer, print the name, the main branch and the network mode of the project on standard output.
5. `project set <project> <options>` has one option for each row of table 1 of Projects, with the option names of that table. It calls `project.update` with only the given values. `--allow` and `--ports` take a list with commas. `on` and `off` become Booleans.
6. The limit of time for `project.add` in the client is 600000 ms, because the first copy can be large.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-12: project add registers a directory` | `src/cli/commands/project.test.ts` | Through `serveController` and with a real git repository from `makeGitRepository`, `project.add` stores the project after its mirror has the branch. An absent directory gives a failure and no record. |
| `CLI-12: project set changes only the named settings` | same | `project.update` with a host changes the host. The other settings stay. A process limit of 100 gives `parameter-not-valid`. |
| `CLI-12: each setting of table 1 has its option` | same | The test reads the option names of table 1 of `docs/specs/controller/projects.md` and finds each one in the `CommandSpec`. Each option gives its field in the recorded call. |
| `CLI-12: project add names the network mode` | same | Without `--network`, the call has no `egress`, and the output has `public`. |

**Acceptance**

```sh
bun test src/cli/commands/project.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The checks of the values are in the controller. The CLI checks only the form of the option.

**Out of scope.** The offer of `allowlist` with a list (CLI-61, M5-S3). `project rm` (M3-S12) and `project image` (M6-S8).

### M3-S2-T08 Make, list and pin workspaces

- Size: medium
- Depends on: M3-S2-T07
- Implements: CLI-16, CLI-17
- Read: docs/specs/interfaces/command-line.md table 3; docs/specs/interfaces/server-interface.md tables 8 and 20
- Files: create `src/shared/api/workspaces.ts`; create `src/controller/lifecycle/calls.ts`; create `src/controller/lifecycle/calls.test.ts`; create `src/cli/commands/workspaces.ts`; create `tests/e2e/command-line.test.ts`; change `src/controller/server-interface/state.ts` and `src/cli/command.ts` (one line each)

**Goal.** `mindhead new` starts a workspace on the selected host with the selected name, and `ls` lists the workspaces.

**Steps**
1. In `src/shared/api/workspaces.ts`, define `workspace.create` (class `host`) and `workspace.pin` (class `record`) with the parameters and results of table 20.
2. In `src/controller/lifecycle/calls.ts`, export `lifecycleHandlers(controller): Map<string, Handler>` and add it to `productHandlers` in `src/controller/server-interface/state.ts`. `workspace.create` makes the record and starts `startWorkspace` of M2-S7 (to find it, `bun run trace LFC-12` prints the test file adjacent to it) as a background task. It answers when the record has the state `creating`.
3. `examine` of `workspace.create` looks for the workspace whose record has the operation identifier of the call. Store this identifier in the record in the same transaction that makes the record.
4. `workspace.pin` stores the time of the pin, or removes it. `ls [--archived]` sorts workspaces with a pin first, the newest pin first, then the others by the time of their creation. It shows name, project, host, shown state and pin. Without `--archived`, archived workspaces are absent.
5. `new "<task>" [--project] [--host] [--harness] [--model] [--name] [--base]` uses `findProject` of `src/cli/select.ts`. It prints the name and that the start continues. `pin <workspace>` and `unpin <workspace>` call `workspace.pin`.
6. `model` is in the help and gives a failure with `function-not-available` until M5-S7. `src/cli/commands/workspaces.ts` exports `WORKSPACE_COMMANDS` with `new`, `ls`, `pin`, `unpin` and `model`; add this list to `COMMANDS`.
7. In `tests/e2e/command-line.test.ts`, use `forEachTarget` of `src/testing/e2e-target.ts`, `serveController` on the controller of the target, and `runCli` with the home directory of the target.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-16: new makes a workspace with the name on the host` | `tests/e2e/command-line.test.ts` | `new "x" --host local --name red` exits with 0. The workspace `red` gets to `running` on this host, and `ls` shows it. |
| `CLI-16: new repeats with the same operation identifier without a second workspace` | `src/controller/lifecycle/calls.test.ts` | After an interruption between the record and the result, the repeat returns the identifier of the one workspace. |
| `CLI-17: a workspace with a pin is first in the list` | same | With three records, `workspace.pin` for the last one and the sort function of `ls` put it first. Without the pin it is in its earlier place. |

**Acceptance**

```sh
bun test src/controller/lifecycle/calls.test.ts
bun test tests/e2e/command-line.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 3 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `new` returns before the start is complete and does not say that the workspace runs.
- [ ] The task prompt is in the record of the workspace and not in a log.

**Out of scope.** The agent of the workspace (M3-S3). `--skill`, `--issue`, `--template` and `--from-removed` (M5-S8, M3-S10, M5-S10, M3-S11).

### M3-S2-T09 Show an effect and get a confirmation

- Size: medium
- Depends on: M3-S2-T08
- Implements: CLI-47, CLI-48, CLI-53
- Read: docs/specs/interfaces/command-line.md section 4 "Confirmation and force"; docs/specs/interfaces/server-interface.md section 4 "Effects and confirmations" and table 16 row `Effect`
- Files: create `src/shared/api/effects.ts`; create `src/controller/server-interface/effects.ts`; create `src/controller/server-interface/effects.test.ts`; create `src/cli/confirm.ts`; create `src/cli/confirm.test.ts`; change `src/controller/server-interface/state.ts`

**Goal.** A command that deletes or replaces something can name it first, and the controller does the operation only for the effect that the person confirmed.

**Steps**
1. In `src/shared/api/effects.ts`, define `effect.get` (class `read`: `{ method: string; params: object }`, result `Effect` of table 16) and `confirmation.add` (class `record`: `{ method; params; effect: string }`, result `{ id: string }`).
2. In `src/controller/server-interface/effects.ts`, export `class Effects` with `register(method: string, read: (params: unknown) => Promise<Outcome<{ items; losses; failure?: string }, ErrorCode>>): void`, `get(method, params): Promise<Outcome<Effect, ErrorCode>>` and `check(method, params, effect: string): Promise<Outcome<true, ErrorCode>>`. A method that is not registered gives `parameter-not-valid`.
3. The effect identifier is the SHA-256 of the items and losses as canonical JSON. `check` reads the effect again. A different identifier gives `effect-changed`. An `unknown` read stays `unknown`.
4. `confirmation.add` stores the record Confirmation request (table 6 of Data model) with the method, the parameters, the effect identifier and the end time `now + 86400000` ms. It does no operation. Add the two handlers to `productHandlers` in `src/controller/server-interface/state.ts`.
5. In `src/cli/confirm.ts`, export `confirmEffect(client: ApiClient, method: string, params: object, context: CliContext): Promise<Outcome<string, "refused" | "waits" | ErrorCode>>`. It gets the effect, prints each item and each loss on standard error, and asks `Continue? [y/N]`. Only `y` or `yes` gives the effect identifier. The end of the input gives `refused`.
6. If standard input is not a terminal, call `confirmation.add`, print the entry identifier on standard error and return `waits`. Export `confirmResult(outcome): CommandResult`, which gives a wait (exit code 3) for `waits` and a failure for `refused`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-47: the effect is shown before the question` | `src/cli/confirm.test.ts` | With a `CliContext` whose input is a terminal and an effect of two items, both names are on standard error before the question. The answer `n` gives `refused`. |
| `CLI-48: without an answer there is no confirmation` | same | The end of the input gives `refused`. An `effect.get` that is not known gives `unknown` and no question. |
| `CLI-53: without a terminal the CLI makes a confirmation request` | same | One `confirmation.add` arrives with the method, the parameters and the effect. `confirmResult` gives the exit code 3. |
| `CLI-48: the controller refuses an old effect` | `src/controller/server-interface/effects.test.ts` | A new item between `get` and `check` gives `effect-changed`. The same items give `success`. |
| `CLI-53: a confirmation request is stored and does nothing` | same | The record has the end time 24 hours later, and no other handler ran. |

**Acceptance**

```sh
bun test src/cli/confirm.test.ts src/controller/server-interface/effects.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] An effect that is not known never appears as an empty list.
- [ ] `src/cli/confirm.ts` is the only place that asks a question about an effect.

**Out of scope.** The first command that uses it is `restart` (T10). The answer to a confirmation request is in M4-S1 and M5-S3.

### M3-S2-T10 Stop, start, restart and archive a workspace

- Size: medium
- Depends on: M3-S2-T09
- Implements: CLI-18
- Read: docs/specs/interfaces/command-line.md table 3; docs/specs/workspaces/lifecycle.md section 4.10; docs/specs/interfaces/server-interface.md table 20
- Files: change `src/shared/api/workspaces.ts`; change `src/controller/lifecycle/calls.ts`; change `src/controller/lifecycle/calls.test.ts`; change `src/cli/commands/workspaces.ts`; change `tests/e2e/command-line.test.ts`; create `src/supervisor/others.ts`

**Goal.** A person stops, starts, restarts, archives and unarchives one workspace, and the files stay.

**Steps**
1. Define `workspace.stop`, `workspace.start`, `workspace.renew` and `workspace.archive` (class `host`) with table 20. `unanswered` is `engine-no-answer`. The handlers call the functions of M2-S7 and M2-S8 (to find it, `bun run trace LFC-26` prints the test file adjacent to it). They answer when the store has the new state, and the sequence continues as a background task.
2. `workspace.archive` with `archived: true` stops the containers and sets the mark. If the host does not answer, it sets only the mark (LFC-57). With `archived: false`, it removes only the mark (LFC-56).
3. A start of an archived workspace gives `state-not-permitted`. An operation on a workspace that this controller does not own gives `not-owner`. `examine` of each method compares the stored state and the mark with the wanted ones.
4. In `src/supervisor/others.ts`, answer the link request `others` with `{ processes: string[] }`: each process of the main container from `/proc`, other than the supervisor, the harness and a shell without a child. If the supervisor has this request from an earlier sprint (to find it, `bun run trace LNK-2` prints the test file adjacent to it), keep that code and do not create the file.
5. Register the effect of `workspace.renew` with `Effects.register` of `src/controller/server-interface/effects.ts`: each container (`replace`) and each process of `others` (`stop`). If the request `others` is not known, the effect is not known. The handler of `workspace.renew` calls `Effects.check` first.
6. In `WORKSPACE_COMMANDS`, add `stop`, `start`, `restart`, `archive` and `unarchive`. They use `selectWorkspace` of `src/cli/select.ts`. The text says that the operation continues, and names `mindhead ls` for the state.
7. `restart <workspace> [--force]`: get the effect. Without a process in it, send the change. With `--force`, print the processes and send the change. Else use `confirmEffect` of `src/cli/confirm.ts`. After `effect-changed`, print the new effect and end with a failure.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-18: each command gives its transition and the files stay` | `tests/e2e/command-line.test.ts` | With a file in `/workspace`: `stop`, `start`, `restart`, `archive`, `unarchive` and `start` give `stopped`, `running`, `running` in a new container, `stopped` with the mark, `stopped` without it, and `running`. The file is there at the end. |
| `CLI-18: an archived workspace does not start` | `src/controller/lifecycle/calls.test.ts` | `workspace.start` gives `state-not-permitted`, and no engine command runs. |
| `CLI-18: a stop without an answer of the engine is not known` | same | With `fake-engine` that hangs, the stored state stays `stopping` and is never `stopped`. |
| `CLI-18: only the named workspace changes` | same | With two workspaces, a stop of the first sends no engine command that names the second. |
| `CLI-47 CLI-48: restart names the processes that it ends` | `tests/e2e/command-line.test.ts` | With `sleep 1000` in a shell, `restart` in a pseudo terminal shows `sleep` before the question. The answer `n` keeps the container. `restart --force` replaces it. |

**Acceptance**

```sh
bun test src/controller/lifecycle/calls.test.ts
bun test tests/e2e/command-line.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 5 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] No command waits in the CLI for the end of a sequence.
- [ ] A new process between the question and the answer leads to a refusal.

**Out of scope.** `rm` (T11). Drafts in the effect of `restart` (M3-S5).

### M3-S2-T11 Add the removal command with its loss confirmation

- Size: small
- Depends on: M3-S2-T10
- Implements: CLI-19, CLI-54, CLI-55
- Read: docs/specs/interfaces/command-line.md section 4 "Confirmation and force", list of `--force`; docs/specs/interfaces/server-interface.md table 20 row `workspace.remove` and table 16 rows `Removal`, `OmittedItem`
- Files: change `src/shared/api/workspaces.ts`; change `src/cli/commands/workspaces.ts`; create `src/cli/commands/remove.ts`; create `src/cli/commands/remove.test.ts`

**Goal.** `mindhead rm` shows what a removal deletes and sends a loss confirmation only after the answer of the person.

**Steps**
1. Define `workspace.remove` (class `host`) with the parameters and the result of table 20. The controller has no handler before M3-S12, thus the product answers `function-not-available` until then. The tests use the `RecordingTarget` of `src/testing/recording-target.ts`.
2. Add `rm <workspace> [--force]` to `WORKSPACE_COMMANDS`. It gets the effect with `effect.get` for `workspace.remove`. The field `losses` has the omitted items, and `failure` has the cause of a failed snapshot.
3. With no loss and no failure, call `confirmEffect` of `src/cli/confirm.ts`, then send `workspace.remove` with `effect` and without `loss`.
4. With a loss or a failure and without `--force`, print each loss and the text `Use --force to confirm this loss.` End with a failure. Send no removal.
5. With a loss and `--force`, print the same loss, ask with `confirmEffect`, and only after `y` send `workspace.remove` with `effect` and `loss: true`.
6. After a success, print the mirror path and the git reference of the saved work (`mirror`, `saved`). If `lossConfirmed` is `true`, print the list of `omitted` as the confirmed loss.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-19: rm prints where the saved work is` | `src/cli/commands/remove.test.ts` | An answer with a mirror and a reference gives both on standard output. An answer with a confirmed loss gives the omitted items. |
| `CLI-54: rm --force asks before it sends the loss confirmation` | same | In a pseudo terminal, the failure of the snapshot appears before the question. `y` gives one call with `loss: true` and the shown effect. `n` gives no call. |
| `CLI-55: rm without --force sends no loss confirmation` | same | With one omitted item, the output has its path and `--force`, the exit code is 1, and no `workspace.remove` arrives. |
| `CLI-53: rm --force with a closed standard input waits for a confirmation` | same | The exit code is 3, one `confirmation.add` arrives, and no `workspace.remove`. |

**Acceptance**

```sh
bun test src/cli/commands/remove.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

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

**Goal.** The CLI has one function that reads a secret value and one that shows text from outside.

**Steps**
1. In `src/cli/secret-input.ts`, export `readSecretValue(prompt: string, context: CliContext): Promise<Outcome<Secret, "empty" | "interrupted">>`. In a terminal, it switches the echo off, asks on standard error, reads one line and switches the echo on again, also after `Ctrl-C`. Without a terminal, it reads all of standard input and removes one newline at the end.
2. Export `refuseSecretArgument(input: CommandInput, count: number): string | undefined` for the `validate` of a command. With more than `count` arguments, it gives `The value must not be an argument. Mindhead asks for it.` The text does not contain the value.
3. In `src/cli/quote.ts`, export `quoteOutside(text: string, source: string): string`. The first line is `<source> wrote:`. Each line of the text starts with `> `. Each control character other than a line feed becomes a visible sign: `^[` for U+001B, `^` with the letter for U+0000 to U+001F, and `<U+XXXX>` for U+007F to U+009F, U+2028 to U+202E and U+2066 to U+2069. A tab stays.
4. Export `inlineOutside(text: string): string` for a table cell: the same signs, a line feed as `^J`, and at most 200 characters with `...` at the cut.
5. In `src/cli/output.ts`, use `inlineOutside` for each cell of `table`, and for the field `external` of an error use `quoteOutside`. Thus a name or a cause with control characters cannot change the display.
6. The fixture program `read-secret.ts` calls `readSecretValue` and prints the length of the value. The tests start it in a pseudo terminal with `Bun.spawn`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-49: a typed value does not appear in the terminal` | `src/cli/secret-input.test.ts` | The output of the pseudo terminal has the question and the length and not the value. After the end, the echo is on. |
| `CLI-49: a value from standard input is accepted and one in an argument is not` | same | A pipe with the value gives its length. `refuseSecretArgument` with a value gives a text without the value. |
| `CLI-50: text from outside has its source and visible signs` | `src/cli/quote.test.ts` | A text with the sequence that clears the screen gives `^[[2J` in a line with `> `, and the source is in the first line. No byte U+001B is in the output. |
| `CLI-50: a table cell cannot change the display` | same | `status` with a workspace whose cause contains U+001B and U+202E prints visible signs only. |

**Acceptance**

```sh
bun test src/cli/secret-input.test.ts src/cli/quote.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] Each print of an agent text in a later command goes through `src/cli/quote.ts`, except `attach`.
- [ ] A secret value is in no variable of type `string` outside `src/cli/secret-input.ts`.

**Out of scope.** The commands `secret set` and `login` (M3-S7, M3-S8), `read` (M3-S10) and `search` (M4-S10).

### M3-S2-T13 Carry a terminal over a WebSocket

- Size: medium
- Depends on: M3-S2-T08
- Implements: none
- Read: docs/specs/interfaces/server-interface.md section 4 "Terminal connections"; table 21 row `terminal.shell`
- Files: create `src/shared/api/terminals.ts`; create `src/server/terminal-socket.ts`; create `src/server/terminal-socket.test.ts`; change `src/server/serve.ts`; change `src/controller/lifecycle/calls.ts`

**Goal.** A client opens one terminal of one workspace over `/ws/terminal`, gets its screen, sends input and gets output. This is the thin form that `attach` needs.

**Steps**
1. In `src/shared/api/terminals.ts`, define `terminal.shell` (class `host`) with `{ id: string }` and the result `TerminalInfo` of table 16. Its handler sends `term.open` to the supervisor for a login shell in `/workspace` with the kind `shell`.
2. Export the message types: from the server `{ type: "reset"; snapshot: string; cols: number; rows: number }` and `{ type: "ended"; exitCode?: number }`, from the client `{ type: "size"; cols: number; rows: number }`. Binary messages carry bytes in both directions.
3. In `src/server/terminal-socket.ts`, export `terminalRoute(controller): SocketRoute` for `/ws/terminal?workspace=<id>&terminal=<id>&version=<n>&client=<id>`. Register it in `serveController`. `SocketRoute` is in `src/server/sockets.ts`.
4. On `open`, attach with the terminal function of M2-S5 (to find it, `bun run trace CMP-6` prints the test file adjacent to it). Send `reset` first, then the output. An unknown workspace, an unknown terminal of this workspace, or a link that is down closes the socket with the code 1008 and the cause.
5. Input goes to the supervisor one time. If the supervisor does not confirm it or the link breaks, close the socket with the code 1011. Do not send the input again.
6. A size goes to the supervisor only if both values are integers from 1 to 1000. The close of the socket detaches and does not end the terminal (CMP-25).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `a terminal connection gives reset first and then the output` | `src/server/terminal-socket.test.ts` | With a stand-in supervisor that has the text `abc` on its screen, the first message is `reset` with `abc` and the size, and later output is binary. |
| `input that fails closes the connection` | same | A supervisor that does not confirm the input leads to a close, and it got the bytes one time. |
| `a terminal of a different workspace is refused` | same | The workspace of one agent with the terminal of a second closes the socket, and no attach request goes out. |

**Acceptance**

```sh
bun test src/server/terminal-socket.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 3 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] The names of the messages are in `src/shared/api/terminals.ts` only.
- [ ] A size of `-1` changes no terminal.

**Out of scope.** The complete rules API-27 to API-30 with their tests, and the reconnection (M4-S5). The size limits of messages (M4-S1).

### M3-S2-T14 Attach to a terminal and repeat the audit

- Size: medium
- Depends on: M3-S2-T13
- Implements: CLI-20
- Read: docs/specs/interfaces/command-line.md table 3, rows `attach` and `audit`; docs/specs/interfaces/server-interface.md table 20 row `workspace.audit`
- Files: create `src/cli/commands/attach.ts`; create `src/cli/commands/attach.test.ts`; change `src/cli/commands/workspaces.ts`; change `src/shared/api/workspaces.ts`; change `src/controller/lifecycle/calls.ts`; change `tests/e2e/command-line.test.ts`

**Goal.** A person works in a terminal of a workspace from their own terminal, and reads the result of a new audit.

**Steps**
1. `attach.ts` exports the `CommandSpec` of `attach`; add it and `audit` to `WORKSPACE_COMMANDS`. `attach <workspace> [--shell]` needs a terminal for standard input and output; without one it fails with this cause. With `--shell`, call `terminal.shell`. Without it, use the terminal with the kind `agent` from `state`. If there is none, fail with the cause and name `--shell`.
2. Open `/ws/terminal` with the subprotocols `mindhead` and the token. Put the terminal of the person in raw mode. Write the bytes of `reset` and of the output without a change. Send the size at the start and at each `SIGWINCH`.
3. The byte 0x1C (`Ctrl-\`) ends only the connection: do not send it, restore the terminal mode and exit with 0. Restore the mode for each other end too.
4. If the connection breaks, exit with 2 and print that the program in the workspace continues. If the program ends (`ended`), exit with 0 and print its exit code.
5. Define `workspace.audit` (class `host`). Its handler does the audit of M2-S2 again (to find it, `bun run trace ISO-25` prints the test file adjacent to it) and returns the checks for each container. An audit that is not known gives `not known` for its checks and not `ok`.
6. `audit <workspace>` prints one row for each check with the container, the check and the result. It ends with a failure if one check is `fail`, and with not known if one is `not known` and none is `fail`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-20: attach --shell opens a new terminal and Ctrl-\ ends only the connection` | `tests/e2e/command-line.test.ts` | In a pseudo terminal, `attach --shell` runs `echo $((40+2))` and shows `42`. After 0x1C the exit code is 0, and the shell process still runs in the workspace. |
| `CLI-20: audit shows a result for each check` | same | `audit` on a running workspace lists each check with `ok` and exits with 0. |
| `CLI-20: attach restores the terminal mode` | `src/cli/commands/attach.test.ts` | After 0x1C, after a break and after the end of the program, the mode of the pseudo terminal is the one from before. |
| `CLI-20 API-2: the terminal connection offers mindhead and the token` | same | The recorded request has the two subprotocols, and its address has no token. |

**Acceptance**

```sh
bun test src/cli/commands/attach.test.ts
bun test tests/e2e/command-line.test.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 4 tests of this card; `bun run check` exits with 0.

**Done when**
- [ ] `attach` does not use `src/cli/quote.ts`. All other commands do.
- [ ] `attach` does not try the connection again and sends no byte two times.

**Out of scope.** The agent terminal of a workspace (M3-S3 makes it; `attach` then finds it).

### M3-S2-T15 Repeat a change safely and show the sprint

- Size: medium
- Depends on: M3-S2-T10, M3-S2-T11, M3-S2-T12, M3-S2-T14
- Implements: CLI-46
- Read: docs/specs/interfaces/command-line.md section 4 "Output", last two lines; docs/build/conventions.md section 8
- Files: create `src/cli/repeat.ts`; create `src/cli/repeat.test.ts`; change `src/cli/server-connection.ts`; create `scripts/dev/demo-m3-s2.ts`

**Goal.** A command that gets no answer to a change sends it again with the same operation identifier, and one script shows the sprint.

**Steps**
1. In `src/cli/repeat.ts`, export `withRepeats(client: ApiClient, clock: Clock, ids: IdSource): ApiClient`. Its `call` makes one operation identifier for a change with `newOperationId` of `src/cli/api-client.ts`. After `unknown` with the cause `connection_lost`, `no_answer` or `timeout`, send the same call again with the same identifier, at most 2 more times, after 500 ms and 2000 ms on the `Clock`.
2. If all tries give `unknown`, return `unknown` (exit code 2). A `failure` ends the tries. A `read` can also be sent again.
3. A method of the class `delivery` is sent one time only here. M3-S5 gives its rule.
4. Let `connectToServer` of `src/cli/server-connection.ts` return the client of `withRepeats`. Thus each command has it without a change.
5. Create `scripts/dev/demo-m3-s2.ts`. It uses `dist/mindhead` and a temporary `MINDHEAD_HOME`. Steps: 1 `--help`; 2 `serve` in the background and `status`; 3 `project add` with a local repository; 4 `new "x" --name demo` and `ls` until `running`; 5 a command in `attach --shell`; 6 `audit demo`; 7 `stop demo`, `start demo`, and `ls --json`; 8 `rm demo --froce` with the exit code 1.
6. At the end, the script removes the containers, volumes and networks with the label `mindhead.workspace` of its workspace, stops the server, and prints `M3-S2 DEMO PASSED`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-46: a repeated change has the same operation identifier` | `src/cli/repeat.test.ts` | `new` through the proxy of `src/testing/drop-answer-proxy.ts` that drops the first answer. The two calls have one identifier, the handler ran one time, and the exit code is 0. |
| `CLI-46: the same command again has a new identifier` | same | Two runs of `new` give two identifiers. |
| `CLI-46: three lost answers give not known` | same | The exit code is 2, and the text says that the effect is not known. |

**Acceptance**

```sh
bun test src/cli/repeat.test.ts
bun scripts/dev/demo-m3-s2.ts
bun run check
```

Expected: each test command prints `0 fail`, and its list has the 3 tests of this card; the script prints eight lines `STEP <n> OK` and `M3-S2 DEMO PASSED`; `bun run check` exits with 0.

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
