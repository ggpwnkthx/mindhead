# Conventions

This file decides the technology that the specifications leave open.
A sprint file and a task card must obey it. They do not decide these subjects again.
Each decision has one line of reason.
To change a decision, a person edits this file first. A task card never does.

## 1. The build tree

The plan builds a new implementation in an empty source tree.

- The build tree is a new git repository, or a new branch from which a person removed all source code.
- The build tree contains `docs/specs/` and `docs/build/` unchanged, and nothing else, before M0-S1-T01.
- All paths in the plan are relative to the root of the build tree.
- No task reads, copies or refers to an older implementation of Mindhead.
  Reason: the specifications are complete without source code, and old code would bring its faults.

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
src/testing/         helpers for tests: isolation, stand-ins, the scripted harness, the end-to-end target
images/              image definitions and seccomp profiles
tests/e2e/           end-to-end tests (need an engine)
tests/browser/       browser tests (need a Chromium browser)
tests/perf/          performance tests
tests/screenreader/  screen reader suite (separate package)
scripts/             build.ts, check-rules.ts, trace.ts, demo/, dev/, e2e/
.github/workflows/   the automatic run
docs/specs/  docs/build/
```

A directory below `src/controller/` or `src/window/` has the file name of its specification without `.md`:
`src/controller/store/`, `src/controller/engine-results/`, `src/controller/lifecycle/`, `src/window/chat/`.
Reason: a card names a specification, and the reader finds the code without a search.

Import rules. `bun run lint` refuses each other import.

| Directory | Can import from |
| --- | --- |
| `src/shared/` | nothing else in `src/` |
| `src/controller/` | `src/shared/` |
| `src/server/` | `src/shared/`, `src/controller/` |
| `src/cli/` | `src/shared/`, `src/server/`, `src/controller/` |
| `src/supervisor/`, `src/agentcmd/` | `src/shared/` |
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
| Commit message | `<task-id>: <card title>` | `M2-S1-T03: Create the main container` |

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
  | { readonly kind: "failure"; readonly reason: R; readonly message: string }
  | { readonly kind: "unknown"; readonly cause: UnknownCause; readonly message: string };

export type UnknownCause = "timeout" | "no_answer" | "connection_lost" | "bad_answer" | "interrupted";

export type Found<T> = { readonly found: true; readonly item: T } | { readonly found: false };
```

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

### 6.5 Stand-ins

Each stand-in is a small real server or program in `src/testing/`, with its own unit test.

| Stand-in | Stands for | First sprint |
| --- | --- | --- |
| `fake-engine` | an engine program that answers, refuses, hangs or prints damaged output, selected by its arguments file. For unit tests of the three results. | M1-S1 |
| `scripted-harness` | a harness with its model. See section 7. | M3-S3 |
| `registry-server` | a package registry of the npm type with one harness package | M3-S6 |
| `account-server` | the sign-in and renewal service of a model service | M3-S7 |
| `git-host-server` | a public git service with one repository and one token | M3-S10 |
| `provider-server` | the usage and model interface of a model service, and the model catalog | M5-S6 |
| `serial-pair` | a serial device, as a pseudo terminal pair | M6-S2 |

### 6.6 Browser tests

`src/testing/browser.ts` starts the browser of `MINDHEAD_E2E_BROWSER`, or looks for `chromium`, `chromium-browser` and `google-chrome` (TST-43).
Without a browser it prints a message and skips, or fails if `MINDHEAD_E2E_REQUIRE_BROWSER` is `1` (TST-20, TST-21). This is the only permitted skip.
A browser test starts a real server on a temporary `MINDHEAD_HOME` and a free port.

## 7. The scripted harness

The scripted harness takes the place of a harness and its model in tests and demonstrations (section "The scripted harness" of `quality/testing.md`).

- It is the program `src/testing/scripted-harness/main.ts`, built to one file, and a harness definition with the identifier `scripted` that only the test configuration adds.
- It reads the task prompt from its argument and each later prompt from its terminal input, up to an empty line.
- For each line of a prompt that starts with `$ `, it runs the rest of the line with `sh -c` in `/workspace` and prints the output.
- A line that does not start with `$ ` is printed and has no effect.
- After the commands of prompt number `n` it prints the marker line `MINDHEAD-SCRIPTED-DONE <n>`. The first prompt has the number 1.
- At the start and the end of each prompt it writes the turn events to its structured source, in the form that the definition `scripted` declares. Thus the agent status works as for a real harness.
- It appends each prompt and each output to a conversation record in the home volume. With `--continue` it reads the record and continues the count.
- The line `$ !ask <text>` makes it print a harness prompt with `<text>` and wait for an answer, so that tests can show a harness that asks a question.
- It contacts no service.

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
| `.github/workflows/check.yml` | each change | `bun run check` (TST-46) |
| `.github/workflows/e2e.yml` | each change to the main branch, and by hand | `bun run test:e2e` and `bun run test:browser` with `MINDHEAD_E2E_REQUIRE_BROWSER=1` (TST-52, TST-58) |
| `.github/workflows/release.yml` | by hand, before a release | all suites on each supported target, then the program files (M6-S9) |

A workflow file uses only the `bun run` commands of `package.json`. It contains no logic of its own.
Reason: a person can run each check on a local machine with the same command.
