# M3-S6 Harness of the first complete case

Milestone: M3 agent
Sprint: M3-S6
Depends on: M3-S5
Requirements: HRN 15-31, 51-58; CLI 39; TST 48, 63-64
Specifications: docs/specs/agents/harnesses.md, docs/specs/interfaces/command-line.md, docs/specs/quality/testing.md
Tasks: 15
New dependencies: none

## Goal

The controller finds a new version of a harness package, records its exact version and integrity value, tests it in a temporary container and only then gives it to an agent.
Claude Code, the harness of the first complete case (table 5 of `docs/specs/product/definition.md`), has a complete built-in definition.
It comes into use only behind its status fixtures and its harness tests. The scripted harness stays the harness of the automatic tests.

## Prerequisites

M3-S5 is done. The task cards T01, T13 and T14 read a public package registry through commands of the executor, not through a test.

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
curl -sf https://registry.npmjs.org/@anthropic-ai%2fclaude-code/latest | grep -o '"version":"[^"]*"' | head -1
```

Expected: exit code 0; `true`; one exact version number.

## Deliveries

- D1: The built-in definition of Claude Code has each element of table 1 of Harnesses that the harness supports, each value comes from one facts file with the version that it was read from, and the definition has status fixtures for each condition of table 3 of Agent status (M3-S6-T01, M3-S6-T13, M3-S6-T14).
- D2: The controller finds a new version, records its exact version and integrity value before the first download, and refuses a package that does not match (M3-S6-T03, M3-S6-T04, M3-S6-T05).
- D3: A version comes into use only after its harness tests pass and its wait ends (M3-S6-T06 to M3-S6-T10).
- D4: The selection of a version obeys HRN-25 to HRN-31 and HRN-54 (M3-S6-T11, M3-S6-T12).
- D5: `mindhead harness` shows the versions, and `mindhead harness update` looks for new ones (M3-S6-T15).
- D6: The stand-in `registry-server` serves the harness package in the tests, and no test needs a model service (M3-S6-T02).

## Tasks

### M3-S6-T01 Read the facts of Claude Code into one file

- Size: small
- Depends on: none
- Implements: none
- Read: docs/specs/agents/harnesses.md section 4.1; docs/specs/interfaces/data-model.md section 4 table 10
- Files: create `src/controller/harnesses/claude-facts.json`; create `src/controller/harnesses/claude-facts.ts`; create `scripts/dev/read-claude-facts.sh`; create `src/controller/harnesses/claude-facts.test.ts`

**Goal.** One file holds each literal value of Claude Code that the product uses, with the version that it was read from. Later cards read this file and no card guesses a value.

**Steps**
1. Create `scripts/dev/read-claude-facts.sh <version>`. It starts `podman run --rm -i docker.io/library/node:22-bookworm`, installs `@anthropic-ai/claude-code@<version>` with `npm install -g`, and prints `claude --version`, `claude --help`, `claude auth --help` and `claude auth login --help`. Run it with the exact version of the Prerequisites.
2. Create `claude-facts.json` with `version`, `readAt` and `values`. Each item of `values` is `{ "value": ..., "source": "help" | "run" | "documentation" }`.
3. Write these known values and examine each one that the help output shows: `npm` `@anthropic-ai/claude-code`; `bin` `claude`; `args` `["--dangerously-skip-permissions"]`; `resume` `["--continue"]`; `modelFlag` `--model`; `answerArgs` `["-p", "--tools", ""]`; `permissionArgs` `["--permission-mode", "default"]`; `skills` `.claude/skills`; `memory` `.claude/CLAUDE.md`; `settings` `.claude/settings.json`; `credentials` `.claude/.credentials.json`; `transcripts` `.claude/projects`; `keyVariable` `ANTHROPIC_API_KEY`; `accountVariable` `CLAUDE_CODE_OAUTH_TOKEN`; `baseUrlVariable` `ANTHROPIC_BASE_URL`; `noUpdateEnv` `{"DISABLE_UPDATES": "1"}`; `domains` `["api.anthropic.com", "claude.ai", "claude.com", "platform.claude.com"]`; `noPermissionQuestionSetting` `skipDangerousModePermissionPrompt`.
4. Find `endOfOptions`: in the container, run `claude -p -- "--help me"` with a random text in `CLAUDE_CODE_OAUTH_TOKEN` and `ANTHROPIC_BASE_URL=http://127.0.0.1:9`. If it does not print the help, the value is `--`. If it prints the help, write a question.
5. Find `firstStartFile`: in an empty home directory, write `.claude.json` with the candidate keys `hasCompletedOnboarding: true` and `projects["/workspace"].hasTrustDialogAccepted: true`. Start `claude` in `/workspace` for 20 seconds with `timeout 20 script -qec claude /tmp/screen`, with the two variables of the step before, and read `/tmp/screen`. Without a question about the theme, a sign-in or the trust of the directory, write the file name and these keys. Remove one key at a time to show that each one is necessary.
6. Create `claude-facts.ts` with a `zod` schema and `export const claudeFacts`. A value with an unknown source or an absent value fails the parse.
7. If a value cannot be found or a value of step 3 is not in this version, add it to `docs/build/questions.md` as `AGENTS.md` tells. Do not write a guess.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the facts name one exact version and a source for each value` | `src/controller/harnesses/claude-facts.test.ts` | `claudeFacts.version` matches `^\d+\.\d+\.\d+$`, each value has a permitted source, and each name of steps 3 to 5 is there. |
| `a fact without a source is refused` | same | The schema refuses a copy of the file with one `source` removed. |

**Acceptance**

```sh
bun test src/controller/harnesses/claude-facts.test.ts
sh scripts/dev/read-claude-facts.sh "$(python3 -c 'import json;print(json.load(open("src/controller/harnesses/claude-facts.json"))["version"])')" | head -1
bun run check
```

Expected: the 2 tests of the table pass, with `0 fail`; the version of the facts file; exit code 0.

**Done when**
- [ ] No other file below `src/` contains a literal value of `claude-facts.json`.
- [ ] The facts file has no token, no account name and no text of a person.

**Out of scope.** The sign-in and the renewal values (M3-S7-T01). The names of the harness events and the form of the conversation record (M3-S6-T14).

**Common mistakes.** Do not add the npm package to `package.json`: the product never imports the harness.

### M3-S6-T02 Make the stand-in package registry

- Size: small
- Depends on: none
- Implements: none
- Read: docs/build/conventions.md section 6.5; docs/specs/agents/harnesses.md section 4.3
- Files: create `src/testing/registry-server.ts`; create `src/testing/registry-server.test.ts`

**Goal.** Tests get harness packages from a real HTTP server on the loopback address that a test fully controls.

**Steps**
1. Export `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` on `Bun.serve` with the host name `127.0.0.1` and a free port. `RegistryServer` has `url: string`, `requests: { method: string; path: string }[]` and `stop(): Promise<void>`.
2. Give it `publish(name: string, version: string, files: Record<string, string>, options?: { publishedAt?: number | null; integrity?: string | null }): Promise<void>`. It makes a real package archive: a gzip `tar` with the files below `package/`, made with the `tar` program.
3. `GET /<name>` (also with `%2f` in a name with a scope) gives the package data of the npm type: `name`, `dist-tags.latest`, `versions[<v>]` with `name`, `version`, `bin`, `dist.tarball` and `dist.integrity` (`sha512-` and the base64 hash), and `time[<v>]` as an ISO date.
4. `publishedAt: null` omits the time, and `integrity: null` omits the integrity value. An `integrity` text replaces the calculated one.
5. Give it `setMode(mode: "ok" | "hang" | "error" | { latest: string })`: `hang` never answers, `error` gives status 500, and the object form gives any text as `dist-tags.latest`.
6. Export `publishScriptedHarness(server, version, options?)`: it publishes `mindhead-scripted-harness` with the built file of `src/testing/scripted-harness/main.ts` as its program `scripted`. The program prints `<version>` for `--version`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `npm installs a package from the stand-in` | `src/testing/registry-server.test.ts` | `bun add --registry <url> --cwd <temporary directory> mindhead-scripted-harness@1.0.0` ends with exit code 0, and the installed program prints `1.0.0`. |
| `a wrong integrity value stops an installation` | same | The same command for a package with a replaced integrity value ends with an exit code that is not 0. |
| `the modes hang and error have their effect` | same | A request with a limit of 100 ms ends by the limit; a request in the mode `error` gets status 500. |

**Acceptance**

```sh
bun test src/testing/registry-server.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The server binds only `127.0.0.1` and records each request.
- [ ] No test of this file contacts a public address.

### M3-S6-T03 Ask the package registry for the newest version

- Size: small
- Depends on: M3-S6-T02
- Implements: HRN-16, HRN-17, TST-64
- Read: docs/build/conventions.md section 5.1
- Files: create `src/controller/harnesses/registry-query.ts`; create `src/controller/harnesses/registry-query.test.ts`

**Goal.** One function asks the package registry for the newest version of a package and gives one of three results.

**Steps**
1. Export `readNewestVersion(registry: string, packageName: string, clock: Clock): Promise<Outcome<NewestVersion, "bad_version" | "no_integrity" | "refused">>` with `NewestVersion = { version: string; integrity: string; publishedAt: number | null }`.
2. Get `<registry>/<package name with %2f>` with `fetch`. Use `REGISTRY_TIME_LIMIT_MS = 10_000 // HRN-17` for the full answer, from the given `Clock`. Check the body with a `zod` schema.
3. Accept `dist-tags.latest` only if it matches `^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$`. Else give `failure("bad_version", ...)`. The message has the received text through `outsideText(text, "service")`, cut to 100 characters.
4. If `dist.integrity` is absent, empty or not a `sha512-` value, give `failure("no_integrity", ...)` (TST-64).
5. A status of 400 to 499 gives `failure("refused", ...)`. No answer at the limit gives `unknown("timeout", ...)`; a closed connection gives `unknown("connection_lost", ...)`; a status of 500 or more, or a body that the schema refuses, gives `unknown("bad_answer", ...)`.
6. An absent `time` for the version gives `publishedAt: null`, not a time.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-16: an answer that is not an exact version is refused` | `src/controller/harnesses/registry-query.test.ts` | With `latest` set to `latest; rm -rf /`, then `^1.0.0`, the result is `failure` `bad_version`, and the message shows the text as data. |
| `HRN-17: a registry without an answer gives unknown after 10 seconds` | same | In the mode `hang`, `advance(10_000)` of the `TestClock` gives `unknown` `timeout`. At 9999 ms the call is still open. |
| `TST-64: a version without an integrity value is refused` | same | A version with `integrity: null` gives `failure` `no_integrity`. |
| `HRN-17: an error of the server is not known` | same | The mode `error` and an incomplete JSON body give `unknown` `bad_answer`, and never a version. |

**Acceptance**

```sh
bun test src/controller/harnesses/registry-query.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The function writes nothing to the store and starts no build.
- [ ] An absent publication time is `null` in the result.

### M3-S6-T04 Record new versions at a start and each 24 hours

- Size: medium
- Depends on: M3-S6-T03
- Implements: HRN-15, HRN-51, HRN-18, TST-63
- Read: docs/specs/interfaces/data-model.md section 4 table 2, the row "Harness version"
- Files: create `src/controller/harnesses/discovery.ts`; create `src/controller/harnesses/version-store.ts`; change `src/shared/records/harness-version.ts`; create `src/controller/harnesses/discovery.test.ts`

**Goal.** The controller asks for new versions at the correct times and records the exact version with its integrity value before any download.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the harness version record (M0-S3, `src/shared/records/`); the list of the harness definitions (M3-S3, `src/controller/harnesses/`); the store transaction (M0-S2, `src/controller/store/`).
2. In `version-store.ts`, export `type VersionState = "waiting" | "testing" | "approved" | "failed"` and the functions `recordFoundVersion`, `listVersions(harness)`, `setVersionState` and `readCurrentVersion(harness): Found<HarnessVersion>`. The record has `harness`, `version`, `integrity`, `publishedAt`, `firstFoundAt`, `state`, `exception`, `current` and `testResults`.
3. `recordFoundVersion` adds a record with `integrity` from the registry answer (TST-63). If the version is there with a different integrity value, it keeps the recorded value, changes nothing and returns `failure("integrity_changed", ...)`.
4. In `discovery.ts`, export `class HarnessDiscovery` with `start()`, `askNow(harness?: string)` and `stop()`. `start` asks one time for each harness that has a package, then sets a timer of `DISCOVERY_INTERVAL_MS = 24 * 3_600_000 // HRN-51` on the given `Clock`.
5. Keep for each harness `lastAnswerAt` and `lastFailure: { at, cause } | null` in the record. A `failure` or `unknown` of `readNewestVersion` sets `lastFailure` only. The known versions stay (HRN-17, HRN-18).
6. Start `HarnessDiscovery` in the start sequence of the controller, after the store opens. The start does not wait for the answers.
7. The harness `scripted` and a definition with an install command have no package. Send no request for them.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-15: each start and each command ask one time for each harness` | `src/controller/harnesses/discovery.test.ts` | With two package definitions, `start` gives two requests at the `registry-server`, and `askNow` gives two more. |
| `HRN-51: the question repeats every 24 hours` | same | After `start`, `advance` of 72 hours gives three more requests for each harness. |
| `HRN-18: the last answer and a later failure stay visible` | same | After one success and one `hang`, the record has the time of the success and the cause of the failure, and the known version is still there. |
| `TST-63: the exact version and its integrity value are recorded before a download` | same | After `askNow`, the record has the values of the server, and `requests` contains no request for a `.tgz` file. |
| `TST-63: a changed integrity value does not replace the recorded one` | same | Publish the same version with a different integrity value and ask again. The record is the same, and the result is `failure` `integrity_changed`. |

**Acceptance**

```sh
bun test src/controller/harnesses/discovery.test.ts
bun run check
```

Expected: the 5 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The recorded integrity value has no function that changes it.
- [ ] A failed question deletes no version.

**Common mistakes.** Do not read `lastFailure` as "no new version". The two are different facts.

### M3-S6-T05 Build a harness image from the recorded package

- Size: medium
- Depends on: M3-S6-T04
- Implements: TST-48
- Read: docs/specs/hosts/images.md sections 4.1, 4.2 and 4.5; docs/specs/quality/testing.md section 4 "Downloads of the image builds"
- Files: create `src/controller/harnesses/package-lock.ts`; change `src/controller/images/harness-image.ts`; change `images/harness/Containerfile`; create `tests/e2e/harness-package.test.ts`; create `src/controller/harnesses/package-lock.test.ts`

**Goal.** A host installs exactly the package that the controller recorded, also its platform packages, and stops the build if one byte differs.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the image builder with the build inputs and the calculated name (M1-S3, `src/controller/images/`); the temporary container of the helper or base image (M1-S3).
2. Export `resolvePackageLock(host, version: HarnessVersion): Promise<Outcome<string, "integrity_changed" | "resolve_failed">>`. It runs `npm install --package-lock-only --ignore-scripts --registry <build.registry> <package>@<version>` in a temporary container of the base image and reads `package-lock.json` from its output. This reads package data and downloads no package.
3. Compare the integrity value of the main package in the lock file with the recorded value. A difference gives `failure("integrity_changed", ...)`. A package in the lock file without an integrity value gives the same failure.
4. Store the text of the lock file in the version record as `lock`, one time, on the first host. Each later host uses the stored text. Thus the platform packages, for example `@anthropic-ai/claude-code-linux-x64`, are pinned also.
5. The harness image copies `package.json` and `package-lock.json` from the build context (standard input) into `/opt/mindhead/harness/` and runs `npm ci --no-audit --no-fund` there. `npm ci` checks each archive against its integrity value.
6. Add the contents of the lock file to the build inputs of the image name, and set the labels `mindhead.harness` and `mindhead.version`.
7. Give a failed build with the text `EINTEGRITY` as `failure("integrity_mismatch", ...)` with the package name and the next step "Do not continue. Tell the owner of the server."

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-48: a package that differs from its recorded value stops the build` | `tests/e2e/harness-package.test.ts` | Set `build.registry` to the `registry-server` and `build.network` to `host`. Record version 1.0.0, then replace its archive and its integrity value on the server. Remove the harness image and build again. The build ends with `integrity_mismatch`, and no image with the calculated name is on the host. |
| `TST-48: a package that matches gives an image with its version` | same | The image has the labels `mindhead.harness=scripted-package` and `mindhead.version=1.0.0`, and its program prints `1.0.0`. |
| `TST-48: the lock file must agree with the record` | `src/controller/harnesses/package-lock.test.ts` | With a fake container answer whose lock file has a different integrity value, or none, the result is `failure` `integrity_changed`. A container without an answer gives `unknown`. |

**Acceptance**

```sh
bun test src/controller/harnesses/package-lock.test.ts
bun test tests/e2e/harness-package.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The lock text of a version is written one time.
- [ ] The Containerfile has no `npm install` and no version number of a harness.

**Out of scope.** The choice of the version that is current (M3-S6-T06, M3-S6-T11).

**Common mistakes.** The integrity value of the main package does not cover its optional platform packages. The lock file does.

### M3-S6-T06 Run the harness tests and approve a version

- Size: medium
- Depends on: M3-S6-T05
- Implements: HRN-19, HRN-22, HRN-52
- Read: docs/specs/agents/harnesses.md section 4.3 with table 2
- Files: create `src/controller/harnesses/harness-tests.ts`; change `src/controller/harnesses/version-store.ts`; create `src/controller/harnesses/harness-tests.test.ts`

**Goal.** A version becomes the current version only after each harness test passes on a host of the person.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the host list with its states (M1-S2, `src/controller/hosts/`); `runOperation` (M0-S2, `src/controller/store/`).
2. Export `type HarnessTestName = "installation" | "start" | "task_prompt" | "continuation" | "continuation_from_current" | "model_option" | "skills" | "status"` and `HARNESS_TESTS`, the list in this sequence.
3. Export `type HarnessTestResult = { test: HarnessTestName; result: "ok" | "fail" | "not_known" | "not_applicable"; cause: string; at: number }`.
4. Export `interface HarnessTestStep { run(context: HarnessTestContext): Promise<Outcome<"passed" | "not_applicable", string>> }` and `runHarnessTests(version, steps: Record<HarnessTestName, HarnessTestStep>, host): Promise<Outcome<HarnessTestResult[]>>`.
5. A step gives `not_applicable` only if the definition lacks the optional element that the test needs. Stop at the first `fail` or `not_known`.
6. Run it through `runOperation`. Write each result to the record when it ends. After all tests, set the state `approved` and move the mark `current` in one transaction. A `fail` sets the state `failed` and keeps the current version. A `not_known` sets `waiting` again and keeps the current version.
7. Export `selectTestHost(hosts)`: the local host if it is `online` with an engine, else the first `online` host. If there is none, give `failure("no_host", ...)`.
8. After a restart of the controller, a version in the state `testing` starts its tests again from the first one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-19: a version is not current before all tests pass` | `src/controller/harnesses/harness-tests.test.ts` | Stop the controller after five of eight passed steps. `readCurrentVersion` gives the earlier version. After the restart and eight passed steps it gives the new one. |
| `HRN-22: each failed test keeps the current version` | same | For each of the eight names, a step that fails leaves the mark `current` on the earlier version, and the record has the name and the cause. |
| `HRN-22: a test without a result keeps the current version` | same | A step that gives `unknown` leaves the earlier version current and the new one `waiting`. |
| `HRN-52: the tests run on a host of the person` | same | With an online local host the steps get the local host. With a local host without an engine they get the first online host. No step gets an address other than the host. |

**Acceptance**

```sh
bun test src/controller/harnesses/harness-tests.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The mark `current` changes in one function only, and in one transaction.
- [ ] `not_known` never counts as `ok`.

**Out of scope.** The steps themselves (M3-S6-T07, M3-S6-T08). The wait of 72 hours (M3-S6-T09).

### M3-S6-T07 Add the tests of start, prompt and continuation

- Size: medium
- Depends on: M3-S6-T06
- Implements: HRN-21
- Read: docs/specs/agents/harnesses.md section 4.3 table 2
- Files: create `src/controller/harnesses/test-container.ts`; create `src/controller/harnesses/test-steps-run.ts`; create `tests/e2e/harness-tests.test.ts`

**Goal.** The first five harness tests of table 2 run against the real program in a temporary container that has nothing of the person.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the container options of a workspace (M2-S1, `src/controller/containers/`); the link (M2-S5, `src/controller/link-messages/`); the agent start from a definition (M3-S3, `src/controller/harnesses/`).
2. In `test-container.ts`, export `startTestContainer(host, image): Promise<Outcome<TestContainer, string>>`. It uses the security options of a main container, no network (`--network none`), no volume, `tmpfs` mounts at `/home/agent` and `/workspace`, and the labels `mindhead.managed=1`, `mindhead.role=room` and `mindhead.room=<identifier>`.
3. `TestContainer` has `link`, `restartHarness()` and `remove()`. `remove` runs at the end of the tests, also after a failure and in the reconciliation of a new controller run.
4. In `test-steps-run.ts`, export the step `installation`: the program with `--version` prints the recorded version as a separate word.
5. Export the step `start`: start the program with the arguments of the definition and no prompt. It passes if a structured signal gives `idle` in 60 seconds and the screen shows no harness prompt.
6. Export the step `task_prompt`: start with the text `--check "é" $HOME\nsecond line` and a random word. Read the prompt from the provider stand-in, or for the harness `scripted` from its conversation record. It must be there one time with the same characters.
7. Export the steps `continuation` and `continuation_from_current`: end the harness, start it with `resume`, and find the random word of the first prompt in the conversation. The second one makes the conversation with the current version and copies the home directory into the new container. Without `resume`, or without a current version, give `not_applicable`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-21: the test container has nothing of the person` | `tests/e2e/harness-tests.test.ts` | Set a login file, a key and a project in the controller. During the tests, list the mounts, the environment and all files of `/home/agent` and `/workspace`. None contains a value of the three, and there is no volume and no network. |
| `HRN-21: the five steps pass for the scripted package` | same | Publish the scripted harness as 1.0.0 and 1.1.0. The five results for 1.1.0 are `ok`. |
| `HRN-21: no test container stays` | same | After a passed and a failed run, `podman ps -a --filter label=mindhead.room` is empty for this controller. |
| `HRN-21: a changed prompt fails its test` | same | A package whose program removes the first character of its prompt gives `fail` for `task_prompt`. |

**Acceptance**

```sh
bun test tests/e2e/harness-tests.test.ts
bun run check
```

Expected: the 4 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] Each step returns `unknown` if the engine or the link does not answer.
- [ ] The home directory of the person is in no parameter of `startTestContainer`.

### M3-S6-T08 Add the tests of model, skills and status

- Size: medium
- Depends on: M3-S6-T07
- Implements: HRN-53
- Read: docs/specs/agents/agent-status.md section 4.7 with table 3; docs/specs/agents/harnesses.md section 4.3
- Files: create `src/supervisor/test-provider/main.ts`; create `src/controller/harnesses/test-steps-provider.ts`; change `src/controller/harnesses/test-container.ts`; create `tests/e2e/harness-status-test.test.ts`; create `src/supervisor/test-provider/main.test.ts`

**Goal.** The last three harness tests run with a small provider in the test container, which gives the same text each time and can refuse a request.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the program file of the supervisor and its place in the image (M2-S5, `src/supervisor/`); the player of the status fixtures (M3-S4, `src/supervisor/agent-status/`).
2. `src/supervisor/test-provider/main.ts` is a mode of the supervisor program: `test-provider --port <n>`. It listens on `127.0.0.1` in the container and is part of the product, not of `src/testing/`.
3. It answers `POST /v1/messages` in the public form of the Messages interface: with `"stream": true` as server-sent events (`message_start`, `content_block_start`, `content_block_delta`, `content_block_stop`, `message_delta`, `message_stop`), else as one JSON object. The text is `MINDHEAD-TEST-ANSWER`. Each other path gives `404` with a JSON error.
4. `POST /control` sets the next answer: `text`, `tool` (a `tool_use` block with a name and an input), `hang`, `401`, `429` or `500`. `GET /control` lists the requests with the model, the last user text and the list of system texts, without the header values.
5. The step `model_option`: start with `modelFlag` and `mindhead-test-model`. The request must have `model` with this value. Without `modelFlag`, give `not_applicable`.
6. The step `skills`: put a skill `mindhead-test-skill` with a random description in the directory of `skills`, then start. A request must contain the description. For the harness `scripted`, its output lists the directory.
7. The step `status`: if the release has status fixtures for the version, play them. If not, make each condition of table 3 with `/control`, the start arguments and terminal input, and compare the states, not the bytes (HRN-53). For a permission prompt, start with the `permissionArgs` of the facts file. Without a structured source, give `not_applicable`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-53: a version without fixtures gets its status test from the stand-in` | `tests/e2e/harness-status-test.test.ts` | Publish the scripted harness as 1.2.0 without fixtures. The step makes the conditions that the definition supports, and the result is `ok`. |
| `HRN-53: a changed event fails the status test` | same | Publish 1.3.0 with one renamed turn event. The result is `fail`, and the cause names the condition, the expected state and the state found. |
| `HRN-53: the provider gives the text, the errors and the refusals` | `src/supervisor/test-provider/main.test.ts` | Requests after each value of `/control` get the two answer forms, a `tool_use` block and the status codes 401, 429 and 500, and `GET /control` shows the model. |

**Acceptance**

```sh
bun test src/supervisor/test-provider/main.test.ts
bun test tests/e2e/harness-status-test.test.ts
bun run check
```

Expected: the test of the table passes, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The provider binds only the loopback address and logs no header.
- [ ] A condition that a harness cannot show comes from a statement in its definition, not from a skipped test.

**Common mistakes.** Do not contact a real model service. The container has no network.

### M3-S6-T09 Wait 72 hours and accept an exception

- Size: small
- Depends on: M3-S6-T08
- Implements: HRN-55, HRN-56, HRN-57, HRN-58
- Read: docs/specs/agents/harnesses.md section 4.3
- Files: create `src/controller/harnesses/version-wait.ts`; change `src/controller/harnesses/discovery.ts`; create `src/server/calls/harness.ts`; create `src/controller/harnesses/version-wait.test.ts`

**Goal.** The harness tests of a package version start only after the wait, or after an explicit decision of a person.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the call table with the identity of the sender (M3-S1, `src/server/calls/`).
2. Export `VERSION_WAIT_MS = 72 * 3_600_000 // HRN-55` and `mayTestAt(version: HarnessVersion, pinned: boolean): number`. The function is pure: `0` for a pin or an exception, else `publishedAt + VERSION_WAIT_MS`, and for `publishedAt: null` it is `firstFoundAt + VERSION_WAIT_MS` (HRN-56).
3. Never use a publication time that is after the present time: use `firstFoundAt` then.
4. In `discovery.ts`, start the harness tests of a `waiting` version when `mayTestAt` is not after the present time. Set one timer on the `Clock` for the next version that waits.
5. Export `addException(harness, version, actor): Promise<Outcome<true, "not_a_person" | "unknown_version" | "not_exact">>`. Only an actor of the kind person can give it. An agent, an orchestrator and an automatic operation get `failure("not_a_person", ...)`, also if the kind of the actor is not known.
6. Add the call `harness.except` with `id` and `version` to `src/server/calls/harness.ts`. Add no such request to the link messages.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-55: a version waits 72 hours after its publication` | `src/controller/harnesses/version-wait.test.ts` | A version published 71 hours before starts no test and is not current. After `advance` of 2 hours its tests start. |
| `HRN-56: an unknown publication time waits from the first find` | same | With `publishedAt: null`, the tests start 72 hours after `firstFoundAt` and not before. |
| `HRN-57: a pin and an exception omit the wait` | same | Of two versions published now, one has an exception and one is pinned in a second definition. The tests of the two start at once. |
| `HRN-58: an exception from an agent is refused` | same | `addException` with the actors agent, orchestrator, automatic and an absent kind gives `failure` `not_a_person`, and the wait stays. |

**Acceptance**

```sh
bun test src/controller/harnesses/version-wait.test.ts
bun run check
```

Expected: the 4 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] The exception is for one exact version. A newer version waits again.
- [ ] A pin or an exception does not omit a harness test.

### M3-S6-T10 Handle failed versions and changed definitions

- Size: small
- Depends on: M3-S6-T09
- Implements: HRN-20, HRN-23, HRN-24
- Read: nothing more
- Files: create `src/controller/harnesses/definition-hash.ts`; change `src/controller/harnesses/discovery.ts`; change `src/controller/harnesses/version-store.ts`; create `src/controller/harnesses/failed-versions.test.ts`

**Goal.** A failed version stays failed until a person or an upgrade asks again, and a changed definition gets new tests before it starts an agent.

**Steps**
1. Export `definitionHash(definition: HarnessDefinition): string`: the SHA-256 of the JSON with sorted keys, without `name` and `about`.
2. Store the hash and the product version with each approval as `approvedFor: { definitionHash, productVersion }`.
3. Export `isApprovedFor(version, definition): boolean`. The agent start calls it. For a different hash, it runs the harness tests first and starts the agent only after a pass (HRN-20). A `fail` refuses the start with the test and the cause.
4. For a version in the state `failed`, start no test at a controller start or at the 24-hour question. Start it after `harness.update` of a person, or if the stored product version is different from `PRODUCT_VERSION` (HRN-24).
5. Export `readFailedVersions(harness): { version, test, cause, at }[]` for the clients (HRN-23). The cause goes through `outsideText(text, "service")` and is cut to 2000 characters.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-20: a changed definition gets its tests before the next agent` | `src/controller/harnesses/failed-versions.test.ts` | Change the arguments of an approved definition so that a step `start` fails. The start of an agent is refused with the test `start` and its cause, and no agent process starts. |
| `HRN-23: a failed version shows the version, the test and the cause` | same | After a failed `skills` step, `readFailedVersions` gives the three values. |
| `HRN-24: only a person or an upgrade repeats the tests` | same | Two controller starts and one 24-hour question run no step. `harness.update` runs the steps. A new product version runs them also. |

**Acceptance**

```sh
bun test src/controller/harnesses/failed-versions.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] A change of the name or the description of a definition starts no test.
- [ ] The check of `isApprovedFor` is in the path of each agent start, not only in the discovery.

### M3-S6-T11 Select the version for a host and an agent run

- Size: medium
- Depends on: M3-S6-T10
- Implements: HRN-25, HRN-26, HRN-27, HRN-28, HRN-29
- Read: docs/specs/agents/harnesses.md section 4.4; docs/specs/interfaces/data-model.md section 4 table 2, the row "Harness version on a host"
- Files: create `src/controller/harnesses/version-selection.ts`; change `src/controller/images/harness-image.ts`; change `src/controller/lifecycle/start-workspace.ts`; create `src/controller/harnesses/version-selection.test.ts`; create `tests/e2e/harness-selection.test.ts`

**Goal.** Each start gets the current version, or the last version that operated on that host, and the agent run records the exact version.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the agent run record and the host version record (M0-S3, `src/shared/records/`); the image step of the workspace start (M2-S7, `src/controller/lifecycle/`); the image removal with its keep list (M1-S4, `src/controller/images/`).
2. Export `selectVersion(harness, hostId): Promise<Outcome<{ version: string; image: string; note?: HostVersionNote }, "installation_failed" | "no_version">>`.
3. First try the current version. If its image is absent on the host, build it with the recorded lock file. A `success` updates the versions of the host.
4. If the build gives `failure`, store the cause in the host record. Then use the last version that operated on that host, with `note = { hostId, version, cause }` (HRN-25, HRN-26).
5. If no version operated on that host, give `failure("installation_failed", ...)` with the text of the failed installation (HRN-27). An `unknown` build gives `unknown`: it is not a failed installation, and the start can be done again.
6. Export `versionsToKeep(harness, hostId): string[]`: the current version and the version that was current before it (HRN-28). Give them to the keep list of the image removal.
7. Write the exact version into the agent run record before the harness starts (HRN-29).
8. Export `readHostVersions(harness)` for the clients: each host that does not use the current version, with its version and the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-25 HRN-26: a host that cannot install uses its last version` | `src/controller/harnesses/version-selection.test.ts` | Two hosts with `fake-engine`: the build of 1.1.0 fails on the first. The first gets 1.0.0 and the second 1.1.0, and `readHostVersions` gives the host, 1.0.0 and the cause. |
| `HRN-27: a host without an earlier version refuses the start` | same | The same failure on a new host gives `failure` `installation_failed` with the text of the build. |
| `HRN-25: a build without an answer is not a failed installation` | same | A build that hangs gives `unknown`, and the host record has no cause of a failure. |
| `HRN-28: each host keeps the last two versions` | `tests/e2e/harness-selection.test.ts` | Approve 1.0.0, 1.1.0 and 1.2.0 in sequence and run the image removal. The images of 1.1.0 and 1.2.0 stay, and the image of 1.0.0 is absent. |
| `HRN-29: the agent run has the exact version` | same | Start a workspace, approve a newer version, restart it. Its two agent run records have the two versions. |

**Acceptance**

```sh
bun test src/controller/harnesses/version-selection.test.ts
bun test tests/e2e/harness-selection.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; the 2 tests of the table pass on each test target, with `0 fail`; exit code 0.

**Done when**
- [ ] The start of a workspace has one place that selects a version.
- [ ] No version text `latest` is in a record or in an image name.

### M3-S6-T12 Obey a pinned version

- Size: small
- Depends on: M3-S6-T11
- Implements: HRN-30, HRN-31, HRN-54
- Read: docs/specs/agents/harnesses.md section 4.4
- Files: create `src/controller/harnesses/pin.ts`; change `src/controller/harnesses/version-selection.ts`; change `src/controller/harnesses/discovery.ts`; create `src/controller/harnesses/pin.test.ts`

**Goal.** A person who writes an exact version in the install source gets that version or a refusal, never a different one.

**Steps**
1. Export `readPin(definition: HarnessDefinition): Found<string>`. The pin is the exact version after the last `@` of `npm`, for example `@example/tool@1.2.3`. An `@` at the start is the scope and not a pin.
2. A text after `@` that is not an exact version, for example `latest` or `^1.0.0`, makes the definition bad with the element `npm` and the cause.
3. `recordFoundVersion` also gets the pinned version from the package data of the registry, with its integrity value. The harness tests run at once for it (no wait).
4. In `selectVersion`, a pin replaces the current version. If the pinned version is `failed`, give `failure("pin_failed", ...)` with the test and the cause (HRN-54). Do not use an earlier version of the host for a pin.
5. The discovery continues to read the newest version. Export `readPinView(harness): { pin: string; newest: string | null }` for the clients (HRN-31).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-30: a pinned harness gets only the pinned version` | `src/controller/harnesses/pin.test.ts` | With the pin 1.0.0 and the newer approved version 1.1.0, `selectVersion` gives 1.0.0. |
| `HRN-54: a pinned version that fails a test starts no agent` | same | The step `start` fails for the pin. `selectVersion` gives `failure` `pin_failed` with `start` and the cause, although 1.1.0 is approved. |
| `HRN-31: the pin and the newest version are both visible` | same | `readPinView` gives `1.0.0` and `1.1.0`. After a registry without an answer, the newest version stays. |

**Acceptance**

```sh
bun test src/controller/harnesses/pin.test.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; exit code 0.

**Done when**
- [ ] `readPin` handles a package name with a scope with and without a version.
- [ ] A version that is only `not_known` gives `unknown` for a pin, not `pin_failed`.

### M3-S6-T13 Write the built-in definition of Claude Code

- Size: medium
- Depends on: M3-S6-T12
- Implements: HRN-19, HRN-21
- Read: docs/specs/agents/harnesses.md sections 4.1 and 4.2; docs/specs/interfaces/data-model.md section 4 table 10
- Files: create `src/controller/harnesses/claude-definition.ts`; change `src/controller/harnesses/definitions.ts`; create `scripts/dev/test-real-harness.ts`; create `src/controller/harnesses/claude-definition.test.ts`

**Goal.** The definition with the identifier `claude` has each element that Claude Code supports, and its real package passes the harness tests without a model service.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the type `HarnessDefinition` and the list of the built-in definitions (M3-S3, `src/controller/harnesses/`).
2. Export `claudeDefinition: HarnessDefinition`. Take each literal value from `claudeFacts` of `src/controller/harnesses/claude-facts.ts`: `id` `claude`, `npm`, `bin`, `args`, `prompt` `{ via: "arg" }` with `endOfOptions` before the text, `resume`, `modelFlag`, `domains`, `skills`, `memory`, `answer`.
3. Set `env` to the values of `noUpdateEnv`, so that the harness does not change its own version. Set `secrets` to the name of `keyVariable`, and `credentials` to the path of `credentials`.
4. Set `seed` for two files in the home volume. The settings file has the setting of `noPermissionQuestionSetting` with `true`. The file of `firstStartFile` has its keys.
5. Leave `status` at the value `claude` and mark the definition with `fixtures: "none"`. A definition without complete status fixtures is in no selection of a client and starts no agent until M3-S6-T14 changes the mark.
6. Add it to the built-in definitions, adjacent to `scripted`, which only the test configuration adds.
7. Create `scripts/dev/test-real-harness.ts`. It uses a temporary `MINDHEAD_HOME`, the public registry and an exception for the version of the facts file. It runs `runHarnessTests` and prints one line `<test> <result> <cause>` for each test. It is not a test of a suite.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-19: the definition starts no agent before its version is approved` | `src/controller/harnesses/claude-definition.test.ts` | With the mark `fixtures: "none"` or without an approved version, the start for `claude` gives `failure` with the cause. |
| `HRN-21: the definition has no credential of a person` | same | `env`, `seed` and `args` contain no token and no path outside the home directory of the agent. |
| `HRN-19: the definition has the elements of table 1` | same | The schema of the definitions accepts it, and each value is equal to the value in `claudeFacts`. |

**Acceptance**

```sh
bun test src/controller/harnesses/claude-definition.test.ts
bun scripts/dev/test-real-harness.ts --until skills
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; the seven lines from `installation` to `skills` have the result `ok`, or `not_applicable` for `continuation_from_current`; exit code 0.

**Done when**
- [ ] `claude-definition.ts` contains no literal value that the facts file has.
- [ ] The definition has no container option, no mount and no capability.

**Out of scope.** The status signals and the fixtures (M3-S6-T14). The sign-in elements `accounts`, `login` and `signIn` (M3-S7).

**Common mistakes.** If a real test fails, do not weaken the test. Correct the facts file from a new reading, or write a question.

### M3-S6-T14 Record the status fixtures of Claude Code

- Size: medium
- Depends on: M3-S6-T13
- Implements: HRN-53
- Read: docs/specs/agents/agent-status.md sections 4.3, 4.4 and 4.7 with table 3
- Files: create `src/supervisor/agent-status/claude-adapter.ts`; create `scripts/dev/record-status-fixtures.ts`; create `src/supervisor/agent-status/fixtures/claude/`; change `src/controller/harnesses/claude-definition.ts`; change `src/controller/harnesses/claude-facts.json`; create `src/supervisor/agent-status/claude-adapter.test.ts`

**Goal.** The events of the real Claude Code give the agent states of table 3, and saved copies of them open the harness for use.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the adapter for the structured source of `scripted` with the event command of the agent command, the state reducer and the fixture player (M3-S3 and M3-S4, `src/supervisor/agent-status/`).
2. In the seed of the settings file, add `hooks` in the documented form `{"<event>": [{"hooks": [{"type": "command", "command": "<event command of M3-S3>"}]}]}` for `SessionStart`, `UserPromptSubmit`, `PermissionRequest`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `Stop`, `StopFailure`, `Interrupt`, `SubagentStart` and `SubagentStop`.
3. Create `claude-adapter.ts` with `readClaudeEvent(raw: unknown): Outcome<StatusSignal | null, "unknown_event" | "bad_event">`. Read `hook_event_name`, `session_id`, `transcript_path` and the fields below with a `zod` schema.
4. Map: `SessionStart` to `idle`; `UserPromptSubmit` to `working`; `PermissionRequest`, and `PreToolUse` with `tool_name` `AskUserQuestion`, to a new open prompt; `PostToolUse` and `PostToolUseFailure` close the prompt of the same tool call; `Stop` to `idle` with the length of `background_tasks`; `Interrupt` to `idle`; the helper events to no change.
5. Map `StopFailure` by its field `error`: `rate_limit` to `limited`; `authentication_failed` and `oauth_org_not_allowed` to `signed-out`; each other value to `failed` with the text of `last_assistant_message` as `OutsideText`. The end of the process comes from the operating system, not from an event.
6. Create `record-status-fixtures.ts`. It installs the version of the facts file in a test container with the provider stand-in, makes each condition of table 3, and writes the events, the new lines of the conversation record, the terminal output and the times to `fixtures/claude/<version>/<condition>.json`. For the two prompt conditions it starts with `permissionArgs`.
7. Read the form of the conversation record from these recordings. Write the names of the fields that show a turn and its end into `claude-facts.json` with the source `run`. If the version has no event for a condition, write the statement "does not occur" with the reason.
8. Run the script, examine each fixture, and set the mark `fixtures` of `claudeDefinition` to the version. A unit test refuses the mark if one condition of table 3 has no fixture and no statement.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-53: the fixtures of the version give the states of table 3` | `src/supervisor/agent-status/claude-adapter.test.ts` | Play each fixture. The state and the status source are those of table 3 for each condition. |
| `HRN-53: a renamed event fails the comparison` | same | A copy of the fixture for the end of a turn with a changed event name does not give `idle`. |
| `HRN-53: the definition opens only with complete fixtures` | same | With one fixture file removed from the list, the definition is refused for an agent and names the condition. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/claude-adapter.test.ts
bun scripts/dev/test-real-harness.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; the line `status ok`, and each other line `ok` or `not_applicable`; exit code 0.

**Done when**
- [ ] Each fixture names the version that it came from, and that version is the version of the facts file.
- [ ] No fixture contains a header with a credential or a path of the machine of the person.

**Common mistakes.** `SubagentStop` is not the end of a turn. An event without the present run identifier has no effect (AST-17).

### M3-S6-T15 Show the harnesses on the command line

- Size: medium
- Depends on: M3-S6-T14
- Implements: CLI-39, HRN-18, HRN-23, HRN-26, HRN-31
- Read: docs/specs/interfaces/command-line.md section 4 table 7 and "Output"
- Files: create `src/cli/commands/harness.ts`; change `src/server/calls/harness.ts`; create `scripts/dev/demo-m3-s6.ts`; create `tests/e2e/cli-harness.test.ts`; create `src/cli/commands/harness.test.ts`

**Goal.** A person sees each harness version with its state and asks for new versions, and one script shows the sprint.

**Steps**
1. Find these parts of earlier sprints in the named directory and use them; if an export has a different name, use that export and write no second form: the command table and the table and JSON output (M3-S2, `src/cli/`); the call table (M3-S1, `src/server/calls/`).
2. Add `harness.update` with an optional `id` to `src/server/calls/harness.ts`. It calls `askNow` as a person, which also repeats failed versions, and returns `null` at once. The tests continue.
3. Add the versions to the state object "Harness and model": the current version, each version with its state and the end of its wait, the failed test with its cause, the pin with the newest version, the hosts with a different version, the last registry answer and its later failure.
4. `mindhead harness` prints one table with the columns `HARNESS`, `CURRENT`, `NEWEST`, `STATE` and `LAST ANSWER`. Below it, print one line for each failed version, each different host, each pin, and each harness without a structured source.
5. `mindhead harness update [name]` sends the call, prints the versions that it found, and tells that agents get one only after its tests pass. `mindhead harness except <name> <version>` sends `harness.except`.
6. Print each cause as a quote with its source and without control characters. With `--json`, print the same facts. Without a registry answer, print the cause and the time, and not "no new version".
7. Create `scripts/dev/demo-m3-s6.ts` with the `registry-server`: publish 1.0.0, start an agent, publish 1.1.0, show `waiting`, give the exception, show `approved`, start a second agent with 1.1.0, publish a 1.2.0 that fails, and show its test and cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-39: harness shows the versions and update finds a new one` | `tests/e2e/cli-harness.test.ts` | With 1.0.0 current, publish 1.1.0 and run `harness update`. `harness` shows 1.1.0 as `waiting`, and a new agent still gets 1.0.0. After `harness except` and the tests, a new agent gets 1.1.0. |
| `HRN-18: the time of the last answer and the later cause are shown` | `src/cli/commands/harness.test.ts` | After an answer and then the mode `hang`, the output has the time of the answer and the cause `timeout`. |
| `HRN-23: a failed version shows its test and its cause` | same | The output has the version, `start` and the cause, and an escape sequence in the cause is visible as text. |
| `HRN-26 HRN-31: a different host version and a pin are shown` | same | The output names the host with its version and cause, and for a pin the pin and the newest version. |

**Acceptance**

```sh
bun test src/cli/commands/harness.test.ts
bun test tests/e2e/cli-harness.test.ts
bun scripts/dev/demo-m3-s6.ts
bun run check
```

Expected: the 3 tests of the table pass, with `0 fail`; the test of the table passes on each test target, with `0 fail`; the last line is `M3-S6 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The command reads all its facts from the server and none from a file.
- [ ] Each field of the table is in the JSON output with a fixed name.

**Out of scope.** `mindhead skill` (M5-S8). The move of idle agents (M5-S7).

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| HRN-18 | The window shows the time of the last registry answer and the cause of a later failure. | M4-S12 |
| HRN-23 | The window shows the version, the test and the cause of a failed harness test. | M4-S12 |
| HRN-26 | The window shows a host that does not use the current version, with its version and the cause. | M4-S12 |
| HRN-31 | The window shows the pin and the newest version. | M4-S12 |
| HRN-25 | The same procedure with a real remote host as the second host. | M3-S16 |
| HRN-58 | The agent command and the orchestrator send an exception, and the controller refuses it. | M5-S12 |

## Not by test

None.

## Sprint check

```sh
bun run check
bun run test:e2e
bun run trace M3-S6
```

Expected: each command exits with 0; the last line of the trace is `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m3-s6.ts
bun scripts/dev/test-real-harness.ts
```

Expected: the first command prints `STEP <n> OK` for each step and `M3-S6 DEMO PASSED` as its last line.
The second command needs the public package registry and no account. It prints eight lines for Claude Code, each with `ok` or `not_applicable`.
