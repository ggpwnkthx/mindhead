# M6-S9 Release

Milestone: M6 release
Sprint: M6-S9
Depends on: M6-S8b
Requirements: CLI 66-67; INS 36-42, 58-59, 64-67; TST 23-27, 44-45, 53-57, 61-62
Specifications: docs/specs/interfaces/command-line.md, docs/specs/product/installation.md, docs/specs/quality/testing.md
Tasks: 24
New dependencies: @guidepup/guidepup (screen reader driver, in the package tests/screenreader only), @guidepup/playwright (browser with the screen reader, same package), @playwright/test (the browser builds that @guidepup/playwright needs, same package)

## Goal

The release workflow makes one program file for each platform, with checksums, a signature, a license notice and a change list, and stops if a check of the release did not pass.
The screen reader suite operates the window and writes transcripts.
The procedures for the tests by hand exist, and the exit demonstration of the milestone passes.

## Prerequisites

```sh
bun run check
bun scripts/licenses.ts
bun scripts/status-page.ts --check
bun run test:e2e
```

Expected: each command exits with 0.
The jobs for the other operating systems and the signature run only on the build service. A person with access to the repository starts them.

## Deliveries

- D1: The release workflow builds one program file for each platform, with the checks and the files of INS-36 to INS-42, INS-58, INS-59 and INS-64 to INS-67 (M6-S9-T01, M6-S9-T02, M6-S9-T03, M6-S9-T03b, M6-S9-T04, M6-S9-T05, M6-S9-T05b, M6-S9-T10).
- D2: Before a release, the automatic run does the end-to-end suites on each supported host platform and engine and the screen reader suite, with one repeat of a failed screen reader test (TST-53 to TST-57) (M6-S9-T04, M6-S9-T05b, M6-S9-T09).
- D3: The screen reader suite is a separate package, writes transcripts and examines the search (TST-23 to TST-27, TST-44, TST-45) (M6-S9-T07, M6-S9-T07b, M6-S9-T08, M6-S9-T08b, M6-S9-T09).
- D4: The release procedure examines the digest of the default operating system image (TST-61, TST-62) (M6-S9-T06).
- D5: The CLI has a command for each operation of a person (CLI-66, CLI-67) (M6-S9-T11, M6-S9-T12, M6-S9-T12b, M6-S9-T12c).
- D6: `docs/release/real-model-test.md` gives the six steps of the real-model test as a procedure for a person, and the status page has a row for its date and result (M6-S9-T13).
- D7: `docs/release/checklist.md` has one step for each row of the section "Checks by a person" of `docs/build/roadmap.md`, and a test compares the two lists (M6-S9-T13b).
- D8: The release gate refuses a release without the results of the real trials of the orchestrator guide, of the skill assessment measurement and of the comparison of the status fixtures (M6-S9-T04b, M6-S9-T04c, M6-S9-T04d).
- D9: `sh scripts/demo/m6.sh` passes (M6-S9-T14).

## Tasks

### M6-S9-T01 Build the program file of each platform

- Size: medium
- Depends on: none
- Implements: INS-36, INS-38
- Read: docs/specs/product/installation.md sections 4.1 and 4.9
- Files: create `scripts/release/build-files.ts`; create `scripts/release/build-files.test.ts`; change `package.json`
- Gives:
  - `parseVersion` in `scripts/release/build-files.ts`: `parseVersion(text: string): Outcome<[number, number, number], "bad_version">`
  - `versionIsFree` in `scripts/release/build-files.ts`: `versionIsFree(root: string, version: string): Promise<Outcome<true, "in_use">>`
  - `RELEASE_DIRECTORY` in `scripts/release/build-files.ts`: `const RELEASE_DIRECTORY = "dist/release"`
  - `buildRelease` in `scripts/release/build-files.ts`: `buildRelease(options: { root: string; version: string; steps?: readonly ReleaseStep[] }): Promise<Outcome<string[], "bad_version" | "in_use" | "step_failed">>`
  - `ReleaseStep` in `scripts/release/build-files.ts`: `type ReleaseStep = { name: string; when: "before_build" | "after_build"; run(options: { root: string; version: string; directory: string }): Promise<Outcome<true, string>> }`
- Uses:
  - `buildProgram` in `scripts/build.ts`: `buildProgram(entry: string, outfile: string, options?: { platform?: string; version?: string }): Promise<number> // the exit code of bun build --compile` (M6-S5-T03)
  - `PLATFORMS` in `scripts/platforms.ts`: `const PLATFORMS: readonly { name: "linux-x64" | "linux-arm64" | "darwin-x64" | "darwin-arm64"; level: "supported" | "experimental" }[]` (M6-S5-T01)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)

**Goal.** One command makes the directory of a release with a program file for each platform and their checksums.

**Steps**
1. `parseVersion` accepts exactly three numbers with dots between them and without a zero at the front (INS-38). Each other text gives `bad_version`.
2. `versionIsFree` runs `git tag --list v<version>` in `root`. A line gives `in_use`. If `git` ends with a code other than 0, it gives `unknown`: the version is possibly not free.
3. `buildRelease` runs the two checks, runs the `before_build` steps and makes a new, empty `RELEASE_DIRECTORY` under `root`. For each entry of `PLATFORMS`, call `buildProgram` with the absolute CLI entry and output paths, and `{ platform: name, version }`. Name each file `mindhead-<version>-<platform>`.
4. Write `SHA256SUMS` with one SHA-256 and file basename per line, ordered by platform name. Then run the `after_build` steps and return the directory’s file names. The default `RELEASE_STEPS` is empty in this card. T02 and T03 add their steps.
5. If a step or the build fails (including a nonzero build exit code), remove `RELEASE_DIRECTORY` and give `step_failed` with the name of the step and its message.
6. The main part calls `buildRelease` with `PRODUCT_VERSION`, prints one line for each file, and exits with 1 at a failure. Add the script `"release:build": "bun scripts/release/build-files.ts"`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-38: a version has three numbers and is new` | `scripts/release/build-files.test.ts` | `1.2.3` gives `[1, 2, 3]`. `1.2`, `v1.2.3`, `01.2.3` and `1.2.3-rc1` give `bad_version`. In a repository with the tag `v1.2.3`, `versionIsFree` gives `in_use` for `1.2.3` and `success` for `1.2.4`. |
| `INS-38: a failed read of the tags refuses the release` | same | In a directory without a repository, `versionIsFree` gives `unknown`, and `buildRelease` makes no `dist/release`. |
| `INS-36: each program file has its checksum` | same | After `bun run release:build`, `sha256sum -c SHA256SUMS` exits with 0 and prints one line for each entry of `PLATFORMS`. After one changed byte in a copy of the directory, it exits with 1. |
| `INS-36: a failed step leaves no release directory` | same | A step with `after_build` that gives a `failure` gives `step_failed`, and `dist/release` is absent. |

**Acceptance**

```sh
bun test scripts/release/build-files.test.ts
bun run release:build && ls dist/release
bun run check
```

Expected: `4 pass`, `0 fail`; four program files and `SHA256SUMS`; exit code 0.

**Done when**
- [ ] The release wrapper and the ordinary build compile the program through the same function.

**Out of scope.** The license files (T02), the change list (T03) and the signature (T05).

### M6-S9-T02 Write the license files of a release

- Size: medium
- Depends on: M6-S9-T01
- Implements: INS-64, INS-65, INS-66, INS-67
- Secondary: PRD-42, PRD-44
- Read: docs/specs/product/installation.md section 4.9 (the last two paragraphs)
- Files: create `scripts/release/license-notice.ts`; change `scripts/licenses.ts`; change `scripts/release/build-files.ts`; change `scripts/external-parts.json`; create `scripts/release/license-notice.test.ts`
- Gives:
  - `renderNotice` in `scripts/release/license-notice.ts`: `renderNotice(parts: readonly ExternalPart[], texts: ReadonlyMap<string, string>): string`
  - `licenseStep` in `scripts/release/license-notice.ts`: `const licenseStep: ReleaseStep`
  - `findDownloads` in `scripts/licenses.ts`: `findDownloads(root: string): Promise<string[]>`
  - `ExternalPart` in `scripts/licenses.ts`: `type ExternalPart = { name: string; version: string; maker: string; license: string; terms: string; examined: string | null; group: "release" | "image_build"; text?: string }`
- Uses:
  - `readParts` in `scripts/licenses.ts`: `readParts(root: string): Promise<Outcome<ExternalPart[], "unknown_license" | "bad_file">>` (M6-S8-T07)
  - `licenseProblems` in `scripts/licenses.ts`: `licenseProblems(parts: readonly ExternalPart[], options: { release: boolean }): string[]` (M6-S8-T07)
  - `ReleaseStep` in `scripts/release/build-files.ts`: `type ReleaseStep = { name: string; when: "before_build" | "after_build"; run(options: { root: string; version: string; directory: string }): Promise<Outcome<true, string>> }` (M6-S9-T01)
  - `buildRelease` in `scripts/release/build-files.ts`: `buildRelease(options: { root: string; version: string; steps?: readonly ReleaseStep[] }): Promise<Outcome<string[], "bad_version" | "in_use" | "step_failed">>` (M6-S9-T01)
  - `LICENSE`: `the text of the MIT license` (M6-S8-T07)
  - `images/pins.json`: `pinned download versions, digests and integrity values by processor` (M1-S3-T02)

**Goal.** Each release contains the MIT license and a notice for each external part, and a part without a known license stops the build.

**Steps**
1. In `licenses.ts`, `findDownloads` reads the files below `images/`: each package name of `images/pins.json`, each `https://` address, each `npm install` name, and `<system packages>` for `apt-get install`. `readParts` gives `unknown_license` with each result that agrees with no `name` and no `terms` of the list of external parts. `<system packages>` belongs to `Ubuntu`.
2. `renderNotice` has the two sections `Parts in this release` and `Parts that an image build downloads from their makers`. Each part has a line `<name> <version>, <maker>, <license>`. In the first section, its license text comes below this line.
3. A license text comes from the file `LICENSE*`, `LICENCE*` or `COPYING*` in the package directory. For a part of `scripts/external-parts.json` with the group `release`, it comes from the field `text` of its entry: add this field to `ExternalPart` as optional.
4. `licenseStep` runs `before_build`: `readParts`, `licenseProblems` with `release: false`, and the search for the texts. The gate (T04b) examines the dates of `examined`. A part of the first section without a text gives `unknown_license`.
5. Export a second step `noticeStep` with `after_build`, which copies `LICENSE` and writes `NOTICE.txt` into the release directory. Add the two steps to `RELEASE_STEPS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-64 PRD-42: a release contains the text of the MIT license` | `scripts/release/license-notice.test.ts` | `LICENSE` of the release directory has the same bytes as `LICENSE` of the build tree. |
| `INS-65 INS-66 PRD-44: the notice has each part in its group` | same | Each part of `readParts` with `release` is in the first section only, and each one with `image_build` in the second section only. `Ubuntu` is in the second one. |
| `INS-67: a package without a license stops the build` | same | In a temporary root with a package without the field `license`, the result is `step_failed` with the name of the package, and no release directory exists. |
| `INS-67: a new download without an entry stops the build` | same | A line `RUN curl https://downloads.test/x` in an image definition of a temporary root gives `step_failed` with `https://downloads.test/x`. |

**Acceptance**

```sh
bun test scripts/release/license-notice.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `bun run release:build` exits with 0 in the build tree.

**Common mistakes.** Do not write `unknown` as a license into the notice. The build must stop.

### M6-S9-T03 Examine the change list of a release

- Size: medium
- Depends on: M6-S9-T01
- Implements: INS-39, INS-40
- Read: docs/specs/product/installation.md sections 4.4, 4.5 and 4.9
- Files: create `CHANGES.md`; create `scripts/release/change-list.ts`; create `docs/release/interfaces/README.md`; change `scripts/release/build-files.ts`; create `scripts/release/change-list.test.ts`
- Gives:
  - `Interfaces` in `scripts/release/change-list.ts`: `type Interfaces = { version: string; schema: number; protocol: number; settings: string[]; oldestUpgrade: string; jsonFields: Record<string, string[]> }`
  - `readInterfaces` in `scripts/release/change-list.ts`: `readInterfaces(): Interfaces`
  - `compareChanges` in `scripts/release/change-list.ts`: `compareChanges(before: Found<Interfaces>, now: Interfaces, section: string): string[]`
  - `securityGaps` in `scripts/release/change-list.ts`: `securityGaps(root: string, section: string): Promise<Outcome<string[], "git_failed">>`
  - `changeListStep` in `scripts/release/change-list.ts`: `const changeListStep: ReleaseStep`
- Uses:
  - `ReleaseStep` in `scripts/release/build-files.ts`: `type ReleaseStep = { name: string; when: "before_build" | "after_build"; run(options: { root: string; version: string; directory: string }): Promise<Outcome<true, string>> }` (M6-S9-T01)
  - `buildRelease` in `scripts/release/build-files.ts`: `buildRelease(options: { root: string; version: string; steps?: readonly ReleaseStep[] }): Promise<Outcome<string[], "bad_version" | "in_use" | "step_failed">>` (M6-S9-T01)
  - `MIGRATIONS` in `src/controller/store/migrations.ts`: `const MIGRATIONS: readonly Migration[]` (M0-S2-T08)
  - `CONTROLLER_SCHEMA_VERSION` in `src/controller/store/store.ts`: `const CONTROLLER_SCHEMA_VERSION = 1` (M0-S2-T01b)
  - `PROTOCOL` in `src/shared/link/protocol.ts`: `const PROTOCOL: ProtocolSupport` (M2-S5-T08)
  - `SCHEMA_RELEASES` in `src/controller/installation/releases.ts`: `const SCHEMA_RELEASES: readonly SchemaRelease[]` (M6-S5-T02)
  - `PROJECT_SETTINGS` in `src/shared/project-settings.ts`: `const PROJECT_SETTINGS: readonly ProjectSetting[]` (M1-S5-T05)
  - `DEFAULT_GLOBAL_SETTINGS` in `src/shared/global-settings.ts`: `const DEFAULT_GLOBAL_SETTINGS: GlobalSettings` (M1-S5-T11)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)

**Goal.** The build refuses a release whose change list does not tell a change of the schema, the protocol, the settings or the security.

**Steps**
1. Create `CHANGES.md` with one section `## <version>` for each release. Its first lines are `Schema version: <n>`, `Protocol version: <n>`, `Settings files: none` or the changed names, `Oldest version for a direct upgrade: <version>` and `Security: none` or one line for each corrected fault. The list of changes follows. Write the section of `PRODUCT_VERSION`.
2. `readInterfaces` takes the values from the code: the highest `to` of `MIGRATIONS` or `CONTROLLER_SCHEMA_VERSION`, `PROTOCOL.newest.version`, the keys of `PROJECT_SETTINGS` and `DEFAULT_GLOBAL_SETTINGS`, and the `first` of the oldest row of `SCHEMA_RELEASES` with the main version of `PRODUCT_VERSION` or the one before it. `jsonFields` is `{}` until T03b.
3. `compareChanges` gives one text `<name>: <old> is now <new>, and the section does not say it` for each difference that the lines of the section do not have. For `found: false`, the lines must have the present values. An `oldestUpgrade` that differs from the code always gives a text.
4. `securityGaps` reads the commits since the newest tag `v*` (all commits without a tag). Each one with a line `Security: <text>` must have this text in the section.
5. `changeListStep` runs `before_build`. It reads the newest file of `docs/release/interfaces/`. A text of step 3 or 4 is a `failure`. The main part with `--write` writes `docs/release/interfaces/<version>.json` after a release. The document that this card creates in that directory says that no person changes such a file by hand.
6. Export `changeFileStep` with `after_build`: it writes the section to `CHANGES-<version>.md` in the release directory. Add the two steps to `RELEASE_STEPS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-39: a change of the schema, protocol or settings must be in the list` | `scripts/release/change-list.test.ts` | For each of the three differences, a section without it gives one text that starts with `schema`, `protocol` or `settings`. A section with it gives none. |
| `INS-40: the list has each corrected security fault` | same | A repository with one commit `Security: closes a hole` and a section with `Security: none` gives one text that contains `closes a hole`. |
| `INS-40: the list has the oldest release for a direct upgrade` | same | An absent line, and the value `0.0.1` in place of that of the code, each give a text that starts with `oldestUpgrade`. |
| `INS-39: a damaged file of the earlier release stops the build` | same | The text `{` in `docs/release/interfaces/0.1.0.json` gives a `failure` with this file name. |

**Acceptance**

```sh
bun test scripts/release/change-list.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `readInterfaces` contains no value of its own.

**Common mistakes.** An unreadable file of the earlier release is a failure. It is not the first release.

### M6-S9-T03b Keep the field names of the JSON output

- Size: small
- Depends on: M6-S9-T03
- Implements: none
- Secondary: CLI-42
- Read: docs/specs/interfaces/command-line.md section 4 "Output" and CLI-42
- Files: change `scripts/release/change-list.ts`; create `scripts/release/json-fields.test.ts`
- Gives:
  - `fieldNames` in `scripts/release/change-list.ts`: `fieldNames(schema: z.ZodType): string[]`
  - `removedFields` in `scripts/release/change-list.ts`: `removedFields(before: Record<string, string[]>, now: Record<string, string[]>): string[]`
- Uses:
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `Interfaces` in `scripts/release/change-list.ts`: `type Interfaces = { version: string; schema: number; protocol: number; settings: string[]; oldestUpgrade: string; jsonFields: Record<string, string[]> }` (M6-S9-T03)
  - `readInterfaces` in `scripts/release/change-list.ts`: `readInterfaces(): Interfaces` (M6-S9-T03)
  - `compareChanges` in `scripts/release/change-list.ts`: `compareChanges(before: Found<Interfaces>, now: Interfaces, section: string): string[]` (M6-S9-T03)
  - `defineMethod` in `src/shared/api/method.ts`: `defineMethod(definition: MethodDefinition): MethodDefinition` (M3-S1-T03)

**Goal.** A release that removes or renames a field of the JSON output does not build.

**Steps**
1. `fieldNames` gives the sorted paths of the fields of a schema, for example `items[].name`. Use `z.toJSONSchema(schema, { unrepresentable: "any" })`, and go into `properties`, `items`, `anyOf` and `$defs`. A reference that occurs again inside itself ends the path.
2. In `readInterfaces`, set `jsonFields` to `fieldNames(definition.result)` for each entry of `METHODS`. The JSON output of a command has the result of its method.
3. `removedFields` gives `<method> <path>` for each path of `before` that `now` does not have. A new path and a new method give nothing.
4. In `compareChanges`, add one text for each removed field. No line of the change list permits it: the field names of the JSON stay the same.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-42: a removed or renamed field stops the release` | `scripts/release/json-fields.test.ts` | For a method with the fields `id` and `name`, a new schema with `id` and `title` gives one text `x.test name`, and `compareChanges` contains it. |
| `CLI-42: a new field is permitted` | same | A new schema with one more field gives an empty list. |
| `CLI-42: each method has its fields in the interfaces` | same | `readInterfaces().jsonFields` has each name of `METHODS`, and the entry of `project.add` is not empty. |

**Acceptance**

```sh
bun test scripts/release/json-fields.test.ts
bun test scripts/release/change-list.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `compareChanges` with `found: false` gives no text about a field.

### M6-S9-T04 Refuse a release without its results

- Size: medium
- Depends on: M6-S9-T01
- Implements: INS-41, TST-53, TST-55
- Read: docs/specs/quality/testing.md section 4 "The build and the automatic run" with table 1
- Files: create `scripts/release/suite-result.ts`; create `scripts/release/gate.ts`; change `package.json`; create `scripts/release/gate.test.ts`
- Gives:
  - `scripts/release/suite-result.ts`: `bun scripts/release/suite-result.ts <suite> <target> -- <command>`
  - `SuiteResult` in `scripts/release/suite-result.ts`: `type SuiteResult = { suite: "check" | "e2e" | "browser" | "screenreader"; target: string; system: string; version: string; revision: string; osImage: string; date: string; result: "pass" | "fail"; failed: string[] }`
  - `suiteResultSchema` in `scripts/release/suite-result.ts`: `const suiteResultSchema: z.ZodType<SuiteResult>`
  - `GateContext` in `scripts/release/gate.ts`: `type GateContext = { root: string; version: string; revision: string; now: number; results: readonly SuiteResult[] }`
  - `GateCheck` in `scripts/release/gate.ts`: `type GateCheck = { name: string; run(context: GateContext): Promise<string[]> }`
  - `GATE_CHECKS` in `scripts/release/gate.ts`: `const GATE_CHECKS: readonly GateCheck[]`
  - `requiredSuites` in `scripts/release/gate.ts`: `requiredSuites(): { suite: SuiteResult["suite"]; target: string }[]`
  - `releaseGate` in `scripts/release/gate.ts`: `releaseGate(context: GateContext, checks?: readonly GateCheck[]): Promise<string[]>`
- Uses:
  - `SUPPORT_ITEMS` in `src/shared/support-levels.ts`: `const SUPPORT_ITEMS: readonly SupportItem[]` (M6-S8-T01)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** One command decides if a revision can become a release. It accepts only results of that exact revision.

**Steps**
1. `bun scripts/release/suite-result.ts <suite> <target> -- <command>` runs the command, writes `dist/results/<suite>-<target>.json`, and ends with the exit code of the command. `failed` has the names after `(fail) ` in its output. `revision` is `git rev-parse HEAD`, `system` is `ID` and `VERSION_ID` of `/etc/os-release`, `osImage` is `DEFAULT_OS_IMAGE`.
2. `requiredSuites` gives `check` on `ubuntu-24.04`, `browser` on `chromium`, and `e2e` on `<engine>@local` and `<engine>@ssh` for `podman` and `docker` of each `supported` engine of `SUPPORT_ITEMS`.
3. The first entry of `GATE_CHECKS` has the name `suites`. For each required suite, it gives `<suite> <target>: no passed result for <revision>`, or for a failed one `<suite> <target>: failed: <names>`. A result of a different revision does not count.
4. `releaseGate` runs each check and gives all texts with the name of the check in front. A check that throws gives `<name>: <message>`.
5. The main part reads `dist/results/*.json` with the schema. A file that does not agree gives the text `results: <file name>: not readable`. It prints each text and exits with 1 if there is one, else it prints `release permitted`. With `--explain` it prints the same texts and exits with 0.
6. Add the script `"release:gate": "bun scripts/release/gate.ts"`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-41: a revision without a passed automatic run is refused` | `scripts/release/gate.test.ts` | With no result, with a failed `check`, and with one of a different revision, `releaseGate` has a text that starts with `suites: check ubuntu-24.04`. |
| `TST-53: each supported platform and engine needs an end-to-end result` | same | With the results of `podman@local` and `podman@ssh` only, the texts have `docker@local` and `docker@ssh`. |
| `TST-55: one failed end-to-end test stops the release` | same | A result with `failed: ["TST-12: x"]` gives a text with `TST-12: x`. |
| `TST-53 TST-55: complete results permit the release` | same | With a passed result for each entry of `requiredSuites`, the check `suites` gives an empty list. |
| `INS-41: a damaged result file is refused` | same | The main part with the text `{` in `dist/results/x.json` of a temporary root prints `results: x.json: not readable` and exits with 1. |

**Acceptance**

```sh
bun test scripts/release/gate.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The gate has no option that omits a check.

**Common mistakes.** Do not write a result file by hand to make the gate pass.

### M6-S9-T04b Refuse a release without its records

- Size: medium
- Depends on: M6-S9-T02, M6-S9-T04
- Implements: none
- Secondary: PRD-28, PRF-34
- Read: docs/specs/product/definition.md PRD-28; docs/specs/quality/performance.md PRF-34
- Files: create `scripts/release/record-checks.ts`; change `scripts/release/gate.ts`; create `scripts/release/record-checks.test.ts`
- Gives:
  - `RECORD_CHECKS` in `scripts/release/record-checks.ts`: `const RECORD_CHECKS: readonly GateCheck[]`
  - `automaticResults` in `scripts/release/record-checks.ts`: `automaticResults(results: readonly SuiteResult[]): LevelResult[]`
  - `sameProduct` in `scripts/release/record-checks.ts`: `sameProduct(root: string, tested: string, revision: string): Promise<Outcome<boolean, "git_failed">>`
- Uses:
  - `GateCheck` in `scripts/release/gate.ts`: `type GateCheck = { name: string; run(context: GateContext): Promise<string[]> }` (M6-S9-T04)
  - `GateContext` in `scripts/release/gate.ts`: `type GateContext = { root: string; version: string; revision: string; now: number; results: readonly SuiteResult[] }` (M6-S9-T04)
  - `GATE_CHECKS` in `scripts/release/gate.ts`: `const GATE_CHECKS: readonly GateCheck[]` (M6-S9-T04)
  - `SuiteResult` in `scripts/release/suite-result.ts`: `type SuiteResult = { suite: "check" | "e2e" | "browser" | "screenreader"; target: string; system: string; version: string; revision: string; osImage: string; date: string; result: "pass" | "fail"; failed: string[] }` (M6-S9-T04)
  - `SUPPORT_ITEMS` in `src/shared/support-levels.ts`: `const SUPPORT_ITEMS: readonly SupportItem[]` (M6-S8-T01)
  - `LevelResult` in `scripts/release/level-results.ts`: `type LevelResult = { kind: ItemKind; item: string; test: LevelTest; result: "pass" | "fail"; date: string; version: string; revision: string; standIns: string[]; person?: string; service?: string; accountOwner?: "project owner" }` (M6-S8-T08)
  - `readResults` in `scripts/release/level-results.ts`: `readResults(root: string, version: string): Promise<Outcome<LevelResult[], "bad_record">>` (M6-S8-T08)
  - `missingResults` in `scripts/release/level-results.ts`: `missingResults(items: readonly SupportItem[], results: readonly LevelResult[], version: string, revision: string): string[]` (M6-S8-T08)
  - `readRecords` in `scripts/perf-report.ts`: `readRecords(directory: string): Promise<Outcome<MeasurementRecord[], "bad_record" | "not_readable">>` (M6-S6-T15)
  - `releaseGaps` in `scripts/perf-report.ts`: `releaseGaps(records: readonly MeasurementRecord[], version: string): string[]` (M6-S6-T15)
  - `scripts/licenses.ts`: `bun scripts/licenses.ts [--release]` (M6-S8-T07)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** The gate also needs the level results, the measurements, the examined licenses and a status page that agrees with them.

**Steps**
1. `automaticResults` makes the level results of the automatic suites: `check` gives `unit-suite` of `linux-x64`; `e2e` gives `e2e-suite` and `deep-examination` of its engine and of the host platform `linux-x64`, and `e2e-suite` of the controller platform; `browser` gives `browser-tests` of `chromium-desktop`. The end-to-end suite contains the tests of the deep examination.
2. `sameProduct` is `true` if `git diff --name-only <tested> <revision>` has only the change list and paths below `docs/`. A record in a commit changes the revision, but not the product. This is an addition to the specification.
3. The check `levels` takes `readResults(root, version)` and `automaticResults(results)`. It gives a record the present revision if `sameProduct` is `true` for its revision. Then it gives the texts of `missingResults`. A `bad_record` is a text.
4. The check `limits` gives the texts of `releaseGaps` with `readRecords("<root>/docs/release/records/<version>")`. `not_readable` gives `no measurement for <version>`.
5. The check `licenses` runs `bun scripts/licenses.ts --release` in `root`, and gives each line of its output if the exit code is not 0.
6. The check `status-page` runs `bun scripts/status-page.ts --check` in `root`. An exit code other than 0 gives `docs/status.md does not agree with the records`.
7. Add the four checks to `GATE_CHECKS`. The main part with `--write` writes each entry of `automaticResults` for `dist/results/*.json` as `docs/release/records/<version>/level-<item>-<test>.json`, for the status page.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-28: an absent level result of a supported item stops the release` | `scripts/release/record-checks.test.ts` | In a root without records, `levels` has one text for each level test of each `supported` item. |
| `PRF-34: a limit without a complete record stops the release` | same | In a root without records, `limits` gives `no measurement for 1.0.0`. With a record with `complete: false`, it gives a text that starts with its limit. |
| `PRD-28: a record counts for a later commit of documents only` | same | In a repository with a record of its first commit, a second commit in `docs/` keeps the record valid. A third commit in `src/` gives the text of the absent result. |
| `PRD-28: a status page that disagrees stops the release` | same | In a root with a changed `docs/status.md`, `status-page` gives one text. |

**Acceptance**

```sh
bun test scripts/release/record-checks.test.ts
bun test scripts/release/gate.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test writes a record below `docs/release/records/` of the build tree.

### M6-S9-T04c Refuse a release without the trials of the guide

- Size: small
- Depends on: M6-S9-T04
- Implements: none
- Secondary: GDE-33, GDE-36, GDE-37, GDE-38, GDE-43, GDE-44, GDE-45
- Read: docs/specs/orchestration/orchestrator-guide.md GDE-33, GDE-36 to GDE-38 and GDE-43 to GDE-45
- Files: create `scripts/release/evidence-checks.ts`; change `scripts/release/gate.ts`; create `scripts/release/evidence-checks.test.ts`
- Gives:
  - `guideCheck` in `scripts/release/evidence-checks.ts`: `guideCheck(command?: readonly string[]): GateCheck`
- Uses:
  - `GateCheck` in `scripts/release/gate.ts`: `type GateCheck = { name: string; run(context: GateContext): Promise<string[]> }` (M6-S9-T04)
  - `GateContext` in `scripts/release/gate.ts`: `type GateContext = { root: string; version: string; revision: string; now: number; results: readonly SuiteResult[] }` (M6-S9-T04)
  - `GATE_CHECKS` in `scripts/release/gate.ts`: `const GATE_CHECKS: readonly GateCheck[]` (M6-S9-T04)
  - `evaluateRevision` in `scripts/guide/check-evaluation.ts`: `evaluateRevision(plan: EvaluationPlan, records: { file: string; record: TrialRecord }[], revision: string): Evaluation` (M5-S5-T14)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** The gate refuses a release whose guide revision has no complete and good trials with real models.

**Steps**
1. `guideCheck` gives a check with the name `guide`. It runs `bun scripts/guide/check-evaluation.ts` in `root`, or `command` in a test.
2. If the exit code is 0 and the last line is `RELEASE OK`, it gives an empty list. Else it gives one text for each line that does not end with a fraction `<n>/10`, and the line that starts with `RELEASE REFUSED:`. A command that does not end in 60 seconds gives `no answer`.
3. Add `guideCheck()` to `GATE_CHECKS`. The fractions go to the record: write the lines of the command to `docs/release/records/<version>/guide.txt` when the list is empty.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `GDE-33 GDE-43 GDE-44: a guide without its trials stops the release` | `scripts/release/evidence-checks.test.ts` | In a root without `docs/release/guide-trials/`, the list has a text with `RELEASE REFUSED:`. |
| `GDE-36 GDE-37 GDE-45: a problem of a trial stops the release` | same | A command that prints `s1 m1 10/10`, `empty model version` and `RELEASE REFUSED: problems`, and exits with 1, gives two texts. |
| `GDE-38: the fractions are in the release record` | same | A command that prints `s1 m1 9/10` and `RELEASE OK` gives an empty list, and `guide.txt` has the first line. |

**Acceptance**

```sh
bun test scripts/release/evidence-checks.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test commits no invented trial to the build tree.

### M6-S9-T04d Refuse a release without its other examinations

- Size: medium
- Depends on: M6-S9-T04
- Implements: none
- Secondary: AST-50, SKL-63, ACC-1, ACC-50, ACC-56
- Read: docs/specs/agents/agent-status.md AST-50; docs/specs/agents/skills.md SKL-63; docs/specs/quality/accessibility.md ACC-1, ACC-50 and ACC-56
- Files: create `scripts/release/harness-checks.ts`; change `scripts/release/gate.ts`; change `scripts/release/level-results.ts`; create `scripts/release/harness-checks.test.ts`
- Gives:
  - `EXAMINATION_CHECKS` in `scripts/release/harness-checks.ts`: `const EXAMINATION_CHECKS: readonly GateCheck[]`
  - `LevelResult` in `scripts/release/level-results.ts`: `type LevelResult = { kind: ItemKind; item: string; test: LevelTest; result: "pass" | "fail"; date: string; version: string; revision: string; standIns: string[]; person?: string; service?: string; accountOwner?: "project owner"; harnessVersion?: string }`
- Uses:
  - `fixtureGaps` in `src/testing/status-fixtures/releases.ts`: `fixtureGaps(tested: { harness: string; version: string }[]): string[]` (M3-S4-T11)
  - `GateCheck` in `scripts/release/gate.ts`: `type GateCheck = { name: string; run(context: GateContext): Promise<string[]> }` (M6-S9-T04)
  - `GateContext` in `scripts/release/gate.ts`: `type GateContext = { root: string; version: string; revision: string; now: number; results: readonly SuiteResult[] }` (M6-S9-T04)
  - `GATE_CHECKS` in `scripts/release/gate.ts`: `const GATE_CHECKS: readonly GateCheck[]` (M6-S9-T04)
  - `SUPPORT_ITEMS` in `src/shared/support-levels.ts`: `const SUPPORT_ITEMS: readonly SupportItem[]` (M6-S8-T01)
  - `readResults` in `scripts/release/level-results.ts`: `readResults(root: string, version: string): Promise<Outcome<LevelResult[], "bad_record">>` (M6-S8-T08)
  - `levelResultSchema` in `scripts/release/level-results.ts`: `const levelResultSchema: z.ZodType<LevelResult>` (M6-S8-T08)
  - `checkExaminations` in `scripts/check-accessibility-records.ts`: `checkExaminations(text: string, need: ExaminationNeed): string[]` (M4-S11-T15)
  - `checkWcag` in `scripts/check-accessibility-records.ts`: `checkWcag(text: string): string[]` (M4-S11-T15)
  - `docs/release/skill-assessment.md`: `the table with model, harness, version, date, correct harmful, correct harmless, unclear` (M5-S9-T11)
  - `docs/accessibility/examinations.md`: `screen reader examination log, with one row per task and run` (M4-S11-T15)

**Goal.** The gate needs the status fixtures, the measurement of the assessment and the examinations with a screen reader.

**Steps**
1. The check `status-fixtures`: the tested versions are the field `harnessVersion` of the passed records `real-model-podman` and `real-model-docker`. Add this optional field to `levelResultSchema`. The list has the texts of `fixtureGaps`, and `no tested version of <harness>` for a `supported` harness without one.
2. The check `skill-assessment`: the table of `docs/release/skill-assessment.md` must have one row with a harness of the level `supported` and a date in the last 366 days before `now`. Else the text is `no measured model of a supported harness`.
3. The check `accessibility`: the texts of `checkExaminations` with `release` and the version, those with `yearly`, and one text for each row of `docs/accessibility/wcag.md` with the result `not examined` or `fail`.
4. Add the three checks to `GATE_CHECKS`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `AST-50: a tested version without status fixtures stops the release` | `scripts/release/harness-checks.test.ts` | A record with `harnessVersion` `9.9.9` gives a text with `9.9.9`. Without a record, the text is `no tested version of claude`. |
| `SKL-63: a release needs a measured model` | same | An empty table, and a row that is 400 days old, each give the text of step 2. A row of today gives none. |
| `ACC-1 ACC-50 ACC-56: an absent examination stops the release` | same | With an empty table and one criterion `not examined`, the list has a text for `release`, one for `yearly` and one for the criterion. |

**Acceptance**

```sh
bun test scripts/release/harness-checks.test.ts
bun test scripts/release/level-results.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The tests read copies in a temporary root and change no document of the build tree.

### M6-S9-T05 Sign a release and write its text

- Size: medium
- Depends on: M6-S9-T03
- Implements: INS-37, INS-59
- Secondary: INS-1, PRD-42
- Read: docs/specs/product/installation.md section 4.9; docs/build/conventions.md section 6.7
- Files: create `scripts/release/sign.ts`; create `scripts/release/release-text.ts`; create `scripts/release/publish.ts`; change `package.json`; create `scripts/release/release-text.test.ts`
- Gives:
  - `signRelease` in `scripts/release/sign.ts`: `signRelease(options: { directory: string; repository: string; cosign?: string }): Promise<Outcome<true, "not_signed" | "not_verified">>`
  - `verifyCommand` in `scripts/release/sign.ts`: `verifyCommand(repository: string): string[]`
  - `renderReleaseText` in `scripts/release/release-text.ts`: `renderReleaseText(input: { version: string; repository: string; section: string; files: string[] }): string`
  - `missingFiles` in `scripts/release/release-text.ts`: `missingFiles(version: string, files: readonly string[]): string[]`
- Uses:
  - `LICENSE`: `the text of the MIT license` (M6-S8-T07)
  - `requirePublicAccess` in `src/testing/public-access.ts`: `requirePublicAccess(host: string, env: Record<string, string | undefined>): void` (M1-S3-T02)
  - `RELEASE_DIRECTORY` in `scripts/release/build-files.ts`: `const RELEASE_DIRECTORY = "dist/release"` (M6-S9-T01)
  - `PLATFORMS` in `scripts/platforms.ts`: `const PLATFORMS: readonly { name: "linux-x64" | "linux-arm64" | "darwin-x64" | "darwin-arm64"; level: "supported" | "experimental" }[]` (M6-S5-T01)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)

**Goal.** A command signs the checksum file, and the text of a release has all that a person needs to examine it.

**Steps**
1. `verifyCommand` gives `cosign verify-blob --bundle SHA256SUMS.bundle --certificate-identity https://github.com/<repository>/.github/workflows/release.yml@refs/heads/main --certificate-oidc-issuer https://token.actions.githubusercontent.com SHA256SUMS` as a list.
2. `signRelease` runs `cosign sign-blob --yes --bundle SHA256SUMS.bundle SHA256SUMS` in the directory. This puts the signature and the certificate into the public signature record. Then it runs `verifyCommand` itself. An exit code other than 0, or no answer in 120 seconds, stops the release.
3. `missingFiles` gives each absent file of a release: `mindhead-<version>-<platform>` for each `PLATFORMS`, `SHA256SUMS`, `SHA256SUMS.bundle`, `LICENSE`, `NOTICE.txt` and `CHANGES-<version>.md`.
4. `renderReleaseText` has the section of the change list, the sentence `Mindhead has the MIT license.`, the list of the files, the repository, `verifyCommand`, and `sha256sum --check --ignore-missing SHA256SUMS`.
5. `publish.ts` calls `missingFiles`, and then runs `gh release create v<version> --target <revision> --notes-file <text>` with all files. It stops if the tag exists or a file is absent.
6. The main parts of `sign.ts` and `publish.ts` first call `requirePublicAccess` with `fulcio.sigstore.dev` and `api.github.com`. The repository is the variable `GITHUB_REPOSITORY`. Add the scripts `release:sign` and `release:publish`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-59: the release text has the examination command and the repository` | `scripts/release/release-text.test.ts` | The text has `verifyCommand` with spaces between its parts, the `sha256sum` command, and `acme/mindhead` for this repository. |
| `INS-37: a changed checksum fails the examination` | same | With a stand-in program for `cosign` that keeps a hash in the bundle and compares it, `signRelease` gives `success`. If the stand-in changes one byte between the two calls, it gives `not_verified`. |
| `INS-1: a release has one program file for each platform` | same | `missingFiles` gives an empty list for the complete list, and the name of the file of `linux-x64` without it. |
| `PRD-42: the release text has the license` | same | The text contains `MIT license` and not `GPL` or `Apache`. |
| `INS-37: no release work starts without its permission` | same | Without `MINDHEAD_ALLOW_PUBLIC`, the two main parts exit with 1 and start no program. |

**Acceptance**

```sh
bun test scripts/release/release-text.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No file of the build tree has a private key for signatures.

**Common mistakes.** Never run `release:publish` or `release:sign` in this session. A person does it on the build service.

### M6-S9-T05b Write the release workflow

- Size: small
- Depends on: M6-S9-T04b, M6-S9-T04c, M6-S9-T04d, M6-S9-T05
- Implements: INS-58
- Secondary: INS-37, INS-41, TST-53, TST-55, DMO-40
- Read: docs/specs/product/installation.md section 4.9; docs/build/conventions.md section 9
- Files: create `.github/workflows/release.yml`; create `scripts/release/release-workflow.test.ts`
- Gives: none
- Uses:
  - `scripts/release/suite-result.ts`: `bun scripts/release/suite-result.ts <suite> <target> -- <command>` (M6-S9-T04)
  - `requiredSuites` in `scripts/release/gate.ts`: `requiredSuites(): { suite: SuiteResult["suite"]; target: string }[]` (M6-S9-T04)
  - `SUPPORT_ITEMS` in `src/shared/support-levels.ts`: `const SUPPORT_ITEMS: readonly SupportItem[]` (M6-S8-T01)
  - `signRelease` in `scripts/release/sign.ts`: `signRelease(options: { directory: string; repository: string; cosign?: string }): Promise<Outcome<true, "not_signed" | "not_verified">>` (M6-S9-T05)
  - `releaseGate` in `scripts/release/gate.ts`: `releaseGate(context: GateContext, checks?: readonly GateCheck[]): Promise<string[]>` (M6-S9-T04)
  - `scripts/workflows.test.ts`: `bun test scripts/workflows.test.ts` (M0-S1-T14)
  - `scripts/scan-sample-data.ts`: `bun scripts/scan-sample-data.ts [directory]` (M6-S3-T11)
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)

**Goal.** The build service runs all suites, builds the files, signs them and publishes the release only after the gate permits it.

**Steps**
1. Create `release.yml` with only the trigger `workflow_dispatch`, `env: MINDHEAD_ALLOW_PUBLIC: "1"` and jobs on `ubuntu-24.04`. Install the runtime as `check.yml` does. Each action has a full commit hash, as `scripts/workflows.test.ts` examines it for the other files.
2. The job `check` runs `bun scripts/scan-sample-data.ts` and then `bun scripts/release/suite-result.ts check ubuntu-24.04 -- bun run check`. The job `browser` does the same for `bun run test:browser`.
3. The job `suites` has a matrix with the four targets `podman@local`, `docker@local`, `podman@ssh` and `docker@ssh`. For `ssh`, it runs `sh scripts/e2e/sshd-start.sh` first and uses the printed entry in `MINDHEAD_E2E_HOSTS`. It runs `bun run test:e2e` through `scripts/release/suite-result.ts`.
4. Each job uploads `dist/results/` with the condition `always()`.
5. The job `publish` has `needs` with each other job. It downloads the results and runs `bun run release:gate`, `bun run release:build`, `bun run release:sign` and `bun run release:publish` in this sequence. Only this job has the permissions `id-token: write` and `contents: write`. It installs `cosign` with a pinned version and its SHA-256 value.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-58 INS-37: only the last job can sign, after the build` | `scripts/release/release-workflow.test.ts` | `id-token: write` is only in `publish`. Its commands have the sequence `release:gate`, `release:build`, `release:sign`, `release:publish`. |
| `INS-41 TST-53 TST-55: the workflow publishes only after all suites` | same | `needs` of `publish` has each other job. The matrix of `suites` has the same targets as `requiredSuites` for `e2e`. No job has `continue-on-error`. |
| `DMO-40: the workflow searches the sample data for secrets first` | same | The first command of the job `check` is `bun scripts/scan-sample-data.ts`. |

**Acceptance**

```sh
bun test scripts/release/release-workflow.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The workflow has no command other than install steps, `sh scripts/e2e/sshd-start.sh` and `bun` commands.

### M6-S9-T06 Examine the digest of the base image

- Size: medium
- Depends on: M6-S9-T04
- Implements: TST-61, TST-62
- Read: docs/specs/quality/testing.md section 4 "Downloads of the image builds"; docs/build/conventions.md section 6.7
- Files: create `scripts/release/base-image.ts`; change `scripts/release/gate.ts`; create `scripts/release/base-image.test.ts`
- Gives:
  - `readNewestDigest` in `scripts/release/base-image.ts`: `readNewestDigest(options: { registry: string; auth?: string; image: string; tag: string }): Promise<Outcome<string, "bad_answer">>`
  - `BaseImageRecord` in `scripts/release/base-image.ts`: `type BaseImageRecord = { version: string; pinned: string; newest: string; date: string }`
  - `baseImageCheck` in `scripts/release/base-image.ts`: `const baseImageCheck: GateCheck`
- Uses:
  - `GateCheck` in `scripts/release/gate.ts`: `type GateCheck = { name: string; run(context: GateContext): Promise<string[]> }` (M6-S9-T04)
  - `GateContext` in `scripts/release/gate.ts`: `type GateContext = { root: string; version: string; revision: string; now: number; results: readonly SuiteResult[] }` (M6-S9-T04)
  - `GATE_CHECKS` in `scripts/release/gate.ts`: `const GATE_CHECKS: readonly GateCheck[]` (M6-S9-T04)
  - `requiredSuites` in `scripts/release/gate.ts`: `requiredSuites(): { suite: SuiteResult["suite"]; target: string }[]` (M6-S9-T04)
  - `SuiteResult` in `scripts/release/suite-result.ts`: `type SuiteResult = { suite: "check" | "e2e" | "browser" | "screenreader"; target: string; system: string; version: string; revision: string; osImage: string; date: string; result: "pass" | "fail"; failed: string[] }` (M6-S9-T04)
  - `DEFAULT_OS_IMAGE` in `src/controller/images/pins.ts`: `const DEFAULT_OS_IMAGE: string` (M1-S3-T02)
  - `PINS` in `src/controller/images/pins.ts`: `const PINS: Pins` (M1-S3-T02)
  - `requirePublicAccess` in `src/testing/public-access.ts`: `requirePublicAccess(host: string, env: Record<string, string | undefined>): void` (M1-S3-T02)
  - `scripts/images/newest-pins.ts`: `bun scripts/images/newest-pins.ts --write` (M1-S3-T02)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)

**Goal.** Each release has a record with the newest digest and the pinned digest, and the end-to-end results are for the pinned one.

**Steps**
1. `readNewestDigest` sends `HEAD <registry>/v2/<image>/manifests/<tag>` with the `Accept` value of an image index, and takes the header `docker-content-digest`. With `auth`, it first gets a token from this address. Its limit is 30 seconds. A header of a different form than `sha256:` and 64 hexadecimal digits gives `bad_answer`.
2. The main part calls `requirePublicAccess("registry-1.docker.io", process.env)`, asks for `library/ubuntu` with the tag `26.04`, and writes `docs/release/records/<version>/base-image.json`. Without an answer it writes nothing and exits with 1.
3. With `--pin`, it runs `bun scripts/images/newest-pins.ts --write` and deletes `dist/results/`.
4. `baseImageCheck` has the name `base-image`. Its texts: `no examination of the digest for <version>`; `the record is for a different digest` if `pinned` is not the digest of `DEFAULT_OS_IMAGE`; and `<target>: no end-to-end result with the pinned digest` for each `e2e` entry of `requiredSuites` without a passed result whose `osImage` is `DEFAULT_OS_IMAGE`.
5. Add it to `GATE_CHECKS`. A `newest` that differs from `pinned` gives no text: the main part prints `A newer digest is available.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-61: a release needs the examination of the digest` | `scripts/release/base-image.test.ts` | Without a record, the check gives the first text. With a local `Bun.serve` as the registry, `readNewestDigest` gives its digest. |
| `TST-61: a registry without an answer is not a current digest` | same | A registry that does not answer gives `unknown`. A header `x` gives `bad_answer`. No record exists after either one. |
| `TST-62: a new digest needs new end-to-end results` | same | Results with a different `osImage` give one text for each of the four targets. With the pinned one there is none. |

**Acceptance**

```sh
bun test scripts/release/base-image.test.ts
bun test scripts/release/gate.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test contacts the public registry.

### M6-S9-T07 Make the package of the screen reader suite

- Size: small
- Depends on: none
- Implements: TST-25, TST-45
- Read: docs/specs/quality/testing.md section 4 "Screen readers and transcripts"; docs/build/conventions.md section 2 (row "Screen reader suite")
- Files: create `tests/screenreader/src/session.ts`; create `tests/screenreader/src/transcript.ts`; change `.gitignore`; create `scripts/screenreader.test.ts`
- Gives:
  - `startWindow` in `tests/screenreader/src/session.ts`: `startWindow(): Promise<{ url: string; stop(): Promise<void> }>`
  - `Transcript` in `tests/screenreader/src/transcript.ts`: `class Transcript { constructor(file: string, facts: { system: string; reader: string; browser: string; version: string }); step(name: string, data: { spoken: string[]; selected: string; focused: string }): void }`
- Uses:
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `systemClock` in `src/shared/clock.ts`: `const systemClock: Clock` (M0-S1-T08)

**Goal.** The suite has its window in demo mode and a transcript that keeps each step.

**Steps**
1. `startWindow` uses `MINDHEAD_URL` if it has a value. Else it starts `dist/mindhead serve --demo --port 0` with a temporary `MINDHEAD_HOME` and reads the sign-in link from standard error (TST-45).
2. `Transcript.step` adds the step to its file immediately, so that a stopped run keeps its steps. The file starts with the facts and the date. A spoken line starts with `> `. The usual file is `tests/screenreader/transcripts/<reader>-<browser>-<test>.md`.
3. Add the line `tests/screenreader/transcripts/` to `.gitignore`.
4. The two files import only `node:` modules, so that a unit test can load them without the packages of the suite.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-25: each step is in the transcript also after a failure` | `scripts/screenreader.test.ts` | A child process writes two steps and then throws. The file has the two names, the spoken lines, the selection and the focus. |
| `TST-45: without MINDHEAD_URL the suite starts demo mode` | same | `startWindow()` gives an address whose answer to `hello` has `demo: true`. With `MINDHEAD_URL=http://x.test` it gives this address and starts no process. |

**Acceptance**

```sh
bun run build
bun test scripts/screenreader.test.ts
bun run check
```

Expected: exit code 0; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `stop` ends the server and removes its directory.

**Out of scope.** The packages of the suite and the reader (T07b).

### M6-S9-T07b Start a real screen reader from the suite

- Size: medium
- Depends on: M6-S9-T07
- Implements: TST-23
- Read: docs/specs/quality/testing.md section 4 "Screen readers and transcripts" and TST-23
- Files: create `tests/screenreader/package.json`; create `tests/screenreader/bun.lock`; create `tests/screenreader/src/reader.ts`; change `package.json`; change `tsconfig.json`; change `scripts/screenreader.test.ts`
- Gives:
  - `Reader` in `tests/screenreader/src/reader.ts`: `type Reader = { name: "nvda" | "voiceover" | "orca"; press(key: string): Promise<void>; next(): Promise<void>; previous(): Promise<void>; act(): Promise<void>; spoken(): Promise<string[]>; stop(): Promise<void> }`
  - `startReader` in `tests/screenreader/src/reader.ts`: `startReader(page: Page): Promise<Reader>`
- Uses:
  - `startWindow` in `tests/screenreader/src/session.ts`: `startWindow(): Promise<{ url: string; stop(): Promise<void> }>` (M6-S9-T07)
  - `Transcript` in `tests/screenreader/src/transcript.ts`: `class Transcript { constructor(file: string, facts: { system: string; reader: string; browser: string; version: string }); step(name: string, data: { spoken: string[]; selected: string; focused: string }): void }` (M6-S9-T07)

**Goal.** A separate package operates the window with a real screen reader.

**Steps**
1. Create `tests/screenreader/package.json` with exact versions of `@guidepup/guidepup`, `@guidepup/playwright` and `@playwright/test`, and make its own lock file with `bun install`. The root package file has none of them. Exclude `tests/screenreader` in `tsconfig.json`.
2. In `reader.ts`, wrap `nvda` on Windows and `voiceOver` on macOS of `@guidepup/guidepup`. On Linux, start `orca --replace --debug-file <file>`, send keys with the page, and read the lines `SPEECH OUTPUT:` of the file.
3. Add the script `"test:screenreader": "cd tests/screenreader && bun install --frozen-lockfile && bun x playwright test"`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-23: the type check and the unit suite do not need the suite` | `scripts/screenreader.test.ts` | The root package file and lock file have no `guidepup` and no `@playwright/test`. `tsconfig.json` excludes `tests/screenreader`. No file of `src/`, `scripts/`, `tests/e2e/` or `tests/browser/` imports from it, except this test. |

**Acceptance**

```sh
bun test scripts/screenreader.test.ts
rm -rf tests/screenreader/node_modules
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0; exit code 0.

**Done when**
- [ ] `bun run check` does not start a screen reader.

**Out of scope.** A run with a real reader on the build service (T08, T09).

### M6-S9-T08 Examine the search with each screen reader

- Size: medium
- Depends on: M6-S9-T07b
- Implements: TST-24, TST-26, TST-27, TST-44
- Read: docs/specs/quality/testing.md section 5 "The screen reader suite"; docs/build/conventions.md section 9
- Files: create `tests/screenreader/first-page.spec.ts`; create `tests/screenreader/search.spec.ts`; create `tests/screenreader/playwright.config.ts`; create `.github/workflows/screenreader.yml`; create `scripts/screenreader-workflow.test.ts`
- Gives: none
- Uses:
  - `startWindow` in `tests/screenreader/src/session.ts`: `startWindow(): Promise<{ url: string; stop(): Promise<void> }>` (M6-S9-T07)
  - `Transcript` in `tests/screenreader/src/transcript.ts`: `class Transcript { constructor(file: string, facts: { system: string; reader: string; browser: string; version: string }); step(name: string, data: { spoken: string[]; selected: string; focused: string }): void }` (M6-S9-T07)
  - `Reader` in `tests/screenreader/src/reader.ts`: `type Reader = { name: "nvda" | "voiceover" | "orca"; press(key: string): Promise<void>; next(): Promise<void>; previous(): Promise<void>; act(): Promise<void>; spoken(): Promise<string[]>; stop(): Promise<void> }` (M6-S9-T07b)
  - `startReader` in `tests/screenreader/src/reader.ts`: `startReader(page: Page): Promise<Reader>` (M6-S9-T07b)
  - `scripts/workflows.test.ts`: `bun test scripts/workflows.test.ts` (M0-S1-T14)

**Goal.** A person can start the suite on GitHub for each screen reader, and each transcript has the search and the search of one conversation.

**Steps**
1. In `playwright.config.ts`, define the projects `nvda-chromium`, `nvda-firefox`, `voiceover-webkit` and `orca-firefox`, with `workers: 1` and `retries: 0`.
2. In `first-page.spec.ts`, start the reader, open `#/agents`, call `next` three times and write a transcript step after each call.
3. In `search.spec.ts`, open `#/search`, type a word of the sample data, move through three hits, open one and go back. Then open the search of one conversation in the chat of this agent, and go to the next and the previous hit. Write a step after each action, with names that start with `search: ` or `search in conversation: `.
4. After each move, the spoken text must contain the name of the agent of the selected row. The other words can differ between readers: they go only into the transcript.
5. Create `screenreader.yml` with the triggers `workflow_dispatch` and `workflow_call`, and one job for each project: `windows-2025` for the two with NVDA, `macos-15` for VoiceOver and `ubuntu-24.04` for Orca. Each job runs `bun run build` and `bun run test:screenreader --project <name>`.
6. The last step of each job uploads `tests/screenreader/transcripts/` with the condition `always()`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-24 TST-44: a person can start each reader with its browser engines` | `scripts/screenreader-workflow.test.ts` | The workflow has `workflow_dispatch`, and its four jobs have the four projects of the configuration on the systems of step 5. |
| `TST-26: the transcripts are there after a failure` | same | The upload step of each job has the condition `always()`. |
| `TST-27: the suite examines the two searches` | same | The text of `search.spec.ts` has at least 4 step names that start with `search: ` and at least 2 that start with `search in conversation: `. |

**Acceptance**

```sh
bun test scripts/screenreader-workflow.test.ts
(cd tests/screenreader && bun install --frozen-lockfile && bun x playwright test --list)
bun run check
```

Expected: `3 pass`, `0 fail`; the tests of each of the four projects, and no reader starts; exit code 0.

**Done when**
- [ ] Each action of the workflow has a full commit hash.

**Common mistakes.** Do not remove a comparison because one reader says different words. Write the difference into the transcript.

### M6-S9-T08b Do the tasks of Accessibility with each screen reader

- Size: medium
- Depends on: M6-S9-T08
- Implements: none
- Secondary: ACC-35, ACC-36, ACC-49, PRV-36
- Read: docs/specs/quality/accessibility.md section 6 with table 2, ACC-35, ACC-36 and ACC-49; docs/specs/window/preview.md PRV-36
- Files: create `tests/screenreader/tasks.spec.ts`; create `tests/screenreader/speech.spec.ts`; create `scripts/screenreader-tasks.test.ts`
- Gives: none
- Uses:
  - `startWindow` in `tests/screenreader/src/session.ts`: `startWindow(): Promise<{ url: string; stop(): Promise<void> }>` (M6-S9-T07)
  - `Transcript` in `tests/screenreader/src/transcript.ts`: `class Transcript { constructor(file: string, facts: { system: string; reader: string; browser: string; version: string }); step(name: string, data: { spoken: string[]; selected: string; focused: string }): void }` (M6-S9-T07)
  - `Reader` in `tests/screenreader/src/reader.ts`: `type Reader = { name: "nvda" | "voiceover" | "orca"; press(key: string): Promise<void>; next(): Promise<void>; previous(): Promise<void>; act(): Promise<void>; spoken(): Promise<string[]>; stop(): Promise<void> }` (M6-S9-T07b)
  - `startReader` in `tests/screenreader/src/reader.ts`: `startReader(page: Page): Promise<Reader>` (M6-S9-T07b)

**Goal.** The suite does each task of table 2 with each reader, and examines the speech of the terminal and of the preview.

**Steps**
1. In `tasks.spec.ts`, write one test for each of the nine rows of table 2, with the first column as its name. Use only `Reader` and the keyboard, and demo mode. Write a step after each action.
2. Each test compares one text of the page at its end: for example, for `Answer`, the entry is absent in the needs list, and for `Remove`, the agent is still in `#/agents`.
3. In `speech.spec.ts`, the test `announcement` switches on "Speak new output" in a terminal of the sample data and types `seq 1 100`. The spoken lines after it are 11 or fewer: at most 10 lines of output and `lines omitted` (ACC-35).
4. The test `input not available` puts the focus into the terminal, and sets the page offline with `page.context().setOffline(true)`. The transcript has `Terminal input is not available.` in 10 seconds (ACC-36).
5. The test `pick` opens the preview of a sample agent, starts the pick and presses the down arrow three times. Each spoken text has the name of the element that the view shows as reached (PRV-36).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-49: each task of table 2 has a test in the suite` | `scripts/screenreader-tasks.test.ts` | The first column of table 2 in `docs/specs/quality/accessibility.md` and the names of the tests of `tasks.spec.ts` are the same nine texts. |
| `ACC-35 ACC-36 PRV-36: the suite examines the speech` | same | `speech.spec.ts` has the three tests `announcement`, `input not available` and `pick`, and each one has at least one `expect(`. |

**Acceptance**

```sh
bun test scripts/screenreader-tasks.test.ts
(cd tests/screenreader && bun x playwright test --list)
bun run check
```

Expected: `2 pass`, `0 fail`; nine tasks and three tests of the speech for each project, and no reader starts; exit code 0.

**Done when**
- [ ] Say in the last message that no reader ran in this session.

### M6-S9-T09 Repeat a failed screen reader test one time

- Size: medium
- Depends on: M6-S9-T05b, M6-S9-T06, M6-S9-T08b
- Implements: TST-54, TST-56, TST-57
- Read: docs/specs/quality/testing.md section 4 "Screen readers and transcripts" (the last paragraph)
- Files: create `scripts/release/repeat.ts`; change `.github/workflows/screenreader.yml`; change `.github/workflows/release.yml`; change `scripts/release/gate.ts`; change `scripts/release/gate.test.ts`; create `scripts/release/repeat.test.ts`
- Gives:
  - `RepeatResult` in `scripts/release/repeat.ts`: `type RepeatResult = { result: "pass" | "fail"; failedOnce: string[]; failedTwice: string[] }`
  - `runWithRepeat` in `scripts/release/repeat.ts`: `runWithRepeat(run: (tests: "all" | string[]) => Promise<Outcome<{ failed: string[] }, "not_started">>): Promise<RepeatResult>`
- Uses:
  - `SuiteResult` in `scripts/release/suite-result.ts`: `type SuiteResult = { suite: "check" | "e2e" | "browser" | "screenreader"; target: string; system: string; version: string; revision: string; osImage: string; date: string; result: "pass" | "fail"; failed: string[] }` (M6-S9-T04)
  - `requiredSuites` in `scripts/release/gate.ts`: `requiredSuites(): { suite: SuiteResult["suite"]; target: string }[]` (M6-S9-T04)
  - `releaseGate` in `scripts/release/gate.ts`: `releaseGate(context: GateContext, checks?: readonly GateCheck[]): Promise<string[]>` (M6-S9-T04)
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)

**Goal.** A screen reader test that fails one time does not stop a release, and a test that fails two times does.

**Steps**
1. `runWithRepeat` runs all tests, and then only the failed ones one more time. A run that gives `failure` or `unknown` gives `fail`.
2. The main part `bun scripts/release/repeat.ts <project>` runs `bun x playwright test --project <project> --reporter json` in `tests/screenreader/`. The second run adds `--grep` with the exact names. It writes `dist/results/screenreader-<project>.json` as a `SuiteResult` with `failedTwice` in `failed`, and prints `failedOnce`. It exits with 1 for `fail`.
3. In `screenreader.yml`, replace `bun run test:screenreader --project <name>` by this command, and upload `dist/results/` with `always()`.
4. In `release.yml`, add the job `screenreader` with `uses: ./.github/workflows/screenreader.yml`, and add it to `needs` of `publish`.
5. In `requiredSuites`, add `screenreader` for the four projects. In `gate.test.ts`, the complete results of a test come from `requiredSuites`, thus only the count of entries changes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-56: a test that fails one time runs again and passes` | `scripts/release/repeat.test.ts` | A run that fails with `a` only the first time gets `["a"]` as its second call. The result is `pass` with `failedOnce: ["a"]`. |
| `TST-57: a test that fails two times stops the release` | same | The result is `fail` with `failedTwice: ["a"]`. The gate with this record has a text with `screenreader nvda-chromium` and `a`. |
| `TST-57: a suite that did not start is not a pass` | same | `not_started` and `unknown` each give `fail`. |
| `TST-54: a release needs each browser engine of the suite` | same | Without results, the gate has a text for each of the four projects. `needs` of `publish` has `screenreader`. |

**Acceptance**

```sh
bun test scripts/release/repeat.test.ts
bun test scripts/release/gate.test.ts
bun test scripts/release/release-workflow.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `5 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other suite uses `runWithRepeat`.

### M6-S9-T10 Show that Mindhead does not upgrade itself

- Size: small
- Depends on: none
- Implements: INS-42
- Read: docs/specs/product/installation.md sections 4.5 and 4.9
- Files: create `src/controller/installation/no-self-upgrade.test.ts`; change `tests/e2e/program-file.test.ts`
- Gives: none
- Uses:
  - `ReleaseCheck` in `src/controller/definition/release-check.ts`: `class ReleaseCheck { constructor(deps: { clock: Clock; store: Store; location: Found<string>; mayContact(): boolean }); start(): void; stop(): void; newest(): Found<string> }` (M6-S7-T13b)
  - `mayContact` in `src/controller/definition/automatic-contacts.ts`: `mayContact(id: ContactId, settings: GlobalSettings): boolean` (M6-S7-T13)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `ALL_RECORD_KINDS` in `src/shared/records/all-kinds.ts`: `const ALL_RECORD_KINDS: readonly RecordKind<unknown>[]` (M0-S3-T02)
  - `TestClock` in `src/testing/test-clock.ts`: `class TestClock implements Clock { constructor(start: number); advance(ms: number): void }` (M0-S1-T08)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `startScriptedWorkspace` in `src/testing/scripted-workspace.ts`: `startScriptedWorkspace(target: E2eTarget, options: { prompt: string; name?: string; project?: string; network?: "public" | "allowlist" | "open"; allow?: string[] }): Promise<Outcome<ScriptedWorkspace, "start_failed">>` (M6-S7-T02)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)

**Goal.** Tests show that a newer release changes nothing on the machine until the person replaces the program file.

**Steps**
1. In the unit test, start a local `Bun.serve` that answers `/latest` with `{ "tag_name": "v99.0.0", "html_url": "http://127.0.0.1/r", "assets": [{ "browser_download_url": "<its address>/mindhead" }] }` and records each request.
2. Start `ReleaseCheck` with the location `/latest`, `mayContact: () => true` and a `TestClock`. Advance the clock 24 times by one hour.
3. In `program-file.test.ts`, copy `dist/mindhead` to a temporary directory. Keep its hash, mode and change time. Start `serve`, start a workspace, stop the server, and compare the three values.
4. Do the same with the mode `0555` of the file and of its directory.
5. In the unit test, search `src/` without the test files for `process.execPath`. A line with it must not contain `write`, `rename`, `unlink`, `chmod` or `copyFile`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-42: a newer release is shown and not downloaded` | `src/controller/installation/no-self-upgrade.test.ts` | `newest()` gives `99.0.0`. The server got only requests for `/latest`. |
| `INS-42: no code writes to the program file` | same | The search of step 5 gives an empty list. |
| `INS-42: the program file stays the same` | `tests/e2e/program-file.test.ts` | The hash, the mode and the change time are equal after the work. |
| `INS-42: the program works without the permission to change itself` | same | With the mode `0555`, `serve` answers and a workspace reaches `running`. |

**Acceptance**

```sh
bun test src/controller/installation/no-self-upgrade.test.ts
bun test tests/e2e/program-file.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The earlier tests of `tests/e2e/program-file.test.ts` stay.
- [ ] If a test fails, a question in `docs/build/questions.md` has the request or the changed value. This card changes no product file.

### M6-S9-T11 Compare the commands with the server methods

- Size: medium
- Depends on: none
- Implements: CLI-66
- Read: docs/specs/interfaces/command-line.md section 4 "The catalog" (tables 1 to 7, 9 and 10, and the list after table 10)
- Files: create `src/testing/command-catalog.ts`; create `src/cli/catalog.test.ts`
- Gives:
  - `CatalogRow` in `src/testing/command-catalog.ts`: `type CatalogRow = { table: number; command: string; options: string[] }`
  - `readCommandCatalog` in `src/testing/command-catalog.ts`: `readCommandCatalog(text: string): CatalogRow[]`
  - `METHOD_COMMANDS` in `src/testing/command-catalog.ts`: `const METHOD_COMMANDS: Record<string, string>`
  - `METHODS_WITHOUT_COMMAND` in `src/testing/command-catalog.ts`: `const METHODS_WITHOUT_COMMAND: readonly string[]`
- Uses:
  - `COMMANDS` in `src/cli/command.ts`: `const COMMANDS: CommandSpec[]` (M3-S2-T01)
  - `METHODS` in `src/shared/api/method.ts`: `const METHODS: Map<string, MethodDefinition>` (M3-S1-T03)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)

**Goal.** One test finds each server method and each row of the command catalog that the CLI does not have.

**Steps**
1. `readCommandCatalog` reads the tables from the text of `docs/specs/interfaces/command-line.md`. Each command in backticks of the first column gives one row. `command` has the words before the first `<`, `[`, `"` or `--`. A word with `/` between brackets `<on/off>` is an argument. `options` has each text that starts with `--`. The row `<command> --help` belongs to no table.
2. The lines `orchestrate <settings>` and `project set <project> <options>` get their options from the list after table 2 and from table 1 of `docs/specs/controller/projects.md`.
3. `METHODS_WITHOUT_COMMAND` has `agent.seen`, `queue.hold`, `queue.putBack`, `preview.open`, `preview.close`, `repo.against` and `schedule.next` of the list after table 10, and the methods that only connect a client: `hello`, `login.code`, `state`, `effect.get` and `confirmation.add`.
4. Write `METHOD_COMMANDS`: for each other name of `METHODS`, the path of the command that calls it, for example `"queue.add": "queue add"`. Take it from the last column of tables 1 to 10 and of tables 5 to 14 of Server interface.
5. In the test, compare the rows with `COMMANDS` in the two directions.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-66: each server method has a command or is in the list` | `src/cli/catalog.test.ts` | The keys of `METHOD_COMMANDS` and `METHODS_WITHOUT_COMMAND` together are the names of `METHODS`, without a name in both. Each value of `METHOD_COMMANDS` is a path of `COMMANDS`. |
| `CLI-66: each command and option of the catalog exists` | same | For each row, `COMMANDS` has the path, and its options contain each option of the row. The number of rows of each table is at least the number of its lines in the file. |
| `CLI-66: the CLI has no command outside the catalog` | same | Each path of `COMMANDS` is the `command` of a row, or is `help` or the empty path. |

**Acceptance**

```sh
bun test src/cli/catalog.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a command or an option is absent, a question in `docs/build/questions.md` has the row and its method. This card changes no product file.

**Out of scope.** The effect of each command (T12).

### M6-S9-T12 Run the commands of hosts, projects and workspaces

- Size: medium
- Depends on: M6-S9-T11
- Implements: CLI-67
- Read: docs/specs/interfaces/command-line.md section 4 "The catalog" (tables 1 to 3) and "Output"
- Files: create `src/testing/command-runs.ts`; create `tests/e2e/command-catalog.test.ts`
- Gives:
  - `CommandRun` in `src/testing/command-runs.ts`: `type CommandRun = { command: string; args: string[]; stdin?: string; answers?: string[]; exitCode: 0 | 3; check(home: string): Promise<Outcome<true, "no_effect">> }`
  - `COMMAND_RUNS` in `src/testing/command-runs.ts`: `const COMMAND_RUNS: CommandRun[]`
  - `runCommands` in `src/testing/command-runs.ts`: `runCommands(home: string, runs: readonly CommandRun[]): Promise<string[]>`
- Uses:
  - `readCommandCatalog` in `src/testing/command-catalog.ts`: `readCommandCatalog(text: string): CatalogRow[]` (M6-S9-T11)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `readConnection` in `src/cli/server-connection.ts`: `readConnection(directories: MindheadDirectories): Promise<Outcome<Found<ServerConnection>, "contact-file-not-readable">>` (M3-S2-T02)
  - `createApiClient` in `src/cli/api-client.ts`: `createApiClient(connection: ServerConnection, ids: IdSource, clock: Clock): ApiClient` (M3-S1-T09)
  - `ApiClient` in `src/cli/api-client.ts`: `interface ApiClient { call(method: string, params: object, options?: { operation?: string; timeoutMs?: number }): Promise<Outcome<unknown, ErrorCode> & { error?: ApiError }>; demo?: boolean } // demo: the answer of /api/hello, absent before the first call` (M6-S3-T15b)
  - `resolveDirectories` in `src/controller/installation/directories.ts`: `resolveDirectories(env: Record<string, string | undefined>, homeDir: string, tmpDir: string, userId: number): MindheadDirectories` (M0-S1-T12)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `E2eTarget` in `src/testing/e2e-target.ts`: `type E2eTarget = { name: string; engine: EngineAccess; home: string; settings: Record<string, unknown>; runId: string; cleanup(): Promise<void> }` (M1-S1-T12)
  - `makeGitRepository` in `src/testing/git-repository.ts`: `makeGitRepository(files: Record<string, string>): Promise<Outcome<{ path: string; head: string }, "git_failed">>` (M0-S1-T09)
  - `scripts/e2e/sshd-start.sh`: `sh scripts/e2e/sshd-start.sh // prints podman@ssh://<user>@127.0.0.1:<port>; MINDHEAD_E2E_SSHD_DIR and MINDHEAD_E2E_SSHD_PORT (2222); <directory>/bin/ssh calls the real ssh with -F <directory>/ssh_config` (M3-S13-T01)
  - `scripts/e2e/sshd-stop.sh`: `sh scripts/e2e/sshd-stop.sh // ends the server of the same directory and deletes the directory` (M3-S13-T01)

**Goal.** Each command of tables 1 to 3 ran one time as a real process and showed the effect of its operation.

**Steps**
1. `runCommands` does the runs one after the other with `runCli`, `--json` and the home. A run with `answers` uses `runWithAnswer`. It gives one text for each wrong exit code and each `check` that is not `success`. It repeats no run.
2. A `check` calls the server with `createApiClient` of the connection of `readConnection`, or reads the engine. For a command that only reads, it compares the JSON of the command with the same server call.
3. Write the runs of table 1 with two hosts: `local` and the one of `scripts/e2e/sshd-start.sh`. `serve`, `serve --new-controller` and `serve --demo` run as child processes in a home of their own. `host lost` acts on the second host at the end.
4. Write the runs of table 2 with a project of `makeGitRepository`. For `orchestrate --issue`, use the project of the git host stand-in of T12b: write this run there.
5. Write the runs of table 3 with the harness `scripted`. `attach` runs with `runWithAnswer` and the key `Ctrl-\`. `rm --force` has the answer `y`.
6. In the test, call `runCommands` with the runs of one table for each test.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-67: each command of table 1 does its operation` | `tests/e2e/command-catalog.test.ts` | `runCommands` gives an empty list for the runs of table 1. |
| `CLI-67: each command of table 2 does its operation` | same | The same for table 2. |
| `CLI-67: each command of table 3 does its operation` | same | The same for table 3, and each row of table 3 has a run. |

**Acceptance**

```sh
bun test tests/e2e/command-catalog.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a run fails, a question in `docs/build/questions.md` has the command, its exit code and its output. This card changes no product file.
- [ ] No `check` reads only the text that the command printed.

**Common mistakes.** If a result is not known, the run failed. Do not repeat a command until its `check` agrees.

### M6-S9-T12b Run the commands of work and services

- Size: medium
- Depends on: M6-S9-T12
- Implements: CLI-67
- Read: docs/specs/interfaces/command-line.md section 4 "The catalog" (tables 4 to 7)
- Files: change `src/testing/command-runs.ts`; change `tests/e2e/command-catalog.test.ts`
- Gives: none
- Uses:
  - `CommandRun` in `src/testing/command-runs.ts`: `type CommandRun = { command: string; args: string[]; stdin?: string; answers?: string[]; exitCode: 0 | 3; check(home: string): Promise<Outcome<true, "no_effect">> }` (M6-S9-T12)
  - `COMMAND_RUNS` in `src/testing/command-runs.ts`: `const COMMAND_RUNS: CommandRun[]` (M6-S9-T12)
  - `runCommands` in `src/testing/command-runs.ts`: `runCommands(home: string, runs: readonly CommandRun[]): Promise<string[]>` (M6-S9-T12)
  - `readCommandCatalog` in `src/testing/command-catalog.ts`: `readCommandCatalog(text: string): CatalogRow[]` (M6-S9-T11)
  - `startGitHostServer` in `src/testing/git-host-server.ts`: `startGitHostServer(root: string, options?: { login?: { user: string; token: string } }): Promise<GitHostServer>` (M3-S10-T01)
  - `makeSerialPair` in `src/testing/serial-pair.ts`: `makeSerialPair(): Promise<SerialPair>` (M6-S2-T01)
  - `startProviderServer` in `src/testing/provider-server.ts`: `startProviderServer(options?: { mode?: ProviderMode }): Promise<ProviderServer>` (M5-S6-T01)
  - `startRegistryServer` in `src/testing/registry-server.ts`: `startRegistryServer(options?: { port?: number }): Promise<RegistryServer>` (M3-S6-T02)
  - `publishScriptedHarness` in `src/testing/scripted-package.ts`: `publishScriptedHarness(server: RegistryServer, version: string, options?: PublishOptions & { replace?: { from: string; to: string }; cutPrompt?: true }): Promise<void>` (M3-S6-T02)
  - `startHttpsFront` in `src/testing/https-front.ts`: `startHttpsFront(target: string): Promise<{ url: string; caFile: string; requests: { method: string; path: string; headers: Record<string, string> }[]; breakNext(): void; close(): Promise<void> }>` (M5-S8-T06)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `restartTarget` in `src/testing/e2e-target.ts`: `E2eTarget.restartTarget(options?: { clock?: Clock; providerInterfaces?: ProviderInterface[]; builtInHarnesses?: BuiltInHarness[] }): Promise<void>` (M5-S6-T09b)

**Goal.** Each command of tables 4 to 7 ran one time as a real process and showed the effect of its operation.

**Steps**
1. Write the runs of table 4 (messages, queue and templates) with one agent that is in a turn with `$ sleep 20`, so that the queue keeps its entries.
2. Write the runs of table 5 (review, ports and devices). `publish` uses a project of `startGitHostServer(root)`, and `addIssue` gives it the issue 1. `forward` uses a server in the workspace. The device is the path of `makeSerialPair()`. Add the run `orchestrate --issue 1` of table 2 with the same project.
3. Write the runs of table 6 (usage and logins). `usage --now` uses `startProviderServer()`: call `restartTarget` with an entry of `providerInterfaces` for `scripted` with its address first. `login <provider>` has the variant `--key` with standard input. `login add` uses the address of the provider server.
4. Write the runs of table 7 (skills and harnesses). `skill add` uses a directory. The rows of `skill repo` use a repository behind `startHttpsFront`. `harness update` uses `startRegistryServer()` with a version of `publishScriptedHarness`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-67: each command of table 4 does its operation` | `tests/e2e/command-catalog.test.ts` | `runCommands` gives an empty list for the runs of table 4. |
| `CLI-67: each command of table 5 does its operation` | same | The same for table 5. |
| `CLI-67: each command of table 6 does its operation` | same | The same for table 6. No output contains the value of the key. |
| `CLI-67: each command of table 7 does its operation` | same | The same for table 7. |

**Acceptance**

```sh
bun test tests/e2e/command-catalog.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a run fails, a question in `docs/build/questions.md` has the command, its exit code and its output. This card changes no product file.

### M6-S9-T12c Run the commands of decisions and maintenance

- Size: medium
- Depends on: M6-S9-T12b
- Implements: CLI-67
- Read: docs/specs/interfaces/command-line.md section 4 "The catalog" (tables 9 and 10)
- Files: change `src/testing/command-runs.ts`; change `tests/e2e/command-catalog.test.ts`
- Gives: none
- Uses:
  - `CommandRun` in `src/testing/command-runs.ts`: `type CommandRun = { command: string; args: string[]; stdin?: string; answers?: string[]; exitCode: 0 | 3; check(home: string): Promise<Outcome<true, "no_effect">> }` (M6-S9-T12)
  - `COMMAND_RUNS` in `src/testing/command-runs.ts`: `const COMMAND_RUNS: CommandRun[]` (M6-S9-T12)
  - `runCommands` in `src/testing/command-runs.ts`: `runCommands(home: string, runs: readonly CommandRun[]): Promise<string[]>` (M6-S9-T12)
  - `readCommandCatalog` in `src/testing/command-catalog.ts`: `readCommandCatalog(text: string): CatalogRow[]` (M6-S9-T11)
  - `runWithAnswer` in `src/testing/run-with-answer.ts`: `runWithAnswer(argv: string[], answers: string[], options?: { env?: Record<string, string>; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; output: string }, "not_found">>` (M3-S11-T12)
  - `forEachTarget` in `src/testing/e2e-target.ts`: `forEachTarget(subject: string, body: (target: E2eTarget) => void): void` (M1-S1-T12)
  - `openStore` in `src/controller/store/store.ts`: `openStore(options: StoreOptions): Promise<Outcome<Store, OpenRefusal>>` (M0-S2-T01b)
  - `hostKind` in `src/shared/records/hosts.ts`: `const hostKind: RecordKind<HostRecord>` (M0-S3-T02)

**Goal.** Each command of tables 9 and 10 ran one time, and no row of the catalog is without a run.

**Steps**
1. Write the runs of table 9. Before `answer`, `approve` and `refuse`, an agent sends `mindhead ask` and two times `mindhead publish`. `takeover` uses a second home on the same engine.
2. `backup`, `recover`, `downgrade`, `uninstall` and `backup --move` with `backup --cancel-move` run in a second home that has one project. `downgrade` needs a store copy: put a copy of the store with the name of `store-copy-<time>-v<old>.db` into the state directory first.
3. For `record rm`, stop the server, write a record with a bad value into the table of the store with `bun:sqlite`, and start again.
4. Write the runs of table 10. `test`, `note` and `discard` use a workspace with a changed file. `task except` uses a task with a failed test run. `schedule run` uses a schedule with `--at` in the year 2099.
5. Add the test for the completeness: each `command` of `readCommandCatalog` with the tables 1 to 7, 9 and 10 is the `command` of a run, and each option of a row is in the `args` of a run.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-67: each command of table 9 does its operation` | `tests/e2e/command-catalog.test.ts` | `runCommands` gives an empty list for the runs of table 9. |
| `CLI-67: each command of table 10 does its operation` | same | The same for table 10. |
| `CLI-67: each command of the catalog has a run` | same | The list of the rows without a run, and the list of the options without a run, are empty. |

**Acceptance**

```sh
bun test tests/e2e/command-catalog.test.ts
bun run check
```

Expected: `10 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] If a run fails, a question in `docs/build/questions.md` has the command, its exit code and its output. This card changes no product file.
- [ ] `host lost` and `uninstall` act only on objects of the test.

### M6-S9-T13 Write the procedures of the tests by hand

- Size: small
- Depends on: M6-S9-T04d
- Implements: none
- Secondary: PRD-33, PRD-41, PRD-47, CHT-35
- Read: docs/specs/product/definition.md section 4.8 (table 6 and the six steps of the real-model test); docs/specs/window/chat.md CHT-35
- Files: create `docs/release/real-model-test.md`; create `docs/release/git-host-test.md`; create `scripts/release/procedures.test.ts`
- Gives: none
- Uses:
  - `levelResultSchema` in `scripts/release/level-results.ts`: `const levelResultSchema: z.ZodType<LevelResult>` (M6-S8-T08)
  - `LevelResult` in `scripts/release/level-results.ts`: `type LevelResult = { kind: ItemKind; item: string; test: LevelTest; result: "pass" | "fail"; date: string; version: string; revision: string; standIns: string[]; person?: string; service?: string; accountOwner?: "project owner"; harnessVersion?: string }` (M6-S9-T04d)
  - `readResults` in `scripts/release/level-results.ts`: `readResults(root: string, version: string): Promise<Outcome<LevelResult[], "bad_record">>` (M6-S8-T08)

**Goal.** A person can do the real-model test and the test of the git host from the documents alone.

**Steps**
1. `real-model-test.md` starts with what it needs: an account of the project owner at the model service with a cost limit, a small repository with one test, and the engine. It says that the person does all steps on `podman-rootless` and again on `docker-rootful`.
2. Then it has the six steps of section 4.8 as a numbered list. Each step has the exact `mindhead` command or the action in the window, a line `Expected:` and a line `Write down:`.
3. Step 3 also compares the chat of the agent with its terminal, line by line: each message of the harness is one time in the chat, in the same sequence (CHT-35).
4. After the steps: how to see in the usage page of the provider that the requests went to the real service, and that no program of `src/testing/` ran.
5. `git-host-test.md` has four numbered steps against the public service of GitHub in a private repository: a clone, a publication, a pull request, and a branch that a second person changes between the approval and the push. The last one must stop the push.
6. Each document ends with one JSON block for each level test in the form of `LevelResult` with empty texts for the values of the person, `harnessVersion` for the real-model test, the path `docs/release/records/<version>/level-<item>-<test>.json`, and the command `bun scripts/release/level-results.ts`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-41: the real-model test has six steps with an expected result` | `scripts/release/procedures.test.ts` | `real-model-test.md` has the numbers 1 to 6, each with `Expected:` and `Write down:`. `git-host-test.md` has the numbers 1 to 4. |
| `PRD-33 PRD-47: the record form of the procedures agrees with the schema` | same | With values in the empty fields, each JSON block passes `levelResultSchema`. Each one has `person`, `service`, `accountOwner` and an empty `standIns`. |
| `CHT-35: the real-model test compares the chat with the terminal` | same | Step 3 of `real-model-test.md` contains `chat` and `terminal`. |

**Acceptance**

```sh
bun test scripts/release/procedures.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The documents contain no account name, no token and no address of a private repository.

**Common mistakes.** Do not do the tests by hand in this session and do not write a result. Only a person with the accounts can do it.

### M6-S9-T13b Write the checklist of a release

- Size: small
- Depends on: M6-S9-T09, M6-S9-T13
- Implements: none
- Secondary: ACC-50, ACC-56, SKL-63, GDE-33, INS-41
- Read: docs/build/roadmap.md section "Checks by a person"; docs/specs/quality/accessibility.md section 6 (ACC-50, ACC-56 and ACC-57)
- Files: create `docs/release/checklist.md`; create `scripts/release/checklist.test.ts`
- Gives: none
- Uses:
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `scripts/external-parts.json`: `the list of ExternalPart that a person maintains` (M6-S8-T07)
  - `GATE_CHECKS` in `scripts/release/gate.ts`: `const GATE_CHECKS: readonly GateCheck[]` (M6-S9-T04)
  - `BROWSER_MAIN_VERSIONS` in `src/shared/browser-level.ts`: `const BROWSER_MAIN_VERSIONS: readonly [number, number]` (M6-S8-T04)
  - `baseImageCheck` in `scripts/release/base-image.ts`: `const baseImageCheck: GateCheck` (M6-S9-T06)
  - `checkExaminations` in `scripts/check-accessibility-records.ts`: `checkExaminations(text: string, need: ExaminationNeed): string[]` (M4-S11-T15)
  - `RELEASE_LOCATION` in `src/controller/definition/release-check.ts`: `const RELEASE_LOCATION: Found<string>` (M6-S7-T13b)

**Goal.** A person can make a release from one document, and no check by a person is forgotten.

**Steps**
1. `checklist.md` has four parts: `Before the first release`, `Checks by a person`, `The records` and `The release`. Each step has a number, the action or the command, and a line `Expected:`.
2. `Before the first release`: set the field `repository` of the package file to the address of the repository, and write the date into `examined` for each entry of `scripts/external-parts.json` after the terms of the maker were read.
3. `Checks by a person`: one step for each row of the table of `docs/build/roadmap.md`, with the requirements of the row, its procedure, and a line `Result:` with the place of the result. The place is a file below `docs/release/records/<version>/` or the document that the row names.
4. `The records`, in sequence, first part: set `BROWSER_MAIN_VERSIONS` to the two newest versions; `MINDHEAD_ALLOW_PUBLIC=1 bun scripts/release/base-image.ts`; `bun run test:perf` on the reference machine with `MINDHEAD_PERF_RECORDS` set to `docs/release/records/<version>`; `docs/release/real-model-test.md`; `docs/release/git-host-test.md`.
5. `The records`, second part: `bun run measure:assessment`; `bun scripts/guide/check-evaluation.ts`; the change list; `bun scripts/release/record-checks.ts --write` with the files of the workflow in `dist/results/`; `bun scripts/status-page.ts`.
6. `The release`: `bun run release:gate`, the workflow `release` on the build service, the command of the release text on a new machine, the search for the signature in the public signature record, then `bun scripts/release/change-list.ts --write`, and a new `PRODUCT_VERSION` with its section of the change list.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `ACC-50 ACC-56: the checklist has each check by a person` | `scripts/release/checklist.test.ts` | Each requirement of the first column of the table "Checks by a person", with `GDE-36 to GDE-38` read as three, is in a step of the second part. No step there has another requirement. |
| `SKL-63 GDE-33: each command and path of the checklist exists` | same | Each `bun run <name>` is a script of the package file. Each other `bun` command, and each path below `docs/` or `scripts/` without `<`, names a file that exists. |
| `INS-41: each check of the gate has a step that gives its result` | same | Each `name` of `GATE_CHECKS` is in the document in backticks. |

**Acceptance**

```sh
bun test scripts/release/checklist.test.ts
bun scripts/status-page.ts --check
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0; exit code 0.

**Done when**
- [ ] No step has a result: a person writes it.

### M6-S9-T14 Pass the exit demonstration of the milestone

- Size: medium
- Depends on: M6-S9-T09, M6-S9-T10, M6-S9-T12c, M6-S9-T13b
- Implements: none
- Read: docs/build/roadmap.md section "M6 release" (the exit demonstration); docs/build/conventions.md section 8
- Files: create `scripts/demo/m6.sh`; create `scripts/demo/m6-steps.ts`; create `scripts/dev/demo-m6-s9.ts`; create `scripts/demo/m6.test.ts`
- Gives: none
- Uses:
  - `PRODUCT_VERSION` in `src/shared/version.ts`: `const PRODUCT_VERSION: string` (M0-S1-T02)
  - `RELEASE_DIRECTORY` in `scripts/release/build-files.ts`: `const RELEASE_DIRECTORY = "dist/release"` (M6-S9-T01)
  - `buildRelease` in `scripts/release/build-files.ts`: `buildRelease(options: { root: string; version: string; steps?: readonly ReleaseStep[] }): Promise<Outcome<string[], "bad_version" | "in_use" | "step_failed">>` (M6-S9-T01)
  - `releaseGate` in `scripts/release/gate.ts`: `releaseGate(context: GateContext, checks?: readonly GateCheck[]): Promise<string[]>` (M6-S9-T04)
  - `runProgram` in `src/testing/run-program.ts`: `runProgram(argv: string[], options?: { env?: Record<string, string>; stdin?: string; cwd?: string; timeoutMs?: number }): Promise<Outcome<{ exitCode: number; stdout: string; stderr: string }, "not_found">>` (M0-S1-T09)
  - `runCli` in `src/testing/run-cli.ts`: `runCli(args: string[], options?: { home?: string; stdin?: string; cwd?: string; env?: Record<string, string>; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }>` (M3-S2-T01)
  - `readEngine` in `src/controller/engine-results/engine.ts`: `readEngine(engine: EngineAccess, call: EngineCall): Promise<Outcome<Found<CommandOutput>, EngineRefusal>>` (M1-S1-T07)
  - `workspaceNames` in `src/controller/data-model/object-names.ts`: `workspaceNames(id: string): { main: string; network: string; gate: string; newGate: string; engine: string; codeVolume: string; homeVolume: string; engineVolume: string; ownerVolume: string }` (M2-S1-T08)

**Goal.** One script shows the installation, the backup, the upgrade and the suites on a new machine, and then gives the person the checklist.

**Steps**
1. `m6.sh` examines the machine first: `ubuntu` and `24.04` in `${MINDHEAD_OS_RELEASE:-/etc/os-release}`, `x86_64`, and the programs `git`, `ssh`, `podman` and `bun`. It prints each absent one and exits with 1. Then it runs `bun scripts/demo/m6-steps.ts "$@"`.
2. Step 1 calls `buildRelease` with the repository root, `PRODUCT_VERSION` and `steps: []`. Verify with `sha256sum -c SHA256SUMS` in `RELEASE_DIRECTORY`. Copy the `linux-x64` program as `mindhead` to a new directory at the front of `PATH`. Step 2 runs `mindhead doctor local`, then `mindhead serve --demo --port 0`, and checks that a GET to its address gives 200.
3. Step 3: make a workspace with `node` as a server on the port 8000, run `mindhead forward` and read from it, run `mindhead backup <file>`, then `mindhead recover <file>` with a second `MINDHEAD_HOME`. The names of the hosts, projects and workspaces of `status --json` are equal.
4. Step 4: `git worktree add <temporary directory> HEAD~1`, build its program file and start a workspace with it. Replace the file by the new one, and start `serve` again. Compare the container identifier and the start time of the process of the agent with `readEngine`.
5. Step 5: run `bun run test:e2e`, `bun run test:browser` and `bun run test:perf` with the present environment. If `MINDHEAD_PERF_SHORT` is `1`, print `The records of this run are not complete.`
6. Print `STEP <n> OK: <text>` after each step, then `docs/release/checklist.md`, then `M6 DEMO PASSED`. Remove the worktree and all objects also after a failure. The option `--program <file>` replaces the file of step 1.
7. `demo-m6-s9.ts` does step 1 and step 2, and as step 3 prints the output of `bun scripts/release/gate.ts --explain`. Its last line is `M6-S9 DEMO PASSED`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `an unsupported machine stops the demonstration with its cause` | `scripts/demo/m6.test.ts` | With `MINDHEAD_OS_RELEASE` of a file with `ID=fedora`, `m6.sh` prints `fedora`, exits with 1 and prints no `STEP`. |
| `a failed step ends the demonstration without the last line` | same | With `--program /bin/false`, the output has no `M6 DEMO PASSED`, the exit code is 1, and `git worktree list` has one line. |

**Acceptance**

```sh
bun test scripts/demo/m6.test.ts
bun scripts/dev/demo-m6-s9.ts
MINDHEAD_PERF_SHORT=1 sh scripts/demo/m6.sh
bun run trace M6-S9
bun run check
```

Expected: `2 pass`, `0 fail`; three lines `STEP 1 OK` to `STEP 3 OK` and the last line `M6-S9 DEMO PASSED`; `STEP 1 OK` to `STEP 5 OK` and the last line `M6 DEMO PASSED`; `0 requirements without a test`; exit code 0.

**Done when**
- [ ] The demonstration leaves no container, volume, network or worktree.

**Common mistakes.** In step 4, a workspace that the new controller cannot read is `unreachable`, not `running`. The step then fails.

## Carried

None.

## Not by test

| Requirement | How it is verified |
| --- | --- |
| INS-37 | On the build service, a person runs the workflow `release` for a test version. The person then runs the command of the release text and changes one checksum: the examination fails. |
| INS-58 | A person searches the public signature record for the signature of the test version of INS-37. |
| INS-59 | A person runs the command of the release text on a new machine without other data of the project. |
| INS-41 | A person finds the automatic run of the revision of a release. The test of M6-S9-T04 shows the refusal without it. |
| TST-24 | A person starts the workflow `screenreader` by hand and sees one job for each screen reader. |
| TST-26 | A person reads the transcripts of a run with a failed check on the build service. |
| TST-44 | A person reads the names of the browser engines in the jobs of the same run. The unit test shows only the contents of the workflow file. |
| TST-54 | A person reads the record of the release: it has a result for each browser engine. |

## Sprint check

```sh
bun run check
bun run test:e2e
bun run release:build
bun scripts/release/gate.ts --explain
bun run trace M6-S9
python3 docs/build/tools/plan.py check
```

Expected: each command exits with 0 except `gate.ts --explain`, which prints what a real release still needs and also exits with 0. `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
sh scripts/demo/m6.sh
```

Expected: `STEP 1 OK` to `STEP 5 OK` and the last line `M6 DEMO PASSED`. The line before it has the path `docs/release/checklist.md` for the steps by hand.
