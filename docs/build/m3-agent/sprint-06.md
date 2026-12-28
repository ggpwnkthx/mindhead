# M3-S6 Harness of the first complete case

Milestone: M3 agent
Sprint: M3-S6
Depends on: M3-S5
Requirements: HRN 15-31, 51-58; CLI 39; TST 48, 63-64
Specifications: docs/specs/agents/harnesses.md, docs/specs/interfaces/command-line.md, docs/specs/quality/testing.md
Tasks: 24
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

- D1: The built-in definition of Claude Code has each element of table 1 of Harnesses that the harness supports, each value comes from one facts file with the version that it was read from, and the definition has status fixtures for each condition of table 3 of Agent status (M3-S6-T01, M3-S6-T13, M3-S6-T14, M3-S6-T14b).
- D2: The controller finds a new version, records its exact version and integrity value before the first download, and refuses a package that does not match (M3-S6-T03, M3-S6-T04, M3-S6-T04b, M3-S6-T05, M3-S6-T05b).
- D3: A version comes into use only after its harness tests pass and its wait ends (M3-S6-T06, M3-S6-T07, M3-S6-T07b, M3-S6-T08, M3-S6-T08b, M3-S6-T08c, M3-S6-T09, M3-S6-T10).
- D4: The selection of a version obeys HRN-25 to HRN-31 and HRN-54 (M3-S6-T11, M3-S6-T11b, M3-S6-T11c, M3-S6-T12).
- D5: `mindhead harness` shows the versions, and `mindhead harness update` looks for new ones (M3-S6-T15, M3-S6-T15b).
- D6: The stand-in `registry-server` serves the harness package in the tests, and no test needs a model service (M3-S6-T02).

## Tasks

### M3-S6-T01 Read the facts of Claude Code into one file

- Size: medium
- Depends on: none
- Implements: none
- Read: docs/specs/agents/harnesses.md section 4.1; docs/specs/interfaces/data-model.md section 4 table 10; docs/build/conventions.md section 6.7 (this card contacts a public server)
- Files: create `src/controller/harnesses/claude-facts.json`; create `src/controller/harnesses/claude-facts.ts`; create `scripts/dev/read-claude-facts.sh`; create `src/controller/harnesses/claude-facts.test.ts`
- Gives:
  - `claudeFacts` in `src/controller/harnesses/claude-facts.ts`: `const claudeFacts: { version: string; readAt: string; values: Record<ClaudeFactName, { value: unknown; source: "help" | "run" | "documentation" }> }`
  - `claudeFact` in `src/controller/harnesses/claude-facts.ts`: `claudeFact<T>(name: ClaudeFactName, schema: z.ZodType<T>): T`
  - `ClaudeFactName` in `src/controller/harnesses/claude-facts.ts`: `type ClaudeFactName // the union of the names below "values" of claude-facts.json, for example "npm"`
  - `src/controller/harnesses/claude-facts.json`: `{ "version": "<x.y.z>", "readAt": "<ISO date>", "values": { "<name>": { "value": ..., "source": "help" | "run" | "documentation" } } }`
  - `scripts/dev/read-claude-facts.sh`: `sh scripts/dev/read-claude-facts.sh <version>`
- Uses: none

**Goal.** One file holds each literal value of Claude Code that the product uses, with the version that it was read from. Later cards read this file and no card guesses a value.

**Steps**
1. Create `read-claude-facts.sh`. If `MINDHEAD_ALLOW_PUBLIC` is not `1`, it prints `Set MINDHEAD_ALLOW_PUBLIC=1 to contact registry.npmjs.org.` and exits with 1. Then it starts `podman run --rm -i docker.io/library/node:22-bookworm`, runs `npm i -g --silent @anthropic-ai/claude-code@<version>`, and prints `claude` with `--version`, `--help`, `auth --help` and `auth login --help`.
2. Run it with the version of the Prerequisites. Create `claude-facts.json` in the form of Gives with these names, and examine each value in the help output: `npm` `@anthropic-ai/claude-code`; `bin` `claude`; `args` `["--dangerously-skip-permissions"]`; `resume` `["--continue"]`; `modelFlag` `--model`; `answerArgs` `["-p", "--tools", ""]`; `permissionArgs` `["--permission-mode", "default"]`.
3. Write these names with the source `documentation`: `skills` `.claude/skills`; `memory` `.claude/CLAUDE.md`; `settings` `.claude/settings.json`; `credentials` `.claude/.credentials.json`; `transcripts` `.claude/projects`; `keyVariable` `ANTHROPIC_API_KEY`; `accountVariable` `CLAUDE_CODE_OAUTH_TOKEN`; `baseUrlVariable` `ANTHROPIC_BASE_URL`.
4. Also with this source: `noUpdateEnv` `{"DISABLE_UPDATES": "1"}`; `noPermissionQuestionSetting` `skipDangerousModePermissionPrompt`; `domains` `["api.anthropic.com", "claude.ai", "claude.com", "platform.claude.com"]`.
5. Find `endOfOptions`: in the container, run `claude -p -- "--help me"` with a random text in `CLAUDE_CODE_OAUTH_TOKEN` and `ANTHROPIC_BASE_URL=http://127.0.0.1:9`. If it does not print the help, the value is `--` with the source `run`. If it prints the help, write a question into the file "docs/build/questions.md".
6. Find `firstStartFile`: in an empty home directory, write `.claude.json` with `hasCompletedOnboarding: true` and `projects["/workspace"].hasTrustDialogAccepted: true`. With the two variables of step 5, run `timeout 20 script -qec claude /tmp/screen` in `/workspace`. If this file shows no question, write `{ "path": ".claude.json", "contents": <the object> }` with the source `run`.
7. In `claude-facts.ts`, parse the JSON file with a strict `zod` schema at the load, and export `claudeFacts`, `claudeFact` and `ClaudeFactName`. `claudeFact` parses one value with the given schema and throws a `Bug` with the name if it fails.
8. If a value cannot be found, or a value of steps 2 to 4 is not in this version, write a question into the file "docs/build/questions.md" as "AGENTS.md" tells. Do not write a guess.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the facts name one exact version and a source for each value` | `src/controller/harnesses/claude-facts.test.ts` | `claudeFacts.version` matches `^\d+\.\d+\.\d+$`. The names of `claudeFacts.values` are exactly the 20 names of steps 2 to 6, and `claudeFact("bin", z.string())` is `claude`. |
| `a fact without a source is refused` | same | The schema refuses a copy of the file with the `source` of `bin` removed, and a copy with the `source` `memory`. |

**Acceptance**

```sh
bun test src/controller/harnesses/claude-facts.test.ts
MINDHEAD_ALLOW_PUBLIC=1 sh scripts/dev/read-claude-facts.sh "$(python3 -c 'import json;print(json.load(open("src/controller/harnesses/claude-facts.json"))["version"])')" | head -1
bun run check
```

Expected: `2 pass`, `0 fail`; a line that starts with the version of the facts file; exit code 0.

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
- Files: create `src/testing/registry-server.ts`; create `src/testing/scripted-package.ts`; create `src/testing/registry-server.test.ts`
- Gives:
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>`
  - `RegistryServer` in `src/testing/registry-server.ts`: `interface RegistryServer { url: string; requests(): { method: string; path: string }[]; publish(name: string, version: string, files: Record<string, string>, options?: PublishOptions): void; setMode(mode: RegistryMode): void; stop(): Promise<void> }`
  - `PublishOptions` in `src/testing/registry-server.ts`: `type PublishOptions = { publishedAt?: number | null; integrity?: string | null }`
  - `RegistryMode` in `src/testing/registry-server.ts`: `type RegistryMode = "ok" | "hang" | "error" | "cut" | { latest: string }`
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>`
  - `SCRIPTED_PACKAGE` in `src/testing/scripted-package.ts`: `const SCRIPTED_PACKAGE: BuiltInHarness`
- Uses:
  - `servePackage` in `src/testing/download-server.ts`: `servePackage(server: DownloadServer, name: string, version: string, files: Record<string, string>): { integrity: string }` (M1-S3-T06)
  - `startDownloadServer` in `src/testing/download-server.ts`: `startDownloadServer(options?: { tls?: TestCertificate }): Promise<DownloadServer>` (M1-S3-T06)
  - `SCRIPTED` in `src/testing/scripted-harness/definition.ts`: `const SCRIPTED: BuiltInHarness` (M3-S3-T02b)
  - `BuiltInHarness` in `src/controller/harnesses/definitions.ts`: `type BuiltInHarness = { definition: HarnessDefinition; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `buildScripted` in `src/testing/scripted-harness/definition.ts`: `buildScripted(): Promise<BuiltInHarness>` (M3-S3-T02b)

**Goal.** Tests get harness packages from a real HTTP server on the loopback address that a test fully controls.

**Steps**
1. In `registry-server.ts`, export `startRegistryServer`. It starts one `startDownloadServer` for the archives, and a `Bun.serve` on `127.0.0.1` with the port of the options, or a free one. The front records each request in `requests` with its method and its decoded path, and passes a path that ends in `.tgz` to the download server.
2. `publish` calls `servePackage` with the files, and keeps for the package: the version, the integrity value that `servePackage` returned, the time (now if `publishedAt` is absent) and the field `bin` of the file "package.json". An `integrity` text replaces the calculated value. The newest call decides `dist-tags.latest`.
3. `GET /<name>`, also with `%2f` in the name, gives `name`, `dist-tags.latest`, `versions[<v>]` with `name`, `version`, `bin`, `dist.tarball` (an address of the front) and `dist.integrity`, and `time[<v>]` as an ISO date. `publishedAt: null` omits the time, and `integrity: null` omits the integrity value. An unknown name gives status 404.
4. `setMode`: `hang` never answers; `error` gives status 500; `cut` gives the first 20 characters of the JSON text with status 200; `{ latest }` gives this text as `dist-tags.latest`; `ok` is the start value.
5. In `scripted-package.ts`, export `SCRIPTED_PACKAGE`: `definition` is that of `SCRIPTED` with `id` `scripted-package`, `npm` `mindhead-scripted-harness`, `bin` `scripted`, `args` `[]`, and without `install` and `seed`. `updateOff` and `fixtures` are those of `SCRIPTED`.
6. Export `publishScriptedHarness`. The program text is the value of `seed` of `buildScripted()`. `replace` replaces each `from` by `to` in it, and throws a `Bug` if `from` is absent. The package has the program `scripted.js`: it prints the version for `--version`, else it imports the program text. With `cutPrompt`, it first removes one character from the start of the last argument.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `a package manager installs a package from the stand-in` | `src/testing/registry-server.test.ts` | After `publishScriptedHarness(server, "1.0.0")`, `bun add --registry <url> --cwd <temporary directory> mindhead-scripted-harness@1.0.0` ends with exit code 0, and `node_modules/.bin/scripted --version` prints `1.0.0`. |
| `a wrong integrity value stops an installation` | same | The same command for a package with `integrity` set to `sha512-` and the base64 text of 64 zero bytes ends with an exit code that is not 0. |
| `the modes hang, error and cut have their effect` | same | In `hang`, a `fetch` with `AbortSignal.timeout(100)` is rejected. In `error`, the status is 500. In `cut`, `JSON.parse` of the body throws. |

**Acceptance**

```sh
bun test src/testing/registry-server.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The server binds only `127.0.0.1` and records each request.
- [ ] No test of this file contacts a public address.

### M3-S6-T03 Ask the package registry for the newest version

- Size: small
- Depends on: M3-S6-T02
- Implements: HRN-16, HRN-17, TST-64
- Read: docs/build/conventions.md section 5.1
- Files: create `src/controller/harnesses/registry-query.ts`; create `src/controller/harnesses/registry-query.test.ts`
- Gives:
  - `readNewestVersion` in `src/controller/harnesses/registry-query.ts`: `readNewestVersion(registry: string, packageName: string, clock: Clock): Promise<Outcome<PackageVersion, RegistryRefusal>>`
  - `readExactVersion` in `src/controller/harnesses/registry-query.ts`: `readExactVersion(registry: string, packageName: string, version: string, clock: Clock): Promise<Outcome<PackageVersion, RegistryRefusal>>`
  - `PackageVersion` in `src/controller/harnesses/registry-query.ts`: `type PackageVersion = { version: string; integrity: string; publishedAt: number | null }`
  - `RegistryRefusal` in `src/controller/harnesses/registry-query.ts`: `type RegistryRefusal = "bad_version" | "no_integrity" | "refused"`
  - `EXACT_VERSION` in `src/controller/harnesses/registry-query.ts`: `const EXACT_VERSION: RegExp // ^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$`
  - `packageParts` in `src/controller/harnesses/registry-query.ts`: `packageParts(npm: string): { name: string; version?: string }`
- Uses:
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` (M3-S6-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** One function asks the package registry for the newest version of a package and gives one of three results.

**Steps**
1. Export `readNewestVersion`. It gets `<registry>/<package name>` with `fetch`, with `/` in the name written as `%2f`. The registry address can end with `/` or not. `REGISTRY_TIME_LIMIT_MS = 10_000 // HRN-17` limits the full answer, on the given `Clock`; at the limit, end the request with an `AbortController`.
2. Check the body with a `zod` schema that needs `dist-tags.latest`, `versions` and permits unknown fields. Accept `dist-tags.latest` only if it matches `EXACT_VERSION`. Else give `failure("bad_version", "The package registry gave no exact version.")` with the received text in `externalText` through `outsideText(text, "service")`, cut to 100 characters.
3. If `versions[<v>].dist.integrity` is absent or does not match `^sha512-[A-Za-z0-9+/]+={0,2}$`, give `failure("no_integrity", ...)` (TST-64). An absent `time[<v>]`, or one that is not a date, gives `publishedAt: null`.
4. A status of 400 to 499 gives `failure("refused", ...)`. No answer at the limit gives `unknown("timeout", ...)`. A closed connection gives `unknown("connection_lost", ...)`. A status of 500 or more, or a body that the schema refuses, gives `unknown("bad_answer", ...)`.
5. Export `readExactVersion`: the same request and the same checks for the given version in place of `dist-tags.latest`. A version that `versions` does not have gives `failure("refused", ...)`.
6. Export `packageParts`: the part after the last `@` is the version, unless this `@` is the first character. `@example/tool@1.2.3` gives `{ name: "@example/tool", version: "1.2.3" }`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-16: an answer that is not an exact version is refused` | `src/controller/harnesses/registry-query.test.ts` | With `setMode({ latest: "latest; rm -rf /" })`, then with `^1.0.0`, the result is `failure` `bad_version`, and `externalText.text` is the received text. |
| `HRN-17: a registry without an answer gives unknown after 10 seconds` | same | In the mode `hang`, after `advance(9_999)` of the `TestClock` the promise is still open. After `advance(1)` it gives `unknown` `timeout`. |
| `HRN-17: an error of the server is not known` | same | The modes `error` and `cut` each give `unknown` `bad_answer`. A stopped server gives `unknown` `connection_lost`. |
| `TST-64: a version without an integrity value is refused` | same | A version that was published with `integrity: null` gives `failure` `no_integrity`. |
| `HRN-16: a package name keeps its scope` | same | `packageParts("@example/tool")` is `{ name: "@example/tool" }`, `packageParts("@example/tool@1.2.3")` has the version `1.2.3`, and `packageParts("tool@latest")` has the version `latest`. |

**Acceptance**

```sh
bun test src/controller/harnesses/registry-query.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two functions write nothing to the store and start no build.
- [ ] An absent publication time is `null` in the result.

### M3-S6-T04 Record the versions of a harness

- Size: medium
- Depends on: M3-S6-T03
- Implements: TST-63
- Read: docs/specs/interfaces/data-model.md section 4 table 2, the row "Harness version"
- Files: change `src/shared/records/hosts.ts`; change `src/shared/records/all-kinds.ts`; create `src/controller/harnesses/version-store.ts`; create `src/controller/harnesses/version-store.test.ts`
- Gives:
  - `HarnessVersionRecord` in `src/shared/records/hosts.ts`: `type HarnessVersionRecord = { harness: string; version: string; integrity: string; publishedAt: number | null; firstFoundAt: number; state: VersionState; current: boolean; exception: boolean; tests: HarnessTestResult[]; lock?: string; approvedAt?: number; approvedFor?: ApprovedFor }`
  - `ApprovedFor` in `src/shared/records/hosts.ts`: `type ApprovedFor = { definitionHash: string; productVersion: string }`
  - `VersionState` in `src/shared/records/hosts.ts`: `type VersionState = "waiting" | "testing" | "approved" | "failed"`
  - `HarnessTestName` in `src/shared/records/hosts.ts`: `type HarnessTestName = "installation" | "start" | "task_prompt" | "continuation" | "continuation_from_current" | "model_option" | "skills" | "status"`
  - `HarnessTestResult` in `src/shared/records/hosts.ts`: `type HarnessTestResult = { test: HarnessTestName; result: "ok" | "fail" | "not_known" | "not_applicable"; cause: string; at: number }`
  - `harnessAnswerKind` in `src/shared/records/hosts.ts`: `const harnessAnswerKind: RecordKind<{ harness: string; lastAnswerAt?: number; newest?: string; lastFailure?: { at: number; cause: string } }>`
  - `recordFoundVersion` in `src/controller/harnesses/version-store.ts`: `recordFoundVersion(store: Store, harnessId: string, found: PackageVersion, now: number): Promise<Outcome<"new" | "known", "integrity_changed">>`
  - `listVersions` in `src/controller/harnesses/version-store.ts`: `listVersions(store: Store, harnessId: string): { version: string; record: HarnessVersionRecord }[]`
  - `readVersion` in `src/controller/harnesses/version-store.ts`: `readVersion(store: Store, harnessId: string, version: string): Found<HarnessVersionRecord>`
  - `readCurrentVersion` in `src/controller/harnesses/version-store.ts`: `readCurrentVersion(store: Store, harnessId: string): Found<{ version: string; record: HarnessVersionRecord }>`
  - `changeVersion` in `src/controller/harnesses/version-store.ts`: `changeVersion(store: Store, harnessId: string, version: string, change: Partial<Omit<HarnessVersionRecord, "integrity" | "current">>): Promise<Outcome<true, "absent">>`
  - `makeCurrent` in `src/controller/harnesses/version-store.ts`: `makeCurrent(store: Store, harnessId: string, version: string, change: Partial<Omit<HarnessVersionRecord, "integrity" | "current">>): Promise<Outcome<true, "absent">>`
- Uses:
  - `HarnessVersionRecord` in `src/shared/records/hosts.ts`: `type HarnessVersionRecord = { harness: string; version: string; tests: Record<string, "pass" | "fail">; current: boolean; publishedAt?: number; exception: boolean; integrity?: string; registryAnswerAt?: number } // const harnessVersionKind` (M0-S3-T02)
  - `harnessVersionKind` in `src/shared/records/hosts.ts`: `const harnessVersionKind: RecordKind<HarnessVersionRecord>` (M0-S3-T02)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `PackageVersion` in `src/controller/harnesses/registry-query.ts`: `type PackageVersion = { version: string; integrity: string; publishedAt: number | null }` (M3-S6-T03)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)

**Goal.** The store has one record for each harness version, and its integrity value never changes.

**Steps**
1. In `hosts.ts`, replace the schema of `harnessVersionKind` (the key stays `[harness, version]`) by the fields of `HarnessVersionRecord`, and export its type and the types that it uses. Change the test records of the earlier tests to the new form. The fields `firstFoundAt`, `state`, `lock`, `approvedAt` and `approvedFor` are an addition to the specification.
2. Add the record kind `harnessAnswerKind` with the name "harnessAnswer" and the key `[harness]`, and put it into `ALL_RECORD_KINDS`. It has the last answer of the package registry for one harness (addition to the specification: table 2 of Data model has this time in the record of a version).
3. In `version-store.ts`, export `recordFoundVersion`. For a new version it writes a record with the three values of `found`, `firstFoundAt` `now`, `state` `waiting`, `current` and `exception` `false` and `tests` `[]`, and gives `new`. For the same version with the same integrity value it changes nothing and gives `known`.
4. If the version is there with a different integrity value, `recordFoundVersion` changes nothing and gives `failure("integrity_changed", "The package <version> changed after its first record.")` (TST-63).
5. Export the read functions `listVersions` (the newest `firstFoundAt` first), `readVersion` and `readCurrentVersion`, and `changeVersion`, which replaces the given fields in one transaction. Its type permits no change of `integrity` and `current`, and it keeps the two key fields.
6. Export `makeCurrent`: one transaction removes the mark `current` from the present version of the harness, sets it on the given one, and applies the change.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-63: a changed integrity value does not replace the recorded one` | `src/controller/harnesses/version-store.test.ts` | Record 1.0.0 two times with two integrity values. The second result is `failure` `integrity_changed`, and `readVersion` still gives the first value. |
| `TST-63: a new version waits and is not current` | same | After `recordFoundVersion` with `now` 5000, the record has `state` `waiting`, `current` `false` and `firstFoundAt` 5000. The second call gives `known`. |
| `TST-63: one version is current` | same | After `makeCurrent` for 1.0.0 and then for 1.1.0, exactly one record of `listVersions` has `current` `true`, and `readCurrentVersion` gives 1.1.0. After a new `openStore` on the same directory the answers are the same. |

**Acceptance**

```sh
bun test src/controller/harnesses/version-store.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No function changes a recorded integrity value.
- [ ] The mark `current` changes in `makeCurrent` only.

### M3-S6-T04b Ask for new versions at a start and each 24 hours

- Size: small
- Depends on: M3-S6-T04
- Implements: HRN-15, HRN-18, HRN-51
- Secondary: TST-63
- Read: docs/specs/agents/harnesses.md section 4.3
- Files: create `src/controller/harnesses/discovery.ts`; change `src/controller/components/start-controller.ts`; create `src/controller/harnesses/discovery.test.ts`
- Gives:
  - `HarnessDiscovery` in `src/controller/harnesses/discovery.ts`: `class HarnessDiscovery { constructor(deps: { store: Store; clock: Clock; harnesses: HarnessSet; registry: () => string; onAnswer: (harnessId: string) => void }); start(): void; askNow(harnessId?: string): Promise<void>; stop(): void }`
  - `Controller.discovery` in `src/controller/components/start-controller.ts`: `controller.discovery: HarnessDiscovery`
- Uses:
  - `readNewestVersion` in `src/controller/harnesses/registry-query.ts`: `readNewestVersion(registry: string, packageName: string, clock: Clock): Promise<Outcome<PackageVersion, RegistryRefusal>>` (M3-S6-T03)
  - `packageParts` in `src/controller/harnesses/registry-query.ts`: `packageParts(npm: string): { name: string; version?: string }` (M3-S6-T03)
  - `recordFoundVersion` in `src/controller/harnesses/version-store.ts`: `recordFoundVersion(store: Store, harnessId: string, found: PackageVersion, now: number): Promise<Outcome<"new" | "known", "integrity_changed">>` (M3-S6-T04)
  - `listVersions` in `src/controller/harnesses/version-store.ts`: `listVersions(store: Store, harnessId: string): { version: string; record: HarnessVersionRecord }[]` (M3-S6-T04)
  - `harnessAnswerKind` in `src/shared/records/hosts.ts`: `const harnessAnswerKind: RecordKind<{ harness: string; lastAnswerAt?: number; newest?: string; lastFailure?: { at: number; cause: string } }>` (M3-S6-T04)
  - `HarnessSet` in `src/controller/harnesses/definitions.ts`: `interface HarnessSet { get(id: string): Outcome<KnownHarness, "harness-not-known" | "harness-not-complete">; list(): KnownHarness[]; refused: { id: string; element: string; cause: string }[] }` (M3-S3-T01)
  - `Controller.settings` in `src/controller/components/start-controller.ts`: `settings: SettingsFile` (M1-S5-T12c)
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` (M3-S6-T02)
  - `SCRIPTED_PACKAGE` in `src/testing/scripted-package.ts`: `const SCRIPTED_PACKAGE: BuiltInHarness` (M3-S6-T02)
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `Controller` in `src/controller/components/start-controller.ts`: `type Controller = { directories: MindheadDirectories; store: Store; logger: Logger; registry: SecretRegistry; problems: Problems; hosts: HostService; projects: ProjectService; refresher: Refresher; lifecycle: LifecycleDeps; clock: Clock; ids: IdSource; stop(): Promise<void> }` (M3-S1-T02)

**Goal.** The controller asks for new versions at the correct times and records the exact version with its integrity value before any download.

**Steps**
1. In `discovery.ts`, export `HarnessDiscovery`. `askNow` calls `readNewestVersion` one time for each harness of `harnesses.list()` that has `npm`, or only for the given one. The package name is `packageParts(npm).name`. A definition without `npm` gets no request.
2. A `success` goes to `recordFoundVersion`, and writes `lastAnswerAt` and `newest` into the record of `harnessAnswerKind`; `lastFailure` goes away. After it, call `onAnswer(harnessId)`.
3. A `failure` or an `unknown` writes only `lastFailure` with the present time and the cause as text: the reason or the unknown cause, for example `timeout`. `lastAnswerAt` and the known versions stay (HRN-17, HRN-18). A `failure` of `recordFoundVersion` is also written so.
4. `start` calls `askNow` and sets a timer of `DISCOVERY_INTERVAL_MS = 24 * 3_600_000 // HRN-51` on the given `Clock`, which calls `askNow` and sets itself again. `stop` ends the timer.
5. In `start-controller.ts`, make `controller.discovery` after the store and the harness definitions, with the setting `build.registry` for `registry` and an empty function for `onAnswer`. Call its `start` without a wait for the answers, and `stop` in the stop of the controller.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-15: each start and each command ask one time for each harness` | `src/controller/harnesses/discovery.test.ts` | With `SCRIPTED_PACKAGE` and a copy with the identifier `second` and the package `second-package`, `start` gives two requests at the registry, one for each package name. `askNow()` gives two more, and `askNow("second")` gives one more. |
| `HRN-51: the question repeats every 24 hours` | same | After `start`, three times `advance(24 * 3_600_000)` with a wait for the answers give three more requests for each harness. |
| `HRN-18: the last answer and a later failure stay visible` | same | One answer at the time 1000, then the mode `hang` and the limit of 10 seconds. The record has `lastAnswerAt` 1000 and `lastFailure.cause` `timeout`, and `listVersions` still has 1.0.0. |
| `TST-63: the version is recorded before a download` | same | After `askNow`, the record of 1.0.0 has the integrity value of the registry, and no path in `requests()` ends with `.tgz`. |

**Acceptance**

```sh
bun test src/controller/harnesses/discovery.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The start of the controller does not wait for the package registry.
- [ ] A failed question deletes no version.

**Common mistakes.** Do not read `lastFailure` as "no new version". The two are different facts.

### M3-S6-T05 Resolve the lock file of a harness version

- Size: small
- Depends on: M3-S6-T04
- Implements: none
- Secondary: TST-48
- Read: docs/specs/hosts/images.md sections 4.1, 4.2 and 4.5; docs/specs/quality/testing.md section 4 "Downloads of the image builds"
- Files: create `src/controller/harnesses/package-lock.ts`; create `src/controller/harnesses/package-lock.test.ts`
- Gives:
  - `resolvePackageLock` in `src/controller/harnesses/package-lock.ts`: `resolvePackageLock(deps: { store: Store; engine: EngineAccess; baseImage: string; registry: string; network?: string; ids: IdSource }, harnessId: string, packageName: string, version: string): Promise<Outcome<string, "integrity_changed" | "resolve_failed">>`
- Uses:
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `changeEngine` in `src/controller/engine-results/engine.ts`: `changeEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `EngineAccess` in `src/controller/engine-results/engine.ts`: `type EngineAccess = { kind: EngineKind; program: string; route: HostRoute; clock: Clock; observe?: (argv: readonly string[], timeLimitMs: number | null) => void }` (M1-S1-T07)
  - `readVersion` in `src/controller/harnesses/version-store.ts`: `readVersion(store: Store, harnessId: string, version: string): Found<HarnessVersionRecord>` (M3-S6-T04)
  - `changeVersion` in `src/controller/harnesses/version-store.ts`: `changeVersion(store: Store, harnessId: string, version: string, change: Partial<Omit<HarnessVersionRecord, "integrity" | "current">>): Promise<Outcome<true, "absent">>` (M3-S6-T04)
  - `recordFoundVersion` in `src/controller/harnesses/version-store.ts`: `recordFoundVersion(store: Store, harnessId: string, found: PackageVersion, now: number): Promise<Outcome<"new" | "known", "integrity_changed">>` (M3-S6-T04)
  - `makeFakeEngine` in `src/testing/fake-engine/fake-engine.ts`: `makeFakeEngine(kind: "podman" | "docker"): Promise<FakeEngine>` (M1-S1-T05)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)

**Goal.** Each host installs the same packages, also the platform packages, because the controller keeps one lock file for each harness version.

**Steps**
1. Export `resolvePackageLock`. If the version record has `lock`, return it and start no container.
2. Else run one container with `changeEngine` and `run`, `--rm`, `--name`, `mindhead-helper-<10 random hexadecimal digits>`, `--user=59000:59000`, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--read-only`, `--tmpfs=/tmp`, `--network=<network>` if it is given, then the base image, `sh`, `-c` and the script of the next step. The time limit is 300000 ms (addition to the specification).
3. The script is `mkdir /tmp/p && cd /tmp/p && printf %s "$0" > package.json && HOME=/tmp npm install --package-lock-only --ignore-scripts --no-audit --no-fund --registry "$1" >&2 && cat package-lock.json`. Its arguments are `{"name":"mindhead-harness","version":"1.0.0","dependencies":{"<package name>":"<version>"}}` and the registry. It installs nothing.
4. Read `packages` of the output with a `zod` schema. If `packages["node_modules/<package name>"].integrity` differs from the recorded value, or an entry other than `""` has no `integrity`, give `failure("integrity_changed", ...)` with the name of the package.
5. An exit code that is not 0 gives `failure("resolve_failed", ...)` with the last 2000 characters of the error output in `externalText`. An output that is no lock file gives `unknown("bad_answer", ...)`. After an `unknown`, run `rm --force <name of the container>` one time.
6. Store the text with `changeVersion` in the field `lock`, one time, on the first host. Each later host uses this text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-48: the lock file must agree with the record` | `src/controller/harnesses/package-lock.test.ts` | With `makeFakeEngine` and a rule for `run` that prints a lock file: the recorded integrity value gives `success`, a different one gives `failure` `integrity_changed`, and a platform package without `integrity` gives the same failure with its name. |
| `TST-48: the lock file is resolved one time` | same | Two calls for one version give the same text, and `calls()` has one `run`. |
| `TST-48: a container without an answer is not known` | same | A rule with `hang: true` and the time limit give `unknown` `timeout`. The record has no `lock`, and the last call of the engine is `rm --force` with the name of the container. |
| `TST-48: a refused resolution shows its text` | same | A rule with exit code 1 and the error text `npm error 404` gives `failure` `resolve_failed` with this text in `externalText.text`. |

**Acceptance**

```sh
bun test src/controller/harnesses/package-lock.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The lock text of a version is written one time.
- [ ] The container gets no volume, no environment variable of the controller and no socket.

**Common mistakes.** The integrity value of the main package does not cover its optional platform packages, for example `@anthropic-ai/claude-code-linux-x64`. The lock file does.

### M3-S6-T05b Build a harness image from the lock file

- Size: medium
- Depends on: M3-S6-T05
- Implements: TST-48
- Read: docs/specs/hosts/images.md sections 4.1, 4.2 and 4.5
- Files: create `images/harness/Containerfile`; create `src/controller/images/harness-image.ts`; change `src/controller/images/image-files.ts`; change `src/controller/images/image-set.ts`; create `src/controller/harnesses/version-image.ts`; create `tests/e2e/harness-package.test.ts`
- Gives:
  - `HarnessPackage` in `src/controller/images/harness-image.ts`: `type HarnessPackage = { id: string; version: string; packageName: string; bin: string; lock: string }`
  - `harnessImageDefinition` in `src/controller/images/harness-image.ts`: `harnessImageDefinition(from: string, harness: HarnessPackage, settings: BuildSettings): ImageDefinition`
  - `ImageSet` in `src/controller/images/image-set.ts`: `type ImageSet = { base: string; helper: string; workspace: string; harness?: string; built: ImageType[] }`
  - `ImageSetRequest` in `src/controller/images/image-set.ts`: `type ImageSetRequest = { hostId: string; engine: EngineAccess; settings: BuildSettings; programs: MindheadFiles; pins?: Pins; signal?: AbortSignal; onProgress: (progress: ImageProgress) => void; custom?: StoredCustomImage; harness?: HarnessPackage }`
  - `ensureVersionImages` in `src/controller/harnesses/version-image.ts`: `ensureVersionImages(deps: VersionImageDeps, hostId: string, harness: KnownHarness, version: string, custom?: StoredCustomImage): Promise<Outcome<VersionImages, VersionImageRefusal>>`
  - `VersionImageDeps` in `src/controller/harnesses/version-image.ts`: `type VersionImageDeps = Pick<LifecycleDeps, "store" | "ids" | "hostOf"> & Pick<LifecycleParts, "builder" | "images">`
  - `VersionImages` in `src/controller/harnesses/version-image.ts`: `type VersionImages = { workspace: string; helper: string; harness: string }`
  - `VersionImageRefusal` in `src/controller/harnesses/version-image.ts`: `type VersionImageRefusal = "installation_failed" | "integrity_changed" | "absent"`
- Uses:
  - `ImageSetRequest` in `src/controller/images/image-set.ts`: `type ImageSetRequest = { hostId: string; engine: EngineAccess; settings: BuildSettings; programs: MindheadFiles; pins?: Pins; signal?: AbortSignal; onProgress: (progress: ImageProgress) => void; custom?: StoredCustomImage }` (M2-S11-T03)
  - `ensureWorkspaceImages` in `src/controller/images/image-set.ts`: `ensureWorkspaceImages(builder: ImageBuilder, request: ImageSetRequest): Promise<ImageResult<ImageSet>>` (M1-S3-T15)
  - `StoredCustomImage` in `src/shared/custom-image.ts`: `type StoredCustomImage = { name: string; digest: string; at: number }` (M1-S4-T04)
  - `LifecycleParts` in `src/controller/lifecycle/open-lifecycle.ts`: `type LifecycleParts = { clock: Clock; ids: IdSource; hosts: HostService; projects: ProjectRecords; refresher: Refresher; builder: ImageBuilder; images(host: LifecycleHost): Outcome<ProductBuild, string>; accessOf: HostServiceDeps["accessOf"]; agent: AgentCommands }` (M2-S11-T01)
  - `openE2eLifecycle` in `src/testing/e2e-lifecycle.ts`: `openE2eLifecycle(target: E2eTarget, options?: { change?(parts: LifecycleParts): Partial<LifecycleParts>; env?: Record<string, string> }): Promise<E2eLifecycle>` (M2-S11-T02b)
  - `HELPER_CONTAINERFILE` in `src/controller/images/image-files.ts`: `const HELPER_CONTAINERFILE: string` (M1-S3-T01)
  - `resolvePackageLock` in `src/controller/harnesses/package-lock.ts`: `resolvePackageLock(deps: { store: Store; engine: EngineAccess; baseImage: string; registry: string; network?: string; ids: IdSource }, harnessId: string, packageName: string, version: string): Promise<Outcome<string, "integrity_changed" | "resolve_failed">>` (M3-S6-T05)
  - `readVersion` in `src/controller/harnesses/version-store.ts`: `readVersion(store: Store, harnessId: string, version: string): Found<HarnessVersionRecord>` (M3-S6-T04)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` (M3-S6-T02)
  - `buildFailureText` in `src/shared/build-failure.ts`: `buildFailureText(report: BuildReport): { what: string; cause: string; nextStep: string; output: string[] }` (M1-S3-T14)

**Goal.** A host installs exactly the package that the controller recorded and stops the build if one byte differs.

**Steps**
1. Create `images/harness/Containerfile`: `ARG FROM_IMAGE`, `FROM ${FROM_IMAGE}`, `ARG REGISTRY`, `ARG HARNESS_BIN`, `USER 0`, `COPY package.json package-lock.json install.sh /opt/mindhead/harness/`, and `RUN sh /opt/mindhead/harness/install.sh "$REGISTRY" "$HARNESS_BIN"`. In `image-files.ts`, add the constant `HARNESS_CONTAINERFILE` in the same form as `HELPER_CONTAINERFILE`.
2. In `harness-image.ts`, export `harnessImageDefinition`. Its files are the Containerfile, "package.json" with the one dependency, "package-lock.json" with `lock`, and "install.sh". Its labels are `mindhead.harness` (the identifier) and `mindhead.version`. The lock file is thus a part of the image name.
3. The text of `install.sh` runs `npm ci --omit=dev --no-audit --no-fund --registry "$1"` in `/opt/mindhead/harness` and links `/opt/mindhead/harness/node_modules/.bin/$2` to `/opt/mindhead/bin/$2`. If `npm` fails and its output contains `EINTEGRITY`, it prints `mindhead-cause: hash_not_correct`. It then exits with 1.
4. In `image-set.ts`, give the request the field `harness`. With it, make the harness image from the base image, and the workspace image from the harness image, also with `custom`: then the harness image takes the place of the base image. Without it, nothing changes. The result has the name of the harness image.
5. In `version-image.ts`, export `ensureVersionImages`. It gets the host with `hostOf` and the build values with `images(host)`, and reads the version record (`absent` if there is none). It makes the base image with `ensureWorkspaceImages` without a harness, calls `resolvePackageLock` with it, and calls `ensureWorkspaceImages` with the harness and `custom`.
6. Map a build `failure` of type `harness` to `failure("installation_failed", ...)`. Its message is the `what` and `cause` of `buildFailureText`, and `externalText` has the output lines. For the cause `hash_not_correct` the message ends with `Do not continue. Tell the owner of the server.` An `unknown` stays `unknown`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-48: a package that differs from its recorded value stops the build` | `tests/e2e/harness-package.test.ts` | `openE2eLifecycle` has the registry and the network `host` in its `images` part. Build 1.0.0, remove its harness image, publish 1.0.0 again with `replace` of `scripted> ` by `changed> `, and build again. The result is `failure` `installation_failed`, its message has `Do not continue.`, and `images` of the engine has no image with the calculated name. |
| `TST-48: a package that matches gives an image with its version` | same | `inspect` of the harness image shows the labels `mindhead.harness=scripted-package` and `mindhead.version=1.0.0`. `scripted --version` in a container of the workspace image prints `1.0.0`. |

**Acceptance**

```sh
bun test tests/e2e/harness-package.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The Containerfile has no version number of a harness and no `npm install`.
- [ ] The program of the harness is below `/opt/mindhead` (IMG-2).

**Out of scope.** The choice of the version that is current (M3-S6-T06, M3-S6-T11).

### M3-S6-T06 Run the harness tests and approve a version

- Size: small
- Depends on: M3-S6-T05b
- Implements: HRN-19, HRN-22, HRN-52
- Read: docs/specs/agents/harnesses.md section 4.3 with table 2
- Files: create `src/controller/harnesses/harness-tests.ts`; create `src/controller/harnesses/harness-tests.test.ts`
- Gives:
  - `HARNESS_TESTS` in `src/controller/harnesses/harness-tests.ts`: `const HARNESS_TESTS: readonly HarnessTestName[] // the eight names in the sequence of table 2 of Harnesses`
  - `HarnessTestContext` in `src/controller/harnesses/harness-tests.ts`: `type HarnessTestContext = { controllerId: string; hostId: string; engine: HostEngine; harness: KnownHarness; version: string; image: string; currentImage?: string; clock: Clock; ids: IdSource }`
  - `HarnessTestSteps` in `src/controller/harnesses/harness-tests.ts`: `type HarnessTestSteps = Record<HarnessTestName, (context: HarnessTestContext) => Promise<Outcome<"passed" | "not_applicable", string>>>`
  - `HarnessTestDeps` in `src/controller/harnesses/harness-tests.ts`: `type HarnessTestDeps = { controllerId: string; store: Store; clock: Clock; ids: IdSource; hosts(): TestHost[]; engineOf(hostId: string): Outcome<HostEngine, string>; images(hostId: string, harness: KnownHarness, version: string): Promise<Outcome<{ workspace: string }>>; steps: HarnessTestSteps }`
  - `testVersion` in `src/controller/harnesses/harness-tests.ts`: `testVersion(deps: HarnessTestDeps, harness: KnownHarness, version: string): Promise<Outcome<HarnessTestResult[], "no_host" | "test_failed" | "absent">>`
  - `selectTestHost` in `src/controller/harnesses/harness-tests.ts`: `selectTestHost(hosts: readonly TestHost[]): Found<string>`
  - `TestHost` in `src/controller/harnesses/harness-tests.ts`: `type TestHost = { id: string; state: string }`
- Uses:
  - `HostEngine` in `src/controller/containers/host-engine.ts`: `interface HostEngine { read(args: string[]): EngineReply; change(args: string[], stdin?: string): EngineReply; inspect(kind: ObjectKind, name: string): InspectReply; readHostFile(path: string): FileReply; openStream(args: string[]): ByteProcess } // also run, facts of M2-S1-T01` (M2-S5-T06b)
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `HarnessTestName` in `src/shared/records/hosts.ts`: `type HarnessTestName = "installation" | "start" | "task_prompt" | "continuation" | "continuation_from_current" | "model_option" | "skills" | "status"` (M3-S6-T04)
  - `HarnessTestResult` in `src/shared/records/hosts.ts`: `type HarnessTestResult = { test: HarnessTestName; result: "ok" | "fail" | "not_known" | "not_applicable"; cause: string; at: number }` (M3-S6-T04)
  - `changeVersion` in `src/controller/harnesses/version-store.ts`: `changeVersion(store: Store, harnessId: string, version: string, change: Partial<Omit<HarnessVersionRecord, "integrity" | "current">>): Promise<Outcome<true, "absent">>` (M3-S6-T04)
  - `makeCurrent` in `src/controller/harnesses/version-store.ts`: `makeCurrent(store: Store, harnessId: string, version: string, change: Partial<Omit<HarnessVersionRecord, "integrity" | "current">>): Promise<Outcome<true, "absent">>` (M3-S6-T04)
  - `readCurrentVersion` in `src/controller/harnesses/version-store.ts`: `readCurrentVersion(store: Store, harnessId: string): Found<{ version: string; record: HarnessVersionRecord }>` (M3-S6-T04)
  - `listVersions` in `src/controller/harnesses/version-store.ts`: `listVersions(store: Store, harnessId: string): { version: string; record: HarnessVersionRecord }[]` (M3-S6-T04)
  - `runOperation` in `src/controller/store/run-operation.ts`: `runOperation<T>(store: Store, clock: Clock, request: { id: string; method: string; object: string; paramsHash: string }, action: () => Promise<Outcome<T>>): Promise<Outcome<T>>` (M0-S2-T11)
  - `newOperationId` in `src/shared/records/identifiers.ts`: `newOperationId(ids: IdSource, clock: Clock): string` (M0-S3-T01)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `recordFoundVersion` in `src/controller/harnesses/version-store.ts`: `recordFoundVersion(store: Store, harnessId: string, found: PackageVersion, now: number): Promise<Outcome<"new" | "known", "integrity_changed">>` (M3-S6-T04)

**Goal.** A version becomes the current version only after each harness test passes on a host of the person.

**Steps**
1. Export `HARNESS_TESTS`, the types and `selectTestHost`: `local` if its state is `online`, else the first host with the state `online`, else `ABSENT`.
2. Export `testVersion`. Without a host it gives `failure("no_host", "No host is online for the harness tests.")` and changes nothing. Else it runs inside `runOperation` with a new identifier for each run, the method `harness.test` and the object `<harness identifier>@<version>`.
3. It sets the state `testing` and empties `tests`. It calls `images` for the version, and for the current version if there is one (`currentImage`). A `failure` of the first is the result `fail` of the test `installation`, with its message as the cause.
4. Then it calls the steps in the sequence of `HARNESS_TESTS` and writes each `HarnessTestResult` to the record when the step ends. `passed` is `ok`, `not_applicable` stays, `failure` is `fail` with the message as the cause, `unknown` is `not_known`. Stop at the first `fail` or `not_known`.
5. After eight results that are `ok` or `not_applicable`, call `makeCurrent` with the state `approved` and the present time in `approvedAt`, in one transaction. A `fail` sets the state `failed` and gives `failure("test_failed", ...)`. A `not_known` sets `waiting` and gives the `unknown` of the step. In the two cases the current version stays.
6. A version that has the state `testing` after a restart of the controller gets a new run from the first test. The caller finds it with `listVersions`; no result of the earlier run stays.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-19: a version is not current before all tests pass` | `src/controller/harnesses/harness-tests.test.ts` | 1.0.0 is current. The sixth step for 1.1.0 waits for a promise of the test: `readCurrentVersion` gives 1.0.0. Open the store again and run with eight passed steps: it gives 1.1.0, and the record has eight results. |
| `HRN-22: each failed test keeps the current version` | same | For each of the eight names, a step with `failure("bad", "broken")` leaves 1.0.0 current. The last result has this name, `fail` and `broken`, and the state is `failed`. |
| `HRN-22: a test without a result keeps the current version` | same | A step with `unknown("timeout", ...)` leaves 1.0.0 current, the last result is `not_known`, and the state is `waiting`. |
| `HRN-52: the tests run on a host of the person` | same | With `local` online, the steps get `hostId` `local`. With `local` in the state `no_engine` and the hosts `a` `offline` and `b` `online`, they get `b`. With no online host the result is `failure` `no_host`, and no step runs. |

**Acceptance**

```sh
bun test src/controller/harnesses/harness-tests.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `not_known` never counts as `ok`.
- [ ] The steps come from the caller. This file starts no container.

**Out of scope.** The steps (M3-S6-T07 to M3-S6-T08c). The wait of 72 hours (M3-S6-T09).

### M3-S6-T07 Start a container for the harness tests

- Size: medium
- Depends on: M3-S6-T06
- Implements: HRN-21
- Read: docs/specs/agents/harnesses.md section 4.3; docs/specs/interfaces/data-model.md table 11
- Files: create `src/controller/harnesses/test-container.ts`; change `src/supervisor/main.ts`; change `src/controller/harnesses/definitions.ts`; change `src/testing/scripted-package.ts`; create `tests/e2e/harness-tests.test.ts`
- Gives:
  - `startTestContainer` in `src/controller/harnesses/test-container.ts`: `startTestContainer(context: HarnessTestContext, options?: { image?: string; home?: Uint8Array }): Promise<Outcome<TestContainer, string>>`
  - `TestContainer` in `src/controller/harnesses/test-container.ts`: `type TestContainer = HarnessControl & { name: string; exec(argv: string[], stdin?: Uint8Array): Promise<Outcome<{ exitCode: number; stdout: Uint8Array; stderr: string }>>; copyHome(): Promise<Outcome<Uint8Array>>; remove(): Promise<Outcome<true>> }`
  - `HarnessStart` in `src/controller/harnesses/test-container.ts`: `type HarnessStart = { prompt?: string; resume: boolean; model?: string; args?: string[] }`
  - `HarnessControl` in `src/controller/harnesses/test-container.ts`: `type HarnessControl = { openHarness(input: HarnessStart): Promise<Outcome<true>>; closeHarness(): Promise<Outcome<true>>; type(text: string): Promise<Outcome<true>>; screen(): Promise<Outcome<string>>; waitForState(states: AgentState[], limitMs: number): Promise<Outcome<AgentStatus, "not_seen">> }`
  - `removeTestContainers` in `src/controller/harnesses/test-container.ts`: `removeTestContainers(engine: HostEngine, controllerId: string): Promise<Outcome<number>>`
  - `BuiltInHarness` in `src/controller/harnesses/definitions.ts`: `type BuiltInHarness = { definition: HarnessDefinition; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete"; test?: { env: Record<string, string>; permissionArgs: string[]; continued?: string } }`
- Uses:
  - `WorkspaceLink.onStateEvent` in `src/controller/transport/workspace-link.ts`: `onStateEvent(listener: (name: string, changes: StateChanges) => void): () => void` (M2-S6-T08b)
  - `WorkspaceLink.workspaceStatus` in `src/controller/transport/workspace-link.ts`: `readonly workspaceStatus: WorkspaceStatus` (M3-S1-T08c)
  - `SCRIPTED_PACKAGE` in `src/testing/scripted-package.ts`: `const SCRIPTED_PACKAGE: BuiltInHarness` (M3-S6-T02)
  - `HarnessTestContext` in `src/controller/harnesses/harness-tests.ts`: `type HarnessTestContext = { controllerId: string; hostId: string; engine: HostEngine; harness: KnownHarness; version: string; image: string; currentImage?: string; clock: Clock; ids: IdSource }` (M3-S6-T06)
  - `createContainer` in `src/controller/containers/create-container.ts`: `createContainer(engine: HostEngine, spec: ContainerSpec): Promise<Outcome<{ name: string }, CreateReason>>` (M2-S1-T05)
  - `startContainer` in `src/controller/containers/create-container.ts`: `startContainer(engine: HostEngine, name: string): Promise<Outcome<true, HostEngineRefusal>>` (M2-S1-T05)
  - `SUPERVISOR_COMMAND` in `src/controller/containers/main-container.ts`: `const SUPERVISOR_COMMAND: readonly string[] = ["tini", "--", "/opt/mindhead/bin/mindhead", "supervisor"]` (M2-S5-T05b)
  - `WorkspaceLink` in `src/controller/transport/workspace-link.ts`: `class WorkspaceLink { start(): void; close(): void; status(): LinkStatus; request(method: string, params: unknown, limitMs?: number): Promise<Outcome<unknown, RequestReason>>; readonly terminals: TerminalClients } // also constructor, sendData of M2-S5-T07` (M2-S5-T10b)
  - `requestChange` in `src/controller/transport/workspace-link.ts`: `requestChange(link: WorkspaceLink, method: string, params: unknown, op: string): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `requestRead` in `src/controller/transport/workspace-link.ts`: `requestRead(link: WorkspaceLink, method: string, params: unknown, tries: number): Promise<Outcome<unknown>>` (M2-S6-T05)
  - `OwnerGate` in `src/supervisor/owner-gate.ts`: `class OwnerGate { constructor(readRecord: () => Promise<Outcome<Found<OwnershipRecord>>>); check(controllerId: string | undefined): Promise<Outcome<true, "not_owner" | "no_record">>; owner(): Promise<Outcome<Found<OwnershipRecord>>> }` (M2-S9-T04)
  - `buildStartCommand` in `src/controller/harnesses/start-command.ts`: `buildStartCommand(harness: KnownHarness, input: { prompt?: string; resume: boolean; model?: string }): { argv: string[]; env: Record<string, string>; typed?: string }` (M3-S3-T02c)

**Goal.** A temporary container runs a harness with the supervisor, and it has nothing of the person and no network.

**Steps**
1. In `src/supervisor/main.ts`, give the word `supervisor` the option `--room <controller identifier>` (addition to the specification). With it, `OwnerGate` gets a function that returns an ownership record with this controller, and reads no file: a test container has no ownership volume.
2. In `definitions.ts`, add the optional field `test` to `BuiltInHarness`, and give it on with `KnownHarness`: the variables that point the harness to the test provider, the arguments that switch permission questions on, and a text that only a continued conversation shows (addition to the specification). `SCRIPTED_PACKAGE` gets `{ env: {}, permissionArgs: [], continued: "MINDHEAD-SCRIPTED-DONE 2" }`.
3. In `test-container.ts`, export `startTestContainer`. It calls `createContainer` with the name `mindhead-room-<10 random hexadecimal digits>`, the role `room`, the image, `SUPERVISOR_COMMAND` with `--room <controller identifier>`, `network` `{ kind: "none" }`, no volumes, `tmpfs` at `/home/agent`, `/workspace`, `/run` and `/tmp`, and an empty `env`.
4. Its limits are 2048 MiB, 2 processors and 512 processes (addition to the specification). Its labels are `mindhead.managed=1`, `mindhead.role=room` and `mindhead.room=<the 10 digits>`.
5. After `startContainer`, unpack `home` (a tar file) with `exec -i <name> tar -x -C /home/agent`, write the files of `seed`, and open a `WorkspaceLink` with `connect` in the container. A step that fails removes the container.
6. `openHarness` sends `term.open` with `requestChange`: the terminal `agent`, the directory `/workspace`, `argv` and `env` of `buildStartCommand` with `args` after `bin` and `test.env`, `statusInterface` of the definition, and `statusTested: true`. `closeHarness` sends `term.close` and waits for the state `exited`.
7. `waitForState` reads `agent()` of the `workspaceStatus` of the link at once and after each event `agent`. It gives the first status with one of the states, or `failure("not_seen", ...)` with the last state at the limit of the `Clock`. `type` sends `term.type` with the `generation` of `term.open` and `submit: false`. `screen` reads 2000 lines with `term.read` (`requestRead`).
8. `copyHome` gives the output of `tar -c -C /home/agent .`. `remove` closes the link and runs `rm --force <name>`. `removeTestContainers` does this for each container with the label `mindhead.role=room` whose command has `--room` with the given controller, and gives their number.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-21: the test container has nothing of the person` | `tests/e2e/harness-tests.test.ts` | Write a random text into the login file and the key file of the target, and add a project. `inspect` of the container shows no mount of the types `bind` and `volume` and the network mode `none`. `env` and `find /home/agent /workspace -type f -exec cat {} +` in the container do not contain the text or the project name. |
| `HRN-21: the harness runs in the test container` | same | `openHarness({ prompt: "hello", resume: false })` for the scripted package, then `waitForState(["idle"], 60_000)` gives `success`, and `screen()` contains `MINDHEAD-SCRIPTED-DONE 1`. |
| `HRN-21: no test container stays` | same | After `remove`, and after a container without `remove` and then `removeTestContainers`, `ps -a --filter label=mindhead.role=room` prints no container of this controller. |

**Acceptance**

```sh
bun test tests/e2e/harness-tests.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each function gives `unknown` if the engine or the link does not answer.
- [ ] The home directory of the person is in no parameter of `startTestContainer`.

### M3-S6-T07b Add the tests of start, prompt and continuation

- Size: small
- Depends on: M3-S6-T07
- Implements: none
- Secondary: HRN-21, HRN-22
- Read: docs/specs/agents/harnesses.md section 4.3 table 2
- Files: create `src/controller/harnesses/test-steps-run.ts`; change `tests/e2e/harness-tests.test.ts`
- Gives:
  - `basicTestSteps` in `src/controller/harnesses/test-steps-run.ts`: `const basicTestSteps: Pick<HarnessTestSteps, "installation" | "start" | "task_prompt" | "continuation" | "continuation_from_current">`
  - `textInHarness` in `src/controller/harnesses/test-steps-run.ts`: `textInHarness(container: TestContainer, text: string): Promise<Outcome<number>>`
- Uses:
  - `startTestContainer` in `src/controller/harnesses/test-container.ts`: `startTestContainer(context: HarnessTestContext, options?: { image?: string; home?: Uint8Array }): Promise<Outcome<TestContainer, string>>` (M3-S6-T07)
  - `TestContainer` in `src/controller/harnesses/test-container.ts`: `type TestContainer = HarnessControl & { name: string; exec(argv: string[], stdin?: Uint8Array): Promise<Outcome<{ exitCode: number; stdout: Uint8Array; stderr: string }>>; copyHome(): Promise<Outcome<Uint8Array>>; remove(): Promise<Outcome<true>> }` (M3-S6-T07)
  - `HarnessControl` in `src/controller/harnesses/test-container.ts`: `type HarnessControl = { openHarness(input: HarnessStart): Promise<Outcome<true>>; closeHarness(): Promise<Outcome<true>>; type(text: string): Promise<Outcome<true>>; screen(): Promise<Outcome<string>>; waitForState(states: AgentState[], limitMs: number): Promise<Outcome<AgentStatus, "not_seen">> }` (M3-S6-T07)
  - `removeTestContainers` in `src/controller/harnesses/test-container.ts`: `removeTestContainers(engine: HostEngine, controllerId: string): Promise<Outcome<number>>` (M3-S6-T07)
  - `HarnessTestSteps` in `src/controller/harnesses/harness-tests.ts`: `type HarnessTestSteps = Record<HarnessTestName, (context: HarnessTestContext) => Promise<Outcome<"passed" | "not_applicable", string>>>` (M3-S6-T06)
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)
  - `HARNESS_TESTS` in `src/controller/harnesses/harness-tests.ts`: `const HARNESS_TESTS: readonly HarnessTestName[] // the eight names in the sequence of table 2 of Harnesses` (M3-S6-T06)
  - `ensureVersionImages` in `src/controller/harnesses/version-image.ts`: `ensureVersionImages(deps: VersionImageDeps, hostId: string, harness: KnownHarness, version: string, custom?: StoredCustomImage): Promise<Outcome<VersionImages, VersionImageRefusal>>` (M3-S6-T05b)
  - `testVersion` in `src/controller/harnesses/harness-tests.ts`: `testVersion(deps: HarnessTestDeps, harness: KnownHarness, version: string): Promise<Outcome<HarnessTestResult[], "no_host" | "test_failed" | "absent">>` (M3-S6-T06)
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` (M3-S6-T02)

**Goal.** The first five harness tests of table 2 run against the real program.

**Steps**
1. Export `textInHarness`: how many times a text occurs in the output of `screen()`, with the line ends of the terminal removed. M3-S6-T08b adds the requests of the provider. Each step of this file starts its own container and removes it at its end, also after a failure.
2. `installation`: remove old test containers, then `exec([bin, "--version"])`. It passes if the output has the version as a word between spaces or line ends. Else the failure has the text `The program gives "<output>", expected <version>.`
3. `start`: `openHarness` without a prompt. It passes if `waitForState(["idle"], 60_000)` gives `idle`. A different state gives the failure `The harness is <state>: <message>.` A definition without `status` passes if the harness still runs after `waitForState(["exited"], 10_000)` gave `not_seen`.
4. `task_prompt`: the prompt is the line `--check "é" $HOME`, a line feed, and `second line <12 random letters>`. After `idle`, each of the two lines must occur exactly one time by `textInHarness`. Else the failure is `The line "<line>" is there <n> times.`
5. `continuation`: start with a prompt that has 12 random letters, wait for `idle`, `closeHarness`, then `openHarness({ resume: true })`, wait for `idle`, and send `go on` and Enter with `type`. After the next `idle` it passes if `textInHarness` finds the letters, or the text `test.continued`. Without `resume` in the definition, give `not_applicable`.
6. `continuation_from_current`: the same, but the first part runs in a container of `currentImage`, and `copyHome` goes into the container of the new image. Without `resume` or `currentImage`, give `not_applicable`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-21: the five steps pass for the scripted package` | `tests/e2e/harness-tests.test.ts` | Publish 1.0.0 and 1.1.0. For 1.1.0 with the image of 1.0.0 as `currentImage`, each of the five steps gives `success` with `passed`. |
| `HRN-22: a changed prompt fails its test` | same | For a package with `cutPrompt: true`, `task_prompt` gives `failure`, and its message contains `is there 0 times`. |
| `HRN-22: a program with a wrong version fails the installation` | same | The step gets the version `9.9.9` with the image of 1.0.0. Its message is `The program gives "1.0.0", expected 9.9.9.` |

**Acceptance**

```sh
bun test tests/e2e/harness-tests.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each step gives `unknown` if the engine or the link does not answer.
- [ ] After a passed and a failed step, no container with the role `room` stays.

**Common mistakes.** The text `go on` for the scripted harness ends at an empty line: send Enter two times.

### M3-S6-T08 Make the provider of the harness tests

- Size: small
- Depends on: M3-S6-T07b
- Implements: none
- Read: docs/build/conventions.md section 10.3; docs/specs/agents/harnesses.md section 4.3, the text after table 2
- Files: create `src/supervisor/test-provider/main.ts`; change `src/supervisor/main.ts`; create `src/supervisor/test-provider/main.test.ts`
- Gives:
  - `runTestProvider` in `src/supervisor/test-provider/main.ts`: `runTestProvider(port: number): { port: number; stop(): Promise<void> }`
  - `test-provider` in `src/supervisor/main.ts`: `/opt/mindhead/bin/mindhead test-provider --port <n>`
  - `TEST_PROVIDER_PORT` in `src/supervisor/test-provider/main.ts`: `const TEST_PROVIDER_PORT = 8099`
  - `ProviderControl` in `src/supervisor/test-provider/main.ts`: `type ProviderControl = { next: "text" | "hang" | 401 | 429 | 500 } | { next: "tool"; name: string; input: unknown }`
  - `ProviderRequests` in `src/supervisor/test-provider/main.ts`: `type ProviderRequests = { requests: { model: string; text: string }[] } // the answer of GET /control; text has the system texts and all message texts of the request`
- Uses:
  - `SUPERVISOR_WORDS` in `src/container/main.ts`: `const SUPERVISOR_WORDS: readonly string[]` (M2-S3-T02)
  - `runSupervisorProgram` in `src/supervisor/main.ts`: `runSupervisorProgram(argv: string[], env: Record<string, string | undefined>): Promise<number>` (M2-S3-T02)

**Goal.** A small server in the test container answers the requests of a harness with a text that is always the same, and can refuse a request.

**Steps**
1. Create `src/supervisor/test-provider/main.ts` with `runTestProvider`. It listens on `127.0.0.1` only; port 0 selects a free one. It is product code: it imports nothing from the test helpers. In `src/supervisor/main.ts`, the word `test-provider` starts it with `TEST_PROVIDER_PORT` or the value of `--port`.
2. `POST /v1/messages` answers in the public form of the Messages interface with the text `MINDHEAD-TEST-ANSWER`. Without `"stream": true`, it is one JSON object with `id`, `type` `message`, `role` `assistant`, `model`, `content`, `stop_reason` `end_turn` and `usage` with `input_tokens` and `output_tokens`.
3. With `"stream": true`, send the server-sent events `message_start`, `content_block_start`, `content_block_delta`, `content_block_stop`, `message_delta` and `message_stop` in this sequence, each with its JSON object.
4. `POST /control` with a `ProviderControl` sets the answer of the next request, and `text` follows it. `tool` gives a `tool_use` block with the name, the input and `stop_reason` `tool_use`. `hang` never answers. A number gives this status with `{ "type": "error", "error": { "type": ..., "message": "test refusal" } }`; the types are `authentication_error`, `rate_limit_error` and `api_error`.
5. `GET /control` gives `ProviderRequests`, without a header value. Each other path, also `/v1/messages/count_tokens`, gives status 404 with a JSON error of the type `not_found_error`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the provider gives the text in its two forms` | `src/supervisor/test-provider/main.test.ts` | A request without `stream` has `content[0].text` `MINDHEAD-TEST-ANSWER`. With `stream`, the names of the events are the six names of step 3 in this sequence. |
| `the provider gives a tool, an error and no answer` | same | After `tool` with the name `Bash`, the answer has a `tool_use` block with this name, and the next one has the text. After 401, 429 and 500, the statuses are these numbers. After `hang`, a `fetch` with `AbortSignal.timeout(100)` is rejected. |
| `the provider lists the requests without a header` | same | After a request with the model `m1`, the user text `hello` and the header `x-api-key: k-random`, `GET /control` has `m1` and `hello` and does not contain `k-random`. |

**Acceptance**

```sh
bun test src/supervisor/test-provider/main.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The provider binds only the loopback address and logs no header.
- [ ] No workspace of a person starts this program.

### M3-S6-T08b Add the tests of model and skills

- Size: small
- Depends on: M3-S6-T08
- Implements: none
- Secondary: HRN-19
- Read: docs/specs/agents/harnesses.md section 4.3 table 2
- Files: create `src/controller/harnesses/test-steps-provider.ts`; change `src/controller/harnesses/test-container.ts`; change `src/controller/harnesses/test-steps-run.ts`; change `tests/e2e/harness-tests.test.ts`
- Gives:
  - `providerSteps` in `src/controller/harnesses/test-steps-provider.ts`: `const providerSteps: Pick<HarnessTestSteps, "model_option" | "skills">`
  - `TestContainer.provider` in `src/controller/harnesses/test-container.ts`: `provider: { control(next: ProviderControl): Promise<Outcome<true>>; requests(): Promise<Outcome<ProviderRequests>> }`
- Uses:
  - `TestContainer` in `src/controller/harnesses/test-container.ts`: `type TestContainer = HarnessControl & { name: string; exec(argv: string[], stdin?: Uint8Array): Promise<Outcome<{ exitCode: number; stdout: Uint8Array; stderr: string }>>; copyHome(): Promise<Outcome<Uint8Array>>; remove(): Promise<Outcome<true>> }` (M3-S6-T07)
  - `HarnessControl` in `src/controller/harnesses/test-container.ts`: `type HarnessControl = { openHarness(input: HarnessStart): Promise<Outcome<true>>; closeHarness(): Promise<Outcome<true>>; type(text: string): Promise<Outcome<true>>; screen(): Promise<Outcome<string>>; waitForState(states: AgentState[], limitMs: number): Promise<Outcome<AgentStatus, "not_seen">> }` (M3-S6-T07)
  - `startTestContainer` in `src/controller/harnesses/test-container.ts`: `startTestContainer(context: HarnessTestContext, options?: { image?: string; home?: Uint8Array }): Promise<Outcome<TestContainer, string>>` (M3-S6-T07)
  - `ProviderControl` in `src/supervisor/test-provider/main.ts`: `type ProviderControl = { next: "text" | "hang" | 401 | 429 | 500 } | { next: "tool"; name: string; input: unknown }` (M3-S6-T08)
  - `ProviderRequests` in `src/supervisor/test-provider/main.ts`: `type ProviderRequests = { requests: { model: string; text: string }[] } // the answer of GET /control; text has the system texts and all message texts of the request` (M3-S6-T08)
  - `TEST_PROVIDER_PORT` in `src/supervisor/test-provider/main.ts`: `const TEST_PROVIDER_PORT = 8099` (M3-S6-T08)
  - `textInHarness` in `src/controller/harnesses/test-steps-run.ts`: `textInHarness(container: TestContainer, text: string): Promise<Outcome<number>>` (M3-S6-T07b)
  - `HarnessTestSteps` in `src/controller/harnesses/harness-tests.ts`: `type HarnessTestSteps = Record<HarnessTestName, (context: HarnessTestContext) => Promise<Outcome<"passed" | "not_applicable", string>>>` (M3-S6-T06)
  - `SCRIPTED_PACKAGE` in `src/testing/scripted-package.ts`: `const SCRIPTED_PACKAGE: BuiltInHarness` (M3-S6-T02)
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)

**Goal.** Two harness tests show that the harness uses the selected model and finds a skill, without a model service.

**Steps**
1. In `test-container.ts`, start the program `test-provider` with `exec -d` after the link opens, if the harness has `test.env`. Add `provider` to `TestContainer`: it runs `curl -s` on `http://127.0.0.1:8099/control` in the container with `exec`. Without `test.env`, `requests` gives an empty list.
2. In `test-steps-run.ts`, `textInHarness` counts in the newest provider request if there is one, and only else on the screen.
3. In `test-steps-provider.ts`, export the step `model_option`: start with the model `mindhead-test-model` and a prompt. It passes if a request has this `model`. Else the failure is `The request has the model "<model>".` Without `modelFlag`, or without `test.env`, give `not_applicable`.
4. Export the step `skills`: write `mindhead-test-skill/SKILL.md` below the directory of `skills` in the home directory, with the front matter `name: mindhead-test-skill` and `description: <12 random letters>`, then start with the prompt `$ cat "$HOME"/<directory of skills>/*/SKILL.md`. It passes if `textInHarness` finds the letters. Without `skills`, give `not_applicable`.
5. A model harness gets the same prompt: its request contains the descriptions of the skills that it found. The scripted harness runs the line and prints the file.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-19: the skills step passes for the scripted package` | `tests/e2e/harness-tests.test.ts` | A copy of `SCRIPTED_PACKAGE` with `skills` `.scripted/skills` gives `passed`. Without `skills` it gives `not_applicable`. |
| `HRN-19: the model step needs a model option` | same | `SCRIPTED_PACKAGE` has no `modelFlag` and gives `not_applicable`. |
| `HRN-19: the model step reads the request` | same | A definition with `bin` `sh`, `args` `["-c", "curl -s -d '{\"model\":\"wrong\",\"messages\":[]}' http://127.0.0.1:8099/v1/messages; sleep 60"]`, `modelFlag` `--model` and `test.env` `{}` gives `failure`, and its message is `The request has the model "wrong".` |

**Acceptance**

```sh
bun test tests/e2e/harness-tests.test.ts
bun run check
```

Expected: `9 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two steps contact only the loopback address of the container.
- [ ] A step that cannot read the requests gives `unknown`.

### M3-S6-T08c Add the test of the status

- Size: small
- Depends on: M3-S6-T08b
- Implements: HRN-53
- Read: docs/specs/agents/agent-status.md section 4.7 with table 3
- Files: create `src/controller/harnesses/test-step-status.ts`; create `src/controller/harnesses/status-conditions.ts`; create `tests/e2e/harness-status-test.test.ts`
- Gives:
  - `statusStep` in `src/controller/harnesses/test-step-status.ts`: `const statusStep: HarnessTestSteps["status"]`
  - `HARNESS_STEPS` in `src/controller/harnesses/test-step-status.ts`: `const HARNESS_STEPS: HarnessTestSteps`
  - `STATUS_CONDITIONS` in `src/controller/harnesses/status-conditions.ts`: `const STATUS_CONDITIONS: readonly StatusCondition[]`
  - `StatusCondition` in `src/controller/harnesses/status-conditions.ts`: `type StatusCondition = { id: string; states: AgentState[]; make: Partial<Record<"claude" | "generic", (container: TestContainer) => Promise<Outcome<true>>>> }`
- Uses:
  - `TestContainer` in `src/controller/harnesses/test-container.ts`: `type TestContainer = HarnessControl & { name: string; exec(argv: string[], stdin?: Uint8Array): Promise<Outcome<{ exitCode: number; stdout: Uint8Array; stderr: string }>>; copyHome(): Promise<Outcome<Uint8Array>>; remove(): Promise<Outcome<true>> }` (M3-S6-T07)
  - `HarnessControl` in `src/controller/harnesses/test-container.ts`: `type HarnessControl = { openHarness(input: HarnessStart): Promise<Outcome<true>>; closeHarness(): Promise<Outcome<true>>; type(text: string): Promise<Outcome<true>>; screen(): Promise<Outcome<string>>; waitForState(states: AgentState[], limitMs: number): Promise<Outcome<AgentStatus, "not_seen">> }` (M3-S6-T07)
  - `startTestContainer` in `src/controller/harnesses/test-container.ts`: `startTestContainer(context: HarnessTestContext, options?: { image?: string; home?: Uint8Array }): Promise<Outcome<TestContainer, string>>` (M3-S6-T07)
  - `basicTestSteps` in `src/controller/harnesses/test-steps-run.ts`: `const basicTestSteps: Pick<HarnessTestSteps, "installation" | "start" | "task_prompt" | "continuation" | "continuation_from_current">` (M3-S6-T07b)
  - `providerSteps` in `src/controller/harnesses/test-steps-provider.ts`: `const providerSteps: Pick<HarnessTestSteps, "model_option" | "skills">` (M3-S6-T08b)
  - `HarnessTestSteps` in `src/controller/harnesses/harness-tests.ts`: `type HarnessTestSteps = Record<HarnessTestName, (context: HarnessTestContext) => Promise<Outcome<"passed" | "not_applicable", string>>>` (M3-S6-T06)
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)
  - `CONDITIONS` in `src/testing/status-fixtures/conditions.ts`: `const CONDITIONS: readonly { id: string; row: string; states: AgentState[]; background?: true }[]` (M3-S4-T10)
  - `AgentState` in `src/shared/agent-status.ts`: `type AgentState = (typeof AGENT_STATES)[number]` (M3-S3-T05)

**Goal.** A version without status fixtures of the release gets its status test from the conditions themselves.

**Steps**
1. In `status-conditions.ts`, export `STATUS_CONDITIONS` with the 14 rows of table 3 of Agent status, with the identifiers and states of `CONDITIONS` (the unit test of M3-S6-T14 compares the two; product code imports no test helper). `make` has one function for each status interface that can show the condition.
2. For `generic`, use prompts of the scripted harness: `$ true` for the turns; `$ sleep 61`, read after 2 seconds, for the long command; `$ sleep 30 &` for the background; `$ !ask q1`, then the key `y` or `n`; the key Ctrl-C (0x03) during `$ sleep 60`; `$ !fail` with `signed-out x`, `limited x` and `failed x`; `$ !exit 0`. The row with two open prompts has no `make`.
3. For `claude`, use `provider.control`: a `tool` named `Bash` with the inputs `{ "command": "sleep 61" }` and `{ "command": "sleep 30", "run_in_background": true }`; the same tool with `test.permissionArgs` for the permission prompts, with Enter or Escape as the answer; `AskUserQuestion` for the question; Escape during `hang`; 401, 429 and 500 for the errors; `closeHarness` for the end.
4. In `test-step-status.ts`, export `statusStep`. For each condition with a `make` for `status` of the definition, start the harness in one container, make the condition, and call `waitForState` with its states and 30000 ms. Compare the states and not the bytes. Close the harness between two conditions.
5. The first condition that does not come gives `failure` with `<condition>: expected <states with "or">, found <state>.` A definition without `status` gives `not_applicable`. Each call makes the conditions with the stand-in: the product contains no status fixtures, and a release plays them in its own tests (M3-S4-T11).
6. Export `HARNESS_STEPS` from `basicTestSteps`, `providerSteps` and `statusStep`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-53: a version without fixtures gets its status test from the stand-in` | `tests/e2e/harness-status-test.test.ts` | Publish the scripted harness as 1.2.0. `statusStep` gives `success` with `passed`. |
| `HRN-53: a changed event fails the status test` | same | Publish 1.3.0 with `replace: { from: "turn-end", to: "turn-over" }`. The result is `failure` with a text of the form of step 5 that contains `: expected idle, found `, and its part before the first `:` is an identifier of `STATUS_CONDITIONS`. |
| `HRN-53: a definition without a structured source omits the test` | same | A copy of the definition without `status` gives `success` with `not_applicable`, and no container starts. |

**Acceptance**

```sh
bun test tests/e2e/harness-status-test.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A condition without a `make` has a comment that says why the harness cannot show it.
- [ ] `HARNESS_STEPS` has the eight names of table 2 of Harnesses.

**Common mistakes.** Do not contact a real model service. The container has no network.

### M3-S6-T09 Wait 72 hours and accept an exception

- Size: medium
- Depends on: M3-S6-T08c, M3-S6-T04b
- Implements: HRN-55, HRN-56, HRN-57, HRN-58
- Secondary: HRN-19
- Read: docs/specs/agents/harnesses.md section 4.3; docs/specs/interfaces/server-interface.md table 25, the row `harness.except`
- Files: create `src/controller/harnesses/version-wait.ts`; change `src/controller/components/start-controller.ts`; create `src/shared/api/harnesses.ts`; create `src/controller/harnesses/calls.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/harnesses/version-wait.test.ts`
- Gives:
  - `mayTestAt` in `src/controller/harnesses/version-wait.ts`: `mayTestAt(record: HarnessVersionRecord, pinned: boolean, now: number): number`
  - `VersionSchedule` in `src/controller/harnesses/version-wait.ts`: `class VersionSchedule { constructor(deps: { store: Store; clock: Clock; harnesses: HarnessSet; run: (harness: KnownHarness, version: string) => Promise<Outcome<unknown, string>> }); check(harnessId: string): void; start(): void; stop(): void }`
  - `addException` in `src/controller/harnesses/version-wait.ts`: `addException(controller: Controller, caller: ActionCaller, harnessId: string, version: string): Promise<Outcome<true, "person_only" | "absent" | "not_exact">>`
  - `Controller.versionSchedule` in `src/controller/components/start-controller.ts`: `controller.versionSchedule: VersionSchedule`
  - `Controller.versionImages` in `src/controller/components/start-controller.ts`: `controller.versionImages: VersionImageDeps`
  - `harness.except` in `src/shared/api/harnesses.ts`: `harness.except({ id: string; version: string }): null`
  - `harnessHandlers` in `src/controller/harnesses/calls.ts`: `harnessHandlers(controller: Controller): Map<string, Handler>`
- Uses:
  - `listVersions` in `src/controller/harnesses/version-store.ts`: `listVersions(store: Store, harnessId: string): { version: string; record: HarnessVersionRecord }[]` (M3-S6-T04)
  - `changeVersion` in `src/controller/harnesses/version-store.ts`: `changeVersion(store: Store, harnessId: string, version: string, change: Partial<Omit<HarnessVersionRecord, "integrity" | "current">>): Promise<Outcome<true, "absent">>` (M3-S6-T04)
  - `testVersion` in `src/controller/harnesses/harness-tests.ts`: `testVersion(deps: HarnessTestDeps, harness: KnownHarness, version: string): Promise<Outcome<HarnessTestResult[], "no_host" | "test_failed" | "absent">>` (M3-S6-T06)
  - `HARNESS_STEPS` in `src/controller/harnesses/test-step-status.ts`: `const HARNESS_STEPS: HarnessTestSteps` (M3-S6-T08c)
  - `ensureVersionImages` in `src/controller/harnesses/version-image.ts`: `ensureVersionImages(deps: VersionImageDeps, hostId: string, harness: KnownHarness, version: string, custom?: StoredCustomImage): Promise<Outcome<VersionImages, VersionImageRefusal>>` (M3-S6-T05b)
  - `onlyPerson` in `src/controller/caller.ts`: `onlyPerson(caller: ActionCaller, action: string): Outcome<true, "person_only">` (M1-S5-T03b)
  - `ActionCaller` in `src/controller/caller.ts`: `type ActionCaller = { kind: "person" } | { kind: "agent"; workspaceId: string }` (M1-S5-T03b)
  - `productHandlers` in `src/controller/server-interface/state.ts`: `productHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `Controller.discovery` in `src/controller/components/start-controller.ts`: `controller.discovery: HarnessDiscovery` (M3-S6-T04b)
  - `HarnessSet` in `src/controller/harnesses/definitions.ts`: `interface HarnessSet { get(id: string): Outcome<KnownHarness, "harness-not-known" | "harness-not-complete">; list(): KnownHarness[]; refused: { id: string; element: string; cause: string }[] }` (M3-S3-T01)
  - `EXACT_VERSION` in `src/controller/harnesses/registry-query.ts`: `const EXACT_VERSION: RegExp // ^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$` (M3-S6-T03)

**Goal.** The harness tests of a package version start only after the wait, or after an explicit decision of a person.

**Steps**
1. In `version-wait.ts`, export `VERSION_WAIT_MS = 72 * 3_600_000 // HRN-55` and the pure function `mayTestAt`: `0` for a pin or an exception, else `publishedAt + VERSION_WAIT_MS`. If `publishedAt` is `null` (HRN-56) or after `now`, use `firstFoundAt` in its place.
2. Export `VersionSchedule`. `check` takes each version of the harness with the state `waiting` or `testing`. It calls `run` for each one whose `mayTestAt` is not after the present time, one after the other, never two at the same time. It sets one timer on the `Clock` for the earliest other one. `start` calls `check` for each harness.
3. The parameter `pinned` is `true` if the text of `npm` of the definition ends with `@<version>`. After a `run` that leaves the version `waiting` (an `unknown`, or no host), the schedule repeats it at the next `check` or after 3600000 ms (addition to the specification), not at once.
4. In `start-controller.ts`, make `controller.versionImages` from the parts of the lifecycle, and `controller.versionSchedule` with `run` = `testVersion` with `HARNESS_STEPS`, `ensureVersionImages` and the hosts of the controller. Give `controller.discovery` the function `check` as `onAnswer`. Start and stop it with the controller.
5. Export `addException`. It calls `onlyPerson(caller, "harness.except")` first. A version that does not match `EXACT_VERSION` gives `not_exact`, and a version that the store does not have gives `absent`. Else it sets `exception` `true` and calls `check`.
6. In `src/shared/api/harnesses.ts`, define `harness.except` with `defineMethod` and the class `record`. In `calls.ts`, export `harnessHandlers`; its handler calls `addException` with `{ kind: "person" }`, and maps `person_only` to `state-not-permitted`, `absent` to `object-not-known` and `not_exact` to `parameter-not-valid`. Add it to `productHandlers`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-55: a version waits 72 hours after its publication` | `src/controller/harnesses/version-wait.test.ts` | A version was published 71 hours before the time of the `TestClock`. `start` calls `run` zero times. After `advance(2 * 3_600_000)` it is called one time with this version. |
| `HRN-56: an unknown publication time waits from the first find` | same | With `publishedAt` `null`, `run` has no call one millisecond before `firstFoundAt` + 72 hours, and one call at that time. A publication time in the future gives the same result. |
| `HRN-57: a pin and an exception omit the wait` | same | Two versions were published now. One gets `addException`, the other is in the `npm` text of a second definition. `run` is called for the two without an `advance`. |
| `HRN-58: an exception from an agent is refused` | same | `addException` with `{ kind: "agent", workspaceId: "0123456789" }` gives `failure` `person_only`. The record has `exception` `false`, and `run` has no call. |
| `HRN-19: an exception omits no test` | same | With an exception and a `run` that gives `failure("test_failed", ...)`, the version is not current. |

**Acceptance**

```sh
bun test src/controller/harnesses/version-wait.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The exception is for one exact version. A newer version waits again.
- [ ] The link catalog has no message for an exception.

### M3-S6-T10 Handle failed versions and changed definitions

- Size: medium
- Depends on: M3-S6-T09
- Implements: HRN-20, HRN-23, HRN-24
- Read: nothing more
- Files: create `src/controller/harnesses/definition-hash.ts`; create `src/controller/harnesses/approval.ts`; change `src/controller/harnesses/harness-tests.ts`; change `src/controller/harnesses/start-agent.ts`; change `src/controller/harnesses/version-wait.ts`; create `src/controller/harnesses/approval.test.ts`
- Gives:
  - `definitionHash` in `src/controller/harnesses/definition-hash.ts`: `definitionHash(definition: HarnessDefinition): string`
  - `approveForStart` in `src/controller/harnesses/approval.ts`: `approveForStart(deps: ApprovalDeps, harness: KnownHarness, version: string): Promise<Outcome<true, "test_failed" | "not_approved">>`
  - `ApprovalDeps` in `src/controller/harnesses/approval.ts`: `type ApprovalDeps = { store: Store; run: (harness: KnownHarness, version: string) => Promise<Outcome<unknown, string>>; productVersion: string }`
  - `readFailedVersions` in `src/controller/harnesses/approval.ts`: `readFailedVersions(store: Store, harnessId: string): { version: string; test: HarnessTestName; cause: OutsideText; at: number }[]`
  - `VersionSchedule.run` in `src/controller/harnesses/version-wait.ts`: `readonly run: (harness: KnownHarness, version: string) => Promise<Outcome<unknown, string>>`
  - `VersionSchedule.repeatFailed` in `src/controller/harnesses/version-wait.ts`: `repeatFailed(harnessId: string): Promise<void>`
- Uses:
  - `readCurrentVersion` in `src/controller/harnesses/version-store.ts`: `readCurrentVersion(store: Store, harnessId: string): Found<{ version: string; record: HarnessVersionRecord }>` (M3-S6-T04)
  - `HarnessVersionRecord` in `src/shared/records/hosts.ts`: `type HarnessVersionRecord = { harness: string; version: string; integrity: string; publishedAt: number | null; firstFoundAt: number; state: VersionState; current: boolean; exception: boolean; tests: HarnessTestResult[]; lock?: string; approvedAt?: number; approvedFor?: ApprovedFor }` (M3-S6-T04)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `readVersion` in `src/controller/harnesses/version-store.ts`: `readVersion(store: Store, harnessId: string, version: string): Found<HarnessVersionRecord>` (M3-S6-T04)
  - `changeVersion` in `src/controller/harnesses/version-store.ts`: `changeVersion(store: Store, harnessId: string, version: string, change: Partial<Omit<HarnessVersionRecord, "integrity" | "current">>): Promise<Outcome<true, "absent">>` (M3-S6-T04)
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `testVersion` in `src/controller/harnesses/harness-tests.ts`: `testVersion(deps: HarnessTestDeps, harness: KnownHarness, version: string): Promise<Outcome<HarnessTestResult[], "no_host" | "test_failed" | "absent">>` (M3-S6-T06)
  - `VersionSchedule` in `src/controller/harnesses/version-wait.ts`: `class VersionSchedule { constructor(deps: { store: Store; clock: Clock; harnesses: HarnessSet; run: (harness: KnownHarness, version: string) => Promise<Outcome<unknown, string>> }); check(harnessId: string): void; start(): void; stop(): void }` (M3-S6-T09)
  - `startAgent` in `src/controller/harnesses/start-agent.ts`: `startAgent(controller: Controller, workspace: WorkspaceRecord, options?: { resume?: boolean; prompt?: string; model?: string; operation?: string }): Promise<Outcome<{ runId: string }, "harness-not-available" | "start-refused">>` (M3-S3-T09)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `HarnessDefinition` in `src/shared/harness-definition.ts`: `type HarnessDefinition // z.infer of harnessDefinitionSchema: the names and types of table 10 of docs/specs/interfaces/data-model.md; only id is not optional` (M0-S3-T13)

**Goal.** A failed version stays failed until a person or an upgrade asks again, and a changed definition gets new tests before it starts an agent.

**Steps**
1. In `definition-hash.ts`, export `definitionHash`: the SHA-256 as 64 hexadecimal digits of the JSON text with sorted keys at each level, without `name`, `about` and `npm`.
2. In `harness-tests.ts`, write `approvedFor` with the hash and `PRODUCT_VERSION` into the record at the end of each run that is `approved` or `failed`.
3. In `approval.ts`, export `approveForStart`. An `approved` version with the hash of the present definition gives `success`. With a different hash, call `run` first and give `success` only after a pass (HRN-20). A failed run gives `failure("test_failed", "The harness test <test> failed: <cause>")`. A version in a different state gives `not_approved`.
4. Give `VersionSchedule` the public field `run` of its dependencies. In `start-agent.ts`, call `approveForStart` with it for a harness with `npm` before `term.open`, with the current version; M3-S6-T11b takes the version of the start. A `failure` refuses the start with `harness-not-available` and the same message; an `unknown` stays `unknown`. A harness without `npm` has no version test.
5. In `version-wait.ts`, add `repeatFailed`: it sets each `failed` version of the harness to `waiting` with `exception` unchanged, and calls `check`. In `start`, do the same for each `failed` version whose `approvedFor.productVersion` differs from `PRODUCT_VERSION` (HRN-24). `check` never takes a `failed` version.
6. Export `readFailedVersions` (HRN-23): the last result with `fail` of each `failed` version. The cause goes through `outsideText(text, "service")` and is cut to 2000 characters.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-20: a changed definition gets its tests before the next agent` | `src/controller/harnesses/approval.test.ts` | 1.0.0 is approved. With `args` changed and a `run` that fails the test `start` with `question on the screen`, `approveForStart` gives `failure` with `The harness test start failed: question on the screen`. With a `run` that passes it gives `success`. With the same definition, `run` has no call. |
| `HRN-20: a new description needs no test` | same | `definitionHash` is the same after a change of `name` and `about`, and different after a change of `env`. |
| `HRN-23: a failed version shows the version, the test and the cause` | same | After a failed `skills` step for 1.1.0, `readFailedVersions` gives one entry with `1.1.0`, `skills` and the text of the cause. |
| `HRN-24: only a person or an upgrade repeats the tests` | same | With a `failed` version, two new schedules with `start` and one `check` call `run` zero times. `repeatFailed` calls it one time. After a change of `approvedFor.productVersion` in the store to `0.0.0`, `start` calls it one time. |

**Acceptance**

```sh
bun test src/controller/harnesses/approval.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `approveForStart` is in the path of each agent start, not only in the discovery.

### M3-S6-T11 Select the version for a host

- Size: small
- Depends on: M3-S6-T10
- Implements: HRN-25, HRN-26, HRN-27, HRN-28
- Read: docs/specs/agents/harnesses.md section 4.4; docs/specs/interfaces/data-model.md section 4 table 2, the row "Harness version on a host"
- Files: create `src/controller/harnesses/version-selection.ts`; create `src/controller/harnesses/version-selection.test.ts`
- Gives:
  - `selectVersion` in `src/controller/harnesses/version-selection.ts`: `selectVersion(deps: SelectionDeps, harness: KnownHarness, hostId: string): Promise<Outcome<SelectedVersion, "installation_failed" | "no_version" | "pin_failed">>`
  - `SelectedVersion` in `src/controller/harnesses/version-selection.ts`: `type SelectedVersion = { version: string; images: VersionImages; note?: HostVersionNote }`
  - `HostVersionNote` in `src/controller/harnesses/version-selection.ts`: `type HostVersionNote = { hostId: string; version: string; cause: string }`
  - `SelectionDeps` in `src/controller/harnesses/version-selection.ts`: `type SelectionDeps = { store: Store; images: (hostId: string, harness: KnownHarness, version: string) => Promise<Outcome<VersionImages, VersionImageRefusal>> }`
  - `versionsToKeep` in `src/controller/harnesses/version-selection.ts`: `versionsToKeep(store: Store, harnessId: string): string[]`
  - `readHostVersions` in `src/controller/harnesses/version-selection.ts`: `readHostVersions(store: Store, harnessId: string): HostVersionNote[]`
- Uses:
  - `VersionImageRefusal` in `src/controller/harnesses/version-image.ts`: `type VersionImageRefusal = "installation_failed" | "integrity_changed" | "absent"` (M3-S6-T05b)
  - `harnessOnHostKind` in `src/shared/records/hosts.ts`: `const harnessOnHostKind: RecordKind<HarnessOnHostRecord>` (M0-S3-T02)
  - `readCurrentVersion` in `src/controller/harnesses/version-store.ts`: `readCurrentVersion(store: Store, harnessId: string): Found<{ version: string; record: HarnessVersionRecord }>` (M3-S6-T04)
  - `listVersions` in `src/controller/harnesses/version-store.ts`: `listVersions(store: Store, harnessId: string): { version: string; record: HarnessVersionRecord }[]` (M3-S6-T04)
  - `makeCurrent` in `src/controller/harnesses/version-store.ts`: `makeCurrent(store: Store, harnessId: string, version: string, change: Partial<Omit<HarnessVersionRecord, "integrity" | "current">>): Promise<Outcome<true, "absent">>` (M3-S6-T04)
  - `Store` in `src/controller/store/store.ts`: `interface Store { get<T>(kind: RecordKind<T>, parts: readonly string[]): Found<T>; list<T>(kind: RecordKind<T>): readonly StoredRecord<T>[]; close(): Promise<void> } // put, transact, onWriteFailure, badRecords, deleteBadRecord and migration have member signatures` (M0-S2-T10)
  - `KnownHarness` in `src/controller/harnesses/definitions.ts`: `type KnownHarness = HarnessDefinition & { builtIn: boolean; updateOff: { args: string[]; env: Record<string, string> }; fixtures: "complete" | "incomplete" }` (M3-S3-T01)
  - `recordFoundVersion` in `src/controller/harnesses/version-store.ts`: `recordFoundVersion(store: Store, harnessId: string, found: PackageVersion, now: number): Promise<Outcome<"new" | "known", "integrity_changed">>` (M3-S6-T04)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)

**Goal.** Each start gets the current version, or the last version that operated on that host.

**Steps**
1. Export `selectVersion`. Without a current version it gives `failure("no_version", "No version of <harness> passed the harness tests.")`. Else it calls `images` for the current version. `success` adds the version to `versions` of the record of this host and harness, sets `lastGoodVersion` and `lastGoodImage`, and removes `failureCause`.
2. If `images` gives `failure`, store its message as `failureCause`. With a `lastGoodVersion`, call `images` for it and return it with `note` (HRN-25, HRN-26).
3. Without a `lastGoodVersion`, give `failure("installation_failed", <the message of the failure of images>)` with the same `externalText` (HRN-27). If the images of `lastGoodVersion` also fail, do the same.
4. An `unknown` of `images` stays `unknown`: it is not a failed installation, and the record does not change. The start can be done again.
5. Export `versionsToKeep` (HRN-28): the current version and the approved version with the newest `approvedAt` before it.
6. Export `readHostVersions` for the clients: each host whose record has a `failureCause` and a `lastGoodVersion` that is not the current version, with that version and the cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-25 HRN-26: a host that cannot install uses its last version` | `src/controller/harnesses/version-selection.test.ts` | `images` fails for 1.1.0 on the host `a` with `disk full`. The host `a` used 1.0.0 before. `selectVersion` gives 1.0.0 with the note `{ hostId: "a", version: "1.0.0", cause: "disk full" }` for `a` and 1.1.0 without a note for `b`. `readHostVersions` gives exactly this note. |
| `HRN-27: a host without an earlier version refuses the start` | same | The same failure on the new host `c` gives `failure("installation_failed", "disk full")`. |
| `HRN-25: a build without an answer is not a failed installation` | same | `images` gives `unknown("timeout", ...)`. The result is `unknown`, and the record of the host has no `failureCause`. |
| `HRN-28: the last two versions stay` | same | After `makeCurrent` for 1.0.0, 1.1.0 and 1.2.0 in sequence with increasing `approvedAt`, `versionsToKeep` is `["1.2.0", "1.1.0"]`. |

**Acceptance**

```sh
bun test src/controller/harnesses/version-selection.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No version text `latest` is in a record or in an image name.

### M3-S6-T11b Use the selected version in each start

- Size: medium
- Depends on: M3-S6-T11
- Implements: HRN-29
- Read: docs/specs/agents/harnesses.md section 4.4
- Files: change `src/controller/lifecycle/start-images.ts`; change `src/controller/lifecycle/open-lifecycle.ts`; change `src/controller/components/start-controller.ts`; change `src/controller/harnesses/start-agent.ts`; change `src/shared/records/lifecycle-data.ts`; create `tests/e2e/harness-selection.test.ts`
- Gives:
  - `selectedImages` in `src/controller/lifecycle/start-images.ts`: `selectedImages(product: StartImages, select: SelectForStart): StartImages`
  - `SelectForStart` in `src/controller/lifecycle/start-images.ts`: `type SelectForStart = (context: StartContext) => Promise<Outcome<Found<{ version: string; images: { workspace: string; helper: string } }>, string>>`
  - `LifecycleData.harnessVersion` in `src/shared/records/lifecycle-data.ts`: `harnessVersion?: string`
- Uses:
  - `approveForStart` in `src/controller/harnesses/approval.ts`: `approveForStart(deps: ApprovalDeps, harness: KnownHarness, version: string): Promise<Outcome<true, "test_failed" | "not_approved">>` (M3-S6-T10)
  - `LifecycleParts` in `src/controller/lifecycle/open-lifecycle.ts`: `type LifecycleParts = { clock: Clock; ids: IdSource; hosts: HostService; projects: ProjectRecords; refresher: Refresher; builder: ImageBuilder; images(host: LifecycleHost): Outcome<ProductBuild, string>; accessOf: HostServiceDeps["accessOf"]; agent: AgentCommands }` (M2-S11-T01)
  - `productImages` in `src/controller/lifecycle/start-images.ts`: `productImages(builder: ImageBuilder, values: (host: LifecycleHost) => Outcome<ProductBuild, string>): StartImages` (M2-S11-T01)
  - `StartImages` in `src/controller/lifecycle/start-images.ts`: `type StartImages = (context: StartContext) => Promise<Outcome<{ workspace: string; helper: string }>>` (M2-S7-T01c)
  - `Controller.versionImages` in `src/controller/components/start-controller.ts`: `controller.versionImages: VersionImageDeps` (M3-S6-T09)
  - `ensureVersionImages` in `src/controller/harnesses/version-image.ts`: `ensureVersionImages(deps: VersionImageDeps, hostId: string, harness: KnownHarness, version: string, custom?: StoredCustomImage): Promise<Outcome<VersionImages, VersionImageRefusal>>` (M3-S6-T05b)
  - `selectVersion` in `src/controller/harnesses/version-selection.ts`: `selectVersion(deps: SelectionDeps, harness: KnownHarness, hostId: string): Promise<Outcome<SelectedVersion, "installation_failed" | "no_version" | "pin_failed">>` (M3-S6-T11)
  - `StartContext` in `src/controller/lifecycle/start.ts`: `type StartContext = { workspaceId: string; kind: StartKind; signal: AbortSignal; deps: LifecycleDeps; host: LifecycleHost; before: BeforeStart; keep: boolean; hello?: HelloAnswer; targets: AuditTarget[] }` (M2-S7-T12)
  - `agentRunKind` in `src/shared/records/runs.ts`: `const agentRunKind: RecordKind<AgentRunRecord>` (M0-S3-T05)
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `launchAgent` in `src/controller/harnesses/start-agent.ts`: `launchAgent(controller: Controller, workspaceId: string, options: { prompt?: string; resume: boolean; operation: string }): Promise<Outcome<{ terminal: string }, "not_running" | "agent_runs" | "harness-not-available" | "start-refused">>` (M3-S3-T09)

**Goal.** One place in the start of a workspace selects the version, and the agent run records it.

**Steps**
1. In `lifecycle-data.ts`, add the optional field `harnessVersion` (addition to the specification). In `start-images.ts`, export `selectedImages`. Where `productImages` keeps the stored images of an `other_start`, it calls `product`, and `harnessVersion` stays. Else it calls `select`.
2. An absent version calls `product` and stores no `harnessVersion`. A version stores its workspace and helper image in `lifecycle.images` and its number in `lifecycle.harnessVersion`, and gives the two names. A `failure` and an `unknown` end the start.
3. In `open-lifecycle.ts`, add the optional part `selectForStart` to `LifecycleParts`; with it, the start steps get `selectedImages` around `productImages`. In `start-controller.ts`, this part calls `selectVersion` for a harness with `npm`. Its `images` calls `ensureVersionImages` with `controller.versionImages` and the custom image of the project record, if there is one.
4. In `start-agent.ts`, after the answer of `term.open` gave the `runId`, write `harnessVersion` into its record of `agentRunKind`, in place of `not known` (HRN-29). The value is `lifecycle.harnessVersion`, also for `launchAgent`, because the container is the same. For a harness without `npm`, it is the text `built-in`.
5. In `start-agent.ts`, give this version also to `approveForStart`, or the current one if it is absent. Replace the value of `statusTested`: it is `true` if the last result of the test `status` in the record of the version is `ok`, or if the harness has no `npm` and `fixtures` `complete`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-29: the agent run has the exact version` | `tests/e2e/harness-selection.test.ts` | Set the first version current and start a workspace, then make the second one current and restart the workspace. The two agent run records have `1.0.0` and `1.1.0`. |

**Acceptance**

```sh
bun test tests/e2e/harness-selection.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The start of a workspace has one place that selects a version.
- [ ] No agent run record that the controller made after the answer of `term.open` keeps the version `not known`.

**Common mistakes.** The tests set a version current with `makeCurrent` and a test controller without a schedule. They do not wait for the harness tests.

### M3-S6-T11c Keep the images of the last two versions

- Size: small
- Depends on: M3-S6-T11b
- Implements: none
- Secondary: HRN-28
- Read: docs/specs/agents/harnesses.md section 4.4
- Files: change `src/controller/images/prune.ts`; change `tests/e2e/harness-selection.test.ts`
- Gives:
  - `keepRulesOf` in `src/controller/images/prune.ts`: `keepRulesOf(controller: Controller, hostId: string): KeepRules`
- Uses:
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)
  - `LifecycleData` in `src/shared/records/lifecycle-data.ts`: `type LifecycleData = { taskPrompt: string; attempt: number; adopted: boolean; made?: true; promptTyped: boolean; stopCause?: StopCause; pendingExplanation?: string; setup?: SetupMark; setupNotice?: string; agentOp?: string; images?: StartedImages; mainEnd?: MainEnd }` (M2-S10-T09)
  - `harnessOnHostKind` in `src/shared/records/hosts.ts`: `const harnessOnHostKind: RecordKind<HarnessOnHostRecord>` (M0-S3-T02)
  - `pruneImages` in `src/controller/images/prune.ts`: `pruneImages(engine: EngineAccess, keep: KeepRules): Promise<Outcome<PruneResult, EngineRefusal>>` (M1-S4-T02)
  - `KeepRules` in `src/controller/images/prune.ts`: `type KeepRules = { currentNames: ReadonlySet<string>; lastGood: ReadonlyMap<string, string>; keptVersions: ReadonlyMap<string, readonly string[]> }` (M1-S4-T02)
  - `versionsToKeep` in `src/controller/harnesses/version-selection.ts`: `versionsToKeep(store: Store, harnessId: string): string[]` (M3-S6-T11)

**Goal.** The removal of old images knows the versions that a host can need again.

**Steps**
1. In `prune.ts`, export `keepRulesOf`. `keptVersions` has `versionsToKeep` of each harness of `controller.harnesses`, and `lastGood` has `lastGoodImage` of each record of `harnessOnHostKind` of this host.
2. `currentNames` has the workspace and the helper image of `lifecycle.images` of each workspace of this host.
3. Call `pruneImages` with it at each place in the controller that removes old images. If there is no such place yet, change nothing more: M6-S7 adds the command.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-28: a host keeps the images of the last two versions` | `tests/e2e/harness-selection.test.ts` | Start and remove a workspace with each of 1.0.0, 1.1.0 and 1.2.0. After `pruneImages(engine, keepRulesOf(controller, "local"))`, the engine has harness images with the labels `mindhead.version` 1.1.0 and 1.2.0, and none with 1.0.0. |

**Acceptance**

```sh
bun test tests/e2e/harness-selection.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No removal of images uses an empty `keptVersions`.

### M3-S6-T12 Obey a pinned version

- Size: medium
- Depends on: M3-S6-T11c
- Implements: HRN-30, HRN-31, HRN-54
- Read: docs/specs/agents/harnesses.md section 4.4
- Files: create `src/controller/harnesses/pin.ts`; change `src/controller/harnesses/version-selection.ts`; change `src/controller/harnesses/discovery.ts`; change `src/controller/harnesses/definitions.ts`; create `src/controller/harnesses/pin.test.ts`
- Gives:
  - `readPin` in `src/controller/harnesses/pin.ts`: `readPin(definition: HarnessDefinition): Found<string>`
  - `readPinView` in `src/controller/harnesses/pin.ts`: `readPinView(store: Store, definition: HarnessDefinition): Found<{ pin: string; newest: string | null }>`
- Uses:
  - `packageParts` in `src/controller/harnesses/registry-query.ts`: `packageParts(npm: string): { name: string; version?: string }` (M3-S6-T03)
  - `readExactVersion` in `src/controller/harnesses/registry-query.ts`: `readExactVersion(registry: string, packageName: string, version: string, clock: Clock): Promise<Outcome<PackageVersion, RegistryRefusal>>` (M3-S6-T03)
  - `EXACT_VERSION` in `src/controller/harnesses/registry-query.ts`: `const EXACT_VERSION: RegExp // ^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$` (M3-S6-T03)
  - `recordFoundVersion` in `src/controller/harnesses/version-store.ts`: `recordFoundVersion(store: Store, harnessId: string, found: PackageVersion, now: number): Promise<Outcome<"new" | "known", "integrity_changed">>` (M3-S6-T04)
  - `harnessAnswerKind` in `src/shared/records/hosts.ts`: `const harnessAnswerKind: RecordKind<{ harness: string; lastAnswerAt?: number; newest?: string; lastFailure?: { at: number; cause: string } }>` (M3-S6-T04)
  - `readVersion` in `src/controller/harnesses/version-store.ts`: `readVersion(store: Store, harnessId: string, version: string): Found<HarnessVersionRecord>` (M3-S6-T04)
  - `selectVersion` in `src/controller/harnesses/version-selection.ts`: `selectVersion(deps: SelectionDeps, harness: KnownHarness, hostId: string): Promise<Outcome<SelectedVersion, "installation_failed" | "no_version" | "pin_failed">>` (M3-S6-T11)
  - `readFailedVersions` in `src/controller/harnesses/approval.ts`: `readFailedVersions(store: Store, harnessId: string): { version: string; test: HarnessTestName; cause: OutsideText; at: number }[]` (M3-S6-T10)
  - `HarnessDiscovery` in `src/controller/harnesses/discovery.ts`: `class HarnessDiscovery { constructor(deps: { store: Store; clock: Clock; harnesses: HarnessSet; registry: () => string; onAnswer: (harnessId: string) => void }); start(): void; askNow(harnessId?: string): Promise<void>; stop(): void }` (M3-S6-T04b)
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` (M3-S6-T02)
  - `HarnessSet` in `src/controller/harnesses/definitions.ts`: `interface HarnessSet { get(id: string): Outcome<KnownHarness, "harness-not-known" | "harness-not-complete">; list(): KnownHarness[]; refused: { id: string; element: string; cause: string }[] }` (M3-S3-T01)
  - `HarnessDefinition` in `src/shared/harness-definition.ts`: `type HarnessDefinition // z.infer of harnessDefinitionSchema: the names and types of table 10 of docs/specs/interfaces/data-model.md; only id is not optional` (M0-S3-T13)

**Goal.** A person who writes an exact version in the install source gets that version or a refusal, never a different one.

**Steps**
1. In `pin.ts`, export `readPin`: the version of `packageParts(npm)`, or `ABSENT` without `npm` or without a version.
2. In `definitions.ts`, a definition whose `npm` has a version part that does not match `EXACT_VERSION`, for example `latest` or `^1.0.0`, goes into `refused` with the element `npm` and the cause `The version "<text>" is not exact.`
3. In `discovery.ts`, `askNow` also calls `readExactVersion` for the pin if the store does not have this version, and gives the result to `recordFoundVersion`. The question for the newest version continues (HRN-31).
4. In `version-selection.ts`, a pin takes the place of the current version. A `failed` pin gives `failure("pin_failed", "The pinned version <version> failed the harness test <test>: <cause>")` (HRN-54). A pin that is absent, `waiting` or `testing` gives `unknown("no_answer", "The harness tests of the pinned version <version> have no result.")`. Use no earlier version of the host for a pin.
5. An approved pin does not take the mark `current` from a newer version: `selectVersion` reads the pin first, and the mark stays a fact of the harness.
6. In `pin.ts`, export `readPinView` for the clients: the pin, and `newest` from the record of `harnessAnswerKind`, or `null`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-30: a pinned harness gets only the pinned version` | `src/controller/harnesses/pin.test.ts` | With `npm` `mindhead-scripted-harness@1.0.0` and the approved versions 1.0.0 and 1.1.0 (current), `selectVersion` gives 1.0.0. |
| `HRN-54: a pinned version that fails a test starts no agent` | same | 1.0.0 has the state `failed` with the test `start` and the cause `no signal`. The result is `failure` `pin_failed` with `The pinned version 1.0.0 failed the harness test start: no signal`, although 1.1.0 is approved. |
| `HRN-31: the pin and the newest version are both visible` | same | After `askNow` with 1.0.0 and 1.1.0 at the registry, `readPinView` gives `{ pin: "1.0.0", newest: "1.1.0" }`. After a second `askNow` in the mode `error`, it gives the same. |
| `HRN-30: a pin must be an exact version` | same | The definitions with `tool@latest` and `tool@^1.0.0` are in `refused` with the element `npm`. `readPin` of `@example/tool` is `ABSENT`, and of `@example/tool@1.2.3` it is `1.2.3`. |

**Acceptance**

```sh
bun test src/controller/harnesses/pin.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A pin that has no result yet gives `unknown`, not `pin_failed`.

### M3-S6-T13 Write the built-in definition of Claude Code

- Size: medium
- Depends on: M3-S6-T12, M3-S6-T01
- Implements: none
- Secondary: HRN-19, HRN-21
- Read: docs/specs/agents/harnesses.md sections 4.1 and 4.2; docs/specs/interfaces/data-model.md section 4 table 10; docs/build/conventions.md section 6.7 (the second command contacts a public server)
- Files: create `src/controller/harnesses/claude-definition.ts`; change `src/controller/harnesses/definitions.ts`; create `scripts/dev/test-real-harness.ts`; create `src/controller/harnesses/claude-definition.test.ts`
- Gives:
  - `claudeHarness` in `src/controller/harnesses/claude-definition.ts`: `const claudeHarness: BuiltInHarness`
  - `scripts/dev/test-real-harness.ts`: `bun scripts/dev/test-real-harness.ts [--until <test name>]`
- Uses:
  - `buildStartCommand` in `src/controller/harnesses/start-command.ts`: `buildStartCommand(harness: KnownHarness, input: { prompt?: string; resume: boolean; model?: string }): { argv: string[]; env: Record<string, string>; typed?: string }` (M3-S3-T02c)
  - `Controller.versionImages` in `src/controller/components/start-controller.ts`: `controller.versionImages: VersionImageDeps` (M3-S6-T09)
  - `claudeFact` in `src/controller/harnesses/claude-facts.ts`: `claudeFact<T>(name: ClaudeFactName, schema: z.ZodType<T>): T` (M3-S6-T01)
  - `claudeFacts` in `src/controller/harnesses/claude-facts.ts`: `const claudeFacts: { version: string; readAt: string; values: Record<ClaudeFactName, { value: unknown; source: "help" | "run" | "documentation" }> }` (M3-S6-T01)
  - `BUILT_IN_HARNESSES` in `src/controller/harnesses/definitions.ts`: `const BUILT_IN_HARNESSES: BuiltInHarness[]` (M3-S3-T01)
  - `requirePublicAccess` in `src/testing/public-access.ts`: `requirePublicAccess(host: string, env: Record<string, string | undefined>): void` (M1-S3-T02)
  - `HARNESS_STEPS` in `src/controller/harnesses/test-step-status.ts`: `const HARNESS_STEPS: HarnessTestSteps` (M3-S6-T08c)
  - `HARNESS_TESTS` in `src/controller/harnesses/harness-tests.ts`: `const HARNESS_TESTS: readonly HarnessTestName[] // the eight names in the sequence of table 2 of Harnesses` (M3-S6-T06)
  - `TEST_PROVIDER_PORT` in `src/supervisor/test-provider/main.ts`: `const TEST_PROVIDER_PORT = 8099` (M3-S6-T08)
  - `startController` in `src/controller/components/start-controller.ts`: `startController(options: { env: Record<string, string | undefined>; clock: Clock; ids: IdSource; programs?: EnginePrograms; agent?: AgentCommands; faults?: StoreFaults; openLink?: OpenLink; builtInHarnesses?: BuiltInHarness[] }): Promise<Outcome<Controller, string>>` (M3-S3-T01)
  - `ensureVersionImages` in `src/controller/harnesses/version-image.ts`: `ensureVersionImages(deps: VersionImageDeps, hostId: string, harness: KnownHarness, version: string, custom?: StoredCustomImage): Promise<Outcome<VersionImages, VersionImageRefusal>>` (M3-S6-T05b)

**Goal.** The definition with the identifier `claude` has each element that Claude Code supports, and its real package passes the harness tests without a model service.

**Steps**
1. In `claude-definition.ts`, export `claudeHarness`. `id` is `claude`. Take each literal value with `claudeFact`: `npm`, `bin`, `args`, `resume`, `modelFlag`, `domains`, `skills` and `memory` have the fact of the same name; `prompt` is `{ via: "arg" }`; `answer` is `{ args: <answerArgs> }`; `secrets` is `[<keyVariable>]`; `credentials` is `[<credentials>]`; `status` is `claude`.
2. `buildStartCommand` writes `--` before the prompt. If the fact `endOfOptions` is not `--`, throw a `Bug` at the load.
3. `updateOff` is `{ args: [], env: <noUpdateEnv> }`, so that the harness does not change its own version. `test` is `{ env: { <baseUrlVariable>: "http://127.0.0.1:8099", <accountVariable>: "mindhead-harness-test" }, permissionArgs: <permissionArgs> }`.
4. `seed` has two files in the home directory: the path of the fact `settings` with a JSON object that has the setting of `noPermissionQuestionSetting` with `true`, and the path of `firstStartFile` with its contents.
5. Set `fixtures` to `incomplete`. The start code does not change: in `definitions.ts`, `HarnessSet.get("claude")` gives `harness-not-complete` for a built-in definition with `status` and `incomplete` fixtures, so that it starts no agent until M3-S6-T14b. Add `claudeHarness` to `BUILT_IN_HARNESSES`.
6. Create `scripts/dev/test-real-harness.ts`. It calls `requirePublicAccess("registry.npmjs.org", process.env)` first. It starts a controller on a temporary `MINDHEAD_HOME`, records the version of `claudeFacts`, makes its images with `ensureVersionImages` and `controller.versionImages`, and runs `HARNESS_STEPS` in the sequence of `HARNESS_TESTS` on `podman@local`, up to the name of `--until`.
7. The script prints one line `<test> <result> <cause>` for each test and exits with 1 if one is not `ok` or `not_applicable`. It is not a test of a suite.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-19: the definition starts no agent before its fixtures are complete` | `src/controller/harnesses/claude-definition.test.ts` | `loadHarnesses` with `claudeHarness` and `fixtures: "incomplete"`: `get("claude")` gives `failure` `harness-not-complete`. With `fixtures: "complete"` it gives `success`. |
| `HRN-21: the definition has no credential of a person` | same | The JSON text of `claudeHarness` has no text that matches `sk-ant-`, and each path of `seed`, `credentials`, `skills` and `memory` has no `..` and does not start with `/`. |
| `HRN-19: the definition has the elements of table 1` | same | `harnessDefinitionSchema` accepts `claudeHarness.definition`. `npm`, `bin`, `resume`, `modelFlag` and `domains` are equal to their values in `claudeFacts`. |

**Acceptance**

```sh
bun test src/controller/harnesses/claude-definition.test.ts
MINDHEAD_ALLOW_PUBLIC=1 bun scripts/dev/test-real-harness.ts --until skills
bun run check
```

Expected: `3 pass`, `0 fail`; seven lines from `installation` to `skills`, each with `ok` or, for `continuation_from_current`, `not_applicable`; exit code 0.

**Done when**
- [ ] `claude-definition.ts` contains no literal value that the facts file has.
- [ ] The definition has no container option, no mount and no capability.

**Out of scope.** The status signals and the fixtures (M3-S6-T14). The sign-in elements `accounts`, `login` and `signIn` (M3-S7).

**Common mistakes.** If a real test fails, do not weaken the test. Correct the facts file from a new reading, or write a question.

### M3-S6-T14 Read the events of Claude Code

- Size: medium
- Depends on: M3-S6-T13
- Implements: none
- Secondary: HRN-53
- Read: docs/specs/agents/agent-status.md sections 4.3, 4.4 and 4.7 with table 3; docs/build/conventions.md section 6.7 (the second command contacts a public server)
- Files: create `src/supervisor/agent-status/claude-adapter.ts`; change `src/supervisor/agent-status/agent-run.ts`; change `src/controller/harnesses/claude-definition.ts`; change `src/testing/status-fixtures/player.ts`; create `src/supervisor/agent-status/claude-adapter.test.ts`
- Gives:
  - `readClaudeEvent` in `src/supervisor/agent-status/claude-adapter.ts`: `readClaudeEvent(body: string, at: number): StatusSignal | null`
  - `CLAUDE_EVENTS` in `src/controller/harnesses/claude-definition.ts`: `const CLAUDE_EVENTS: readonly string[]`
  - `playFixture` in `src/testing/status-fixtures/player.ts`: `playFixture(fixture: StatusFixture, adapter: "generic" | "claude"): Promise<{ at: number; state: string; source: string }[]>`
- Uses:
  - `StatusSignal` in `src/supervisor/agent-status/signals.ts`: `type StatusSignal = { source: "event" | "record"; at: number } & SignalData` (M3-S3-T07)
  - `readGenericEvent` in `src/supervisor/agent-status/generic.ts`: `readGenericEvent(body: string, at: number): StatusSignal` (M3-S3-T07)
  - `AgentRun` in `src/supervisor/agent-status/agent-run.ts`: `class AgentRun { constructor(options: AgentRunOptions); readonly runId: string; readonly startedAt: number; readonly terminal: string; hook(body: string): void; ended(exit: ProcessEnd): void; status(): AgentStatus; machine(): MachineState; output(): void }` (M3-S4-T02b)
  - `claudeHarness` in `src/controller/harnesses/claude-definition.ts`: `const claudeHarness: BuiltInHarness` (M3-S6-T13)
  - `claudeFact` in `src/controller/harnesses/claude-facts.ts`: `claudeFact<T>(name: ClaudeFactName, schema: z.ZodType<T>): T` (M3-S6-T01)
  - `STATUS_CONDITIONS` in `src/controller/harnesses/status-conditions.ts`: `const STATUS_CONDITIONS: readonly StatusCondition[]` (M3-S6-T08c)
  - `CONDITIONS` in `src/testing/status-fixtures/conditions.ts`: `const CONDITIONS: readonly { id: string; row: string; states: AgentState[]; background?: true }[]` (M3-S4-T10)
  - `scripts/dev/test-real-harness.ts`: `bun scripts/dev/test-real-harness.ts [--until <test name>]` (M3-S6-T13)

**Goal.** The events of the real Claude Code give the agent states of table 3.

**Steps**
1. In `claude-definition.ts`, export `CLAUDE_EVENTS`: `SessionStart`, `UserPromptSubmit`, `PermissionRequest`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `Stop`, `StopFailure`, `Interrupt`, `SubagentStart` and `SubagentStop`. In the settings file of `seed`, add `hooks` with `{"<event>": [{"hooks": [{"type": "command", "command": "mindhead hook"}]}]}` for each one.
2. In `claude-adapter.ts`, export `readClaudeEvent`. Read `hook_event_name` and the fields below with a `zod` schema that permits unknown fields. A text that is not JSON, an unknown event name and a missing field give the signal `not-readable` with the cause `<event name>: <field or "not known">`. `null` is an event without an effect.
3. Map: `SessionStart` to `ready`; `UserPromptSubmit` to `turn-start`; `Stop` to `turn-end` with the length of `background_tasks`, or 0 if it is absent; `Interrupt` to `turn-end` with 0; `SubagentStart` and `SubagentStop` to `helper-start` and `helper-end`.
4. Map `PermissionRequest`, and `PreToolUse` with `tool_name` `AskUserQuestion`, to `prompt-open` with `tool_use_id` as `prompt`; without this field, use `tool_name` and the SHA-256 of `tool_input`. `PostToolUse` and `PostToolUseFailure` give `prompt-answer` with the same identifier. Another `PreToolUse` gives `null`.
5. Map `StopFailure` to `turn-error` by its field `error`: `rate_limit` to `limited`; `authentication_failed` and `oauth_org_not_allowed` to `signed-out`; each other value to `failed` with `last_assistant_message` as `text`. The end of the process comes from the operating system, not from an event.
6. In `agent-run.ts`, `statusInterface` `claude` selects `readClaudeEvent` in the place of `readGenericEvent`. A `null` changes nothing. In `player.ts`, the adapter `claude` uses an `AgentRun` with this `statusInterface`.
7. Run the second command of Acceptance. If a condition does not come, print the bodies that the hook received, correct the names in this card's mapping from them, and write the difference into the file "docs/build/questions.md".

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-53: the events of a turn give the states` | `src/supervisor/agent-status/claude-adapter.test.ts` | `SessionStart`, `UserPromptSubmit`, `Stop` with two `background_tasks` give `ready`, `turn-start` and `turn-end` with `background` 2. `SubagentStop` gives `helper-end`. |
| `HRN-53: a prompt opens and closes with one identifier` | same | `PermissionRequest` and `PostToolUse` with `tool_use_id` `t1` give `prompt-open` and `prompt-answer` with `prompt` `t1`. `PreToolUse` with `tool_name` `Bash` gives `null`. |
| `HRN-53: an error of the provider gives its state` | same | `StopFailure` with `rate_limit`, `authentication_failed` and `server_error` gives the reasons `limited`, `signed-out` and `failed`. |
| `HRN-53: a renamed event is not readable` | same | `hook_event_name` `StopNow` gives `not-readable` with the cause `StopNow: not known`, and never `turn-end`. |
| `HRN-53: the conditions of the harness tests are those of table 3` | same | The identifiers and the states of `STATUS_CONDITIONS` are equal to those of `CONDITIONS`. |

**Acceptance**

```sh
bun test src/supervisor/agent-status/claude-adapter.test.ts
MINDHEAD_ALLOW_PUBLIC=1 bun scripts/dev/test-real-harness.ts
bun run check
```

Expected: `5 pass`, `0 fail`; eight lines, `status ok`, and each other line with `ok` or `not_applicable`; exit code 0.

**Done when**
- [ ] An event without the present run identifier has no effect (AST-17).
- [ ] No event body goes into the log.

**Common mistakes.** `SubagentStop` is not the end of a turn.

### M3-S6-T14b Record the status fixtures of Claude Code

- Size: medium
- Depends on: M3-S6-T14
- Implements: none
- Secondary: HRN-53
- Read: docs/specs/agents/agent-status.md section 4.7 with table 3; docs/build/conventions.md section 6.7 (the first command contacts a public server)
- Files: change `scripts/dev/record-status-fixtures.ts`; create `src/testing/status-fixtures/samples/claude.json`; change `src/testing/status-fixtures/releases.ts`; change `src/controller/harnesses/claude-definition.ts`; change `src/controller/harnesses/claude-facts.json`; change `src/controller/harnesses/claude-facts.test.ts`; create `src/controller/harnesses/claude-fixtures.test.ts`
- Gives:
  - `src/testing/status-fixtures/samples/claude.json`: `StatusFixtureSet with harness "claude" and the version of claude-facts.json`
- Uses:
  - `STATUS_CONDITIONS` in `src/controller/harnesses/status-conditions.ts`: `const STATUS_CONDITIONS: readonly StatusCondition[]` (M3-S6-T08c)
  - `startTestContainer` in `src/controller/harnesses/test-container.ts`: `startTestContainer(context: HarnessTestContext, options?: { image?: string; home?: Uint8Array }): Promise<Outcome<TestContainer, string>>` (M3-S6-T07)
  - `missingConditions` in `src/testing/status-fixtures/format.ts`: `missingConditions(set: StatusFixtureSet): string[]` (M3-S4-T10)
  - `playFixture` in `src/testing/status-fixtures/player.ts`: `playFixture(fixture: StatusFixture, adapter: "generic" | "claude"): Promise<{ at: number; state: string; source: string }[]>` (M3-S6-T14)
  - `compareFixture` in `src/testing/status-fixtures/player.ts`: `compareFixture(fixture: StatusFixture, played: ExpectedState[]): string[]` (M3-S4-T10)
  - `fixturesFor` in `src/testing/status-fixtures/releases.ts`: `fixturesFor(harness: string, version: string): Outcome<Found<StatusFixtureSet>>` (M3-S4-T11)
  - `StatusFixtureSet` in `src/testing/status-fixtures/format.ts`: `type StatusFixtureSet = { harness: string; version: string; recordedAt: string; fixtures: StatusFixture[]; absent: { condition: string; statement: string }[] }` (M3-S4-T10)
  - `readClaudeEvent` in `src/supervisor/agent-status/claude-adapter.ts`: `readClaudeEvent(body: string, at: number): StatusSignal | null` (M3-S6-T14)
  - `claudeHarness` in `src/controller/harnesses/claude-definition.ts`: `const claudeHarness: BuiltInHarness` (M3-S6-T13)
  - `claudeFacts` in `src/controller/harnesses/claude-facts.ts`: `const claudeFacts: { version: string; readAt: string; values: Record<ClaudeFactName, { value: unknown; source: "help" | "run" | "documentation" }> }` (M3-S6-T01)
  - `requirePublicAccess` in `src/testing/public-access.ts`: `requirePublicAccess(host: string, env: Record<string, string | undefined>): void` (M1-S3-T02)
  - `scripts/dev/record-status-fixtures.ts`: `bun scripts/dev/record-status-fixtures.ts <harness>` (M3-S4-T11)

**Goal.** Saved copies of the real signals of Claude Code open the harness for use.

**Steps**
1. In `record-status-fixtures.ts`, add the harness `claude`. It calls `requirePublicAccess("registry.npmjs.org", process.env)`, starts `startTestContainer` with the version of `claudeFacts`, and does each condition of `STATUS_CONDITIONS` with its `make` for `claude`.
2. In the container, a program `mindhead` first in `PATH` writes each hook input with its time to a file, as for the scripted harness. Save the events, the new lines of the conversation record below the fact `transcripts`, the terminal output and the end of the process with their times.
3. Write one `StatusFixtureSet` to `samples/claude.json` with the expected states of table 3. A condition that the harness does not show gets an entry in `absent` with `does not occur: <reason>`. Replace the home directory, the session identifiers and each header value by fixed texts.
4. Examine the file. In the record lines, find the field that marks the start of a turn and the field that marks its end, and write their paths into `claude-facts.json` as `recordTurnStart` and `recordTurnEnd` with the source `run`. Add the two names to the list in `claude-facts.test.ts`.
5. In `releases.ts`, add the set to the list that `fixturesFor` reads.
6. In `claude-definition.ts`, set `fixtures` of `claudeHarness` to `complete`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-53: the fixtures of the version give the states of table 3` | `src/controller/harnesses/claude-fixtures.test.ts` | For each fixture of `samples/claude.json`, `compareFixture(fixture, await playFixture(fixture, "claude"))` is `[]`. |
| `HRN-53: the fixtures are complete and of the version of the facts` | same | `missingConditions(set)` is `[]`, and `set.version` is `claudeFacts.version`. Without the fixture of the condition `turn-end-background` and its entry in `absent`, `missingConditions` is `["turn-end-background"]`. |
| `HRN-53: a renamed event fails the comparison` | same | In a copy of the fixture for the end of a turn, replace `"Stop"` by `"StopNow"`. `compareFixture` gives one line or more. |
| `HRN-53: no fixture has data of a person` | same | The text of `samples/claude.json` contains no `authorization`, no `x-api-key` and no `/home/` other than `/home/agent`. |

**Acceptance**

```sh
MINDHEAD_ALLOW_PUBLIC=1 bun scripts/dev/record-status-fixtures.ts claude
bun test src/controller/harnesses/claude-fixtures.test.ts src/controller/harnesses/claude-facts.test.ts
bun run check
```

Expected: the last line `14 conditions recorded or absent`; `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each fixture came from the real program, and none was written by hand.
- [ ] `HarnessSet.get("claude")` gives `success`.

### M3-S6-T15 Give the harness versions to the clients

- Size: medium
- Depends on: M3-S6-T14b
- Implements: none
- Secondary: HRN-18, HRN-23, HRN-24, HRN-26, HRN-31
- Read: docs/specs/interfaces/server-interface.md table 4, the row "Harness and model"
- Files: change `src/shared/api/harnesses.ts`; change `src/controller/harnesses/calls.ts`; create `src/controller/harnesses/harness-view.ts`; change `src/controller/server-interface/state.ts`; create `src/controller/harnesses/harness-view.test.ts`
- Gives:
  - `HarnessView` in `src/shared/api/harnesses.ts`: `type HarnessView = { id: string; name: string; structuredSource: boolean; current?: string; newest?: string; pin?: string; versions: VersionView[]; hosts: { hostId: string; host: string; version: string; cause: string }[]; lastAnswerAt?: number; lastFailure?: { at: number; cause: string } }`
  - `VersionView` in `src/shared/api/harnesses.ts`: `type VersionView = { version: string; state: VersionState; testsAt?: number; failed?: { test: string; cause: string; at: number } }`
  - `harness.update` in `src/shared/api/harnesses.ts`: `harness.update({ id?: string }): null`
  - `harnessViews` in `src/controller/harnesses/harness-view.ts`: `harnessViews(controller: Controller): HarnessView[]`
- Uses:
  - `listVersions` in `src/controller/harnesses/version-store.ts`: `listVersions(store: Store, harnessId: string): { version: string; record: HarnessVersionRecord }[]` (M3-S6-T04)
  - `readCurrentVersion` in `src/controller/harnesses/version-store.ts`: `readCurrentVersion(store: Store, harnessId: string): Found<{ version: string; record: HarnessVersionRecord }>` (M3-S6-T04)
  - `readFailedVersions` in `src/controller/harnesses/approval.ts`: `readFailedVersions(store: Store, harnessId: string): { version: string; test: HarnessTestName; cause: OutsideText; at: number }[]` (M3-S6-T10)
  - `readHostVersions` in `src/controller/harnesses/version-selection.ts`: `readHostVersions(store: Store, harnessId: string): HostVersionNote[]` (M3-S6-T11)
  - `readPinView` in `src/controller/harnesses/pin.ts`: `readPinView(store: Store, definition: HarnessDefinition): Found<{ pin: string; newest: string | null }>` (M3-S6-T12)
  - `harnessAnswerKind` in `src/shared/records/hosts.ts`: `const harnessAnswerKind: RecordKind<{ harness: string; lastAnswerAt?: number; newest?: string; lastFailure?: { at: number; cause: string } }>` (M3-S6-T04)
  - `mayTestAt` in `src/controller/harnesses/version-wait.ts`: `mayTestAt(record: HarnessVersionRecord, pinned: boolean, now: number): number` (M3-S6-T09)
  - `Controller.discovery` in `src/controller/components/start-controller.ts`: `controller.discovery: HarnessDiscovery` (M3-S6-T04b)
  - `VersionSchedule.repeatFailed` in `src/controller/harnesses/version-wait.ts`: `repeatFailed(harnessId: string): Promise<void>` (M3-S6-T10)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)
  - `harnessHandlers` in `src/controller/harnesses/calls.ts`: `harnessHandlers(controller: Controller): Map<string, Handler>` (M3-S6-T09)
  - `stateHandlers` in `src/controller/server-interface/state.ts`: `stateHandlers(controller: Controller): Map<string, Handler>` (M3-S1-T10)

**Goal.** Each client can read the versions, the failures and the pins of each harness, and ask for new versions.

**Steps**
1. In `src/shared/api/harnesses.ts`, export `HarnessView` and `VersionView` with their schemas, and define `harness.update` with `defineMethod`, the class `external` and the result `null`. The view is an addition to the specification: table 4 of Server interface has no field names for this row.
2. In `harness-view.ts`, export `harnessViews`: one entry for each harness of the set. `testsAt` of a `waiting` version is `mayTestAt`. `failed` comes from `readFailedVersions`, `hosts` from `readHostVersions` with the name of the host, `pin` and `newest` from `readPinView`, and the times from the record of `harnessAnswerKind`. An absent fact is an absent field.
3. In `state.ts`, put the result into the list `harness` of the objects of `state`.
4. In `calls.ts`, add the handler of `harness.update`. It calls `repeatFailed` for the harness, or for each one, starts `askNow` and answers `null` at once. The questions and the tests continue. An unknown identifier gives `object-not-known`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HRN-18: the view has the last answer and the later failure` | `src/controller/harnesses/harness-view.test.ts` | With `lastAnswerAt` 1000 and `lastFailure` `{ at: 2000, cause: "timeout" }` in the store, the view has the two values. |
| `HRN-23: the view has the failed test` | same | A `failed` version 1.1.0 with the test `start` and the cause `no signal` gives the entry `1.1.0` in `versions`, with `failed.test` `start` and `failed.cause` `no signal`. |
| `HRN-24: harness.update repeats a failed version` | same | The handler of `harness.update` with `{ id: "scripted-package" }` gives `success` with `null`, and the state of the failed version is `waiting`. With `{ id: "absent" }` it gives `failure` `object-not-known`. |
| `HRN-26: the view has a host with a different version` | same | A host record with `lastGoodVersion` 1.0.0 and `failureCause` `disk full` gives one entry in `hosts` with the host name, 1.0.0 and `disk full`. |
| `HRN-31: the view has the pin and the newest version` | same | The definition with `@1.0.0` and `newest` 1.1.0 gives `pin` `1.0.0` and `newest` `1.1.0`. |

**Acceptance**

```sh
bun test src/controller/harnesses/harness-view.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A harness without a package has an empty list `versions` and no `newest`.
- [ ] No value of the view is `false` or empty in the place of a fact that is not known.

### M3-S6-T15b Show the harnesses on the command line

- Size: medium
- Depends on: M3-S6-T15
- Implements: CLI-39
- Secondary: HRN-18, HRN-23, HRN-26, HRN-31
- Read: docs/specs/interfaces/command-line.md section 4 table 7 and "Output"
- Files: create `src/cli/commands/harness.ts`; change `src/cli/command.ts`; create `src/cli/commands/harness.test.ts`; create `tests/e2e/cli-harness.test.ts`; create `scripts/dev/demo-m3-s6.ts`
- Gives:
  - `HARNESS_COMMANDS` in `src/cli/commands/harness.ts`: `const HARNESS_COMMANDS: CommandSpec[]`
  - `harnessText` in `src/cli/commands/harness.ts`: `harnessText(views: HarnessView[], now: number): string`
- Uses:
  - `HarnessView` in `src/shared/api/harnesses.ts`: `type HarnessView = { id: string; name: string; structuredSource: boolean; current?: string; newest?: string; pin?: string; versions: VersionView[]; hosts: { hostId: string; host: string; version: string; cause: string }[]; lastAnswerAt?: number; lastFailure?: { at: number; cause: string } }` (M3-S6-T15)
  - `VersionView` in `src/shared/api/harnesses.ts`: `type VersionView = { version: string; state: VersionState; testsAt?: number; failed?: { test: string; cause: string; at: number } }` (M3-S6-T15)
  - `harness.update` in `src/shared/api/harnesses.ts`: `harness.update({ id?: string }): null` (M3-S6-T15)
  - `harness.except` in `src/shared/api/harnesses.ts`: `harness.except({ id: string; version: string }): null` (M3-S6-T09)
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `connectToServer` in `src/cli/server-connection.ts`: `connectToServer(context: CliContext): Promise<Outcome<ApiClient, "server-does-not-answer" | "server-not-started" | "contact-file-not-readable">>` (M3-S2-T03)
  - `resultOf` in `src/cli/output.ts`: `resultOf<T>(outcome: Outcome<T> & { error?: ApiError }, what: string, toText: (value: T) => string): CommandResult` (M3-S2-T04)
  - `table` in `src/cli/output.ts`: `table(columns: string[], rows: string[][]): string` (M3-S2-T04)
  - `quoteOutside` in `src/cli/quote.ts`: `quoteOutside(text: string, source: string): string` (M3-S2-T12)
  - `state` in `src/shared/api/state.ts`: `state({}): { revision: string; objects: Record<string, object[]> } // one list for each kind of table 4 of docs/specs/interfaces/server-interface.md that has a card; here host, project, workspace and seenMark` (M3-S1-T10)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)

**Goal.** A person sees each harness version with its state and asks for new versions, and one script shows the sprint.

**Steps**
1. In `harness.ts`, export `HARNESS_COMMANDS` and add them to `COMMANDS`. `mindhead harness` reads the list `harness` of `state` and prints `harnessText`. With `--json`, the data is `{ harnesses: HarnessView[] }`.
2. `harnessText` prints `table` with the columns `HARNESS`, `CURRENT`, `NEWEST`, `STATE` and `LAST ANSWER`, one row for each harness. An absent value is `not known`, and for a harness without a package `-`. `STATE` is the state of the newest version; for `waiting` it is `waiting, tests at <ISO time>`.
3. Below the table, print one line for each fact: `<harness> <version> failed the test <test>:` and the cause; `Host <host> uses <harness> <version>:` and the cause; `<harness> is pinned to <pin>. The newest version is <newest>.`
4. Also `The package registry did not answer for <harness> at <ISO time>:` and the cause, and `<harness> has no structured status source.` Each cause is `quoteOutside(cause, <source>)`, with the source `harness` or `package registry`.
5. `mindhead harness update [name]` calls `harness.update`. Then it reads `state` each second, until `lastAnswerAt` or `lastFailure.at` of each asked harness is new, at most 15 seconds. It prints `harnessText` and the line `An agent gets a new version only after its harness tests pass.`
6. `mindhead harness except <name> <version>` calls `harness.except` and prints `The tests of <name> <version> start without the wait.` This subcommand is an addition to the specification.
7. Create `scripts/dev/demo-m3-s6.ts` with `registry-server` and a server on a temporary `MINDHEAD_HOME`. Publish 1.0.0 with an old time and start an agent. Publish 1.1.0 now and show `waiting`. Give the exception, wait for `approved`, and start a second agent with 1.1.0. Publish a 1.2.0 with `replace` of `turn-end` by `turn-over`, give the exception, and show the failed test `status`.
8. The script prints `STEP <n> OK` for each of these six steps and `M3-S6 DEMO PASSED` as its last line. It exits with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-39: harness shows the versions and update finds a new one` | `tests/e2e/cli-harness.test.ts` | With 1.0.0 current, publish 1.1.0 and run `harness update` with `runCli`: exit code 0, and the row has `1.1.0` and `waiting`. A new workspace has the agent run version `1.0.0`. After `harness except scripted-package 1.1.0` and the state `approved`, the next new workspace has `1.1.0`. |
| `HRN-18: the time of the last answer and the later cause are shown` | `src/cli/commands/harness.test.ts` | `harnessText` for `lastAnswerAt` 0 and `lastFailure` `{ at: 60000, cause: "timeout" }` contains `1970-01-01T00:00:00` and `The package registry did not answer for scripted-package at 1970-01-01T00:01:00`, and then `timeout`. |
| `HRN-23: a failed version shows its test and its cause` | same | The text contains `scripted-package 1.1.0 failed the test start:`. A cause with the byte 0x1b gives an output without this byte. |
| `HRN-26 HRN-31: a different host version and a pin are shown` | same | The text contains `Host build uses scripted-package 1.0.0:` with `disk full`, and `scripted-package is pinned to 1.0.0. The newest version is 1.1.0.` |

**Acceptance**

```sh
bun test src/cli/commands/harness.test.ts
bun test tests/e2e/cli-harness.test.ts
bun scripts/dev/demo-m3-s6.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; the last line is `M3-S6 DEMO PASSED`; exit code 0.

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
MINDHEAD_ALLOW_PUBLIC=1 bun scripts/dev/test-real-harness.ts
```

Expected: the first command prints `STEP <n> OK` for each step and `M3-S6 DEMO PASSED` as its last line.
The second command needs the public package registry and no account. It prints eight lines for Claude Code, each with `ok` or `not_applicable`.
