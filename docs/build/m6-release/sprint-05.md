# M6-S5 Installation, upgrade and backup

Milestone: M6 release
Sprint: M6-S5
Depends on: M6-S4
Requirements: INS 1-6, 14-18, 20, 22-35, 43-57, 60-63; CLI 63
Specifications: docs/specs/interfaces/command-line.md, docs/specs/product/installation.md
Tasks: 15
New dependencies: age-encryption 0.4.0 (the age file format with a passphrase for the credentials in a backup; the runtime has no function for this format, and Mindhead has no cryptography of its own)

## Goal

A person installs Mindhead as one program file, upgrades it without an effect on the workspaces that run, and goes back to the release before.
A person makes a backup, recovers it on the same or on a second machine, and removes Mindhead with a list of each effect.

## Prerequisites

```sh
bun run check
bun run build
bun run trace STO-14
bun run trace STO-44
bun run trace SNP-24
grep -cE '^[0-9a-f]{32}$' /etc/machine-id
podman info --format '{{.Host.Security.Rootless}}'
```

Expected: exit code 0 for the first two; at least one test for each of the three requirements (the store copy of M0-S2, the controller identity file of M2-S9, the removal of M3-S12); `1`; `true`.

## Deliveries

- D1: A person gets one program file, examines its integrity and starts it (M6-S5-T01). The checksum file and its signature come with the release workflow of M6-S9.
- D2: An upgrade makes a store copy, migrates, and keeps workspaces that run (M6-S5-T02, M6-S5-T03, M6-S5-T04, M6-S5-T05, M6-S5-T06).
- D3: A backup and its recovery, also on a second machine, obey INS-14, INS-24 to INS-35 and INS-52 to INS-57 (M6-S5-T07 to M6-S5-T12).
- D4: The uninstallation removes what INS-43 to INS-50 and INS-60 to INS-63 give, and nothing else (M6-S5-T13, M6-S5-T14, M6-S5-T15).

## Tasks

### M6-S5-T01 Start Mindhead from one file or from its source

- Size: medium
- Depends on: none
- Implements: INS-1, INS-2, INS-3, INS-4, INS-5, INS-6
- Read: docs/specs/product/installation.md section 4.1
- Files: change `scripts/build.ts`; create `scripts/platforms.ts`; change `package.json` (scripts `start` and `build:release`); create `scripts/program-file.test.ts`; create `scripts/source-distribution.test.ts`; create `tests/e2e/program-file.test.ts`

**Goal.** The program file starts on a machine without a language runtime, and the source starts after one install command.

**Steps**
1. In `platforms.ts`, export `PLATFORMS: { name: string; target: string; level: "supported" | "experimental" }[]` with `linux-x64` (`supported`), `linux-arm64`, `darwin-x64` and `darwin-arm64` (`experimental`). `target` is the value for `bun build --compile --target`, for example `bun-linux-x64`.
2. Give `build.ts` the option `--release [platform]`. It writes `dist/release/mindhead-<version>-<name>` for each platform, or for the named one, and the file `SHA256SUMS` with one line `<checksum>  <file name>` for each file. Without the option, it makes only `dist/mindhead` as before.
3. Add the scripts `"start": "bun src/cli/main.ts"` and `"build:release": "bun scripts/build.ts --release"`. `bun install --frozen-lockfile` and `bun run start` are the two commands of INS-4.
4. In `program-file.test.ts`, copy only `dist/mindhead` to a new directory. Start it with `env -i`, a `PATH` that has links to `git` and `ssh` only, a new `HOME`, and the present user, who is not `root`.
5. In `source-distribution.test.ts`, make a package in a temporary directory with one dependency from `registry-server` (`src/testing/`), an own `BUN_INSTALL_CACHE_DIR` and a lockfile. Then change one byte of the package in the server, delete `node_modules` and the cache, and install with `--frozen-lockfile`.
6. In the end-to-end test, start the copied file in a directory without the source tree. Read the image names that it calculates, and start a workspace.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-2 INS-6: the program file starts without a runtime` | `scripts/program-file.test.ts` | `serve` answers `/health` and gives the window. No other file is in the directory of the program file, and `bun` is not in `PATH`. |
| `INS-1: each supported platform has a program file` | same | `--release linux-x64` makes the file and its line in `SHA256SUMS`, and `sha256sum -c` passes. Each platform with `supported` is in `PLATFORMS`. |
| `INS-5: each package has an exact version and an integrity value` | `scripts/source-distribution.test.ts` | Each version in `package.json` is exact, and each package of `bun.lock` has a value that starts with `sha512-`. |
| `INS-5: a changed package stops the installation` | same | The install command ends with a code that is not 0 and names the package. |
| `INS-4 INS-6: the source starts after one install command` | same | A copy of the files that git knows, after `bun install --frozen-lockfile`, starts with `bun run start --version` and `bun run start serve`. |
| `INS-3: the images and the supervisor come from the program file` | `tests/e2e/program-file.test.ts` | The image names are those of the source tree. The supervisor report of `hello` has the product version of the file. The file starts a workspace. |

**Acceptance**

```sh
bun test scripts/program-file.test.ts scripts/source-distribution.test.ts
bun test tests/e2e/program-file.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The command is `mindhead` in the two forms, with the same behavior.
- [ ] No test makes a program file for a platform other than that of the machine.

**Out of scope.** The release workflow, the signature and the license notice (M6-S9).

**Common mistakes.** `bun build --compile --target` for a different platform downloads a runtime. Do this only in the release workflow.

### M6-S5-T02 Accept or refuse older directories

- Size: medium
- Depends on: M6-S5-T01
- Implements: INS-15, INS-51
- Read: docs/specs/product/installation.md sections 4.4 and 4.5
- Files: create `src/controller/installation/releases.ts`; create `src/controller/installation/releases.test.ts`; create `scripts/make-release-fixture.ts`; create `src/testing/fixtures/releases/0.1.0/` with the files that the script makes; change the start sequence of the controller

**Goal.** The controller starts with the directories of each release that it can upgrade, and stops without a change for an older one.

**Steps**
1. In `releases.ts`, export `type SchemaRelease = { schema: number; first: string; last: string }` and the constant `SCHEMA_RELEASES: SchemaRelease[]`. It has one row for each schema version, with the first and the last release that has it. For now it has one row for the present schema version and the present product version.
2. Export the pure function `upgradePath(storeSchema: number, version: string, releases: SchemaRelease[]): Outcome<true, "too_old" | "newer">`. It is `success` if the newest release of the schema has the main version of `version` or the one before it.
3. `too_old` has the message `These directories come from release <last>. Mindhead <version> cannot upgrade them directly. Next step: install release <between>, start it one time, then install <version>.` `<between>` is the newest release of the oldest main version that can read the schema.
4. Read the schema version with a read-only connection before the store opens for writing, and before each other file is read. For `too_old`, print the message, end with the code 1 and change no file. For `newer`, keep the present message of STO-18.
5. `make-release-fixture.ts` starts `dist/mindhead` with a temporary `MINDHEAD_HOME`, makes one host, one project from a local repository, one workspace record with `fake-engine`, one setting and one task, ends the controller and copies the directories to `src/testing/fixtures/releases/<version>/`. It replaces the machine and the path in the controller identity file with the words `MACHINE` and `STATE`, and leaves out the file `machine-random`.
6. The test copies each fixture to a temporary directory, calls `machineIdentifier` of `src/controller/installation/machine-id.ts` for it, puts this value and the present path into the identity file, and starts the controller. A new release adds one fixture and changes no older one.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-15: the directories of each earlier release start` | `src/controller/installation/releases.test.ts` | For each directory below `fixtures/releases/`, the host, the project, the workspace, the setting and the task are there after the start. |
| `INS-51: a release that is two main versions older is refused` | same | With a table that has the main versions 1, 2 and 3, the version 3.1.0 accepts schemas of 2 and 3. For a schema of 1, the message names a release of the main version 2. |
| `INS-51: the refusal changes no file` | same | The hash and the change time of each file are equal after the refused start, and no store copy is there. |

**Acceptance**

```sh
bun test src/controller/installation/releases.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] `releases.ts` is the one list of schema versions and releases.
- [ ] The script for the fixture is not in the product build.

**Common mistakes.** An empty state directory is a first start and not an old release.

### M6-S5-T03 Keep running workspaces through an upgrade

- Size: medium
- Depends on: M6-S5-T02
- Implements: INS-16, INS-17
- Read: docs/specs/product/installation.md section 4.5; docs/specs/hosts/transport.md requirements TRN-30, TRN-64 and TRN-65
- Files: change `scripts/build.ts`; change `src/shared/version.ts`; create `src/controller/installation/upgrade.test.ts`; create `tests/e2e/upgrade.test.ts`; change the file that makes the workspace object of the state; change `src/cli/commands/status.ts`

**Goal.** A new program file continues with the workspaces that run, and the clients name each workspace that needs a restart.

**Steps**
1. Give `build.ts` the option `--product-version <version> --outfile <path>`. It passes `--define process.env.MINDHEAD_BUILD_VERSION='"<version>"'` to `bun build`. Without the option, it passes the version of `package.json`. `PRODUCT_VERSION` in `version.ts` is the defined value, and the version of `package.json` when the source runs.
2. After a refusal for the protocol version, set the field `cause` of the workspace object to `Needs a restart. The supervisor of this workspace is from an older release. Next step: mindhead restart <name>`. The stored state stays `running` (INS-17). If `bun run trace TRN-65` shows that the field has such a text already, keep one text.
3. `mindhead status` and `mindhead ls` print this cause for such a workspace. The window shows the field `cause` of each workspace already, thus it needs no change here.
4. Do not call a stop, a start or a removal in the path of a refused supervisor. The controller waits for a command of the person.
5. In the end-to-end test, build a second file with the version `0.1.99`. Start three workspaces with the scripted harness, one with the prompt `$ sleep 60`. End the controller of the first file and start the second one with the same `MINDHEAD_HOME`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-17: a supervisor of the release before works and an older one needs a restart` | `src/controller/installation/upgrade.test.ts` | The test supervisor answers `hello` with the protocol version before the present one: the workspace works. With an older one, the state has the cause with `Needs a restart`. The recorded engine commands have no stop, start or remove. |
| `INS-17: the command line shows the restart` | same | `status` and `ls` print `Needs a restart` and the command for the second workspace only. |
| `INS-16: each container and agent stays through the upgrade` | `tests/e2e/upgrade.test.ts` | The container identifiers, their start times and the process identifiers of the agents are the same. The prompt with `sleep 60` ends with its marker, and a later prompt gets its answer. |

**Acceptance**

```sh
bun test src/controller/installation/upgrade.test.ts
bun test tests/e2e/upgrade.test.ts
bun run check
```

Expected: `2 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] The version of a program file does not come from the environment at run time.
- [ ] No code compares product versions to decide about a link. Only the protocol version decides.

### M6-S5-T04 Tell about versions and migrations

- Size: medium
- Depends on: M6-S5-T03
- Implements: INS-18, INS-22
- Read: docs/specs/product/installation.md section 4.4
- Files: create `src/cli/server-version.ts`; create `src/cli/server-version.test.ts`; change the function of `src/cli/` that finds or starts the server; change the start sequence of the controller; change `src/cli/commands/serve.ts`

**Goal.** A person learns that an old server still runs, and that a migration is in progress.

**Steps**
1. In `server-version.ts`, export `versionNotice(cli: string, server: string): string | undefined`. For different versions it gives: `This command is Mindhead <cli>. The server is Mindhead <server>. Next step: end the old server, then run "mindhead serve".`
2. Take the version of the server from its answer to `/api/hello`. Print the notice one time on standard error before the result of the command. If the two have a common API version, do the command. If not, print the notice and the error `version-not-supported` and end with 1.
3. Add the process number of the server to the text if the server contact file has it: `end the process <n>`.
4. Give the start sequence the parameter `onMigration(from: number, to: number): void`. Call it before the store copy. In `serve`, it writes the line `MINDHEAD-MIGRATION <from> <to>` to standard error and the text `Mindhead updates its store from schema <from> to <to>. This can take some minutes. Do not end it.`
5. A command that starts the server (CLI-8) reads the standard error of that process until the server answers. When it sees the line, it prints the text (INS-22) and waits without a time limit for the end of the migration. Print the marker line itself only from `serve` to a process and not to a terminal.
6. If the migration fails, print the message of STO-16 with the location of the store copy and end with 1.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-18: two versions give a notice with the next step` | `src/cli/server-version.test.ts` | A server of the test answers `/api/hello` with version 0.0.9. `mindhead ls` prints the two versions and the command on standard error, and the result on standard output. |
| `INS-18: equal versions give no notice` | same | Standard error is empty. |
| `INS-22: a slow migration is told before it ends` | same | A migration of the test waits for a file that the test makes. The command prints the text before that file exists. After it, the command gives its result. |
| `INS-22: a failed migration names the store copy` | same | The command prints the cause and the path and ends with 1. |

**Acceptance**

```sh
bun test src/cli/server-version.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The notice is on standard error, so that a script gets the correct standard output.
- [ ] The CLI never ends a server by itself.

### M6-S5-T05 Keep a settings file that has an error

- Size: medium
- Depends on: none
- Implements: INS-20
- Read: docs/specs/controller/projects.md requirements PRJ-22 to PRJ-28; docs/specs/interfaces/data-model.md table 9
- Files: create `src/shared/json-position.ts`; create `src/shared/json-position.test.ts`; change the functions that read and write the settings files; create `src/controller/installation/settings-error.test.ts`

**Goal.** The controller never replaces a settings file that it cannot read, and tells the person where the error is.

**Steps**
1. `JSON.parse` of the runtime gives no position. In `json-position.ts`, export the pure function `findJsonError(text: string): Found<{ line: number; column: number; what: string }>`. It is a small reader of JSON with a depth limit of 100 levels, and gives the first character that JSON does not permit. The line and the column start at 1.
2. `what` is one of: `a value is absent`, `a comma is absent`, `a name must be in double quotes`, `a text has no end`, `this character is not permitted here`, `the text ends too early`.
3. Find the functions that read and write the global settings file, the harness definitions file, the login file and the key file (`bun run trace PRJ-28` and `bun run trace LGN-1` show two of them). For a syntax error, add `<path>, line <n>, column <n>: <what>` to the cause. For a value that is not correct, add the line and the column of its name.
4. Before each write of one of these files, read the present file again. If it cannot be read or has an error, do not write: give the failure `settings-not-valid` with the position. An absent file is not an error.
5. Do not print the line of the login file or the key file. It can contain a secret.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-20: the position of an error is found` | `src/shared/json-position.test.ts` | A table of ten texts with an absent comma, an absent quote, an early end and a comma at the end gives the line, the column and the words. For 200 generated correct texts, the result is `found: false`, the same as `JSON.parse`. |
| `INS-20: a settings file with an error is not written` | `src/controller/installation/settings-error.test.ts` | For each of the four files with a syntax error, a change of a value fails with the path, the line and the column. The bytes of the file are equal after it. |
| `INS-20: a secret is not in the message` | same | The error line of the key file has a known value. The message and the log do not contain it. |

**Acceptance**

```sh
bun test src/shared/json-position.test.ts src/controller/installation/settings-error.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] Each write of a settings file goes through the check of step 4.
- [ ] A file that a person corrects is used without a new start (PRJ-24).

### M6-S5-T06 Go back to the store before a migration

- Size: medium
- Depends on: M6-S5-T02
- Implements: INS-23
- Read: docs/specs/product/installation.md section 4.5, the last two paragraphs
- Files: create `src/cli/commands/downgrade.ts`; create `src/controller/installation/downgrade.ts`; create `src/controller/installation/downgrade.test.ts`; change the command table of the CLI

**Goal.** `mindhead downgrade` puts the newest store copy in the place of the store, so that the old release starts again.

**Steps**
1. In `downgrade.ts` of the controller, export `downgradeStore(dirs: MindheadDirectories, clock: Clock): Promise<Outcome<{ schema: number; copy: string; kept: string }, "controller_runs" | "no_copy" | "copy_not_readable" | "write_failed">>`.
2. First get the exclusive write access of the store (STO-25). If a process has it, give `controller_runs` with its process number and write no file (CLI-63).
3. Take the newest store copy of STO-14 (`bun run trace STO-14` shows the names). Open it read-only, read its schema version and run `PRAGMA integrity_check`. A damaged copy gives `copy_not_readable`, and the store stays.
4. Copy the store copy to `<store>.new` and sync it to the disk. Rename the present store, with its `-wal` and `-shm` files, to `<store>.before-downgrade-<time>`. Rename `<store>.new` to the store. If the last rename fails, rename the present store back.
5. The command shows the time of the copy, the two schema versions and `Records from after this time are not in the store. Workspaces from after this time are found again on their hosts.` It asks for `yes` (CLI-47). After it, it prints the path of the kept store and `Next step: start the earlier release of Mindhead.`
6. The command uses no server and starts none. Register it in the command table of the CLI.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-23: the store has the records from before the migration` | `src/controller/installation/downgrade.test.ts` | A store of schema 1 migrates to a schema 2 of the test and gets one more record. After `downgradeStore`, the schema is 1 and the added record is absent. The kept file has it. |
| `CLI-63 INS-23: a running controller stops the downgrade` | same | A second process has the store. The command names its process number and ends with 1. The hash of each file in the state directory is equal. |
| `INS-23: a damaged or absent copy leaves the store` | same | The results are `copy_not_readable` and `no_copy`, and the store opens with all records. |

**Acceptance**

```sh
bun test src/controller/installation/downgrade.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The present store is never deleted.
- [ ] The write access is held until the last rename.

**Out of scope.** The test with two real releases runs in the exit demonstration of M6 (M6-S9).

### M6-S5-T07 Write a backup file

- Size: medium
- Depends on: none
- Implements: INS-24, INS-25, INS-26, INS-29
- Read: docs/specs/product/installation.md section 4.6 with table 2; docs/specs/interfaces/server-interface.md row `backup.create`
- Files: create `src/controller/installation/backup.ts`; create `src/controller/installation/backup.test.ts`; create `src/cli/commands/backup.ts`; change the file that connects the catalog methods to the controller; change the command table of the CLI

**Goal.** `mindhead backup <file>` writes one file with the store, the settings files and a description, with or without a controller that runs.

**Steps**
1. Use `writeBackupArchive(path, about, parts: { name; source }[])` of `src/controller/installation/backup-archive.ts`. It calculates the sizes and the checksums, writes `description.json` as the first member, and gives `too_large` for a part above 64 GiB.
2. In `backup.ts`, export `createBackup(dirs: MindheadDirectories, store: StoreForBackup, options: { path: string; passphrase?: Secret; move: boolean; machineId: string }): Promise<Outcome<{ path: string; bytes: number; parts: string[]; left: { workspaceId: string; hostId: string }[] }, BackupFailure>>`. For now, `passphrase` and `move: true` give `failure("not_available", ...)`.
3. Copy the store with `VACUUM INTO '<temporary file>'`, which is one consistent read (INS-25). Run it in the thread or process that does the writes of the store, so that the 10 milliseconds of STO-28 hold (`bun run trace STO-28`).
4. The parts are `description.json`, `store.db`, `config/<name>` for the global settings file and the harness definitions file, and later `mirrors/`, `lfs/` and `credentials.age`. Leave out the logs, the store copies, the server contact file, the login file and the key file.
5. Give `about` with the values of INS-26: `form: 1`, `productVersion`, `schemaVersion`, `at`, `machineId`, `controllerId`, and for now an empty `lfsOf` and `absentLfs`. The machine identifier comes from `machineIdentifier` of `src/controller/installation/machine-id.ts`. Never put the machine value of the system into the file. Leave out the file `machine-random`.
6. Refuse an existing path. Write `<path>.part` with the mode `0600`, sync it, and rename it. Delete the temporary files in each case.
7. The command calls `backup.create` if a server answers. If no controller has the store, it gets the write access and calls `createBackup` in its own process (CLI-64). If a controller has the store and does not answer, it gives an error and writes nothing.
8. The command prints the path, the size, the parts and `The volumes of the workspaces are not in this file. They are on their hosts: <names of the workspaces with their hosts>.` (INS-29).

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-24 INS-26: the file has the parts and a description with their checksums` | `src/controller/installation/backup.test.ts` | The program `tar -tf` lists the parts. The five values are in the description. The calculated SHA-256 of each part agrees. No login, key, log or store copy is in the file. |
| `INS-25: 20 backups during writes have only complete changes` | same | A second process writes pairs of records in transactions without a pause. Each of the 20 stores opens, passes `integrity_check` and has the two records of each pair. |
| `CLI-64 INS-29: the command works with and without a controller` | same | The two runs give a file with the same parts, and the text about the volumes with the name of a `running` workspace. |
| `INS-24: a failed write leaves no file` | same | A directory without write permission gives `failure`, and no `.part` file stays. An existing file is not changed. |

**Acceptance**

```sh
bun test src/controller/installation/backup.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The store of the backup is made with one SQL read.
- [ ] The backup file has the mode `0600`.

**Out of scope.** The mirrors (T08), the credentials (T09), the machine move (T11).

### M6-S5-T08 Put the saved work into the backup

- Size: medium
- Depends on: M6-S5-T07
- Implements: INS-28
- Read: docs/specs/product/installation.md section 4.6 table 2; docs/specs/workspaces/snapshot.md requirements SNP-25 and SNP-47
- Files: create `src/controller/installation/saved-work.ts`; create `src/controller/installation/saved-work.test.ts`; change `src/controller/installation/backup.ts`

**Goal.** A backup file has all saved work of each mirror, so that git can read it from the backup alone.

**Steps**
1. Export `listSavedWork(mirror: string): Promise<Outcome<{ ref: string; commit: string }[], "git_failed">>`. It runs `git for-each-ref refs/mindhead/` in the mirror, with the clean environment of the git commands of the controller.
2. Export `bundleSavedWork(mirror: string, target: string): Promise<Outcome<{ refs: number }, "git_failed">>`. It runs `git bundle create <target> --glob=refs/mindhead/*` without an excluded commit, thus the bundle has the full history of these references. A mirror without saved work gives `refs: 0` and no file, because git refuses an empty bundle.
3. Examine each new bundle with `git bundle verify` in an empty bare repository. A failure stops the backup: a backup that leaves out saved work is not a success.
4. Export `lfsObjects(mirror: string): Promise<Outcome<string[], "git_failed">>`. List the objects of the references with `git rev-list --objects --glob=refs/mindhead/*`, get their sizes with `git cat-file --batch-check`, and read each blob below 1024 bytes with `git cat-file --batch`. A blob that starts with `version https://git-lfs.github.com/spec/v1` gives its `oid sha256:` value.
5. Add the parts `mirrors/<project identifier>.bundle` and `lfs/<oid>` from the directory of Git LFS data next to the mirror, each `oid` one time. Put the `oid` values of each project into `lfsOf` of the description. If such data is absent there, add its reference to `absentLfs` of the description and tell the person.
6. Do this for each mirror in the data directory, also for a mirror of a removed project (PRJ-59). Hold no lock during it: the references of saved work do not change, and a new one is in the next backup.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-28: git reads two saved works from the backup` | `src/controller/installation/saved-work.test.ts` | A real mirror has two references below `refs/mindhead/` that are not in a branch. After the backup, `git fetch <bundle>` into an empty bare repository gives the two commits, and `git fsck` passes. |
| `INS-28: a mirror of a removed project is there` | same | A mirror without a project record is in the file. |
| `INS-28: Git LFS data of the saved work is there` | same | A saved commit has a pointer file, and its data is in the directory next to the mirror. The part has the data with the SHA-256 of its name. |
| `INS-28: a damaged mirror stops the backup` | same | A deleted object of a saved commit gives a `failure` that names the project, and no backup file is there. |

**Acceptance**

```sh
bun test src/controller/installation/saved-work.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No git command of this file writes to a mirror.
- [ ] The number of saved works is in the output of the command.

### M6-S5-T09 Encrypt credentials in the backup

- Size: medium
- Depends on: M6-S5-T07
- Implements: INS-27, INS-52, INS-53
- Read: docs/specs/product/installation.md section 4.6, the paragraphs about the passphrase
- Files: create `src/controller/installation/credentials-part.ts`; create `src/controller/installation/credentials-part.test.ts`; change `src/controller/installation/backup.ts`; change `src/cli/commands/backup.ts`; create `src/cli/commands/backup.test.ts`; change `package.json` and `bun.lock`

**Goal.** The logins and the keys go into the backup file only on request, and then with encryption by a passphrase of the person.

**Steps**
1. Add the package with `bun add --exact age-encryption@0.4.0`. In `credentials-part.ts`, the one file that imports it, export `sealCredentials(plain: Uint8Array, passphrase: Secret): Promise<Uint8Array>` and `openCredentials(sealed: Uint8Array, passphrase: Secret): Promise<Outcome<Uint8Array, "cannot_open">>`.
2. Seal with `new Encrypter()`, `setPassphrase(text)` and `await encrypt(plain)`. Open with `new Decrypter()`, `addPassphrase(text)` and `await decrypt(sealed)`. The result is a file in the age format with one passphrase recipient. Keep the default work factor of the package, and write no cryptography here.
3. `decrypt` throws one error for an incorrect passphrase and a different one for changed contents. Give `cannot_open` with one text for each of them. The package takes the random values itself, thus no test compares sealed bytes. One seal or open takes about 0.7 seconds: do it outside the 10 milliseconds of STO-28, in a worker of the runtime.
4. The clear contents are a JSON object with the login file, the key file and the credential files of the configuration directory, each with its name and its bytes in Base64. Write it to no temporary file. Only the sealed bytes go to the disk, as `credentials.age`.
5. `backup --credentials` asks for the passphrase two times in the terminal without its characters (CLI-49). Refuse fewer than `PASSPHRASE_MIN = 12 // INS-53` characters and two different texts, and write no file. Without a terminal, end with 1: the passphrase comes from the terminal only.
6. Refuse a value after `--credentials` as an unknown argument, and do not print it. Tell the person: `Without this passphrase, no one can read the logins in this file. Mindhead does not keep it.`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-27: a backup without the option has no credential` | `src/controller/installation/credentials-part.test.ts` | A login and a key have known values. The bytes of the file do not contain them, also not in Base64, and `credentials.age` is absent. |
| `INS-52: a backup with the option has them only in sealed form` | same | The known values are absent from the file and from the temporary directory. `openCredentials` with the passphrase gives them back. |
| `INS-52: a changed part and an incorrect passphrase do not open` | same | A changed byte in the first line, in the recipient line, in the header code and in the last byte each give `cannot_open`. A second passphrase and an empty part give the same. |
| `INS-52: the sealed part is in the age format` | same | The first line is `age-encryption.org/v1`, and the second one starts with `-> scrypt `. There is one recipient line. |
| `INS-53: a short passphrase is refused` | `src/cli/commands/backup.test.ts` | In a pseudo terminal, 11 characters and an empty text give an error, and no file is there. The characters are not in the output. `--credentials abcdefghijklmn` is refused. |

**Acceptance**

```sh
bun test src/controller/installation/credentials-part.test.ts src/cli/commands/backup.test.ts
bun run check
```

Expected: `5 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The passphrase is a `Secret` in each function.
- [ ] The function that opens the part gives the same text for each cause.
- [ ] No file in `src/` for the backup imports `node:crypto` for a key or an encryption. `package.json` has the exact version 0.4.0.

### M6-S5-T10 Recover from a backup file

- Size: medium
- Depends on: M6-S5-T08, M6-S5-T09
- Implements: INS-30, INS-31, INS-32, INS-54
- Read: docs/specs/product/installation.md section 4.6; docs/specs/controller/store.md requirement STO-46
- Files: create `src/controller/installation/recover.ts`; create `src/controller/installation/recover.test.ts`; create `src/controller/installation/keep-copy.ts`; create `src/cli/commands/recover.ts`; create `src/cli/commands/recover.test.ts`; change the command table of the CLI

**Goal.** `mindhead recover <file>` examines the whole file first, keeps a copy of the present data, and then puts the parts into the Mindhead directories.

**Steps**
1. Export `recoverBackup(path: string, dirs: MindheadDirectories, options: { passphrase?: Secret; machineId: string; clock: Clock }): Promise<Outcome<RecoverReport, "controller_runs" | "not_a_backup" | "member_refused" | "part_damaged" | "schema_newer" | "copy_failed" | "write_failed">>`.
2. First get the write access of the store. If a process has it, give `controller_runs` with its number (INS-31, CLI-63). Then call `readBackupArchive(path)` of `src/controller/installation/backup-archive.ts`. It examines each name, type, size and SHA-256, and gives the description and the members with their offsets. Give its failure to the caller. Write no file before its success (INS-30). The checksum of `credentials.age` is over its encrypted bytes, thus this check needs no passphrase.
3. A schema version above that of the program gives `schema_newer` with the two product versions. Accept only the part names of the known forms, and use `pathInside` of `src/controller/installation/directories.ts` for each target path.
4. In `keep-copy.ts`, export `keepCopy(dirs, time): Promise<Outcome<Found<string[]>, "copy_failed">>`. If a directory has data, copy the configuration and the state directory to `<directory>.before-recover-<time>`, and the data directory with hard links. If a hard link is not possible, copy the bytes. A failed copy stops the recovery (INS-32).
5. Write each part to a temporary name in its directory, sync it, and rename it: the store, the settings files, then the mirrors with `git init --bare` (if the mirror is absent) and `git fetch <bundle> 'refs/mindhead/*:refs/mindhead/*'`, then the Git LFS data by `lfsOf` of the description. Write the controller identity file again with the controller identifier of the store, the present machine identifier and the present state directory. Do not change `machine-random`.
6. For `credentials.age`, call `openCredentials(sealed, passphrase)` of `src/controller/installation/credentials-part.ts` and write the credential files with the mode `0600`. For `cannot_open`, change no credential file, continue, and report `The logins are not recovered. Next step: sign in again with "mindhead login".` (INS-54). Ask for the passphrase one time, and permit an empty answer for no credentials.
7. The command shows the time, the machine and the parts of the backup, asks for `yes`, and prints the paths of the kept copies and `Next step: start Mindhead with "mindhead serve".`

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-30: one changed byte refuses the whole file` | `src/controller/installation/recover.test.ts` | For each part, also for `credentials.age` with the correct passphrase, one changed byte gives `part_damaged` with its name, and the directories are unchanged. |
| `INS-30: a refused member changes no file` | same | An archive with an additional member `../x` gives `member_refused`. The directories and their parent have no new file. |
| `INS-32: the earlier data is kept` | same | Directories with a store, a setting and a mirror get a copy with equal contents. After the recovery, the store has the records of the backup, and git reads the saved work. |
| `INS-54: a sealed part that does not open leaves the rest` | same | All checksums agree. In the first case the passphrase is incorrect. In the second case the sealed part has a changed byte and the description has its new checksum. The store, the settings and the saved work are there, and the present login file has its earlier bytes. |
| `CLI-63 INS-31: a running controller stops the recovery` | `src/cli/commands/recover.test.ts` | The command names the process and ends with 1. The hash of each file is equal. |
| `INS-54: the command tells the person to sign in` | same | The output has the text of step 6, and the exit code is 0. |

**Acceptance**

```sh
bun test src/controller/installation/recover.test.ts src/cli/commands/recover.test.ts
bun run check
```

Expected: `6 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] A failure after the first rename prints the paths of the kept copies.
- [ ] No part name of the file can lead out of the Mindhead directories.

**Common mistakes.** INS-30 and INS-54 are different cases. A checksum that does not agree refuses the whole file. Only a file with correct checksums gets to the decryption.

### M6-S5-T11 Move the control to a different machine

- Size: medium
- Depends on: M6-S5-T10
- Implements: INS-14, INS-34, INS-55, INS-57
- Read: docs/specs/product/installation.md section 4.7; docs/specs/interfaces/data-model.md table 2 row "Machine move"
- Files: create `src/controller/installation/machine-move.ts`; create `src/controller/installation/machine-move.test.ts`; change `src/controller/installation/backup.ts`; change the function of the controller that does a catalog method; change `src/cli/commands/backup.ts`

**Goal.** After a backup for a machine move, the controller on the old machine refuses each change to a workspace, until a person cancels the move.

**Steps**
1. Export `type MoveMark = { machineId: string; at: number; left: string[] }`. `left` has the identifiers of the workspaces on the local host at the time of the mark. Use the record schema of the kind Machine move of `src/shared/records/`, with the field `left` added.
2. In `createBackup` with `move: true`, write the mark to the store in a transaction, and then read the store (INS-55). The mark is thus in the store of the backup file. If the backup fails after it, delete the mark again. If this also fails, tell the person about `backup --cancel-move`.
3. `left` in the result and in the output lists each workspace on the local host, with the text `These workspaces stay on this machine. Publish or pull their work first: <names>.` (INS-34). Show the list and ask for `yes` before the mark is written.
4. Export the pure function `mayChangeWorkspace(mark: Found<MoveMark>, machineId: string): Outcome<true, "moved">`. A mark with the present machine identifier refuses. A different one permits (INS-56).
5. Call it in one place before each catalog method that changes a workspace, a task, a message queue or a host object, and before each automatic start, delivery, move, renewal to a workspace and schedule run. The refusal has the code `not-owner` and the cause `A different machine controls the workspaces since <time>.` with the next step `mindhead backup --cancel-move`. Reads continue.
6. For `move.cancel`, need `confirmed: true`, delete the mark, and connect to the workspaces again. `backup --cancel-move` asks first: `Did a controller start from this backup file on a different machine? If yes, two controllers can give contrary commands.` It goes on only for the typed word `no` (INS-57). Any other answer keeps the mark.
7. `backup --cancel-move` works through the server, or without a controller with the write access of the store.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-55: the mark is in the backup and in the store` | `src/controller/installation/machine-move.test.ts` | The store of the file has the mark with the machine identifier and `left`. A failed write of the file leaves no mark. |
| `INS-14: each change to a workspace is refused after the move` | same | For each catalog method of the class `Host` with a workspace, and for `agent.say` and `queue.add`, the code is `not-owner` with the machine move as the cause. `fake-engine` got no command. `state` still answers. |
| `INS-34: only local workspaces are in the list` | same | Of one workspace on the local host and one on a host with SSH settings, only the first is in `left` and in the output. |
| `INS-57: only the confirmation cancels the move` | same | An empty answer and `yes` keep the mark. After `no`, a stop command is accepted. |

**Acceptance**

```sh
bun test src/controller/installation/machine-move.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] The check is in one function of the controller, not in each method.
- [ ] The mark needs no answer of a host.

**Common mistakes.** The question of step 6 has the safe answer as its default. Do not use the usual `yes` of the other commands.

### M6-S5-T12 Continue after a recovery

- Size: medium
- Depends on: M6-S5-T11
- Implements: INS-33, INS-35, INS-56
- Read: docs/specs/product/installation.md sections 4.6 and 4.7; docs/specs/workspaces/lifecycle.md requirements LFC-30 to LFC-33
- Files: create `src/controller/installation/after-recovery.ts`; create `src/controller/installation/after-recovery.test.ts`; change the reconciliation of `src/controller/lifecycle/`; change the file that makes the workspace object of the state; create `tests/e2e/recover.test.ts`

**Goal.** After a recovery, the controller removes nothing that it does not know, and shows the workspaces of the old machine as not moved.

**Steps**
1. Export the pure function `isNotMoved(mark: Found<MoveMark>, machineId: string, workspace: { id: string; hostIsLocal: boolean }): boolean`. It is `true` if the mark has a different machine identifier, the host is the local host and `left` has the workspace.
2. For such a workspace, the reconciliation does no engine command, changes no stored state and starts no removal. The field `cause` of the workspace object is `Not moved. It is on the machine <short identifier> of the backup.` (INS-35). The command line and the window show this field. Each change to it gives the code `state-not-permitted`, except for the removal of its record after a loss confirmation.
3. A workspace that is new on this machine has a new identifier. Thus it is not in `left` and works as usual, also on the local host.
4. Examine each path that deletes an engine object: the reconciliation, the host cleanup, `prune` and the start. A workspace on a host whose ownership record names this controller, but without a record in the store, goes to the adoption (CMP-30), and no path deletes its objects (INS-33). Write the test first. If a path deletes it, correct that path.
5. A workspace that has a record and no object on a host that answers has the shown state of Lifecycle for absent containers. The removal needs a person.
6. In the end-to-end test, simulate the second machine with a second `MINDHEAD_HOME` and a machine identifier that the test gives to `recoverBackup` and to the start function of the controller. The product has no option for it.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-35: a workspace of the old local host is not moved` | `src/controller/installation/after-recovery.test.ts` | After the recovery with a second machine identifier, the record is there with a cause that starts with `Not moved`. `fake-engine` got no stop, start or remove command. `status` prints `Not moved`. |
| `INS-56: the new machine controls the remote workspace` | same | With the second identifier, `workspace.stop` for the workspace on the remote host is accepted. With the first identifier, it is refused. |
| `INS-33: an object without a record is not removed` | same | The container list has a workspace that the store does not have. After the reconciliation and `prune`, no remove command names it, and the state shows it as adopted. |
| `INS-33: a workspace from after the backup stays` | `tests/e2e/recover.test.ts` | A backup is made, a workspace starts, the controller ends and the backup is recovered. The containers and the volumes are there with the same identifiers, and `mindhead ls` shows the workspace. |

**Acceptance**

```sh
bun test src/controller/installation/after-recovery.test.ts
bun test tests/e2e/recover.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] No test needs a second machine.
- [ ] The words `Not moved` come from the controller, thus each client shows the same text.

### M6-S5-T13 Show what an uninstallation deletes

- Size: medium
- Depends on: M6-S5-T12
- Implements: INS-43, INS-44, INS-45, INS-60
- Read: docs/specs/product/installation.md section 4.8; docs/specs/workspaces/snapshot.md requirements SNP-17 to SNP-24
- Files: create `src/controller/installation/uninstall-plan.ts`; create `src/controller/installation/uninstall-plan.test.ts`; create `src/controller/installation/uninstall-work.ts`; create `src/cli/commands/uninstall.ts`; create `src/cli/commands/uninstall.test.ts`; change the command table of the CLI

**Goal.** `mindhead uninstall` lists each item before it deletes one, and saves the work of each workspace or gets a loss confirmation.

**Steps**
1. The command uses no server. If a controller has the store, it ends with 1, names the process and asks the person to end it. Else it gets the write access and starts the controller functions in its own process, without schedules, deliveries and automatic starts.
2. In `uninstall-plan.ts`, export `makeUninstallPlan(deps): Promise<UninstallPlan>` with `type UninstallPlan = { hosts: { id, name, objects: Outcome<EngineObject[]> }[]; workspaces: { id, name, hostName }[]; directories: { path: string; bytes: number; delete: boolean }[]; savedWorks: number; programFile?: string }`. Objects are the containers, volumes and networks with the label `mindhead.workspace` of a workspace whose ownership record names this controller (STO-31), its repository volumes, and the images with the label `mindhead.image`.
3. Print the plan: each host with each object, each workspace, each directory, and the program file (`process.execPath`, only if it is a compiled program). For a host without an answer, print `not known` and the cause. Then ask for `yes`. Nothing is deleted before this answer (INS-43). Without a terminal, end with 1.
4. Without `--delete-work`, the data directory has `delete: false`, the command asks no question about saved work, and prints at the end `The saved work stays in <path>.` (INS-60).
5. With `--delete-work`, ask a second question: `Type the number of saved works to delete them: <n>`. Only the exact number deletes the data directory. Each other answer keeps it and continues without it (INS-45). `savedWorks` counts the references of `listSavedWork` in `saved-work.ts` for all mirrors.
6. In `uninstall-work.ts`, export `releaseWorkspace(id, confirmLoss): Promise<Outcome<true, "kept">>`. It uses the removal of M3-S12 (`bun run trace SNP-24`): a snapshot into the mirror, then the removal. For a failed or incomplete snapshot, show the losses and ask for this workspace. Without a `yes`, keep all objects of the workspace and continue with the next one (INS-44).
7. An adopted workspace belongs to a different controller. It is not in the plan.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-43: the list comes before the first delete` | `src/controller/installation/uninstall-plan.test.ts` | With two hosts and three workspaces on `fake-engine`, the plan has each object and each directory. The answer `no` leaves the engine without a delete command and each file in its place. |
| `INS-44: a workspace with a loss keeps its volumes` | same | The snapshot has an omitted item. Without a confirmation, the volumes and the containers stay. With it, they go away. |
| `INS-60: the saved work stays without the option` | `src/cli/commands/uninstall.test.ts` | No question has the words `saved work`. Git reads the two saved works after the command, and the output has the path. |
| `INS-45: only the number deletes the saved work` | same | With `--delete-work` and two saved works, the question has the number 2. An empty answer and `yes` keep the mirrors. `2` deletes them. |

**Acceptance**

```sh
bun test src/controller/installation/uninstall-plan.test.ts src/cli/commands/uninstall.test.ts
bun run check
```

Expected: `4 pass`, `0 fail`; exit code 0.

**Done when**
- [ ] No function of this card deletes a file or an engine object except through `releaseWorkspace`.
- [ ] The number of saved works includes the snapshots that this run made.

**Out of scope.** The deletion of the other objects and the directories (T14).

### M6-S5-T14 Delete the objects of this controller only

- Size: medium
- Depends on: M6-S5-T13
- Implements: INS-46, INS-47, INS-48, INS-49, INS-61
- Read: docs/specs/product/installation.md section 4.8
- Files: create `src/controller/installation/uninstall-run.ts`; create `src/controller/installation/uninstall-run.test.ts`; change `src/cli/commands/uninstall.ts`; create `tests/e2e/uninstall.test.ts`

**Goal.** The uninstallation deletes each object of this controller on each host, keeps the objects of other controllers, and lists what stays.

**Steps**
1. Export `runUninstall(plan: UninstallPlan, deps): Promise<UninstallReport>` with `type UninstallReport = { complete: boolean; stayed: { host: string; kind: string; name: string; cause: string }[]; keptImages: { host: string; name: string; owner: string }[]; deleted: string[] }`.
2. Do the hosts in parallel and the objects of a host in the sequence containers, volumes, networks, images. No label has a controller identifier. Thus read the ownership record of the workspace again before its first delete. A different, an absent and an unreadable record all keep the objects (DAT-24). A repository volume goes away only if no container uses it (HST-59).
3. Before an image is removed, read the containers of all owners on the host, also those that do not run. If a container of a different owner uses the image, keep it and add it to `keptImages` (INS-47, INS-61). If this list is not known, keep the image and add it to `stayed`. Use no force option.
4. `failure` or `unknown` of a host or of one removal adds each such object to `stayed`, from the plan or, if the plan did not know the list, one entry for each workspace of the store on that host with the name `the objects with the label mindhead.workspace=<identifier>`.
5. Print for each entry the host, the name, the cause and an engine command that a person can run there, for example `podman volume rm <name>`, with `ssh <target>` before it for a remote host (INS-48). For an unknown list, print the commands that list these objects with `--filter label=mindhead.workspace=<identifier>`.
6. `complete` is `true` only if `stayed` is empty and each workspace was released. If it is `false`, do not print the word `complete`, keep the configuration and the state directory, so that the person can run the command again, and end with 1 (INS-49).
7. `keptImages` does not make the uninstallation incomplete. Print `This image stays, because the controller <identifier> uses it: <name>.` The identifier comes from the ownership record of the workspace of that container, or is `not known`.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-48 INS-49: a host without an answer is not complete` | `src/controller/installation/uninstall-run.test.ts` | One host gives no answer. The other one is clean. The output has the objects of the first one with their commands and no word `complete`. The code is 1, and the store is there. |
| `INS-47: an object of a different controller gets no command` | same | The list has a workspace whose ownership record names a second controller, one without a record and one whose record cannot be read. No delete command names their objects. |
| `INS-47 INS-61: an image in use by a different owner stays` | same | The image is in `keptImages` and in the output, and `complete` is `true`. With an unknown container list, the image is in `stayed`. |
| `INS-46: no object of this controller stays` | `tests/e2e/uninstall.test.ts` | After the uninstallation of a controller with two workspaces, no container, volume or network with the label `mindhead.workspace` of the two workspaces is on the test target. |
| `INS-47 INS-61: the workspace of a second controller stays` | same | A second controller with its own `MINDHEAD_HOME` has a workspace. Its containers, volumes and images have the same identifiers after the uninstallation of the first one, and an agent there still answers. The output lists the images. |

**Acceptance**

```sh
bun test src/controller/installation/uninstall-run.test.ts
bun test tests/e2e/uninstall.test.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `2 pass`, `0 fail` for each test target; exit code 0.

**Done when**
- [ ] Each delete command has an exact name.
- [ ] The end-to-end test never removes objects of a workspace that it did not make.

**Common mistakes.** Do not list images by their names. Two controllers use the same image names, thus only the containers show the use.

### M6-S5-T15 End the uninstallation and add the demonstration

- Size: medium
- Depends on: M6-S5-T14
- Implements: INS-50, INS-62, INS-63
- Read: docs/specs/product/installation.md section 4.8, the last two paragraphs; docs/build/conventions.md section 8
- Files: create `src/controller/installation/uninstall-end.ts`; create `src/controller/installation/uninstall-end.test.ts`; change `src/cli/commands/uninstall.ts`; change the function of the window that does "Sign out"; create `tests/browser/sign-out.test.ts`; create `scripts/dev/demo-m6-s5.ts`

**Goal.** The uninstallation deletes the directories and the program file and tells what only the person can end, and one script shows the deliveries of the sprint.

**Steps**
1. Export `endUninstall(plan, report): Promise<Outcome<string[]>>`. It runs only if `report.complete` is `true`. Read the names of the logins and their providers first. Then close the store and delete the state directory, the configuration directory, the directory of control sockets and, if the plan says so, the data directory. Delete the program file last.
2. Delete only the paths of `resolveDirectories`. Refuse a path that is a link, the home directory or `/`. A failed delete is printed with its path, and the code is 1.
3. The last output has one line for each login: `The login "<name>" is still valid at <provider>. End it there.` (INS-50). Then: `Your browser can keep view preferences and unsent text for <address of the server>. Open that address in the settings of the browser for site data and delete it.` (INS-62). Print the address with its port.
4. In the window, "Sign out" deletes each value of Mindhead from `localStorage` and `sessionStorage` through the storage module of `src/window/`, then closes the connections and shows the sign-in screen (INS-63). If a page writes a value after it, for example a text that waits for its save, cancel that write.
5. Create `scripts/dev/demo-m6-s5.ts` with two directories for `MINDHEAD_HOME` and one workspace of the scripted harness. Step 1 starts a copy of `dist/mindhead` with an empty `PATH` and prints its version. Step 2 makes a second program file with the version `0.1.99`, starts it with the same directories, and prints the same container identifier.
6. Step 3 removes the workspace, runs `mindhead backup`, recovers the file into the second directory, and prints the saved commit from the mirror there. Step 4 runs `mindhead backup --move` and prints the refusal of a stop command, then `--cancel-move`. Step 5 runs `mindhead uninstall` and prints that no object of this controller is on the host and that the saved work is there.
7. The script prints `STEP <n> OK: <text>` after each step and `M6-S5 DEMO PASSED` as its last line, and removes its directories.

**Tests**

| Test name | File | Asserts |
| --- | --- | --- |
| `INS-50 INS-62: the last output names the logins and the browser data` | `src/controller/installation/uninstall-end.test.ts` | A login of one provider is stored. The last lines have the provider, the instruction and the address of the server. The directories and the copy of the program file are absent. |
| `INS-60: the data directory stays without the option` | same | The data directory is there with its mirrors, and the three other directories are absent. |
| `INS-49: an incomplete uninstallation deletes no directory` | same | With `complete: false`, each directory and the program file are there. |
| `INS-63: sign out deletes each value in the browser` | `tests/browser/sign-out.test.ts` | The test changes a view preference and types a text without a send. After "Sign out", `localStorage` and `sessionStorage` are empty, also 2 seconds later on the clock of the page, and the sign-in screen shows. |

**Acceptance**

```sh
bun test src/controller/installation/uninstall-end.test.ts
bun test tests/browser/sign-out.test.ts
bun scripts/dev/demo-m6-s5.ts
bun run check
```

Expected: `3 pass`, `0 fail`; `1 pass`, `0 fail`; five lines `STEP <n> OK` and `M6-S5 DEMO PASSED`; exit code 0.

**Done when**
- [ ] The program file is deleted only if it is the compiled program that runs.
- [ ] No test deletes a path outside its temporary directory.

## Carried

| Requirement | What is left | Target sprint |
| --- | --- | --- |
| INS-1 | The release workflow makes the program file of each platform, and a check lists the files of the release. | M6-S9 |

## Not by test

| Requirement | How it is verified |
| --- | --- |
| INS-3 | A person blocks the network of the machine except the route to one host, starts the program file, and starts a workspace on that host. This is a part of the exit demonstration of M6 on a new machine. |
| INS-15 | Before the first release of a main version, no earlier release exists. The fixture of 0.1.0 is the first one. From then on, each release adds its fixture with `bun scripts/make-release-fixture.ts`. |

## Sprint check

```sh
bun run check
bun run test:e2e
MINDHEAD_E2E_REQUIRE_BROWSER=1 bun test tests/browser/sign-out.test.ts
bun run trace M6-S5
```

Expected: each command exits with 0; `bun run trace` prints `0 requirements without a test`.

## Demonstration

```sh
bun run build
bun scripts/dev/demo-m6-s5.ts
```

Expected: `STEP 1 OK` to `STEP 5 OK`. Step 2 shows one container identifier two times. Step 3 shows a commit from the recovered mirror. Step 4 shows a refusal with the machine move as the cause. Step 5 shows the path of the saved work. The last line is `M6-S5 DEMO PASSED`.
