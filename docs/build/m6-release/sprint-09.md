# M6-S9 Release

Milestone: M6 release
Sprint: M6-S9
Depends on: M6-S8b
Requirements: CLI 66-67; INS 36-42, 58-59, 64-67; TST 23-27, 44-45, 53-57, 61-62
Specifications: docs/specs/interfaces/command-line.md, docs/specs/product/installation.md, docs/specs/quality/testing.md
Tasks: 14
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

- D1: The release workflow builds one program file for each platform, with the checks and the files of INS-36 to INS-42, INS-58, INS-59 and INS-64 to INS-67 (M6-S9-T01, M6-S9-T02, M6-S9-T03, M6-S9-T04, M6-S9-T05, M6-S9-T10).
- D2: Before a release, the automatic run does the end-to-end suites on each supported host platform and engine and the screen reader suite, with one repeat of a failed screen reader test (TST-53 to TST-57) (M6-S9-T04, M6-S9-T05, M6-S9-T09).
- D3: The screen reader suite is a separate package, writes transcripts and examines the search (TST-23 to TST-27, TST-44, TST-45) (M6-S9-T07, M6-S9-T08, M6-S9-T09).
- D4: The release procedure examines the digest of the default operating system image (TST-61, TST-62) (M6-S9-T06).
- D5: The CLI has a command for each operation of a person (CLI-66, CLI-67) (M6-S9-T11, M6-S9-T12).
- D6: `docs/release/real-model-test.md` gives the six steps of the real-model test as a procedure for a person, and the status page has a row for its date and result (M6-S9-T13).
- D7: `sh scripts/demo/m6.sh` passes (M6-S9-T14).

## Tasks

### M6-S9-T01 Build the program file of each platform

- Size: medium
- Depends on: none
- Implements: INS-36, INS-38
- Read: docs/specs/product/installation.md sections 4.1 and 4.9
- Files: create `scripts/release/build-files.ts`; create `scripts/release/build-files.test.ts`; change `scripts/build.ts`; change `package.json` (script `release:build`)

**Goal.** One command makes the directory of a release with four program files and their checksums.

**Steps**
1. In `scripts/build.ts`, export `buildProgram(target: BuildTarget, outfile: string): Promise<Outcome<true, "build_failed">>` with `BuildTarget` as `linux-x64`, `linux-arm64`, `darwin-x64` or `darwin-arm64`. It passes `--target=bun-<target>` to `bun build --compile`. `bun run build` stays the build for the present machine.
2. In `build-files.ts`, export `parseVersion(text: string): Outcome<[number, number, number], "bad_version">` for exactly three numbers with dots and without zeros at the front (INS-38).
3. Refuse a version for which `git tag --list v<version>` gives a line. If `git` fails, refuse with `unknown`: the version is possibly not free.
4. Make `dist/release/<version>/` new and empty. Build `mindhead-<version>-<target>` for the four targets.
5. Write `SHA256SUMS` with one line for each program file: the hash, two spaces and the file name, sorted by name.
6. Add the script `"release:build": "bun scripts/release/build-files.ts"`. It ends with 1 at the first failure and then removes the incomplete directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-38: a version has three numbers and is new` | `scripts/release/build-files.test.ts` | `1.2.3` is accepted. `1.2`, `v1.2.3`, `01.2.3` and `1.2.3-rc1` are refused. A version with a tag in a temporary repository is refused. |
| `INS-38: a failed read of the tags refuses the release` | same | With a directory that is not a repository, the result is `unknown` and no file exists. |
| `INS-36: each program file has its checksum` | same | After `bun run release:build`, `sha256sum -c SHA256SUMS` passes for four files. After one changed byte it fails. |
| `INS-36: a failed build leaves no release directory` | same | With an entry point that has an error, the command ends with 1 and the directory is absent. |

**Acceptance**

```sh
bun test scripts/release/build-files.test.ts
bun run release:build && ls dist/release/*
bun run check
```

Expected: `4 pass`, `0 fail`; four program files and `SHA256SUMS`; exit code 0.

**Done when**
- [ ] The program file of `linux-x64` prints the version of `package.json`.
- [ ] `dist/` stays outside git.

**Out of scope.** The license files (T02), the change list (T03) and the signature (T05).

### M6-S9-T02 Write the license files of a release

- Size: medium
- Depends on: M6-S9-T01
- Implements: INS-64, INS-65, INS-66, INS-67
- Read: docs/specs/product/installation.md section 4.9 (the last two paragraphs)
- Files: create `scripts/release/license-notice.ts`; create `scripts/release/license-notice.test.ts`; change `scripts/licenses.ts`; change `scripts/release/build-files.ts`

**Goal.** Each release contains the MIT license and a notice for each external part, and a part without a known license stops the build.

**Steps**
1. Use `readParts(root)` of `scripts/licenses.ts`: it returns `Outcome<ExternalPart[], "unknown_license">` with `name`, `maker`, `license`, `terms`, `examined` and `group` (`release` or `image_build`).
2. Export `renderNotice(parts: ExternalPart[], texts: Map<string, string>): string`. It has two sections: "Parts in this release" and "Parts that an image build downloads from their makers". Each part has its name, version, maker and license.
3. For each part of the first section, add its license text from its package directory. An absent text is a failure `unknown_license` that names the part.
4. In `licenses.ts`, read each download address and each package install line in the files below `images/`. A download without an entry in `scripts/external-parts.json` is a failure that names it (INS-67).
5. In `build-files.ts`, call these checks before the first build. Then copy `LICENSE` and write `NOTICE.txt` into the release directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-64 PRD-42: a release contains the text of the MIT license` | `scripts/release/license-notice.test.ts` | `LICENSE` in the release directory has the same bytes as `LICENSE` of the build tree. |
| `INS-65 INS-66 PRD-44: the notice has each part in its group` | same | Each package in the product build is in the first section, and each entry with `image_build` in the second one. No part is in both. |
| `INS-67: a package without a license stops the build` | same | In a temporary root with a package without the field `license`, the build fails, names the package and makes no release directory. |
| `INS-67: a new download without an entry stops the build` | same | An added `curl` line in an image definition of a temporary root stops the build and names the address. |

**Acceptance**

```sh
bun test scripts/release/license-notice.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The harness of the first complete case is in the second section of the notice.

**Common mistakes.** Do not write `unknown` as a license into the notice. The build must stop.

### M6-S9-T03 Examine the change list of a release

- Size: medium
- Depends on: M6-S9-T01
- Implements: INS-39, INS-40
- Read: docs/specs/product/installation.md sections 4.4, 4.5 and 4.9
- Files: create `CHANGES.md`; create `scripts/release/change-list.ts`; create `scripts/release/change-list.test.ts`; create `docs/release/interfaces/README.md`; change `scripts/release/build-files.ts`

**Goal.** The build refuses a release whose change list does not name a change of the schema, the protocol, the settings or the security.

**Steps**
1. Create `CHANGES.md` with one section `## <version>` for each release and the fixed lines `Schema version:`, `Protocol version:`, `Settings files:`, `Oldest version for a direct upgrade:` and `Security:`, and then the list of changes.
2. Export `readInterfaces(): Interfaces` with the schema version of the store, the protocol version of the link, the names of all global and project settings, and the oldest release from which a direct upgrade is possible. Take the values from the code.
3. A release writes them to `docs/release/interfaces/<version>.json`. `README.md` there tells that no person changes such a file.
4. Export `compareChanges(before: Found<Interfaces>, now: Interfaces, section: string): string[]`. It names each difference that the section does not contain. The first release has `found: false` and needs each line with its first value.
5. The line `Security:` has `none` or one entry for each corrected fault with the first version that had it. The commits since the last tag with `Security:` in their text must each have an entry.
6. In `build-files.ts`, stop if `compareChanges` gives a line. Copy the section to `CHANGES-<version>.md` in the release directory.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-39: a change of the schema, protocol or settings must be in the list` | `scripts/release/change-list.test.ts` | For each of the three differences, an absent text gives a line that names it. With the text there is no line. |
| `INS-40: the list names each corrected security fault` | same | A temporary repository with one commit with `Security:` and a section with `none` gives a line that names the commit. |
| `INS-40: the list names the oldest release for a direct upgrade` | same | An absent line, and a value that differs from the code, each stop the build. |

**Acceptance**

```sh
bun test scripts/release/change-list.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `readInterfaces` contains no value of its own.

**Common mistakes.** An unreadable file of the earlier release is a failure. It is not the first release.

### M6-S9-T04 Refuse a release without its results

- Size: medium
- Depends on: M6-S9-T01
- Implements: INS-41, TST-53, TST-55
- Read: docs/specs/quality/testing.md section 4 "The build and the automatic run" with table 1
- Files: create `scripts/release/gate.ts`; create `scripts/release/gate.test.ts`; create `scripts/release/suite-result.ts`; change `package.json` (script `release:gate`)

**Goal.** One command decides if a revision can become a release. It accepts only results of that exact revision.

**Steps**
1. In `suite-result.ts`, make a command that runs a suite and writes `dist/results/<suite>-<target>.json` with `suite`, `target`, `system`, `engine`, `version`, `revision`, `date`, `result` and the names of the failed tests. It ends with the exit code of the suite. Usage: `bun scripts/release/suite-result.ts <suite> <target>`.
2. In `gate.ts`, export `releaseGate(input: GateInput): string[]`, which gives each cause for a refusal.
3. The causes: no passed result of the type check, the unit suite and the product build; no passed end-to-end result for a `supported` pair of host platform and engine of `SUPPORT_ITEMS`; a failed or absent browser suite; a result of a different revision.
4. Add the causes of `missingResults` (`scripts/release/level-results.ts`), `releaseGaps` (`scripts/perf-report.ts`), `scripts/licenses.ts` and `scripts/status-page.ts --check`.
5. A result file that cannot be read is a cause and not an absent file.
6. The main part prints each cause and ends with 1 if there is one, else it prints `release permitted`. With `--explain` it prints the same causes and ends with 0. Add the script `"release:gate": "bun scripts/release/gate.ts"`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-41: a revision without a passed automatic run is refused` | `scripts/release/gate.test.ts` | With no result, with a failed one and with one of a different revision, the gate names the suite and ends with 1. |
| `TST-53: each supported platform and engine needs an end-to-end result` | same | With the result of one engine only, the gate names the other engine. The pairs come from `SUPPORT_ITEMS`. |
| `TST-55: one failed end-to-end test stops the release` | same | A result with one failed test gives a cause with the name of that test. |
| `TST-53 TST-55: complete results permit the release` | same | With a passed result for each entry, the gate prints `release permitted` and ends with 0. |
| `PRD-28 PRF-34: absent level results and measurements stop the release` | same | An absent level result of a `supported` item and a limit without a complete record of a reference machine each give a cause. |
| `INS-41: a damaged result file is a cause` | same | A file with invalid JSON gives a cause with its name. |

**Acceptance**

```sh
bun test scripts/release/gate.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The gate has no option that omits a check.

**Common mistakes.** Do not write a result file by hand to make the gate pass.

### M6-S9-T05 Write the release workflow and the signature

- Size: medium
- Depends on: M6-S9-T02, M6-S9-T03, M6-S9-T04
- Implements: INS-37, INS-58, INS-59
- Read: docs/specs/product/installation.md section 4.9; docs/build/conventions.md section 9
- Files: create `.github/workflows/release.yml`; create `scripts/release/sign.ts`; create `scripts/release/release-text.ts`; create `scripts/release/release-text.test.ts`; change `scripts/workflows.test.ts`; change `package.json` (scripts)

**Goal.** The build service runs all suites, builds the files, signs the checksum file with a build certificate and publishes the release.

**Steps**
1. Create `release.yml`, started by hand with the input `version`. The job `suites` has one entry for each `supported` pair of host platform and engine and runs `bun run test:e2e` through `scripts/release/suite-result.ts`. Other jobs run `check`, `test:browser` and the workflow of the screen readers.
2. The job `publish` needs all other jobs. It gets their result files, runs `bun run release:gate`, `bun run release:build`, `bun run release:sign` and `bun run release:publish`. Only this job has the permissions `id-token: write` and `contents: write`.
3. In `sign.ts`, run `cosign sign-blob --yes --bundle SHA256SUMS.bundle SHA256SUMS`. It uses the identity of the build service, and it puts the signature and the certificate into the public signature record. The workflow installs `cosign` with a pinned version and hash.
4. After the signature, `sign.ts` runs the examination command of the next step itself. A failure or no answer stops the release.
5. In `release-text.ts`, export `renderReleaseText(version, repository): string` with the section of the change list, the MIT license name, and the two commands `cosign verify-blob --bundle SHA256SUMS.bundle --certificate-identity-regexp ... --certificate-oidc-issuer ... SHA256SUMS` and `sha256sum --check --ignore-missing SHA256SUMS`. The text names the repository in the certificate.
6. The script `release:publish` makes the tag and the release with all files of the release directory, by the command `gh release create`. It refuses a tag that exists.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-37 INS-58: the workflow signs the checksum file with the identity of the build service` | `scripts/workflows.test.ts` | `release.yml` has `id-token: write` only in `publish`, which runs `release:sign` after `release:build`. No file of the build tree names a private key for signatures. |
| `INS-41 TST-53 TST-55: the workflow publishes only after all suites and the gate` | same | `publish` needs each other job, and `release:gate` is before `release:build`. The job `suites` has each `supported` pair of `SUPPORT_ITEMS`. |
| `TST-46 PRF-35: the workflow of each change is unchanged` | same | The earlier tests of this file stay and pass. This test compares the job names of `check.yml`: `check` and `perf`. |
| `INS-59: the release text has the examination command and the repository` | `scripts/release/release-text.test.ts` | The text has the two commands, the name of the repository and the issuer of the certificate. |
| `INS-37: a changed checksum fails the examination command` | same | With a stand-in for `cosign` that compares the bundle with the file, `sign.ts` ends with 1 after one changed byte. |

**Acceptance**

```sh
bun test scripts/workflows.test.ts
bun test scripts/release/release-text.test.ts
bun run check
```

Expected: `0 fail`, and the tests of the table and the earlier tests of the file pass; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The workflow has no command other than an install step and `bun run` scripts.
- [ ] A test run never publishes: `release:publish` runs only in the workflow.

**Common mistakes.** Never run `release:publish` or `release:sign` in this session. A person does it on the build service.

### M6-S9-T06 Examine the digest of the base image

- Size: small
- Depends on: M6-S9-T04
- Implements: TST-61, TST-62
- Read: docs/specs/quality/testing.md section 4 "Downloads of the image builds"
- Files: create `scripts/release/base-image.ts`; create `scripts/release/base-image.test.ts`; change `scripts/release/gate.ts`; change `scripts/release/gate.test.ts`

**Goal.** Each release has a record that names the newest digest, the pinned digest and the end-to-end result for the pinned one.

**Steps**
1. Read the pinned image name and digest from the one place that the images use (find it with `bun run trace TST-59`).
2. Export `readNewestDigest(registry: string, image: string): Promise<Outcome<string, "bad_answer">>`. It gets the manifest digest of the tag through HTTPS, with a time limit of 30 seconds.
3. The main part writes `docs/release/records/<version>/base-image.json` with `pinned`, `newest`, `date` and `endToEnd` (the revision and the result of the suites with the pinned digest).
4. With `--pin`, the command changes the pinned digest to the newest one and deletes the results in `dist/results/`, so that the gate needs new end-to-end results.
5. In `gate.ts`, add these causes: no record for this version, a record without `newest`, and a pinned digest whose end-to-end result is absent or failed. A newer digest that is not pinned is a line of information and no cause.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-61: a release needs the examination of the digest` | `scripts/release/base-image.test.ts` | Without a record, the gate names it. With a stand-in registry, the record has the two digests and the date. |
| `TST-61: a registry without an answer is not a current digest` | same | No answer gives `unknown`, the record is not written, and the gate refuses. |
| `TST-62: a new digest needs new end-to-end results` | same | After `--pin`, the gate refuses until a passed result with the new digest exists. |
| `INS-41: a revision without a passed automatic run is refused` | `scripts/release/gate.test.ts` | The tests of T04 stay and pass. |
| `TST-53: each supported platform and engine needs an end-to-end result` | same | As in T04. |
| `TST-55: one failed end-to-end test stops the release` | same | As in T04. |
| `TST-53 TST-55: complete results permit the release` | same | As in T04, now with a record of the base image. |
| `PRD-28 PRF-34: absent level results and measurements stop the release` | same | As in T04. |
| `INS-41: a damaged result file is a cause` | same | As in T04. |

**Acceptance**

```sh
bun test scripts/release/base-image.test.ts
bun test scripts/release/gate.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `12 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No test contacts the public registry.

### M6-S9-T07 Make the package of the screen reader suite

- Size: medium
- Depends on: none
- Implements: TST-23, TST-25, TST-45
- Read: docs/specs/quality/testing.md section 4 "Screen readers and transcripts"; docs/build/conventions.md section 2 (row "Screen reader suite")
- Files: create `tests/screenreader/package.json`; create `tests/screenreader/src/session.ts`; create `tests/screenreader/src/transcript.ts`; create `scripts/screenreader.test.ts`; create `tests/screenreader/first-page.spec.ts`; change `package.json` (script `test:screenreader`)

**Goal.** A separate package operates the window with a real screen reader and writes down what it said.

**Steps**
1. Create `tests/screenreader/package.json` with exact versions of `@guidepup/guidepup`, `@guidepup/playwright` and `@playwright/test`, and with its own `bun.lock`. The root package names none of them.
2. In `session.ts`, export `startWindow(): Promise<{ url: string; stop(): Promise<void> }>`. If `MINDHEAD_URL` has a value, use it. Else start `dist/mindhead serve --demo --port 0` with a temporary `MINDHEAD_HOME` and read the sign-in link (TST-45).
3. In `transcript.ts`, export `class Transcript` with `step(name: string, data: { spoken: string[]; selected: string; focused: string }): void`. Each call adds the step to `tests/screenreader/transcripts/<reader>-<browser>-<test>.md` at once, so that a stopped run keeps its steps.
4. Write the outside text of the voice as quoted lines. The file starts with the system, the reader, the browser, the date and the product version.
5. In `first-page.spec.ts`, start the reader of the platform, go to the Agents page, move three times with the keyboard and write a step after each move.
6. Add the script `"test:screenreader": "cd tests/screenreader && bun install --frozen-lockfile && bun x playwright test"`. The directory `transcripts/` is not in git.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-23: the type check and the unit suite do not need the suite` | `scripts/screenreader.test.ts` | The root `package.json` and `bun.lock` name no package of the suite, `tsconfig.json` excludes `tests/screenreader`, and no file outside that directory imports from it. |
| `TST-25: each step is in the transcript also after a failure` | same | A child process writes two steps and ends with an error. The file has both steps with speech, selection and focus. |
| `TST-45: without MINDHEAD_URL the suite starts demo mode` | same | `startWindow()` gives an address whose `hello` answer has `demo: true`. With `MINDHEAD_URL` it starts no process. |

**Acceptance**

```sh
bun test scripts/screenreader.test.ts
bun run typecheck
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0, also after `rm -rf tests/screenreader/node_modules`; exit code 0.

**Done when**
- [ ] `transcript.ts` and `session.ts` import no package of the suite, so that the unit tests can load them.
- [ ] `bun run check` does not start a screen reader.

**Out of scope.** A run with a real reader on the build service (T08, T09).

**Common mistakes.** On a machine without a screen reader, do not mark `first-page.spec.ts` as passed. Say in the last message that it did not run.

### M6-S9-T08 Examine the search with each screen reader

- Size: medium
- Depends on: M6-S9-T07
- Implements: TST-24, TST-26, TST-27, TST-44
- Read: docs/specs/quality/testing.md section 5 "The screen reader suite"; docs/specs/quality/accessibility.md section 5 (the tasks of table 2, ACC-49)
- Files: create `tests/screenreader/search.spec.ts`; create `tests/screenreader/tasks.spec.ts`; create `tests/screenreader/playwright.config.ts`; create `.github/workflows/screenreader.yml`; create `scripts/screenreader-workflow.test.ts`

**Goal.** A person can start the suite on GitHub for three screen readers, and each transcript has the search and the search of one conversation.

**Steps**
1. In `search.spec.ts`, open the search with its key, type a word of the sample data, move through three hits, open one and go back. Then open the search of one conversation and go to the next and the previous hit. Write a transcript step after each action.
2. After each move, compare the row that the window shows as selected with the spoken text. The words can differ between readers: examine that the name of the agent is in it.
3. In `tasks.spec.ts`, do each task of table 2 of Accessibility with one test for each task. Demo mode has the data.
4. In `playwright.config.ts`, define these projects: `nvda-chromium`, `nvda-firefox`, `voiceover-webkit` and `orca-firefox`. Each one runs one test at a time.
5. Create `screenreader.yml` with the triggers `workflow_dispatch` and `workflow_call`, and one job for each project: Windows for the first two, macOS for the third and Ubuntu 24.04 for the fourth.
6. Each job uploads `tests/screenreader/transcripts/` with the condition `always()`, so that a failed run also has them (TST-26).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-24 TST-44: a person can start each reader with its browser engines` | `scripts/screenreader-workflow.test.ts` | The workflow has `workflow_dispatch` and the four projects, each on its operating system. |
| `TST-26: the transcripts are published after a failure` | same | The upload step of each job has the condition `always()`. |
| `TST-27: the suite examines the two searches` | same | `search.spec.ts` has a step with `search` and one with `search in conversation` in the names that it gives to the transcript, and each task of table 2 has a test in `tasks.spec.ts`. |

**Acceptance**

```sh
bun test scripts/screenreader-workflow.test.ts
cd tests/screenreader && bun x playwright test --list
bun run check
```

Expected: `3 pass`, `0 fail`; the tests of each of the four projects; no reader starts; exit code 0.

**Done when**
- [ ] The status page source `docs/status-text.json` needs no change: the results come from records.

**Common mistakes.** Do not remove a comparison because one reader says different words. Write the difference into the transcript.

### M6-S9-T09 Repeat a failed screen reader test one time

- Size: medium
- Depends on: M6-S9-T04, M6-S9-T08
- Implements: TST-54, TST-56, TST-57
- Read: docs/specs/quality/testing.md section 4 "Screen readers and transcripts" (the last paragraph)
- Files: create `scripts/release/repeat.ts`; create `scripts/release/repeat.test.ts`; change `.github/workflows/screenreader.yml`; change `.github/workflows/release.yml`; change `scripts/release/gate.ts`

**Goal.** A test that fails one time does not stop a release, and a test that fails two times does.

**Steps**
1. In `repeat.ts`, export `runWithRepeat(run: (tests: "all" | string[]) => Promise<Outcome<{ failed: string[] }, "not_started">>): Promise<RepeatResult>`. It runs all tests, then only the failed ones one more time.
2. `RepeatResult` is `{ result: "pass" | "fail"; failedOnce: string[]; failedTwice: string[] }`. A run that did not start, and a result that is not known, give `fail`.
3. The main part runs the project of its argument with the JSON report of the test runner and writes `dist/results/screenreader-<project>.json` with the version, the revision and the date.
4. Set the repeat function of the test runner itself to 0, so that there is only one repeat.
5. Call this command in `screenreader.yml`. Call `screenreader.yml` from `release.yml` before the job `publish`.
6. In `gate.ts`, add a cause for each of the four projects without a passed result of this revision. A name in `failedOnce` is a line of information.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-56: a test that fails one time runs again and passes` | `scripts/release/repeat.test.ts` | With a run that fails only the first time, the second run gets only that test, and the result is `pass` with its name in `failedOnce`. |
| `TST-57: a test that fails two times stops the release` | same | The result is `fail`, and the gate names the project and the test. |
| `TST-57: a suite that did not start is not a pass` | same | `not_started` and `unknown` give `fail`. |
| `TST-54: a release needs each browser engine of the suite` | same | The gate names each of the four projects without a result, and `release.yml` calls `screenreader.yml` before `publish`. |

**Acceptance**

```sh
bun test scripts/release/repeat.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other suite uses `runWithRepeat`.

### M6-S9-T10 Show that Mindhead does not upgrade itself

- Size: small
- Depends on: M6-S9-T01
- Implements: INS-42
- Read: docs/specs/product/installation.md sections 4.5 and 4.9
- Files: create `src/controller/installation/no-self-upgrade.test.ts`; create `tests/e2e/program-file.test.ts`

**Goal.** Tests show that a newer release changes nothing on the machine until the person replaces the program file.

**Steps**
1. Start the controller with the release check on and a stand-in release location that has a newer version and a program file. Move the test clock by 24 hours.
2. Record the requests. Only the request for the version can arrive, and no request for a file.
3. In `program-file.test.ts`, copy `dist/mindhead` to a temporary directory of the command path and start it there. Compare the hash, the mode and the change time of the file before and after a start, a workspace and a stop.
4. Do the same with a program file and a directory without the permission to write. The start must work.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-42: a newer release is shown and not downloaded` | `src/controller/installation/no-self-upgrade.test.ts` | The state has the newer version, and the stand-in got no request for a program file in 24 hours. |
| `INS-42: the program file stays the same` | `tests/e2e/program-file.test.ts` | The hash, the mode and the change time are equal after the work of the controller. |
| `INS-42: the program works without the permission to change itself` | same | With the mode `0555` of the file and its directory, `mindhead serve` starts and a workspace reaches `running`. |

**Acceptance**

```sh
bun test src/controller/installation/no-self-upgrade.test.ts
bun test tests/e2e/program-file.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No code in `src/` writes to the path of its own program.

### M6-S9-T11 Compare the commands with the server methods

- Size: medium
- Depends on: none
- Implements: CLI-66
- Read: docs/specs/interfaces/command-line.md section 4 "The catalog" (tables 1 to 7, 9 and 10, and the list after table 10)
- Files: create `src/testing/command-catalog.ts`; create `src/cli/catalog.test.ts`; change `src/cli/` for each command that is absent

**Goal.** One test finds each server method and each row of the command catalog that the CLI does not have.

**Steps**
1. In `command-catalog.ts`, export `readCommandCatalog(text: string): { table: number; command: string; options: string[]; rules: string }[]`. It reads the tables from `docs/specs/interfaces/command-line.md`. A cell with more than one command gives more than one entry.
2. Export `const METHODS_WITHOUT_COMMAND` with the methods of the list after table 10: `agent.seen`, `queue.hold`, `queue.putBack`, `preview.open`, `preview.close` and `repo.against`. Add `schedule.next`.
3. Get the methods that each command calls from the command table of `src/cli/`. If the table does not have them, add the field `methods` to each entry.
4. Compare in both directions: each method of the server catalog has a command or is in the list, and each command of the specification exists with its options.
5. Add each absent option or command that is only a call of one method. If an absent command needs a new operation, write a question.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-66: each server method has a command or is in the list` | `src/cli/catalog.test.ts` | The set of methods without a command is `METHODS_WITHOUT_COMMAND`. The methods that only the CLI or the window uses for its own connection (`hello`, `login.code`, `state`, `effect.get`, `confirmation.add`) are used by a command. |
| `CLI-66: each command and option of the catalog exists` | same | For each entry of `readCommandCatalog`, `mindhead <command> --help` ends with 0 and shows each option of its row. |
| `CLI-66: the CLI has no command outside the catalog` | same | Each entry of the command table is in the specification, or is `help` or `connect`. |

**Acceptance**

```sh
bun test src/cli/catalog.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The number of entries of each table is compared with the rows of the file, so that a parser fault cannot hide a command.

**Out of scope.** The effect of each command (T12).

### M6-S9-T12 Run each command of the catalog

- Size: medium
- Depends on: M6-S9-T11
- Implements: CLI-67
- Read: docs/specs/interfaces/command-line.md section 4 "The catalog" and "Output"
- Files: create `src/testing/command-runs.ts`; create `tests/e2e/command-catalog.test.ts`; change the command that a failed run shows

**Goal.** Each command of the catalog ran one time as a real process and showed the effect of its operation.

**Steps**
1. In `command-runs.ts`, export `const COMMAND_RUNS: readonly { command: string; args: string[]; stdin?: string; exitCode: 0 | 3; check(state): Outcome<true, "no_effect"> }[]`. Each entry of `readCommandCatalog` of `src/testing/command-catalog.ts` has at least one run.
2. `check` reads the result through a server call or the engine and not from the output of the command. For a command that only reads, it compares the JSON result with the same server call.
3. Order the runs in groups that use one installation: hosts and projects, workspaces and messages, review and checkpoints, logins and skills, tasks and schedules, and maintenance last.
4. Use the stand-ins of conventions.md section 6.5 for each external service and device, and the scripted harness for each agent.
5. Run each command with `--json` and with standard input from the entry. A run that needs an answer of a person gives it on a pseudo terminal.
6. Commands of the last group (`recover`, `downgrade`, `uninstall`) use a second `MINDHEAD_HOME`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-67: each command of tables 1 to 3 does its operation` | `tests/e2e/command-catalog.test.ts` | Each run ends with its exit code, and its `check` gives `success`. |
| `CLI-67: each command of tables 4 to 7 does its operation` | same | As above for messages, review, ports, devices, logins, skills and harnesses. |
| `CLI-67: each command of tables 9 and 10 does its operation` | same | As above for the decisions, the maintenance and the other operations. |
| `CLI-67: each command of the catalog has a run` | same | No entry of `readCommandCatalog` is without a run in `COMMAND_RUNS`. |

**Acceptance**

```sh
bun test tests/e2e/command-catalog.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No `check` reads the text that the command printed as its only proof.
- [ ] `host lost` and `uninstall` act only on objects of the test.

**Common mistakes.** If a result is not known, the run failed. Do not repeat a command until its `check` agrees.

### M6-S9-T13 Write the procedures of a release

- Size: small
- Depends on: M6-S9-T05, M6-S9-T06, M6-S9-T09
- Implements: none
- Read: docs/specs/product/definition.md section 4.8 (table 6 and the six steps of the real-model test); docs/specs/quality/accessibility.md section 5 (ACC-50, ACC-56 and ACC-57)
- Files: create `docs/release/real-model-test.md`; create `docs/release/git-host-test.md`; create `docs/release/checklist.md`; create `scripts/release/procedures.test.ts`

**Goal.** A person can do the tests by hand and a release from the documents alone.

**Steps**
1. `real-model-test.md`: the accounts and a small repository that it needs, then the six steps. Each step has the command or the action, what the person must see, and what to write down.
2. Tell the person to do it on each `supported` engine, and how to see in the usage of the provider that the requests went to the real service.
3. `git-host-test.md`: a clone, a publication, a pull request, and a branch that changes between the approval and the push, against the real service.
4. Each of the two ends with the exact JSON record for `docs/release/records/<version>/level-<item>.json` with empty values, and with the command `bun scripts/release/level-results.ts` that examines it.
5. `checklist.md` in sequence: renew `BROWSER_MAIN_VERSIONS`; `bun scripts/release/base-image.ts`; the full `bun run test:perf` on the reference machine and the reference host, with a copy of the records; the two tests by hand; the tasks with a screen reader (ACC-50); the 25 use cases (PRD-1); the section of `CHANGES.md`; `bun scripts/status-page.ts`; `bun run release:gate`; the workflow `release`; the examination of the published files on a new machine.
6. Each entry of the checklist has a command or the path of a procedure, and the expected result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `the real-model test has six steps with an expected result` | `scripts/release/procedures.test.ts` | `real-model-test.md` has six numbered steps, each with `Expected:`. |
| `each command and path of the checklist exists` | same | Each `bun` command names a script of `package.json` or a file, and each path below `docs/` exists. |
| `the record form of the procedures agrees with the schema` | same | With values in the empty fields, the JSON of both documents passes the schema of `scripts/release/level-results.ts`. |

**Acceptance**

```sh
bun test scripts/release/procedures.test.ts
bun scripts/status-page.ts --check
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0; the page has a row for the real-model test with `no result`; exit code 0.

**Done when**
- [ ] The documents contain no account name, token or address of a private repository.

**Common mistakes.** Do not do the tests by hand in this session and do not write a result. Only a person with the accounts can do it.

### M6-S9-T14 Pass the exit demonstration of the milestone

- Size: medium
- Depends on: M6-S9-T05, M6-S9-T06, M6-S9-T10, M6-S9-T12, M6-S9-T13
- Implements: none
- Read: docs/build/roadmap.md section "M6 release" (the exit demonstration); docs/build/conventions.md section 8
- Files: create `scripts/demo/m6.sh`; create `scripts/demo/m6-steps.ts`; create `scripts/demo/m6.test.ts`; create `scripts/dev/demo-m6-s9.ts`

**Goal.** One script shows the installation, the backup, the upgrade and the suites on a new machine, and then gives the person the checklist.

**Steps**
1. `m6.sh` examines the machine first: Ubuntu 24.04 on x64, `git`, `ssh`, `podman` and the pinned runtime. It names each absent program and ends with 1. Then it starts `m6-steps.ts`.
2. Step 1: `bun run release:build`, `sha256sum -c`, and a copy of the program file of `linux-x64` to a new directory at the front of `PATH`.
3. Step 2: `mindhead doctor`, then `mindhead serve --demo`, and a request for the window with the answer 200.
4. Step 3: make a workspace, forward a port and read from it, run `mindhead backup`, `mindhead recover` into a second `MINDHEAD_HOME`, and compare the hosts, projects and workspaces of both.
5. Step 4: build the program file of the commit before in a git worktree, start a workspace with it, replace it by the new file, start again, and compare the container identifier and the process of the agent.
6. Step 5: `bun run test:e2e` with each test target of `MINDHEAD_E2E_HOSTS`, `bun run test:browser` and `bun run test:perf`. Pass `MINDHEAD_PERF_SHORT` through if the person set it, and print that the records are then not complete.
7. Print `STEP <n> OK: <text>` after each step, `M6 DEMO PASSED` as the last line, and before it the path `docs/release/checklist.md`. Remove the worktree and all objects also after a failure. `demo-m6-s9.ts` shows steps 1 and 2 and the output of `gate.ts --explain`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `an unsupported machine stops the demonstration with its cause` | `scripts/demo/m6.test.ts` | With a false `os-release` file, `m6.sh` names the system and ends with 1 before step 1. |
| `a failed step ends the demonstration without the last line` | same | With a program file that ends with 1, the output has no `M6 DEMO PASSED`, the exit code is 1, and the worktree is absent. |

**Acceptance**

```sh
bun test scripts/demo/m6.test.ts
bun scripts/dev/demo-m6-s9.ts
MINDHEAD_PERF_SHORT=1 sh scripts/demo/m6.sh
python3 docs/build/tools/plan.py check
bun run check
```

Expected: `2 pass`, `0 fail`; three lines `STEP <n> OK` and the last line `M6-S9 DEMO PASSED`; `STEP 1 OK` to `STEP 5 OK` and the last line `M6 DEMO PASSED`; `0 errors`; exit code 0.

**Done when**
- [ ] The demonstration leaves no container, volume, network or worktree.
- [ ] Step 4 compares facts of the engine and not only the state of the controller.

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
