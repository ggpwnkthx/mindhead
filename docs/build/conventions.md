# Conventions

This file decides the technology that the specifications leave open.
A sprint file and a task card must obey it. They do not decide these subjects again.
Each decision has one line of reason.
To change a decision, a person edits this file first. A task card never does.
`docs/build/names.md` has the one path and the one name of each thing that cards of three or more later sprints use. It is a part of these conventions.
`docs/build/spec-gaps.md` lists what the plan had to add because the specifications lack it.

## 1. The build tree

The plan builds a new implementation in an empty source tree.

- The build tree is a new git repository, or a new branch without other files.
- The build tree contains `docs/specs/` and `docs/build/` unchanged, and nothing else, before M0-S1-T01.
- All paths in the plan are relative to the root of the build tree.
- The only sources of a task are the specifications, this plan and the files that earlier tasks made.
  Reason: each behavior then has one origin that a person can examine.

## 2. Stack

| Subject | Decision | Reason |
| --- | --- | --- |
| Language | TypeScript, strict, for all components and tools | Section "Strict type check" of `quality/testing.md` gives it. One language for six components. |
| Runtime | Bun, one exact version in `.bun-version` | TST-30 pins Bun in the images. Bun compiles one program file for each platform (INS section 4.1). |
| Package manager | `bun install` with `bun.lock`, each dependency with an exact version (`bun add --exact`) | Design rule 14 and INS section 4.1 need the same packages on each machine. |
| Compiler options | `strict`, `noUncheckedIndexedAccess`, `noFallthroughCasesInSwitch`, `noImplicitOverride`, `noImplicitReturns`, `exactOptionalPropertyTypes` | TST-28 and TST-29 give the first four. The last two make a missed result a compile error. |
| Lint and format | Biome, one `biome.json`, default rules, 2 spaces, line width 100 | One program and one file. No plug-ins to configure. |
| Test runner | `bun test` for all test kinds | No second tool. The same `test` and `expect` in each test file. |
| Checked data | `zod` schemas for each value that comes from a file, a host, a workspace, a client or a service | Design rules 9 and 12: text from outside is data, and one bad record stays small. |
| Store | SQLite through `bun:sqlite`, one file, write-ahead log, `synchronous=FULL` | No dependency. Transactions and durable writes are in the database (STO-1 to STO-11). |
| Engine | The `podman` or `docker` program in a child process | TRN-1 forbids the network interface of the engine. |
| Remote host | The `ssh` program in a child process | TRN-3. No SSH library to audit. |
| Git | The `git` program in a child process, with a clean environment | TST-8 wants real repositories. A library behaves differently from `git`. |
| Server | `Bun.serve` for HTTP and WebSocket | No dependency. One process for the controller and the server (section "Server access" of `controller/components.md`). |
| Command line | `node:util` `parseArgs` and one file for each command | No dependency. The command table of `interfaces/command-line.md` maps to files. |
| Window | React with function components and hooks, bundled by `bun build` | The best-known library for a browser interface. The build puts the window into the program file. |
| Window state | One store module with `useSyncExternalStore`. No state library, no router library | CLS wants one client store that a test can replace by an object. Page addresses are one table (NAV-39 to NAV-43). |
| Window styles | Plain CSS files with custom properties. No CSS framework | ACC gives exact contrast and size values. Plain CSS shows them directly. |
| Terminal in the window | `@xterm/xterm` | The standard terminal for a browser. |
| Terminal in the supervisor | The pseudo terminal support of `Bun.spawn`, and `@xterm/headless` with `@xterm/addon-serialize` for the present screen | The supervisor must give the present screen to a new client (CMP section 4). No native module. |
| File view | CodeMirror 6 | The window shows files and lets a person make small changes (PRD section 4.6). |
| Chat text | A hand-written renderer for the forms of table 3 of `window/chat.md`. No Markdown library | CHT-44: all other forms show as characters. A library accepts more forms. |
| Page model for unit tests | `happy-dom` with `@testing-library/react` | TST section "Real components and stand-ins": elements and events, no layout. |
| Browser tests | `puppeteer-core` against an installed Chromium | It uses the debug protocol and downloads no browser (section "Browser tests" of `quality/testing.md`). |
| Accessibility checks | `axe-core` in the browser tests | It gives rule identifiers that a test can assert (ACC tests). |
| Screen reader suite | `@guidepup/guidepup` with `@guidepup/playwright`, in the separate package `tests/screenreader/` with its own `package.json` | TST-23: the type check and the unit suite must not need its packages. |
| Automatic run | GitHub Actions workflows in `.github/workflows/` | TST-24 and TST-26 name GitHub. |
| Images | `Containerfile` files in `images/`, built on the host through standard input | TRN-6, and section "Downloads of the image builds" of `quality/testing.md`. |
| Archives | The ustar form, written and read by `src/shared/tar.ts`. The reader refuses a member with an absolute path, with `..`, with a link type or above its size limit | No `tar` program on the controller machine, and no library. A backup from outside is data (design rule 9). |
| Backup encryption | The package `age-encryption` 0.4.0, with a passphrase | A known format that a person can open with the `age` program. It runs on Bun. |
| Serial devices | `ioctl` and `fcntl` of the C library through `bun:ffi`, in the one file `src/controller/devices/serial-calls.ts`. The test device is a pseudo terminal pair | No native module to build. One file to audit. |
| Release signature | `cosign sign-blob` over `SHA256SUMS` with the identity of the build service, at a pinned version. `gh release create` publishes | INS-36 to INS-42 need a signature that a person examines with one command (`cosign verify-blob`). |

A sprint can add a dependency only if this table names it, or if the header field `New dependencies` of the sprint file names it with its reason.
Prefer a function of Bun or of the standard library to a new dependency.

## 3. Layout of the build tree

```text
AGENTS.md            copy of docs/build/AGENTS.md (the check compares them)
package.json  bun.lock  .bun-version  tsconfig.json  biome.json  bunfig.toml
src/shared/          types and pure functions that more than one component uses. No file access, no process, no network.
src/controller/      the controller: one directory for each specification that it implements
src/supervisor/      the program in the main container
src/server/          the HTTP and WebSocket interface
src/window/          the window (browser code)
src/cli/             the `mindhead` command of a person, and the entry point of the program file
src/agentcmd/        the `mindhead` command of an agent in a workspace
src/container/       main.ts only: the entry of the one program for containers (section 10.3)
src/testing/         helpers for tests: isolation, stand-ins, the scripted harness, the end-to-end target
images/              image definitions and seccomp profiles
tests/e2e/           end-to-end tests (need an engine)
tests/browser/       browser tests (need a Chromium browser)
tests/perf/          performance tests
tests/screenreader/  screen reader suite (separate package)
scripts/             build.ts, check-rules.ts, trace.ts, demo/, dev/, e2e/
.github/workflows/   the automatic run
docs/specs/  docs/build/
docs/status.md       the status page (M6-S8 writes it with scripts/status-page.ts)
docs/release/        checklist.md, real-model-test.md, git-host-test.md, records/<version>/ (the release records)
docs/accessibility/  examinations.md and the records of the examinations
CHANGES.md           the change list of each release
```

A directory below `src/controller/` or `src/window/` has the file name of its specification without `.md`:
`src/controller/store/`, `src/controller/engine-results/`, `src/controller/lifecycle/`, `src/window/chat/`.
Reason: a card names a specification, and the reader finds the code without a search.
Two directories have the name of their subject, because their rules are in a specification with a different name:
`src/controller/settings/` (the settings files of `controller/projects.md`) and `src/controller/server-interface/` (the controller side of `interfaces/server-interface.md`).

Import rules. `bun run lint` refuses each other import.

| Directory | Can import from |
| --- | --- |
| `src/shared/` | nothing else in `src/` |
| `src/controller/` | `src/shared/` |
| `src/server/` | `src/shared/`, `src/controller/` |
| `src/cli/` | `src/shared/`, `src/server/`, `src/controller/` |
| `src/supervisor/`, `src/agentcmd/` | `src/shared/` |
| `src/container/` | `src/shared/`, `src/supervisor/`, `src/agentcmd/` |
| `src/window/` | `src/shared/` |
| `src/testing/`, `tests/`, `scripts/` | all |

Reason: design rule 7. The supervisor and the window run on other machines and must not get controller code.

## 4. Naming

| Thing | Form | Example |
| --- | --- | --- |
| File and directory | lower case with hyphens | `host-command.ts` |
| Unit test file | adjacent to its source, `.test.ts` or `.test.tsx` | `host-command.test.ts` |
| End-to-end, browser and performance test file | `tests/<kind>/<subject>.test.ts` | `tests/e2e/audit.test.ts` |
| Type, React component | `PascalCase` | `WorkspaceRecord` |
| Function, variable | `camelCase`, a verb first for a function | `readContainerList` |
| Constant value of a specification | `UPPER_SNAKE_CASE` with the unit in the name, and the requirement in a comment | `WRITE_TIME_LIMIT_MS // STO-28` |
| Test name | the requirement identifiers, a colon, then what the test asserts | `"ENG-12 ENG-13: a list that fails is unknown"` |
| Words in code | the technical names of `docs/specs/glossary.md` | `gate`, `mirror`, `supervisor`, not `proxy`, `cache`, `daemon` |
| Commit message | `<task-id>: <card title>` | `M2-S1-T03: Start the supervisor place under tini without new privileges` |
| Record kind in `src/shared/records/<group>.ts` | `<kind>Kind` with the type `<Kind>Record` | `hostKind: RecordKind<HostRecord>` |
| Schema and type of a row of table 16 of `interfaces/server-interface.md`, in `src/shared/api/types.ts` | `<row>Schema` and `<Row>` | `workspaceSchema`, `Workspace` |
| Definition of a server method in `src/shared/api/<group>.ts` | the method name in `camelCase` | `hostAdd = defineMethod({ name: "host.add", ... })` |
| Handlers of the server methods of one specification, in `src/controller/<specification>/calls.ts` | `<subject>Handlers(controller)` | `hostHandlers(controller): Map<string, Handler>` |
| Commands of one group, in `src/cli/commands/<group>.ts` | `<GROUP>_COMMANDS` | `HOST_COMMANDS: CommandSpec[]` |

Use named exports only. Use no `default` export and no barrel file (`index.ts` that only exports again).
Reason: one name for one thing, and a text search finds each use.

## 5. Results and errors

These patterns put design rules 1, 2 and 3 of `docs/specs/README.md` into the type check.
M0-S1 makes the files. Each later task uses them and does not make a second form.

### 5.1 One result type

`src/shared/outcome.ts`:

```ts
export type Outcome<T, R extends string = string> =
  | { readonly kind: "success"; readonly value: T }
  | { readonly kind: "failure"; readonly reason: R; readonly message: string; readonly externalText?: string }
  | { readonly kind: "unknown"; readonly cause: UnknownCause; readonly message: string; readonly externalText?: string };

export type UnknownCause =
  | "timeout"               // Time limit
  | "interrupted"           // Cancelled command
  | "connection_lost"       // No connection to the host
  | "no_engine_program"     // No engine program
  | "no_engine_service"     // No connection to the engine service
  | "bad_answer"            // Answer not readable
  | "error_text_not_known"  // Error text not known
  | "no_answer";            // a supervisor, a service or a process that is not an engine gave no answer

export type Found<T> = { readonly found: true; readonly item: T } | { readonly found: false };
```

The first seven causes are the rows of table 1 of `docs/specs/hosts/engine-results.md`, in its sequence (ENG-8).
`externalText` is the text of the engine or of the remote program, as it came (ENG-7). `message` is the text of Mindhead for a person.
There is no second result type for hosts: not `HostOutcome`, not `HostCause`.

- `success`: the operation ran and the answer is a fact.
- `failure`: the remote side answered and refused. `reason` is a fixed word that code can compare. `message` is for a person.
- `unknown`: there is no answer that the code can trust. This is the "not known" of the specifications.

Rules:

1. Each function that uses a host, an engine, a container, a supervisor, a git remote, a service or a child process returns `Promise<Outcome<...>>`. It does not throw.
2. "Absent" is a fact. It is `success` with `Found<T>` and `found: false`, and only when the remote side said that the object is absent (ENG-9 to ENG-11).
   A failed or unknown read never becomes `found: false`, `[]`, `null`, `0`, `"stopped"` or `false`.
3. The caller handles the three kinds with `switch (r.kind)` and `default: return assertNever(r)`.
   No helper turns `failure` or `unknown` into a default value. Names such as `unwrapOr`, `valueOr` or `orElse` are forbidden.
4. A function without a remote object that can fail (a parse, a local file) also returns `Outcome` and uses only `success` and `failure`.
5. `throw` is only for a fault in the program. Use `throw new Bug("...")` from `src/shared/bug.ts`.
   A `catch` block is permitted at these places only: the edge of a child process or socket call, where it returns `failure` or `unknown`; and the top handler of a request, a timer or a process, where it logs the error and keeps the process alive (design rule 12).
6. An empty `catch` block is forbidden. A `catch` block that returns a `success` is forbidden.

### 5.2 Fail closed

- `src/shared/secret.ts` has the type `Secret`. Only `parseSecret(text)` makes one, and it gives `failure` for an empty or absent text. A function that needs a token or a key takes `Secret`, not `string`.
- A security check returns `Outcome<true, DenyReason>`. The caller continues only on `success`. `failure` and `unknown` both refuse.
- The compare of two secrets uses `timingSafeEqual`.
- `Secret` has no `toString` that gives its text, and `JSON.stringify` of it gives `"[secret]"`. Thus a secret cannot go to a log by accident.

### 5.3 Text from outside

`src/shared/outside-text.ts` has the type `OutsideText` for text from an agent, a repository, a skill, a web page or a service (design rule 9).
Only `outsideText(raw, source)` makes one. A function that builds a command, a prompt or a path takes `string`, so `OutsideText` does not compile there.
`renderOutside(text)` removes the control characters and adds the mark that the specification of the reader gives.

### 5.4 Store first, and operations that can be done again

An operation that changes a remote object uses `runOperation` of `src/controller/store/` (M0-S2 makes it):
it writes the intention with an operation identifier, does the action, then writes the `Outcome`.
After a restart, the controller reads the open intentions and continues or reports them (design rules 5 and 6).
A function that changes state takes an operation identifier and has no second effect for a repeat.

### 5.5 Time and random values

Code gets the time from a `Clock` and identifiers from an `IdSource` (both in `src/shared/`), which the caller passes in.
No code outside `src/shared/clock.ts` and `src/shared/id-source.ts` calls `Date.now`, `new Date()`, `setTimeout` for a time limit, `Math.random` or `crypto.randomUUID`.
Reason: the verification procedures use a clock that the test can set. Tests must not sleep.

### 5.6 The rule check

`scripts/check-rules.ts` runs in `bun run lint`. It reads the source text and refuses:

| Rule | It refuses |
| --- | --- |
| R1 | an empty `catch` block |
| R2 | `as any`, `@ts-ignore`, `@ts-expect-error`. Biome refuses `any` as a type and the non-null `!`. |
| R3 | `.skip(`, `.only(`, `.todo(`, `test.if(` and `describe.if(` in a test file, except in `src/testing/` |
| R4 | an import that the table of section 3 does not permit |
| R5 | `switch (` on a `.kind` without `assertNever` in its `default` |
| R6 | the forbidden helper names of rule 3 of section 5.1 |
| R7 | the calls of section 5.5 outside their two files |
| R8 | `default` exports, and `console.` outside `src/cli/`, `src/agentcmd/`, `scripts/` and tests |
| R9 | `AGENTS.md` at the root that differs from `docs/build/AGENTS.md` |

A task never changes `scripts/check-rules.ts` to make its code pass, unless the card says so.

### 5.7 Names that each card can use

M0-S1 makes these names. A card uses them without an entry in its line `Uses`.

| Name | File | Signature |
| --- | --- | --- |
| `Outcome`, `UnknownCause`, `Found` | `src/shared/outcome.ts` | the code block of section 5.1 |
| `success` | `src/shared/outcome.ts` | `success<T>(value: T): Outcome<T, never>` |
| `failure` | `src/shared/outcome.ts` | `failure<R extends string>(reason: R, message: string, externalText?: string): Outcome<never, R>` |
| `unknown` | `src/shared/outcome.ts` | `unknown(cause: UnknownCause, message: string, externalText?: string): Outcome<never, never>` |
| `found`, `ABSENT` | `src/shared/outcome.ts` | `found<T>(item: T): Found<T>`, `const ABSENT: Found<never>` |
| `Bug`, `assertNever` | `src/shared/bug.ts` | `class Bug extends Error`, `assertNever(value: never): never` |
| `Secret`, `parseSecret` | `src/shared/secret.ts` | `class Secret { reveal(): string; equals(other: Secret): boolean }`, `parseSecret(text: string \| undefined \| null): Outcome<Secret, "empty">` |
| `OutsideText`, `OutsideSource`, `outsideText` | `src/shared/outside-text.ts` | `class OutsideText { readonly raw: string; readonly source: OutsideSource }`, `outsideText(raw: string, source: OutsideSource): OutsideText` |
| `Clock` | `src/shared/clock.ts` | `interface Clock { now(): number; after(ms: number, run: () => void): () => void }` |
| `IdSource` | `src/shared/id-source.ts` | `interface IdSource { randomId(length: number): string; randomBytes(count: number): Uint8Array }` |

## 6. Tests

### 6.1 The kinds and their commands

| Kind | Location | Command | Needs |
| --- | --- | --- | --- |
| Unit | `src/**/*.test.ts(x)` | `bun run test` | nothing outside the build tree, no engine (TST-1) |
| End-to-end | `tests/e2e/` | `bun run test:e2e` | an engine on each test target |
| Browser | `tests/browser/` | `bun run test:browser` | a Chromium browser |
| Performance | `tests/perf/` | `bun run test:perf` | an engine |
| Screen reader | `tests/screenreader/` | `bun run test:screenreader` | a screen reader, see M6-S9 |

`bun run check` runs the type check, the lint with the rule check, the unit suite and the product build. It must pass before each commit.
One file: `bun test <path>`. One test: `bun test <path> -t "<start of the test name>"`.

### 6.2 Rules for each test

- The name starts with the identifiers of the requirements that the test shows (section 4). `bun run trace` uses this.
- A test follows the verification text of its requirement in section 6 of the specification: the conditions, the action, the result.
- For an operation on a remote object, there is one test for each of success, failure and unknown.
- A test uses the real thing where it is cheap: processes, git repositories, sockets, the store on disk (TST-7 to TST-9).
- A test uses a stand-in from `src/testing/` where the real thing is slow, public or costs money. It never contacts a public server.
- A test does not sleep. It sets the test clock or waits for an event with a time limit.
  Exception: a test that measures real time. These are the tests below `tests/perf/`, and a unit test of a time limit of a child process (the clock of a child cannot be set).
  Such a test says so in a comment at its wait, and uses `systemClock`. `MINDHEAD_PERF_SHORT=1` makes each performance test take one twentieth of its samples (a minimum of 3) and mark its record `complete: false`.
- A test leaves nothing: no file outside its temporary directory, no process, no container.
- Never delete a test, weaken an assertion or raise a time limit to make a test pass. Correct the code, or write a question.

### 6.3 Isolation of the unit suite

`bunfig.toml` loads `src/testing/isolation.ts` before each test file (TST-2). It sets, for the test process and its children:
`MINDHEAD_HOME` and `HOME` to new temporary directories (in `/dev/shm` if it has space, and removed after the run),
`GIT_CONFIG_GLOBAL` and `GIT_CONFIG_SYSTEM` to `/dev/null`,
and `PATH` entries that hide `podman` and `docker` for a server in a separate process (TST-6).
The default test configuration has no address of a public server (TST-4).

### 6.4 How end-to-end tests get an engine

- `MINDHEAD_E2E_HOSTS` is a list with commas. Each entry is a test target: `<engine>@local` or `<engine>@ssh://<user>@<host>[:<port>]`. The engines are `podman` and `docker`.
- `bun run test:e2e` uses `podman@local` if the variable is empty.
- A test file calls `forEachTarget("<subject>", (target) => { ... })` from `src/testing/e2e-target.ts`. It runs the tests of the file one time for each target (TST-10).
- `target` gives a controller on a temporary `MINDHEAD_HOME` with its own controller identifier, and `target.cleanup()` removes each engine object of that controller.
- If a test target does not answer, the run fails with the name of the target. An end-to-end test never skips itself because an engine is absent.
  Reason: design rule 1. A skipped test reads as a pass.
- The first engine is rootless Podman on the local machine. Up to M3-S12, each end-to-end test must pass on `podman@local` only.
- The SSH test target (M3-S13): `sh scripts/e2e/sshd-start.sh` starts an `sshd` without privileges on `127.0.0.1:2222` with a temporary host key and a temporary client key, and prints the entry for `MINDHEAD_E2E_HOSTS`. `sh scripts/e2e/sshd-stop.sh` ends it. The remote host is thus the same machine, reached through SSH.
- The Docker test target (M3-S14) is `docker@local`. A person installs Docker 27.1 or newer and lets the build user run `docker`.
- Image builds take minutes. The end-to-end suite builds the images one time for each target and reuses them by their content names.

### 6.5 Stand-ins and test helpers

Each stand-in is a small real server or program in `src/testing/`, with its own unit test. Each has one file name. No card makes a second one for the same thing.
The column "Made in" names the one card that creates the file. Each other card says `change`. `docs/build/names.md` has the exported names.

| File below `src/testing/` | Stands for, or does | Made in |
| --- | --- | --- |
| `test-clock.ts` | `TestClock` and `SequenceIdSource`: a clock that a test sets, and identifiers in a fixed sequence | M0-S1-T08 |
| `run-program.ts`, `git-repository.ts`, `free-port.ts`, `test-configuration.ts` | a real process, a real git repository, a real socket, and the configuration without a public address | M0-S1-T09 |
| `fake-engine/` (`main.ts`, `fake-engine.ts`, `texts.ts`) | an engine program (`podman` or `docker`) that answers, refuses, hangs or prints damaged output, by rules, and keeps a log of its calls. For unit tests of the three results | M1-S1-T05 |
| `e2e-target.ts` | the test targets of `MINDHEAD_E2E_HOSTS` (section 6.4) | M1-S1-T12 |
| `download-server.ts`, `certificates.ts` | an HTTP or HTTPS file server with modes, which also serves packages of the npm type; a test certificate authority | M1-S3-T06 |
| `container-registry.ts` | a container registry, built on the download server | M1-S3-T07 |
| `git-server.ts` | a git server over HTTP. M3-S9-T04 adds authentication, push and its modes to the same file | M1-S5-T02 |
| `recording-engine.ts` | an engine object in the process that records each call and gives a set answer. For unit tests of the code that builds engine commands | M2-S1-T01 |
| `workspace-target.ts` | a real main container on a test target, with options removed or added | M2-S1-T02 |
| `engine-reports.ts` | a correct inspect report of the engine, as a fixture for the audit | M2-S2-T01 |
| `test-destination.ts` | a destination that stands for a public server, on a local network of the test | M2-S3-T01 |
| `test-supervisor.ts`, `test-supervisor-main.ts` | a scripted end of the link. It takes the place of the supervisor program and gives set answers, also a wrong protocol version, a late answer and a damaged frame | M2-S5-T04 |
| `linked-workspace.ts` | a real workspace with an open link | M2-S6-T02 |
| `test-agent.sh` | the agent program until M3-S3: a shell file that writes its arguments to a log and accepts `--continue`. There is no `test-agent.ts` | M2-S7-T01 |
| `lifecycle-bench.ts` | a store, the fake engine, the test supervisor and a test clock for the lifecycle tests, and a controller in a child process | M2-S7-T01 |
| `recording-target.ts` | the controller behind the server: it records each call and gives a set answer | M3-S1-T03 |
| `run-cli.ts` | the `mindhead` command in a real process | M3-S2-T01 |
| `scripted-harness/` | a harness with its model. See section 7 | M3-S3-T02 |
| `scripted-workspace.ts` | a real workspace with the scripted harness | M3-S3-T03 |
| `registry-server.ts` | a package registry of the npm type with the metadata of a package, built on the download server | M3-S6-T02 |
| `account-server.ts` | the sign-in and renewal service of a model service | M3-S7-T04 |
| `git-host-server.ts` | a git host: the git server and the interface of the git host of the first complete case | M3-S10-T01 |
| `run-with-answer.ts` | runs a program in a pseudo terminal and types answers to its questions | M3-S11-T12 |
| `fake-ssh.ts` | an `ssh` program with a rule file and a log | M3-S13-T02 |
| `test-server.ts` | a real server on the fake engine, for server tests and browser tests | M4-S1-T01 |
| `browser.ts`, `browser-target.ts` | the browser of a browser test, and a page of it on a test server | M4-S2-T02 |
| `page.tsx` | the page model for unit tests of the window | M4-S2-T03 |
| `stand-in-server.ts` | the server for unit tests of the window: an object in the process that sends states and answers calls. A browser test uses `test-server.ts` | M4-S2-T04 |
| `agent-bench.ts` | a store, a clock and real ends of the link for tests of the agent command | M5-S1-T01 |
| `provider-server.ts` | the usage and model interface of a model service, and the model catalog | M5-S6-T01 |
| `serial-pair.ts` | a serial device, as a pseudo terminal pair | M6-S2-T01 |
| `reference-workload/` (`values.ts`, `start.ts`) | the workload of the Performance tables. It uses the fake engine, the test supervisor and the fake ssh. It has no engine, supervisor or ssh stand-in of its own | M6-S6-T02 |
| `attack.ts`, `changing-resolver.ts` | an attack with its control case; a resolver that changes its answer | M6-S7-T01, M6-S7-T02d |

One stand-in is product code, because it must run in a container: `src/supervisor/test-provider/main.ts` (M3-S6-T08), the word `test-provider` of the program for containers.
It answers as a model service for the harness tests of a harness version. No workspace of a person starts it.

### 6.6 Browser tests

`src/testing/browser.ts` starts the browser of `MINDHEAD_E2E_BROWSER`, or looks for `chromium`, `chromium-browser` and `google-chrome` (TST-43).
Without a browser it prints a message and skips, or fails if `MINDHEAD_E2E_REQUIRE_BROWSER` is `1` (TST-20, TST-21). This is the only permitted skip.
A browser test starts a real server on a temporary `MINDHEAD_HOME` and a free port: `describeBrowser` and `BrowserTarget.open` of `src/testing/browser.ts` and `src/testing/browser-target.ts`, on `startTestServer`.
A test that needs a fixed state or fixed answers gives `BrowserTarget.open` a state source and a `RecordingTarget`. There is no second server stand-in for browser tests.

### 6.7 Public servers

No unit test, no browser test and no performance test contacts a public server. Three kinds of work do, and each is apart:

| Work | Public servers | How it is apart |
| --- | --- | --- |
| Image builds in `bun run test:e2e` and in the demonstrations | The container registry of the default operating system image (`docker.io`, by digest), the package server of that system, and `registry.npmjs.org` for the pinned packages of an image definition | Only the image definitions in `images/` name them, with a pinned version and an integrity check (TST-30, TST-31). An end-to-end test contacts no other public server. The automatic run `e2e.yml` permits these. |
| The cards of the real harness (M3-S6-T01, M3-S6-T13, M3-S6-T14, M3-S7-T01) and the measurement of the skill assessment (M5-S9-T11) | `registry.npmjs.org`, `docker.io/library/node`, and for the measurement a paid model service | A program below `scripts/dev/` that a session or a person starts by hand. It is in no suite and in no workflow of each change. |
| Release work (M6-S9) and the search for new pins (`scripts/images/newest-pins.ts`) | Registries, the git host, the signature service | A program below `scripts/release/` or `scripts/images/`, started by a person or by `release.yml`. |

Each program of the second and third kind calls `requirePublicAccess` of `src/testing/public-access.ts` first (M1-S3-T02 makes it).
It stops with exit code 1 and the line `Set MINDHEAD_ALLOW_PUBLIC=1 to contact <host>.` if the variable is not `1`. `check.yml` and `e2e.yml` never set the variable. `release.yml` sets it.
A card whose Acceptance needs such a program says so in its line `Read` and sets the variable in the command.

## 7. The scripted harness

The scripted harness takes the place of a harness and its model in tests and demonstrations (section "The scripted harness" of `quality/testing.md`).

- It is the program `src/testing/scripted-harness/main.ts`, built to one file, and a harness definition with the identifier `scripted` that only the test configuration adds.
- It reads the task prompt from its last argument after `--` (the definition has `prompt: { via: "arg" }`).
- It reads each later prompt from its terminal, in raw mode, at the input field `scripted> `. A bracketed paste goes into the field, and the next `Enter` (0x0D) sends it. Typed lines end at an empty line. `Ctrl-C` stops the present prompt.
- For each line of a prompt that starts with `$ `, it runs the rest of the line with `sh -c` in `/workspace` and prints the output.
- A line that does not start with `$ ` is printed and has no effect.
- After the commands of prompt number `n` it prints the marker line `MINDHEAD-SCRIPTED-DONE <n>`. The first prompt has the number 1.
- At the start and the end of each prompt it runs `mindhead hook` with the turn events `ready`, `turn-start`, `turn-end`, `prompt-open` and `prompt-answer`, in the form that the definition `scripted` declares. Thus the agent status works as for a real harness.
- It appends each prompt and each output to the conversation record `/home/agent/.scripted/record.jsonl`, or below `SCRIPTED_HOME`. With `--continue` it reads the record and continues the count, and exits with 1 if there is no record.
- It contacts no service, with one exception: the mode `--answer` (M5-S9-T01) sends one question to the provider stand-in at `SCRIPTED_PROVIDER`.

The lines with `$ !` are directives. No card adds a directive that this table does not have.

| Directive or option | Effect | Made in |
| --- | --- | --- |
| `$ !ask <text>` | prints the harness prompt `? <text> [y/n]`, reads one key, prints `answer: <key>` | M3-S3-T02 |
| `$ !exit <code>` | ends the harness with that exit code | M3-S3-T02 |
| `$ !fail <limited\|signed-out\|failed> <text>` | sends the event `turn-error` with that kind | M3-S4-T11 |
| `$ !helper` | sends `helper-start` and `helper-end` | M3-S4-T11 |
| `$ !usage <percent> <minutes>` | writes usage figures as the harness of the first complete case does | M5-S6-T06 |
| `$ !refuse [<minutes>]`, `$ !retry-ok` | a refusal of the provider with its end time; the end of the refusal | M5-S6-T06 |
| `--continue` | continues the conversation record | M3-S3-T02 |
| `--version` | prints the version of its package | M3-S4-T11 |
| `--model <name>` | uses that model name; the name `refused` prints `model refused` and exits with 1 | M5-S7-T06 |
| `--answer --model <name>` | answers one question through `POST <SCRIPTED_PROVIDER>/answer` | M5-S9-T01 |
| `SCRIPTED_HOME`, `SCRIPTED_UPDATE=off`, `SCRIPTED_KEY`, `SCRIPTED_TOKEN`, `SCRIPTED_PROVIDER` | the environment of the harness: its directory, no self-update mark, a secret, an account token, the provider address | M3-S3-T02, M3-S7, M5-S9-T01 |

A test thus decides exactly what an agent does, also hostile actions. It shows nothing about a real model.

## 8. Demonstrations and developer scripts

- Each milestone has one exit demonstration: `scripts/demo/m<n>.ts` or `scripts/demo/m<n>.sh`. `roadmap.md` gives its steps. The last sprint of the milestone completes it.
- A demonstration uses a temporary `MINDHEAD_HOME`, prints `STEP <n> OK: <text>` for each step, and prints `M<n> DEMO PASSED` as its last line. It exits with 1 at the first step that fails.
- Each sprint has one demonstration script: `scripts/dev/demo-<sprint in lower case>.ts`, for example `scripts/dev/demo-m2-s1.ts`. It has the same output form, with `<sprint> DEMO PASSED` as its last line.
- Before the command line exists (M3-S2), a demonstration calls the controller functions.
  From M3-S2 on, a demonstration uses the `mindhead` command.
- The product has no hidden command for demonstrations.

## 9. The automatic run

| Workflow file | Starts | Does |
| --- | --- | --- |
| `.github/workflows/check.yml` | each change | `bun run check` (TST-46). M6-S6-T07 adds the second job `perf`: `MINDHEAD_PERF_SHORT=1 bun run test:perf` |
| `.github/workflows/e2e.yml` | each change to the main branch, and by hand | `bun run test:e2e` and `bun run test:browser` with `MINDHEAD_E2E_REQUIRE_BROWSER=1` (TST-52, TST-58) |
| `.github/workflows/release.yml` | by hand, before a release | all suites on each supported target, then the program files, `SHA256SUMS` and its signature (M6-S9-T05) |
| `.github/workflows/screenreader.yml` | by hand, and from `release.yml` | the screen reader suite of `tests/screenreader/` (M6-S9-T08) |

A workflow file uses only the `bun run` commands of `package.json`. It contains no logic of its own.
Reason: a person can run each check on a local machine with the same command.
Only `release.yml` sets `MINDHEAD_ALLOW_PUBLIC=1` (section 6.7).

## 10. Decisions for more than one milestone

### 10.1 The executor and the product harness

The plan never names the tool or the model that executes it, or their makers. Write "the executor".
The harness that the product runs for the first complete case, and the services that the product talks to, are facts of the product, and a card can name them.
A literal value of such a product (a file path, a field name of its conversation record, a tool name, an option) comes only from its public documentation,
or from the facts file `src/controller/harnesses/claude-facts.json`, which M3-S6-T01 reads from the installed package with its version (`scripts/dev/read-claude-facts.sh`).
No card writes such a value from memory. A card that needs one reads it from the facts file, or from a real record that a card of the real harness saved as a fixture.

### 10.2 The ownership record and the machine identifier

- The ownership record of a workspace is in a fourth volume `mindhead-<workspace id>-owner`. Only the helper container writes it. The main container has it read-only at `/mindhead/owner`. The file is `/mindhead/owner/owner.json`.
  M2-S1 makes the name, the creation and the mount (`workspaceNames(id).ownerVolume`). M2-S9-T01 makes the record.
- The machine identifier is the SHA-256, as 64 hexadecimal digits, of the machine value and then a random 128-bit value that the file `machine-random` of the state directory keeps.
  The machine value is the contents of `/etc/machine-id`. If that file is absent or empty, it is the environment variable `MINDHEAD_MACHINE_VALUE` (32 hexadecimal digits).
  The build container, the automatic run and the tests set the variable. With neither, the start of the controller fails and names the file and the variable.
  The machine value is never stored, printed, logged or sent. M2-S9-T02b makes `src/controller/installation/machine-id.ts`. There is no second form.

### 10.3 The program for containers

The helper image and the workspace image have one Mindhead program: `dist/mindhead-container`, at `/opt/mindhead/bin/mindhead`, with the link `/usr/local/bin/mindhead` in the workspace image.
It is the program of the supervisor and also the `mindhead` command of an agent. Its entry is `src/container/main.ts`, which only selects by its first argument:
the words of `SUPERVISOR_WORDS` (`gate`, `gate-check`, `supervisor`, `connect`, `test-provider`, `record`) go to `runSupervisorProgram` of `src/supervisor/main.ts`,
each other word goes to `runAgentProgram` of `src/agentcmd/main.ts`. Thus `src/supervisor/` and `src/agentcmd/` do not import each other.
There is no `dist/mindhead-agent`. `scripts/build.ts` makes `dist/mindhead` (entry `src/cli/main.ts`) and `dist/mindhead-container`, and the image build gets the second as a build input.

### 10.4 The command line of the message queue

`mindhead queue` has no option `--revision`: the command catalog of `interfaces/command-line.md` has none.
A command with a position reads `queue.list` immediately before, takes the entry at that position, and sends its identifier with the revision that it read.
A position that this list does not have is refused by the CLI, and a revision that is not the present one is refused by the server (CLI-23).

### 10.5 Additions to the specifications

A card never changes `docs/specs/`. Where a card must add something that the specifications lack (a field, a message, a method, a limit value, a setting, a default),
the card keeps it, with the words "addition to the specification" in the step, and `docs/build/spec-gaps.md` has one row for it.
A writer, or a person whose answer to a question makes one more, adds the row.

### 10.6 The source is the reference during the build

A card was written before the source existed. Its lines `Uses` say what the plan expected an earlier card to export.
During the build, the file in the build tree is correct where it differs from a card: `python3 docs/build/tools/plan.py verify <task>` compares the two.
The executor uses what the file exports. It never makes a name that an earlier card must give and that is absent: that is a question.
Before the first card of each sprint except M0-S1, a preparation session corrects the cards of the sprint to the source (`docs/build/prompts/prepare-sprint.md`).
An entry of `Uses` that it took from the source ends with `(<card>, source)`. No other session of the executor changes a sprint file.
