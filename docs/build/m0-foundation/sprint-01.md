# M0-S1 Repository, toolchain and checks

Milestone: M0 foundation
Sprint: M0-S1
Depends on: none
Requirements: INS 7-10; TST 1-9, 28-29, 36-37, 46
Specifications: docs/specs/product/installation.md, docs/specs/quality/testing.md
Tasks: 14
New dependencies: typescript (type check), @types/bun (types of the runtime), @biomejs/biome (lint and format)

## Goal

The empty build tree becomes a project that builds one program file and checks itself with one command.
The unit suite is isolated from the machine of the developer.
The shared types that put design rules 1, 2, 3 and 9 into the type check exist, and a rule check refuses code that goes around them.

## Prerequisites

The build tree has only `docs/specs/` and `docs/build/` (see `docs/build/README.md`, "Setup by a person").

```sh
bun --version
git --version
python3 docs/build/tools/plan.py next
```

Expected: a Bun version of 1.3.5 or newer; a git version; the line `TASK M0-S1-T01 ...`.

## Deliveries

- D1: `bun run check` runs the type check, the lint, the rule check, the unit suite and the product build, and exits 0 (M0-S1-T05, M0-S1-T11).
- D2: The type check is strict and uses the three compiler options of TST-29 (M0-S1-T02).
- D3: The unit suite runs with a temporary `MINDHEAD_HOME` and a temporary home directory, and removes them (M0-S1-T05, M0-S1-T09).
- D4: `src/shared/outcome.ts` gives the one result type, and the rule check refuses code that hides a failure (M0-S1-T06, M0-S1-T10, M0-S1-T11).
- D5: `dist/mindhead --version` prints the product version from one program file (M0-S1-T04).
- D6: The build service runs `bun run check` for each change (M0-S1-T14).
- D7: The Mindhead directories are at the paths of table 1 of Installation with the mode `0700` (M0-S1-T12).
- D8: `bun run trace <sprint>` lists the tests of each requirement of a sprint (M0-S1-T13).

## Tasks

### M0-S1-T01 Initialize the package and pin the runtime

- Size: medium
- Depends on: none
- Implements: none
- Read: docs/build/conventions.md sections 1, 2 and 3
- Files: create `package.json`; create `.bun-version`; create `.gitignore`; create `AGENTS.md`; create `bun.lock` (by the install)
- Gives:
  - `package.json`: `the package file, with "version": "0.1.0" and the scripts typecheck, lint, format, test, test:e2e, test:browser, build, trace and check`
  - `.bun-version`: `one line with the version of Bun`
  - `AGENTS.md`: `the copy of docs/build/AGENTS.md at the root`
- Uses: none

**Goal.** The build tree is a Bun package with a pinned runtime, and the session rules are at the root where each session loads them.

**Steps**
1. Run `bun --version` and write its output as the only line of `.bun-version`.
2. Create `package.json` with `"name": "mindhead"`, `"version": "0.1.0"`, `"private": true` and `"type": "module"`.
3. Add `"scripts"` with exactly these nine entries: `"typecheck": "tsc --noEmit"`, `"lint": "biome check ."`, `"format": "biome check --write ."`, `"test": "bun test src scripts"`, `"test:e2e": "bun test tests/e2e"`, `"test:browser": "bun test tests/browser"`, `"build": "bun scripts/build.ts"`, `"trace": "bun scripts/trace.ts"`.
   The ninth is `"check": "bun run typecheck && bun run lint && bun run test && bun run build"`.
4. Run `bun add --exact --dev typescript @types/bun @biomejs/biome`. The command writes `bun.lock`.
5. Create `.gitignore` with the lines `node_modules/`, `dist/` and `*.log`.
6. Copy `docs/build/AGENTS.md` to `AGENTS.md` at the root, without a change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun install --frozen-lockfile
cmp AGENTS.md docs/build/AGENTS.md && echo same
grep -c '"\^\|"~' package.json
```

Expected: the install exits with 0; `same`; the count `0` (each version is exact).

**Done when**
- [ ] `package.json` has the nine scripts of step 3 and no other script.
- [ ] `.bun-version` has one line with a version number.
- [ ] `git status --short` shows no file below `node_modules/`.

**Out of scope.** `tsconfig.json` (T02), `biome.json` (T03), the build script (T04).

**Common mistakes.** `bun run check` cannot pass before M0-S1-T05. The Acceptance of T01 to T04 does not have it: run only the commands that the card gives.

### M0-S1-T02 Add the strict type check

- Size: small
- Depends on: M0-S1-T01
- Implements: TST-28, TST-29
- Read: docs/specs/quality/testing.md section 4 "Strict type check"; docs/build/conventions.md section 2 row "Compiler options"
- Files: create `tsconfig.json`; create `src/shared/version.ts`; create `src/testing/typecheck.test.ts`; create `src/testing/fixtures/typecheck/{absent,index,fallthrough,override}.ts`
- Gives:
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string`
  - `tsconfig.json`: `the compiler options; include is src, tests and scripts`
- Uses:
  - `package.json`: `the package file, with "version": "0.1.0" and the scripts typecheck, lint, format, test, test:e2e, test:browser, build, trace and check` (M0-S1-T01)

**Goal.** `bun run typecheck` examines the source, the tests and the build tools in strict mode with the options of TST-29.

**Steps**
1. Create `tsconfig.json` with: `"strict": true`, `"noUncheckedIndexedAccess": true`, `"noFallthroughCasesInSwitch": true`, `"noImplicitOverride": true`, `"noImplicitReturns": true`, `"exactOptionalPropertyTypes": true`, `"noEmit": true`, `"module": "Preserve"`, `"moduleResolution": "bundler"`, `"target": "ESNext"`, `"jsx": "react-jsx"`, `"resolveJsonModule": true`, `"skipLibCheck": true`.
2. Add `"types": ["bun"]`. Set `"include": ["src", "tests", "scripts"]` and `"exclude": ["src/testing/fixtures", "tests/screenreader", "node_modules", "dist"]`.
3. Create `src/shared/version.ts` that imports `package.json` and exports `const PRODUCT_VERSION: string` with its `version`.
4. Create four fixture files, each with exactly one error: `absent.ts` uses a value of type `string | undefined` as a `string`; `index.ts` uses `list[0]` of a `string[]` as a `string`; `fallthrough.ts` has a `case` with a statement and no `break`; `override.ts` has a method that replaces a parent method without `override`.
5. In the test, for each fixture: write a temporary `tsconfig.json` that has `"extends"` with the absolute path of the root file and `"include"` with the one fixture, then run `bun x tsc --noEmit -p <that file>` with `Bun.spawn` and read the exit code and the output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-28: a value that can be absent fails the type check` | `src/testing/typecheck.test.ts` | The run for `absent.ts` has an exit code that is not 0 and names `absent.ts`. |
| `TST-29: an unchecked index access fails the type check` | same | The run for `index.ts` has an exit code that is not 0. |
| `TST-29: a case that falls through fails the type check` | same | The output for `fallthrough.ts` contains `TS7029`. |
| `TST-29: a method without override fails the type check` | same | The output for `override.ts` contains `TS4114`. |
| `TST-28: the tree passes the type check` | same | `bun x tsc --noEmit` at the root exits with 0. |

**Acceptance**

```sh
bun run typecheck
bun test src/testing/typecheck.test.ts
```

Expected: exit code 0; `5 pass`, `0 fail`.

**Done when**
- [ ] `tsconfig.json` has the six options of step 1 with the value `true`.
- [ ] The fixtures are excluded from the root type check and each has exactly one error.

**Common mistakes.** Do not add `// @ts-expect-error` to a fixture: the error must fail the check. Do not put the temporary `tsconfig.json` into the build tree: use `os.tmpdir()`.

### M0-S1-T03 Add the lint and the format check

- Size: small
- Depends on: M0-S1-T02
- Implements: none
- Read: docs/build/conventions.md section 2 row "Lint and format", section 4
- Files: create `biome.json`
- Gives: none
- Uses: none

**Goal.** `bun run lint` refuses a format fault, an explicit `any` and a non-null assertion in all files of the build tree.

**Steps**
1. Create `biome.json` with the formatter set to 2 spaces and line width 100, and the linter with the recommended rules.
2. Set these rules to `"error"`: `suspicious/noExplicitAny`, `style/noNonNullAssertion`, `style/noDefaultExport`.
3. Set `files.ignore` (or `files.includes` with negated patterns, as the installed Biome version needs) so that Biome skips the directories `node_modules`, `dist`, `docs` and `src/testing/fixtures`, and the lock file of Bun.
4. Run `bun run format`, then `bun run lint`. The format run can change files of earlier cards: that is permitted.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun run lint
printf 'export const x: any = 1 ;\n' > src/shared/zz-bad.ts; bun run lint; echo "exit $?"; rm src/shared/zz-bad.ts
bun run typecheck
```

Expected: the first command exits with 0; the second prints a finding for `zz-bad.ts` and `exit 1`; the type check exits with 0.

**Done when**
- [ ] `biome.json` has the three rules of step 2 as `"error"`.
- [ ] `src/shared/zz-bad.ts` does not exist.
- [ ] No file below `docs/` changed.

**Common mistakes.** Do not switch off a recommended rule to make a file pass. Correct the file.

### M0-S1-T04 Build one program file that prints its version

- Size: small
- Depends on: M0-S1-T03
- Implements: none
- Read: docs/specs/product/installation.md section 4.1; docs/specs/quality/testing.md section 4 "The build and the automatic run"
- Files: create `scripts/build.ts`; create `src/cli/main.ts`; create `scripts/build.test.ts`
- Gives:
  - `scripts/build.ts`: `bun scripts/build.ts (makes dist/mindhead from src/cli/main.ts)`
  - `src/cli/main.ts`: `the entry of the program of a person; --version and -v print PRODUCT_VERSION`
- Uses:
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)

**Goal.** `bun run build` makes the one program file `dist/mindhead`, and that file prints the product version.

**Steps**
1. Create `src/cli/main.ts`. For the single argument `--version` or `-v` it writes `PRODUCT_VERSION` and a newline to standard output and exits with 0.
2. For each other argument list it writes `mindhead: unknown command` to standard error and exits with 2. Later sprints replace this branch.
3. Create `scripts/build.ts`. It runs `bun build --compile src/cli/main.ts --outfile dist/mindhead` with `Bun.spawn`, passes the output through, and exits with the exit code of that command.
4. In the test, run `bun scripts/build.ts` one time in `beforeAll`, then start `dist/mindhead` as a real process for each case.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the build makes dist/mindhead` | `scripts/build.test.ts` | After the build, `dist/mindhead` exists and can be executed. |
| `--version and -v print the product version` | same | Each prints the `version` of `package.json` and a newline, with exit code 0 and empty standard error. |
| `an unknown argument gives exit code 2` | same | `dist/mindhead nothing` writes `mindhead: unknown command` to standard error. |

**Acceptance**

```sh
bun run build && dist/mindhead --version
bun test scripts/build.test.ts
bun run typecheck && bun run lint
```

Expected: `0.1.0`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `dist/` is not in `git status --short`.
- [ ] The version text exists in `package.json` only.

**Out of scope.** The commands and the help of `interfaces/command-line.md` (M3-S2). The window and the supervisor inside the program file (M2-S5, M4-S2).

### M0-S1-T05 Isolate the unit suite

- Size: medium
- Depends on: M0-S1-T04
- Implements: TST-1, TST-2, TST-3, TST-5, TST-6, TST-36, TST-37
- Read: docs/specs/quality/testing.md section 4 "Isolation of a test run"; docs/build/conventions.md section 6.3
- Files: create `bunfig.toml`; create `src/testing/isolation.ts`; create `src/testing/isolation.test.ts`; create `src/testing/fixtures/isolation/inner.test.ts`
- Gives:
  - `setUpIsolation` in `src/testing/isolation.ts`: `setUpIsolation(): string`
  - `tearDownIsolation` in `src/testing/isolation.ts`: `tearDownIsolation(dir: string): void`
- Uses: none

**Goal.** Each unit test file runs with temporary Mindhead directories, a temporary home directory, no personal git configuration and no engine.

**Steps**
1. Create `bunfig.toml` with `[test]` and `preload = ["./src/testing/isolation.ts"]`.
2. In `src/testing/isolation.ts`, export `setUpIsolation(): string`. It makes a new directory `mindhead-test-<random>` in `/dev/shm` if that exists and has 256 MiB free, else in `os.tmpdir()`, and returns its path.
3. `setUpIsolation` sets in `process.env`: `MINDHEAD_HOME=<dir>/mindhead`, `HOME=<dir>/home`, `XDG_RUNTIME_DIR=<dir>/runtime`, `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_CONFIG_SYSTEM=/dev/null`. It deletes `XDG_CONFIG_HOME`, `XDG_STATE_HOME` and `XDG_DATA_HOME`. It makes the three directories.
4. `setUpIsolation` makes `<dir>/bin/podman` and `<dir>/bin/docker`. Each is a shell script that appends its arguments as one line to `<dir>/engine-calls.log` and exits with 127. It puts `<dir>/bin` first in `PATH`.
5. Export `tearDownIsolation(dir: string): void`. It throws an `Error` that names the first line if `engine-calls.log` exists, then removes `<dir>` with all contents.
6. At the top level of the file, register `beforeAll` and `afterAll` from `bun:test` that call the two functions. The preload thus applies them to each test file.
7. `inner.test.ts` has one test that makes a git repository in a temporary directory, makes one commit, and writes `process.env.MINDHEAD_HOME` to the file that `ISOLATION_REPORT` names, if that variable has a value.
8. In `isolation.test.ts`, run `bun test src/testing/fixtures/isolation` as a child process with `HOME` set to a directory whose `.gitconfig` has `[commit] gpgsign = true` and `[gpg] program = /bin/false`, and with `ISOLATION_REPORT` set.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-2 TST-3: MINDHEAD_HOME is a temporary directory of this file` | `src/testing/isolation.test.ts` | `MINDHEAD_HOME` is below a `mindhead-test-` directory and exists. |
| `TST-36: the home directory is temporary` | same | `process.env.HOME` and `os.homedir()` are below the same directory. |
| `TST-37: a personal git configuration has no effect` | same | The child run of step 8 exits with 0. |
| `TST-5: the run removes its directory` | same | After the child run, the path in the report file does not exist. |
| `TST-1 TST-6: a call of an engine is recorded and fails the file` | same | `podman ps` in a child gives exit code 127, and `tearDownIsolation` of a second directory with a log line throws. |

**Acceptance**

```sh
bun test src/testing/isolation.test.ts
ls /dev/shm | grep -c mindhead-test-
bun run check
```

Expected: `5 pass`, `0 fail`; the count `0`; `bun run check` exits with 0 for the first time.

**Done when**
- [ ] `bun run check` passes. From this card on, it is the last Acceptance command of each card.
- [ ] No test file sets `MINDHEAD_HOME` or `HOME` by itself.

**Common mistakes.** Do not remove the real `podman` from `PATH`: its directory also has `git`. Put the two scripts first in `PATH`.

### M0-S1-T06 Add the result type

- Size: medium
- Depends on: M0-S1-T05
- Implements: none
- Read: docs/specs/README.md "Design rules" 1 and 2; docs/build/conventions.md sections 5.1 and 5.7
- Files: create `src/shared/outcome.ts`; create `src/shared/bug.ts`; create `src/shared/outcome.test.ts`
- Gives:
  - `Outcome` in `src/shared/outcome.ts`: `type Outcome<T, R extends string = string> // the code block of conventions.md section 5.1`
  - `UnknownCause` in `src/shared/outcome.ts`: `type UnknownCause // the eight values of conventions.md section 5.1`
  - `Found` in `src/shared/outcome.ts`: `type Found<T> = { readonly found: true; readonly item: T } | { readonly found: false }`
  - `success` in `src/shared/outcome.ts`: `success<T>(value: T): Outcome<T, never>`
  - `failure` in `src/shared/outcome.ts`: `failure<R extends string>(reason: R, message: string, externalText?: string): Outcome<never, R>`
  - `unknown` in `src/shared/outcome.ts`: `unknown(cause: UnknownCause, message: string, externalText?: string): Outcome<never, never>`
  - `found` in `src/shared/outcome.ts`: `found<T>(item: T): Found<T>`
  - `ABSENT` in `src/shared/outcome.ts`: `const ABSENT: Found<never>`
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>`
  - `Bug` in `src/shared/bug.ts`: `class Bug extends Error`
  - `assertNever` in `src/shared/bug.ts`: `assertNever(value: never): never`
- Uses: none

**Goal.** One result type with success, failure and not known exists, and no helper can turn a failure into a value.

**Steps**
1. Create `src/shared/outcome.ts` with the types `Outcome<T, R>`, `UnknownCause` and `Found<T>`, exactly as the code block of conventions.md section 5.1 gives them.
2. Export the makers `success`, `failure` and `unknown`. Each returns the matching member of `Outcome`. `failure` and `unknown` set `externalText` only if the caller gives it: the field is absent otherwise, not `undefined`.
3. Export `found`, and the constant `ABSENT` with `found: false`.
4. Export `CAUSE_TEXT` with the text of a person for each cause, in this sequence of `UnknownCause`: `Time limit`, `Cancelled command`, `No connection to the host`, `No engine program`, `No connection to the engine service`, `Answer not readable`, `Error text not known`, `No answer`.
5. Create `src/shared/bug.ts` with `class Bug extends Error` and `assertNever`, which throws `new Bug("unexpected value: " + JSON.stringify(value))`.
6. Export no other name from `outcome.ts`. There is no `map`, no `unwrap` and no default.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `each maker gives its kind` | `src/shared/outcome.test.ts` | `success(1)`, `failure("refused", "m")` and `unknown("timeout", "m")` have the kinds `success`, `failure` and `unknown`, the fields `value: 1`, `reason: "refused"`, `cause: "timeout"`, and the message `m`. |
| `the external text is kept or absent` | same | `failure("refused", "m", "x").externalText` is `x`. `"externalText" in unknown("timeout", "m")` is `false`. |
| `each cause has a text` | same | `Object.keys(CAUSE_TEXT)` has the eight values of `UnknownCause`, and `CAUSE_TEXT.bad_answer` is `Answer not readable`. |
| `a switch on kind with assertNever handles three kinds` | same | A function with `switch (r.kind)` and `default: return assertNever(r)` returns a different text for each kind. |
| `assertNever throws a Bug` | same | A call with a value forced to `never` throws an instance of `Bug`. |
| `the module exports only the makers` | same | The export names of the module at run time are exactly `success`, `failure`, `unknown`, `found`, `ABSENT`, `CAUSE_TEXT`. |

**Acceptance**

```sh
bun test src/shared/outcome.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The type text is the same as in conventions.md section 5.1.
- [ ] `src/shared/` has no import from another directory of `src/`.

**Common mistakes.** Do not add `isSuccess`, `unwrapOr` or `map` "for convenience". The caller must write the three cases.

### M0-S1-T07 Add the types for secrets and for text from outside

- Size: small
- Depends on: M0-S1-T06
- Implements: none
- Read: docs/specs/README.md "Design rules" 3 and 9; docs/build/conventions.md sections 5.2 and 5.3
- Files: create `src/shared/secret.ts`; create `src/shared/secret.test.ts`; create `src/shared/outside-text.ts`; create `src/shared/outside-text.test.ts`
- Gives:
  - `Secret` in `src/shared/secret.ts`: `class Secret { reveal(): string; equals(other: Secret): boolean }`
  - `parseSecret` in `src/shared/secret.ts`: `parseSecret(text: string | undefined | null): Outcome<Secret, "empty">`
  - `OutsideSource` in `src/shared/outside-text.ts`: `type OutsideSource = "agent" | "repository" | "skill" | "web_page" | "service"`
  - `OutsideText` in `src/shared/outside-text.ts`: `class OutsideText { readonly raw: string; readonly source: OutsideSource }`
  - `outsideText` in `src/shared/outside-text.ts`: `outsideText(raw: string, source: OutsideSource): OutsideText`
  - `stripControlCharacters` in `src/shared/outside-text.ts`: `stripControlCharacters(text: OutsideText): string`
- Uses: none

**Goal.** A secret and a text from outside have their own types, so that the compiler refuses an empty secret as access and outside text as a command.

**Steps**
1. In `secret.ts`, export `class Secret` with a private field for the text and a private constructor.
2. Export `parseSecret(text: string | undefined | null): Outcome<Secret, "empty">`. It returns `failure("empty", "The secret text is empty.")` for `undefined`, `null` and a text of length 0, and `success` for each other text. It does not trim.
3. Give `Secret` the methods `reveal(): string`, `equals(other: Secret): boolean` with `timingSafeEqual` of `node:crypto` on buffers of equal length (unequal lengths give `false`), `toString()` that returns `"[secret]"` and `toJSON()` that returns `"[secret]"`.
4. In `outside-text.ts`, export `type OutsideSource = "agent" | "repository" | "skill" | "web_page" | "service"` and `class OutsideText` with a private constructor and the fields `raw: string` and `source: OutsideSource`.
5. Export `outsideText(raw: string, source: OutsideSource): OutsideText` and `stripControlCharacters(text: OutsideText): string`, which removes each character below U+0020 except newline and tab, and U+007F.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `an empty or absent text is not a secret` | `src/shared/secret.test.ts` | `parseSecret("")`, `parseSecret(undefined)` and `parseSecret(null)` give `failure` with the reason `empty`. |
| `a secret does not show its text` | same | String concatenation, a template string and `JSON.stringify({ s })` contain `[secret]` and not the text. |
| `equals compares the text` | same | Equal texts give `true`; different texts and different lengths give `false`. |
| `outside text keeps its source` | `src/shared/outside-text.test.ts` | `outsideText("x", "agent")` has `raw` `x` and `source` `agent`. |
| `stripControlCharacters removes escape sequences` | same | A text with U+001B, U+0007 and U+007F comes back without them, with newline and tab kept. |

**Acceptance**

```sh
bun test src/shared/secret.test.ts src/shared/outside-text.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `new Secret("x")` and `new OutsideText("x", "agent")` outside their files are compile errors.
- [ ] No function returns the text of a `Secret` except `reveal`.

**Out of scope.** The marks that a reader adds around outside text. Each specification gives its own mark (for example DLV-36 to DLV-40 in M3-S5).

### M0-S1-T08 Add the clock and the identifier source

- Size: small
- Depends on: M0-S1-T06
- Implements: none
- Read: docs/build/conventions.md section 5.5
- Files: create `src/shared/clock.ts`; create `src/shared/id-source.ts`; create `src/testing/test-clock.ts`; create `src/testing/test-clock.test.ts`; create `src/shared/id-source.test.ts`
- Gives:
  - `Clock` in `src/shared/clock.ts`: `interface Clock { now(): number; after(ms: number, run: () => void): () => void }`
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock`
  - `IdSource` in `src/shared/id-source.ts`: `interface IdSource { randomId(length: number): string; randomBytes(count: number): Uint8Array }`
  - `systemIdSource` in `src/shared/id-source.ts`: `const systemIdSource: IdSource`
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }`
  - `SequenceIdSource` in `src/testing/test-clock.ts`: `class SequenceIdSource implements IdSource`
- Uses: none

**Goal.** Code gets the time and random identifiers from objects that a test can replace, so that no test sleeps.

**Steps**
1. In `clock.ts`, export `interface Clock` with `now(): number` (milliseconds since 1970) and `after(ms: number, run: () => void): () => void`, which returns a function that cancels the timer.
2. Export `systemClock: Clock`, which uses `Date.now` and `setTimeout`.
3. In `id-source.ts`, export `interface IdSource` with `randomId(length: number): string` (characters `a-z` and `0-9`) and `randomBytes(count: number): Uint8Array`.
4. Export `systemIdSource: IdSource`, which uses `crypto.getRandomValues`. Map bytes to the 36 characters without a bias: drop each byte of 252 or more.
5. In `src/testing/test-clock.ts`, export `class TestClock implements Clock` with a start time in the constructor and `advance(ms: number): void`, which moves the time and runs each due timer in the sequence of its due time.
6. In the same file, export `class SequenceIdSource implements IdSource`, which returns `aaaaaa`, `aaaaab`, ... of the requested length and bytes that count up from 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `advance runs due timers in sequence` | `src/testing/test-clock.test.ts` | Timers at 30, 10 and 20 ms run as 10, 20, 30 after `advance(30)`, and `now()` grew by 30. |
| `a cancelled timer does not run` | same | A timer whose cancel function ran does not run after `advance`. |
| `the sequence source repeats for a new instance` | same | Two new instances give the same first three identifiers. |
| `randomId has the length and the characters` | `src/shared/id-source.test.ts` | 1000 identifiers of length 12 match `^[a-z0-9]{12}$` and are all different. |

**Acceptance**

```sh
bun test src/testing/test-clock.test.ts src/shared/id-source.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `Date.now` and `setTimeout` are in `src/shared/clock.ts` only, and `crypto.getRandomValues` is in `src/shared/id-source.ts` only.
- [ ] No test of this task waits for real time.

### M0-S1-T09 Add the test helpers for processes, git and sockets

- Size: medium
- Depends on: M0-S1-T06
- Implements: TST-4, TST-7, TST-8, TST-9
- Read: docs/specs/quality/testing.md section 4 "Real components and stand-ins"; docs/build/conventions.md section 6.2
- Files: create `src/testing/run-program.ts`; create `src/testing/git-repository.ts`; create `src/testing/free-port.ts`; create `src/testing/test-configuration.ts`; create `src/testing/helpers.test.ts`
- Gives:
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>`
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>`
  - `listenOnFreePort` in `src/testing/free-port.ts`: `listenOnFreePort(): Promise<{ port: number; close(): Promise<void> }>`
  - `isPublicAddress` in `src/testing/free-port.ts`: `isPublicAddress(url: string): boolean`
  - `testConfiguration` in `src/testing/test-configuration.ts`: `const testConfiguration: { modelCatalog: "off"; defaultSkillRepos: false; build: { registry: string } }`
- Uses: none

**Goal.** Later tests start real processes, real git repositories and real sockets through three helpers, and the test configuration has no public address.

**Steps**
1. In `run-program.ts`, export `runProgram`. It starts `argv` with `Bun.spawn`, writes `stdin` if it is given, and reads the two outputs as text.
2. `runProgram` gives `success` when the process ends (also with an exit code that is not 0), `failure("not_found", "The program <name> does not exist.")` when the program does not exist, and `unknown("timeout", "<name> did not end in <timeoutMs> ms.")` after `timeoutMs` (default 30000), after it ends the process.
3. In `git-repository.ts`, export `makeGitRepository`. It makes a directory below `os.tmpdir()`, runs `git init -b main`, sets `user.name` and `user.email` in the repository, writes the files and makes one commit.
4. In `free-port.ts`, export `listenOnFreePort` with `Bun.listen` on `127.0.0.1` and port 0, and `isPublicAddress`, which is `false` only for the hosts `127.0.0.1`, `::1` and `localhost`.
5. In `test-configuration.ts`, export `const testConfiguration` with `modelCatalog: "off"`, `defaultSkillRepos: false` and `build: { registry: "http://127.0.0.1:9/" }`. These are the setting names of table 2 of `docs/specs/controller/projects.md`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-7: runProgram starts a real process` | `src/testing/helpers.test.ts` | `runProgram(["sh", "-c", "echo out; echo err >&2; exit 3"])` gives `success` with exit code 3, `out` and `err`. |
| `TST-7: runProgram gives failure and unknown` | same | An absent program gives `failure` `not_found`. `sleep 5` with `timeoutMs: 100` gives `unknown` `timeout`. |
| `TST-8: makeGitRepository makes a real repository` | same | `git -C <path> log --format=%H` prints the `head`, and `git status --porcelain` is empty. |
| `TST-9: listenOnFreePort opens a real socket` | same | `Bun.connect` to the port succeeds, and fails after `close()`. |
| `TST-4: the test configuration has no public address` | same | `isPublicAddress(testConfiguration.build.registry)` is `false`, `testConfiguration.modelCatalog` is `off`, and `isPublicAddress("https://example.com/")` is `true`. |

**Acceptance**

```sh
bun test src/testing/helpers.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `runProgram` has a test for each of `success`, `failure` and `unknown`.
- [ ] The git repositories of the tests are below the temporary directory of the run.

**Common mistakes.** The timeout test uses a real 100 ms limit of a child process. This is the one permitted wait: the clock of a child process cannot be set.

### M0-S1-T10 Add the rule check for text patterns

- Size: medium
- Depends on: M0-S1-T06
- Implements: none
- Read: docs/build/conventions.md section 5.6, rules R1, R2, R3, R6 and R8
- Files: create `scripts/check-rules.ts`; create `scripts/check-rules.test.ts`; change `package.json` (script `lint`)
- Gives:
  - `Finding` in `scripts/check-rules.ts`: `type Finding = { path: string; line: number; rule: string; message: string }`
  - `checkSource` in `scripts/check-rules.ts`: `checkSource(path: string, text: string): Finding[]`
- Uses: none

**Goal.** `bun run lint` refuses the code forms that hide a failure, switch off a check or skip a test.

**Steps**
1. In `scripts/check-rules.ts`, export the type `Finding` and the function `checkSource`. The function is pure: `path` says which rules apply, `text` is the content.
2. R1: a `catch` whose block has only white space or comments.
3. R2: the texts `as any`, `@ts-ignore` and `@ts-expect-error`, in files below `src/`, `tests/` and `scripts/`.
4. R3: `.skip(`, `.only(`, `.todo(`, `test.if(` and `describe.if(` in a file whose name ends in `.test.ts` or `.test.tsx`, except below `src/testing/`.
5. R6: the identifiers `unwrapOr`, `valueOr` and `orElse`. R8: `export default`, and `console.` in files below `src/` except `src/cli/`, `src/agentcmd/` and test files.
6. Do not report a match inside `scripts/check-rules.ts`, `scripts/check-rules.test.ts` or `src/testing/fixtures/`.
7. Add a main part behind `if (import.meta.main)`: read each `.ts` and `.tsx` file below `src`, `tests` and `scripts`, print each finding as `<path>:<line>: <rule> <message>`, print `<n> findings`, and exit with 1 if `n` is above 0.
8. Change the script `lint` in `package.json` to `biome check . && bun scripts/check-rules.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `R1 refuses an empty catch` | `scripts/check-rules.test.ts` | `try { f() } catch {}` and a catch with only a comment give one R1 finding with the correct line. A catch with a `return` gives none. |
| `R2 refuses a switched-off type check` | same | Each of the three texts gives one R2 finding. |
| `R3 refuses a skipped test` | same | `test.skip(` in `src/a.test.ts` gives R3. The same text in `src/a.ts` gives none. |
| `R6 and R8 refuse their names` | same | `unwrapOr(` gives R6. `export default` gives R8. `console.log` in `src/controller/a.ts` gives R8, in `src/cli/a.ts` none. |
| `the tree has no finding` | same | `bun scripts/check-rules.ts` exits with 0 and prints `0 findings`. |

**Acceptance**

```sh
bun test scripts/check-rules.test.ts
bun run lint
bun run check
```

Expected: `5 pass`, `0 fail`; `0 findings`; exit code 0.

**Done when**
- [ ] `checkSource` reads no file and is tested with text only.
- [ ] `bun run lint` runs the rule check.

**Out of scope.** R4, R5, R7 and R9 (M0-S1-T11).

**Common mistakes.** The test file contains the forbidden texts as test data. Build them from parts (`"test." + "skip("`) or rely on step 6, not on a change of the rule.

### M0-S1-T11 Add the rule check for imports, switches, time and the context file

- Size: medium
- Depends on: M0-S1-T10, M0-S1-T08
- Implements: none
- Read: docs/build/conventions.md section 3 (import table) and section 5.6, rules R4, R5, R7 and R9
- Files: change `scripts/check-rules.ts`; change `scripts/check-rules.test.ts`
- Gives:
  - `checkContextFile` in `scripts/check-rules.ts`: `checkContextFile(root: string): Finding[]`
- Uses:
  - `Finding` in `scripts/check-rules.ts`: `type Finding = { path: string; line: number; rule: string; message: string }` (M0-S1-T10)
  - `checkSource` in `scripts/check-rules.ts`: `checkSource(path: string, text: string): Finding[]` (M0-S1-T10)
  - `AGENTS.md`: `the copy of docs/build/AGENTS.md at the root` (M0-S1-T01)

**Goal.** The rule check refuses an import across a component border, a `switch` on a result without `assertNever`, a direct use of time or random values, and a changed context file.

**Steps**
1. R4: for each `import ... from "<relative path>"`, resolve the path against the file. Find the component of the file and of the target: the first directory below `src/`. Refuse the import if the table of conventions.md section 3 does not permit it. Files below `src/testing/`, `tests/` and `scripts/`, and test files, can import all.
2. R5: for each `switch (` whose expression ends in `.kind)`, find the end of its block by a count of braces. Refuse it if the block does not contain `assertNever(`.
3. R7: refuse `Date.now`, `new Date(`, `Math.random` and `crypto.randomUUID` in files below `src/`, except `src/shared/clock.ts`, `src/shared/id-source.ts`, `src/testing/` and test files.
4. R9: export `checkContextFile`. It gives one finding if `AGENTS.md` and `docs/build/AGENTS.md` differ or one is absent. The main part calls it with the current directory.
5. Add the four rules to `checkSource` (R4, R5, R7) and to the main part (R9).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `R4 refuses an import across a border` | `scripts/check-rules.test.ts` | `src/shared/a.ts` that imports `../controller/b` gives R4. `src/window/a.ts` that imports `../server/b` gives R4. `src/server/a.ts` that imports `../controller/b` gives none. |
| `R4 permits all imports in a test file` | same | `src/shared/a.test.ts` that imports `../testing/test-clock` gives none. |
| `R5 refuses a switch on kind without assertNever` | same | A switch with three cases and no default gives R5. The same with `default: return assertNever(r)` gives none. |
| `R7 refuses a direct use of time` | same | `Date.now()` in `src/controller/a.ts` gives R7, in `src/shared/clock.ts` none. |
| `R9 refuses a changed context file` | same | In a temporary root, two equal files give no finding and two different files give one. |

**Acceptance**

```sh
bun test scripts/check-rules.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0 with `0 findings`.

**Done when**
- [ ] The import table in the code has the same rows as conventions.md section 3.
- [ ] `scripts/check-rules.ts` has the nine rules R1 to R9, with R2 as section 5.6 gives it.

**Common mistakes.** Do not parse TypeScript with a new dependency. Line patterns and a count of braces are enough here.

### M0-S1-T12 Find and make the Mindhead directories

- Size: medium
- Depends on: M0-S1-T06
- Implements: INS-7, INS-8, INS-9, INS-10
- Read: docs/specs/product/installation.md section 4.2 with table 1
- Files: create `src/controller/installation/directories.ts`; create `src/controller/installation/directories.test.ts`
- Gives:
  - `MindheadDirectories` in `src/controller/installation/directories.ts`: `type MindheadDirectories = { config: string; state: string; data: string; controlSockets: string }`
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories`
  - `makeDirectories` in `src/controller/installation/directories.ts`: `makeDirectories(dirs: MindheadDirectories): Promise<Outcome<MindheadDirectories, "not_a_directory" | "no_permission">>`
  - `pathInside` in `src/controller/installation/directories.ts`: `pathInside(base: string, ...parts: string[]): Outcome<string, "outside">`
- Uses: none

**Goal.** One module gives the paths of the Mindhead directories and makes them with the mode `0700`. Each later file path of the controller comes from it.

**Steps**
1. Export the type `MindheadDirectories`.
2. Export `resolveDirectories`. The function is pure.
3. If `env.MINDHEAD_HOME` has a value, `config`, `state` and `data` are `config`, `state` and `data` below that path (INS-8).
4. Else use table 1 (INS-9): `$XDG_CONFIG_HOME/mindhead` or `<homeDir>/.config/mindhead`; `$XDG_STATE_HOME/mindhead` or `<homeDir>/.local/state/mindhead`; `$XDG_DATA_HOME/mindhead` or `<homeDir>/.local/share/mindhead`. An empty variable counts as absent.
5. `controlSockets` is `$XDG_RUNTIME_DIR/mindhead`, or `<tmpDir>/mindhead-<userId>` if the variable is absent or empty. `MINDHEAD_HOME` does not change it.
6. Export `makeDirectories`. It makes each of the four directories and each absent parent, and sets the mode `0700` on each directory that it makes (INS-7). A path that exists and is not a directory gives `failure("not_a_directory", "<path> is not a directory.")`. A refusal of the system (`EACCES`, `EPERM`) gives `failure("no_permission", "No permission to make <path>.")`.
7. Export `pathInside`. It joins and normalizes, and gives `failure("outside", "The path is outside <base>.")` if the result is not below `base` (INS-10).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-8: MINDHEAD_HOME holds the three directories` | `src/controller/installation/directories.test.ts` | With `MINDHEAD_HOME=/x`, the paths are `/x/config`, `/x/state`, `/x/data`, also when the `XDG` variables have values. |
| `INS-9: the XDG variables give the paths of table 1` | same | With the three variables set, each path is `<variable>/mindhead`. With them cleared or empty, each path is the default below `homeDir`. |
| `INS-7: each directory that is made has the mode 0700` | same | After `makeDirectories` in a temporary directory, `stat` gives `0700` for the four directories and for a parent that it made. |
| `INS-7: a file in the place of a directory is a failure` | same | A file at the `state` path gives `failure` `not_a_directory`, and nothing is deleted. |
| `INS-10: pathInside refuses a path outside its base` | same | `pathInside("/a", "b", "c")` gives `/a/b/c`. `pathInside("/a", "..", "b")` and `pathInside("/a", "/etc/x")` give `failure` `outside`. |

**Acceptance**

```sh
bun test src/controller/installation/directories.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `resolveDirectories` reads no environment and no file by itself: all inputs are parameters.
- [ ] The directory names `config`, `state`, `data` and the text `mindhead` are in this module only.

**Out of scope.** The files in the directories (M0-S2 to M0-S4). The report of the engine programs at the first start, INS-11 to INS-13 (M1-S2).

**Common mistakes.** Do not change the mode of a directory that existed before. Do not make `MINDHEAD_HOME` itself wider than `0700` when you make it.

### M0-S1-T13 Add the requirement trace tool

- Size: medium
- Depends on: M0-S1-T09
- Implements: none
- Read: docs/build/templates/sprint.md (the header field `Requirements`, the tables `Carried` and `Not by test`); docs/build/conventions.md section 4 row "Test name"
- Files: create `scripts/trace.ts`; create `scripts/trace.test.ts`
- Gives:
  - `scripts/trace.ts`: `bun run trace <sprint | three capital letters | identifier> (the last line is: <n> requirements without a test)`
- Uses: none

**Goal.** `bun run trace <sprint or prefix or identifier>` lists the tests of each requirement and fails if a requirement has none.

**Steps**
1. Export `parseRequirements(text: string): string[]`. `"ISO 1-3, 40; DAT 20"` gives `ISO-1`, `ISO-2`, `ISO-3`, `ISO-40`, `DAT-20`. `"none"` gives an empty list.
2. Export `findTests(root: string): Map<string, string[]>`. It reads each `.test.ts` and `.test.tsx` file below `src`, `tests` and `scripts`, except `src/testing/fixtures`. For each `test(` or `it(` whose name starts with identifiers and a colon (`"ENG-12 ENG-13: ..."`), it adds `<path>:<line>` to each identifier.
3. Export `sprintFile(sprint: string): string`. `M2-S1` gives `docs/build/m2-workspace/sprint-01.md`, and `M6-S8b` gives `docs/build/m6-release/sprint-08b.md`. The directories are `m0-foundation`, `m1-hosts`, `m2-workspace`, `m3-agent`, `m4-window`, `m5-orchestration`, `m6-release`.
4. Export `sprintRequirements(root: string, sprint: string): { wanted: string[]; excused: Map<string, string> }`. `wanted` comes from the header line `Requirements:` of the sprint file. `excused` has each identifier in the first column of the tables below `## Carried` and `## Not by test`, with the value `carried` or `not by test`.
5. The main part takes one argument. A sprint identifier uses step 4. Three capital letters (`THR`) mean each requirement with that prefix in `docs/specs/` (lines that start with `- **THR-<n>**`). One identifier (`THR-7`) means that requirement.
6. Print one line for each requirement: `<identifier>  <n> tests  <first place>`, or `<identifier>  carried`, or `<identifier>  not by test`, or `<identifier>  NO TEST`. An excused requirement with tests shows the tests.
7. Print `<n> requirements without a test` as the last line, and exit with 1 if `n` is above 0.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `parseRequirements reads the short form` | `scripts/trace.test.ts` | The example of step 1 gives its five identifiers. `"DAT 20"` gives `DAT-20`. `"none"` gives `[]`. |
| `sprintFile gives the path of a sprint` | same | `M2-S1` gives `docs/build/m2-workspace/sprint-01.md`, and `M6-S8b` gives `docs/build/m6-release/sprint-08b.md`. |
| `findTests reads test names` | same | In a temporary root with one test file, a name with two identifiers is found for both, and a name without identifiers for none. |
| `a sprint with a carried row passes` | same | A temporary sprint file with `Requirements: ISO 1-2`, a test for ISO-1 and a Carried row for ISO-2 gives exit code 0 and the last line `0 requirements without a test`. |
| `a requirement without a test fails` | same | The same without the Carried row gives exit code 1 and a line `ISO-2  NO TEST`. |

**Acceptance**

```sh
bun test scripts/trace.test.ts
bun run trace TST-7
bun run check
```

Expected: `5 pass`, `0 fail`; a line `TST-7  2 tests  src/testing/helpers.test.ts:<line>` and `0 requirements without a test`; exit code 0.

**Done when**
- [ ] The tool reads the plan files and changes no file.
- [ ] The main part runs the real tree; the tests use temporary roots.

### M0-S1-T14 Add the automatic run and the demonstration

- Size: small
- Depends on: M0-S1-T11, M0-S1-T12, M0-S1-T13
- Implements: TST-46
- Read: docs/specs/quality/testing.md section 4 "The build and the automatic run" with table 1; docs/build/conventions.md sections 8 and 9
- Files: create `.github/workflows/check.yml`; create `scripts/workflows.test.ts`; create `scripts/dev/demo-m0-s1.ts`
- Gives:
  - `scripts/workflows.test.ts`: `bun test scripts/workflows.test.ts`
- Uses:
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `makeDirectories` in `src/controller/installation/directories.ts`: `makeDirectories(dirs: MindheadDirectories): Promise<Outcome<MindheadDirectories, "not_a_directory" | "no_permission">>` (M0-S1-T12)
  - `checkSource` in `scripts/check-rules.ts`: `checkSource(path: string, text: string): Finding[]` (M0-S1-T10)
  - `package.json`: `the package file, with "version": "0.1.0" and the scripts typecheck, lint, format, test, test:e2e, test:browser, build, trace and check` (M0-S1-T01)
  - `.bun-version`: `one line with the version of Bun` (M0-S1-T01)

**Goal.** The build service runs `bun run check` for each change, and one script shows the deliveries of the sprint.

**Steps**
1. Create `.github/workflows/check.yml` with the name `check`, the triggers `push` and `pull_request` without a branch filter, and one job on `ubuntu-24.04`.
2. The job has these steps: check out the repository; install Bun with the version of `.bun-version`; `bun install --frozen-lockfile`; `bun run check`.
3. In `scripts/workflows.test.ts`, read the workflow file and `package.json` as text.
4. Create `scripts/dev/demo-m0-s1.ts`. Step 1 runs `bun run check`. Step 2 runs `dist/mindhead --version`. Step 3 calls `resolveDirectories` and `makeDirectories` for a temporary `MINDHEAD_HOME` and prints the four paths with their modes. Step 4 calls `checkSource("src/controller/x.ts", "try { f() } catch {}")` and prints the finding. Step 5 runs `bun run trace M0-S1`.
5. The script prints `STEP <n> OK: <text>` after each step and `M0-S1 DEMO PASSED` as the last line. It exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-46: the check workflow starts for each change and runs the check` | `scripts/workflows.test.ts` | The file has the triggers `push` and `pull_request`, no `branches` filter, and a step with `bun run check`. |
| `TST-46: the check has the type check, the unit suite and the product build` | same | The script `check` of `package.json` contains `typecheck`, `test` and `build`. |

**Acceptance**

```sh
bun test scripts/workflows.test.ts
bun scripts/dev/demo-m0-s1.ts
bun run check
```

Expected: `2 pass`, `0 fail`; five lines `STEP <n> OK` and the last line `M0-S1 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The workflow file has no command other than the install and `bun run check`.
- [ ] The demonstration leaves no directory behind.

**Out of scope.** The end-to-end workflow (M1-S1) and the release workflow (M6-S9).

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| TST-4 | The settings schema of Projects accepts `testConfiguration`, with the same names for the model catalog, the default skill repositories and the package registry. | M1-S5 |
| INS-10 | Record each file write of the controller during the end-to-end suite and show that each path is in a location of table 1 or came from a command. | M6-S8b |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| TST-46 | A person pushes a change with a type error to the build service and sees that the run `check` fails. The unit test of M0-S1-T14 shows only the contents of the workflow file. |

## Sprint check

```sh
bun install --frozen-lockfile
bun run check
bun run trace M0-S1
ls /dev/shm | grep -c mindhead-test- || true
```

Expected: each of the first three commands exits with 0; the trace prints `0 requirements without a test`; the last command prints `0`.

## Demonstration

```sh
bun scripts/dev/demo-m0-s1.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows `0.1.0`. Step 3 shows four paths with the mode `0700`. Step 4 shows one finding with `R1`. The last line is `M0-S1 DEMO PASSED`.
