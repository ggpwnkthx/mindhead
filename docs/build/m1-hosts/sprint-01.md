# M1-S1 Engine commands and results

Milestone: M1 hosts
Sprint: M1-S1
Depends on: M0-S4
Requirements: ENG 1-20, 32-36; TRN 1-2, 4, 6-7, 22-25, 50, 61; TST 10, 39-42, 52, 58
Specifications: docs/specs/hosts/engine-results.md, docs/specs/hosts/transport.md, docs/specs/quality/testing.md
Tasks: 14
New dependencies: none

## Goal

The controller runs a program on the local machine with limits and gives exactly one of three results.
On top of this, it reads, lists, makes, stops and removes engine objects, and never takes a lost answer for an absent object.
The end-to-end suite runs on real rootless Podman, on a person's machine and on the build service.

## Prerequisites

M0-S4 is done. The machine has rootless Podman.

```sh
bun run check
bun scripts/demo/m0.ts
podman version --format '{{.Client.Version}}'
podman info --format '{{.Host.Security.Rootless}} {{.Host.ServiceIsRemote}}'
```

Expected: exit code 0; the last line `M0 DEMO PASSED`; a version of 4.9 or newer; `true false`.

## Deliveries

- D1: `runHostCommand` runs a program on the local host with the time and output limits of TRN-22 to TRN-25, TRN-50 and TRN-61 (M1-S1-T01, M1-S1-T02, M1-S1-T03).
- D2: Each engine operation returns success, failure or not known; an absent object is a success with the value absent only when the engine said so, ENG-1 to ENG-11 (M1-S1-T06, M1-S1-T07, M1-S1-T08, M1-S1-T10).
- D3: A list of containers that could not be read is not known, never empty, ENG-12 to ENG-15 (M1-S1-T09).
- D4: `bun run test:e2e` runs the end-to-end suite on each test target of `MINDHEAD_E2E_HOSTS` with isolated directories, TST-10 and TST-39 to TST-42 (M1-S1-T12).
- D5: The build service runs the end-to-end suite for each change to the main branch, TST-52 and TST-58 (M1-S1-T14).
- D6: A change with an unknown result is followed by a read of the object, not by a second change, ENG-16 to ENG-20 (M1-S1-T10, M1-S1-T11).
- D7: The engine gets a build context and a seccomp profile through standard input, and no file of Mindhead is on the host outside the engine, TRN-2 and TRN-6 (M1-S1-T13).

## Tasks

### M1-S1-T01 Run a program and give one of three results

- Size: medium
- Depends on: none
- Implements: TRN-4
- Secondary: ENG-34
- Read: docs/specs/hosts/engine-results.md section 4 "The three results" with table 1; docs/specs/hosts/transport.md section 4 "The route to a host"
- Files: create `src/controller/transport/host-command.ts`; create `src/controller/transport/host-command.test.ts`
- Gives:
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = { kind: "local"; env?: Readonly<Record<string, string>> }`
  - `HostCommand` in `src/controller/transport/host-command.ts`: `type HostCommand = { argv: readonly string[]; stdin?: Uint8Array; timeLimitMs: number | null }`
  - `CommandOutput` in `src/controller/transport/host-command.ts`: `type CommandOutput = { exitCode: number; stdout: Uint8Array; stderr: string }`
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>`
- Uses:
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** One function starts a program on the local machine and gives its exit code and its output, or a result that is not known with its cause.

**Steps**
1. In `host-command.ts`, export the three types of `Gives`. `timeLimitMs: null` is no time limit.
2. Export `runHostCommand`. It starts `argv` with `Bun.spawn` and no shell. The environment is `process.env`, then `LC_ALL=C`, then `route.env`.
3. If `stdin` is there, write it and close the input. Else the process gets no input.
4. Read the two output streams to their end. Give `success` when the process ends, with each exit code. `stderr` is the decoded text of the standard error output.
5. If the start fails with the code `ENOENT` or `EACCES`, give `unknown("no_engine_program", CAUSE_TEXT.no_engine_program, <text of the error>)`. Each `unknown` of this sprint has the text of `CAUSE_TEXT` for its cause as its message.
6. The parameter `clock` is not used before M1-S1-T02.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-4: a command for the local host starts directly on this machine` | `src/controller/transport/host-command.test.ts` | `["sh", "-c", "echo out; echo err >&2; exit 3"]` gives `success` with exit code 3, `out` and `err`. `sh -c 'echo $PPID'` prints the process identifier of the test: no program is between them. |
| `ENG-34: a program that is absent gives not known` | same | `["/absent/podman", "version"]` gives `unknown` with the cause `no_engine_program` and the message `No engine program`. |
| `TRN-4: the input goes to the program unchanged` | same | `["cat"]` with 1 MiB of random bytes as `stdin` gives the same bytes in `stdout`. |

**Acceptance**

```sh
bun test src/controller/transport/host-command.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `runHostCommand` has no `throw` and no default exit code.
- [ ] No other file of `src/controller/` calls `Bun.spawn` for a host.

**Out of scope.** The limits (M1-S1-T02, M1-S1-T03). The route through a shell (M1-S1-T04). The meaning of an exit code (M1-S1-T06).

**Common mistakes.** Do not give `failure` for an exit code that is not 0. The exit code alone does not say what occurred; M1-S1-T06 reads the text.

### M1-S1-T02 Stop a command at its time limit or on request

- Size: medium
- Depends on: M1-S1-T01
- Implements: ENG-3, ENG-32, TRN-23, TRN-24, TRN-25, TRN-50
- Read: docs/specs/hosts/transport.md section 4 "How the controller stops a command"
- Files: change `src/controller/transport/host-command.ts`; create `src/controller/transport/host-command-limits.test.ts`
- Gives:
  - `HostCommand` in `src/controller/transport/host-command.ts`: `type HostCommand = { argv: readonly string[]; stdin?: Uint8Array; timeLimitMs: number | null; signal?: AbortSignal; killDelayMs?: number }`
  - `KILL_DELAY_MS` in `src/controller/transport/host-command.ts`: `const KILL_DELAY_MS = 1500`
- Uses:
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = { kind: "local"; env?: Readonly<Record<string, string>> }` (M1-S1-T01)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A command that takes too long or that the caller cancels ends on this machine, and the caller gets the result not known at once.

**Steps**
1. Add `signal` and `killDelayMs` to `HostCommand`. Export `KILL_DELAY_MS = 1500 // TRN-24`, the default of `killDelayMs`.
2. If `timeLimitMs` is a number, start a timer with `clock.after`. At the limit, stop the command and give `unknown("timeout", CAUSE_TEXT.timeout, <standard error so far>)`.
3. If `signal` aborts, stop the command and give `unknown("interrupted", CAUSE_TEXT.interrupted, <standard error so far>)`. If `signal` is aborted before the start, start no process and give the same result with an empty text.
4. To stop: send `SIGTERM` and start a timer of `killDelayMs`. If the process does not end before it, send `SIGKILL`.
5. After `SIGKILL`, give the result immediately. Do not wait for the end of the two output streams, because a child of the process can keep them open. Cancel the two readers.
6. Cancel each timer and remove the listener of `signal` when the command ends by itself.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-3 TRN-50: a command that reaches its time limit is stopped` | `src/controller/transport/host-command-limits.test.ts` | With a `TestClock` and `sleep 1000` with 60000 ms: after `advance(59999)` the promise is open; after 1 ms more the result is `unknown` with `timeout`, and `process.kill(pid, 0)` fails. |
| `ENG-32 TRN-23: a cancelled command is stopped` | same | `abort()` during `sleep 1000` gives `unknown` with `interrupted`, and the process ends. With a signal that is aborted before, the file that `touch <file>` makes does not exist. |
| `TRN-24: a process that ignores SIGTERM is killed after 1.5 seconds` | same | The program is `sh -c "trap '' TERM; echo ready; while :; do sleep 1; done"`. After the limit and 1499 ms it runs; after 1 ms more it ends by `SIGKILL`. |
| `TRN-25: the caller does not wait for the output after SIGKILL` | same | The program of TRN-24 also starts `sleep 5 &`, which keeps the output open. The result comes in less than 1 second of real time after the kill. |
| `TRN-24: a different kill delay applies to one command` | same | With `killDelayMs: 100`, the kill comes after 100 ms of the test clock. |

**Acceptance**

```sh
bun test src/controller/transport/host-command-limits.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `KILL_DELAY_MS` has its unit and its requirement in a comment.
- [ ] The function `setTimeout` is not in the file: each timer comes from `clock.after`.
- [ ] The test ends the process `sleep 5` in its cleanup.

**Common mistakes.** Read the process identifier in the test from a line that the program prints (`echo $$`), and wait for that line. Do not wait for a fixed time.

### M1-S1-T03 Stop a git transfer that gives no output

- Size: small
- Depends on: M1-S1-T02
- Implements: TRN-22
- Read: docs/specs/hosts/transport.md section 4 "How the controller stops a command"
- Files: change `src/controller/transport/host-command.ts`; create `src/controller/transport/idle-limit.test.ts`
- Gives:
  - `HostCommand` in `src/controller/transport/host-command.ts`: `type HostCommand = { argv: readonly string[]; stdin?: Uint8Array; timeLimitMs: number | null; signal?: AbortSignal; killDelayMs?: number; idleLimitMs?: number; onOutput?: (chunk: Uint8Array, stream: "stdout" | "stderr") => void }`
  - `GIT_TRANSFER_IDLE_LIMIT_MS` in `src/controller/transport/host-command.ts`: `const GIT_TRANSFER_IDLE_LIMIT_MS = 180000`
- Uses:
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = { kind: "local"; env?: Readonly<Record<string, string>> }` (M1-S1-T01)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** A command can have an idle limit, so that a git transfer can take hours but cannot hang without output.

**Steps**
1. Add `idleLimitMs` and `onOutput` to `HostCommand`. Call `onOutput` for each piece of output when it comes.
2. Export `GIT_TRANSFER_IDLE_LIMIT_MS = 180000 // TRN-22`.
3. If `idleLimitMs` has a value, start a timer with `clock.after`. Each piece of output on one of the two streams starts it again.
4. At the idle limit, stop the command in the same way as at the time limit and give `unknown("timeout", CAUSE_TEXT.timeout, <standard error so far>)`. Table 1 of Engine results puts the idle limit under the cause "Time limit".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-22: a transfer with output each 2 minutes continues` | `src/controller/transport/idle-limit.test.ts` | The program is `cat <fifo>` on a named pipe that the test makes with `mkfifo`. Five times: `advance(120000)`, write one line, wait for `onOutput`. The promise is open after 10 minutes of the test clock. |
| `TRN-22: a transfer without output stops after 3 minutes` | same | After the last line, `advance(179999)` changes nothing. After 1 ms more, the result is `unknown` with `timeout` and the process ends. |
| `TRN-22: output on standard error also counts` | same | The program `sh -c 'cat <fifo> >&2'` with the same five writes: the promise is open after 10 minutes of the test clock. |

**Acceptance**

```sh
bun test src/controller/transport/idle-limit.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A command with `timeLimitMs: null` and an idle limit has no time limit.
- [ ] One function in the file stops a process, for the time limit, the idle limit and the cancel.

### M1-S1-T04 Quote words for a remote shell

- Size: small
- Depends on: M1-S1-T03
- Implements: TRN-7
- Secondary: ENG-4, ENG-33, ENG-34
- Read: docs/specs/hosts/transport.md section 4 "Quote rules for a remote shell"
- Files: create `src/controller/transport/quote.ts`; create `src/controller/transport/quote.test.ts`; change `src/controller/transport/host-command.ts`; change `src/controller/transport/host-command.test.ts`
- Gives:
  - `quoteWord` in `src/controller/transport/quote.ts`: `quoteWord(word: string): string`
  - `quoteCommand` in `src/controller/transport/quote.ts`: `quoteCommand(argv: readonly string[]): string`
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = { kind: "local"; env?: Readonly<Record<string, string>> } | { kind: "shell"; prefix: readonly string[]; env?: Readonly<Record<string, string>> }`
- Uses:
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `HostCommand` in `src/controller/transport/host-command.ts`: `type HostCommand = { argv: readonly string[]; stdin?: Uint8Array; timeLimitMs: number | null; signal?: AbortSignal; killDelayMs?: number; idleLimitMs?: number; onOutput?: (chunk: Uint8Array, stream: "stdout" | "stderr") => void }` (M1-S1-T03)
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** A command can go through a program that starts a remote shell, and the shell receives each word unchanged.

**Steps**
1. In `quote.ts`, export `quoteWord(word: string): string`. A word that matches `^[A-Za-z0-9_@%+=:,./-]+$` stays as it is. Each other word, also the empty word, gets single quotes, and each single quote in it becomes `'\''`.
2. Export `quoteCommand(argv: readonly string[]): string`, which joins the quoted words with one space.
3. Add the member `shell` to `HostRoute`. `prefix` is a program with its arguments that sends one line to a shell, for example the `ssh` command that M3-S13 makes.
4. For this route, `runHostCommand` starts `[...prefix, quoteCommand(argv)]`. An exit code 255 gives `unknown` with the cause `connection_lost`, and 127 gives `unknown` with `no_engine_program`. The external text is the standard error output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-7: a shell receives each word unchanged` | `src/controller/transport/quote.test.ts` | For an empty word, `two words`, `it's`, `$(id)`, `a;b`, `*`, `\` and a word with a line break: `sh -c <quoteCommand(["printf", "%s\\0", ...words])>` prints the same words. |
| `TRN-7: the shell route sends one quoted line` | `src/controller/transport/host-command.test.ts` | With the prefix `["sh", "-c"]` and the words of the first test, the output has the same words. |
| `ENG-4 ENG-33: exit code 255 of the route is no connection to the host` | same | The prefix `["sh", "-c", "printf part; echo broken >&2; exit 255", "x"]` gives `unknown` with `connection_lost` and the external text `broken` and a newline, although a part of the output came. |
| `ENG-34: exit code 127 of the route is no engine program` | same | The prefix `["sh", "-c"]` with the argument list `["absent-program-x"]` gives `unknown` with `no_engine_program`. |

**Acceptance**

```sh
bun test src/controller/transport/quote.test.ts src/controller/transport/host-command.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `quoteWord` is the only function of the tree that quotes a word for a shell.
- [ ] The result for the exit codes 255 and 127 of the route `local` did not change: they are `success` there.

**Out of scope.** The `ssh` options, targets and slots (M3-S13).

### M1-S1-T05 Make the stand-in for an engine program

- Size: medium
- Depends on: M1-S1-T04
- Implements: none
- Read: docs/build/conventions.md section 6.5; docs/specs/hosts/engine-results.md section 4 "What a command gives back"
- Files: create `src/testing/fake-engine/main.ts`; create `src/testing/fake-engine/fake-engine.ts`; create `src/testing/fake-engine/fake-engine.test.ts`; create `src/testing/fake-engine/texts.ts`
- Gives:
  - `FakeAnswer` in `src/testing/fake-engine/fake-engine.ts`: `type FakeAnswer = { stdout?: string; stderr?: string; exitCode?: number; hang?: true; cutStdoutAt?: number }`
  - `FakeRule` in `src/testing/fake-engine/fake-engine.ts`: `type FakeRule = { match: readonly string[]; times?: number; answer: FakeAnswer }`
  - `FakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `interface FakeEngine { readonly program: string; setRules(rules: FakeRule[]): void; calls(): { argv: string[]; stdin: string }[]; remove(): void }`
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>`
  - `ENGINE_TEXTS` in `src/testing/fake-engine/texts.ts`: `const ENGINE_TEXTS: { podman: Record<"container" | "volume" | "network" | "image" | "object", string>; docker: Record<"container" | "volume" | "network" | "image" | "object", string>; noService: string }`
- Uses:
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** Unit tests get a real program in the place of `podman` or `docker` that gives a set answer to each command and records each call.

**Steps**
1. In `fake-engine.ts`, export the types of `Gives`.
2. Export `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>`. It makes a directory below `os.tmpdir()` with the executable file `<kind>`, a shell script that runs `exec <process.execPath> <absolute path of main.ts> <directory> "$@"`.
3. `program` is the absolute path of the script. `calls()` gives the calls in sequence, with `stdin` as base64. `remove()` deletes the directory.
4. In `main.ts`, read `rules.json` of the directory. The first rule applies whose `match` words are all in the arguments in the same sequence and whose `times` is not used up. Append one JSON line with the arguments and the standard input to `calls.jsonl`, also before a hang.
5. `hang` waits without an end until a signal. `cutStdoutAt` prints only that number of characters. Without a rule, print `fake-engine: no rule for <arguments>` to standard error and exit with 99.
6. In `texts.ts`, export `ENGINE_TEXTS`, the error texts of the engines for the object `x`. In the sequence container, volume, network, image, object, `podman` has `Error: no such container "x"`, `Error: no such volume "x"`, `Error: network x: network not found`, `Error: x: image not known`, `Error: no such object: "x"`.
7. In the same sequence, `docker` has `Error response from daemon: No such container: x`, `Error response from daemon: get x: no such volume`, `Error response from daemon: network x not found`, `Error response from daemon: No such image: x` and `Error: No such object: x`. The text of `noService` is `Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the fake engine answers by its rules` | `src/testing/fake-engine/fake-engine.test.ts` | A rule for `["ps"]` gives its output and exit code. A rule with `times: 1` applies to the first call only. An unknown command exits with 99. |
| `the fake engine records each call` | same | After two calls, `calls()` has the two argument lists and the input bytes of the second one. |
| `the fake engine can hang and can cut its output` | same | A call with `hang` is open until `SIGTERM`. `cutStdoutAt: 5` prints 5 characters with exit code 0. |
| `the kinds have different program names` | same | The base names of `program` are `podman` and `docker`. |

**Acceptance**

```sh
bun test src/testing/fake-engine/fake-engine.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The unit suite still finds no real engine: tests use the absolute path `program`, not `PATH`.
- [ ] `calls.jsonl` has a line also for a call that hangs.

**Common mistakes.** Two calls can run at the same time. Count `times` with one file for each used rule, made with the flag `wx`, and not with a counter in a shared file.

### M1-S1-T06 Read the answer of an engine

- Size: medium
- Depends on: M1-S1-T05
- Implements: ENG-1, ENG-4, ENG-5, ENG-33, ENG-34, ENG-36
- Read: docs/specs/hosts/engine-results.md section 4 "What a command gives back", "Four places where an answer can stop" and "The three results" with tables 1 and 2
- Files: create `src/controller/engine-results/classify.ts`; create `src/controller/engine-results/classify.test.ts`
- Gives:
  - `EngineKind` in `src/controller/engine-results/classify.ts`: `type EngineKind = "podman" | "docker"`
  - `ObjectKind` in `src/controller/engine-results/classify.ts`: `type ObjectKind = "container" | "volume" | "network" | "image"`
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"`
  - `EngineAnswer` in `src/controller/engine-results/classify.ts`: `type EngineAnswer = { kind: "done" } | { kind: "absent" } | { kind: "refused"; reason: EngineRefusal } | { kind: "no_answer"; cause: UnknownCause }`
  - `classifyAnswer` in `src/controller/engine-results/classify.ts`: `classifyAnswer(output: { exitCode: number; stderr: string }): EngineAnswer`
- Uses:
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = { kind: "local"; env?: Readonly<Record<string, string>> } | { kind: "shell"; prefix: readonly string[]; env?: Readonly<Record<string, string>> }` (M1-S1-T04)
  - `ENGINE_TEXTS` in `src/testing/fake-engine/texts.ts`: `const ENGINE_TEXTS: { podman: Record<"container" | "volume" | "network" | "image" | "object", string>; docker: Record<"container" | "volume" | "network" | "image" | "object", string>; noService: string }` (M1-S1-T05)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** One pure function turns the exit code and the texts of an engine command into success, absent, failure or not known.

**Steps**
1. Export `EngineKind` and `ObjectKind`.
2. Export `EngineAnswer`, `EngineRefusal` and `classifyAnswer`. Exit code 0 is `done`.
3. For each other exit code, compare the text with ordered lists of regular expressions in this file, without a difference between capital and small letters.
4. First the list "no connection to the engine service": `cannot connect to the docker daemon`, `is the docker daemon running`, `cannot connect to podman`, `unable to connect to podman socket`, `error during connect`. It gives `no_answer` with `no_engine_service`.
5. Second the list "absent": `no such container`, `no such volume`, `no such image`, `no such network`, `no such object`, `network not found`, `network \S+ not found`, `image not known`. It gives `absent`.
6. Third the list "refused". `name .* is (already )?in use` and `already exists` give `name_in_use`. `volume .* (is )?(being used|in use)`, `image .* (is )?(being used|in use)`, `has active endpoints`, `network .* is being used` give `object_in_use`. `invalid reference format`, `permission denied while trying` and `invalid argument` give `refused`.
7. A text that no list has gives `no_answer` with `error_text_not_known`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-1: each row of table 2 gives exactly one result` | `src/controller/engine-results/classify.test.ts` | Exit code 0 gives `done`. For the two engines, exit code 125 or 1 with each of the five texts of `ENGINE_TEXTS` gives `absent`. `Error: the container name "x" is already in use` gives `refused` with `name_in_use`, `Error: volume x is being used by the following container(s)` gives `object_in_use`, and `invalid reference format` gives `refused`. |
| `ENG-5: an engine service that does not answer is not known` | same | `ENGINE_TEXTS.noService` gives `no_answer` with `no_engine_service`, also if the text also contains `no such container`. |
| `ENG-36: an unknown error text is not known` | same | Exit code 125 with the text `xyz` gives `no_answer` with `error_text_not_known`. An empty text gives the same. |
| `ENG-34 ENG-33 ENG-4: the route decides before the text` | same | `runHostCommand` with the route `shell` and the prefix `["sh", "-c", "echo no such container >&2; exit 255", "x"]` gives `unknown` with `connection_lost`. The same with `exit 127` gives `no_engine_program`. |

**Acceptance**

```sh
bun test src/controller/engine-results/classify.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The regular expressions are in this file only, in three named lists.
- [ ] No list contains a text only because it "looks like" an absent object: each entry has an engine text in the test.

**Common mistakes.** Do not use the exit code to tell absent from unknown. `podman inspect` gives 125 for an absent object and for other faults.

### M1-S1-T07 Run an engine command with its limit

- Size: medium
- Depends on: M1-S1-T06
- Implements: ENG-2, ENG-6, ENG-7, ENG-8, ENG-35, TRN-1, TRN-61
- Read: docs/specs/hosts/engine-results.md section 4 "What a command gives back"; docs/specs/hosts/transport.md section 4 "The engine and its command line"
- Files: create `src/controller/engine-results/engine.ts`; create `src/controller/engine-results/engine.test.ts`
- Gives:
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }`
  - `EngineCall` in `src/controller/engine-results/engine.ts`: `type EngineCall = { args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; timeLimitMs?: number; onOutput?: HostCommand["onOutput"] }`
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>`
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>`
  - `readHostProgram` in `src/controller/engine-results/engine.ts`: `readHostProgram(route: HostRoute, clock: Clock, argv: readonly string[], timeLimitMs: number): Promise<Outcome<CommandOutput, never>>`
  - `parseJsonOutput` in `src/controller/engine-results/engine.ts`: `parseJsonOutput<T>(output: CommandOutput, schema: z.ZodType<T>): Outcome<T, never>`
- Uses:
  - `EngineKind` in `src/controller/engine-results/classify.ts`: `type EngineKind = "podman" | "docker"` (M1-S1-T06)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `classifyAnswer` in `src/controller/engine-results/classify.ts`: `classifyAnswer(output: { exitCode: number; stderr: string }): EngineAnswer` (M1-S1-T06)
  - `HostRoute` in `src/controller/transport/host-command.ts`: `type HostRoute = { kind: "local"; env?: Readonly<Record<string, string>> } | { kind: "shell"; prefix: readonly string[]; env?: Readonly<Record<string, string>> }` (M1-S1-T04)
  - `HostCommand` in `src/controller/transport/host-command.ts`: `type HostCommand = { argv: readonly string[]; stdin?: Uint8Array; timeLimitMs: number | null; signal?: AbortSignal; killDelayMs?: number; idleLimitMs?: number; onOutput?: (chunk: Uint8Array, stream: "stdout" | "stderr") => void }` (M1-S1-T03)
  - `CommandOutput` in `src/controller/transport/host-command.ts`: `type CommandOutput = { exitCode: number; stdout: Uint8Array; stderr: string }` (M1-S1-T01)
  - `runHostCommand` in `src/controller/transport/host-command.ts`: `runHostCommand(route: HostRoute, command: HostCommand, clock: Clock): Promise<Outcome<CommandOutput, never>>` (M1-S1-T01)
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** All later code calls an engine through one object that sets the time limit, reads the answer and reports what it cannot read.

**Steps**
1. Export `READ_TIME_LIMIT_MS = 60000 // ENG-2` and `CHANGE_TIME_LIMIT_MS = 120000 // ENG-2`.
2. Export `EngineAccess` and `EngineCall`. `program` is the name or the path of the engine program. `observe` gets each command immediately before its start.
3. Export `readEngine` with the default limit `READ_TIME_LIMIT_MS` and `changeEngine` with `CHANGE_TIME_LIMIT_MS`. A `timeLimitMs` in the call replaces the default.
4. The two call `observe`, then `runHostCommand` with `[program, ...args]`. An `unknown` goes back unchanged. For a `success`, call `classifyAnswer`: `done` gives `success(found(output))`, and `absent` gives `success(ABSENT)`.
5. `refused` gives `failure(reason, "the engine refused the command", stderr)`. `no_answer` gives `unknown(cause, CAUSE_TEXT[cause], stderr)`.
6. Export `readHostProgram` for a command that does not call the engine. An exit code that is not 0 gives `unknown("error_text_not_known", CAUSE_TEXT.error_text_not_known, stderr)`.
7. Export `parseJsonOutput`. Text that is not JSON or does not agree with the schema gives `unknown("bad_answer", CAUSE_TEXT.bad_answer, <first 200 characters>)`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-2: a read has 60 seconds and a change has 120 seconds` | `src/controller/engine-results/engine.test.ts` | With a hanging fake engine and a `TestClock`: `readEngine` is open at 59999 ms and ends at 60000 ms; `changeEngine` is open at 119999 ms and ends at 120000 ms. Each result is `unknown` with `timeout`. `observe` got the two limits. |
| `ENG-6: an answer that has no end is not known` | same | `{"a":` with exit code 0 gives `unknown` with `bad_answer` from `parseJsonOutput`. |
| `ENG-35: no answer and no readable answer are not known` | same | A hang to the limit and a JSON text of the wrong type both give `unknown`. |
| `ENG-7 ENG-8: the result has the cause and the text of the engine` | same | The text `Error: the container name "x" is already in use` gives `failure` with `name_in_use`, and `xyz` with exit code 125 gives `unknown` with `error_text_not_known` and the message `Error text not known`. Each `externalText` is the text of the engine. |
| `TRN-1: the controller calls the program of the engine` | same | `calls()` of the fake engine has `["version"]`. No file of `src/controller/` contains `podman.sock`, `docker.sock` or `unix:`, found by a search of the test. |
| `TRN-61: a command that does not call the engine has the same three results` | same | `readHostProgram` with `sleep 1000`, with an absent program and with exit code 1 gives `unknown` with `timeout`, `no_engine_program` and `error_text_not_known`. |

**Acceptance**

```sh
bun test src/controller/engine-results/engine.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `readEngine` and `changeEngine` are the only callers of `classifyAnswer`.
- [ ] The answer absent is `success` with `found: false`.

**Common mistakes.** Do not read `stdout` for an exit code that is not 0. `podman inspect` prints `[]` and gives 125 for an absent object.

### M1-S1-T08 Read one engine object

- Size: small
- Depends on: M1-S1-T07
- Implements: ENG-9, ENG-10
- Read: docs/specs/hosts/engine-results.md section 4 "Why not known is not absent"
- Files: create `src/controller/engine-results/objects.ts`; create `src/controller/engine-results/objects.test.ts`
- Gives:
  - `EngineObject` in `src/controller/engine-results/objects.ts`: `type EngineObject = { kind: ObjectKind; name: string }`
  - `ObjectData` in `src/controller/engine-results/objects.ts`: `type ObjectData = { id: string; name: string; labels: Readonly<Record<string, string>>; running?: boolean; raw: unknown }`
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>`
- Uses:
  - `ObjectKind` in `src/controller/engine-results/classify.ts`: `type ObjectKind = "container" | "volume" | "network" | "image"` (M1-S1-T06)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `parseJsonOutput` in `src/controller/engine-results/engine.ts`: `parseJsonOutput<T>(output: CommandOutput, schema: z.ZodType<T>): Outcome<T, never>` (M1-S1-T07)
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `ENGINE_TEXTS` in `src/testing/fake-engine/texts.ts`: `const ENGINE_TEXTS: { podman: Record<"container" | "volume" | "network" | "image" | "object", string>; docker: Record<"container" | "volume" | "network" | "image" | "object", string>; noService: string }` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The controller reads one container, volume, network or image, and the answer absent comes only from the engine.

**Steps**
1. Export `EngineObject` and `ObjectData`. `running` has a value only for a container. `raw` is the parsed item of the engine.
2. Export `inspectObject`. It calls `readEngine` with `<kind> inspect <name>`.
3. Parse the output with `parseJsonOutput` as a list with exactly one item. The identifier is `Id`, `ID` or `id`. A volume has no identifier: use its name. The name is `Name` or `name` without a `/` at its start. For an image without a name, use `object.name`.
4. Take the labels of a container and an image from `Config.Labels` or `Labels`, and of a volume and a network from `Labels` or `labels`. A value `null` for the labels is an empty object.
5. For a container, `running` is `State.Running`. If that field is absent, give `unknown("bad_answer", CAUSE_TEXT.bad_answer, <first 200 characters>)`.
6. An empty list with exit code 0 is also `bad_answer`. It is not absent.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-9: an object that the engine does not have is absent` | `src/controller/engine-results/objects.test.ts` | For the four kinds and the two engines, the text of `ENGINE_TEXTS` gives `success` with `found: false`. |
| `ENG-10: an answer that does not come is not absent` | same | A hang for `volume inspect` gives `unknown`. An empty list with exit code 0 and an unknown error text give `unknown`. |
| `ENG-10: a failure is not absent` | same | `network inspect` with the text `invalid argument` gives `failure` with `refused`, and `externalText` is this text. |
| `ENG-9: an object that exists gives its labels` | same | A container, a volume, a network and an image in the JSON form of Podman and of Docker give the same `id`, `name`, `labels` and `running`. The labels are `{ "mindhead.managed": "1" }`. |

**Acceptance**

```sh
bun test src/controller/engine-results/objects.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The fixtures of the last test are JSON files or constants with the real output form of the engine.
- [ ] `inspectObject` returns `unknown` when the state of a container is not in the answer.

### M1-S1-T09 List the Mindhead containers

- Size: medium
- Depends on: M1-S1-T08
- Implements: ENG-12, ENG-13, ENG-14, ENG-15
- Read: docs/specs/hosts/engine-results.md section 4 "The list of containers"
- Files: create `src/controller/engine-results/container-list.ts`; create `src/controller/engine-results/container-list.test.ts`
- Gives:
  - `ContainerData` in `src/controller/engine-results/container-list.ts`: `type ContainerData = ObjectData & { running: boolean; image: string; state: string; mounts: { volume?: string; target: string }[]; addresses: string[] }`
  - `listContainers` in `src/controller/engine-results/container-list.ts`: `listContainers(engine: EngineAccess): Promise<Outcome<ContainerData[], never>>`
- Uses:
  - `ObjectData` in `src/controller/engine-results/objects.ts`: `type ObjectData = { id: string; name: string; labels: Readonly<Record<string, string>>; running?: boolean; raw: unknown }` (M1-S1-T08)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `parseJsonOutput` in `src/controller/engine-results/engine.ts`: `parseJsonOutput<T>(output: CommandOutput, schema: z.ZodType<T>): Outcome<T, never>` (M1-S1-T07)
  - `CAUSE_TEXT` in `src/shared/outcome.ts`: `const CAUSE_TEXT: Record<UnknownCause, string>` (M0-S1-T06)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `ENGINE_TEXTS` in `src/testing/fake-engine/texts.ts`: `const ENGINE_TEXTS: { podman: Record<"container" | "volume" | "network" | "image" | "object", string>; docker: Record<"container" | "volume" | "network" | "image" | "object", string>; noService: string }` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The controller gets a complete list of the Mindhead containers of an engine, or the result not known, and never a list that is too short.

**Steps**
1. Export `ContainerData` and `listContainers`.
2. First command: `ps --all --no-trunc --filter label=mindhead.managed=1 --format {{.ID}}` with `readEngine`. Each line of the output must match `^[0-9a-f]{64}$`. A different line gives `unknown("bad_answer", CAUSE_TEXT.bad_answer, <line>)`.
3. If the first command gives no line, give `success([])` and send no second command.
4. Second command: `container inspect <id> ...` with all identifiers. If the answer does not have the data of each identifier, give `unknown("bad_answer", CAUSE_TEXT.bad_answer, "no data for <id>")`.
5. If the second command gives the answer absent, one container went away between the two commands. Then read each identifier with `inspectObject`. Leave out an identifier only if its own answer is absent.
6. A `failure` or `unknown` of any of these commands gives `unknown` for the list. For an `unknown`, keep its cause and text. For a `failure`, the cause is `error_text_not_known` with the text of the engine.
7. In the data of the engine, `image` is `Config.Image`, `state` is `State.Status`, and `mounts` comes from `Mounts` (`Destination`, and `Name` for the type `volume`).
8. `addresses` has each `IPAddress` of `NetworkSettings.Networks` that is not empty. If `State.Status` or `Config.Image` is absent, give `unknown` with `bad_answer` for the list.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-12: data for two of three containers is not a list` | `src/controller/engine-results/container-list.test.ts` | `ps` gives three identifiers and `inspect` the data of two with exit code 0. The result is `unknown` with `bad_answer`. |
| `ENG-13: a list with one command without an answer is not known` | same | `ps` answers and `inspect` hangs to its limit. The result is `unknown` with `timeout`. A `ps` with the text `invalid argument` gives `unknown` with `error_text_not_known`. |
| `ENG-14: a container that goes away between the commands is left out` | same | `ps` gives three identifiers, the common `inspect` says that one is absent, and its own `inspect` says the same. The list has the two others. |
| `ENG-14: an unknown answer in the second round is not a shorter list` | same | The same, but the own `inspect` of the third container hangs. The result is `unknown` with `timeout`. |
| `ENG-15: only the answer of the engine gives an empty list` | same | `ps` with no line and exit code 0 gives `success` with `[]`. `ps` that hangs, or that gives an unknown error text, gives `unknown` and no list. |
| `ENG-12: the list has the facts of each container` | same | For one container in the JSON form of Podman and one in the form of Docker, `image`, `state`, `mounts` and `addresses` have the values of the fixture, for example `[{ volume: "v", target: "/workspace" }]`. |

**Acceptance**

```sh
bun test src/controller/engine-results/container-list.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No path of the function returns `[]` except the one of step 3.
- [ ] `docker` and `podman` use the same arguments.

**Common mistakes.** Do not filter the lines that you cannot read. One line that is not an identifier makes the full answer not readable.

### M1-S1-T10 Make an object only after a clear answer

- Size: medium
- Depends on: M1-S1-T08
- Implements: ENG-11, ENG-19
- Secondary: ENG-36
- Read: docs/specs/hosts/engine-results.md section 4 "Why not known is not absent"
- Files: create `src/controller/engine-results/make-object.ts`; create `src/controller/engine-results/make-object.test.ts`
- Gives:
  - `MakeObject` in `src/controller/engine-results/make-object.ts`: `type MakeObject = { object: EngineObject; args: readonly string[]; isOurs: (data: ObjectData) => boolean } & Pick<EngineCall, "stdin" | "signal" | "timeLimitMs" | "onOutput">`
  - `MadeObject` in `src/controller/engine-results/make-object.ts`: `type MadeObject = { data: ObjectData; made: boolean }`
  - `ensureObject` in `src/controller/engine-results/make-object.ts`: `ensureObject(engine: EngineAccess, make: MakeObject): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>`
- Uses:
  - `EngineObject` in `src/controller/engine-results/objects.ts`: `type EngineObject = { kind: ObjectKind; name: string }` (M1-S1-T08)
  - `ObjectData` in `src/controller/engine-results/objects.ts`: `type ObjectData = { id: string; name: string; labels: Readonly<Record<string, string>>; running?: boolean; raw: unknown }` (M1-S1-T08)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineCall` in `src/controller/engine-results/engine.ts`: `type EngineCall = { args: readonly string[]; stdin?: Uint8Array; signal?: AbortSignal; timeLimitMs?: number; onOutput?: HostCommand["onOutput"] }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `ENGINE_TEXTS` in `src/testing/fake-engine/texts.ts`: `const ENGINE_TEXTS: { podman: Record<"container" | "volume" | "network" | "image" | "object", string>; docker: Record<"container" | "volume" | "network" | "image" | "object", string>; noService: string }` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The controller makes an object one time, also if the answer of the engine to the first command is lost.

**Steps**
1. Export `MakeObject` and `MadeObject`. `isOurs` tells from the labels if an existing object is the one that the caller wants. The last four fields go to `changeEngine` unchanged.
2. Export `ensureObject`. First call `inspectObject`. If it gives `failure` or `unknown`, return that result and send no other command.
3. If the object exists and `isOurs(data)` is `true`, return it with `made: false`. Else return `failure("not_ours", "an object with the name <name> belongs to a different program")`.
4. If it is absent, call `changeEngine` with `args`, then `inspectObject` again, and return the data with `made: true`. If this read says absent, return `unknown("bad_answer", "the engine does not show the new object <name>")`.
5. If the change gives `failure`, return it.
6. If the change gives `unknown`, call `inspectObject` one time. If the object exists and `isOurs`, return it with `made: true`. If the read says absent, return the `unknown` result of the change. If the read is `unknown` or `failure`, return that.
7. Never send the change a second time in one call. A caller that tries again starts with a read, because of step 2.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-11: a read without an answer makes no object` | `src/controller/engine-results/make-object.test.ts` | For a network whose `inspect` hangs, and for an image whose `inspect` gives the text `xyz`, the result is `unknown`. `calls()` has no `network create` and no `build`. |
| `ENG-19: a lost answer to create is followed by a read` | same | `create` hangs one time. `calls()` shows `inspect`, `create`, `inspect`. A second call of `ensureObject` starts with `inspect`. |
| `ENG-19: an object that the lost command made is used` | same | `create` hangs, and the next `inspect` gives the container. The result is `success` with `made: true`, and there is one `create` in `calls()`. |
| `ENG-36: an unknown error text of create is followed by a read` | same | `create` ends with exit code 125 and `xyz`. `calls()` shows `inspect`, `create`, `inspect`. |
| `ENG-11: an object of a different program is not used` | same | An existing volume for which `isOurs` is `false` gives `failure` with `not_ours`, and `calls()` has only the `inspect`. |

**Acceptance**

```sh
bun test src/controller/engine-results/make-object.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] One call sends at most one change.
- [ ] A `failure` with `name_in_use` after an absent answer goes to the caller with the text of the engine.

### M1-S1-T11 Stop and remove an object with proof

- Size: medium
- Depends on: M1-S1-T10
- Implements: ENG-16, ENG-17, ENG-18, ENG-20
- Read: docs/specs/hosts/engine-results.md section 4 "Why not known is not absent" and "Objects that stay"
- Files: create `src/controller/engine-results/end-object.ts`; create `src/controller/engine-results/end-object.test.ts`
- Gives:
  - `StopProof` in `src/controller/engine-results/end-object.ts`: `type StopProof = { stopped: true; by: "answer" | "read" }`
  - `stopContainer` in `src/controller/engine-results/end-object.ts`: `stopContainer(engine: EngineAccess, name: string, graceSeconds: number): Promise<Outcome<StopProof, EngineRefusal | "still_runs">>`
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>`
  - `ObjectEnd` in `src/controller/engine-results/end-object.ts`: `type ObjectEnd = { object: EngineObject; result: Outcome<true, EngineRefusal> }`
  - `removeObjects` in `src/controller/engine-results/end-object.ts`: `removeObjects(engine: EngineAccess, objects: readonly EngineObject[]): Promise<ObjectEnd[]>`
  - `mayDeleteRecord` in `src/controller/engine-results/end-object.ts`: `mayDeleteRecord(ends: readonly ObjectEnd[], hostLossConfirmed: boolean): boolean`
- Uses:
  - `EngineObject` in `src/controller/engine-results/objects.ts`: `type EngineObject = { kind: ObjectKind; name: string }` (M1-S1-T08)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `EngineRefusal` in `src/controller/engine-results/classify.ts`: `type EngineRefusal = "name_in_use" | "object_in_use" | "refused"` (M1-S1-T06)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `ENGINE_TEXTS` in `src/testing/fake-engine/texts.ts`: `const ENGINE_TEXTS: { podman: Record<"container" | "volume" | "network" | "image" | "object", string>; docker: Record<"container" | "volume" | "network" | "image" | "object", string>; noService: string }` (M1-S1-T05)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The controller says that a container stopped or that an object is absent only after an answer of the engine that shows it.

**Steps**
1. Export `StopProof` and `stopContainer`. It sends `stop --time <graceSeconds> <name>` with `changeEngine`. The time limit is the default, or `graceSeconds` and 60 more seconds if this is longer.
2. After each result of `stop`, call `inspectObject` for the container. Absent, or `running: false`, gives `success`. `by` is `answer` if `stop` gave `success`, else `read`.
3. If the read shows `running: true`, give `failure("still_runs", "the container <name> runs after the stop command", <text of the stop command>)`. If the read gives `failure` or `unknown`, give `unknown` with the cause of the read (`error_text_not_known` for a `failure`) and the text of the stop command.
4. Export `removeObject`. It sends `rm`, `volume rm`, `network rm` or `rmi` with the name and without a force option. The answer absent is `success(true)`. After an `unknown`, read the object one time: absent gives `success(true)`, all else gives the first result.
5. Export `ObjectEnd` and `removeObjects`. It goes through the list in sequence and does not stop at a failure.
6. Export the pure function `mayDeleteRecord`. It is `true` only if each result is `success`, or if `hostLossConfirmed` is `true`. It has no parameter for force.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ENG-17: a stop without an answer is followed by a read` | `src/controller/engine-results/end-object.test.ts` | `stop` hangs to its limit. The next call of the fake engine is `container inspect` for the same name. |
| `ENG-16 ENG-18: a container that runs after a refused stop did not stop` | same | `stop` ends with the exit code 125 and `xyz`, and `inspect` shows `Running: true`. The result is `failure` with `still_runs` and the external text `xyz`. |
| `ENG-16: only an answer of the engine shows the stop` | same | `stop` hangs and `inspect` hangs: `unknown`. `stop` hangs and `inspect` shows `Running: false`: `success` with `by: "read"`. |
| `ENG-20: a volume that stays keeps the record` | same | Of a container, a volume and a network, `volume rm` gives `volume x is being used`. `calls()` has the three commands, `mayDeleteRecord` is `false`. With the host-loss confirmation it is `true`. |
| `ENG-20: an unknown end keeps the record` | same | One `network rm` without an answer and without a readable object gives `mayDeleteRecord` `false`. |

**Acceptance**

```sh
bun test src/controller/engine-results/end-object.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No argument list of the file contains `-f` or `--force`.
- [ ] `stopContainer` never returns `success` after a read that is `unknown`.

**Out of scope.** The stored state of a workspace (M2-S8) and the removal of a workspace (M3-S12) use these functions.

### M1-S1-T12 Run end-to-end tests on test targets

- Size: medium
- Depends on: M1-S1-T09, M1-S1-T11
- Implements: TST-10, TST-39, TST-40, TST-41, TST-42
- Secondary: ENG-9, ENG-15
- Read: docs/build/conventions.md sections 6.3 and 6.4; docs/specs/quality/testing.md section 4 "Isolation of a test run"
- Files: change `src/testing/isolation.ts`; change `src/testing/isolation.test.ts`; create `src/testing/e2e-target.ts`; create `src/testing/e2e-target.test.ts`; create `src/testing/fixtures/e2e/target.fixture.ts`; create `tests/e2e/engine-results.test.ts`
- Gives:
  - `realEnvironment` in `src/testing/isolation.ts`: `const realEnvironment: Readonly<Record<string, string>>`
  - `TestTarget` in `src/testing/e2e-target.ts`: `type TestTarget = { name: string; engine: "podman" | "docker"; ssh?: { target: string; port?: number } }`
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }`
  - `parseTestTargets` in `src/testing/e2e-target.ts`: `parseTestTargets(text: string | undefined): Outcome<TestTarget[], "not_valid">`
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void`
  - `openE2eTarget` in `src/testing/e2e-target.ts`: `openE2eTarget(name: string): Promise<E2eTarget>`
- Uses:
  - `setUpIsolation` in `src/testing/isolation.ts`: `setUpIsolation(): string` (M0-S1-T05)
  - `testConfiguration` in `src/testing/test-configuration.ts`: `const testConfiguration: { modelCatalog: "off"; defaultSkillRepos: false; build: { registry: string } }` (M0-S1-T09)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `ensureObject` in `src/controller/engine-results/make-object.ts`: `ensureObject(engine: EngineAccess, make: MakeObject): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S1-T10)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `listContainers` in `src/controller/engine-results/container-list.ts`: `listContainers(engine: EngineAccess): Promise<Outcome<ContainerData[], never>>` (M1-S1-T09)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** A test file in `tests/e2e/` runs one time for each test target, on the real engine and with its own Mindhead directories.

**Steps**
1. In `isolation.ts`, before the function changes `process.env`, keep the values of `HOME`, `PATH`, `XDG_RUNTIME_DIR`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME` and `XDG_STATE_HOME` in the exported object `realEnvironment`. An engine finds its images through them. Add a test for it to `isolation.test.ts`.
2. In `e2e-target.ts`, export `TestTarget` and `parseTestTargets`. The forms are `podman@local`, `docker@local` and `<engine>@ssh://<user>@<host>[:<port>]`, with commas. An empty or absent text gives `podman@local`. Another form gives `failure("not_valid", "<entry> is not a test target.")`, and `forEachTarget` throws this message.
3. Export `E2eTarget` and `forEachTarget`. It reads `MINDHEAD_E2E_HOSTS`, calls `describe("<subject> on <target name>", ...)` for each target, calls `body` with the target name and getters for the opened target, registers `beforeAll` to open it and `afterAll` to clean it up, and sets a 300000 ms test limit.
4. Export `openE2eTarget`. Parse the same forms as `parseTestTargets` and require exactly one nonempty target name. Throw `invalid test target: <name>` otherwise. Use the program from `realEnvironment.PATH`, a `local` route with `realEnvironment` for `env`, and `systemClock`. Give `runId` 10 random hexadecimal digits for object names.
5. In `openE2eTarget`, reject SSH with `the SSH test target needs M3-S13`. Send `version` before making `home`. If it is not `success`, throw with the target name. Make `home` as a temporary `MINDHEAD_HOME` directory. If later setup fails, call `cleanup` before rethrowing.
6. `settings` starts with `modelCatalog` and `defaultSkillRepos` of `testConfiguration`, with the JSON object of `MINDHEAD_E2E_CONFIG` on top: a field of this object replaces the whole field with the same name. A value that is not a JSON object throws `MINDHEAD_E2E_CONFIG is not a JSON object.` Write it to "config/config.json" below `home`.
7. `cleanup` removes each container, volume and network whose name came in a `create`, `run --name`, `volume create` or `network create` command, except `mindhead-host`. It gets the names from `observe` and uses `removeObject`. Then it deletes `home`. `afterAll` calls it.
8. In `tests/e2e/engine-results.test.ts`, make a volume with `ensureObject` and the label `mindhead.managed=1`, read it with `inspectObject`, call `listContainers`, and remove the volume with `removeObject`. The fixture has one test in `forEachTarget` that writes `home`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-10: a list of two test targets runs the tests two times` | `src/testing/e2e-target.test.ts` | `parseTestTargets("podman@local,docker@local")` gives two targets, and a bad entry gives `failure`. A child run of the fixture, with `runProgram` and `podman@local,podman@local` and a fake engine first in `PATH` prints `2 pass` and exits with 0. |
| `TST-40 TST-41: a run leaves no directory` | same | The fixture writes each `home` to the file of the variable `TARGET_HOMES`. After the child run, the file has two different paths, and none of them exists. |
| `TST-42: MINDHEAD_E2E_CONFIG is a part of the configuration` | same | With `{"build":{"registry":"http://127.0.0.1:1/"}}`, `config.json` of the target has this value and `modelCatalog` with the value `off`. |
| `TST-10: a test target without an answer fails the run` | same | With a fake engine whose `version` ends with exit code 1, the child run exits with 1 and its output contains `podman@local`. |
| `TST-10: the real environment is kept before the isolation` | `src/testing/isolation.test.ts` | A child process with `HOME=/a` calls `setUpIsolation`: `realEnvironment.HOME` is `/a`, and `process.env.HOME` is different. |
| `TST-39 ENG-9 ENG-15: a volume is made, read and removed on the real engine` | `tests/e2e/engine-results.test.ts` | The volume is found with its label, and is absent after its removal. The file passes alone and with `--randomize`. |
| `TST-10: a direct target opening requires exactly one name` | `src/testing/e2e-target.test.ts` | `openE2eTarget("podman@local,docker@local")` rejects with `invalid test target: podman@local,docker@local` before it starts an engine. |

**Acceptance**

```sh
bun test src/testing/e2e-target.test.ts src/testing/isolation.test.ts
bun test tests/e2e/engine-results.test.ts
bun test tests/e2e --randomize
bun run check
```

Expected: `11 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0; exit code 0.

**Done when**
- [ ] No test of `tests/e2e/` skips itself.
- [ ] `podman volume ls --filter label=mindhead.managed=1` lists no volume of the run.
- [ ] The test names in `tests/e2e/` do not depend on a value from a different test.

**Common mistakes.** Do not give the engine the temporary `HOME` of the test. Rootless Podman then makes a second, empty image store in it.

### M1-S1-T13 Send files to the engine through standard input

- Size: medium
- Depends on: M1-S1-T12
- Implements: TRN-2, TRN-6
- Read: docs/specs/hosts/transport.md section 4 "The engine and its command line"
- Files: create `src/shared/tar.ts`; create `src/shared/tar.test.ts`; create `src/controller/transport/engine-input.test.ts`; create `tests/e2e/engine-input.test.ts`
- Gives:
  - `makeTar` in `src/shared/tar.ts`: `makeTar(files: readonly { path: string; mode: number; contents: Uint8Array }[]): Uint8Array`
- Uses:
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** The controller sends a build context and a seccomp profile as bytes, so that it writes no file on a host.

**Steps**
1. In `tar.ts`, export `makeTar`. It writes the `ustar` format: a header of 512 bytes, the contents filled to 512 bytes, and two empty blocks at the end. Owner, group and time are 0. It throws a `Bug` for a path above 100 characters, with `..` or with a leading `/`.
2. In `engine-input.test.ts`, call `changeEngine(engine, { args: ["build", "--tag", "localhost/x:1", "-"], stdin: makeTar(...) })` with the fake engine.
3. In the same file, call `changeEngine` with `args: ["create", "--security-opt", "seccomp=/dev/stdin", "image"]` and a JSON profile as `stdin`.
4. In the end-to-end test, build an image from a context with "Dockerfile" (`FROM docker.io/library/ubuntu:26.04`, `COPY a.txt /a.txt`) and "a.txt". The definition file has the name `Dockerfile` at the root of the archive, because an engine reads this name from an archive without an option.
5. In the same test, run `run --rm --security-opt seccomp=/dev/stdin <image> mkdir /tmp/x` with a profile whose default action is `SCMP_ACT_ALLOW` and that gives `SCMP_ACT_ERRNO` for `mkdir` and `mkdirat`. Then run it with a profile without this rule.
6. Compare the list of files below `target.home` and the new files in the temporary directory before and after the two commands.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TRN-6: a standard tar program reads the archive` | `src/shared/tar.test.ts` | `tar -tvf -` on the bytes lists each path with its mode, and `tar -xOf -` gives the contents. The same input gives the same bytes. |
| `TRN-6: the build context and the profile go through standard input` | `src/controller/transport/engine-input.test.ts` | `calls()` of the fake engine has the exact bytes of the archive and of the profile as input. No argument is a path of this machine other than `/dev/stdin`. |
| `TRN-6: the engine builds from standard input and applies the profile` | `tests/e2e/engine-input.test.ts` | The image has `/a.txt`. `mkdir` fails with the first profile and succeeds with the second. |
| `TRN-2: the controller leaves no file on the host outside the engine` | same | The two lists of files of step 6 are equal. |

**Acceptance**

```sh
bun test src/shared/tar.test.ts src/controller/transport/engine-input.test.ts
bun test tests/e2e/engine-input.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/shared/tar.ts` has no import of `node:fs`.
- [ ] The test image has the label `mindhead.managed=1`, and the test removes it.

**Common mistakes.** Do not send a compressed archive and do not use `--file` together with `-`. If `podman info` says that the program is a remote client (`ServiceIsRemote`), it cannot read an archive from its input: this is a fault of the machine, write a question.

### M1-S1-T14 Start the end-to-end suite on the build service

- Size: small
- Depends on: M1-S1-T13
- Implements: TST-52, TST-58
- Read: docs/specs/quality/testing.md section 4 "The build and the automatic run"; docs/build/conventions.md section 9
- Files: create `.github/workflows/e2e.yml`; change `scripts/workflows.test.ts`; create `scripts/dev/demo-m1-s1.ts`
- Gives: none
- Uses:
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `listContainers` in `src/controller/engine-results/container-list.ts`: `listContainers(engine: EngineAccess): Promise<Outcome<ContainerData[], never>>` (M1-S1-T09)
  - `inspectObject` in `src/controller/engine-results/objects.ts`: `inspectObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<Found<ObjectData>, EngineRefusal>>` (M1-S1-T08)
  - `ensureObject` in `src/controller/engine-results/make-object.ts`: `ensureObject(engine: EngineAccess, make: MakeObject): Promise<Outcome<MadeObject, EngineRefusal | "not_ours">>` (M1-S1-T10)
  - `removeObject` in `src/controller/engine-results/end-object.ts`: `removeObject(engine: EngineAccess, object: EngineObject): Promise<Outcome<true, EngineRefusal>>` (M1-S1-T11)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)
  - `.bun-version`: `one line with the version of Bun` (M0-S1-T01)

**Goal.** Each change to the main branch runs the end-to-end suite, and one script shows the deliveries of the sprint.

**Steps**
1. Create `.github/workflows/e2e.yml` with the name `e2e`, the triggers `push` with `branches: [main]` and `workflow_dispatch`, and one job on `ubuntu-24.04`.
2. Set `MINDHEAD_E2E_REQUIRE_BROWSER: "1"` and `MINDHEAD_E2E_HOSTS: "podman@local"` in `env` of the job.
3. The job has these steps: check out the repository; install Bun with the version of `.bun-version`; `bun install --frozen-lockfile`; `bun run test:e2e`.
4. Create `scripts/dev/demo-m1-s1.ts`. It uses an `EngineAccess` with the program `podman`, the route `local` and `systemClock`. Step 1 sends `version` with `readEngine` and prints the first line of the answer. Step 2 calls `listContainers` and prints the number of containers. Step 3 reads the container `mindhead-absent` with `inspectObject` and prints `absent`.
5. Step 4 sets `program` to a script that waits without an end and calls `listContainers` with a clock whose `after` divides each time by 100. It prints `not known: Time limit`, from the message of the result. Step 5 makes, reads and removes the volume `mindhead-demo-m1-s1` with `ensureObject`, `inspectObject` and `removeObject`.
6. The script prints `STEP <n> OK: <text>` after each step and `M1-S1 DEMO PASSED` as the last line. It exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-52: the end-to-end workflow starts for each change to the main branch` | `scripts/workflows.test.ts` | `e2e.yml` has the trigger `push` with only the branch `main`, and a step with `bun run test:e2e`. |
| `TST-58: the end-to-end workflow does not permit an absent browser` | same | The job has `MINDHEAD_E2E_REQUIRE_BROWSER` with the value `1`. |

**Acceptance**

```sh
bun test scripts/workflows.test.ts
bun scripts/dev/demo-m1-s1.ts
bun run check
```

Expected: `4 pass`, `0 fail`; five lines `STEP 1 OK` to `STEP 5 OK` and the last line `M1-S1 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The workflow file has no command other than the install and `bun run test:e2e`.
- [ ] `podman volume inspect mindhead-demo-m1-s1` gives an error after the demonstration.

**Out of scope.** The step `bun run test:browser`. There is no browser test before M4-S2, and `bun test` fails for an empty directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| ENG-1 | A call to a supervisor gives one of the three results: one success, one refusal and one without an answer. | M2-S11 |
| ENG-1 | A git operation with the origin gives one of the three results. | M1-S5 |
| ENG-1 | A question to a provider gives one of the three results. | M5-S12 |
| ENG-2 | The recorded limits of all engine commands of a start and a removal of a workspace. | M3-S16 |
| ENG-11 | A start of a workspace sends no `network create` and no `build` after a read without an answer. | M2-S11 |
| ENG-16 | The stored state of a workspace stays `stopping` after a refused stop. | M2-S8 |
| ENG-20 | The record of a workspace stays after a removal, also with `--force`, that leaves a volume. | M3-S12 |
| ENG-20 | The host-loss confirmation of a person ends the record. | M3-S16 |
| ENG-32 | A collected command that reaches its wait limit of 30 seconds (TRN-51). | M3-S16 |
| ENG-35 | A supervisor without an answer. | M2-S11 |
| ENG-35 | A git host without an answer. | M3-S16 |
| ENG-35 | A package registry without an answer. | M3-S16 |
| ENG-35 | A provider without an answer. | M5-S12 |
| TRN-2 | The list of files, processes and services of a remote host before and after a workspace. | M3-S13 |
| TRN-4 | Only a host with SSH settings starts `ssh` (together with TRN-3). | M3-S16 |
| TRN-6 | The profile and the build context reach a remote host. | M3-S13 |
| TST-10 | The lifecycle tests with the scripted harness run on each test target. | M3-S3 |
| TST-58 | The workflow `e2e.yml` also runs `bun run test:browser`. | M4-S13 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| TST-39 | The unit of proof is the full suite. The sprint check runs it in a random sequence, and each file alone in its card. |
| TST-52 | A person puts a change with an end-to-end fault on the main branch of a copy of the repository and sees that the run `e2e` fails. |

## Sprint check

```sh
bun run check
bun run test:e2e
bun test tests/e2e --randomize
bun run trace M1-S1
podman ps --all --quiet --filter label=mindhead.managed=1
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`; the last command prints no line of this run.

## Demonstration

```sh
bun scripts/dev/demo-m1-s1.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 3 shows `absent`. Step 4 shows `not known: Time limit`. The last line is `M1-S1 DEMO PASSED`.
