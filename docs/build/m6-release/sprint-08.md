# M6-S8 Support levels and status page

Milestone: M6 release
Sprint: M6-S8
Depends on: M6-S7
Requirements: PRD 1-6, 21-33, 35-36, 39-47; TST 32-35, 49-50, 65
Specifications: docs/specs/product/definition.md, docs/specs/quality/testing.md
Tasks: 15
New dependencies: none

## Goal

Each harness, engine, platform, browser and git host has one support level in one table, and each client shows the word "experimental" adjacent to each such item.
A status page tells what the product does not do, what the project tested, with which stand-ins and on which date.
Tests show that a person, an agent and an orchestrator can do each use case of Product definition.

## Prerequisites

```sh
bun run check
podman info --format '{{.Host.Security.Rootless}}'
bun run trace THR
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
```

Expected: exit code 0; `true`; `0 requirements without a test`; the browser tests pass.

## Deliveries

- D1: Each item has one support level, and each client shows the word "experimental" adjacent to each such item (PRD-27 to PRD-33, PRD-35, PRD-41, PRD-47) (M6-S8-T01, M6-S8-T02, M6-S8-T05, M6-S8-T08).
- D2: The platform checks of PRD-21 to PRD-26, PRD-39 and PRD-40 run at the start (M6-S8-T03, M6-S8-T04, M6-S8-T06, M6-S8-T08).
- D3: The license and price requirements of PRD-42 to PRD-46 hold in the build tree (M6-S8-T02, M6-S8-T07).
- D4: The status page lists what the product does not do, and each test result with its date (TST-32 to TST-35, TST-49, TST-50, TST-65) (M6-S8-T09).
- D5: A test compares the use cases of Product definition with the catalog and the command line, and the use cases run with one client each (PRD-1 to PRD-6, PRD-36) (M6-S8-T10, M6-S8-T11, M6-S8-T12, M6-S8-T13, M6-S8-T14).

## Tasks

### M6-S8-T01 Write the table of the support levels

- Size: medium
- Depends on: none
- Implements: PRD-27, PRD-29
- Read: docs/specs/product/definition.md section 4.8 with tables 5 and 6
- Files: create `src/shared/support-levels.ts`; create `src/shared/support-levels.test.ts`; change the command `harness` in `src/cli/`; create `src/cli/support-level.test.ts`

**Goal.** One table gives each item exactly one support level, and `mindhead harness` shows the level of each harness.

**Steps**
1. Export `type SupportLevel = "supported" | "experimental"` and `type ItemKind = "controller_platform" | "host_platform" | "engine" | "browser" | "harness" | "git_host"`.
2. Export `const SUPPORT_ITEMS: readonly SupportItem[]` with `kind`, `id`, `name`, `level`, `minimum?: string`, `firstCase: boolean` and `levelTests: LevelTest[]` (table 6). The column "Item in the first complete case" of table 5 gives the items with `firstCase: true` and the level `supported`.
3. The column "Items that come later" gives items with the level `experimental`. Add each other built-in harness definition of section 4.2 of Harnesses in the same way. The engine row has two items of the first complete case.
4. Export `supportLevel(kind: ItemKind, id: string): SupportLevel`. An item that is not in the table, for example a custom harness, is `experimental`.
5. Export `levelMark(kind: ItemKind, id: string): "" | "experimental"`, which each client puts adjacent to the name.
6. Show the mark in `mindhead harness`, in a column with the name "Level", and in the field `level` of its JSON result.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-27: each item that the product names has exactly one level` | `src/shared/support-levels.test.ts` | Each built-in harness, engine kind and git host type of the code is one time in `SUPPORT_ITEMS`. No pair of kind and identifier occurs two times. |
| `PRD-27: an unknown item is experimental` | same | `supportLevel("harness", "my-own")` gives `experimental`. |
| `PRD-29: no other item is supported before the first complete case` | same | `misplacedLevels(items)`, exported for the test, names an item outside the first complete case that is `supported` while an item of that case is `experimental`. The real table gives none. |
| `PRD-27: the CLI shows the level of each harness` | `src/cli/support-level.test.ts` | `mindhead harness` as a real process shows `experimental` in the row of each item with that level, and only there. |

**Acceptance**

```sh
bun test src/shared/support-levels.test.ts
bun test src/cli/support-level.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No other file in `src/` contains a list of supported items or a minimum version.

**Out of scope.** The other lists and controls of the clients (T02). The proof of a level by its tests (T08).

**Common mistakes.** A person can select an unknown Linux distribution or engine mode. Give it the level `experimental`, not an error.

### M6-S8-T02 Show the level and the costs at each selection

- Size: medium
- Depends on: M6-S8-T01
- Implements: PRD-30, PRD-46
- Read: docs/specs/product/definition.md sections 4.8 and 4.9
- Files: create `src/window/navigation/item-name.tsx`; create `src/window/navigation/support-level.test.tsx`; change the controls of the window that offer an item; create `src/shared/cost-notice.ts`; change the commands `project add`, `project set`, `new`, `host add`, `login` in `src/cli/`; create `src/cli/item-selection.test.ts`

**Goal.** A person sees the word "experimental" and the notice about costs at the place where the person selects an item.

**Steps**
1. Create the component `ItemName` with the properties `kind` and `id`. It shows the name of the item and, for a mark of `levelMark`, the word "experimental" as text and not only as a color.
2. Replace each place of the window that shows a harness, an engine, a platform or a git host in a control by `ItemName`: the new agent, the project settings, the orchestrator settings, the host page and the logins.
3. In the CLI, print the mark after the name in each list, and print "<name> is experimental" on standard error when an option selects such an item.
4. In `cost-notice.ts`, export `costNotice(kind: "model_service" | "git_host" | "remote_host", name: string): string`: "<name> can ask for money. Mindhead does not include its costs."
5. Show the notice at the sign-in to a provider or a git host and at the addition of a remote host, in both clients. The local host has no notice.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-30: each control of the window marks an experimental item` | `src/window/navigation/support-level.test.tsx` | In each control of step 2, the word is in the same row as each `experimental` item and not at a `supported` one. |
| `PRD-46: the window shows the notice about costs` | same | The dialogs for a provider, a git host and a remote host contain the text of `costNotice`. |
| `PRD-30: each command marks an experimental item` | `src/cli/item-selection.test.ts` | `project set --harness`, `new --harness` and `host add --engine` with an `experimental` item print the word. With a `supported` item they do not. |
| `PRD-46: the CLI shows the notice about costs` | same | `login <provider>`, `login <address>` and `host add <SSH target>` print the text of `costNotice` before the question. |

**Acceptance**

```sh
bun test src/window/navigation/support-level.test.tsx
bun test src/cli/item-selection.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No component other than `ItemName` prints the name of a harness in a control.
- [ ] A screen reader gets the word, because it is text.

### M6-S8-T03 Examine the platform and the engine of a host

- Size: medium
- Depends on: M6-S8-T01
- Implements: PRD-24, PRD-25, PRD-26
- Read: docs/specs/product/definition.md section 4.8 with table 5; docs/specs/hosts/hosts.md section 5 (HST-7 to HST-14)
- Files: create `src/controller/definition/platform.ts`; create `src/controller/definition/platform.test.ts`; change the start of the controller in `src/controller/components/`; change the host examination in `src/controller/hosts/`; change the host list in `src/cli/`; change the host page in `src/window/navigation/` with its test

**Goal.** The controller tells a person the level of its own platform and of each host, and an old engine gets no workspace.

**Steps**
1. Export `readPlatform(osRelease: string, architecture: string): { id: string; name: string; level: SupportLevel }`. Ubuntu 24.04 or newer on x64 is `supported`. Each other value, also a text that cannot be read, is `experimental`.
2. At each start of the controller, compare its machine. If the level is `experimental`, put one problem into the server object of the state. `mindhead serve` prints it and the window shows it (PRD-24).
3. Store the platform and the engine version of a host with its examination. Show the level of both adjacent to the host in both clients (PRD-25). A platform that is not known shows "not known" and not a level.
4. Export `compareVersions(a: string, b: string): Outcome<-1 | 0 | 1, "bad_version">`, which compares numbers and ignores the text after the third number.
5. Export `acceptEngine(kind, version: Outcome<string>): Outcome<true, "engine_too_old" | "bad_version">` with `minimum` of `SUPPORT_ITEMS`. The message has both versions. Run `bun run trace HST-7`: if the examination has a comparison of its own, replace it by this function.
6. Call `acceptEngine` before the first engine command of each start of a workspace. The host stays in the list (PRD-26).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-24: an experimental platform is shown at each start` | `src/controller/definition/platform.test.ts` | With the text of a different distribution, the CLI output and the state contain the fact at two starts one after the other. With Ubuntu 24.04 on x64 they do not. |
| `PRD-25: each host shows the level of its platform and its engine` | same | A host with rootful Podman shows `experimental` and one with rootless Podman `supported`, in `mindhead status` and in the state. |
| `PRD-26: an engine below its minimum version gets no workspace` | same | With Podman 4.8 and with Docker 27.0, the start gives `engine_too_old` with both versions and makes no container. Podman 4.9 and Docker 27.1 start one. |
| `PRD-26: an unknown version refuses the start` | same | A version with the result `unknown`, and the text `abc`, refuse the start. Neither is treated as new or as old. |
| `PRD-25: the window shows the level of a host` | `src/window/navigation/host-level.test.tsx` | The host page has the two levels, and `not known` for a host without an examination. |

**Acceptance**

```sh
bun test src/controller/definition/platform.test.ts
bun test src/window/navigation/host-level.test.tsx
bun run check
```

Expected: `4 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The numbers 4.9, 27.1 and 24.04 are in `src/shared/support-levels.ts` only.

### M6-S8-T04 Tell the person about an unsupported browser

- Size: small
- Depends on: M6-S8-T01
- Implements: PRD-23, PRD-39
- Read: docs/specs/product/definition.md section 4.8 (table 5, row Browser)
- Files: create `src/shared/browser-level.ts`; create `src/window/client-state/browser-level.test.ts`; change the sign-in of the window in `src/window/navigation/`; create `tests/browser/browser-level.test.ts`

**Goal.** After each sign-in in a browser without the level `supported`, the window tells this fact.

**Steps**
1. In `browser-level.ts`, export `const BROWSER_MAIN_VERSIONS: readonly [number, number]` with the two newest main versions of the Chromium engine at the date of the release. A comment says that the release checklist renews it.
2. Export `browserLevel(facts: { brands: { brand: string; version: string }[]; mobile: boolean; userAgent: string }): SupportLevel`. `supported` needs a brand `Chromium` with one of the two versions or a newer one, and `mobile: false`.
3. Use `navigator.userAgentData` if it exists. Without it, the level is `experimental`.
4. After each sign-in, show the message "This browser is experimental. Mindhead is tested with <versions> of the Chromium engine on a desktop." A person can close it, and it comes again after the next sign-in.
5. In the browser test, set the brands with the protocol command `Emulation.setUserAgentOverride`, so that the test controls the version.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-39: only a desktop Chromium of a permitted version is supported` | `src/window/client-state/browser-level.test.ts` | The two versions and a newer one are `supported`. An older version, a mobile browser, and a browser without brands are `experimental`. |
| `PRD-23 PRD-39: a supported browser gets no message` | `tests/browser/browser-level.test.ts` | With the newer version, a sign-in shows the Agents page without the message. |
| `PRD-39: the message comes after each sign-in` | same | With an older version and with a phone, the message shows after the first and after the second sign-in. |

**Acceptance**

```sh
bun test src/window/client-state/browser-level.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/browser-level.test.ts
bun run check
```

Expected: `1 pass`, `0 fail`; `2 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The message does not prevent the use of the window.

### M6-S8-T05 Use a supported harness by default

- Size: small
- Depends on: M6-S8-T01
- Implements: PRD-31, PRD-32
- Read: docs/specs/product/definition.md section 4.8; docs/specs/controller/projects.md section 4.2 (table 1, row Harness)
- Files: create `src/controller/definition/harness-permission.ts`; create `src/controller/definition/harness-permission.test.ts`; change the plan of a task in `src/controller/supervision/`

**Goal.** A new project uses a `supported` harness, and an orchestrator gets an `experimental` one only with the permission of the person.

**Steps**
1. Export `acceptTaskHarness(harness: string, permitted: readonly string[]): Outcome<true, "experimental_not_permitted">`. `permitted` is the list of harnesses that the person set in the orchestrator settings (option `--agents`).
2. A `supported` harness needs no entry in the list if the list is empty. An `experimental` harness always needs an explicit entry.
3. Call it when an orchestrator makes or changes a task, and again immediately before the start of its workspace.
4. The refusal tells the orchestrator the harnesses that it can use, and that a person can permit the other one.
5. Make the default harness of a new project the constant of table 1 of Projects, and test its level.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-31: a new project has a supported harness` | `src/controller/definition/harness-permission.test.ts` | A project without settings has a harness whose `supportLevel` is `supported`. |
| `PRD-32 THR-31: an orchestrator cannot select an experimental harness by itself` | same | `mindhead spawn --harness <experimental>` of a scripted orchestrator gives `experimental_not_permitted`. After the person adds it to the settings, the task starts. |
| `PRD-32: a removed permission stops a task that waits` | same | A task in the task queue whose harness lost its permission does not start and shows the cause. |

**Acceptance**

```sh
bun test src/controller/definition/harness-permission.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A person can still start an agent with an `experimental` harness directly.

### M6-S8-T06 Show the text of Mindhead in English

- Size: small
- Depends on: M6-S8-T02, M6-S8-T04
- Implements: PRD-40
- Read: docs/specs/product/definition.md section 4.6
- Files: create `src/cli/english.test.ts`; create `tests/browser/english.test.ts`; change each place that a failed test shows

**Goal.** The language of the operating system and of the browser has no effect on the text of Mindhead.

**Steps**
1. In `english.test.ts`, run `mindhead --help`, the help of each command, and one command with a failure, with `LANG` and `LC_ALL` set to `de_DE.UTF-8` and then to `C`. Compare the two outputs.
2. Search `src/` for `toLocaleString`, `toLocaleDateString`, `toLocaleTimeString`, `localeCompare` and `Intl.` without the fixed value `"en"`. The test fails for each such use.
3. Start each external program whose text Mindhead shows with `LC_ALL=C.UTF-8`.
4. In the browser test, start the browser with the option `--lang=de` and open each address of the page table in `src/window/navigation/` (`bun run trace NAV-39` names its test). Compare the text of each page with the same page in English. The attribute `lang` of the document is `en`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-40: the CLI has the same text in each language of the system` | `src/cli/english.test.ts` | The outputs with `de_DE.UTF-8` and `C` are equal for the help of each command and for the failure. |
| `PRD-40: no code uses the language of the system for a text` | same | The search of step 2 finds nothing. |
| `PRD-40: the window has the same text in each language of the browser` | `tests/browser/english.test.ts` | The text of each page is equal for the two languages. |

**Acceptance**

```sh
bun test src/cli/english.test.ts
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/english.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test clock and the identifiers are fixed, so that the two pages can be equal.

### M6-S8-T07 Examine the license of each external part

- Size: medium
- Depends on: none
- Implements: PRD-42, PRD-43, PRD-44, PRD-45
- Read: docs/specs/product/definition.md section 4.9
- Files: create `LICENSE`; change `package.json` (field `license`); create `scripts/external-parts.json`; create `scripts/licenses.ts`; create `scripts/licenses.test.ts`

**Goal.** The build tree has the MIT license, and a command shows that the license of each external part permits its use.

**Steps**
1. Create `LICENSE` with the text of the MIT license, the year and "The Mindhead project". Set `"license": "MIT"` in `package.json`.
2. Create `external-parts.json` with one entry for each part that is not a package of `bun.lock`: the runtime in the program file, and each download of the files in `images/`. An entry has `name`, `maker`, `license`, `terms` (an address), `examined` (a date) and `group`: `release` or `image_build`.
3. In `licenses.ts`, export `readParts(root: string): Outcome<ExternalPart[], "unknown_license">`. It joins the packages that the product build contains, with the field `license` of each `package.json`, and the entries of `external-parts.json`.
4. Export `const RELEASE_LICENSES`: `MIT`, `ISC`, `BSD-2-Clause`, `BSD-3-Clause`, `Apache-2.0`, `0BSD`, `Unlicense`, `CC0-1.0`, `Zlib` and `BlueOak-1.0.0`. A part of the group `release` with a different license is an error. A person decides about an addition.
5. A part of the group `image_build` needs `terms` and `examined`, and any license text other than an empty one.
6. Add the command to the script `lint` of `package.json`, after the rule check. Search the clients for the words of a payment or a license key in a test.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-42: the build tree has the MIT license and no other one for Mindhead` | `scripts/licenses.test.ts` | `LICENSE` has the conditions of the MIT license, and `package.json` has `MIT`. |
| `PRD-44: a part with a license outside the list stops the check` | same | In a temporary root, a package with `GPL-3.0` in the group `release` gives an error that names it. The real tree gives none. |
| `PRD-45: a download without examined terms stops the check` | same | An entry of the group `image_build` without `terms` or `examined` gives an error. Each download of `images/` has an entry. |
| `PRD-43: no client asks for a payment or a license key` | same | The texts of `src/cli/` and `src/window/` have no request for a payment to the project or for a license key. The notice of `costNotice` is the only text about costs. |

**Acceptance**

```sh
bun test scripts/licenses.test.ts
bun scripts/licenses.ts
bun run check
```

Expected: `4 pass`, `0 fail`; one line for each part and `0 problems`; exit code 0.

**Done when**
- [ ] The harness of each built-in definition is in the group `image_build`.

**Out of scope.** The license notice of a release and the stop of its build (M6-S9).

**Common mistakes.** If a package has no `license` field, do not guess it from its text. Write a question.

### M6-S8-T08 Compare each level with its test results

- Size: medium
- Depends on: M6-S8-T01
- Implements: PRD-21, PRD-22, PRD-28, PRD-33, PRD-35, PRD-41, PRD-47
- Read: docs/specs/product/definition.md section 4.8 with table 6
- Files: create `scripts/release/level-results.ts`; create `scripts/release/level-results.test.ts`; create `docs/release/records/README.md`

**Goal.** A command tells for each `supported` item which level tests have a pass for this version and which are absent.

**Steps**
1. Define `LevelResult` as a `zod` schema: `kind`, `item`, `test`, `result` (`pass` or `fail`), `date`, `version`, `revision`, `standIns: string[]`, and for a test by hand `person`, `service` (the address of the real service) and `accountOwner` (`project owner`).
2. The records of a version are the JSON files `docs/release/records/<version>/level-*.json`. `docs/release/records/README.md` gives the form of a record with one example.
3. Export `readResults(root, version): Outcome<LevelResult[], "bad_record">`. A damaged file is a failure with its name.
4. Export `missingResults(items: readonly SupportItem[], results: LevelResult[], version: string, revision: string): string[]`. Each `supported` item needs a pass for each of its `levelTests` with that version and revision.
5. A result of the real-model test or of the git host is refused if `standIns` is not empty, or if `person`, `service` or `accountOwner` is absent (PRD-33, PRD-41, PRD-47).
6. The main part prints one line for each item: its level and the date and result of each level test, or `no result`. With `--release` it exits with 1 if `missingResults` is not empty.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-28: a supported item without a passed level test is named` | `scripts/release/level-results.test.ts` | With one absent result, one `fail` and one result of an older version, the command names the three and exits with 1. With all results it exits with 0. |
| `PRD-21 PRD-22: each supported platform and engine needs its suites` | same | The controller platform needs the unit suite and the end-to-end suite. Each host platform and engine needs the end-to-end suite and the deep examination. |
| `PRD-33 PRD-47: the real-model test needs a real service and an account of the project owner` | same | A record with the stand-in `scripted-harness` or without `accountOwner` is refused. |
| `PRD-41: the tests by hand name their person and the revision` | same | A record without `person` or with a different revision is refused. |
| `PRD-35: each item has its level, a date and a result or the words no result` | same | The output has one line for each entry of `SUPPORT_ITEMS`. |

**Acceptance**

```sh
bun test scripts/release/level-results.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No record in `docs/release/records/` was written by a test.

**Common mistakes.** Never write a pass into a record to make the command exit with 0. Before the first release, `no result` is correct.

### M6-S8-T09 Write the status page from the records

- Size: medium
- Depends on: M6-S8-T08
- Implements: TST-32, TST-33, TST-34, TST-35, TST-49, TST-50, TST-65
- Read: docs/specs/quality/testing.md section 4 "The status page"; docs/specs/product/definition.md section 4.6
- Files: create `scripts/status-page.ts`; create `scripts/status-page.test.ts`; create `docs/status-text.json`; create `docs/status.md` (by the command); change `scripts/release/level-results.ts` if an export is absent

**Goal.** One command writes `docs/status.md` from records and a small text file, so that the page cannot disagree with them.

**Steps**
1. Create `docs/status-text.json` with two lists that a person writes. `absentFunctions` has each item of section 4.6 of Product definition, with the server method or command that would give it. `notTried` has each part and system that the project did not try, for example each `experimental` item.
2. In `status-page.ts`, export `renderStatusPage(input): string` with these sections in sequence: "What Mindhead does not do", "Support levels", "End-to-end tests", "Real-model tests", "Measured limits", "Stand-ins", "What the project did not try".
3. The section of the support levels has each item of `SUPPORT_ITEMS` with its level, and the date and result of each level test from `readResults` of `scripts/release/level-results.ts`.
4. The section of the end-to-end tests names system, engine and version of each record. The section of the real-model tests has one row for each harness with its newest date and result, or `no result`.
5. The section of the measured limits uses `renderLimitTable` and `newestValues` of `scripts/perf-report.ts` with the records `docs/release/records/<version>/L-*.json` (PRF-4).
6. The section of the stand-ins lists each stand-in of `src/testing/` with the real thing that it replaces, and marks each result whose record names a stand-in.
7. With `--check`, the command writes no file and exits with 1 if `docs/status.md` differs from its output.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `TST-32: the page lists what the product does not do` | `scripts/status-page.test.ts` | Each item of section 4.6 of Product definition has a row. |
| `TST-50: the page names no function that the product has` | same | No method or command of `absentFunctions` is in the catalog of the server or of the CLI. A fixture with the method `state` fails the command. |
| `TST-33 TST-49: each result has a system, an engine and a date` | same | A record without a date stops the command. Each row of a result has a date in the form `YYYY-MM-DD`. |
| `TST-65 PRF-4: the real-model test and the limits have their newest result` | same | With two records of one harness, the row has the newer date and result. Each of the 17 limits has a row. |
| `TST-34: a result with a stand-in is marked` | same | A record with a stand-in gives its name in the row, and each file of the stand-ins is in the section. |
| `TST-35: the page lists what the project did not try` | same | Each `experimental` item without a result is in the last section. |
| `TST-49: the page in the build tree agrees with the records` | same | `bun scripts/status-page.ts --check` exits with 0. |

**Acceptance**

```sh
bun test scripts/status-page.test.ts
bun run check
```

Expected: `7 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `docs/status.md` has a first line that tells which command writes it.
- [ ] A value without a record says `no result` or `not measured`, never a number.

### M6-S8-T10 Compare the use cases with the catalog

- Size: medium
- Depends on: none
- Implements: PRD-1, PRD-36
- Read: docs/specs/product/definition.md sections 4.4, 4.5 and 4.10 with tables 2, 3 and 7
- Files: create `src/testing/use-cases.ts`; create `src/testing/use-cases.test.ts`

**Goal.** One table connects each use case with its commands, its server methods and its page, and a test compares it with the specification and with the product.

**Steps**
1. Export `const USE_CASES`: for UC-1 to UC-25 the fields `clients` (`W`, `C`), `commands` (names of the CLI catalog), `methods` (names of the server catalog) and `page` (an address form of the window). For AC-1 to AC-5 and OC-1 to OC-5, the field `agentCommands`.
2. In the test, read table 2 and table 3 from `docs/specs/product/definition.md` and compare the numbers and the marks.
3. Compare each command with the command table of `src/cli/`, each method with the catalog of `src/server/` (find it with `bun run trace API-40`), and each agent command with `src/agentcmd/`.
4. Read table 7 and the list of specifications in `docs/specs/README.md`. Each name in table 7 must be a title there, and that file must have requirements in section 5.
5. Export `useCase(number: string)`, which gives one entry. The tests of the use cases take their names from it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-1: each use case has a client, a command or page, and a method` | `src/testing/use-cases.test.ts` | The 25 numbers and marks are those of table 2. An entry with `C` has at least one command, an entry with `W` a page. |
| `PRD-1: each named command, method and page exists` | same | No name in `USE_CASES` is absent in the catalogs of the product. |
| `PRD-36: table 7 names a specification with requirements for each use case` | same | Each number of tables 2 and 3 is in table 7, and each named specification has at least one requirement. |

**Acceptance**

```sh
bun test src/testing/use-cases.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `src/testing/use-cases.ts` has 35 entries.

### M6-S8-T11 Do the use cases UC-1 to UC-13 with the CLI

- Size: medium
- Depends on: M6-S8-T10
- Implements: PRD-3
- Read: docs/specs/product/definition.md section 4.4 with table 2 (UC-1 to UC-13)
- Files: create `src/testing/use-case-run.ts`; create `tests/e2e/use-cases-cli-work.test.ts`; change the command that a failed use case shows

**Goal.** A person can start, give work, examine it and publish it with commands only.

**Steps**
1. In `use-case-run.ts`, export `runCommand(args: string[], stdin?: string): Promise<Outcome<{ exitCode: number; json: unknown; stderr: string }, "not_found">>`. It starts `dist/mindhead` as a real process with `--json`.
2. UC-1 and UC-2: start with an empty `MINDHEAD_HOME` and add a project from a bare repository. UC-11: sign in with the stand-in `account-server`.
3. UC-3 and UC-4: start three agents with the scripted harness. A fault in the prompt of one agent has no effect on the other two.
4. UC-5 and UC-6: read the terminal, send a message, answer a question, and approve a request from `inbox`.
5. UC-7 and UC-8: read the diff, start the tests, write and send a note, and open a forward to a workspace server.
6. UC-9: approve a publication and open a pull request on `git-host-server`. UC-10: repeat UC-3 on the SSH test target.
7. UC-12: run a nested container through `docker compose`. UC-13: change the destinations of the project and see the refused one in `mindhead blocked`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-3: UC-1 to UC-4 and UC-11 work with commands only` | `tests/e2e/use-cases-cli-work.test.ts` | Each command exits with 0, and `mindhead status` shows three agents, two of them with a commit and one with its fault. |
| `PRD-3: UC-5 and UC-6 work with commands only` | same | The message is in the terminal text, and the agent prints the answer. |
| `PRD-3: UC-7 and UC-8 work with commands only` | same | The diff has the change, the test run has a result, the agent has the note, and the local port answers. |
| `PRD-3: UC-9 and UC-10 work with commands only` | same | The origin has the branch, the stand-in has the pull request, and an agent on the remote host makes a commit. |
| `PRD-3: UC-12 and UC-13 work with commands only` | same | The nested service answers in the workspace. The removed destination gives a refusal. |

**Acceptance**

```sh
bun test tests/e2e/use-cases-cli-work.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The test calls no controller function and opens no browser.

**Out of scope.** UC-14 to UC-25 (T12).

**Common mistakes.** Do not wait with a sleep. Read `mindhead ls --json` until the agent state is `idle`, with a time limit.

### M6-S8-T12 Do the use cases UC-14 to UC-25 with the CLI

- Size: medium
- Depends on: M6-S8-T11
- Implements: PRD-3
- Read: docs/specs/product/definition.md section 4.4 with table 2 (UC-14 to UC-25)
- Files: create `tests/e2e/use-cases-cli-upkeep.test.ts`; change the command that a failed use case shows

**Goal.** A person can lead an orchestrator, continue later, and maintain Mindhead with commands only.

**Steps**
1. Use `runCommand` of `src/testing/use-case-run.ts`. UC-15 and UC-21 have no mark `C`, thus this test does not do them.
2. UC-14: give a goal with `mindhead orchestrate`. The scripted orchestrator makes two tasks, and `mindhead tasks` shows them up to `done`.
3. UC-16: end the controller process during a turn, start it later, and read the commit of the agent.
4. UC-17: use a second `MINDHEAD_HOME` on the same host and do `mindhead takeover`. UC-18: stop and remove the workspace, and find its saved work with `mindhead removed`.
5. UC-19: add a skill, a template and a saved command, and use each one. UC-20: share the stand-in `serial-pair` and let the agent write bytes to it.
6. UC-22: make a start fail with an absent image. Read the explanation, run `mindhead doctor` and write a fault report.
7. UC-23: write a backup and recover it into a new `MINDHEAD_HOME`. Uninstall that one. UC-24: read `mindhead usage` with `provider-server`. UC-25: search a word of the conversation.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-3: UC-14 and UC-16 work with commands only` | `tests/e2e/use-cases-cli-upkeep.test.ts` | The two tasks are `done`, and the work of the agent continued without the controller. |
| `PRD-3: UC-17 and UC-18 work with commands only` | same | The second controller is the owner, and the saved work has the last commit. |
| `PRD-3: UC-19 and UC-20 work with commands only` | same | The agent lists the skill, and the other end of the device gets the bytes. |
| `PRD-3: UC-22 to UC-25 work with commands only` | same | The explanation has a cause and a next step, the recovered store has the same records, the usage has the figures of the stand-in, and the search gives the hit. |

**Acceptance**

```sh
bun test tests/e2e/use-cases-cli-upkeep.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each use case with the mark `C` of `USE_CASES` is in the name of a test in one of the two files.

### M6-S8-T13 Do the use cases of the window

- Size: medium
- Depends on: M6-S8-T10
- Implements: PRD-2
- Read: docs/specs/product/definition.md section 4.4 with table 2 (the rows with the mark `W`)
- Files: create `tests/browser/use-cases-window.test.ts`; change the page that a failed use case shows

**Goal.** A person can do each use case with the mark `W` in the window, without the CLI.

**Steps**
1. Start a server on a temporary `MINDHEAD_HOME` with the local engine, the stand-ins of conventions.md section 6.5 and the scripted harness. Use the CLI only for the first sign-in link.
2. Find each control by its role and its name, as a screen reader does. Do not use a style class.
3. Work: UC-2 to UC-9, UC-12 and UC-13. Add a project, start two agents, send a message, answer, read a diff, open the preview, approve a publication and change the network mode.
4. Comparison and orchestration: UC-14 and UC-15. Give a goal, see the board, and compare two agents.
5. Hosts and access: UC-10, UC-11, UC-17, UC-20 and UC-21. Add the SSH test target, sign in at the stand-in, take over a workspace, share `serial-pair`, and open the window at a second address of the machine.
6. Later work: UC-16, UC-18, UC-19, UC-22, UC-24 and UC-25. Close the browser and open it again, remove a workspace, use a template, read an explanation, read the usage and search a word.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-2: UC-2 to UC-9, UC-12 and UC-13 work in the window` | `tests/browser/use-cases-window.test.ts` | The origin has the branch, and each step shows its result on its page. |
| `PRD-2: UC-14 and UC-15 work in the window` | same | The board shows the tasks up to `done`, and the comparison shows the two results. |
| `PRD-2: UC-10, UC-11, UC-17, UC-20 and UC-21 work in the window` | same | The host is `online`, the login is in the list, the workspace has the new owner, the device has its permission, and the second address shows the window. |
| `PRD-2: UC-16, UC-18, UC-19, UC-22, UC-24 and UC-25 work in the window` | same | After the new start of the browser, each step shows its result. |
| `PRD-2: each use case with the mark W is in a test of this file` | same | The numbers in the test names are the numbers with `W` in `USE_CASES` of `src/testing/use-cases.ts`. |

**Acceptance**

```sh
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/use-cases-window.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] After the sign-in link, the test starts no `mindhead` command.

### M6-S8-T14 Do the use cases of agents and of two controllers

- Size: medium
- Depends on: M6-S8-T10
- Implements: PRD-4, PRD-5, PRD-6
- Read: docs/specs/product/definition.md section 4.5 with table 3
- Files: create `tests/e2e/use-cases-agent.test.ts`; create `tests/e2e/two-controllers.test.ts`; change the agent command that a failed use case shows

**Goal.** An agent and an orchestrator do all their work with the agent command, and two controllers on one host do not disturb each other.

**Steps**
1. AC-1 to AC-5: a scripted agent runs `mindhead ask`, `report`, `publish` and `spawn`, and `docker run` in its workspace. The test answers as the person with calls.
2. OC-1 to OC-4: a scripted orchestrator makes two tasks with a dependency, reads its inbox and the board, selects a harness and a model from the permitted list, and accepts the results.
3. OC-5: delete the conversation of the orchestrator and start it again. Its first text must contain each active goal with its tasks.
4. For PRD-5, record the sender of each request to the server during these steps. No request can come from the address of a workspace.
5. In `two-controllers.test.ts`, start two controllers with different `MINDHEAD_HOME` directories against one engine. Each one starts a workspace, does its reconciliation, and runs `mindhead prune`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `PRD-4: AC-1 to AC-5 work with the agent command` | `tests/e2e/use-cases-agent.test.ts` | The answer, the report, the request, the started workspace and the nested container each show their result. |
| `PRD-4: OC-1 to OC-5 work with the agent command` | same | The two tasks are `done` in the sequence of the dependency, and the new conversation contains the goal and both tasks. |
| `PRD-5: no request of an orchestrator goes to the server` | same | The recorded senders are only the test and the CLI on the machine of the person. |
| `PRD-6: two controllers on one host control only their own workspaces` | `tests/e2e/two-controllers.test.ts` | Each one shows the workspace of the other with its owner. After `prune` and a stop of controller 1, the objects and images of controller 2 are the same. |

**Acceptance**

```sh
bun test tests/e2e/use-cases-agent.test.ts
bun test tests/e2e/two-controllers.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each number of table 3 is in the name of a test.

**Common mistakes.** Two controllers with the same user account share the engine. Their directories and controller identifiers must be different.

### M6-S8-T15 Add the demonstration of the support levels

- Size: small
- Depends on: M6-S8-T01, M6-S8-T02, M6-S8-T03, M6-S8-T04, M6-S8-T05, M6-S8-T06, M6-S8-T07, M6-S8-T08, M6-S8-T09, M6-S8-T10, M6-S8-T11, M6-S8-T12, M6-S8-T13, M6-S8-T14
- Implements: none
- Read: docs/build/conventions.md section 8
- Files: create `scripts/dev/demo-m6-s8.ts`

**Goal.** One script shows the deliveries of the sprint.

**Steps**
1. Step 1 prints each entry of `SUPPORT_ITEMS` with its kind, its name and its level.
2. Step 2 starts a server on a temporary `MINDHEAD_HOME`, adds a host with the stand-in `fake-engine` that reports Podman 4.8, tries to start a workspace, and prints the refusal with both versions.
3. Step 3 runs `bun scripts/release/level-results.ts` and prints the lines with `no result`.
4. Step 4 runs `bun scripts/status-page.ts --check` and prints the first 20 lines of `docs/status.md`.
5. Step 5 runs `bun scripts/licenses.ts` and prints its last line.
6. Print `STEP <n> OK: <text>` after each step and `M6-S8 DEMO PASSED` as the last line. Exit with 1 at the first step that fails.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| (none) | | The commands of Acceptance show the result. |

**Acceptance**

```sh
bun scripts/dev/demo-m6-s8.ts
bun run trace M6-S8
bun run check
```

Expected: five lines `STEP <n> OK` and the last line `M6-S8 DEMO PASSED`; `0 requirements without a test`; exit code 0.

**Done when**
- [ ] The demonstration writes no file below `docs/`.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| PRD-28 | The release check runs the examination of the level results and stops a release without them. | M6-S9 |
| PRD-42 | The text of a release names the MIT license, and the release contains it. | M6-S9 |
| PRD-44 | The license notice of a release lists each external part with its license. | M6-S9 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| PRD-1 | A person does each use case of table 2 on a real engine before a release and writes the result to `docs/release/checklist.md` (M6-S9). |
| PRD-33 | A person examines the record of the real-model test: the requests went to the address of the model service. The check of M6-S8-T08 refuses a record with a stand-in. |
| PRD-41 | A person does the real-model test and the level tests of the git host before each release. The check of M6-S8-T08 refuses a release without the two records. |
| PRD-45 | A person reads the terms of the maker of each part that an image build downloads. The file of M6-S8-T07 records the address of the terms and the date. |
| PRD-47 | A person of the project compares the accounts in the records with the accounts of the project owner. |
| PRD-36 | A person reads the specifications that table 7 names for each use case one time. The test of M6-S8-T10 examines only that each name exists and has requirements. |

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun run test:browser
bun scripts/status-page.ts --check
bun run trace M6-S8
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun scripts/dev/demo-m6-s8.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 1 prints each item with its level. Step 3 prints the results that a release still needs. Step 4 prints the first lines of `docs/status.md`. The last line is `M6-S8 DEMO PASSED`.
