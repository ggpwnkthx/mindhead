# M6-S4 Diagnostics

Milestone: M6 release
Sprint: M6-S4
Depends on: M6-S3
Requirements: HST 27-33; CLI 40, 63-65; DGN 25, 27, 30-38, 49
Specifications: docs/specs/hosts/hosts.md, docs/specs/interfaces/command-line.md, docs/specs/quality/diagnostics.md
Tasks: 13
New dependencies: none

## Goal

A person examines a host, a workspace or a whole installation on request and gets one result with a cause for each check.
A person writes a fault report that has facts and no secrets, removes old images, and replaces the server token.

## Prerequisites

```sh
bun run check
bun run trace CLI-9
bun run trace IMG-34
bun run trace ISO-25
podman info --format '{{.Host.Security.Rootless}}'
grep -cE '^[0-9a-f]{32}$' /etc/machine-id
```

Expected: exit code 0; at least one test for each of the three requirements (the first `mindhead doctor` of M3-S2, the removal of images of M1-S4, the audit of M2-S2); `true`; `1`. In a container, `/etc/machine-id` can be empty. The controller then does not start after M6-S4-T11, thus a person must first give the container a value.

## Deliveries

- D1: `mindhead doctor` gives a check result with its cause for each check, and changes no workspace (M6-S4-T01, M6-S4-T02, M6-S4-T03, M6-S4-T04).
- D2: `mindhead doctor <host> --deep` does the seven steps with the container options of a workspace, and leaves nothing on the host (M6-S4-T05, M6-S4-T06).
- D3: The fault report has the parts of table 5 of Diagnostics and no secret (M6-S4-T07, M6-S4-T08, M6-S4-T09).
- D4: `mindhead prune` removes only old Mindhead objects that no workspace uses (M6-S4-T10).
- D5: `mindhead logs` and `mindhead report-fault` work without a controller, and `mindhead token replace` prints a new sign-in link (M6-S4-T09, M6-S4-T13). `mindhead recover`, `mindhead downgrade` and `mindhead backup` come in M6-S5 with their part of CLI-63 and CLI-64.
- D6: Two parts for M6-S5 are ready: a machine identifier that a copy of the directories does not keep, and a safe reader for backup archives (M6-S4-T11, M6-S4-T12).

## Tasks

### M6-S4-T01 Give one result for each check of a host

- Size: medium
- Depends on: none
- Implements: DGN-25, DGN-49
- Read: docs/specs/quality/diagnostics.md section 4.6 with table 3; docs/specs/interfaces/server-interface.md table 16 row `Check`
- Files: create `src/controller/diagnostics/host-checks.ts`; create `src/controller/diagnostics/host-checks.test.ts`; change the controller file that answers `host.probe`

**Goal.** `host.probe` gives nine check results for a host, and a check without an answer is `not known` and never `fail`.

**Steps**
1. In `host-checks.ts`, export `type Check = { id: string; label: string; result: "ok" | "fail" | "not known"; cause?: string }` and `type HostReads = { connection: Outcome<true>; facts: Outcome<HostFacts>; volumesFreeBytes: Outcome<number>; images: Outcome<{ missing: string[]; old: string[] }>; hostTime: Outcome<number>; controllerTime: number }`. Use the present type `HostFacts` of `src/shared/`.
2. Export the pure function `hostChecks(reads: HostReads): Check[]`. It gives exactly these identifiers in this sequence: `connection`, `engine`, `support-level`, `seccomp`, `user-ids`, `nested-engine`, `resources`, `images`, `clock`.
3. `unknown` of a read, and an absent field of `HostFacts`, give `not known` with the cause. `failure` gives `fail` with the cause. If `connection` is not `ok`, each other check is `not known` with `The host gave no answer.` Each result, also `ok`, has a cause text with the fact, for example `Podman 5.2.1, rootless`.
4. `engine` is `fail` below Podman 4.9 or Docker 27.1. `support-level` is `ok` for `supported`, and `fail` with the word `experimental` for each other platform or engine. `nested-engine` uses `nesting` and names the condition and its repair. `images` is `fail` with the names of the missing or old images.
5. `user-ids` is `ok` when the examination knows the fact. The text is `The user identifiers of a container are those of the host.` or `... are different from those of the host.`
6. `clock` is `ok` for each known difference. From `CLOCK_WARNING_MS = 60000 // DGN-49`, its cause starts with `Warning:` and gives the difference in seconds and the direction. The controller reads its own time before and after the read of the host and uses the middle.
7. Make `host.probe` do the host examination of HST-16 again, without a value from memory, and return `checks` and `facts`. Give each read its present time limits (HST-19, HST-20).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-25: each check passes, fails and is not known` | `src/controller/diagnostics/host-checks.test.ts` | One table with three sets of reads for each of the nine identifiers gives the three results, each with a cause that is not empty. |
| `DGN-25: a host without an answer gives not known for each other check` | same | `connection` `unknown` gives nine results, none is `ok` and none of the last eight is `fail`. |
| `DGN-49: 60 seconds give a warning and 59 do not` | same | A difference of 59000 ms gives `ok` without `Warning`. 60000 ms, in the two directions, give `ok` with `Warning` and the number 60. |
| `DGN-25: host.probe reads the host again` | same | With `fake-engine`, a changed version is in the second answer. |

**Acceptance**

```sh
bun test src/controller/diagnostics/host-checks.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `hostChecks` runs no command.
- [ ] The nine identifiers are in one constant list.

**Common mistakes.** An absent field is not a bad value. `seccomp: undefined` is `not known`, `seccomp: false` is `fail`.

### M6-S4-T02 Print the host examination with doctor

- Size: medium
- Depends on: M6-S4-T01
- Implements: DGN-27, HST-32
- Read: docs/specs/interfaces/command-line.md table 1 rows `doctor`; docs/specs/hosts/hosts.md section 4.6, the last three paragraphs
- Files: change `src/cli/commands/doctor.ts`; create `src/cli/commands/doctor.test.ts`; create `tests/e2e/doctor.test.ts`

**Goal.** `mindhead doctor` shows each check of each host, ends with a code that a script can use, and changes no workspace.

**Steps**
1. Without a name, call `host.probe` for each host at the same time and print one table for each host, with the columns `CHECK`, `RESULT`, `CAUSE`. With the name of a host, do it for this host.
2. If a host and a workspace have the name, print the two and change nothing (CLI-2). The examination of a workspace is a different card: for a workspace name, call `workspace.examine` and print its checks in the same form.
3. End with 0 only if `engine` and `seccomp` are `ok` for each examined host (HST-32). A `fail` of one of them gives 1. A `not known` of one of them, without a `fail`, gives 2. The other checks do not change the code.
4. If a call itself fails, print the error one time on standard error with its cause and next step, and use the code of the error.
5. With `--json`, print `{ "hosts": [{ "id", "name", "checks", "facts" }] }`.
6. Use only read operations in `host.probe`. The one permitted write is the host mark of HST-18.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-32: the exit code follows the engine and seccomp` | `src/cli/commands/doctor.test.ts` | A good host gives 0. A host without seccomp gives 1. A host without an answer gives 2. A `fail` of `images` or `nested-engine` gives 0. |
| `DGN-25: each check is in the table with its cause` | same | The nine labels are in the output, `not known` with its cause. |
| `DGN-27: doctor changes no workspace` | `tests/e2e/doctor.test.ts` | Two workspaces run. After `mindhead doctor`, the identifiers, the start times and the states of all containers are the same, and the store has the same workspace records. |

**Acceptance**

```sh
bun test src/cli/commands/doctor.test.ts
bun test tests/e2e/doctor.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The words `ok`, `fail` and `not known` are the same in the table and in the JSON.
- [ ] No check of `doctor` starts a container without `--deep`.

### M6-S4-T03 Examine one workspace

- Size: medium
- Depends on: M6-S4-T02
- Implements: DGN-30, DGN-31
- Read: docs/specs/quality/diagnostics.md section 4.6 table 4
- Files: create `src/controller/diagnostics/workspace-examination.ts`; create `src/controller/diagnostics/workspace-examination.test.ts`; change the file that connects the catalog methods to the controller; change `tests/e2e/doctor.test.ts`

**Goal.** `mindhead doctor <workspace>` gives the real condition of one workspace in at most 30 seconds.

**Steps**
1. Export `examineWorkspace(id: string, sources: ExaminationSources, clock: Clock): Promise<Check[]>`. `ExaminationSources` has one function that returns `Promise<Outcome<string>>` for each row of table 4, so that a test can replace each one.
2. The identifiers are `stored-state`, `shown-state`, `containers`, `link`, `supervisor-version`, `agent`, `nested-engine`, `gate-route`, `volumes`, `last-start`, `last-audit`.
3. Start all reads at the same time. At `EXAMINATION_LIMIT_MS = 30000 // DGN-30`, return `not known` with the cause `no answer in 30 seconds` for each read without an answer, and ignore its later answer. A `success` is `ok` with the value as the cause.
4. `fail` is for a known bad value: a container that does not run in a `running` workspace, a closed link with its last error, a nested engine that answers `false`, a gate that refuses the destination, an audit with a failed check.
5. For `gate-route`, let the supervisor connect to one permitted destination through the gate: the first destination of the allowlist, or the address of the harness provider. The supervisor sends no data. A workspace without a gate, or without a nested engine, has the value `This workspace has none.` with `ok`.
6. Connect `workspace.examine` in the catalog. An absent workspace gives `object-not-known`. The examination starts, stops and changes nothing (DGN-27).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-31: each value of table 4 is there` | `src/controller/diagnostics/workspace-examination.test.ts` | With good sources, the eleven identifiers are there, each with its value. |
| `DGN-30 DGN-31: an engine and a link without an answer give not known` | same | The sources of the engine and the supervisor never answer. After `advance(30000)`, the result is there, these checks are `not known` with a cause, and the values of the store are there. |
| `DGN-31: a known bad value is fail` | same | A stopped container and a refused destination give `fail` with their causes. |
| `DGN-31 DGN-27: a real workspace is examined without a change` | `tests/e2e/doctor.test.ts` | `mindhead doctor <name>` prints the container state, the versions and the agent state. The container identifiers are the same after it. |

**Acceptance**

```sh
bun test src/controller/diagnostics/workspace-examination.test.ts
bun test tests/e2e/doctor.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The time limit is for the whole examination and not for each read.
- [ ] No late answer changes a result that was returned.

### M6-S4-T04 Do the audit again on request

- Size: medium
- Depends on: M6-S4-T03
- Implements: DGN-32
- Read: docs/specs/quality/diagnostics.md requirement DGN-32; docs/specs/interfaces/server-interface.md row `workspace.audit`
- Files: change the controller file that answers `workspace.audit`; change `src/cli/commands/audit.ts`; create `src/controller/diagnostics/audit-again.test.ts`; change `tests/e2e/doctor.test.ts`

**Goal.** `mindhead audit <workspace>` reads the containers at this moment and names each check that fails.

**Steps**
1. `bun run trace CLI-20` shows the present command and `bun run trace ISO-25` the audit. Make `workspace.audit` call the audit of `src/controller/containers/` for the main container, the gate and the engine container, and return `{ at, containers: [{ name, role, checks }] }`. Take no result from the store.
2. Store the new result as the last audit result of the workspace. Do not change the state of the workspace and stop no container. A failed check calls the function that tells the person one time, with the workspace and the check.
3. A read that gives `failure` or `unknown` gives `not known` for its checks with the cause, and `outcome` `not known` for the call only if no check has a result.
4. The command prints one table for each container with `CHECK`, `RESULT`, `CAUSE`. It ends with 0 if each check is `ok`, with 1 for a `fail`, and with 2 if there is a `not known` and no `fail`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-32: the audit reads the containers again` | `src/controller/diagnostics/audit-again.test.ts` | With `fake-engine`, the first answer is good. Then the engine report has a changed setting. The second result names that check with `fail`. |
| `DGN-32: an engine without an answer gives not known` | same | Each engine check is `not known`, no check is `ok`, and the state of the workspace did not change. |
| `DGN-32: a changed container is found` | `tests/e2e/doctor.test.ts` | The test changes the memory limit of the main container with `<engine> update`. `mindhead audit` ends with 1 and names the check of the limit. |

**Acceptance**

```sh
bun test src/controller/diagnostics/audit-again.test.ts
bun test tests/e2e/doctor.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `3 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The stored last result has the time of the new audit.
- [ ] The command and the start of a workspace use the same audit function.

### M6-S4-T05 Do the first four steps of a deep examination

- Size: medium
- Depends on: M6-S4-T02
- Implements: HST-27, HST-28, HST-29
- Read: docs/specs/hosts/hosts.md section 4.6 with table 3
- Files: create `src/controller/hosts/deep-examination.ts`; create `src/controller/hosts/deep-examination.test.ts`; change the controller file that answers `host.probe`; change `src/cli/commands/doctor.ts`; create `tests/e2e/doctor-deep.test.ts`

**Goal.** `mindhead doctor <host> --deep` starts temporary containers as for a workspace and reports each step.

**Steps**
1. Export `deepExamination(host: HostRef, deps: DeepDeps, onStep: (check: Check) => void): Promise<Check[]>`. `DeepDeps` has one function for each step that returns `Promise<Outcome<string>>`. The identifiers are `step-1` to `step-7` with the texts of table 3 as labels.
2. Do the steps in sequence. After the first step without a success, do not start the next ones: they get `not known` with `Not done, because step <n> did not succeed.` Thus the client always shows seven results.
3. Step 1: make the images of a workspace with the image build of `src/controller/images/`. Step 2: create and start the main container, the engine container and the gate with the function that a workspace start uses (`bun run trace ISO-1` shows `createWorkspaceObjects`), with the default settings of a new project and no repository.
4. Make no second list of container options in this file (HST-28). The workspace identifier is `doctor-<8 random characters>`. Omit the label `mindhead.config`, which the adoption needs (CMP-28), and let the reconciliation ignore each identifier that starts with `doctor-`.
5. Step 3: run the audit on the containers. Step 4: wait for the nested engine with `engine.wait` for a maximum of 60 seconds. Until the next card, the steps 5 to 7 have `not known` with `Not done yet.`
6. `host.probe` with `deep: true` does the host checks and then the seven steps, and shows its progress in the state (API-41). `doctor --deep` prints each step when it ends. The call continues after the answer time of usual calls.
7. Remove the objects at the end with a simple call of the removal functions for containers, volumes and networks. The next card makes this safe.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-27 HST-29: seven results come in sequence` | `src/controller/hosts/deep-examination.test.ts` | With steps that all succeed, `onStep` gets `step-1` to `step-7`, all `ok`. |
| `HST-29: a step without an answer is not known` | same | `unknown` in step 3 gives `ok`, `ok`, `not known`, and then four times `not known` with the text about step 3. `failure` gives `fail` for its step. |
| `HST-28: the options are those of a workspace` | `tests/e2e/doctor-deep.test.ts` | The engine arguments of `create` in the debug log for a deep examination and for a workspace are equal, after the names, the labels, the volumes and the network names are replaced by one word. |
| `HST-27: a good host passes the first four steps` | same | `mindhead doctor <host> --deep` prints `ok` for the steps 1 to 4. |

**Acceptance**

```sh
bun test src/controller/hosts/deep-examination.test.ts
bun test tests/e2e/doctor-deep.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `2 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] `deep-examination.ts` contains no engine option such as `--cap-drop`.
- [ ] The workspaces of the host have the same containers as before.

### M6-S4-T06 Complete and clean the deep examination

- Size: medium
- Depends on: M6-S4-T05
- Implements: HST-30, HST-31, HST-33
- Read: docs/specs/hosts/hosts.md section 4.6 table 3 rows 5 to 7; docs/specs/isolation/nested-engine.md section 4, the parts about user identifiers
- Files: change `src/controller/hosts/deep-examination.ts`; create `src/controller/hosts/deep-steps.ts`; create `src/controller/hosts/deep-cleanup.test.ts`; change `src/cli/commands/doctor.ts`; change `tests/e2e/doctor-deep.test.ts`

**Goal.** The deep examination shows that a nested container runs, and leaves no object on the host in each case.

**Steps**
1. In `deep-steps.ts`, export the functions of the steps 5 to 7. Step 5: in the main container, build an image with the nested engine from `FROM scratch` and one program file that the helper image contains. It uses no download.
2. Step 6: run a nested container of that image with `/workspace` as a volume. It reads a file that the main container wrote and writes one that the main container reads.
3. Step 7: start a nested container as root that waits. Read the user identifier of its process from `/proc/<pid>/status` in the engine container. The step succeeds if it is not 0.
4. Before each create command, add the name of the object to a list. At the end, and after each failure, a lost connection or an interruption with `Ctrl-C`, remove each object of the list: containers, then volumes, then networks. An object that is absent is a success.
5. If a removal gives `failure` or `unknown`, continue with the next one and show at the end `This object stays on <host>: <kind> <name>. Remove it with: <engine> <kind> rm <name>` (HST-31).
6. Write the list to the store before the first create command. At its next start, the controller removes the objects of a deep examination that it did not complete, and removes only objects of this list (CMP-39).
7. With `--deep`, `doctor` ends with 0 only if the seven steps are `ok` (HST-33), with 1 for a `fail`, and with 2 for a `not known` without a `fail`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `HST-30: a failure in step 5 leaves no object` | `src/controller/hosts/deep-cleanup.test.ts` | With `fake-engine`, step 5 gives `failure`. Each created name has a removal command, in the sequence containers, volumes, networks. |
| `HST-31: an object that stays is named` | same | The engine refuses one `volume rm`. The other removals occur, and the result has the name of the volume and the command. |
| `HST-30: an interrupted examination is cleaned at the next start` | same | The list is in the store and the process ended. The next start removes these names and no other object with the label. |
| `HST-33: the exit code is 0 only for seven successes` | same | Seven `ok` give 0, a `fail` gives 1, a lost connection gives 2. |
| `HST-30 HST-33: a deep examination on a real host leaves nothing` | `tests/e2e/doctor-deep.test.ts` | The seven steps are `ok` and the code is 0. The lists of containers, volumes and networks are the same as before. A second run is ended with `SIGINT` in step 2, and the lists are the same again. |

**Acceptance**

```sh
bun test src/controller/hosts/deep-cleanup.test.ts
bun test tests/e2e/doctor-deep.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; `3 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The removal functions are called for the names of the list only.
- [ ] The nested image comes from a file and not from a registry.

### M6-S4-T07 Write the parts of a fault report

- Size: medium
- Depends on: none
- Implements: DGN-34, DGN-37, DGN-38
- Read: docs/specs/quality/diagnostics.md section 4.7 with table 5
- Files: create `src/shared/tar.ts`; create `src/shared/tar.test.ts`; create `src/controller/diagnostics/fault-report.ts`; create `src/controller/diagnostics/fault-report-sources.ts`; create `src/controller/diagnostics/fault-report.test.ts`; change the tar writer of the image build, if there is one

**Goal.** One function makes an archive of text files with the eight parts of table 5, and names each part that it could not read.

**Steps**
1. In `tar.ts`, export `tarHeader(entry: { name: string; size: number; mode: number; time: number }): Uint8Array` (one block of 512 bytes, form `ustar`, names up to 100 bytes), `parseTarHeader(block: Uint8Array): Outcome<Found<{ name: string; size: number; type: string }>, "bad_header">` with the check of the checksum (`type` is the type character, `0` for a file; a name prefix of the form `ustar` comes before the name with `/`), and `writeTar(files: { name: string; bytes: Uint8Array }[], time: number): Uint8Array`. For a size of 8 GiB or more, use the base-256 form of the size field.
2. In `fault-report-sources.ts`, export `type FaultSources = { versions(): Outcome<string>; hosts(): Outcome<unknown[]>; counts(): Outcome<Record<string, number>>; log(select: LogSelection): Outcome<LogEntry[]>; explanations(select: LogSelection): Outcome<unknown[]>; badRecords(): Outcome<{ kind: string; id: string; cause: string }[]>; settings(): Outcome<string[]> }` and `openFaultSources(dirs: MindheadDirectories): FaultSources`.
3. Read the log from the files of the state directory, and the store with a connection of `bun:sqlite` with `readonly: true`. The write-ahead log permits this read when a controller writes. A damaged or locked store gives `failure` for its parts only.
4. Leave out the SSH target of a host (put `ssh: true`), the logs of the supervisors, and the values of the settings. `settings` gives only the names that differ from the default.
5. In `fault-report.ts`, export `makeFaultReport(sources: FaultSources, options: { select: LogSelection; time: number }): Uint8Array`. The files are `description.txt`, `versions.txt`, `hosts.json`, `counts.json`, `log.jsonl`, `explanations.json`, `store.json`, `settings.txt`.
6. If a source gives `failure` or `unknown`, leave its file out and write in `description.txt`: `<file>: absent. Cause: <cause>`. Each present file has a line with its contents and its number of entries (DGN-38).
7. Encode each file as UTF-8 without the character U+0000 (DGN-37). The default selection of the log is the last 24 hours, and the maximum is 5 MiB of the newest entries, with a line in the description if older ones were cut.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-34: the archive has the eight files` | `src/controller/diagnostics/fault-report.test.ts` | A temporary installation with a host, a project, a failed start and a bad record gives the eight names, and each part has its data. The program `tar -tf` lists the same names. |
| `DGN-37: each file is text` | same | Each file decodes as strict UTF-8 and has no U+0000, also when a log entry has it. |
| `DGN-38: a damaged store leaves the other parts` | same | The store file has random bytes. The archive has the versions and the log. The description names `store.json`, `counts.json` and `explanations.json` as absent with a cause. |
| `DGN-37: a tar header is read back` | `src/shared/tar.test.ts` | Names and sizes, also 9 GiB, come back. A changed byte gives `bad_header`. |

**Acceptance**

```sh
bun test src/controller/diagnostics/fault-report.test.ts src/shared/tar.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A part that cannot be read is never an empty list.
- [ ] `src/shared/tar.ts` is the one place that knows the archive form.

**Out of scope.** Placeholders and the search for secrets (T08). The command (T09).

**Common mistakes.** If `grep -rln ustar src` shows a tar writer of the image build, move its code into `src/shared/tar.ts` and let the two callers use it. Do not keep two writers.

### M6-S4-T08 Remove names and secrets from a fault report

- Size: medium
- Depends on: M6-S4-T07
- Implements: DGN-33, DGN-35
- Read: docs/specs/quality/diagnostics.md sections 4.3 and 4.7
- Files: create `src/controller/diagnostics/placeholders.ts`; create `src/controller/diagnostics/placeholders.test.ts`; change `src/controller/diagnostics/fault-report.ts`; create `src/controller/diagnostics/fault-report-private.test.ts`

**Goal.** A fault report has no secret value and no work of the person, and it has placeholders in the place of names.

**Steps**
1. In `placeholders.ts`, export `makePlaceholders(names: { projects: string[]; workspaces: string[]; hosts: string[]; branches: string[] }): (text: string) => string`. Each name gets `project-<n>`, `workspace-<n>`, `host-<n>` or `branch-<n>`, in the sequence of the lists. The same name gets the same placeholder in all files.
2. Replace the longest names first, and only where the character before and after the name is not a letter, a digit, `_` or `-`. Replace also the form of a name in a JSON text and in an address. Include the SSH targets and the addresses of the origins as names of their host and project.
3. Take the names from the store. If the store is not readable, take them from the fields `workspace`, `host` and `project` of the log entries and from the names in quote marks in their messages, and write into the description: `Some names can be in this report, because the store was not readable.`
4. Export `removeSecrets(text: string, values: Secret[]): string`, which puts `[secret]` in the place of each value. Use the function of DGN-6 if it has this form (`bun run trace DGN-6`). Read the values from the login file and the key file, the server contact file and the settings.
5. `makeFaultReport` gets `names: "placeholders" | "real"` and `secrets: Outcome<Secret[]>`. If the secret values cannot be read, leave out each part with external texts (`log.jsonl` and `explanations.json`) and name them as absent. This is fail closed.
6. Apply `removeSecrets` first and the placeholders second, to each file. Then search the archive for each secret value. If one is found, give `failure("secret_found", ...)` and write no file.
7. Leave out the fields of an explanation that contain terminal output or a task prompt, and write their size in bytes.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `DGN-35: a name is replaced by the same placeholder in each file` | `src/controller/diagnostics/placeholders.test.ts` | A project `lark`, a workspace `lark-fix` and a host `attic` give three placeholders. `larkspur` stays. |
| `DGN-35: the report has no name` | `src/controller/diagnostics/fault-report-private.test.ts` | The unique names of a project, a workspace, a host and a branch are absent from the archive. `workspace-1` is in the log and in the explanations. |
| `DGN-33: the report has no secret and no work of the person` | same | With real names, a login, a key, a git credential, the server token, a sign-in code, a word of a task prompt, of a message, of terminal output and of a file are absent. |
| `DGN-33: unreadable secret values leave out the external texts` | same | An unreadable key file gives an archive without `log.jsonl`, and the description has the cause. |

**Acceptance**

```sh
bun test src/controller/diagnostics/placeholders.test.ts src/controller/diagnostics/fault-report-private.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The mapping of placeholders is not in the archive.
- [ ] The last search examines the bytes that go to the disk.

### M6-S4-T09 Write reports and print logs without a controller

- Size: medium
- Depends on: M6-S4-T08
- Implements: CLI-64, DGN-36
- Read: docs/specs/interfaces/command-line.md table 9 rows `logs` and `report-fault`; docs/specs/quality/diagnostics.md section 4.7
- Files: create `src/cli/commands/report-fault.ts`; change `src/cli/commands/logs.ts`; create `src/controller/diagnostics/read-log-files.ts`; create `src/cli/commands/offline-diagnostics.test.ts`; change the command table of the CLI

**Goal.** A person prints the log and writes a fault report when no controller runs, and nothing leaves the machine.

**Steps**
1. `mindhead report-fault <file> [--names] [--workspace name]` calls `openFaultSources` and `makeFaultReport` of `src/controller/diagnostics/` in its own process. It starts no server and sends no call (API section "Types of the parameters": the fault report has no method).
2. Refuse an existing `<file>` with `The file exists. Next step: give a different name.` Write `<file>.part` with the mode `0600`, then rename it. Print the full path, the list of the parts with each absent one, and `Mindhead sent this file to no one. Read it before you send it.` (DGN-36).
3. `--workspace` selects the entries and the explanations of one workspace. Find it in the store by the rules of CLI-1. `--names` keeps the real names.
4. In `read-log-files.ts`, export `readLogFiles(stateDir: string, select: { workspaceId?: string; hostId?: string; request?: string; since?: number; limit: number }): Outcome<{ entries: LogEntry[]; badLines: number }>`. It reads all log files in the sequence of their time, also the files with the logs of the supervisors, and gives the newest `limit` entries (default 200).
5. `mindhead logs` uses `log.read` if a server answers. If no controller has the store, it uses `readLogFiles` and starts no server. A line that is not JSON is counted and not printed as an entry. Print entries of a supervisor as text from outside with the workspace as the source (DGN-12).
6. Without a controller, `logs --level` gives the error `No controller runs. Next step: start Mindhead with "mindhead serve", then set the level.` with the code 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-64: logs prints the entries without a controller` | `src/cli/commands/offline-diagnostics.test.ts` | A state directory has log files and no server runs. `mindhead logs --request <id>` prints only the entries of this request. No process listens on the server port after it. |
| `CLI-64: logs and report-fault work with a controller too` | same | With a real server, the two commands give the same entries as without one. |
| `CLI-64 DGN-38: report-fault works with a damaged store` | same | The file is there, `description.txt` names the absent parts, and the exit code is 0. |
| `DGN-36: the command writes to the given path and connects to nothing` | same | The printed path has the archive with the mode `0600`. `/proc/<pid>/net/tcp` of the process, read each 10 ms during the run, has no connection of the process to an address that is not loopback. An existing file is not changed. |

**Acceptance**

```sh
bun test src/cli/commands/offline-diagnostics.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The two commands have no import of `src/server/`.
- [ ] The report command makes no Mindhead directory if none is there.

**Out of scope.** `backup` without a controller, the third command of CLI-64 (M6-S5).

### M6-S4-T10 Remove old objects with prune

- Size: medium
- Depends on: M6-S4-T02
- Implements: CLI-40
- Read: docs/specs/interfaces/command-line.md table 1 row `prune`; docs/specs/hosts/images.md requirements IMG-34 to IMG-38
- Files: create `src/cli/commands/prune.ts`; create `src/cli/commands/prune.test.ts`; change the file that connects the catalog methods to the controller; change the command table of the CLI; create `tests/e2e/prune.test.ts`

**Goal.** A person removes the old images and left objects of Mindhead on a host, and sees what went away and what stayed.

**Steps**
1. Connect `host.prune` to the removal of unused images (`bun run trace IMG-34`). It returns `removed: string[]` and `failed: { name, cause }[]`. Add the objects of an incomplete deep examination that the controller has in its store list.
2. `mindhead prune [host]` first shows the names that it will remove, from `effect.get` with the method `host.prune`, and asks for `yes` (CLI-47). Without a host, it does this for each host that is `online` and prints one line for each other host.
3. Print one line for each removed object and one for each failure with its cause. End with 0 if nothing failed, with 1 for a failure, and with 2 for a host without an answer.
4. If there is nothing to remove, print `No old objects on <host>.` and end with 0. A list that could not be read is `not known` and not this text.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-40: prune shows the objects and asks first` | `src/cli/commands/prune.test.ts` | The names come before the question. The answer `no` sends no `host.prune`. A failure of one image is printed with its cause, and the code is 1. |
| `CLI-40: a list that is not known is not empty` | same | A host without an answer prints `not known` and gives the code 2. |
| `CLI-40: only the unused old image goes away` | `tests/e2e/prune.test.ts` | The host has an old image without a workspace, an old image of a stopped workspace, and an image of a different program. After `mindhead prune <host>` with `yes`, only the first one is absent. |

**Acceptance**

```sh
bun test src/cli/commands/prune.test.ts
bun test tests/e2e/prune.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] No engine command of `prune` has a force option.
- [ ] The command never names an object without the label `mindhead.managed` or `mindhead.image`.

**Common mistakes.** Do not call the prune command of the engine. It removes objects of other programs.

### M6-S4-T11 Make the machine identifier

- Size: medium
- Depends on: none
- Implements: none
- Read: docs/specs/product/installation.md section 4.7; docs/specs/controller/store.md requirements STO-44 to STO-47 and STO-56
- Files: create `src/controller/installation/machine-id.ts`; create `src/controller/installation/machine-id.test.ts`; change the file that reads and writes the controller identity file; change the start sequence of the controller

**Goal.** The machine identifier is the same after each start on one machine, and different after a copy of the directories to a second machine.

**Steps**
1. In `machine-id.ts`, export `readMachineValue(path = "/etc/machine-id"): Promise<Outcome<Secret, "no_machine_value">>`. Remove the line end. The value must be 32 hexadecimal digits. An absent file, a file that cannot be read, an empty file and each other text give `failure`.
2. Export `machineIdentifier(deps: { stateDir: string; ids: IdSource; readValue: () => Promise<Outcome<Secret, "no_machine_value">> }): Promise<Outcome<string, "no_machine_value" | "random_not_usable">>`.
3. The random value has 128 bits from the `IdSource`, as 32 hexadecimal digits, in the file `machine-random` of the state directory. If the file is absent, write it with a temporary name, the mode `0600`, a sync and a rename. If it is there and has a different form, give `random_not_usable` and do not replace it.
4. The identifier is the SHA-256, as 64 hexadecimal digits, of the machine value (32 characters) and then the random value (32 characters), with `Bun.CryptoHasher`.
5. Use it in the controller identity file as the machine (`bun run trace STO-46` shows the code). No release has a different form of this value, thus write no conversion.
6. Calculate it in the start sequence after the exclusive write access to the store and before the first connection to a host. A failure ends the start with the code 1 and `Mindhead cannot read the machine value in /etc/machine-id. Next step: give this machine a value, for example with "systemd-machine-id-setup".` There is no other source and no default value.
7. Never store, print, log or send the machine value. The log can have the identifier.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `STO-46: the same machine gives the same identifier` | `src/controller/installation/machine-id.test.ts` | Two calls with one state directory and one machine value give the same 64 digits. The file `machine-random` has the mode `0600`. |
| `STO-46: a copied state directory on a different machine gives a different identifier` | same | The test copies the state directory and gives a second machine value. The identifiers differ, and the start of a controller from the copy stops with the message of STO-56 before a connection to a host. |
| `STO-46: an unreadable machine value stops the start` | same | An absent, an unreadable, an empty and a short file each give `no_machine_value`. The start ends with 1 and the cause, `fake-engine` got no command, and no file `machine-random` is there. |
| `STO-46: the machine value is not in a file or a message` | same | After a start, the value is absent from each file of the Mindhead directories, the output and the log. |

**Acceptance**

```sh
bun test src/controller/installation/machine-id.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `/etc/machine-id` is named in `machine-id.ts` only, except for the message.
- [ ] No environment variable or option replaces the machine value.

**Common mistakes.** Tests give `readValue` or a path. Do not add a default for a container without a machine value.

### M6-S4-T12 Read a backup archive safely

- Size: medium
- Depends on: M6-S4-T07
- Implements: none
- Read: docs/specs/product/installation.md requirements INS-26 and INS-30
- Files: create `src/controller/installation/backup-archive.ts`; create `src/controller/installation/backup-archive.test.ts`

**Goal.** One module writes backup archives, and its reader refuses each member that could write outside its place or that the description does not name.

**Steps**
1. Use `tarHeader` and `parseTarHeader` of `src/shared/tar.ts`. `parseTarHeader(block)` gives `{ name, size, type }`, or `found: false` for an empty block.
2. Export the zod schema `BackupDescription`: `form: 1`, `productVersion`, `schemaVersion`, `at`, `machineId`, `controllerId`, `parts: { name, size, sha256 }[]`, `lfsOf: Record<string, string[]>` and `absentLfs: string[]`.
3. Export `writeBackupArchive(path: string, about: Omit<BackupDescription, "parts">, parts: { name: string; source: string }[]): Promise<Outcome<BackupDescription, "write_failed" | "too_large">>`. Calculate each size and checksum, write `description.json` as the first member, then the parts. Copy in pieces of 1 MiB.
4. Export `readBackupArchive(path: string): Promise<Outcome<{ description: BackupDescription; members: { name: string; offset: number; size: number }[] }, "not_a_backup" | "member_refused" | "part_damaged">>`. It writes no file. Its result is a success only after all checks of all members.
5. Refuse with `member_refused`, with the escaped name and the reason: a name that is empty, starts with `/`, or has a part `..`, a part `.`, an empty part, a backslash or a control character; a type other than `0`, thus each link, device, directory and extended header; a name that comes twice; and a name that is not in `parts` of the description.
6. The limits are `DESCRIPTION_LIMIT_BYTES = 16777216` and `MEMBER_LIMIT_BYTES = 68719476736`. Examine the size in the header before a read of the contents. The writer gives `too_large` for the same limits.
7. Then compare the size and the SHA-256 of each member with the description. A difference, a file that ends too early and a part of the description without a member give `part_damaged` with the name. A first member that is not a correct `description.json` gives `not_a_backup`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-30: a member with an absolute path is refused` | `src/controller/installation/backup-archive.test.ts` | `/etc/x`, also when the description names it, gives `member_refused`. |
| `INS-30: a member with a parent part is refused` | same | `config/../../x` and `..` give `member_refused`, also when the description names them. |
| `INS-30: a link and a device are refused` | same | The types `1`, `2`, `3`, `4`, `5`, `6` and `x` each give `member_refused`, also with a permitted name. |
| `INS-30: a member above the size limit is refused` | same | A header with 68719476737 bytes and a description header with 16777217 bytes are refused, without a read of the contents. |
| `INS-30: a member that the description does not name is refused` | same | An additional member at the end and a second member with a known name give `member_refused`. |
| `INS-26 INS-30: an archive comes back and one changed byte is found` | same | The members and the description are equal after a write and a read, and `tar -tf` gives the same names. One changed byte of each part gives `part_damaged` with its name. |

**Acceptance**

```sh
bun test src/controller/installation/backup-archive.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The reader creates no file and no directory.
- [ ] The tests make bad archives with `tarHeader` and a changed type byte, not with a program.

### M6-S4-T13 Replace the server token and add the demonstration

- Size: medium
- Depends on: M6-S4-T04, M6-S4-T06, M6-S4-T09, M6-S4-T10
- Implements: CLI-65
- Read: docs/specs/interfaces/command-line.md table 9 row `token replace`; docs/specs/interfaces/server-interface.md row `token.replace`; docs/build/conventions.md section 8
- Files: create `src/cli/commands/token.ts`; create `src/server/replace-token.ts`; create `src/server/replace-token.test.ts`; change the file that connects the catalog methods to the server; create `tests/browser/token-replace.test.ts`; create `scripts/dev/demo-m6-s4.ts`

**Goal.** A person replaces the server token, each old client loses its access, and one script shows the deliveries of the sprint.

**Steps**
1. In `replace-token.ts`, export `replaceToken(deps: { ids: IdSource; writeContactFile(token: Secret): Promise<Outcome<true>>; setToken(token: Secret): void; closeConnections(): void; forgetCodes(): void }): Promise<Outcome<Secret, "file_not_writable">>`. Make the token with the present function (`bun run trace API-34`).
2. Write the server contact file with a rename first. If this fails, keep the old token and give the failure. Then set the new token, forget each open sign-in code, answer the caller, and close each state and terminal WebSocket.
3. Connect the method `token.replace`. It returns the new token to this caller only. Log the event without a value.
4. `mindhead token replace` asks for `yes` with the text `Each open window must sign in again.`, calls the method, gets a new sign-in code with the new token, and prints a new sign-in link. It does not print the token.
5. Create `scripts/dev/demo-m6-s4.ts` with one host and one workspace of the scripted harness. Step 1 prints `mindhead doctor`. Step 2 prints `mindhead doctor <host> --deep` with seven steps. Step 3 prints `mindhead doctor <workspace>`. Step 4 ends the controller, runs `mindhead report-fault` and prints the file list of the archive. Step 5 runs `mindhead token replace` and prints the status 401 for the old token.
6. The script prints `STEP <n> OK: <text>` after each step and `M6-S4 DEMO PASSED` as its last line, and removes its objects.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `CLI-65: the old token has no access after the change` | `src/server/replace-token.test.ts` | A call with the old token gets 401. The open state connection closed. The server contact file has the new token and the mode `0600`. |
| `CLI-65: a contact file that cannot be written keeps the old token` | same | `writeContactFile` gives `failure`. The method fails, and the old token still works. |
| `CLI-65: an old sign-in code gives no access` | same | A code that was made before the change is refused. |
| `CLI-65: the window shows the sign-in screen and the new link works` | `tests/browser/token-replace.test.ts` | A window is open. After `mindhead token replace`, it shows the sign-in screen. The printed link opens the window again. |

**Acceptance**

```sh
bun test src/server/replace-token.test.ts
bun test tests/browser/token-replace.test.ts
bun scripts/dev/demo-m6-s4.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; five lines `STEP <n> OK` and `M6-S4 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The token is not in the output of the command and not in the log.
- [ ] At no moment does the server accept an empty token.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| CLI-63 | The commands `recover` and `downgrade` do not exist before M6-S5. Each one refuses to start if a controller has the store, before it writes a file. | M6-S5 |
| CLI-64 | The command `backup` works without a controller and with one. `logs` and `report-fault` are complete in this sprint. | M6-S5 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| DGN-33 | A person reads each file of one fault report of a real installation before the first release. The test searches only for known values and words. |

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/token-replace.test.ts
bun run trace M6-S4
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun run build
bun scripts/dev/demo-m6-s4.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 1 shows nine checks. Step 2 shows seven steps with `ok`. Step 4 shows eight file names. Step 5 shows a new sign-in link and 401 for the old token. The last line is `M6-S4 DEMO PASSED`.
